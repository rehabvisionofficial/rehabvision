// =============================================================================
// Today.jsx — the patient's first page. One card says where things stand with
// one main button; under it today's exercises, then the week. Everything else
// (history, messages, reminders, leaving the physio) lives on its own page.
// =============================================================================

import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { BellRing, CalendarDays, CheckCheck, ChevronRight, ClipboardList, Link2, MessageSquareText, Play, Target } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { diffPlans } from '../program/diff'
import PlanDiff from '../program/PlanDiff'
import Week, { OfflineNote } from '../program/Week'
import SessionDetail from '../program/SessionDetail'
import { dose, fmtDay } from '../program/format'
import { itemKey } from '../program/schedule'
import { api } from '../api'
import { usePatient } from './context'
import ExerciseInfo from './ExerciseInfo'
import { guideState } from './guide'
import InviteForm from './InviteForm'
import Routine from './Routine'

const ICONS = { link: Link2, message: MessageSquareText, wait: CalendarDays, plan: ClipboardList, saved: CheckCheck, rest: CalendarDays, done: CheckCheck, go: Play }

export default function Today() {
  const { user } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const navigate = useNavigate()
  const { care, known, careError, loadCare, pending, flush, prefs, settings, savePrefs, milestone, catalog, resources, nameOf } = usePatient()
  const [routine, setRoutine] = useState(null) // { items, single }
  const [review, setReview] = useState(null)   // today's sessions, opened from "View summary"
  const [planOpen, setPlanOpen] = useState(false)
  const listRef = useRef(null)
  const weekRef = useRef(null)
  const { today, week, exercises } = care

  if (routine) return <Routine {...routine} onClose={() => { setRoutine(null); loadCare() }} />

  const version = care.program?.version ?? 0
  const newPlan = known && Boolean(settings) && version > prefs.seenVersion && care.versions.length > 0
  const guide = guideState({ connected: Boolean(user.physio), today, unread: care.unread, newPlan, lastActivity: care.lastActivity, known })
  const statusOf = new Map(today.items.map((x) => [x.key, x]))
  const left = exercises.filter((a) => !['completed', 'stopped'].includes(statusOf.get(itemKey(a))?.status))
  const calm = ['stopped', 'complete', 'goalMet', 'paused', 'ended', 'notStarted', 'noPlan'].includes(today.state) || today.highPain
  const scheduled = ['due', 'interrupted'].includes(today.state)

  const openSummary = async () => {
    setReview('loading')
    try {
      const { sessions } = await api(`/sessions/mine?from=${today.date}&to=${today.date}`)
      setReview(sessions)
    } catch (e) { setReview({ error: e.message }) }
  }
  const act = {
    invite: () => document.getElementById('physio-id')?.focus(),
    messages: () => navigate('/care-team'),
    team: () => navigate('/care-team'),
    plan: () => setPlanOpen(true),
    summary: openSummary,
    week: () => weekRef.current?.scrollIntoView({ behavior: 'smooth' }),
    exercises: () => listRef.current?.scrollIntoView({ behavior: 'smooth' }),
    start: () => setRoutine({ items: left }),
    resume: () => setRoutine({ items: left }),
  }
  const Icon = ICONS[guide.icon]
  const text = c.guide[guide.key]
  // parts that may be missing are whole sentences, so nothing ends in the air
  const vars = {
    n: exercises.length, done: today.items.filter((x) => x.status === 'completed').length, name: user.physio?.name ?? '',
    next: care.next ? c.nextIs(fmtDay(care.next, locale)) : '', until: today.until ? c.untilIs(fmtDay(today.until, locale)) : '',
  }
  const say = (x) => (typeof x === 'function' ? x(vars).trim() : x)
  const plan = care.versions.find((v) => v.version === version)
  const before = care.versions.filter((v) => v.version < version && !v.endedOn).at(-1)

  return (
    <div className="flex flex-col gap-6">
      {careError && !known && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(careError)}</span><button className="btn-secondary" onClick={loadCare}>{t.histRetry}</button></div>}
      {pending > 0 && (
        <div className="flex flex-wrap items-center gap-2"><OfflineNote>{c.waiting(pending)}</OfflineNote><button className="btn-secondary" onClick={() => flush().then(loadCare)}>{t.histRetry}</button></div>
      )}

      {/* --- Guide: one message, one main button --- */}
      <section aria-labelledby="guide-title" aria-busy={!known && !careError} className="panel flex flex-col gap-4 !ring-2 !ring-accent/40">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-tint text-accent"><Icon className="h-5 w-5" /></span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">{c.guideName}</p>
            <h2 id="guide-title" className="text-xl font-semibold leading-snug sm:text-2xl">{say(text.title)}</h2>
            {prefs.guide !== 'minimal' && <p className="mt-1">{say(text.body)}</p>}
          </div>
        </div>
        {guide.action === 'invite' ? <InviteForm /> : (
          <button className="btn-primary btn-lg min-h-[3.5rem] w-full text-lg sm:w-auto sm:self-start" disabled={(guide.action === 'start' || guide.action === 'resume') && !left.length} onClick={act[guide.action]}>{c.action[guide.action]}</button>
        )}
      </section>

      {planOpen && plan && (
        <section className="panel flex flex-col gap-3" aria-labelledby="plan-title">
          <h2 id="plan-title" className="text-xl font-semibold">{c.planFrom(plan.physioName, fmtDay(plan.effectiveFrom, locale))}</h2>
          {plan.message && <p dir="auto" className="whitespace-pre-wrap rounded-2xl bg-info-tint px-4 py-3 text-ink">{plan.message}</p>}
          {before ? <PlanDiff changes={diffPlans(before.exercises, plan.exercises)} name={nameOf} /> : <p className="text-sm">{c.firstPlan}</p>}
          <button className="btn-primary self-start" onClick={() => { setPlanOpen(false); savePrefs({ seenVersion: version }).then(() => milestone('firstPlanReview')).catch(() => {}) }}>{c.planRead}</button>
        </section>
      )}

      {review && (
        <section className="panel flex flex-col gap-4" aria-labelledby="review-title">
          <h2 id="review-title" className="text-xl font-semibold">{c.todaySummary}</h2>
          {review === 'loading' ? <div className="skeleton h-24" aria-label={t.loading} /> : review.error ? <p role="alert" className="alert-error">{tr(review.error)}</p>
            : review.length === 0 ? <p className="text-sm">{pending ? c.waiting(pending) : t.histEmpty}</p>
              : review.map((s) => <div key={s._id} className="border-b border-rule pb-4 last:border-0"><h3 className="font-semibold"><bdi>{nameOf(s)}</bdi> · {t[s.side]}</h3><SessionDetail session={s} /></div>)}
          <button className="btn-secondary self-start" onClick={() => setReview(null)}>{c.close}</button>
        </section>
      )}

      {/* --- Today's exercises --- */}
      {user.physio && (
        <section ref={listRef} data-tour="exercises" aria-labelledby="ex-title" className="scroll-mt-20">
          <h2 id="ex-title" className="section-title">{scheduled ? c.todayExercises : c.assigned}</h2>
          {exercises.length === 0 ? <p className="text-sm">{t.noExercisesYet}</p> : (
            <ol className="flex flex-col divide-y divide-rule rounded-3xl ring-1 ring-rule">
              {exercises.map((a) => {
                const st = statusOf.get(itemKey(a))?.status ?? 'none'
                return (
                  <li key={itemKey(a)} className="p-4 sm:px-5">
                    <details>
                      <summary className="text-ink">
                        <span className="inline-flex max-w-[calc(100%-2rem)] flex-wrap items-baseline gap-x-2 align-top"><bdi>{nameOf(a)}</bdi><span className="font-normal text-body">{t[a.side]} · {dose(a, t)}</span>
                          {st !== 'none' && <span className={`chip ${st === 'completed' ? 'bg-success-tint text-success' : 'bg-info-tint text-ink'}`}>{c.outcome[st]}</span>}</span>
                      </summary>
                      <div className="mt-3 flex flex-col gap-3">
                        <ExerciseInfo item={a} catalog={catalog} resources={resources[a.exerciseId]} />
                        {!calm && st !== 'completed' && <button className="btn-secondary btn-lg self-start" onClick={() => setRoutine({ items: [a], single: true })}><Play aria-hidden className="rtl:-scale-x-100" /> {c.onlyThis}</button>}
                      </div>
                    </details>
                  </li>
                )
              })}
            </ol>
          )}
          {!scheduled && !calm && today.state === 'unscheduled' && exercises.length > 1 && <button className="btn-primary btn-lg mt-4" onClick={() => setRoutine({ items: left })}>{c.action.start}</button>}
        </section>
      )}

      {/* --- The week, and the person's own reason --- */}
      {user.physio && exercises.length > 0 && !prefs.hideProgress && (
        <section ref={weekRef} aria-labelledby="week-title" className="scroll-mt-20">
          <div className="mb-3 flex items-center justify-between gap-3 [&>h2]:mb-0"><h2 id="week-title" className="section-title">{c.weekTitle}</h2><Link to="/progress" className="link inline-flex min-h-[2.75rem] items-center gap-1">{c.navProgress}<ChevronRight aria-hidden className="h-4 w-4 rtl:-scale-x-100" /></Link></div>
          <Week week={week} next={care.next} />
        </section>
      )}
      {prefs.goal && <p className="flex items-start gap-3 rounded-2xl bg-paper px-4 py-3"><Target aria-hidden className="mt-1 h-5 w-5 shrink-0 text-accent" /><span><span className="block text-xs font-semibold text-muted">{c.goalLabel}</span><span dir="auto" className="text-ink">{prefs.goal}</span></span></p>}
      {/* offered only after a real plan was seen; the browser is asked on the settings page, after a preview */}
      {settings && !newPlan && exercises.length > 0 && !prefs.reminders?.enabled && !prefs.reminders?.askedAt && (
        <section className="flex flex-col gap-3 rounded-2xl bg-info-tint px-4 py-4" aria-labelledby="remind-title">
          <h2 id="remind-title" className="flex items-center gap-2 font-semibold"><BellRing aria-hidden className="h-5 w-5" />{c.rem.offerTitle}</h2>
          <p className="text-sm">{c.rem.offerText}</p>
          <div className="flex flex-wrap gap-2"><Link className="btn-secondary" to="/settings#reminders">{c.rem.see}</Link><button className="btn-secondary" onClick={() => savePrefs({ reminders: { askedAt: new Date().toISOString() } }).catch(() => {})}>{c.rem.later}</button></div>
        </section>
      )}
    </div>
  )
}
