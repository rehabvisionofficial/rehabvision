// =============================================================================
// PhysioDashboard.jsx — the physio's pages. The page is in the address (?tab=…,
// and ?patient=… for one patient), so links and Back work.
//   daily work: patients, review, custom (My exercises), templates
//   account:    profile, verification, billing, aid, reminders, help, feedback
// Large screens: a side bar with the daily work, and "Account" that opens the rest.
// Phones: a bar at the bottom with the daily work, and "More" for the rest. (The review team has its own page: /admin.)
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BadgeCheck, BellRing, ChevronDown, CircleHelp, CreditCard, Dumbbell, Ellipsis, FlaskConical, HandHeart, IdCard, Inbox, LayoutList, MessagesSquare, ShieldAlert, UserCog, UsersRound } from 'lucide-react'
import FeedbackPanel from '../components/FeedbackPanel'
import HelpPanel from '../components/HelpPanel'
import Reminders from '../care/Reminders'
import PatientList from './physio/PatientList'
import ReviewInbox from './physio/ReviewInbox'
import PatientWorkspace from './physio/PatientWorkspace'
import Templates from './physio/Templates'
import VerificationPanel from './physio/VerificationPanel'
import BillingPanel from './physio/BillingPanel'
import AidPanel from './physio/AidPanel'
import CustomExercisesPanel from './physio/CustomExercisesPanel'
import PublicProfilePanel from './physio/PublicProfilePanel'
import DemoCta from '../demo/DemoCta'
import { STAGE_TABS } from './physio/stageTabs'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'

