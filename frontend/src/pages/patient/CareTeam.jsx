// CareTeam.jsx — who the patient is connected with, what that person can see, and
// (at the end, with what it means) how to disconnect.
import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, UserRound, UsersRound } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import { longDay } from '../../care/text'
import { isPausedOn } from '../../shared/schedule.js'
import useConfirm from '../../components/useConfirm'
import JoinPhysio from './JoinPhysio'
import Waitlist from './Waitlist'

export default function CareTeam() {
  const { user, setUser, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const { plan, reload } = usePlan()
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const pause = plan && isPausedOn(plan.pauses, plan.today) && plan.pauses.find((p) => p.from <= plan.today && (!p.until || plan.today <= p.until))

  const leave = async () => {
    if (!await confirm({ title: t.removePhysioTitle(user.physio.name), message: c.leaveText, confirmLabel: c.leaveSection })) return
    try {
      setUser((await api('/patient/physio', { method: 'DELETE' })).user)
      reload()
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h2 className="section-title mb-0">{c.navCare}</h2>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {user.physio ? (
        <section className="panel flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-accent-tint text-accent"><UserRound className="h-7 w-7" /></span>
            <div className="min-w-0"><p className="text-sm text-muted">{c.connected}</p><p className="text-xl font-bold text-ink">{user.physio.name}</p><bdi dir="ltr" className="text-sm text-muted">{user.physio.publicId}</bdi></div>
          </div>
          {pause && <p className="notice">{pause.until ? c.today.pausedUntil(longDay(pause.until, locale)) : c.today.pausedOpen}</p>}
          <p className="text-sm text-muted">{c.whatShared}</p>
        </section>
      ) : (
        <section className="hero-card"><h3 className="text-xl font-semibold">{c.today.unlinkedTitle}</h3><p>{c.today.unlinkedText}</p><JoinPhysio /></section>
      )}
      {!user.physio && <Waitlist />}
      <Link to="/physios" className="card card-hover flex items-center gap-4 p-5" data-tour="physios">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-tint text-accent"><UsersRound aria-hidden className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-semibold text-ink">{c.findOthers}</span><span className="block text-sm text-muted">{c.findOthersHelp}</span></span>
        <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-accent rtl:-scale-x-100" />
      </Link>
      {user.physio && (
        <section className="mt-6 border-t border-rule pt-6">
          <h3 className="font-semibold">{c.leaveSection}</h3>
          <p className="mb-2 text-sm text-muted">{c.leaveText}</p>
          <button className="btn-danger -ms-3" onClick={leave}>{t.removePhysio}</button>
        </section>
      )}
      {confirmDialog}
    </div>
  )
}
