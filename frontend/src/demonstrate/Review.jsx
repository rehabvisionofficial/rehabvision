// Review.jsx — EXPERIMENTAL. What was understood, what was left out and why, and the editable movement.

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pencil, RotateCcw, Save, Trash2 } from 'lucide-react'
import BodyEditor from '../body/BodyEditor'
import { TRACKS, WHY, analyze } from './analyze'
import { profileOf } from './profile'

const sideName = (s) => (s === 'left' ? 'Left' : 'Right')
const s1 = (ms) => (ms / 1000).toFixed(1)

function Plot({ r, trim, onToggle }) {
  const box = useRef(null), [W, setW] = useState(760)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width)))); o.observe(box.current); return () => o.disconnect() }, []) // the numbers stay readable on a phone
  const H = 210, L = 40, B = 26, { t, main } = r, end = t.at(-1) || 1, known = main.line.filter((x) => x != null)
  const lo = Math.max(0, Math.floor((Math.min(...known) - 8) / 20) * 20), hi = Math.ceil((Math.max(...known) + 8) / 20) * 20
  const x = (ms) => L + ((ms - t[0]) / (end - t[0])) * (W - L - 8), y = (v) => 10 + (1 - (v - lo) / (hi - lo)) * (H - B - 10)
  let d = '', pen = false; main.line.forEach((v, i) => { if (v == null) { pen = false; return } d += `${pen ? 'L' : 'M'}${x(t[i]).toFixed(1)} ${y(v).toFixed(1)}`; pen = true })
  const grid = []; for (let v = lo; v <= hi; v += (hi - lo) / 20 > 5 ? 40 : 20) grid.push(v)
  let n = 0
  return (
    <figure ref={box} className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl bg-white ring-1 ring-rule" role="img" aria-label={`${sideName(main.side)} ${TRACKS[main.movement].name.toLowerCase()} over time, from ${r.angles.start} to ${r.angles.end} degrees`}>
        {grid.map((v) => <g key={v}><line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} stroke="#DCE5ED" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#475569">{v}°</text></g>)}
        {r.reps.map((q, i) => <rect key={i} x={x(q.from)} width={Math.max(3, x(q.to) - x(q.from))} y="10" height={H - B - 10} rx="8" fill={q.out ? '#64748B' : '#087F73'} opacity={q.out ? 0.12 : 0.14} />)}
        {main.gaps.map(([a, b]) => <rect key={a} x={x(a)} width={x(b) - x(a)} y="10" height={H - B - 10} fill="#F2B33D" opacity="0.3" />)}
        <path d={d} fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinejoin="round" />
        {r.reps.map((q, i) => <text key={i} x={(x(q.from) + x(q.to)) / 2} y={H - B - 6} textAnchor="middle" fontSize="13" fontWeight="700" fill={q.out ? '#64748B' : '#06685F'}>{q.out ? '–' : ++n}</text>)}
        {[0, 0.25, 0.5, 0.75, 1].map((u) => <text key={u} x={x(t[0] + (end - t[0]) * u)} y={H - 7} textAnchor={u === 0 ? 'start' : u === 1 ? 'end' : 'middle'} fontSize="12" fill="#475569">{s1(t[0] + (end - t[0]) * u)} s</text>)}
      </svg>
      <figcaption className="text-xs text-muted">Green: used. Grey: left out. Amber: the joint was hidden.{trim ? ' Only the part you kept is shown.' : ''}</figcaption>
      <ul className="flex flex-wrap gap-1.5" aria-label="Repetitions">{r.reps.map((q, i) => (
        <li key={i}><button type="button" disabled={Boolean(q.out) && q.out !== 'rejected'} aria-pressed={!q.out} onClick={() => onToggle(i)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${q.out ? 'bg-white text-muted ring-rule' : 'bg-accent-tint text-accent ring-accent-soft'}`}>{s1(q.from)} to {s1(q.to)} s: {q.out ? WHY[q.out] : `used, ${Math.round(q.start)}° to ${Math.round(q.peak)}°`}</button></li>))}</ul>
    </figure>
  )
}

export default function Review({ frames, choice: first, onSave, onRetry, onManual }) {
  const [opt, setOpt] = useState({ choice: first, trim: null, rejected: [], swap: false, include: {} }), [round, setRound] = useState(0)
  const [edited, setEdited] = useState(null), [name, setName] = useState(null), [checked, setChecked] = useState(false), [error, setError] = useState('')
  const r = useMemo(() => analyze(frames, opt), [frames, opt]), profile = useMemo(() => profileOf(r, frames, opt), [r, frames, opt]), last = frames.at(-1)?.t ?? 0, now = useRef(null); now.current = edited ?? r.motion
  const change = (x) => { setOpt((o) => ({ ...o, ...x })); setEdited(null); setChecked(false); setRound((n) => n + 1) }
  const [from, to] = opt.trim ?? [0, last], options = Object.entries(TRACKS)

  const joint = r.main ?? opt.choice
  const controls = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="field-label text-sm">Joint<select className="field-sm" value={joint?.movement ?? ''} onChange={(e) => change({ choice: { movement: e.target.value, side: joint?.side ?? 'right' }, rejected: [], include: {} })}>{!joint && <option value="">Choose</option>}{options.map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
      <label className="field-label text-sm">Side<select className="field-sm" value={joint?.side ?? 'right'} onChange={(e) => change({ choice: { movement: joint?.movement ?? 'elbow_flexion', side: e.target.value }, rejected: [], include: {} })}><option value="right">Right</option><option value="left">Left</option></select></label>
      <label className="field-label text-sm">Keep from (s)<input type="number" className="field-sm" min="0" max={s1(to)} step="0.1" value={from / 1000} onChange={(e) => change({ trim: [Math.max(0, Math.min(to - 700, Number(e.target.value) * 1000)), to], rejected: [] })} /></label>
      <label className="field-label text-sm">Keep until (s)<input type="number" className="field-sm" min={s1(from)} max={s1(last)} step="0.1" value={Math.round(to / 100) / 10} onChange={(e) => change({ trim: [from, Math.min(last, Math.max(from + 700, Number(e.target.value) * 1000))], rejected: [] })} /></label>
      <label className="flex items-center gap-2 text-sm font-medium text-ink sm:col-span-2 lg:col-span-4"><input type="checkbox" className="h-5 w-5" checked={opt.swap} onChange={(e) => change({ swap: e.target.checked, choice: null, rejected: [], include: {} })} /> Left and right are the wrong way round (mirror picture)</label>
    </div>
  )

  if (!r.ok) return (
    <div className="flex flex-col gap-4" data-review>
      <div className="notice bg-amber-tint text-amber-ink" role="alert" data-unreliable><span><strong>This recording cannot be used.</strong> {r.why}</span></div>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-primary" onClick={onRetry}><RotateCcw aria-hidden /> Record again</button><button type="button" className="btn-secondary" onClick={onManual}><Pencil aria-hidden /> Make it in the 3D editor instead</button></div>
      <details className="rounded-2xl bg-paper p-4"><summary className="cursor-pointer font-semibold text-ink">Choose the joint or a part of the recording yourself</summary><div className="pt-3">{controls}</div></details>
    </div>
  )
  const { seen } = r, around = (x, f = Math.round) => (r.good > 1 && f(x.low) !== f(x.high) ? ` (${f(x.low)} to ${f(x.high)})` : ''), phase = r.up ? ['Going up or bending', 'Coming back'] : ['Going down or straightening', 'Coming back']
  const limbs = Object.entries(Object.groupBy(r.joints, (j) => j.movement)).map(([m, l]) => `${TRACKS[m].name.toLowerCase()} (${l.length > 1 ? 'both' : l[0].side})`)
  const facts = [
    ['Sides', r.alternates ? 'Both, in turns' : r.side === 'both' ? 'Both together' : sideName(r.main.side)], [r.joints.length > 1 ? 'Joints moving as one' : 'Moving joint', limbs.join(', ') || TRACKS[r.main.movement].name.toLowerCase()], ['Start', `${r.angles.start}°${around(seen.start)}`], ['Peak', `${r.angles.end}°${around(seen.peak)}`], ['Range', `${Math.round(seen.amp.mid)}°${around(seen.amp)}`],
    [phase[0], `${s1(seen.going.mid)} s${around(seen.going, s1)}`], ['Pause at the peak', seen.hold.mid ? `${s1(seen.hold.mid)} s` : 'none'], [phase[1], `${s1(seen.back.mid)} s${around(seen.back, s1)}`], ['Repetitions used', `${r.good} of ${r.reps.length}`],
    ...(profile?.facing != null ? [['Turned from the camera', `about ${profile.facing}°`]] : []), ...(profile?.still.length ? [['Stayed still', profile.still.map((k) => TRACKS[k.slice(2)].name.toLowerCase()).join(', ')]] : []),
  ]
  return (
    <div className="flex flex-col gap-5" data-review>
      <div className={`notice ${r.sure ? 'bg-accent-tint text-accent' : 'bg-amber-tint text-amber-ink'}`} data-sure={r.sure}>
        <div><strong>{r.partial ? 'Partial draft.' : r.sure ? `${r.good} steady repetitions found.` : 'Please check this one closely.'}</strong> {r.sure ? 'The draft below is the middle of them. Check it before saving.' : <ul className="list-disc ps-5">{r.doubts.map((d) => <li key={d}>{d}</li>)}</ul>}</div>
      </div>
      {r.questions.map((q) => (
        <div key={q.text} className="flex flex-wrap items-center gap-2 rounded-2xl bg-paper p-4" data-question={q.kind}><p className="me-auto max-w-2xl font-medium text-ink">{q.text}</p>
          {q.kind === 'joint' ? q.options.map((o) => <button key={o.name} type="button" className="btn-secondary" onClick={() => change({ choice: { movement: o.movement, side: o.side }, rejected: [], include: {} })}>{o.name}</button>) : <button type="button" className="btn-secondary" onClick={() => change({ include: { ...opt.include, [q.id]: true } })}>Yes, add it</button>}</div>))}

      <section className="flex flex-col gap-4 rounded-3xl bg-paper p-4">
        <h4 className="font-semibold text-ink">What the camera saw</h4>
        {profile?.warnings.length > 0 && <div className="notice bg-amber-tint text-amber-ink" data-film><ul className="list-disc ps-5">{profile.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
        <Plot r={r} trim={opt.trim} onToggle={(i) => change({ rejected: opt.rejected.includes(i) ? opt.rejected.filter((x) => x !== i) : [...opt.rejected, i] })} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-semibold tabular-nums text-ink">{v}</dd></div>)}</dl>
        <p className="text-xs text-muted">Numbers in brackets are the smallest and largest, when the repetitions differ. These are camera estimates, not clinical measurements. Whether a phase is lifting or lowering against a load depends on the exercise, so that is yours to judge.</p>
        {r.also.length > 0 && <fieldset className="flex flex-col gap-1.5"><legend className="pb-1 text-sm font-semibold text-ink">Other joints that moved. Tick the ones that belong to the exercise.</legend>{r.also.map((a) => <label key={a.id} className="flex items-center gap-2 text-sm text-body"><input type="checkbox" className="h-5 w-5" checked={a.on} onChange={(e) => change({ include: { ...opt.include, [a.id]: e.target.checked } })} /> {a.name}, about {a.range}°, {a.turn ? 'when it is the other side’s turn' : a.on && a.how === 'path' ? 'in its own order, the same every time' : a.inTime > 0.8 ? 'in time with it' : a.inTime > 0.5 ? 'partly in time' : 'not in time'}</label>)}</fieldset>}
        {controls}
        <p className="text-xs text-muted">Changing something here makes a new draft from the recording and replaces your edits below.</p>
      </section>

      <section className="flex flex-col gap-3"><h4 className="font-semibold text-ink">The movement on the 3D body. Play it, turn it, change anything.</h4>
        <BodyEditor key={round} bare tracked={{ movement: r.main.movement, side: r.main.side }} motion={r.motion} onMotion={setEdited} /></section>

      <section className="flex flex-col gap-3 rounded-3xl bg-paper p-4">
        <h4 className="font-semibold text-ink">Save as a reusable exercise</h4>
        <label className="field-label">Name<input className="field" maxLength={80} value={name ?? r.name} onChange={(e) => setName(e.target.value)} dir="auto" /></label>
        <label className="flex items-start gap-3 text-sm font-medium text-ink"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-reviewed /> I played the movement and checked the joint, the side and the angles.</label>
        {error && <p className="alert-error" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={!checked} data-save-template onClick={() => { try { onSave({ name: name ?? r.name, motion: now.current, reviewed: checked, observed: { movement: r.main.movement, side: r.main.side, both: r.side === 'both', choice: r.alternates ? 'alternating' : r.side, parts: edited ? null : r.joints, start: r.angles.start, end: r.angles.end, reps: r.good, spread: [Math.round(seen.amp.low), Math.round(seen.amp.high)], seconds: [seen.going.mid, seen.hold.mid, seen.back.mid].map((x) => Math.round(x / 100) / 10), profile } }) } catch (e) { setError(e.message) } }}><Save aria-hidden /> Save in this browser</button>
          <button type="button" className="btn-ghost" onClick={onRetry}><RotateCcw aria-hidden /> Record again</button><button type="button" className="btn-ghost" onClick={onManual}><Trash2 aria-hidden /> Discard</button>
        </div>
        <p className="text-xs text-muted">Saving deletes the recorded points and keeps only the movement. It sets no goals and assigns nothing to anyone.</p>
      </section>
    </div>
  )
}
