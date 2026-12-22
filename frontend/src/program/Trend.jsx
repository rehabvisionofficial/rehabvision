// =============================================================================
// Trend.jsx — the furthest and average angle of each session of one exercise,
// with the target that applied that day. Always has the same data as a table.
// Drawn left to right in every language, like the other charts.
// =============================================================================

import { useState } from 'react'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen } from './format'
import { trendOf } from './trendData'

const W = 640, H = 220, L = 40, R = 12, T = 14, B = 30

export default function Trend({ sessions, exercise }) {
  const { t, locale } = useLang()
  const c = t.care
  const [table, setTable] = useState(false)
  const { points, unmeasured } = trendOf(sessions, exercise)
  const day = (at) => fmtWhen(at, locale, undefined, { day: 'numeric', month: 'short' })
  const left = unmeasured > 0 && <p className="text-sm text-muted">{c.trendLeftOut(unmeasured)}</p>
  if (!points.length) return <div className="flex flex-col gap-2 text-sm"><p>{c.trendNone}</p>{left}</div>
  const grid = (
    <div className="overflow-x-auto">
      <table className="data-table border border-rule">
        <thead><tr><th scope="col">{t.thDate}</th><th scope="col">{c.furthestAngle}</th><th scope="col">{c.average}</th><th scope="col">{t.thTarget}</th><th scope="col">{t.reps}</th><th scope="col">{c.notes}</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.id}><td>{day(p.at)}</td>{[p.furthest, p.average, p.target].map((v, i) => <td key={i}><bdi dir="ltr">{v}°</bdi></td>)}<td>{p.reps}</td><td>{[p.planChanged && c.planChangedMark, p.gaps > 0 && c.gapsShort(p.gaps)].filter(Boolean).join(' · ') || '–'}</td></tr>)}</tbody>
      </table>
    </div>
  )
  if (points.length === 1) return <div className="flex flex-col gap-2 text-sm"><p>{c.trendOne}</p>{grid}{left}</div>
  const all = points.flatMap((p) => [p.furthest, p.average, p.target])
  const lo = Math.max(0, Math.floor((Math.min(...all) - 8) / 10) * 10)
  const hi = Math.min(180, Math.ceil((Math.max(...all) + 8) / 10) * 10)
  const x = (i) => L + ((W - L - R) * i) / (points.length - 1)
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo))
  const line = (f) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[f])}`).join('')
  // the target holds from one session to the next, so it steps
  const target = points.map((p, i) => (i ? `H${x(i)}V${y(p.target)}` : `M${x(0)},${y(p.target)}`)).join('')
  const every = Math.ceil(points.length / 6)
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm">{c.trendCaption(points.length)}</figcaption>
      {table ? grid : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.trendLabel(points[0].furthest, points.at(-1).furthest, points.length)} className="h-auto w-full rounded-2xl bg-paper" style={{ direction: 'ltr' }}>
          {[lo, (lo + hi) / 2, hi].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-rule" /><text x={L - 6} y={y(v) + 4} textAnchor="end" className="fill-muted text-[12px]">{Math.round(v)}°</text></g>)}
          {points.map((p, i) => p.planChanged && <line key={p.id} x1={x(i)} x2={x(i)} y1={T} y2={H - B} className="stroke-info" strokeDasharray="2 4" />)}
          <path d={target} fill="none" className="stroke-ink" strokeWidth="2" strokeDasharray="6 5" />
          <path d={line('average')} fill="none" className="stroke-info" strokeWidth="2" />
          <path d={line('furthest')} fill="none" className="stroke-accent" strokeWidth="2.5" />
          {points.map((p, i) => (
            <g key={p.id}><title>{`${day(p.at)}: ${p.furthest}° / ${p.average}° (${c.targetShort(p.target)})`}</title>
              <rect x={x(i) - 3.5} y={y(p.average) - 3.5} width="7" height="7" className="fill-info" />
              <circle cx={x(i)} cy={y(p.furthest)} r="5" className={p.gaps ? 'fill-white stroke-accent' : 'fill-accent'} strokeWidth="2.5" />
              {i % every === 0 && <text x={x(i)} y={H - 10} textAnchor={i === 0 ? 'start' : 'middle'} className="fill-muted text-[12px]">{day(p.at)}</text>}
            </g>
          ))}
        </svg>
      )}
      {!table && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
          <li className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />{c.furthestAngle}</li>
          <li className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 bg-info" />{c.average}</li>
          <li className="flex items-center gap-1.5"><i aria-hidden className="w-4 border-t-2 border-dashed border-ink" />{c.targetThen}</li>
          {points.some((p) => p.gaps > 0) && <li className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full ring-2 ring-accent" />{c.withGaps}</li>}
          {points.some((p) => p.planChanged) && <li className="flex items-center gap-1.5"><i aria-hidden className="h-3 border-s-2 border-dotted border-info" />{c.planChangedMark}</li>}
        </ul>
      )}
      <button type="button" className="btn-secondary self-start" onClick={() => setTable(!table)}>{table ? c.showChart : c.showTable}</button>
      {left}
      <p className="text-xs text-muted">{c.trendLimits}</p>
    </figure>
  )
}
