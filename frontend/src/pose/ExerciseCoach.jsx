// =============================================================================
// ExerciseCoach.jsx — the exercise screen for ONE assigned exercise.
//
// What it does, many times per second:
//   1. Shows the front camera (mirrored, like a mirror)
//   2. Asks the pose model where the patient's body points are
//   3. Draws the skeleton on top of the video
//   4. Measures the clinical angle for this exercise (see angles.js)
//   5. Warns (on screen + out loud, in the patient's chosen language) if they
//      go outside the physio's permitted range
//   6. Counts reps (leniently) and says whether each one reached the target
//   7. Runs the sets, rests and pauses (setFlow.js): counting starts only after
//      the patient says they are ready and is in view
// After the last planned set, or when the patient stops, it hands ONLY the
// numbers to onFinish — never the video. The parent page saves them.
// =============================================================================

import { useEffect, useReducer, useRef, useState } from "react";
import { DrawingUtils, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { usePoseLandmarker } from "./usePoseLandmarker";
import {
  landmarksFor, measureAngle, modelFor, visibleEnough, makeSmoother, makeRepCounter, outsideSafeRange,
} from "./angles";
import { makeSpeechGate } from "./speechGate";
import { prepareVoice, speak, stopSpeaking } from "./speak";
import { getStrings, DEFAULT_LANG } from "../i18n/messages";
import { cameraProblem, initialFlow, outcomeOf, setFlow } from "./setFlow";
import { CARE } from "../i18n/care";
import StopDialog from "./StopDialog";
import { ArrowLeft, Hand, LoaderCircle, Pause, Play, Volume2, VolumeX } from "lucide-react";

// A short soft tone for "set done" and "go": heard across the room, needs no language
let audio;
function chime(high) {
  try {
    audio ??= new AudioContext();
    audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = high ? 880 : 587;
    gain.gain.setValueAtTime(0.15, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.5);
  } catch { /* no sound: the screen says the same */ }
}

/**
 * assignment = one exercise the physio prescribed, e.g.
 *   { exerciseId: "supine_heel_slide", side: "left", startAngle: 0, targetAngle: 90,
 *     permittedMin: 0, permittedMax: 100, reps: 10, stopCriteria: "..." }
 *   (angles in degrees, 0° = neutral, e.g. a straight knee)
 * lang = language code from i18n/messages.js ("ar", "en", "fr", ...)
 * onFinish(summary) = the results, once every planned set is done or the patient stops
 *   (summary.outcome: completed | partial | stopped, summary.stopReason)
 * onCancel() = go back; only when nothing was recorded
 * onProgress(summary) = after each rep, so the page can keep a copy on the device
 * onSelfReport() = set only if the plan allows logging without the camera
 * sound = spoken and tone feedback on at the start
 */
// name: shown when the exercise has no translated name (physio-made exercises)
export default function ExerciseCoach({ assignment, name, lang = DEFAULT_LANG, sound = true, onFinish, onCancel, onProgress, onSelfReport }) {
  const videoRef = useRef(null);   // the <video> showing the camera
  const canvasRef = useRef(null);  // the <canvas> on top where the skeleton is drawn
  // the body (pose) model, or the hand model for finger exercises
  const model = modelFor(assignment.exerciseId);
  const { landmarkerRef, ready, error } = usePoseLandmarker(model);

  // All text (spoken + on screen) in the chosen language.
  // Kept in a ref too, so the detection loop always uses the current language
  // without having to restart (which would reset the rep count).
  const t = getStrings(lang);
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => { prepareVoice(getStrings(lang)); }, [lang]);

  // Values shown on screen (changing these re-renders the page)
  const [angle, setAngle] = useState(null);
  const [flow, send] = useReducer(setFlow, assignment, initialFlow);
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const [stopping, setStopping] = useState(false);
  const [warning, setWarning] = useState("");
  const [cameraError, setCameraError] = useState(null); // null | cameraProblem()
  const [cameraTry, setCameraTry] = useState(0);        // bump to ask for the camera again
  const [cameraOn, setCameraOn] = useState(false);
  const [voiceOn, setVoiceOn] = useState(sound);        // spoken feedback on/off
  const voiceOnRef = useRef(voiceOn);                   // read by the detection loop
  voiceOnRef.current = voiceOn;
  const c = (CARE[lang] ?? CARE.en).care.coach;

  // Values kept between frames without re-rendering
  const repLogRef = useRef([]);     // details of every finished rep
  const startedAtRef = useRef(null); // when counting first began
  const gapsRef = useRef(0);        // times the body went out of view while counting
  const sentRef = useRef(false);    // the results are handed over once
  const clientId = useRef(crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  // Which body points this exercise needs on this side (null = unknown exercise)
  const points = landmarksFor(assignment.exerciseId, assignment.side);

  // 1. Start the camera
  useEffect(() => {
    let stream;
    let cancelled = false;
    // Wrapped in a promise so a missing navigator.mediaDevices (plain http on a
    // phone) lands in .catch instead of crashing the page
    Promise.resolve()
      // Ask permission for the front ("user") camera, no microphone
      .then(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false }))
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((tr) => tr.stop()); return; }
        stream = s;
        // unplugged, or taken by another app, while exercising
        s.getVideoTracks()[0].onended = () => { if (!cancelled) { setCameraOn(false); setCameraError("busy"); send({ type: "pause" }); send({ type: "tracking", on: false }); } };
        videoRef.current.srcObject = s; // show the camera in the <video>
        setCameraOn(true);
        return videoRef.current.play();
      })
      .catch((e) => {
        if (cancelled) return;
        setCameraError(cameraProblem(e));
      });
    // Cleanup: turn the camera off when leaving this screen
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [cameraTry]);

  // One clock for rests and getting into position; and nothing runs behind another tab
  useEffect(() => {
    const timer = setInterval(() => send({ type: "tick" }), 1000);
    const onHide = () => { if (document.hidden) { send({ type: "hidden" }); stopSpeaking(); } };
    document.addEventListener("visibilitychange", onHide);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onHide); stopSpeaking(); };
  }, []);

  const lastPhase = useRef("setup");
  useEffect(() => {
    const from = lastPhase.current;
    lastPhase.current = flow.phase;
    if (flow.phase === from) return;
    if (flow.phase === "active") {
      startedAtRef.current ??= new Date().toISOString();
      if (voiceOnRef.current) chime(true);
    } else if (flow.phase === "rest" && voiceOnRef.current) chime(false);
    // the last planned set is done: on to the summary, after the words were heard
    if (flow.phase === "done") {
      const timer = setTimeout(() => finish("completed"), 1500);
      return () => clearTimeout(timer);
    }
  }, [flow.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const retryCamera = () => {
    setCameraError(null);
    setCameraTry((n) => n + 1);
  };

  // 2. Detection loop (starts once the pose model is ready)
  useEffect(() => {
    if (!ready || !points) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const draw = new DrawingUtils(ctx); // MediaPipe helper for drawing skeletons
    let smooth = makeSmoother(0.3);
    // Reps are measured from the physio's start angle towards their target
    const newCounter = () => makeRepCounter({ start: assignment.startAngle, target: assignment.targetAngle });
    let counter = null;   // a fresh one each time counting (re)starts, so half a rep never carries over
    let seenAt = performance.now();
    let inGap = false;
    // Out of view for over a second while counting = one gap (told to the patient and the physio)
    const setTracking = (on) => {
      const now = performance.now();
      if (on) { seenAt = now; inGap = false; }
      else if (!inGap && now - seenAt > 1000 && flowRef.current.phase === "active") { inGap = true; gapsRef.current += 1; }
      send({ type: "tracking", on });
    };

    let rafId;          // ID of the scheduled next frame (so we can cancel it)
    let lastTime = -1;  // video time of the last frame we processed

    // Say one of the coach's messages ("tooFar", "good", ...) in the current
    // language. Warnings repeat at most every 7.5 seconds, and messages keep a
    // 2.5 second gap, unless `force` is true (see speechGate.js)
    const maySpeak = makeSpeechGate();
    const say = (key, force = false) => {
      if (!voiceOnRef.current) return;                    // patient turned the voice off
      if (maySpeak(key, performance.now(), force)) speak(key, tRef.current);
    };

    // Runs on every screen refresh (~30–60 times per second)
    const loop = () => {
      rafId = requestAnimationFrame(loop); // schedule the next run
      // Skip if the video isn't ready yet, or there's no new frame since last time
      if (video.readyState < 2 || video.currentTime === lastTime) return;
      lastTime = video.currentTime;

      // Make the drawing area match the camera size
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      // Ask the model where the body points are in this frame
      const result = landmarkerRef.current.detectForVideo(video, performance.now());
      ctx.clearRect(0, 0, canvas.width, canvas.height); // erase last frame's drawing

      const lms = result.landmarks?.[0];        // normalized (for drawing + visibility)
      const world = result.worldLandmarks?.[0]; // meters (for angles)
      const counting = flowRef.current.phase === "active";
      if (!counting) { counter = null; setWarning(""); }
      if (!lms || !world) { setTracking(false); return; } // no person found in this frame

      // Draw the skeleton: green lines between joints, orange dots on joints
      const lines = model === "hand" ? HandLandmarker.HAND_CONNECTIONS : PoseLandmarker.POSE_CONNECTIONS;
      draw.drawConnectors(lms, lines, { color: "#4ade80", lineWidth: 3 });
      draw.drawLandmarks(lms, { color: "#f97316", radius: 3 });

      // If part of the limb is off-camera, the angle can't be trusted.
      // (The hand model has no per-point visibility: a found hand is a whole hand.)
      if (model !== "hand" && !visibleEnough(lms, points)) {
        setTracking(false);
        if (["active", "steady"].includes(flowRef.current.phase)) {
          setWarning(tRef.current.ui.moveIntoView);
          say("notVisible");
        }
        return;
      }

      // Measure the clinical angle, smoothed to reduce jitter
      const ang = smooth(measureAngle(assignment.exerciseId, assignment.side, world));
      if (ang == null) return; // no angle yet
      setTracking(true);
      setAngle(Math.round(ang));
      if (!counting) return;

      // Safety check against the physio's permitted range
      if (outsideSafeRange(ang, assignment)) {
        setWarning(tRef.current.ui.pastSafe);
        say("tooFar");
      } else {
        setWarning("");
      }

      // Count reps. When one finishes, record it and give spoken feedback.
      counter ??= newCounter();
      const { completed } = counter(ang);
      if (completed) {
        repLogRef.current.push({
          peakAngle: completed.peakAngle,
          reachedTarget: completed.reachedTarget,
          t: Date.now(),
        });
        const f = flowRef.current;
        send({ type: "rep" });
        progressRef.current?.(summaryRef.current());
        if (f.reps + 1 >= f.perSet) {
          flowRef.current = setFlow(f, { type: "rep" }); // the next frame must not count
          if (f.set >= f.sets) say("done", true); // prescription complete
        } else say(completed.reachedTarget ? "good" : "notEnough");
      }
    };

    loop();
    // Cleanup: stop the loop when leaving this screen
    return () => cancelAnimationFrame(rafId);
  }, [ready, points, assignment, landmarkerRef, model]);

  // 3. Hand only numbers to the parent, never video (privacy)
  const summary = () => ({
    exerciseId: assignment.exerciseId,
    side: assignment.side,
    plan: Object.fromEntries(["startAngle", "targetAngle", "permittedMin", "permittedMax", "reps", "sets", "restSeconds"]
      .filter((k) => assignment[k] != null).map((k) => [k, assignment[k]])),
    reps: repLogRef.current,
    source: "camera",
    measure: "pose-angle-1", // same as MEASURE_VERSION on the server
    trackingGaps: gapsRef.current,
    clientId: clientId.current,
    startedAt: startedAtRef.current ?? undefined,
    performedAt: new Date().toISOString(),
  });
  const summaryRef = useRef(summary);
  summaryRef.current = summary;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;

  function finish(outcome, stopReason) {
    if (sentRef.current) return;
    sentRef.current = true;
    if (outcome !== "completed") stopSpeaking();
    onFinish?.({ ...summary(), outcome, stopReason });
  }

  const recorded = repLogRef.current.length;
  const begun = flow.phase !== "setup" || recorded > 0;
  // Before the exercise begins there is nothing to say; after that, ask why
  const leave = () => {
    if (begun) { send({ type: "pause" }); setStopping(true); } else { stopSpeaking(); onCancel?.(); }
  };
  const stopFor = (reason) => {
    setStopping(false);
    const outcome = outcomeOf(reason, repLogRef.current.length);
    if (outcome) finish(outcome, reason);
    else { stopSpeaking(); onCancel?.(); }
  };

  const toggleVoice = () => {
    if (voiceOn) stopSpeaking();
    setVoiceOn(!voiceOn);
  };

  // Errors still offer a way back, so the patient is never stuck on this screen
  const backButton = <button className="btn-secondary btn-lg self-start" onClick={() => onCancel?.()}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {t.ui.back}</button>;
  if (!points) {
    return (
      <div dir={t.dir} lang={lang} className="mx-auto flex max-w-[640px] flex-col gap-4">
        <p className="alert-error">{t.ui.unknownExercise}</p>
        {backButton}
      </div>
    );
  }

  const { phase, tracked } = flow;
  const running = phase === "active" || phase === "steady";
  const loading = !ready || !cameraOn;
  const problem = cameraError ?? (error ? "model" : null);
  const planned = assignment.reps * (assignment.sets ?? 1);
  const big = "btn-primary btn-lg min-h-[3.75rem] w-full text-lg";

  // What the preview shows instead of the picture, or on top of it. Everything
  // the patient has to press sits inside, never below the fold.
  const overlay = problem ? (
    <div role="alert" className="hud-cover">
      <p className="text-lg font-semibold">{c.problem[problem]}</p>
      <p className="text-sm text-white/85">{c.fix[problem]}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {/* the model can only be loaded again with the page's scripts */}
        {!["unsupported", "insecure"].includes(problem) && <button className="btn bg-white text-ink" onClick={problem === "model" ? () => window.location.reload() : retryCamera}>{t.ui.tryAgain}</button>}
        {onSelfReport && !recorded && <button className="btn bg-white/15 text-white ring-1 ring-white/60" onClick={onSelfReport}>{c.selfReport}</button>}
        <button className="btn bg-white/15 text-white ring-1 ring-white/60" onClick={leave}>{t.ui.back}</button>
      </div>
    </div>
  ) : loading ? (
    <div className="hud-cover" role="status">
      <LoaderCircle aria-hidden className="h-8 w-8 animate-spin motion-reduce:animate-none" />
      <p className="font-semibold">{cameraOn ? t.ui.loading : c.askingCamera}</p>
      <button className="btn bg-white/15 text-white ring-1 ring-white/60" onClick={leave}>{t.ui.back}</button>
    </div>
  ) : phase === "rest" || phase === "restOver" ? (
    <div className="hud-cover" role="status">
      <p className="text-lg font-semibold">{phase === "rest" ? c.rest : c.restOver}</p>
      {phase === "rest" && <p className="text-6xl font-bold tabular-nums" dir="ltr">{Math.floor(flow.restLeft / 60)}:{String(flow.restLeft % 60).padStart(2, "0")}</p>}
      <p>{c.nextSet(flow.set, flow.sets)}</p>
    </div>
  ) : phase === "paused" ? (
    <div className="hud-cover" role="status">
      <p className="text-3xl font-bold">{c.paused}</p>
      {flow.why === "hidden" && <p>{c.pausedHidden}</p>}
    </div>
  ) : null;

  return (
    // dir="rtl" makes Arabic text read right-to-left
    <div dir={t.dir} lang={lang} className="coach mx-auto flex max-w-[680px] flex-col gap-3">
      <div className="coach-head flex items-center gap-2">
        <button className="btn-ghost -ms-2 px-2.5" onClick={leave} aria-label={t.ui.back}>
          <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
        </button>
        <h2 className="me-auto text-lg font-bold leading-snug sm:text-2xl">
          <bdi>{t.exercises[assignment.exerciseId] ?? name}</bdi>
          <span className="chip ms-2 bg-accent-tint align-middle text-accent-hover">{t.ui[assignment.side]}</span>
        </h2>
        <button className="btn-secondary px-3" onClick={toggleVoice} aria-pressed={voiceOn} aria-label={voiceOn ? t.ui.voiceOn : t.ui.voiceOff}
          title={voiceOn ? t.ui.voiceOn : t.ui.voiceOff}>
          {voiceOn ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          <span className="hidden sm:inline">{voiceOn ? t.ui.voiceOn : t.ui.voiceOff}</span>
        </button>
      </div>

      {/* Video and canvas are stacked: the skeleton drawing sits on top of the camera */}
      <div className="hud-frame coach-video" style={{ position: "relative" }}>
        {/* mirrored so it feels like a mirror to the patient.
            Video AND canvas both use object-contain inside the same box, so they
            scale and letterbox identically and the skeleton always lines up with the
            body — even when a phone camera gives a tall (portrait) image.
            (object-cover would crop only the video and misalign the skeleton.) */}
        <video ref={videoRef} playsInline muted aria-hidden className="block aspect-[4/3] min-h-[17rem] bg-navy object-contain" style={{ width: "100%", transform: "scaleX(-1)" }} />
        <canvas ref={canvasRef} aria-hidden className="object-contain"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: "scaleX(-1)" }} />
        {!overlay && (
          <>
            <p className="hud-pill text-base" role="status">
              <i aria-hidden className={tracked ? "bg-green-400" : "bg-amber-400"} />
              {tracked ? c.inView : model === "hand" ? t.ui.findingHand : t.ui.findingYou}
            </p>
            {/* readable from across the room */}
            {running && <p className="hud-count" dir="ltr" aria-hidden>{flow.reps}<small>/{flow.perSet}</small></p>}
            {phase === "steady" && <p className="hud-note">{c.getReady}</p>}
          </>
        )}
        {/* warnings sit on the video too, big enough to read from across the room */}
        {!overlay && warning && <p role="alert" className="hud-alert">{warning}</p>}
        {overlay}
      </div>

      <div className="coach-side flex flex-col gap-3">
        {!problem && !loading && (
          <div className="flex flex-col gap-2">
            {phase === "setup" && <p className="text-sm">{c.setupHint}</p>}
            {["setup", "paused", "restOver"].includes(phase) && (
              <button className={big} onClick={() => send({ type: "ready" })}><Hand aria-hidden /> {phase === "setup" ? c.ready : phase === "paused" ? c.resume : c.startSet}</button>
            )}
            {phase === "done" && <p role="status" className="alert-success text-lg">{c.allDone}</p>}
            <div className="grid grid-cols-2 gap-2 [&>button]:whitespace-normal [&>button]:px-3 [&>button:last-child:nth-child(odd)]:col-span-2">
              {running && <button className="btn-secondary btn-lg" onClick={() => send({ type: "pause" })}><Pause aria-hidden /> {c.pause}</button>}
              {["rest", "restOver"].includes(phase) && <button className="btn-secondary btn-lg" onClick={() => send({ type: "moreRest" })}>{c.moreRest}</button>}
              {phase === "rest" && <button className="btn-secondary btn-lg" onClick={() => send({ type: "ready" })}><Play aria-hidden className="rtl:-scale-x-100" /> {c.startSet}</button>}
              {begun && phase !== "done" && <button className="btn btn-lg bg-danger-tint text-danger ring-1 ring-danger/50" onClick={leave}>{c.stop}</button>}
            </div>
          </div>
        )}

        {/* Big, easy-to-read live numbers */}
        <dl className="readout">
          <div><dt>{t.ui.angle}</dt><dd className="text-accent">{angle ?? "—"}°</dd></div>
          <div><dt>{t.ui.target}</dt><dd>{assignment.targetAngle}°</dd></div>
          {/* key: remounts on each new rep so the number pops once */}
          <div><dt>{flow.sets > 1 ? c.setOf(flow.set, flow.sets) : t.ui.reps}</dt><dd><span key={recorded} className="inline-block animate-tick">{flow.reps}</span><span className="text-2xl text-muted sm:text-3xl">/{flow.perSet}</span></dd></div>
        </dl>
        <p className="sr-only" role="status">{running ? c.counted(recorded, planned) : ""}</p>

        <RangeBar angle={angle} plan={assignment} t={t} />
        {assignment.stopCriteria && (
          <div className="rounded-2xl bg-danger-tint px-4 py-3 text-sm text-danger">
            <h3 className="font-semibold text-danger">{c.whenToStop}</h3>
            <p dir="auto">{assignment.stopCriteria}</p>
          </div>
        )}
      </div>
      <StopDialog open={stopping} c={c} onKeep={() => setStopping(false)} onReason={stopFor} />
    </div>
  );
}

