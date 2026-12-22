// =============================================================================
// SessionDetail.jsx — one past exercise, read the same way by the patient, the
// physio and on paper: planned / recorded / reached the target of that day, the
// angles, what could not be measured, and the patient's own report.
// =============================================================================

import { useState } from 'react'
import { BadgeCheck, MessageSquareText } from 'lucide-react'
import RepChart from '../components/RepChart'
import { useLang } from '../i18n/AppLanguage'
import { formatDuration } from '../pose/sessionStats'
import { fmtWhen, sessionFacts } from './format'

export function RepTable({ session, t }) {
  return (
    <div className="overflow-x-auto">
      <table className="data-table w-auto min-w-[16rem] border border-rule">
        <thead><tr><th scope="col">{t.care.rep}</th><th scope="col">{t.care.furthestAngle}</th><th scope="col">{t.care.reachedQ(session.plan.targetAngle)}</th></tr></thead>
        <tbody>{session.reps.map((r, i) => <tr key={i}><td>{i + 1}</td><td><bdi dir="ltr">{r.peakAngle}°</bdi></td><td>{r.reachedTarget ? t.care.yes : t.care.no}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

const Row = ({ label, children }) => <div className="flex flex-wrap justify-between gap-x-4 border-b border-rule py-1.5 last:border-0"><dt className="text-muted">{label}</dt><dd className="font-semibold text-ink">{children}</dd></div>

// forPhysio: says "the patient" instead of "you"; print: table always, no buttons;
// hideReport: leaves out what the patient said (a choice on the printed report)
export default function SessionDetail({ session, forPhysio = false, print = false, hideReport = false }) {
  const { t, locale } = useLang()
  const c = t.care
  const [table, setTable] = useState(false)
  const f = sessionFacts(session, t)
  const { stats, grows } = f
  const time = formatDuration(stats.durationSec)
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-base font-semibold text-ink">{f.text}</p>
      {f.notes.map((n) => <p key={n}>{n}</p>)}
      <dl>
        {session.outcome && <Row label={c.result}>{c.outcome[session.outcome]}{session.stopReason ? ` · ${c.coach.reasons[session.stopReason]}` : ''}</Row>}
        <Row label={c.source}>{f.self ? c.sourceSelf : c.sourceCamera}</Row>
        <Row label={c.targetThen}><bdi dir="ltr">{session.plan?.startAngle}° → {session.plan?.targetAngle}°</bdi></Row>
        {stats.bestAngle != null && <Row label={grows ? c.highest : c.lowest}><bdi dir="ltr">{stats.bestAngle}°</bdi></Row>}
        {stats.averageAngle != null && <Row label={c.average}><bdi dir="ltr">{stats.averageAngle}°</bdi></Row>}
        {time && <Row label={t.sumTime}><bdi dir="ltr">{time}</bdi></Row>}
      </dl>
      {stats.averageAngle != null && <p className="text-xs text-muted">{c.averageHelp}</p>}
      {stats.peaks.length > 0 && (print ? <RepTable session={session} t={t} /> : (
        <>
          {table ? <RepTable session={session} t={t} /> : <RepChart peaks={stats.peaks} reps={session.reps} plan={session.plan} />}
          <button type="button" className="btn-secondary self-start" onClick={() => setTable(!table)}>{table ? c.showChart : c.showTable}</button>
        </>
      ))}
      {!hideReport && (
      <div className="rounded-2xl bg-paper px-4 py-3">
        <h4 className="font-semibold text-ink">{forPhysio ? c.patientSaid : c.youSaid}</h4>
        {session.painScore == null && !session.incident && !session.difficulty ? <p className="text-muted">{c.nothingSaid}</p> : (
          <ul>
            {session.painScore != null && <li className={session.painScore >= 7 ? 'font-semibold text-danger' : ''}>{t.histPain(session.painScore)}</li>}
            {session.difficulty && <li>{c.difficulty[session.difficulty]}</li>}
            {session.incident && <li dir="auto" className="whitespace-pre-wrap">{session.incident}</li>}
          </ul>
        )}
      </div>
      )}
      {session.reviewed && <p className="flex items-center gap-2 text-success"><BadgeCheck aria-hidden className="h-4 w-4 shrink-0" />{c.reviewedBy(session.reviewed.by, fmtWhen(session.reviewed.at, locale))}</p>}
      {(session.replies ?? []).map((r) => (
        <blockquote key={r.createdAt} className="rounded-2xl border-s-4 border-accent bg-accent-tint px-4 py-3">
          <p className="flex items-center gap-2 text-xs font-semibold text-accent-hover"><MessageSquareText aria-hidden className="h-4 w-4" />{r.authorName} · {fmtWhen(r.createdAt, locale)}</p>
          <p dir="auto" className="mt-1 whitespace-pre-wrap text-ink">{r.text}</p>
        </blockquote>
      ))}
    </div>
  )
}
