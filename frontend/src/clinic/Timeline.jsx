// Timeline.jsx — everything that happened with this patient, in order (timelineData.js)
import { useState } from 'react'
import { CalendarDays, Dumbbell, ListChecks, MessageSquareText } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen, scheduleText, sessionFacts } from '../program/format'
import { timelineOf } from './timelineData'

const ICON = { plan: CalendarDays, ended: CalendarDays, session: Dumbbell, message: MessageSquareText, decision: ListChecks }
const STEP = 40

export default function Timeline({ data, nameOf, show }) {
  const { t, locale } = useLang()
  const c = t.clinic
  const [limit, setLimit] = useState(STEP)
  const events = timelineOf(data)
  if (!events.length) return <p className="text-sm">{c.tl.none}</p>
  const body = (e) => {
    if (e.kind === 'plan') return <><b className="text-ink">{c.tl.plan(e.version.version)}</b><span>{scheduleText(e.version.schedule, t, locale)}</span>{e.version.message && <q dir="auto">{e.version.message}</q>}</>
    if (e.kind === 'ended') return <b className="text-ink">{c.tl.ended(e.version.version)}</b>
    if (e.kind === 'message') return <><b className="text-ink">{e.message.from === 'physio' ? t.care.you : c.tl.from(e.message.authorName)}</b><span dir="auto" className="whitespace-pre-wrap break-words">{e.message.text}</span></>
    if (e.kind === 'decision') return <><b className="text-ink">{c.tl.decision(c.status[e.decision.status])}</b><span>{c.kinds[e.item.kind]}{e.item.exerciseId && <> · <bdi>{nameOf(e.item)}</bdi></>}</span></>
    const s = e.session
    return <><button className="link self-start text-start font-semibold" onClick={() => show('results', { session: s._id })}><bdi>{nameOf(s)}</bdi> · {t[s.side]}</button>
      <span>{s.outcome === 'skipped' ? t.care.outcome.skipped : sessionFacts(s, t).text}{s.outcome === 'stopped' && ` · ${t.care.outcome.stopped}`}{s.painScore != null && ` · ${t.histPain(s.painScore)}`}</span>{s.incident && <q dir="auto">{s.incident}</q>}</>
  }
  return (
    <>
      <ol className="flex flex-col gap-4 border-s-2 border-rule ps-6">
        {events.slice(0, limit).map((e) => {
          const Icon = ICON[e.kind]
          return (
            <li key={e.id} className="relative flex flex-col text-sm">
              <span aria-hidden className="absolute -start-[2.45rem] grid h-7 w-7 place-items-center rounded-full bg-paper text-accent ring-2 ring-white"><Icon className="h-4 w-4" /></span>
              <time dateTime={e.at} className="text-xs font-semibold text-muted">{fmtWhen(e.at, locale)}</time>
              {body(e)}
            </li>
          )
        })}
      </ol>
      {events.length > limit && <button className="btn-secondary mt-4" onClick={() => setLimit(limit + STEP)}>{c.showMore(events.length - limit)}</button>}
    </>
  )
}
