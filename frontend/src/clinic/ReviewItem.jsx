// =============================================================================
// ReviewItem.jsx — one thing a patient reported, asked or stopped, or a plain
// fact about their week (backend/src/data/review.js). Opening it decides
// nothing; only the buttons do, and every decision is kept with who and when.
// =============================================================================

import { useState } from 'react'
import { toast } from 'react-hot-toast'
import { CalendarX2, CameraOff, MessageCircleQuestion, Target, TriangleAlert } from 'lucide-react'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen } from '../program/format'

const ICON = { report: TriangleAlert, question: MessageCircleQuestion, missing: CalendarX2, quiet: CalendarX2, quality: Target, tracking: CameraOff }

export function reasonLines(item, t) {
  const c = t.clinic
  if (item.kind === 'question') return []
  if (item.kind !== 'report') return [{ missing: () => c.why.missing(item.unlogged, item.due), quality: () => c.why.quality(item.good, item.total), tracking: () => c.why.tracking(item.sessions), quiet: () => c.why.quiet }[item.kind]()]
  return item.reasons.map((r) => (r === 'pain' ? t.histPain(item.painScore) : r === 'incident' ? c.why.incident
    : `${t.care.outcome.stopped}${item.stopReason ? ` · ${t.care.coach.reasons[item.stopReason]}` : ''}`))
}

// show(view, extra): open that part of the patient's page
export default function ReviewItem({ item, nameOf, withPatient = true, onChanged, show }) {
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const [busy, setBusy] = useState(false)
  const Icon = ICON[item.kind]
  const decide = async (status) => {
    setBusy(true)
    try {
      await api('/physio/review', { method: 'POST', body: { ref: item.ref, status, eventAt: item.at } })
      onChanged()
    } catch (e) { toast.error(tr(e.message)); setBusy(false) }
  }
  const about = item.session ? { session: item.session } : {}
  const canReply = ['report', 'question'].includes(item.kind)
  return (
    <li className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${item.kind === 'report' ? 'bg-danger-tint text-danger' : item.kind === 'question' ? 'bg-info-tint text-info' : 'bg-amber-tint text-amber-ink'}`}><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {withPatient && <b className="text-ink" dir="auto">{item.patientName}</b>}
            <span className="text-sm font-semibold text-ink">{c.kinds[item.kind]}</span>
            <span className={`${item.resolved ? 'pill-ok' : item.status === 'open' ? 'pill-wait' : 'pill-quiet'} text-xs`}>{c.status[item.status]}</span>
          </div>
          <p className="text-sm text-muted">{fmtWhen(item.performedAt ?? item.at, locale)}{item.exerciseId && <> · <bdi>{nameOf(item)}</bdi> · {t[item.side]}</>}</p>
          {reasonLines(item, t).map((line) => <p key={line} className="text-ink">{line}</p>)}
          {(item.incident || item.text) && <p dir="auto" className="mt-1 whitespace-pre-wrap break-words rounded-2xl bg-paper px-3 py-2 text-sm text-ink">{item.incident || item.text}</p>}
          {item.reopened && <p className="mt-1 text-sm font-semibold text-amber-ink">{c.reopened}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:ps-[3.25rem]">
        <button className="btn-secondary" onClick={() => show(item.kind === 'question' ? 'messages' : 'results', about)}>{c.open}</button>
        {canReply && <button className="btn-secondary" onClick={() => show('messages', about)}>{c.reply}</button>}
        <button className="btn-ghost" onClick={() => show('program', { edit: '1' })}>{c.changePlan}</button>
        {!item.resolved && <>
          {item.status === 'open' && <button className="btn-ghost" disabled={busy} onClick={() => decide('acknowledged')}>{c.act.acknowledged}</button>}
          {item.kind !== 'question' && <button className="btn-secondary" disabled={busy} onClick={() => decide('reviewed')}>{c.act.reviewed}</button>}
          <button className="btn-ghost" disabled={busy} onClick={() => decide('handled')}>{c.act.handled}</button>
        </>}
      </div>
      {item.history.length > 0 && (
        <details className="text-sm sm:ps-[3.25rem]">
          <summary>{c.decisions}</summary>
          <ul className="mt-1">{item.history.map((h, i) => <li key={i}>{fmtWhen(h.at, locale)} · {c.status[h.status]} · <bdi>{h.byName}</bdi></li>)}</ul>
        </details>
      )}
    </li>
  )
}
