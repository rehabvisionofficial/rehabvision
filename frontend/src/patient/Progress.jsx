// =============================================================================
// Progress.jsx — the patient's weeks, one exercise over time, and every past
// session (compact, filtered by exercise, side and date; details on request).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, LoaderCircle, MessageSquareText } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import Trend from '../program/Trend'
import { exercisesIn } from '../program/trendData'
import Week, { OfflineNote } from '../program/Week'
import SessionDetail from '../program/SessionDetail'
import { fmtDay, fmtWhen, sessionFacts } from '../program/format'
import { addDays } from '../program/schedule'
import { usePatient } from './context'

function Weeks() {
  const { t, tr, locale } = useLang()
  const c = t.care
  const { care } = usePatient()
  const [week, setWeek] = useState(null) // null = this week
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = week ?? care.week
  const go = async (monday) => {
    if (monday >= care.week.from) return setWeek(null)
    setBusy(true)
    setError('')
    try { setWeek((await api(`/patient/care?week=${monday}`)).week) } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const range = `${fmtDay(shown.from, locale, { day: 'numeric', month: 'short' })} – ${fmtDay(shown.to, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`
  return (
    <section aria-labelledby="weeks-title" aria-busy={busy}>
      <h2 id="weeks-title" className="section-title">{week ? c.weekOf : c.weekTitle}</h2>
      <div className="mb-3 flex items-center gap-2">
        <button className="btn-secondary px-3" aria-label={c.prevWeek} disabled={busy} onClick={() => go(addDays(shown.from, -7))}><ChevronLeft aria-hidden className="rtl:-scale-x-100" /></button>
        <p role="status" className="font-semibold text-ink">{range}</p>
        <button className="btn-secondary px-3" aria-label={c.nextWeek} disabled={busy || !week} onClick={() => go(addDays(shown.from, 7))}><ChevronRight aria-hidden className="rtl:-scale-x-100" /></button>
      </div>
      {error && <p role="alert" className="alert-error mb-3">{tr(error)}</p>}
      <Week week={shown} next={week ? null : care.next} />
    </section>
  )
}

const EMPTY = { exercise: '', from: '', to: '' }

export default function Progress() {
  const { logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const { nameOf, pending, prefs, care } = usePatient()
  const [list, setList] = useState(null)     // null = loading the first page
  const [next, setNext] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState(EMPTY)
  const [choices, setChoices] = useState([]) // exercises with records, for the filter and the trend
  const [chosen, setChosen] = useState('')
  const [trend, setTrend] = useState(null)

  const load = useCallback(async (before) => {
    setBusy(true)
    setError('')
    try {
      const q = new URLSearchParams()
      if (filter.exercise) { const i = filter.exercise.lastIndexOf(':'); q.set('exerciseId', filter.exercise.slice(0, i)); q.set('side', filter.exercise.slice(i + 1)) }
      if (filter.from) q.set('from', filter.from)
      if (filter.to) q.set('to', filter.to)
      if (before) q.set('before', before)
      const data = await api(`/sessions/mine?${q}`)
      setList((old) => (before ? [...(old ?? []), ...data.sessions] : data.sessions))
      setNext(data.more ? data.next ?? data.sessions.at(-1)?.performedAt : null)
      setChoices((old) => exercisesIn([...old, ...data.sessions]))
    } catch (e) {
      if (e.status === 401) logout()
      else setError(e.message)
    } finally { setBusy(false) }
  }, [filter, logout])
  useEffect(() => { load() }, [load])

  const current = choices.find((x) => x.key === chosen) ?? choices[0]
  const key = current?.key
  useEffect(() => {
    if (!key) return
    let live = true
    setTrend(null)
    const i = key.lastIndexOf(':')
    api(`/sessions/mine?limit=50&exerciseId=${encodeURIComponent(key.slice(0, i))}&side=${key.slice(i + 1)}`).then((d) => { if (live) setTrend(d.sessions) }).catch((e) => { if (live) setTrend({ error: e.message }) })
    return () => { live = false }
  }, [key])

  const label = (x) => `${nameOf(x)} · ${t[x.side]}`
  const filtered = Object.values(filter).some(Boolean)

  return (
    <div className="flex flex-col gap-10">
      {pending > 0 && <OfflineNote>{c.waiting(pending)}</OfflineNote>}
      {prefs.hideProgress ? <p className="text-sm">{c.progressHidden}</p> : <Weeks key={care.week.from} />}

      {current && !prefs.hideProgress && (
        <section aria-labelledby="trend-title">
          <h2 id="trend-title" className="section-title">{c.trendTitle}</h2>
          <label className="field-label mb-3 text-ink">{t.exercise}
            <select className="field max-w-md" value={current.key} onChange={(e) => setChosen(e.target.value)}>{choices.map((x) => <option key={x.key} value={x.key}>{label(x)}</option>)}</select>
          </label>
          {trend === null ? <div className="skeleton h-40" aria-label={t.loading} /> : trend.error ? <p role="alert" className="alert-error">{tr(trend.error)}</p> : <Trend sessions={trend} exercise={current} />}
        </section>
      )}

      <section aria-labelledby="history-title" aria-busy={busy}>
        <h2 id="history-title" className="section-title">{t.histTitle}</h2>
        <p className="mb-4 text-sm">{c.historyIntro}</p>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="field-label min-w-0 text-ink">{t.exercise}
            <select className="field max-w-[18rem]" value={filter.exercise} onChange={(e) => setFilter({ ...filter, exercise: e.target.value })}><option value="">{c.allExercises}</option>{choices.map((x) => <option key={x.key} value={x.key}>{label(x)}</option>)}</select>
          </label>
          <label className="field-label text-ink">{c.from}<input type="date" className="field" value={filter.from} max={filter.to || undefined} onChange={(e) => setFilter({ ...filter, from: e.target.value })} /></label>
          <label className="field-label text-ink">{c.to}<input type="date" className="field" value={filter.to} min={filter.from || undefined} onChange={(e) => setFilter({ ...filter, to: e.target.value })} /></label>
          {filtered && <button className="btn-ghost" onClick={() => setFilter(EMPTY)}>{c.clearFilters}</button>}
        </div>
        {error && <div role="alert" className="alert-error mb-4 flex-wrap items-center"><span className="me-auto">{t.histLoadError} {tr(error)}</span><button className="btn-secondary" onClick={() => load(list?.length ? next : undefined)}>{t.histRetry}</button></div>}
        {list === null ? !error && <div className="skeleton h-32" aria-label={t.loading} /> : list.length === 0 ? <p className="text-sm">{filtered ? c.noMatch : t.histEmpty}</p> : (
          <ul className="flex flex-col divide-y divide-rule rounded-3xl ring-1 ring-rule">
            {list.map((s) => (
              <li key={s._id} className="p-4">
                <details>
                  <summary className="text-ink">
                    <span className="inline-block max-w-[calc(100%-2rem)] align-top">
                      <span className="block"><bdi>{nameOf(s)}</bdi> <span className="font-normal text-body">· {t[s.side]}</span></span>
                      <span className="block text-sm font-normal text-body">{fmtWhen(s.performedAt, locale)}</span>
                      <span className="block text-sm font-normal text-body">{sessionFacts(s, t).text}{s.painScore != null ? ` · ${t.histPain(s.painScore)}` : ''}</span>
                      {s.replies?.length > 0 && <span className="mt-1 flex items-center gap-1.5 text-sm text-accent-hover"><MessageSquareText aria-hidden className="h-4 w-4" />{c.hasReply}</span>}
                    </span>
                  </summary>
                  <div className="mt-3"><SessionDetail session={s} /></div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {next && <button className="btn-secondary mt-4" onClick={() => load(next)} disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.histMore}</button>}
      </section>
    </div>
  )
}
