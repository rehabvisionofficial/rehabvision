// PatientNav.jsx — Today, Progress, Messages, Care team, Settings: a bar at the
// bottom on phones, a row on top on larger screens.
import { Link, useLocation } from 'react-router'
import { CalendarCheck, ChartLine, MessageSquareText, Settings2, UsersRound } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'

export default function PatientNav({ view }) {
  const { t } = useLang()
  const c = t.care
  const { plan } = usePlan()
  const home = useLocation().pathname === '/demo' ? '/demo' : '/' // the demo shows these pages too
  const items = [['today', c.navToday, CalendarCheck], ['progress', c.navProgress, ChartLine], ['messages', c.navMessages, MessageSquareText, plan?.unread], ['care', c.navCare, UsersRound], ['settings', c.navSettings, Settings2]]
  const current = view === 'reminders' ? 'settings' : view
  return (
    <nav aria-label={t.patientNav} className="app-nav app-nav-top">
      <ul>{items.map(([k, label, Icon, badge]) => (
        <li key={k}><Link to={k === 'today' ? home : `${home}?view=${k}`} className="app-nav-link" data-tour={`nav-${k}`} aria-current={current === k ? 'page' : undefined}>
          <Icon aria-hidden /> <span>{label}</span>{badge > 0 && <span className="nav-badge">{badge}<span className="sr-only"> {c.unread(badge)}</span></span>}
        </Link></li>
      ))}</ul>
    </nav>
  )
}