// A horizontal bar showing the live angle against the physio's plan:
// green = permitted (safe) range, red = outside it, a line at the target,
// a faint line at the start, and a round thumb at the patient's angle.
// Always drawn left-to-right (small angle -> large angle), even in Arabic.
function RangeBar({ angle, plan, t }) {
  const lo = Math.max(0, Math.min(plan.permittedMin, plan.startAngle, plan.targetAngle) - 20);
  const hi = Math.min(180, Math.max(plan.permittedMax, plan.startAngle, plan.targetAngle) + 20);
  const pos = (v) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100))}%`;
  return (
    <div className="rounded-2xl px-4 pb-3 pt-4 ring-1 ring-rule sm:px-5">
      <div dir="ltr" className="range-track" aria-hidden>
        <span className="range-safe" style={{ left: pos(plan.permittedMin), right: `calc(100% - ${pos(plan.permittedMax)})` }} />
        <span className="range-mark bg-muted/40" style={{ left: pos(plan.startAngle) }} />
        <span className="range-mark bg-accent" style={{ left: pos(plan.targetAngle) }} />
        {angle != null && <span className="range-thumb" style={{ left: pos(angle) }} />}
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs font-semibold text-muted sm:text-sm">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full bg-success-tint ring-1 ring-success/40" />{t.ui.safeRange} {plan.permittedMin}°–{plan.permittedMax}°</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-1 rounded-full bg-accent" />{t.ui.target} {plan.targetAngle}°</span>
      </div>
    </div>
  );
}
