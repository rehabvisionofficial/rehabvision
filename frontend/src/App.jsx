// =============================================================================
// App.jsx — decides which page to show for each URL.
//   /          -> logged in: the patient or physio home page; visitors: the public website
//   /try       -> the public demo: own camera, or a sample session without one
//   /for-physiotherapists -> the page patients share with their physiotherapist
//   /waitlist  -> patients without a physio: join the waitlist (or leave it, from our email)
//   /ar, /fr, … -> the public website in that language (seo/paths.js)
// A new address must also be added to vercel.json, or it is a 404 (seo/seo.test.js checks).
//   /login     -> log in
//   /register  -> create an account (?role=patient or ?role=physio skips the choice)
//   /forgot-password -> ask for a password reset email
//   /reset-password?token=... -> choose a new password (link from that email)
//   /verify-email?token=...   -> confirm the email address (link from the sign-up email)
//   /privacy, /terms, /pricing, /cookies, /accessibility -> policy pages (open to everyone)
//   /physios            -> patients: the Physiotherapists page (search, filters, featured)
//   /physios/PT-XXXXXX  -> patients: one physiotherapist's profile page
//   /demo               -> physios: the demo with sample patients (after the review team approves it)
// =============================================================================

import { lazy, Suspense, useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import JoinInvite from './components/JoinInvite'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from './auth/authContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import CheckEmailScreen from './components/CheckEmailScreen'
import LegalPage from './legal/LegalPage'
import StorageNotice from './components/StorageNotice'
import LoadProblem from './components/LoadProblem'
import { useLang } from './i18n/AppLanguage'
import { loadSite } from './i18n/site'
import { HOME_LANGS, homePath, langOfPath, SITE_PAGES } from './seo/paths'
import { ForPhysiosPage, LandingPage, TryPage, WaitlistPage } from './pages/publicPages'

// The logged-in app: visitors of the public website don't download it
const HomePage = lazy(() => import('./pages/HomePage'))

// The review team's page: separate sign-in, loaded only when opened
const AdminPage = lazy(() => import('./pages/AdminPage'))
// The physio's demo (sample patients, tips), loaded only when opened
const DemoPage = lazy(() => import('./pages/DemoPage'))

// Inside Suspense, so it runs once the page with that section is on screen
function ScrollToHash() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [pathname, hash, key])
  return null
}

const App = () => {
  const { user, loading } = useAuth()
  useEffect(() => { if (user) import('./care/push').then((m) => m.checkIn()) }, [user?._id]) // eslint-disable-line react-hooks/exhaustive-deps -- once per person
  const { pathname, search, hash } = useLocation()
  // "/login?next=demo" (from a demo link): a physio lands on the demo after logging in or signing up.
  // "/login?next=physios&region=…" (from the waitlist email): a patient lands on that region's physios.
  // Only these two places are allowed, so the address can't send people anywhere else.
  const asked = new URLSearchParams(search)
  const afterAuth = asked.get('next') === 'demo' && user?.role === 'physio' ? '/demo'
    : asked.get('next') === 'physios' && user?.role === 'patient' ? `/physios?region=${encodeURIComponent(asked.get('region') ?? '')}` : '/'
  const { t, lang } = useLang()
  // Fetch the public website's text at the same time as its page, not after it (cached)
  const onHome = pathname === '/' || Boolean(langOfPath(pathname))
  if (onHome ? !user && !loading : pathname in SITE_PAGES) loadSite(lang)

  // Each page gets its own tab title, and a new page starts at the top
  useEffect(() => {
    const title = t.titles[langOfPath(pathname) ? '/' : pathname]
    document.title = onHome && !loading && !user ? t.pub.home : title ? `${title} · RehabVision` : 'RehabVision'
  }, [pathname, onHome, t, user, loading])

  // ...unless the link names a section ("/#pricing"): ScrollToHash below handles those
  useEffect(() => { if (!hash) window.scrollTo(0, 0) }, [pathname, hash])

  // The first page was already on screen as ready HTML, so it skips its entrance
  // animations (index.css). Pages opened after it animate as usual.
  const firstPath = useRef(pathname)
  useEffect(() => {
    if (pathname !== firstPath.current) document.getElementById('root').removeAttribute('data-static')
  }, [pathname])

  // While checking a saved login, show a spinner (avoids a flash of the login page)
  const spinner = (
    <p role="status" className="grid min-h-screen place-items-center">
      <span className="flex items-center gap-3 text-sm font-semibold text-muted">
        <LoaderCircle aria-hidden className="h-5 w-5 animate-spin text-accent" /> {t.loading}
      </span>
    </p>
  )
  if (loading) return spinner

  return (
    <>
      <LoadProblem>
      <Suspense fallback={spinner}>
      <Routes>
        <Route path="/" element={user ? <HomePage /> : <LandingPage />} />
        {HOME_LANGS.filter((l) => l !== 'en').map((l) => (
          <Route key={l} path={homePath(l)} element={user ? <Navigate to="/" replace /> : <LandingPage />} />
        ))}
        {/* Patients: the Physiotherapists page and each physio's own profile page */}
        <Route path="/physios" element={!user ? <Navigate to={`/login?next=physios&${search.slice(1)}`} replace /> : user.role === 'patient' ? <HomePage section="physios" /> : <Navigate to="/" replace />} />
        <Route path="/physios/:publicId" element={!user ? <Navigate to="/login" replace /> : user.role === 'patient' ? <HomePage section="physio" /> : <Navigate to="/" replace />} />
        <Route path="/demo" element={!user ? <Navigate to="/login?next=demo" replace /> : user.role !== 'physio' ? <Navigate to="/" replace /> : user.emailVerified === false ? <CheckEmailScreen /> : <DemoPage />} />
        <Route path="/try" element={<TryPage />} />
        <Route path="/for-physiotherapists" element={<ForPhysiosPage />} />
        <Route path="/waitlist" element={<WaitlistPage />} />
        <Route path="/join/:code" element={<JoinInvite />} />
        <Route path="/login" element={user ? <Navigate to={afterAuth} replace /> : <LoginPage />} />
        <Route path="/register" element={user ? <Navigate to={afterAuth} replace /> : <RegisterPage />} />
        <Route path="/forgot-password" element={user ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
        <Route path="/reset-password" element={user ? <Navigate to="/" replace /> : <ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/privacy" element={<LegalPage key="Privacy" name="PrivacyPage" />} />
        <Route path="/terms" element={<LegalPage key="Terms" name="TermsPage" />} />
        <Route path="/pricing" element={<LegalPage key="Pricing" name="PricingPage" />} />
        <Route path="/cookies" element={<LegalPage key="Cookies" name="CookiesPage" />} />
        <Route path="/accessibility" element={<LegalPage key="Accessibility" name="AccessibilityPage" />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ScrollToHash />
      </Suspense>
      </LoadProblem>
      {/* not over the camera demo's controls: it shows on the next page instead */}
      {pathname !== '/try' && <StorageNotice />}
    </>
  )
}

export default App
