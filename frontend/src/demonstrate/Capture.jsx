// Capture.jsx — EXPERIMENTAL. Watches one demonstration and hands over the readings.
//   source = { sample: 'curl' } or { camera: true }
// Only body points are kept, in memory, until the review is closed. No picture is stored or sent.
// The camera starts only after its own button, and stops on finish, cancel, error, leaving, or hiding the page.

import { useEffect, useRef, useState } from 'react'
import { PoseLandmarker } from '@mediapipe/tasks-vision'
import { Camera, Check, FastForward, X } from 'lucide-react'
import { activeChain, drawSkeleton, skeletonPlan } from '../pose/skeleton'
import { visibleEnough } from '../pose/angles'
import { usePoseLandmarker } from '../pose/usePoseLandmarker'
import { FPS, SAMPLES, sample, sampleAt } from './samples'

const LONGEST = 40 // seconds
const LINES = PoseLandmarker.POSE_CONNECTIONS, TRUNK = [11, 12, 23, 24]
const PROBLEM = { NotAllowedError: 'The camera was not allowed. You can allow it in the browser and try again, or use a sample or the manual editor.', NotFoundError: 'No camera was found on this device.', NotReadableError: 'Another program is using the camera.' }

function useCamera(on, onProblem) { // the picture and the app's own pose model
  const video = useRef(null), stream = useRef(null), last = useRef(-1), { landmarkerRef, ready, error } = usePoseLandmarker('pose')
  const problem = useRef(onProblem); problem.current = onProblem
  useEffect(() => {
    if (!on) return
    let live = true; const v = video.current
    const stop = () => { live = false; stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop() }); stream.current = null; if (v) v.srcObject = null }
    const hide = () => { if (document.hidden) { stop(); problem.current('The camera was switched off because the page was hidden.') } }
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot use the camera here.')
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false })
        if (!live) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s; s.getTracks().forEach((t) => { t.onended = () => { stop(); problem.current('The camera stopped.') } }); v.srcObject = s; await v.play()
      } catch (e) { if (live) { stop(); problem.current(PROBLEM[e.name] ?? e.message) } }
    })()
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', stop)
    return () => { stop(); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', stop) }
  }, [on])
  useEffect(() => { if (on && error) problem.current('The tracking model could not be loaded.') }, [on, error])
  const read = () => {
    const v = video.current; if (!v || !landmarkerRef.current || v.readyState < 2 || v.currentTime === last.current) return undefined // no new picture
    last.current = v.currentTime; const t = performance.now(), r = landmarkerRef.current.detectForVideo(v, t)
    return { t, width: v.videoWidth, height: v.videoHeight, image: r.landmarks[0] ?? null, world: r.worldLandmarks[0] ?? null }
  }
  return { video, ready, read }
}

function CameraView({ children, onProblem }) { const c = useCamera(true, onProblem); return children(c) }

