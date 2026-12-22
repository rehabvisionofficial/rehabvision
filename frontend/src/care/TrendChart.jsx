// =============================================================================
// TrendChart.jsx — the furthest angle of each camera session for ONE exercise and
// side, with the target that applied then. Points are only joined when the start
// angle, the direction and the measuring method were the same. Always with a table.
// The maths is in trend.js (tested).
// =============================================================================

import { useState } from 'react'
import { ChartLine, Table2 } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { onDay } from './text'
import { trendPoints } from './trend'

const W = 640, H = 260, L = 44, R = 12, T = 14, B = 34

export default function TrendChart({ sessions, name }) {
  const { t, locale } = useLang()
  const c = t.care
  const [table, setTable] = useState(false)
  const pts = trendPoints(sessions)
  if (!pts.length) return <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{c.trendNone}</p>

  const t0 = pts[0].at, t1 = pts.at(-1).at
  const lo = Math.max(0, Math.floor((Math.min(...pts.flatMap((p) => [p.angle, p.target])) - 10) / 10) * 10)
  const hi = Math.min(180, Math.ceil((Math.max(...pts.flatMap((p) => [p.angle, p.target])) + 10) / 10) * 10)
  const x = (at) => (t1 === t0 ? (L + W - R) / 2 : L + ((at - t0) / (t1 - t0)) * (W - L - R))
  const y = (deg) => T + (1 - (deg - lo) / (hi - lo)) * (H - T - B)
  const step = hi - lo > 80 ? 30 : hi - lo > 40 ? 20 : 10
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step)

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm text-muted">{c.trendIntro}</figcaption>
      {pts.length === 1 && <p className="well text-sm">{c.trendOne}</p>}
      {table ? (
        <div className="overflow-x-auto rounded-2xl ring-1 ring-rule" tabIndex={0} role="region" aria-label={c.table}>
          <table className="data-table">
            <thead><tr>{[c.thDate, c.thBest, c.thTarget, c.thReps, c.thReached, c.thVersion].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{pts.map((p) => <tr key={p.id}><td>{onDay(p.at, locale)}</td><td>{p.angle}°</td><td>{p.target}°</td><td><bdi dir="ltr">{p.total} / {p.planned ?? '–'}</bdi></td><td>{p.good}</td><td>{p.version ?? '–'}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <svg dir="ltr" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.trendLabel(name, pts.length)} className="w-full rounded-2xl bg-white ring-1 ring-rule">
          {ticks.map((d) => <g key={d}><line x1={L} x2={W - R} y1={y(d)} y2={y(d)} className="stroke-rule" /><text x={L - 8} y={y(d) + 4} textAnchor="end" className="fill-muted text-[13px]">{d}°</text></g>)}
          {pts.map((p, i) => i > 0 && p.version !== pts[i - 1].version && <line key={`v${p.id}`} x1={(x(p.at) + x(pts[i - 1].at)) / 2} x2={(x(p.at) + x(pts[i - 1].at)) / 2} y1={T} y2={H - B} className="stroke-info" strokeDasharray="3 5" strokeWidth="1.5" />)}
          {pts.map((p, i) => i > 0 && p.joined && <line key={`l${p.id}`} x1={x(pts[i - 1].at)} y1={y(pts[i - 1].angle)} x2={x(p.at)} y2={y(p.angle)} className="stroke-accent" strokeWidth="2.5" />)}
          {pts.map((p) => (
            <g key={p.id}>
              <line x1={x(p.at) - 9} x2={x(p.at) + 9} y1={y(p.target)} y2={y(p.target)} className="stroke-amber-ink" strokeWidth="2.5" />
              <circle cx={x(p.at)} cy={y(p.angle)} r="6" className={p.gaps ? 'fill-white stroke-accent' : 'fill-accent stroke-white'} strokeWidth="2.5"><title>{`${onDay(p.at, locale)}: ${p.angle}° (${c.targetThen(p.target)})`}</title></circle>
            </g>
          ))}
          <text x={L} y={H - 10} className="fill-muted text-[13px]">{onDay(t0, locale)}</text>
          {t1 !== t0 && <text x={W - R} y={H - 10} textAnchor="end" className="fill-muted text-[13px]">{onDay(t1, locale)}</text>}
        </svg>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-muted">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />{c.thBest}</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-[3px] w-4 bg-amber-ink" />{c.thTarget}</span>
        {pts.some((p) => p.gaps) && <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full border-2 border-accent" />{c.trendGap}</span>}
        {new Set(pts.map((p) => p.version)).size > 1 && <span className="flex items-center gap-1.5"><i aria-hidden className="h-3 border-s-2 border-dashed border-info" />{c.trendMark}</span>}
        <button type="button" className="btn-ghost ms-auto px-3" onClick={() => setTable(!table)}>{table ? <ChartLine aria-hidden /> : <Table2 aria-hidden />} {table ? c.chart : c.table}</button>
      </div>
      {pts.some((p, i) => i > 0 && !p.joined) && <p className="text-xs text-muted">{c.trendMixed}</p>}
    </figure>
  )
}
