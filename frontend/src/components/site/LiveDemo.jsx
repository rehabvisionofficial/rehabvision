// =============================================================================
// LiveDemo.jsx — the public camera demo: no account, no sound recorded, nothing
// saved or sent. It uses the app's own model, angle maths and repetition
// counter, but not the patient's coach screen: a visitor has no plan, so there
// are no targets to meet and no safety limits to warn about, only a "demo mark"
// that tells the counter what a repetition is.
//   1. ask for the camera (only after the visitor pressed the button)
//   2. then load the tracking model, with the visitor already on screen
//   3. count until they finish; leaving at any point stops the camera
// Loaded only when the camera demo is opened (MediaPipe is large).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { PoseLandmarker } from '@mediapipe/tasks-vision'
import { Check, LoaderCircle, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { usePoseLandmarker } from '../../pose/usePoseLandmarker'
import { landmarksFor, makeSmoother, measureAngle, visibleEnough } from '../../pose/angles'
import { makeTracker } from '../../pose/reps/tracker'
import { activeChain, drawSkeleton, skeletonPlan } from '../../pose/skeleton'
import { display } from '../../pose/smoothing'
import { useLiveAngle } from '../../pose/useLiveAngle'
import { makeSpeechGate } from '../../pose/speechGate'
import { prepareVoice, speak, stopSpeaking } from '../../pose/speak'
import { getStrings } from '../../i18n/messages'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'

// joints: names of the points the exercise is measured from (same order as angles.js)
// Elbow: facing the camera, a full bend reads low and a relaxed arm stays a little bent, so both ends are easy to reach
const MOVES = [
  { exerciseId: 'seated_elbow_flexion', startAngle: 35, targetAngle: 85, joints: ['shoulder', 'elbow', 'wrist'] },
  { exerciseId: 'standing_bicep_curl', startAngle: 35, targetAngle: 85, joints: ['shoulder', 'elbow', 'wrist'] },
  { exerciseId: 'standing_shoulder_abduction', startAngle: 10, targetAngle: 80, joints: ['hip', 'shoulder', 'elbow'] },
  { exerciseId: 'mini_squat', startAngle: 15, targetAngle: 40, joints: ['hip', 'knee', 'ankle'] },
]
const ENOUGH_REPS = 5
const SLOW_MS = 12000

const cameraErrorKey = (e) => (
  ['NotAllowedError', 'SecurityError'].includes(e?.name) ? 'denied'
    : ['NotFoundError', 'OverconstrainedError'].includes(e?.name) ? 'missing' : 'failed'
)

// onDone({ plan, reps, seconds }), onSample(): switch to the camera-free sample
export default function LiveDemo({ onDone, onSample }) {
  const s = useSite()
  const [attempt, setAttempt] = useState(0)
  const [stream, setStream] = useState(null)
  const [error, setError] = useState(null) // a key of live.errors

  useEffect(() => {
    let live = null
    let cancelled = false
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setError('unsupported')
      try {
        const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        // allowed only after the visitor had already left: turn it straight off
        if (cancelled) return got.getTracks().forEach((x) => x.stop())
        live = got
        // unplugged, or permission taken back in the browser
        got.getVideoTracks()[0].onended = () => { setStream(null); setError('failed') }
        setStream(got)
      } catch (e) {
        if (!cancelled) setError(cameraErrorKey(e))
      }
    }
    start()
    return () => {
      cancelled = true
      live?.getTracks().forEach((x) => { x.onended = null; x.stop() })
    }
  }, [attempt])

  const retry = () => { setError(null); setStream(null); setAttempt((n) => n + 1) }

  if (error) {
    const [title, text] = s.live.errors[error]
    return (
      <div role="alert" className="flex min-h-[20rem] flex-col items-start justify-center gap-4 p-6 sm:p-10">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="max-w-[55ch] text-muted">{text}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary btn-lg whitespace-normal" onClick={onSample}>{s.demo.toSample}</button>
          <button type="button" className="btn-secondary btn-lg whitespace-normal" onClick={retry}>{s.demo.retry}</button>
        </div>
      </div>
    )
  }
  if (!stream) {
    return (
      <p role="status" className="grid min-h-[20rem] place-items-center p-6 text-center text-lg font-semibold">
        <span className="flex items-center gap-3"><LoaderCircle aria-hidden className="h-6 w-6 shrink-0 animate-spin text-accent" /> {s.live.asking}</span>
      </p>
    )
  }
  return <Tracker stream={stream} onDone={onDone} onModelError={() => { stream.getTracks().forEach((x) => x.stop()); setError('model') }} />
}

