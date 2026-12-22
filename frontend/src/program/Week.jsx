// =============================================================================
// Week.jsx — Monday to Sunday at a glance, for the patient and the physio.
// Days with nothing planned are quiet text, not empty rings to fill.
// week: weekView() (program/schedule.js); next: "YYYY-MM-DD" or null
// =============================================================================

import { CloudOff, Hand, Minus, Pause, SkipForward } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { fmtDay, fmtWeekday } from './format'

const Check = () => <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 10.5l3.2 3.2L15 7" /></svg>
const SIGN = { completed: <Check />, partial: '½', stopped: <Hand aria-hidden />, skipped: <SkipForward aria-hidden />, unlogged: <Minus aria-hidden />, paused: <Pause aria-hidden />, due: '•', upcoming: '', logged: '•', rest: '–', none: '–' }

export function weekLine(week, next, t, locale) {
  const c = t.care
  const nextText = next && next > week.today ? ` · ${c.nextDay(fmtWeekday(next, locale))}` : ''
  if (week.mode === 'days' && week.planned > 0) return c.weekDone(week.completed, week.planned) + nextText
  if (week.mode === 'weekly') return c.weekFlexible(week.completed, week.planned)
  if (week.mode === 'days') return c.weekNothing + nextText
  return c.weekNoDays
}

export default function Week({ week, next, forPhysio = false, details = true }) {
  const { t, locale } = useLang()
  const c = t.care
  const others = [['partial', week.partial], ['stopped', week.stopped], ['skipped', week.skipped], ['unlogged', week.unlogged]].filter(([, n]) => n > 0)
  const closed = week.mode === 'days' && week.planned > 0 && week.completed === week.planned
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-semibold text-ink">{weekLine(week, next, t, locale)}</p>
      <ol className="grid grid-cols-7 gap-1">
        {week.days.map((d) => {
          const label = `${fmtDay(d.date, locale)}: ${c.day[d.status]}${d.date === week.today ? `, ${c.todayWord}` : ''}`
          return (
            <li key={d.date} className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 ${d.date === week.today ? 'bg-paper ring-1 ring-muted/40' : ''}`}>
              <span aria-hidden className="text-xs font-semibold text-muted">{fmtWeekday(d.date, locale, 'short')}</span>
              <span className={`day-dot day-${d.status}`} title={label} role="img" aria-label={label}>{SIGN[d.status]}</span>
            </li>
          )
        })}
      </ol>
      {closed && !forPhysio && <p className="text-sm font-medium text-success">{c.weekClosed}</p>}
      {others.length > 0 && <p className="text-sm">{others.map(([k, n]) => `${c.day[k]}: ${n}`).join(' · ')}</p>}
      {details && (
        <details className="text-sm">
          <summary>{c.whatNumbers}</summary>
          <div className="mt-2 flex flex-col gap-1.5">
            {week.percent != null && <p>{c.weekDue(week.dueCompleted, week.due, week.percent)}</p>}
            <p>{week.mode === 'days' ? c.weekHelp : week.mode === 'weekly' ? c.weekHelpFlexible : c.weekHelpNone}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
              {['completed', 'partial', 'stopped', 'skipped', 'unlogged', 'upcoming', 'rest'].map((k) => (
                <li key={k} className="flex items-center gap-1.5"><span aria-hidden className={`day-dot day-${k} !h-6 !w-6 text-xs [&>svg]:!h-3.5 [&>svg]:!w-3.5`}>{SIGN[k]}</span>{c.day[k]}</li>
              ))}
            </ul>
            <p className="text-muted">{c.weekCalendar}</p>
          </div>
        </details>
      )}
    </div>
  )
}

export function OfflineNote({ children }) {
  return <p role="status" className="notice bg-amber-tint text-amber-ink"><CloudOff aria-hidden /> <span>{children}</span></p>
}