function Screen({ source, choice, camera, onDone, onCancel }) {
  const [phase, setPhase] = useState('look'), [count, setCount] = useState(3), [seen, setSeen] = useState(false), [secs, setSecs] = useState(0)
  const canvas = useRef(null), frames = useRef([]), state = useRef({}), done = useRef(onDone); done.current = onDone
  state.current.phase = phase
  const chain = useRef(null); chain.current = choice ? activeChain(`demo:${choice.movement}`, choice.side) : { lines: [], joints: [], points: [] }
  const need = [...new Set([...TRUNK, ...chain.current.points])]

  useEffect(() => { const kept = frames; return () => { kept.current = [] } }, []) // nothing stays behind
  useEffect(() => {
    if (phase !== 'count') return
    if (count === 0) { frames.current = []; state.current.from = null; setPhase('record'); return }
    const x = setTimeout(() => setCount((n) => n - 1), 800); return () => clearTimeout(x)
  }, [phase, count])
  useEffect(() => {
    let raf, k = -1, shown = null, tick = 0
    const finish = () => { const f = frames.current; frames.current = []; done.current(f) }
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      const recording = state.current.phase === 'record'; let f
      if (source.sample) {
        if (recording && state.current.from == null) state.current.from = now
        const next = recording ? Math.floor(((now - state.current.from) / 1000) * FPS) : 0; if (next === k) return
        for (let i = recording ? Math.max(0, k + 1) : 0; recording && i < next; i++) { const x = sampleAt(source.sample, i); if (x) frames.current.push(x) } // a slow computer skips no reading
        if (!recording) k = 0; else k = next
        f = sampleAt(source.sample, next); if (!f) { cancelAnimationFrame(raf); finish(); return }
      } else { f = camera.read(); if (f === undefined) return; if (recording && state.current.from == null) state.current.from = f.t }
      const c = canvas.current, ctx = c?.getContext('2d'); if (!ctx) return
      if (c.width !== f.width || c.height !== f.height) { c.width = f.width; c.height = f.height }
      ctx.clearRect(0, 0, c.width, c.height)
      if (f.image) drawSkeleton(ctx, skeletonPlan(f.image, chain.current, LINES, { width: c.width, height: c.height }))
      const ok = Boolean(f.image) && visibleEnough(f.image, need); if (ok !== shown) { shown = ok; setSeen(ok) }
      if (recording) {
        const t = source.sample ? f.t : f.t - state.current.from; frames.current.push(f.image ? { ...f, t } : { ...f, t, image: [], world: [] })
        if (now - tick > 200) { tick = now; setSecs(t / 1000) }
        if (t > LONGEST * 1000) { cancelAnimationFrame(raf); finish() }
      }
    }
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [source, camera]) // eslint-disable-line react-hooks/exhaustive-deps

  const say = phase === 'count' ? `Starting in ${count}` : phase === 'record' ? `Recording, ${secs.toFixed(0)} s. About three calm repetitions are enough.` : source.camera && !camera.ready ? 'Loading the tracking model…' : seen ? 'Good, everything needed is visible.' : 'Step back until your shoulders, hips and the moving limb are in the picture.'
  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-2xl overflow-hidden rounded-3xl bg-ink">
        {source.camera && <video ref={camera.video} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" muted playsInline />}
        <canvas ref={canvas} className={`absolute inset-0 h-full w-full object-cover ${source.camera ? '-scale-x-100' : ''}`} aria-hidden />
        {phase === 'look' && <div className="pointer-events-none absolute inset-x-[27%] inset-y-[5%] rounded-[3rem] border-2 border-dashed border-white/50" aria-hidden />}
        {phase === 'count' && count > 0 && <p className="absolute inset-0 grid place-items-center text-8xl font-bold text-white" aria-hidden>{count}</p>}
        {phase === 'record' && <span className="absolute end-4 top-4 h-4 w-4 animate-pulse rounded-full bg-danger" aria-hidden />}
      </div>
      <p className="text-center font-semibold text-ink" role="status">{say}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {phase === 'look' && <button type="button" className="btn-primary" disabled={source.camera && !seen} onClick={() => { setCount(3); setPhase('count') }}>Start, with countdown</button>}
        {phase === 'record' && <button type="button" className="btn-primary" onClick={() => { const f = frames.current; frames.current = []; done.current(f) }}><Check aria-hidden /> Finish</button>}
        {source.sample && <button type="button" className="btn-secondary" onClick={() => done.current(sample(source.sample))}><FastForward aria-hidden /> Skip to the result</button>}
        <button type="button" className="btn-ghost" onClick={onCancel}><X aria-hidden /> Cancel</button>
      </div>
      <p className="text-center text-sm text-muted">{source.sample ? `Made-up sample: ${SAMPLES[source.sample].label}. No camera is used.` : 'Only body points are kept, in this page\'s memory. No video is saved or sent.'}</p>
    </div>
  )
}

export default function Capture({ source, choice, onDone, onCancel }) {
  const [problem, setProblem] = useState(''), [asked, setAsked] = useState(false)
  if (source.sample) return <Screen source={source} choice={choice} onDone={onDone} onCancel={onCancel} />
  if (problem || !asked) return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 rounded-3xl bg-paper p-6">
      {problem ? <p className="alert-error" role="alert">{problem}</p> : <><h4 className="text-lg font-semibold text-ink">Use the camera?</h4><p className="text-body">The browser will ask for permission. The picture is only shown on this screen; it is never saved or sent. Stand about two to three metres away.</p></>}
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-primary" onClick={() => { setProblem(''); setAsked(true) }}><Camera aria-hidden /> {problem ? 'Try again' : 'Turn on the camera'}</button><button type="button" className="btn-ghost" onClick={onCancel}>Back</button></div>
    </div>
  )
  return <CameraView onProblem={(x) => { setProblem(x); setAsked(false) }}>{(camera) => <Screen source={source} choice={choice} camera={camera} onDone={onDone} onCancel={onCancel} />}</CameraView>
}
