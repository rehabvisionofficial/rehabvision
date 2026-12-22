// =============================================================================
// ExerciseCoach.jsx — the camera screen for ONE assigned exercise.
//
//   1. Explains the camera; it only turns on when the patient presses the button
//   2. Setup: shows whether the needed body parts are in view. The patient starts.
//   3. While active, many times per second: finds the body points (MediaPipe, on
//      this device), measures the clinical angle (angles.js), warns outside the
//      physio's permitted range, counts repetitions against the plan
//   4. Between sets it rests until the patient starts the next one. After the last
//      planned repetition it ends by itself; it never counts past the plan
//   5. Pause, stop, lost picture and camera problems are handled inside the picture
//      frame, in large text, and never lose repetitions
// The steps are in coachFlow.js (tested). When it ends it hands ONLY numbers to
// onFinish — never the video. The parent page saves them.
// =============================================================================

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { DrawingUtils, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { ArrowLeft, Camera, Check, CircleHelp, Eye, EyeOff, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { usePoseLandmarker } from "./usePoseLandmarker";
import { landmarksFor, measureAngle, modelFor, visibleEnough, makeSmoother, makeRepCounter, outsideSafeRange } from "./angles";
import { cameraProblem, coachFlow, doneTotal, partsOf, plannedTotal, restLeft, startFlow } from "./coachFlow";
import { makeSpeechGate } from "./speechGate";
import { prepareVoice, speak, stopSpeaking } from "./speak";
import { getStrings, DEFAULT_LANG } from "../i18n/messages";
import { CARE } from "../i18n/care";
import { newId } from "../sessionQueue";

// Version of the way angles are measured and repetitions counted (angles.js). Saved
// with each result, so results measured differently are never compared as if equal.
export const METHOD = "mediapipe-1";

/**
 * assignment = one exercise the physio prescribed, e.g.
 *   { exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, sets?, restSec?, stopCriteria }
 *   (angles in degrees, 0° = neutral, e.g. a straight knee)
 * name    = the exercise's name to show
 * lang    = language code from i18n/messages.js ("ar", "en", "fr", ...)
 * already = repetitions of it done earlier today
 * help    = { setup, camera, lang } shown under "Setup help"
 * onFinish(summary) = the results; onProgress(summary) = the same, after every repetition
 * onCancel() = go back; only when there is nothing to save
 */
export default function ExerciseCoach({ assignment: given, name, lang = DEFAULT_LANG, already = 0, help, onFinish, onProgress, onCancel }) {
  const [assignment] = useState(given); // the plan never changes in the middle of an exercise
  const videoRef = useRef(null);
  const canvasRef = useRef(null); // on top of the video: the skeleton
  const model = modelFor(assignment.exerciseId);
  const { landmarkerRef, ready, error, retry } = usePoseLandmarker(model);

  // Text in the coach language. Also in a ref, so the detection loop always uses the
  // current one without having to restart.
  const t = getStrings(lang);
  const c = (CARE[lang] ?? CARE.en).coach;
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => { prepareVoice(getStrings(lang)); }, [lang]);

  const [flow, dispatch] = useReducer(coachFlow, null, () => startFlow(assignment, already));
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const send = useCallback((type, extra) => dispatch({ type, now: performance.now(), ...extra }), []);

  const [angle, setAngle] = useState(null);
  const [warning, setWarning] = useState("");
  const [missing, setMissing] = useState([]); // body parts the camera can't see
  const [camera, setCamera] = useState("off"); // off | starting | on
  const [problem, setProblem] = useState(null); // see cameraProblem()
  const [voiceOn, setVoiceOn] = useState(true);
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;

  const points = useMemo(() => landmarksFor(assignment.exerciseId, assignment.side), [assignment]); // null = unknown exercise
  const parts = points ? partsOf(points, model) : [];
  const repLog = useRef([]);
  const record = useRef(null); // { clientId, startedAt }
  const streamRef = useRef(null);

  const releaseCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamera("off");
  }, []);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; stopSpeaking(); releaseCamera(); };
  }, [releaseCamera]);

  const turnOnCamera = async () => {
    setProblem(null);
    setCamera("starting");
    const media = navigator.mediaDevices;
    try {
      if (!media?.getUserMedia) throw new Error("unsupported");
      // the front ("user") camera, no microphone
      const stream = await media.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false });
      if (!alive.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      stream.getVideoTracks()[0].onended = () => { releaseCamera(); setProblem("ended"); send("away"); };
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCamera("on");
      send("open");
    } catch (e) {
      if (!alive.current) return;
      releaseCamera();
      setProblem(cameraProblem(e, Boolean(media?.getUserMedia)));
    }
  };

  // Leaving the page (another app, a locked phone): the camera goes off and counting stops
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden || flowRef.current.phase === "explain") return;
      stopSpeaking();
      releaseCamera();
      send("away");
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [releaseCamera, send]);

  // Detection, while the camera is on and the model is ready
  const watching = ready && camera === "on" && ["setup", "active"].includes(flow.phase);
  useEffect(() => {
    if (!watching || !points) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const draw = new DrawingUtils(ctx);
    const smooth = makeSmoother(0.3);
    // Reps are measured from the physio's start angle towards their target
    const counter = makeRepCounter({ start: assignment.startAngle, target: assignment.targetAngle });
    const maySpeak = makeSpeechGate();
    const say = (key, force = false) => {
      if (voiceOnRef.current && maySpeak(key, performance.now(), force)) speak(key, tRef.current);
    };
    const active = () => flowRef.current.phase === "active";
    let rafId;
    let lastTime = -1;

    const loop = () => {
      rafId = requestAnimationFrame(loop);
      if (video.readyState < 2 || video.currentTime === lastTime) return; // no new picture yet
      lastTime = video.currentTime;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const result = landmarkerRef.current.detectForVideo(video, performance.now());
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const lms = result.landmarks?.[0];        // for drawing + visibility
      const world = result.worldLandmarks?.[0]; // meters, for angles
      if (lms) {
        const lines = model === "hand" ? HandLandmarker.HAND_CONNECTIONS : PoseLandmarker.POSE_CONNECTIONS;
        draw.drawConnectors(lms, lines, { color: "#4ade80", lineWidth: 3 });
        draw.drawLandmarks(lms, { color: "#f97316", radius: 3 });
      }
      // If part of the limb is off-camera, the angle can't be trusted.
      // (The hand model has no per-point visibility: a found hand is a whole hand.)
      const seen = Boolean(lms && world && (model === "hand" || visibleEnough(lms, points)));
      if (flowRef.current.seen !== seen) send("seen", { seen });
      if (!seen) {
        const hidden = lms ? partsOf(points.filter((p) => !visibleEnough(lms, [p])), model) : [];
        setMissing((old) => (old.join() === hidden.join() ? old : hidden));
        setWarning("");
        if (active()) say("notVisible");
        return;
      }
      const ang = smooth(measureAngle(assignment.exerciseId, assignment.side, world));
      if (ang == null) return;
      setAngle(Math.round(ang));
      if (!active()) return;

      // Safety check against the physio's permitted range
      if (outsideSafeRange(ang, assignment)) { setWarning("pastSafe"); say("tooFar"); }
      else setWarning("");

      const { completed } = counter(ang);
      if (completed) {
        repLog.current.push({ peakAngle: completed.peakAngle, reachedTarget: completed.reachedTarget, t: Date.now() });
        const last = doneTotal(flowRef.current) + 1 >= plannedTotal(flowRef.current);
        if (last) say("done", true);
        else say(completed.reachedTarget ? "good" : "notEnough");
        flowRef.current = coachFlow(flowRef.current, { type: "rep", now: performance.now() }); // before the next frame
        send("rep");
      }
    };
    loop();
    return () => { cancelAnimationFrame(rafId); ctx.clearRect(0, 0, canvas.width, canvas.height); };
  }, [watching, points, assignment, landmarkerRef, model, send]);

  // Only numbers leave this screen, never video
  const summary = (endReason) => ({
    clientId: record.current?.clientId ?? newId(), exerciseId: assignment.exerciseId, side: assignment.side,
    plan: {
      startAngle: assignment.startAngle, targetAngle: assignment.targetAngle,
      permittedMin: assignment.permittedMin, permittedMax: assignment.permittedMax,
      reps: assignment.reps, ...(assignment.sets > 1 ? { sets: assignment.sets } : {}),
    },
    reps: [...repLog.current],
    startedAt: record.current?.startedAt ?? new Date().toISOString(), performedAt: new Date().toISOString(),
    source: "camera", endReason, method: METHOD, trackingGaps: flow.gaps, lostMs: Math.round(flow.lostMs),
  });
  const finished = useRef(false);
  const finish = (endReason) => {
    if (finished.current) return;
    finished.current = true;
    if (endReason !== "finished") stopSpeaking(); // "you finished all the reps" may end by itself
    releaseCamera();
    onFinish?.(summary(endReason));
  };
  const latest = useRef(null);
  latest.current = { finish, summary, onProgress };
  useEffect(() => {
    if (flow.phase === "active" && !record.current) record.current = { clientId: newId(), startedAt: new Date().toISOString() };
    if (flow.phase === "done") latest.current.finish("finished");
    if (flow.phase === "stopped") latest.current.finish("stopped");
  }, [flow.phase]);
  // Not after the end: the result is on its way, a draft would bring it back as "interrupted"
  useEffect(() => { if (flow.counted > 0 && !finished.current) latest.current.onProgress?.(latest.current.summary("interrupted")); }, [flow.counted]);

  const start = () => send("ready");
  const pause = () => { stopSpeaking(); send("pause"); };
  const resume = () => { send("resume"); if (camera !== "on") turnOnCamera(); };
  // Going back never throws repetitions away: they are saved as an unfinished exercise
  const leave = () => {
    stopSpeaking();
    if (repLog.current.length) finish("interrupted");
    else { releaseCamera(); onCancel?.(); }
  };

  const title = t.exercises[assignment.exerciseId] ?? name;
  const total = plannedTotal(flow);
  const done = doneTotal(flow);
  const running = ["active", "paused", "rest"].includes(flow.phase);
  const cameraError = error ? "model" : problem;

  // What covers the picture: one thing at a time, the most important first
  let cover = null;
  if (!points) cover = <Cover title={t.ui.unknownExercise} />;
  else if (cameraError) {
    cover = (
      <Cover alert title={c.err[cameraError]} text={c.err[`${cameraError}Help`]}>
        <button className="btn-primary btn-lg" onClick={error ? retry : flow.phase === "paused" ? resume : turnOnCamera}>{t.ui.tryAgain}</button>
        {repLog.current.length > 0 && <button className="btn-hud" onClick={leave}>{c.finishHere}</button>}
      </Cover>
    );
  } else if (flow.phase === "paused") {
    cover = (
      <Cover title={c.pausedTitle} text={flow.away ? c.awayText : c.pausedText}>
        <button className="btn-primary btn-lg" onClick={resume} autoFocus><Play aria-hidden /> {c.resume}</button>
      </Cover>
    );
  } else if (flow.phase === "rest") cover = <Rest flow={flow} restSec={assignment.restSec} c={c} onNext={() => send("next")} />;
  else if (camera !== "on") {
    cover = (
      <Cover title={c.cameraTitle} text={`${c.cameraWhat} ${c.cameraStays}`}>
        <button className="btn-primary btn-lg" onClick={turnOnCamera} disabled={camera === "starting"}>
          <Camera aria-hidden /> {camera === "starting" ? c.starting : c.startCamera}
        </button>
        <p className="basis-full text-sm text-white/80">{c.cameraSaved}</p>
      </Cover>
    );
  }

  const list = (keys) => keys.map((k) => c.joints[k]).join(", ");
  const shownAngle = flow.seen ? angle : null; // never an old number as if it were live

  return (
    // dir="rtl" makes Arabic text read right-to-left
    <div dir={t.dir} lang={lang === "hyw" ? "hy" : lang} className="coach mx-auto flex w-full flex-col gap-4">
      <div className="flex items-center gap-2">
        <button className="btn-ghost -ms-2 px-2.5" onClick={leave} aria-label={t.ui.back}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /></button>
        <h2 className="me-auto min-w-0 text-lg font-bold leading-snug sm:text-2xl">
          <bdi>{title}</bdi> <span className="chip ms-1 bg-accent-tint align-middle text-accent-hover">{t.ui[assignment.side]}</span>
        </h2>
        <button className="btn-secondary px-3" onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn); }} aria-pressed={voiceOn} aria-label={voiceOn ? t.ui.voiceOn : t.ui.voiceOff}>
          {voiceOn ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} <span className="hidden sm:inline">{voiceOn ? t.ui.voiceOn : t.ui.voiceOff}</span>
        </button>
      </div>

      <div className="coach-body">
        <div className="coach-frame">
          {/* mirrored, like a mirror. Video AND canvas use object-contain in the same 4:3
              box, so the skeleton always lines up with the body, also on tall phone pictures. */}
          <div className="relative">
            <video ref={videoRef} playsInline muted aria-hidden className="block aspect-[4/3] w-full -scale-x-100 bg-ink object-contain" />
            <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full -scale-x-100 object-contain" />
          </div>
          {!cover && (
            <>
              {/* Whether the camera sees what it needs: in words and with an icon, not only a colour */}
              <p role="status" className="hud-pill">
                {!ready ? c.loading : flow.seen ? <><Eye aria-hidden /> {c.seen}</> : <><EyeOff aria-hidden /> {missing.length ? c.keepSeen(list(missing)) : model === "hand" ? t.ui.findingHand : c.notSeen}</>}
              </p>
              {flow.phase === "active" && (warning || !flow.seen) && <p role="alert" className="hud-alert">{warning ? t.ui[warning] : c.lost}</p>}
              {flow.phase === "setup" && (
                <div className="coach-bar">
                  <p className="text-sm font-medium text-white sm:text-base">{flow.seen ? c.seenHelp : `${c.notSeenHelp} ${c.keepSeen(list(parts))}`}</p>
                  <button className="btn-primary btn-lg" onClick={start} disabled={!flow.seen}><Check aria-hidden /> {flow.counted || flow.before ? c.resume : c.ready}</button>
                </div>
              )}
              {flow.phase === "active" && (
                <div className="coach-bar">
                  <button className="btn-hud" onClick={pause}><Pause aria-hidden /> {c.pause}</button>
                  <button className="btn-hud" onClick={() => send("stop")}><Square aria-hidden /> {c.stop}</button>
                </div>
              )}
            </>
          )}
          {cover}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <dl className="readout">
            <div><dt>{t.ui.reps}</dt><dd><bdi dir="ltr">{flow.phase === "rest" ? 0 : flow.inSet}<span className="text-2xl text-muted">/{flow.perSet}</span></bdi></dd></div>
            <div><dt>{t.ui.angle}</dt><dd className="text-accent"><bdi dir="ltr">{shownAngle ?? "–"}°</bdi></dd></div>
            <div><dt>{t.ui.target}</dt><dd><bdi dir="ltr">{assignment.targetAngle}°</bdi></dd></div>
          </dl>
          <div className="progress" role="progressbar" aria-label={t.ui.reps} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <span style={{ width: `${(done / total) * 100}%` }} />
          </div>
          <p className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold text-muted">
            {flow.sets > 1 && <span>{c.set(flow.set, flow.sets)}</span>}<span>{c.left(total - done)}</span>
          </p>
          <RangeBar angle={shownAngle} plan={assignment} t={t} />
          {(running || flow.phase === "setup") && flow.phase !== "active" && (
            <button className="btn-secondary" onClick={() => send("stop")}><Square aria-hidden /> {c.stop}</button>
          )}
          {assignment.stopCriteria && (
            <p className="rounded-2xl bg-danger-tint px-4 py-3 text-sm text-danger"><b className="block">{(CARE[lang] ?? CARE.en).whenToStop}</b> <bdi>{assignment.stopCriteria}</bdi></p>
          )}
          {!voiceOn && <p className="text-sm text-muted">{c.silent}</p>}
          <details className="rounded-2xl bg-paper px-4 py-3 text-sm [&[open]>summary]:mb-2">
            <summary><CircleHelp aria-hidden className="me-1.5 inline h-4 w-4" />{c.help}</summary>
            <p>{c.keepSeen(list(parts))}</p>
            {help?.setup && <p className="mt-2" lang={help.lang} dir="auto">{help.setup}</p>}
            {help?.camera && <p className="mt-2" lang={help.lang} dir="auto">{help.camera}</p>}
          </details>
        </div>
      </div>
    </div>
  );
}

