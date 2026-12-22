// =============================================================================
// WeekStrip.jsx — Monday to Sunday at a glance. Each day has an icon and words,
// never only a colour. Used by the patient (Today, Progress) and the clinic.
// =============================================================================

import { Check, CircleDashed, CircleDot, Coffee, Minus, Octagon, Pause, SkipForward } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { longDay, shortDay, weekdayLabel } from './text'

const LOOK = {
  completed: [Check, 'bg-success text-white'], partial: [CircleDot, 'bg-amber-tint text-amber-ink ring-1 ring-amber-ink/40'],
  stopped: [Octagon, 'bg-amber-tint text-amber-ink ring-1 ring-amber-ink/40'], skipped: [SkipForward, 'bg-paper text-muted ring-1 ring-rule'],
  unlogged: [Minus, 'bg-paper text-muted ring-1 ring-rule'], due: [CircleDot, 'bg-white text-accent ring-2 ring-accent'],
  upcoming: [CircleDashed, 'bg-white text-muted ring-1 ring-muted/40'], rest: [Coffee, 'bg-paper text-muted'],
  paused: [Pause, 'bg-paper text-muted'], open: [null, 'bg-paper text-muted'],
}

export default function WeekStrip({ week, today, explain = true }) {
  const { t, locale } = useLang()
  const c = t.care
  const { toDate: d } = week
  const extra = ['partial', 'stopped', 'skipped', 'unlogged'].filter((k) => d[k] > 0).map((k) => c.counts[k](d[k]))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{c.weekRange(shortDay(week.start, locale), shortDay(week.end, locale))}</p>
      <ol className="grid grid-cols-7 gap-1 sm:gap-2">
        {week.days.map((x) => {
          const [Icon, look] = LOOK[x.status]
          return (
            <li key={x.date} className="flex min-w-0 flex-col items-center gap-1.5" aria-current={x.date === today ? 'date' : undefined}>
              <span aria-hidden className={`text-xs sm:text-sm ${x.date === today ? 'font-bold text-ink' : 'text-muted'}`}>{weekdayLabel(x.weekday, locale)}</span>
              <span title={c.day[x.status]} className={`grid h-9 w-9 place-items-center rounded-full sm:h-11 sm:w-11 ${look}`}>{Icon && <Icon aria-hidden className="h-4 w-4 sm:h-5 sm:w-5" />}</span>
              <span className="sr-only">{longDay(x.date, locale)}: {c.day[x.status]}</span>
            </li>
          )
        })}
      </ol>
      {week.goal > 0 && (
        <p className="font-semibold text-ink">
          {week.completed >= week.goal ? c.weekClosed : c.weekLine(week.completed, week.goal)}{week.next && week.days.find((x) => x.date === today)?.status !== 'due' && <span className="font-normal text-muted"> · {c.nextLine(longDay(week.next, locale))}</span>}
        </p>
      )}
      {week.percent != null && <p className="text-sm text-muted">{c.toDate(d.completed, d.eligible, week.percent)}{extra.length > 0 && ` · ${extra.join(' · ')}`}</p>}
      {explain && week.goal > 0 && (
        <details className="text-sm [&[open]>summary]:mb-1"><summary>{c.weekWhy}</summary><p className="text-muted">{c.weekWhyText}</p></details>
      )}
    </div>
  )
}