export default function PhysioDashboard() {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const fmtDate = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const [params, setParams] = useSearchParams()
  const [account, setAccount] = useState(null)
  const [error, setError] = useState('')
  const [reviews, setReviews] = useState(0) // open items, for the badge
  const [question, setQuestion] = useState(null) // from the assistant (Help), for the Feedback form
  const more = useRef(null)
  const [accountOpen, setAccountOpen] = useState(null) // null: open on an account page, closed elsewhere

  const reload = useCallback(async () => {
    try {
      setAccount(await api('/physio/account'))
      setError('')
    } catch (e) {
      if (e.status === 401) logout()
      else setError(e.message)
    }
  }, [logout])
  useEffect(() => { reload() }, [reload])

  const notVerified = account && !account.verification.verified
  const stage = account?.access.stage ?? user.stage
  const allowed = STAGE_TABS[stage]
  const open = ([k]) => (allowed ? allowed.includes(k) : k !== 'start')
  const work = [
    ['start', t.tabStart, FlaskConical],
    ['patients', c.patients, UsersRound],
    ['review', c.navReview, Inbox, reviews],
    ['custom', t.tabCustom, Dumbbell],
    ['templates', c.navTemplates, LayoutList],
  ].filter(open)
  const own = [
    ['profile', t.tabProfile, IdCard], // what patients see on the Physiotherapists page
    ['verification', t.tabVerification, BadgeCheck, notVerified ? '!' : 0],
    ['billing', t.tabBilling, CreditCard],
    ['aid', t.tabAid, HandHeart],
    ['reminders', c.reminders, BellRing],
    ['help', t.helpTitle, CircleHelp],
    ['feedback', t.fbTitle, MessagesSquare],
  ].filter(open)
  const all = [...work, ...own]
  const tab = all.some(([k]) => k === params.get('tab')) ? params.get('tab') : allowed?.[0] ?? 'patients'
  const patient = tab === 'patients' ? params.get('patient') : null
  const go = (key, extra = {}) => {
    more.current?.removeAttribute('open')
    setAccountOpen(null)
    setQuestion(null)
    setParams({ ...(key === (allowed?.[0] ?? 'patients') ? {} : { tab: key }), ...extra })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  // The number next to Review, when the first page opened is not one that loads it
  const start = useRef(!allowed && tab !== 'review' && (tab !== 'patients' || patient))
  useEffect(() => { if (start.current) api('/physio/overview').then((d) => setReviews(d.counts.reviews)).catch(() => {}) }, [])
  // A click outside or Esc closes "More"
  useEffect(() => {
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !more.current?.contains(e.target)) more.current?.removeAttribute('open') }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])

  // Phones: the first ones at the bottom, the rest under "More"
  const front = allowed ? all.slice(0, 3) : work.slice(0, 3)
  const rest = all.filter((x) => !front.includes(x))
  const showOwn = accountOpen ?? (Boolean(allowed) || own.some(([k]) => k === tab))
  const until = account && fmtDate(account.access.coveredUntil)
  const notice = account && {
    demo: [account.verification.status === 'pending' ? t.stPending : t.stDemo(until), 'verification', t.goVerify],
    verify: [t.stVerify, 'verification', t.goVerify],
    explore: [t.stExplore(until), 'billing', t.stGoPay],
    pay: [t.stPay, 'billing', t.stGoPay],
  }[stage]

  const badge = (n) => (n ? <span className="nav-badge">{n}</span> : null)
  const link = ([key, label, Icon, n], cls, prefix = '') => (
    <li key={key}><button type="button" id={`${prefix}tab-${key}`} className={cls} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}><Icon aria-hidden /> <span>{label}</span>{badge(n)}</button></li>
  )

  return (
    <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav aria-label={t.dashboardNav} className="side-nav" data-tour="tabs">
        {work.length > 0 && <><p>{c.navWork}</p><ul>{work.map((x) => link(x, 'side-link'))}</ul></>}
        <button type="button" className="side-link mt-3" aria-expanded={showOwn} onClick={() => setAccountOpen(!showOwn)} data-tour="account"><UserCog aria-hidden /> <span>{c.navAccount}</span>{badge(!showOwn && notVerified ? '!' : 0)}<ChevronDown aria-hidden className={`ms-auto transition-transform ${showOwn ? 'rotate-180' : ''}`} /></button>
        {showOwn && <ul>{own.map((x) => link(x, 'side-link'))}</ul>}
      </nav>
      <nav aria-label={t.dashboardNav} className="app-nav no-print lg:hidden" data-tour="tabs-phone">
        <ul>
          {front.map((x) => link(x, 'app-nav-link', 'phone-'))}
          {rest.length > 0 && <li>
            <details ref={more} className="more-menu" data-tour="more">
              <summary className="app-nav-link" aria-current={rest.some(([k]) => k === tab) ? 'page' : undefined}><Ellipsis aria-hidden /> <span>{c.navMore}</span>{badge(notVerified && rest.some(([k]) => k === 'verification') ? '!' : 0)}</summary>
              <ul>{rest.map((x) => link(x, 'side-link', 'phone-'))}</ul>
            </details>
          </li>}
        </ul>
      </nav>

      <div key={tab + (patient ?? '')} className="min-w-0 animate-fade-up">
        {error && <p role="alert" className="alert-error mb-6">{tr(error)}</p>}
        {notice && (
          <div className="notice mb-6 flex-wrap items-center bg-amber-tint text-amber-ink" role="status">
            <ShieldAlert aria-hidden />
            <span className="flex-1">{notice[0]}</span>
            {tab !== notice[1] && <button className="btn-dark" onClick={() => go(notice[1])}>{notice[2]}</button>}
          </div>
        )}
        {tab === 'start' && <DemoCta />}
        {['patients', 'review'].includes(tab) && !patient && (
          <>
            {notVerified && (
              <div className="notice mb-6 flex-wrap items-center bg-amber-tint text-amber-ink">
                <ShieldAlert aria-hidden />
                <span className="flex-1">{t.notVerifiedBanner}</span>
                <button className="btn-dark" onClick={() => go('verification')}>{t.goVerify}</button>
              </div>
            )}
            {account?.access && new Date(account.access.coveredUntil) <= new Date() && (
              <div className={`notice mb-6 flex-wrap items-center ${account.access.paused ? 'bg-danger-tint text-danger' : 'bg-amber-tint text-amber-ink'}`} role="status">
                <CreditCard aria-hidden />
                <span className="flex-1">{account.access.paused ? t.payPaused : t.payGrace(fmtDate(account.access.pausedFrom))}</span>
                <button className="btn-dark" onClick={() => go('billing')}>{t.payRenew}</button>
              </div>
            )}
          </>
        )}
        {tab === 'patients' && (patient
          ? <PatientWorkspace id={patient} section={params.get('section')} go={go} />
          : <PatientList canInvite={Boolean(account?.verification.verified && account.billing.paidUntil)} go={go} onCounts={setReviews} />)}
        {tab === 'review' && <ReviewInbox go={go} onCount={setReviews} />}
        {tab === 'custom' && <CustomExercisesPanel />}
        {tab === 'templates' && <Templates />}
        {tab === 'profile' && <PublicProfilePanel reload={reload} />}
        {tab === 'reminders' && <Reminders />}
        {tab === 'help' && <HelpPanel onTeam={(q) => { go('feedback'); setQuestion(q) }} />}
        {tab === 'feedback' && <FeedbackPanel question={question} />}
        {['verification', 'billing', 'aid'].includes(tab) && (account
          ? tab === 'verification' ? <VerificationPanel account={account} reload={reload} />
            : tab === 'billing' ? <BillingPanel account={account} reload={reload} />
              : <AidPanel account={account} reload={reload} />
          : <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />)}
      </div>
    </div>
  )
}