// A panel over the picture, large enough to read from a distance
function Cover({ title, text, alert, children }) {
  return (
    <div role={alert ? "alert" : undefined} className="coach-cover">
      <p className="text-xl font-bold leading-snug sm:text-2xl">{title}</p>
      {text && <p className="max-w-prose text-sm text-white/90 sm:text-base">{text}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

// Between sets. It counts down, but the next set waits for the patient.
function Rest({ flow, restSec, c, onNext }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(id);
  }, []);
  const left = restLeft(flow, restSec, now);
  return (
    <Cover title={c.restTitle} text={`${c.restNext(flow.set, flow.sets)}. ${c.restWait}`}>
      {left > 0 && <p role="timer" className="basis-full text-5xl font-bold tabular-nums"><bdi dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</bdi></p>}
      <button className="btn-primary btn-lg" onClick={onNext} autoFocus><Play aria-hidden /> {c.restSkip}</button>
    </Cover>
  );
}

// A horizontal bar showing the live angle against the physio's plan:
// green = permitted (safe) range, a line at the target, a faint line at the start,
// and a round thumb at the patient's angle. Always small angle -> large angle, even in Arabic.
function RangeBar({ angle, plan, t }) {
  const lo = Math.max(0, Math.min(plan.permittedMin, plan.startAngle, plan.targetAngle) - 20);
  const hi = Math.min(180, Math.max(plan.permittedMax, plan.startAngle, plan.targetAngle) + 20);
  const pos = (v) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100))}%`;
  return (
    <div className="card px-4 pb-3 pt-4 sm:px-5">
      <div dir="ltr" className="range-track" aria-hidden>
        <span className="range-safe" style={{ left: pos(plan.permittedMin), right: `calc(100% - ${pos(plan.permittedMax)})` }} />
        <span className="range-mark bg-muted/40" style={{ left: pos(plan.startAngle) }} />
        <span className="range-mark bg-accent" style={{ left: pos(plan.targetAngle) }} />
        {angle != null && <span className="range-thumb" style={{ left: pos(angle) }} />}
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs font-semibold text-muted sm:text-sm">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full bg-success-tint ring-1 ring-success/40" />{t.ui.safeRange} <bdi dir="ltr">{plan.permittedMin}°–{plan.permittedMax}°</bdi></span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-1 rounded-full bg-accent" />{t.ui.target} <bdi dir="ltr">{plan.targetAngle}°</bdi></span>
      </div>
    </div>
  );
}
