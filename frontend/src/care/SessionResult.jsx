// =============================================================================
// SessionResult.jsx — one result, shown the same way to the patient and the
// physiotherapist: "6 planned · 12 recorded · 7 reached target", the furthest
// angle (highest or lowest, depending on the exercise), what the average means,
// lost sight of the camera kept apart from missed repetitions, and a chart with
// a table next to it. Works on a fresh summary and on a saved session.
// =============================================================================

import { useState } from 'react'
import { ChartColumn, Hand, Table2, TriangleAlert } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import RepChart from '../components/RepChart'
import { sessionStats, formatDuration } from '../pose/sessionStats'
import { painUnsure } from './text'

export function RecordedLine({ session }) {
  const { t } = useLang()
  const s = sessionStats(session)
  if (session.source === 'self_report') return <>{t.care.byHand}</>
  if (!s.total) return <>{t.care.noMeasure}</>
  return <bdi>{s.planned ? t.care.recorded(s.planned, s.total, s.good) : `${s.good} / ${s.total}`}</bdi>
}

export function EndedChip({ session }) {
  const { t } = useLang()
  if (!session.endReason || session.endReason === 'finished') return null
  return <span className="pill-wait text-xs">{t.care.ended[session.endReason]}</span>
}

export function Fact({ label, value, note }) {
  return (
    <div className="min-w-0 rounded-2xl bg-paper px-4 py-3">
      <dt className="break-words text-sm font-medium text-muted [hyphens:auto]">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums text-ink"><bdi>{value}</bdi></dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  )
}

export default function SessionResult({ session, dark = false }) {
  const { t } = useLang()
  const c = t.care
  const [table, setTable] = useState(false)
  const s = sessionStats(session)
  const time = formatDuration(s.durationSec)
  const target = session.plan?.targetAngle

  if (session.source === 'self_report') {
    return <p className="notice"><Hand aria-hidden /> <span><b>{c.byHand}.</b> {c.byHandWhy}</span></p>
  }
  return (
    <div className={`flex flex-col gap-4 ${dark ? 'text-white' : ''}`}>
      {s.total === 0 ? (
        <p className="well text-sm"><b>{c.noMeasure}.</b> {c.noMeasureWhy}</p>
      ) : (
        <>
          <p className="text-base font-semibold text-ink"><RecordedLine session={session} /> <span className="text-sm font-normal text-muted">({c.byCamera})</span></p>
          {s.planned && s.total > s.planned && <p className="-mt-2 text-sm text-muted">{c.extra(s.total - s.planned)}</p>}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
            {s.bestAngle != null && <Fact label={s.grows ? c.highest : c.lowest} value={`${s.bestAngle}°`} note={c.targetThen(target)} />}
            {s.averageAngle != null && <Fact label={c.average} value={`${s.averageAngle}°`} />}
            {time && <Fact label={t.sumTime} value={time} />}
          </dl>
          {s.peaks.length === 0 ? <p className="text-sm text-muted">{c.noList}</p> : (
            <>
              {table ? <RepTable session={session} /> : <RepChart peaks={s.peaks} reps={session.reps} plan={session.plan} />}
              <button type="button" className="btn-ghost -mt-2 self-start px-3" onClick={() => setTable(!table)}>
                {table ? <ChartColumn aria-hidden /> : <Table2 aria-hidden />} {table ? c.chart : c.table}
              </button>
              <p className="text-xs leading-relaxed text-muted">{c.reachedWhy} {c.averageWhy(s.total, s.grows)}</p>
            </>
          )}
        </>
      )}
      {session.trackingGaps > 0 && <p className="text-sm text-muted">{c.gaps(session.trackingGaps, Math.round((session.lostMs ?? 0) / 1000))}</p>}
    </div>
  )
}

function RepTable({ session }) {
  const { t } = useLang()
  const c = t.care
  return (
    <div className="max-h-80 overflow-auto rounded-2xl ring-1 ring-rule" tabIndex={0} role="region" aria-label={c.table}>
      <table className="data-table">
        <thead><tr><th scope="col">{c.rep}</th><th scope="col">{c.angle}</th><th scope="col">{c.reachedCol}</th></tr></thead>
        <tbody>{session.reps.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.sides ? <bdi>{t.left} {Math.round(r.sides.left)}° · {t.right} {Math.round(r.sides.right)}°</bdi> : `${Math.round(r.peakAngle)}°`}</td><td>{r.reachedTarget ? c.yes : c.no}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

// What the patient said about it. "No answer" stays "no answer", never 0.
export function SessionReport({ session }) {
  const { t } = useLang()
  const c = t.care
  const rows = [
    [c.pain, session.painScore == null ? c.noAnswer : `${session.painScore}/10${painUnsure(session) ? ` (${c.painUnsure})` : ''}`],
    session.difficulty && [c.difficultyLabel, c.difficulty[session.difficulty]],
    session.barrier && [c.barrier, c.barriers[session.barrier]],
  ].filter(Boolean)
  return (
    <div className="flex flex-col gap-2 text-sm">
      <dl className="flex flex-wrap gap-x-6 gap-y-1">
        {rows.map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-muted">{k}:</dt><dd className={`font-semibold ${k === c.pain && session.painScore >= 7 ? 'text-danger' : 'text-ink'}`}>{v}</dd></div>)}
      </dl>
      {session.incident && <p className="flex gap-2 rounded-2xl bg-danger-tint px-4 py-3 text-danger"><TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /><span><b>{c.problem}:</b> <bdi>{session.incident}</bdi></span></p>}
      {session.note && <p className="rounded-2xl bg-info-tint px-4 py-3 text-ink"><b>{c.note}:</b> <bdi>{session.note}</bdi></p>}
    </div>
  )
}