function Tracker({ stream, onDone, onModelError }) {
  const { t, lang } = useLang()
  const s = useSite().live
  const names = getStrings(lang).exercises
  const { landmarkerRef, ready, error } = usePoseLandmarker()
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [move, setMove] = useState(MOVES[0])
  const [side, setSide] = useState('right')
  const [shape, setShape] = useState(4 / 3) // follows the camera, so a phone's tall picture isn't cropped
  const [slow, setSlow] = useState(false)
  const [paused, setPaused] = useState(false)
  const [voiceOn, setVoiceOn] = useState(true)
  const [seen, setSeen] = useState([false, false, false])
  const [person, setPerson] = useState(false)
  const live = useRef(null) // the newest measured angle, for showing only
  const [reps, setReps] = useState(0)

  const log = useRef([])       // finished repetitions
  const activeMs = useRef(0)   // time spent tracking, without pauses
  // Read by the frame loop, so changing them doesn't restart the count
  const now = useRef({})
  useEffect(() => { now.current = { paused, voiceOn, speech: getStrings(lang) } }, [paused, voiceOn, lang])
  useEffect(() => { prepareVoice(getStrings(lang)) }, [lang])

  useEffect(() => { if (error) onModelError() }, [error]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const video = videoRef.current
    video.srcObject = stream
    video.play().catch(() => { /* interrupted by leaving or pausing */ })
    return () => { stopSpeaking() }
  }, [stream])

  useEffect(() => {
    if (ready) return
    const id = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(id)
  }, [ready])

  // Paused: the camera sends no picture and the model sees nothing
  useEffect(() => {
    stream.getVideoTracks().forEach((x) => { x.enabled = !paused })
    if (paused) stopSpeaking()
  }, [paused, stream])
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPaused(true) }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  useEffect(() => {
    if (!ready) return
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const ids = landmarksFor(move.exerciseId, side)
    const chain = activeChain(move.exerciseId, side)
    const smooth = makeSmoother()
    let steady = display.steadier(), version = display.version // drawing only
    const tracker = makeTracker({ ...move, side })
    const maySpeak = makeSpeechGate()
    const say = (key) => {
      const { voiceOn: on, speech } = now.current
      if (on && maySpeak(key, performance.now())) speak(key, speech)
    }
    log.current = []
    activeMs.current = 0
    let raf
    let lastVideoTime = -1
    let lastTracked = null

    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (now.current.paused) { lastTracked = null; return }
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return
      lastVideoTime = video.currentTime
      if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
      if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight

      const time = performance.now()
      const result = landmarkerRef.current.detectForVideo(video, time)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const points = result.landmarks?.[0]
      const world = result.worldLandmarks?.[0]
      setPerson(Boolean(points))
      const { reps: total, completed } = tracker.frame({ t: time, image: points ?? null, world: world ?? null, width: canvas.width, height: canvas.height })
      if (version !== display.version) { steady = display.steadier(); version = display.version }
      const shown = steady(points ?? null, time)
      const visible = ids.map((i) => Boolean(points) && visibleEnough(points, [i]))
      setSeen((old) => (old.every((v, i) => v === visible[i]) ? old : visible))
      if (!points || !world) { lastTracked = null; live.current = null; return }

      drawSkeleton(ctx, skeletonPlan(shown, chain, PoseLandmarker.POSE_CONNECTIONS, canvas))
      if (!visible.every(Boolean)) { lastTracked = null; live.current = null; say('notVisible'); return }

      if (lastTracked) activeMs.current += time - lastTracked
      lastTracked = time
      const value = smooth(measureAngle(move.exerciseId, side, world, { points, width: canvas.width, height: canvas.height }))
      if (value == null) return
      live.current = value
      if (completed) {
        log.current.push({ peakAngle: completed.peakAngle, reachedTarget: completed.reachedTarget })
        setReps(total)
        say(completed.reachedTarget ? 'good' : 'notEnough')
      }
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [ready, move, side, landmarkerRef])

  const fit = ({ currentTarget: v }) => { if (v.videoHeight) setShape(v.videoWidth / v.videoHeight) }
  const restart = (part) => { setReps(0); live.current = null; part() } // a new movement starts a new count
  const all = seen.every(Boolean)
  const numberRef = useRef(null)
  const barRef = useRef(null)
  useLiveAngle(live, ready, (angle, number) => {
    if (numberRef.current) numberRef.current.textContent = number == null ? '–' : `${number}°`
    if (barRef.current) barRef.current.style.transform = `translateX(${barAt(move, angle ?? 0) - 100}%)`
  })
  const status = paused ? s.paused : !ready ? (slow ? s.slow : s.loading) : !person ? s.find : !all ? s.partial : reps === 0 ? s.ready : s.tracking

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,1fr)]">
      <div className="flex min-h-[14rem] flex-col items-center overflow-hidden bg-ink">
        {/* above the picture, not over it: there it would hide the head on a phone */}
        <p role="status" className="flex w-full items-center gap-2.5 px-4 py-3 font-semibold text-white">
          {!ready && !paused ? <LoaderCircle aria-hidden className="h-4 w-4 shrink-0 animate-spin" /> : <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${ready && all && !paused ? 'bg-accent-soft' : 'bg-amber'}`} />}
          {status}
        </p>
        <div className="relative" style={{ aspectRatio: shape, width: `min(100%, ${Math.round(56 * shape)}svh)` }}>
          {/* picture and drawing are mirrored together, like a mirror */}
          <video ref={videoRef} muted playsInline aria-hidden className={`h-full w-full -scale-x-100 object-contain ${paused ? 'invisible' : ''}`}
            onLoadedMetadata={fit} onResize={fit} />
          <canvas ref={canvasRef} aria-hidden className={`absolute inset-0 h-full w-full -scale-x-100 object-contain ${paused ? 'invisible' : ''}`} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">
        <dl className="grid grid-cols-2 gap-4">
          <div className="flex flex-col justify-between"><dt className="text-sm text-muted">{s.angle}</dt><dd dir="ltr" className="text-4xl font-semibold tabular-nums rtl:text-end sm:text-5xl"><span ref={numberRef}>–</span></dd></div>
          <div className="flex flex-col justify-between"><dt className="text-sm text-muted">{s.reps}</dt><dd className="text-4xl font-semibold tabular-nums text-accent sm:text-5xl">{reps}</dd></div>
        </dl>
        <p role="status" className="sr-only">{reps > 0 && s.counted(reps)}</p>
        <MarkBar barRef={barRef} move={move} label={s.mark} />

        <div>
          <p className="font-semibold">{names[move.exerciseId]} · {t[side]}</p>
          <p className="mt-1 text-muted">{s.how[move.exerciseId]}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {move.joints.map((j, i) => (
              <li key={j} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold ${seen[i] ? 'bg-accent-tint text-accent-hover' : 'bg-paper text-muted'}`}>
                {seen[i] ? <Check aria-hidden className="h-4 w-4" /> : <span aria-hidden className="h-2 w-2 rounded-full ring-2 ring-muted" />}
                <span aria-hidden>{s.joints[j]}</span><span className="sr-only">{seen[i] ? s.seen(s.joints[j]) : s.unseen(s.joints[j])}</span>
              </li>
            ))}
          </ul>
        </div>

        {reps >= ENOUGH_REPS && <p className="rounded-xl bg-accent-tint px-4 py-3 text-sm font-semibold text-accent-hover">{s.enough}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary btn-lg w-full whitespace-normal" onClick={() => onDone({ plan: move, reps: log.current, seconds: Math.round(activeMs.current / 1000) })}>{s.finish}</button>
          <button type="button" className="btn-secondary flex-1" onClick={() => { setPaused(!paused); if (paused) videoRef.current.play().catch(() => {}) }}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />} {paused ? s.resume : s.pause}
          </button>
          <button type="button" className="btn-secondary flex-1 whitespace-normal" onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn) }}>
            {voiceOn ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} {voiceOn ? s.mute : s.unmute}
          </button>
        </div>
        <details>
          <summary className="py-2">{s.change}</summary>
          <div className="mt-2 grid gap-3">
            <label className="field-label">{s.exercise}
              <select className="field" value={move.exerciseId} onChange={(e) => restart(() => setMove(MOVES.find((m) => m.exerciseId === e.target.value)))}>
                {MOVES.map((m) => <option key={m.exerciseId} value={m.exerciseId}>{names[m.exerciseId]}</option>)}
              </select>
            </label>
            <label className="field-label">{s.side}
              <select className="field" value={side} onChange={(e) => restart(() => setSide(e.target.value))}>
                <option value="right">{t.right}</option>
                <option value="left">{t.left}</option>
              </select>
            </label>
          </div>
        </details>
        <p className="text-sm text-muted">{s.markNote}</p>
      </div>
    </div>
  )
}

// Where the angle is now, and the mark that makes a movement count
const barAt = (move, deg) => Math.min(100, Math.max(0, (deg / (move.targetAngle + 30)) * 100))
function MarkBar({ barRef, move, label }) {
  return (
    <div aria-hidden>
      <div dir="ltr" className="relative h-3 rounded-full bg-paper">
        <span className="absolute inset-0 overflow-hidden rounded-full"><span ref={barRef} className="block h-full rounded-full bg-accent" style={{ transform: 'translateX(-100%)' }} /></span>
        <span className="absolute -inset-y-1.5 w-1 rounded-full bg-amber" style={{ left: `${barAt(move, move.targetAngle)}%` }} />
      </div>
      <p className="mt-2 flex items-center gap-2 text-sm text-muted"><span className="h-3.5 w-1 rounded-full bg-amber" />{label}</p>
    </div>
  )
}
