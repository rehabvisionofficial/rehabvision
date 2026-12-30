// =============================================================================
// AdminPage.jsx — /admin: the review team's own page.
// Sign in with the shared admin account (ADMIN_USERNAME on the server) or a
// reviewer's own email + password (ADMIN_EMAILS). The admin session is
// separate from any physio/patient login on this device and lasts 8 hours.
// Inside: what is waiting, then every review tool (verification, aid,
// payments, free months, pilot, catalog suggestions) from ReviewPanel, and
// demo access (DemoAdmin).
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BadgeCheck, ClipboardList, CreditCard, Dumbbell, Flag, FlaskConical, Gift, HandHeart, Hourglass, LoaderCircle, LogOut, Megaphone, MessagesSquare, ShieldCheck, UsersRound } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import PasswordField from '../components/PasswordField'
import ReviewPanel from './physio/ReviewPanel'
import DirectoryAdmin from './admin/DirectoryAdmin'
import DemoAdmin from './admin/DemoAdmin'
import WaitlistAdmin from './admin/WaitlistAdmin'
import Tabs from '../components/Tabs'
import { api, getAdminToken, setAdminMode, setAdminToken } from '../api'
import { LanguagePicker, useLang } from '../i18n/AppLanguage'

function AdminLogin({ onSignedIn }) {
  const { t, tr } = useLang()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { token } = await api('/admin/login', { method: 'POST', body: { username, password } })
      setAdminToken(token)
      onSignedIn()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <main className="auth-card">
        <ShieldCheck aria-hidden className="mb-3 h-9 w-9 text-accent" />
        <h1 className="mb-2 text-3xl font-semibold">{t.adminLoginTitle}</h1>
        <p className="mb-6 text-sm text-muted">{t.adminLoginIntro}</p>
        {/* invalid fields show the translated hints below instead of the browser's popup */}
        <form onSubmit={submit} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-col gap-3.5">
          <label className="form-label" htmlFor="admin-user">{t.adminUser}</label>
          {/* placeholder " ": the empty-field hint below needs :placeholder-shown */}
          <input id="admin-user" className="field" placeholder=" " autoComplete="username" spellCheck={false} autoCapitalize="off" dir="ltr"
            value={username} onChange={(e) => setUsername(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintAdminUserEmpty}</p>
          <label className="form-label" htmlFor="admin-password">{t.password}</label>
          <PasswordField id="admin-password" placeholder={t.passwordPlaceholder} autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintLoginPasswordEmpty}</p>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          <button className="btn-primary btn-lg mt-2 w-full" disabled={busy}>
            {busy ? <><LoaderCircle aria-hidden className="animate-spin" /> {t.adminSigningIn}</> : t.adminSignIn}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-muted"><Link className="link" to="/">{t.backToApp}</Link></p>
      </main>
    </AuthLayout>
  )
}

// One tab per area: [tab key, summary count key, icon, label key]
const TABS = [
  ['verification', 'verifications', BadgeCheck, 'sumVerifications'],
  ['aid', 'aid', HandHeart, 'sumAid'],
  ['payments', 'payments', CreditCard, 'sumPayments'],
  ['free', 'freeMonths', Gift, 'reviewCredits'],
  ['catalog', 'catalog', Dumbbell, 'sumCatalog'],
  ['feedback', 'feedback', MessagesSquare, 'fbTitle'],
  ['featuring', 'featuring', Megaphone, 'adFeatTitle'], // Physiotherapists page: placements, payments to confirm
  ['reports', 'reports', Flag, 'adModTitle'],            // reported patient notes, profile photos
  ['demo', 'demo', FlaskConical, 'adDemoTitle'],          // physios asking to try /demo with sample patients
  ['waitlist', null, Hourglass, 'wl'],                   // patients waiting for a physio, by region
  ['physios', null, UsersRound, 'allPhysios'],
]

export default function AdminPage() {
  const { t, tr } = useLang()
  const [signedIn, setSignedIn] = useState(() => !!getAdminToken())
  const [summary, setSummary] = useState(null)
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'verification'
  const go = (key) => setParams(key === 'verification' ? {} : { tab: key })
  const [error, setError] = useState('')

  // While this page is open, requests use the admin token (not a physio/patient login).
  // A layout effect runs before the tabs' own effects load their data, so their
  // first request already carries it (a normal effect here would run after them).
  useLayoutEffect(() => {
    setAdminMode(true)
    return () => setAdminMode(false)
  }, [])

  const signOut = useCallback(() => {
    setAdminToken(null)
    setSummary(null)
    setSignedIn(false)
  }, [])

  const load = useCallback(async () => {
    setError('')
    try {
      setSummary(await api('/admin/summary'))
    } catch (err) {
      if (err.status === 401 || err.status === 403) signOut() // expired, or no longer on the team
      else setError(err.message)
    }
  }, [signOut])
  useEffect(() => { if (signedIn) load() }, [signedIn, load])

  if (!signedIn) return <AdminLogin onSignedIn={() => setSignedIn(true)} />

  const total = summary ? Object.values(summary.waiting).reduce((a, b) => a + b, 0) : null

  return (
    <>
      <header className="border-b border-ink/10 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2.5 font-semibold tracking-tight">
            <img src="/logo-mark.png" alt="" className="h-8 w-8" />
            <span dir="ltr">RehabVision</span>
            <span className="pill-ok text-xs"><ShieldCheck aria-hidden /> {t.adminTitle}</span>
          </span>
          <span className="flex flex-wrap items-center gap-3">
            {summary && <span className="text-sm text-muted">{t.adminSignedInAs(summary.name)}</span>}
            <LanguagePicker />
            <button className="btn-secondary" onClick={signOut}><LogOut aria-hidden className="rtl:-scale-x-100" /> {t.adminSignOut}</button>
          </span>
        </div>
      </header>

      <main id="content" className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section className="flex flex-col gap-4">
          <h1 className="flex items-center gap-3 text-3xl font-semibold sm:text-4xl">
            <ClipboardList aria-hidden className="h-8 w-8 text-accent" /> {t.adminWaitingTitle}
          </h1>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          {/* Each area in its own tab; the badge is how many are waiting there */}
          <Tabs label={t.adminTitle} idPrefix="admin-tab" value={tab} onChange={go} prevLabel={t.tabsPrev} nextLabel={t.tabsNext}
            tabs={TABS.map(([key, count, Icon, label]) => [key, key === 'waitlist' ? t.wl.admin : t[label], Icon, count ? summary?.waiting[count] : 0])} />
          {summary && total === 0 && <p className="text-sm text-muted">{t.adminAllClear}</p>}
        </section>

        <div id="admin-tab-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab}`} key={tab} className="animate-fade-up">
          {tab === 'demo' ? <DemoAdmin onChanged={load} />
            : tab === 'waitlist' ? <WaitlistAdmin />
            : tab === 'featuring' || tab === 'reports'
            ? <DirectoryAdmin tab={tab} onChanged={load} />
            : <ReviewPanel tab={tab} onChanged={load} />}
        </div>
      </main>
    </>
  )
}
