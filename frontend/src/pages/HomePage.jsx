// =============================================================================
// HomePage.jsx — shows the right home page for the logged-in user's role,
// under a frosted header (name, role, language, log out) that slides away
// while scrolling down and comes back on scroll up.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { BadgeCheck, CalendarCheck2, ChartNoAxesColumn, CircleHelp, LogOut, MessagesSquare, Settings2 } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import PatientProvider from '../patient/PatientProvider'
import { usePatient } from '../patient/context'
import Today from '../patient/Today'
import Progress from '../patient/Progress'
import CareTeam from '../patient/CareTeam'
import Settings from '../patient/Settings'
import PhysioDashboard from './PhysioDashboard'
import PhysiosPage from './PhysiosPage'
import PhysioProfilePage from './PhysioProfilePage'
import SiteFooter from '../components/SiteFooter'
import CheckEmailScreen from '../components/CheckEmailScreen'
import Tour from '../components/Tour'
import useHideOnScroll from '../components/useHideOnScroll'
import { api } from '../api'
import { LanguagePicker, useLang } from '../i18n/AppLanguage'

// Patients: four pages. On a phone they sit at the bottom, in reach of the thumb.
function PatientNav() {
  const { t } = useLang()
  const { care } = usePatient()
  const items = [['/', CalendarCheck2, t.care.navToday], ['/progress', ChartNoAxesColumn, t.care.navProgress], ['/care-team', MessagesSquare, t.care.navTeam], ['/settings', Settings2, t.care.navSettings]]
  return (
    <nav aria-label={t.patientNav} className="patient-nav">
      {items.map(([to, Icon, label]) => (
        <NavLink key={to} to={to} end className="patient-nav-item">
          <span className="relative"><Icon aria-hidden />{to === '/care-team' && care.unread > 0 && <span className="absolute -end-2.5 -top-1.5 rounded-full bg-danger px-1.5 text-xs font-bold leading-4 text-white">{care.unread}<span className="sr-only"> {t.care.messages}</span></span>}</span> {label}
        </NavLink>
      ))}
    </nav>
  )
}

const PATIENT_PAGES = { home: Today, progress: Progress, 'care-team': CareTeam, settings: Settings, physios: PhysiosPage, physio: PhysioProfilePage }

// Emails (e.g. rating emails to physios) are written in the language the person uses
function useSaveLanguage(user) {
  const { lang } = useLang()
  const sent = useRef(user.lang)
  useEffect(() => {
    if (sent.current === lang) return
    sent.current = lang
    api('/auth/lang', { method: 'PUT', body: { lang } }).catch(() => { sent.current = null })
  }, [lang])
}

// section (patients only): 'home' = Today, 'progress', 'care-team', 'settings', 'physios' (the list) or 'physio' (one profile)
const HomePage = ({ section = 'home' }) => {
  const { user, logout } = useAuth()
  const { t } = useLang()
  const headerHidden = useHideOnScroll()
  const isPhysio = user.role === 'physio'
  const Page = PATIENT_PAGES[section]
  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  useSaveLanguage(user)
  // first-login guide: opens by itself for new accounts, and from the Guide button
  const [tourOpen, setTourOpen] = useState(() => !!user.showTour)

  // New accounts confirm their email before using the app (the server enforces it too)
  if (user.emailVerified === false) return <CheckEmailScreen />

  return (
    <>
      <a href="#content" className="skip-link">{t.skip}</a>
      <header className="app-header" data-hidden={headerHidden}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight" dir="ltr">
            <img src="/logo-mark.png" alt="" className="h-9 w-9 shrink-0" />
            <span className="sr-only sm:not-sr-only">RehabVision</span>
          </Link>
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <span title={user.name} aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-white">{initials}</span>
              <span className="hidden min-w-0 flex-col leading-tight sm:flex">
                <span className="max-w-[14rem] truncate text-sm font-semibold">{user.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted">
                  {isPhysio ? t.physio : t.patient}
                  {isPhysio && user.verification?.status === 'approved' && <BadgeCheck aria-label={t.vStatus.approved} className="h-3.5 w-3.5 text-accent" />}
                </span>
              </span>
            </span>
            <button className="btn-ghost shrink-0 max-sm:px-2.5" onClick={() => setTourOpen(true)} title={t.tourLabel} data-tour="guide">
              <CircleHelp aria-hidden /> <span className="sr-only sm:not-sr-only">{t.tourOpen}</span>
            </button>
            <LanguagePicker />
            <button className="btn-ghost shrink-0 max-sm:px-2.5" onClick={logout} title={t.logout}>
              <LogOut aria-hidden className="rtl:-scale-x-100" /> <span className="sr-only sm:not-sr-only">{t.logout}</span>
            </button>
          </div>
        </div>
      </header>
      <main id="content" className="mx-auto max-w-5xl animate-fade-in px-4 pb-8 pt-8 sm:px-6 sm:pt-10">
        {/* a profile page has its own h1 (the physio's name) */}
        {section !== 'physio' && <h1 className="sr-only">{isPhysio ? t.physioHome : section === 'physios' ? t.physiosTitle : t.titles[`/${section}`] ?? t.care.navToday}</h1>}
        {isPhysio ? <PhysioDashboard /> : <PatientProvider key={user._id}><PatientNav /><Page /></PatientProvider>}
      </main>
      <SiteFooter />
      <Tour open={tourOpen} onClose={() => setTourOpen(false)} />
    </>
  )
}

export default HomePage
