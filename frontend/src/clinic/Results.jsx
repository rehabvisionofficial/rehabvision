// =============================================================================
// Results.jsx — a patient's records: one exercise over time, every session with
// the plan of its day, and two sessions side by side if they measured the same
// thing the same way (program/format.js comparable).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import PlanDiff from '../program/PlanDiff'
import SessionDetail from '../program/SessionDetail'
import Trend from '../program/Trend'
import { diffPlans } from '../program/diff'
import { comparable, fmtWhen, sessionFacts } from '../program/format'
import { exercisesIn } from '../program/trendData'

const STEP = 20

export default function Results({ data, nameOf, reload, open, onWrite }) {
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const [key, setKey] = useState('')
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState([])
  const [limit, setLimit] = useState(STEP)
  const target = useRef(null)
  useEffect(() => { target.current?.scrollIntoView({ block: 'center' }) }, [open])

  const choices = exercisesIn(data.sessions)
  const opened = data.sessions.find((s) => s._id === open)
  const current = choices.find((x) => x.key === key) ?? choices.find((x) => opened && x.exerciseId === opened.exerciseId && x.side === opened.side) ?? choices[0]
  if (!current) return <p className="text-sm">{c.noResults}</p>
  const list = data.sessions.filter((s) => !key || (s.exerciseId === current.exerciseId && s.side === current.side))
  const openIndex = list.findIndex((s) => s._id === open)
  const shown = list.slice(0, Math.max(limit, openIndex + 1))
  const pair = picked.map((id) => data.sessions.find((s) => s._id === id)).sort((a, b) => new Date(a.performedAt) - new Date(b.performedAt))
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)))
  const review = async (item) => {
    try { await api('/physio/review', { method: 'POST', body: { ref: item.ref, status: 'reviewed', eventAt: item.at } }); reload() } catch (e) { toast.error(tr(e.message)) }
  }
  const planOf = (s) => [{ ...s.plan, exerciseId: s.exerciseId, side: s.side, exerciseName: s.exerciseName }]
  const planChanges = pair.length === 2 ? diffPlans(planOf(pair[0]), planOf(pair[1])) : []

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="trend-title">
        <h3 id="trend-title" className="section-title">{t.care.trendTitle}</h3>
        <label className="field-label mb-3 max-w-md text-ink">{t.exercise}
          <select className="field" value={key} onChange={(e) => { setKey(e.target.value); setPicked([]) }}><option value="">{t.care.allExercises}</option>{choices.map((x) => <option key={x.key} value={x.key}>{nameOf(x)} · {t[x.side]}</option>)}</select>
        </label>
        {!key && <p className="mb-2 font-semibold text-ink"><bdi>{nameOf(current)}</bdi> · {t[current.side]}</p>}
        <Trend sessions={data.sessions} exercise={current} />
      </section>

      <section aria-labelledby="list-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 id="list-title" className="section-title mb-0">{c.views.results}</h3>
          <button className="btn-secondary" aria-pressed={picking} onClick={() => { setPicking(!picking); setPicked([]) }}>{picking ? c.compareStop : c.compare}</button>
        </div>
        {picking && pair.length < 2 && <p role="status" className="notice mb-3 bg-info-tint text-ink">{c.comparePick}</p>}
        {pair.length === 2 && (
          <div role="status" className="mb-5">
            {!comparable(...pair) ? <p className="notice bg-amber-tint text-amber-ink">{c.compareNo}</p> : (
              <>
                {planChanges.length > 0 && <div className="mb-3"><p className="mb-2 font-semibold text-amber-ink">{c.comparePlan}</p><PlanDiff changes={planChanges} name={nameOf} /></div>}
                <div className="grid gap-4 md:grid-cols-2">{pair.map((s) => <div key={s._id} className="card p-4"><h4 className="mb-2 font-semibold"><bdi>{nameOf(s)}</bdi> · {t[s.side]}<span className="block text-sm font-normal text-muted">{fmtWhen(s.performedAt, locale)}</span></h4><SessionDetail session={s} forPhysio /></div>)}</div>
              </>
            )}
          </div>
        )}
        <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
          {shown.map((s) => {
            const item = data.review.find((i) => i.ref === `session:${s._id}`)
            return (
              <li key={s._id} ref={s._id === open ? target : null} className={`flex items-start gap-3 p-4 ${s._id === open ? 'bg-info-tint/60' : ''}`}>
                {picking && <input type="checkbox" className="mt-1.5 h-5 w-5" aria-label={`${c.pick}: ${nameOf(s)}, ${fmtWhen(s.performedAt, locale)}`} checked={picked.includes(s._id)} onChange={() => toggle(s._id)} />}
                <details className="min-w-0 flex-1" open={s._id === open}>
                  <summary className="text-ink">
                    <span className="inline-block max-w-[calc(100%-2rem)] align-top">
                      <span className="block"><bdi>{nameOf(s)}</bdi> <span className="font-normal">· {t[s.side]}</span> {item && <span className={`${item.resolved ? 'pill-ok' : 'pill-wait'} text-xs`}>{c.status[item.status]}</span>}</span>
                      <span className="block text-sm font-normal text-body">{fmtWhen(s.performedAt, locale)} · {s.outcome === 'skipped' ? t.care.outcome.skipped : sessionFacts(s, t).text}</span>
                      {(s.painScore != null || s.incident || s.outcome === 'stopped') && <span className={`block text-sm ${s.painScore >= 7 || s.incident || s.outcome === 'stopped' ? 'font-semibold text-danger' : 'font-normal text-body'}`}>{[s.painScore != null && t.histPain(s.painScore), s.outcome === 'stopped' && t.care.outcome.stopped, s.incident && c.why.incident].filter(Boolean).join(' · ')}</span>}
                    </span>
                  </summary>
                  <div className="mt-3 flex flex-col gap-3">
                    <SessionDetail session={s} forPhysio />
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-secondary" onClick={() => onWrite(s)}>{c.writeAbout}</button>
                      {item && !item.resolved && <button className="btn-primary" onClick={() => review(item)}>{c.act.reviewed}</button>}
                    </div>
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
        {list.length > shown.length && <button className="btn-secondary mt-4" onClick={() => setLimit(shown.length + STEP)}>{c.showMore(list.length - shown.length)}</button>}
      </section>
    </div>
  )
}
