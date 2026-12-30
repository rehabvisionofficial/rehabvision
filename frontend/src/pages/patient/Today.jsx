// =============================================================================
// Today.jsx — the patient's start page: one thing to do now (care/todayState.js),
// today's exercises, the week, and a private goal.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BellRing, CircleCheck, CloudOff, LoaderCircle, MessageSquare, Target } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { toast } from 'react-hot-toast'
import { api, forgetFailedSession } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import { todayState } from '../../care/todayState'
import { atTime, changeText, dayName, longDay, mediumDay, onDay, scheduleText } from '../../care/text'
import { exerciseName } from '../../care/names'
import { Choices } from '../../care/FeelForm'
import ExerciseInfo, { ExerciseTitle } from '../../care/ExerciseInfo'
import WeekStrip from '../../care/WeekStrip'
import RateCard from '../../components/physios/RateCard'
import { BARRIERS } from '../../shared/review.js'
import JoinPhysio from './JoinPhysio'
import Waitlist from './Waitlist'

const WELCOMED = 'welcomedBack' // this tab only

export default function Today({ onStart }) {
  const { user } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const { plan, error, catalog, resources, waiting, reload, saveCare, refreshWaiting } = usePlan()
  const [, setParams] = useSearchParams()
  const [welcomed, setWelcomed] = useState(() => { try { return sessionStorage.getItem(WELCOMED) === '1' } catch { return false } })
  const [skipping, setSkipping] = useState(false)
  const listRef = useRef(null)
  const go = (view) => setParams(view ? { view } : {})

  const now = plan && todayState({ plan, waiting: waiting.filter((x) => x.summary && !x.failed).map((x) => x.summary), linked: Boolean(user.physio), welcomed })
  // A plan with nothing new to tell (the first one, or the same as before) counts as read once it has been on screen
  const first = now?.canStart && now.program.version > (plan.planSeen ?? -1) ? now.program.version : null
  useEffect(() => { if (first != null) api('/patient/plan/seen', { method: 'PUT', body: { version: first } }).catch(() => {}) }, [first])

  if (!plan) {
    return error ? (
      <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={reload}>{c.retry}</button></div>
    ) : <div className="skeleton h-56" aria-busy="true" aria-label={t.loading} />
  }

  const s = now.state
  const ctx = { t, lang, locale, catalog }
  const names = { physio: user.physio?.name ?? '' }
  const n = now.exercises.length
  const showList = () => { listRef.current?.scrollIntoView({ block: 'start' }); listRef.current?.focus({ preventScroll: true }) }
  const dismissGap = () => { try { sessionStorage.setItem(WELCOMED, '1') } catch { /* ignore */ } setWelcomed(true); showList() }

  const w = c.today
  const [title, text, act] = {
    unlinked: [w.unlinkedTitle, w.unlinkedText],
    noplan: [w.noplanTitle, now.upcoming ? c.startsOn(longDay(now.upcoming.effectiveFrom, locale)) : w.noplanText, () => go('care')],
    assigned: [w.assignedTitle(n), w.assignedText, showList],
    weekly: [w.weeklyTitle(now.week.completed, now.week.goal), w.weeklyText, onStart],
    weekDone: [w.weekDoneTitle, w.weekDoneText, () => go('progress')],
    due: [w.dueTitle(n), w.dueText, onStart],
    partial: [w.partialTitle(now.done, n), w.partialText, onStart],
    stopped: [w.stoppedTitle, now.pending ? w.stoppedPending : w.stoppedText, () => go('progress')],
    complete: [w.completeTitle, w.completeText, () => go('progress')],
    rest: [w.restTitle, now.next ? w.restText(dayName(now.next, locale)) : w.restNone, () => go('progress')],
    skipped: [w.skippedTitle, w.skippedText, () => go('progress')],
    paused: [w.pausedTitle, now.until ? w.pausedUntil(longDay(now.until, locale)) : w.pausedOpen, () => go('care')],
    ended: [w.endedTitle, w.endedText, () => go('progress')],
    reply: [w.replyTitle(names.physio), w.replyText, () => go('messages')],
    changed: [w.changedTitle(names.physio), w.changedText, showList],
    gap: [w.gapTitle, w.gapText, dismissGap],
  }[s]
  const canStart = now.canStart
  const line = plan.care.tone !== 'minimal' && !plan.care.quiet && c.encourage[s]
  const failed = waiting.filter((x) => x.failed)

  return (
    <div className="flex flex-col gap-8">
      {error && <p role="status" className="notice bg-amber-tint text-amber-ink"><CloudOff aria-hidden /> <span className="flex-1">{navigator.onLine === false ? c.offline : c.stale(atTime(plan.at, locale))}</span> <button className="btn-secondary" onClick={reload}>{c.retry}</button></p>}

      <section aria-labelledby="now-title" className="hero-card" data-tour={s === 'unlinked' ? 'physio' : undefined}>
        <h2 id="now-title" className="text-2xl font-semibold leading-tight sm:text-3xl">{title}</h2>
        <p className="max-w-prose text-body sm:text-lg">{text}</p>
        {line && <p className="text-accent-hover">{line}</p>}
        {s === 'unlinked' ? <JoinPhysio /> : s === 'changed' ? <Changes program={now.program} changes={now.changes} ctx={ctx} /> : (
          <button className="btn-primary btn-lg mt-2 self-start" onClick={act}>{w[`${s}Go`]} <ArrowRight aria-hidden className="rtl:-scale-x-100" /></button>
        )}
        {s === 'due' && !skipping && <button className="btn-ghost -ms-3 self-start px-3" onClick={() => setSkipping(true)}>{c.notToday}</button>}
        {s === 'skipped' && <button className="btn-ghost -ms-3 self-start px-3" onClick={async () => { await api('/patient/skip', { method: 'DELETE' }).catch((e) => toast.error(tr(e.message))); reload() }}>{c.undo}</button>}
        {skipping && s === 'due' && <Skip onClose={() => setSkipping(false)} onDone={() => { setSkipping(false); reload() }} />}
      </section>
      {s === 'unlinked' && <Waitlist />}

      {plan.unread > 0 && ['paused', 'ended', 'changed'].includes(s) && (
        <p className="notice flex-wrap items-center"><MessageSquare aria-hidden /> <span className="me-auto">{w.replyTitle(names.physio)}</span> <button className="btn-secondary" onClick={() => go('messages')}>{w.replyGo}</button></p>
      )}
      {waiting.length > failed.length && <p role="status" className="notice bg-amber-tint text-amber-ink"><CloudOff aria-hidden /> <span>{c.state.pending}</span></p>}
      {failed.map((x) => (
        <p key={x.id} role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.state.failed} {tr(x.failed)}</span>
          <button className="btn-secondary" onClick={() => { forgetFailedSession(x.id); refreshWaiting() }}>{c.remove}</button></p>
      ))}

      {n > 0 && !['paused', 'ended'].includes(s) && (
        <section ref={listRef} tabIndex={-1} aria-labelledby="ex-title" className="scroll-mt-20 outline-none" data-tour="exercises">
          <h2 id="ex-title" className="section-title mb-1">{['due', 'partial', 'complete', 'stopped'].includes(s) ? c.todaysExercises : c.yourExercises}</h2>
          <p className="mb-4 text-sm text-muted">
            {scheduleText(now.program.schedule, ctx)}
            {now.program.version > 0 && now.program.publishedAt && ` · ${c.setBy(now.program.physioName ?? names.physio, onDay(now.program.publishedAt, locale))}`}
          </p>
          <ul className="flex flex-col gap-3">
            {now.exercises.map((item, i) => (
              <li key={now.progress[i].key} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h3 className="me-auto min-w-0"><ExerciseTitle item={item} catalog={catalog} /></h3>
                  <State x={now.progress[i]} />
                </div>
                <details className="mt-3 [&[open]>summary]:mb-3">
                  <summary className="text-sm">{t[item.side]} · {c.dose(item.sets ?? 1, item.reps)}</summary>
                  <ExerciseInfo item={item} catalog={catalog} resources={resources} />
                </details>
                {canStart && now.progress[i].state === 'stopped' && <p className="mt-3 text-sm text-amber-ink">{c.stoppedNote}</p>}
                {canStart && now.progress[i].state !== 'done' && (
                  <button className="btn-secondary mt-3" onClick={() => onStart(i)} aria-label={`${c.begin}: ${exerciseName(item, ctx)}`}>{c.begin}</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {n > 0 && !plan.care.hideProgress && now.program.schedule?.type !== 'none' && (
        <section aria-labelledby="week-title" className="panel">
          <h2 id="week-title" className="mb-1 text-xl font-semibold">{c.week}</h2>
          <WeekStrip week={now.week} today={now.today} />
        </section>
      )}
      {['complete', 'due'].includes(s) && now.program.schedule?.type === 'days' && plan.lastActivity && <RemindOffer onLook={() => go('reminders')} />}
      {user.physio && <Goal care={plan.care} saveCare={saveCare} />}
      <RateCard refreshKey={plan.sessions.length} />
      <p className="text-sm leading-relaxed text-muted">{t.safetyNote}</p>
      {plan.programs.filter((p) => p.effectiveFrom > now.today).map((p) => <p key={p.version} className="notice">{w.changedTitle(names.physio)} {c.startsOn(mediumDay(p.effectiveFrom, locale))}</p>)}
    </div>
  )
}

function State({ x }) {
  const { t } = useLang()
  const c = t.care
  if (x.state === 'done') return <span className="pill-ok"><CircleCheck aria-hidden /> {c.doneToday}</span>
  if (x.state === 'stopped') return <span className="pill-wait">{c.stoppedToday}</span>
  if (x.state === 'partial') return <span className="pill-wait">{c.startedToday(x.attempted, x.planned)}</span>
  return null
}

// What is new in the plan, before starting with it
function Changes({ program, changes, ctx }) {
  const { reload, milestone } = usePlan()
  const { t, tr } = useLang()
  const c = t.care
  const [busy, setBusy] = useState(false)
  const ok = async () => {
    setBusy(true)
    try {
      await api('/patient/plan/seen', { method: 'PUT', body: { version: program.version } })
      milestone('plan_reviewed')
      await reload()
    } catch (e) { toast.error(tr(e.message)); setBusy(false) }
  }
  return (
    <>
      <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-rule">
        <h3 className="font-semibold">{c.newPlan}</h3>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-sm">{changes.map((x, i) => <li key={i}>{changeText(x, ctx)}</li>)}</ul>
      </div>
      <button className="btn-primary btn-lg self-start" onClick={ok} disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.planOk}</button>
    </>
  )
}

function Skip({ onClose, onDone }) {
  const { t, tr } = useLang()
  const c = t.care
  const [barrier, setBarrier] = useState(null)
  const [busy, setBusy] = useState(false)
  const skip = async () => {
    setBusy(true)
    try { await api('/patient/skip', { method: 'POST', body: barrier ? { barrier } : {} }); onDone() } catch (e) { toast.error(tr(e.message)); setBusy(false) }
  }
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-rule">
      <div><h3 className="font-semibold">{c.skipTitle}</h3><p className="text-sm text-muted">{c.skipText}</p></div>
      <Choices legend={c.barrierQ} name="skip" options={BARRIERS.map((k) => [k, c.barriers[k]])} value={barrier} onChange={setBarrier} />
      <div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={skip} disabled={busy}>{c.skipGo}</button><button className="btn-ghost" onClick={onClose}>{t.cancel}</button></div>
    </div>
  )
}

function Goal({ care, saveCare }) {
  const { t, tr } = useLang()
  const c = t.care
  const [text, setText] = useState(null) // null = not editing
  const save = async (e) => {
    e.preventDefault()
    try { await saveCare({ goal: text }); setText(null) } catch (err) { toast.error(tr(err.message)) }
  }
  if (text === null) {
    return care.goal ? (
      <section className="panel flex flex-wrap items-center gap-3" aria-labelledby="goal-title">
        <Target aria-hidden className="h-6 w-6 shrink-0 text-accent" />
        <div className="min-w-0 flex-1"><h2 id="goal-title" className="text-sm font-semibold text-muted">{c.goalTitle}</h2><p className="text-ink" dir="auto">{care.goal}</p></div>
        <button className="btn-ghost" onClick={() => setText(care.goal)}>{c.edit}</button>
      </section>
    ) : <button className="btn-ghost -ms-2 self-start px-3" onClick={() => setText('')}><Target aria-hidden /> {c.goalAdd}</button>
  }
  return (
    <form onSubmit={save} className="panel flex flex-col gap-3">
      <label className="field-label text-ink">{c.goalTitle}
        <input className="field" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder={c.goalPlaceholder} dir="auto" autoFocus />
      </label>
      <p className="text-sm text-muted">{c.goalHelp}</p>
      <div className="flex gap-2"><button className="btn-primary">{c.save}</button><button type="button" className="btn-ghost" onClick={() => setText(null)}>{t.cancel}</button></div>
    </form>
  )
}

// Asked once. "Maybe later" is as easy as yes, and is remembered.
function RemindOffer({ onLook }) {
  const { t } = useLang()
  const c = t.care
  const [show, setShow] = useState(false)
  useEffect(() => { api('/reminders').then((r) => setShow(Boolean(r.pushKey) && !r.prefs.asked && !r.prefs.push)).catch(() => {}) }, [])
  if (!show) return null
  const later = () => { setShow(false); api('/reminders', { method: 'PUT', body: { asked: true } }).catch(() => {}) }
  return (
    <section className="panel flex flex-col gap-3" aria-labelledby="remind-title">
      <h2 id="remind-title" className="flex items-center gap-2 text-lg font-semibold"><BellRing aria-hidden className="h-5 w-5 text-accent" /> {c.remindOffer}</h2>
      <p className="text-sm text-muted">{c.remindOfferText}</p>
      <div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={onLook}>{c.remindYes}</button><button className="btn-secondary" onClick={later}>{c.remindNo}</button></div>
    </section>
  )
}
