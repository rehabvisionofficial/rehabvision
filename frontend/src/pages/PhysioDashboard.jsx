// =============================================================================
// PhysioDashboard.jsx — the physio's pages. Three for daily work (Patients,
// Review, My exercises and templates) always in sight; profile, verification,
// billing, aid, reminders and feedback under "More". The chosen page is in the
// URL (?tab=...), so links and Back work. (The review team has its own page: /admin.)
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BadgeCheck, Bell, ChevronDown, CreditCard, Dumbbell, HandHeart, IdCard, ListChecks, MessagesSquare, ShieldAlert, UsersRound } from 'lucide-react'
import FeedbackPanel from '../components/FeedbackPanel'
import Tabs from '../components/Tabs'
import PhysioHome from './PhysioHome'
import VerificationPanel from './physio/VerificationPanel'
import BillingPanel from './physio/BillingPanel'
import AidPanel from './physio/AidPanel'
import CustomExercisesPanel from './physio/CustomExercisesPanel'
import PublicProfilePanel from './physio/PublicProfilePanel'
import Review from '../clinic/Review'
import Templates from '../clinic/Templates'
import Reminders from '../reminders/Reminders'
import DemoCta from '../demo/DemoCta'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'

export default function PhysioDashboard() {
  const { logout } = useAuth()
  const { t, tr, locale } = useLang()
  const fmtDate = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const [params, setParams] = useSearchParams()
  const [account, setAccount] = useState(null)
  const [error, setError] = useState('')
  const [prefs, setPrefs] = useState(null) // reminders, loaded when that page opens
  const menuRef = useRef(null)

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

  const wantsPrefs = params.get('tab') === 'reminders' && !prefs
  useEffect(() => { if (wantsPrefs) api('/me/preferences').then(setPrefs).catch((e) => setError(e.message)) }, [wantsPrefs])

  const main = [
    ['patients', t.tabPatients, UsersRound],
    ['review', t.clinic.tabReview, ListChecks],
    ['custom', t.tabCustom, Dumbbell],
  ]
  const others = [
    ['profile', t.tabProfile, IdCard], // what patients see on the Physiotherapists page
    ['verification', t.tabVerification, BadgeCheck],
    ['billing', t.tabBilling, CreditCard],
    ['aid', t.tabAid, HandHeart],
    ['reminders', t.care.rem.title, Bell],
    ['feedback', t.fbTitle, MessagesSquare],
  ]
  const tab = [...main, ...others].some(([k]) => k === params.get('tab')) ? params.get('tab') : 'patients'
  const go = (key) => { setParams(key === 'patients' ? {} : { tab: key }); if (menuRef.current) menuRef.current.open = false }
  const other = others.find(([k]) => k === tab)

  const notVerified = account && !account.verification.verified

  return (
    <div className="flex flex-col gap-8">
      <div data-tour="tabs" className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><Tabs label={t.dashboardNav} value={tab} onChange={go} prevLabel={t.tabsPrev} nextLabel={t.tabsNext} tabs={main} /></div>
        <details ref={menuRef} className="menu relative shrink-0" onKeyDown={(e) => { if (e.key === 'Escape') { e.currentTarget.open = false; e.currentTarget.querySelector('summary').focus() } }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false }}>
          <summary className={other ? 'btn-dark' : 'btn-secondary'} data-tour="more">
            <span className="max-w-[9rem] truncate">{other?.[1] ?? t.clinic.more}</span>{notVerified && <span className="tab-badge">!</span>}<ChevronDown aria-hidden />
          </summary>
          <div className="menu-pop">
            {others.map(([key, label, Icon]) => <button key={key} id={`tab-${key}`} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}><Icon aria-hidden />{label}{key === 'verification' && notVerified && <span className="tab-badge ms-auto">!</span>}</button>)}
          </div>
        </details>
      </div>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="animate-fade-up">
        {tab === 'patients' && (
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
            <div className="flex flex-col gap-8">
              <PhysioHome canInvite={Boolean(account?.verification.verified)} onPayment={() => go('billing')} />
              {!params.get('patient') && <DemoCta />}
            </div>
          </>
        )}
        {tab === 'review' && <Review />}
        {tab === 'custom' && <div className="flex flex-col gap-12"><CustomExercisesPanel /><Templates /></div>}
        {tab === 'reminders' && (prefs ? <Reminders forPhysio settings={prefs} onSettings={setPrefs} /> : <div className="skeleton h-64" aria-label={t.loading} />)}
        {tab === 'profile' && <PublicProfilePanel reload={reload} />}
        {tab === 'feedback' && <FeedbackPanel />}
        {['verification', 'billing', 'aid'].includes(tab) && (account
          ? tab === 'verification' ? <VerificationPanel account={account} reload={reload} />
            : tab === 'billing' ? <BillingPanel account={account} reload={reload} />
              : <AidPanel account={account} reload={reload} />
          : <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />)}
      </div>
    </div>
  )
}
