// =============================================================================
// Diagnostics.jsx — for developers only: what the repetition recognition sees and why it decided.
// Not part of a normal build for patients (see ExerciseCoach.jsx). To open it in a developer
// preview add  ?diagnostics  to the address. English only.
// It keeps numbers in memory while the exercise is open; nothing is sent or stored. "Save numbers"
// writes a file on this computer: angles, times and decisions, without names, dates or pictures.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { probe } from './probe'

const WINDOW = 15000 // ms shown in the graph
const KEEP = 18000 // measured pictures kept for saving: ten minutes at 30 a second
const NAMES = { waiting: 'waiting for the start', ready: 'at the start', out: 'on the way there', target: 'at the target', holding: 'holding', returning: 'coming back', lost: 'out of sight' }
const f = (v, n = 0) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(n))

export default function Diagnostics() {
  const data = useRef({ samples: [], attempts: [], plan: null, config: null, last: null, ms: [] })
  const [, redraw] = useState(0), [frozen, setFrozen] = useState(false), [at, setAt] = useState(null)
  const still = useRef(false); still.current = frozen

  useEffect(() => {
    const d = data.current
    probe.current = ({ step, plan, config, modelMs, countMs }) => {
      d.plan = plan; d.config = config
      const { live } = step
      d.samples.push({ t: step.t, raw: live.seen ? live.raw : null, angle: live.seen ? live.angle : null, p: live.p, speed: live.speed, state: step.state, spike: live.spike })
      if (d.samples.length > KEEP) d.samples.shift()
      d.ms.push([modelMs, countMs]); if (d.ms.length > 60) d.ms.shift()
      if (step.attempt) { d.attempts.push({ ...step.attempt, at: step.t }); if (d.attempts.length > 500) d.attempts.shift() }
      d.last = step
    }
    const id = setInterval(() => { if (!still.current) redraw((n) => n + 1) }, 150)
    return () => { probe.current = null; clearInterval(id) }
  }, [])

  const d = data.current, now = d.samples.at(-1)?.t ?? 0, live = d.last?.live ?? {}, last = d.attempts.at(-1), m = last?.measures
  const recent = d.samples.slice(-60), fps = recent.length > 5 ? ((recent.length - 1) * 1000) / (recent.at(-1).t - recent[0].t) : null
  const mean = (i) => (d.ms.length ? d.ms.reduce((s, x) => s + x[i], 0) / d.ms.length : null)

  const save = () => {
    const t0 = d.samples[0]?.t ?? 0, { exerciseId, side, startAngle, targetAngle } = d.plan
    const file = {
      about: 'RehabVision repetition diagnostics. Numbers only: no name, date, picture or body points.',
      plan: { exercise: exerciseId.startsWith('custom') ? 'custom' : exerciseId, side, startAngle, targetAngle }, config: d.config,
      samples: d.samples.map((s) => [Math.round(s.t - t0), s.raw == null ? null : +s.raw.toFixed(1), s.angle == null ? null : +s.angle.toFixed(1), s.state]),
      attempts: d.attempts.map(({ at: end, from, to, ...a }) => ({ ...a, from: Math.round(from - t0), to: Math.round(to - t0), judgedAt: Math.round(end - t0), measures: a.measures && { ...a.measures, peakAt: Math.round(a.measures.peakAt - t0) } })),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' })), a = document.createElement('a')
    a.href = url; a.download = 'repetition-diagnostics.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (!d.plan) return <section dir="ltr" lang="en" className="card p-4 text-sm text-muted" data-diagnostics>Developer view: starts with the exercise.</section>

  const rows = [
    ['State', NAMES[d.last.state]], ['Counted', d.last.reps], ['Measured angle', `${f(live.raw, 1)}°`], ['Filtered angle', `${f(live.angle, 1)}°`],
    ['Start and target', `${d.plan.startAngle}° to ${d.plan.targetAngle}°`], ['Progress', `${f(live.p * 100)} %`], ['Speed', `${f(live.speed)}°/s`], ['Held', `${f(live.held / 1000, 1)} s`],
    ['Pictures a second', f(fps, 1)], ['Body model', `${f(mean(0), 1)} ms`], ['Counting', `${f(mean(1), 2)} ms`], ['Numbers kept', `${d.samples.length} of ${KEEP}`],
  ]
  const judged = m && [
    ['Way covered', `${f(m.peakProgress * 100)} %, up to ${m.peakAngle}°`], ['Time in all', `${f(m.totalMs / 1000, 1)} s`], ['Moving there / back', `${f(m.outMs / 1000, 1)} s / ${f(m.backMs / 1000, 1)} s`],
    ['Speed, average / highest', `${m.averageSpeed} / ${m.peakSpeed}°/s`], ['Direct way there / back', `${f(m.efficiencyOut, 2)} / ${f(m.efficiencyBack, 2)}`], ['Turns', m.reversals], ['Quarters seen there / back', `${m.quartersOut} / ${m.quartersBack ?? '–'}`],
    ['Out of sight', `${m.gaps} times, ${f(m.hiddenWay * 100)} % of the way`], ['Difference from the recording', f(m.similarity, 2)],
    ['Other joints', m.others.map((o) => `${o.joint} ${o.observable ? `${o.change}° (${o.verdict})` : 'not visible'}`).join(', ') || '–'],
    ['Test score, not clinical', last.quality ? `${last.quality.score} of 100, certainty ${f(last.quality.confidence * 100)} %` : '–'],
    ['Its parts', last.quality ? Object.entries(last.quality.parts).map(([k, v]) => `${k} ${v == null ? 'not seen' : f(v, 2)}`).join(', ') : '–'],
  ]
  return (
    <section dir="ltr" lang="en" className="card flex flex-col gap-4 p-4 text-sm text-ink" data-diagnostics>
      <div className="flex flex-wrap items-center gap-2"><h3 className="me-auto font-semibold">Developer view</h3>
        <button type="button" className="btn-secondary" aria-pressed={frozen} onClick={() => setFrozen(!frozen)}>{frozen ? 'Go on' : 'Freeze the graph'}</button>
        <button type="button" className="btn-secondary" onClick={save}>Save numbers</button></div>
      <Graph d={d} now={now} at={at} setAt={setAt} />
      <Facts rows={rows} />
      <div data-last-attempt><h4 className="mb-1 font-semibold">Last attempt: {last ? `${last.counted ? '✓ counted' : '✕ not counted'} (${last.kind}${last.reason ? `, reason: ${last.reason}${last.detail ? ` ${last.detail}` : ''}` : ''})` : 'none yet'}</h4>
        {last?.notes.length > 0 && <p className="text-muted">Noted: {last.notes.map((n) => n.note + (n.joint ? ` ${n.joint}` : '')).join(', ')}</p>}
        {judged && <Facts rows={judged} />}</div>
    </section>
  )
}

const Facts = ({ rows }) => <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">{rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>

// Dots: as measured. Line: filtered. Broken where nothing was seen, never drawn through.
function Graph({ d, now, at, setAt }) {
  const W = 760, H = 270, L = 40, R = 10, top = 26, base = 206, { startAngle, targetAngle } = d.plan, { zone, reach } = d.config, span = targetAngle - startAngle
  const shown = d.samples.filter((s) => s.t > now - WINDOW), from = now - WINDOW
  const lo = Math.max(0, Math.min(startAngle, targetAngle) - 20), hi = Math.min(180, Math.max(startAngle, targetAngle) + 25)
  const x = (t) => L + ((t - from) / WINDOW) * (W - L - R), y = (a) => base - ((Math.min(hi, Math.max(lo, a)) - lo) / (hi - lo)) * (base - top)
  const line = useMemo(() => { let out = '', pen = false; for (const s of shown) { if (s.angle == null) { pen = false; continue } out += `${pen ? 'L' : 'M'}${x(s.t).toFixed(1)} ${y(s.angle).toFixed(1)}`; pen = true } return out }, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  const phases = []; for (const s of shown) { if (phases.at(-1)?.state === s.state) phases.at(-1).to = s.t; else phases.push({ state: s.state, from: phases.at(-1)?.to ?? s.t, to: s.t }) }
  const band = (a, b) => ({ x: L, width: W - L - R, y: Math.min(y(a), y(b)), height: Math.abs(y(a) - y(b)) })
  const grid = []; for (let v = Math.ceil(lo / 30) * 30; v <= hi; v += 30) grid.push(v)
  const point = at == null ? null : shown.reduce((best, s) => (Math.abs(s.t - at) < Math.abs((best?.t ?? Infinity) - at) ? s : best), null)
  const aim = (e) => { const box = e.currentTarget.getBoundingClientRect(); setAt(from + ((((e.clientX - box.left) / box.width) * W - L) / (W - L - R)) * WINDOW) }
  return (
    <figure className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl bg-white ring-1 ring-rule" role="img" aria-label="The angle over the last 15 seconds, with the start area, the target area, the phases and the decisions" onPointerMove={aim} onPointerLeave={() => setAt(null)}>
        <rect {...band(startAngle - Math.sign(span) * 20, startAngle + span * zone)} fill="#64748B" opacity="0.1" /><rect {...band(startAngle + span * reach, targetAngle + Math.sign(span) * 25)} fill="#087F73" opacity="0.12" />
        {grid.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#DCE5ED" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#475569">{v}°</text></g>)}
        <text x={L + 6} y={y(startAngle + (span * zone) / 2) + 4} fontSize="12" fill="#475569">start area</text>
        <line x1={L} x2={W - R} y1={y(targetAngle)} y2={y(targetAngle)} stroke="#087F73" strokeDasharray="5 4" /><text x={L + 6} y={y(targetAngle) - 5} fontSize="12" fill="#475569">target</text>
        {shown.map((s) => s.raw != null && <circle key={s.t} cx={x(s.t)} cy={y(s.raw)} r="1.6" fill="#64748B" opacity="0.6" />)}
        <path d={line} fill="none" stroke="#2563EB" strokeWidth="2" strokeLinejoin="round" />
        {d.attempts.filter((a) => a.at > from).map((a) => <g key={a.at}><line x1={x(a.at)} x2={x(a.at)} y1={top} y2={base} stroke={a.counted ? '#087F73' : '#B42318'} /><text x={Math.min(W - 60, x(a.at))} y="17" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0F172A">{a.counted ? '✓ counted' : `✕ ${a.reason}`}</text></g>)}
        {phases.map((p) => <g key={p.to}><rect x={x(p.from) + 1} width={Math.max(1, x(p.to) - x(p.from) - 2)} y={base + 8} height="20" rx="4" fill="#E2E8F0" />{x(p.to) - x(p.from) > p.state.length * 7 + 6 && <text x={(x(p.from) + x(p.to)) / 2} y={base + 22} textAnchor="middle" fontSize="12" fill="#334155">{p.state}</text>}</g>)}
        {[15, 10, 5, 0].map((s) => <text key={s} x={x(now - s * 1000)} y={H - 10} textAnchor={s === 15 ? 'start' : s ? 'middle' : 'end'} fontSize="12" fill="#475569">{s ? `${s} s ago` : 'now'}</text>)}
        {point && <g pointerEvents="none"><line x1={x(point.t)} x2={x(point.t)} y1={top} y2={base} stroke="#475569" />
          <g transform={`translate(${Math.min(W - 176, x(point.t) + 8)} ${top + 6})`}><rect width="166" height="56" rx="8" fill="#fff" stroke="#CBD5E1" />
            <text x="10" y="18" fontSize="12" fill="#0F172A">measured {f(point.raw, 1)}°</text><text x="10" y="33" fontSize="12" fill="#0F172A">filtered {f(point.angle, 1)}°</text><text x="10" y="48" fontSize="12" fill="#475569">{NAMES[point.state]}{point.spike ? ', spike' : ''}</text></g></g>}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />measured</span><span className="flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-4 bg-[#2563EB]" />filtered, used for counting</span>
        <span>Grey area: start. Green area: target reached. Gaps: nothing was measured.</span></figcaption>
    </figure>
  )
}
