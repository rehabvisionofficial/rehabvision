// =============================================================================
// Progress.jsx — the week, one exercise over time, and every past result with
// filters. Older results load a page at a time (GET /api/sessions/mine).
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, MessageSquareText } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import { todayState } from '../../care/todayState'
import { exerciseName } from '../../care/names'
import { mediumDay, onDay, when } from '../../care/text'
import { More } from '../../components/More'
import SessionResult, { EndedChip, RecordedLine, SessionReport } from '../../care/SessionResult'
import TrendChart from '../../care/TrendChart'
import WeekStrip from '../../care/WeekStrip'
import { choiceOf } from '../../shared/motion.js'

export default function Progress() {
  const { user, logout } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const { plan, catalog, waiting } = usePlan()
  const [, setParams] = useSearchParams()
  const [f, setF] = useState({ exercise: '', side: '', from: '', to: '' })
  const [list, setList] = useState(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [known, setKnown] = useState({}) // every exercise seen so far, for the filter
  const [trendKey, setTrendKey] = useState(null)
  const [trend, setTrend] = useState(null)
  const nameOf = useCallback((s) => exerciseName(s, { t, lang, catalog }), [t, lang, catalog])

  const load = useCallback(async (before) => {
    setBusy(true)
    setError('')
    const q = new URLSearchParams(Object.entries({ ...f, before }).filter(([, v]) => v))
    try {
      const d = await api(`/sessions/mine${q.size ? `?${q}` : ''}`)
      setList((old) => (before ? [...(old ?? []), ...d.sessions] : d.sessions))
      setMore(d.more)
      setKnown((k) => ({ ...k, ...Object.fromEntries(d.sessions.map((s) => [s.exerciseId, s])) }))
    } catch (e) {
      if (e.status === 401) logout(); else setError(e.message)
    } finally { setBusy(false) }
  }, [f, logout])
  useEffect(() => { load() }, [load, plan?.sessions.length])

  // The trend starts with the exercise done last
  const pairs = useMemo(() => {
    const all = [...(list ?? []), ...(plan?.sessions ?? []), ...(plan?.programs.at(-1)?.exercises ?? [])]
    return [...new Map(all.filter((s) => s.source !== 'self_report').map((s) => [`${s.exerciseId}|${s.side}`, s])).entries()]
  }, [list, plan])
  const picked = trendKey ?? pairs[0]?.[0]
  useEffect(() => {
    if (!picked) return
    let on = true
    const [exercise, side] = picked.split('|')
    setTrend(null)
    api(`/sessions/mine?limit=50&exercise=${encodeURIComponent(exercise)}&side=${side}`).then((d) => on && setTrend(d.sessions)).catch(() => on && setTrend([]))
    return () => { on = false }
  }, [picked, plan?.sessions.length])

  const now = plan && todayState({ plan, waiting: waiting.filter((x) => x.summary && !x.failed).map((x) => x.summary), linked: Boolean(user.physio), welcomed: true })
  const filtered = Object.values(f).some(Boolean)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  return (
    <div className="flex flex-col gap-8">
      <h2 className="sr-only">{c.progress}</h2>
      {now?.week && !plan.care.hideProgress && now.exercises.length > 0 && (
        <section aria-labelledby="week-title" className="panel">
          <h3 id="week-title" className="mb-1 text-xl font-semibold">{c.week}</h3>
          <WeekStrip week={now.week} today={now.today} />
        </section>
      )}

      {pairs.length > 0 && (
        <section aria-labelledby="trend-title">
          <h3 id="trend-title" className="section-title mb-3">{c.trends}</h3>
          <label className="field-label mb-4 max-w-md text-ink">{c.filterExercise}
            <select className="field" value={picked} onChange={(e) => setTrendKey(e.target.value)}>
              {pairs.map(([k, s]) => <option key={k} value={k}>{nameOf(s)} · {t[choiceOf(s)]}</option>)}
            </select>
          </label>
          {trend === null ? <div className="skeleton h-48" aria-label={t.loading} /> : <TrendChart sessions={trend} name={nameOf(pairs.find(([k]) => k === picked)?.[1])} />}
        </section>
      )}

      <section aria-labelledby="hist-title" aria-busy={busy}>
        <h3 id="hist-title" className="section-title mb-1">{c.history}</h3>
        <p className="mb-4 text-sm text-muted">{c.historyIntro}</p>
        <More className="mb-3" label={c.simple.filter} hint={[known[f.exercise] && nameOf(known[f.exercise]), f.side && t[f.side], f.from && `${c.filterFrom} ${mediumDay(f.from, locale)}`, f.to && `${c.filterTo} ${mediumDay(f.to, locale)}`].filter(Boolean).join(' · ')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="field-label col-span-2 text-ink sm:col-span-1">{c.filterExercise}
            <select className="field-sm" value={f.exercise} onChange={set('exercise')}><option value="">{c.all}</option>{Object.values(known).map((s) => <option key={s.exerciseId} value={s.exerciseId}>{nameOf(s)}</option>)}</select>
          </label>
          <label className="field-label col-span-2 text-ink sm:col-span-1">{c.filterSide}
            <select className="field-sm" value={f.side} onChange={set('side')}><option value="">{c.all}</option><option value="left">{t.left}</option><option value="right">{t.right}</option></select>
          </label>
          <label className="field-label text-ink">{c.filterFrom}<input type="date" className="field-sm" value={f.from} max={f.to || undefined} onChange={set('from')} /></label>
          <label className="field-label text-ink">{c.filterTo}<input type="date" className="field-sm" value={f.to} min={f.from || undefined} onChange={set('to')} /></label>
        </div>
        </More>
        {filtered && <button className="btn-ghost -ms-2 mb-3 px-3" onClick={() => setF({ exercise: '', side: '', from: '', to: '' })}>{c.clear}</button>}
        {error && <div role="alert" className="alert-error mb-4 flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={() => load()}>{c.retry}</button></div>}
        {list === null ? !error && <div className="skeleton h-32" aria-label={t.loading} /> : list.length === 0 ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{filtered ? c.noMatch : c.noHistory}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
            {list.map((s) => (
              <li key={s._id} className="px-4 py-3 sm:px-5">
                <details className="group">
                  <summary className="!flex items-start gap-2 text-ink">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3"><bdi className="font-semibold">{nameOf(s)} · {t[choiceOf(s)]}</bdi><time dateTime={s.performedAt} className="text-sm font-normal text-muted">{when(s.performedAt, locale)}</time></span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-normal text-body"><RecordedLine session={s} /> <EndedChip session={s} />{s.painScore != null && <span className={s.painScore >= 7 ? 'font-semibold text-danger' : ''}>{c.painReported(s.painScore)}</span>}</span>
                    </span>
                  </summary>
                  <div className="flex flex-col gap-4 pb-2 pt-4">
                    <SessionResult session={s} />
                    <SessionReport session={s} />
                    {s.review && <p className="text-sm text-muted">{c.reviewed(s.review.byName, onDay(s.review.at, locale))}</p>}
                    {user.physio && <button className="btn-ghost -ms-2 self-start px-3" onClick={() => setParams({ view: 'messages', about: s._id })}><MessageSquareText aria-hidden /> {c.thatDay}</button>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {more && <button className="btn-secondary mt-4" onClick={() => load(list.at(-1).performedAt)} disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.loadOlder}</button>}
      </section>
    </div>
  )
}
