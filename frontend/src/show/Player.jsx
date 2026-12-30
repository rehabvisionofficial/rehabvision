// Player.jsx — plays one demonstration (loaded by ExerciseDemo.jsx when it comes into view).
// Someone who asked their device for less motion sees the target position, still, and can press play.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { loadBody } from '../body/model'
import { demoOf } from './demo'
import { Note } from './ExerciseDemo'
import { makeTheatre } from './theatre'

let figure = null // downloaded once per visit
const theFigure = () => (figure ??= loadBody().catch((e) => { figure = null; throw e }))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Player({ plan, entry, name, editing, wait }) {
  const { t } = useLang(), c = t.care.figure
  const holder = useRef(null), stage = useRef(null), clock = useRef(0)
  const [state, setState] = useState('loading'), [playing, setPlaying] = useState(() => !calm())
  const { exerciseId, side, rhythm, startAngle, targetAngle } = plan, hold = plan.recognition?.holdSec ?? plan.holdSeconds
  const demo = useMemo(() => demoOf({ exerciseId, side, rhythm, startAngle, targetAngle, holdSeconds: hold, movement: plan.movement }, entry), [exerciseId, side, rhythm, startAngle, targetAngle, hold, plan.movement, entry])
  const latest = useRef(demo); latest.current = demo
  const possible = Boolean(demo)

  // one picture for as long as it is on screen; another exercise or angle only changes what it shows
  useEffect(() => {
    if (!possible) return
    const el = holder.current, canvas = document.createElement('canvas')
    canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing'
    let live = true, box
    theFigure().then((file) => {
      if (!live) return
      el.append(canvas)
      const play = makeTheatre(canvas, file, latest.current)
      stage.current = play
      const fit = () => { if (el.clientWidth && el.clientHeight) play.size(el.clientWidth, el.clientHeight) }
      box = new ResizeObserver(fit); box.observe(el); fit()
      canvas.addEventListener('webglcontextlost', () => { if (live) setState('failed') })
      setState('ready')
    }).catch((e) => { console.error(e); if (live) setState('failed') })
    return () => { live = false; box?.disconnect(); stage.current?.dispose(); stage.current = null; canvas.remove(); setState('loading') }
  }, [possible])

  useEffect(() => {
    if (state !== 'ready' || !demo || !stage.current) return
    stage.current.change(demo)
    if (!playing) { if (!clock.current || clock.current > demo.total) clock.current = demo.peak; stage.current.show(clock.current); return }
    let frame, before = null
    const tick = (now) => {
      if (before !== null) clock.current = (clock.current + Math.min(0.1, (now - before) / 1000)) % demo.total
      before = now
      stage.current?.show(clock.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [state, demo, playing])

  if (!demo) return <Note>{!editing ? c.none : [startAngle, targetAngle].some((v) => v === '' || v == null) || Number(startAngle) === Number(targetAngle) ? c.choose : c.unknown}</Note>
  if (state === 'failed') return <Note>{c.failed}</Note>
  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-paper">
        <div ref={holder} className="aspect-[4/3] w-full sm:aspect-[16/10]" role="img" aria-label={c.label(name)} />
        {state === 'loading' && <div className="absolute inset-0">{wait}</div>}
        {state === 'ready' && (
          <button type="button" className="btn-secondary absolute bottom-2 end-2 px-3" onClick={() => setPlaying(!playing)} aria-label={playing ? c.pause : c.play}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
        )}
      </div>
      <figcaption className="mt-1.5 text-sm text-muted">{demo.note && <b className="block font-semibold text-ink">{c[demo.note]}</b>} {editing ? (demo.note === 'recorded' ? null : c.physio) : <>{demo.note !== 'recorded' && c.exact} {c.guide}</>}</figcaption>
    </>
  )
}
