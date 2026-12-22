// =============================================================================
// CareTeam.jsx — the patient's physio: messages, plan updates, rating, and (at
// the end, with what it means) disconnecting. Without a physio: the invitation.
// =============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, UsersRound } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import RateCard from '../components/physios/RateCard'
import FeedbackPanel from '../components/FeedbackPanel'
import useConfirm from '../components/useConfirm'
import { useLang } from '../i18n/AppLanguage'
import { diffPlans } from '../program/diff'
import PlanDiff from '../program/PlanDiff'
import Thread from '../program/Thread'
import { fmtDay, scheduleText } from '../program/format'
import { usePatient } from './context'
import InviteForm from './InviteForm'

export default function CareTeam() {
  const { user, setUser, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const { care, known, careError, loadCare, nameOf, milestone } = usePatient()
  const [confirm, confirmDialog] = useConfirm()
  const [error, setError] = useState('')
  const [extra, setExtra] = useState([]) // sent just now

  // Opening this page is reading the answers
  useEffect(() => { if (care.unread > 0) api('/patient/messages/read', { method: 'POST' }).then(loadCare).catch(() => {}) }, [care.unread, loadCare])

  const messages = [...care.messages, ...extra.filter((m) => !care.messages.some((x) => x._id === m._id))]
  const plans = [...care.versions].reverse()

  const disconnect = async () => {
    if (!await confirm({ title: t.removePhysioTitle(user.physio.name), message: c.disconnectWhat, confirmLabel: t.removePhysio })) return
    try {
      const data = await api('/patient/physio', { method: 'DELETE' })
      setUser(data.user)
      loadCare()
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }

  return (
    <div className="flex flex-col gap-8">
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <section aria-labelledby="team-title">
        <h2 id="team-title" className="section-title">{t.myPhysio}</h2>
        {user.physio ? <p className="text-lg font-semibold text-ink">{user.physio.name} <bdi className="ms-1 text-sm font-medium text-muted" dir="ltr">({user.physio.publicId})</bdi></p> : <InviteForm />}
      </section>

      {(user.physio || messages.length > 0) && (
        <section aria-labelledby="msg-title">
          <h2 id="msg-title" className="section-title">{c.messages}</h2>
          {!known ? (careError ? <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed}</span><button className="btn-secondary" onClick={loadCare}>{t.histRetry}</button></div> : <div className="skeleton h-24" aria-label={t.loading} />)
            : <Thread me="patient" messages={messages} draftKey={`msgDraft:${user._id}`} disabledText={user.physio ? null : c.noSending}
              send={(body) => api('/patient/messages', { method: 'POST', body })} onSent={(m) => { setExtra((x) => [...x, m]); milestone('firstQuestion') }} />}
        </section>
      )}

      {plans.length > 0 && (
        <section aria-labelledby="plans-title">
          <h2 id="plans-title" className="section-title">{c.planUpdates}</h2>
          <ul className="flex flex-col divide-y divide-rule rounded-3xl ring-1 ring-rule">
            {plans.map((v, i) => (
              <li key={`${v.version}`} className="p-4 text-sm">
                <details>
                  <summary>{fmtDay(v.effectiveFrom, locale, { dateStyle: 'medium' })} · {v.physioName}{v.version === care.program?.version ? ` · ${c.current}` : ''}</summary>
                  <div className="mt-2 flex flex-col gap-2">
                    {v.message && <p dir="auto" className="whitespace-pre-wrap text-ink">{v.message}</p>}
                    <p>{scheduleText(v.schedule, t, locale)}</p>
                    <PlanDiff changes={diffPlans(plans[i + 1]?.exercises ?? [], v.exercises)} name={nameOf} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RateCard refreshKey={care.lastActivity} />
      <Link to="/physios" data-tour="physios" className="card card-hover flex items-center gap-4 p-5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-tint text-accent"><UsersRound aria-hidden className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1 break-words [hyphens:auto]"><span className="block text-lg font-semibold text-ink">{t.browsePhysios}</span><span className="block text-sm text-muted">{c.browseHelp}</span></span>
        <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-accent rtl:-scale-x-100" />
      </Link>
      <FeedbackPanel />
      {user.physio && (
        <details className="rounded-2xl px-4 py-3 ring-1 ring-rule">
          <summary>{c.disconnectTitle}</summary>
          <p className="my-3 text-sm">{c.disconnectWhat}</p>
          <button className="btn-danger ring-1 ring-danger/50" onClick={disconnect}>{t.removePhysio}</button>
        </details>
      )}
      {confirmDialog}
    </div>
  )
}
