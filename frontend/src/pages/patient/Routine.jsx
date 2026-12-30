// =============================================================================
// Routine.jsx — today's exercises, one after another:
//   read about it -> camera (or log by hand, where the physio allows it) -> saved
//   -> how was it? (optional) -> next … -> summary of today
// Each result is saved the moment the exercise ends, before any question. The plan
// is checked again before every exercise: a change, break or end applies at once.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Camera, CircleCheck, CloudOff, Hand, Info, LoaderCircle, TriangleAlert } from 'lucide-react'
import { addSessionReport, pendingSessions, saveSession } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { loadLang } from '../../i18n/messages'
import { usePlan } from '../../care/planContext'
import { todayState } from '../../care/todayState'
import { dropDraft, holdDraft, keepDraft } from '../../care/draft'
import { exerciseName, howTo } from '../../care/names'
import { changeText } from '../../care/text'
import ExerciseCoach from '../../pose/ExerciseCoach'
import { registerCustomExercises } from '../../pose/angles'
import { programChanges } from '../../shared/program.js'
import ExerciseInfo, { ExerciseTitle } from '../../care/ExerciseInfo'
import ExerciseDemo from '../../show/ExerciseDemo'
import SessionResult, { EndedChip, RecordedLine } from '../../care/SessionResult'
import FeelForm from '../../care/FeelForm'
import { newId } from '../../sessionQueue'
import { choiceOf } from '../../shared/motion.js'

export default function Routine({ start, onClose }) {
  const { user, logout } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const { plan, catalog, resources, waiting, reload, reloadCatalog, refreshWaiting, milestone } = usePlan()
  const [phase, setPhase] = useState('preview') // preview | hand | coach | result | summary
  const [key, setKey] = useState(null)          // the exercise on screen
  const [done, setDone] = useState([])          // results of this routine: { summary, save, report }
  const [notice, setNotice] = useState(null)    // the plan changed on the way
  const [checking, setChecking] = useState(false)
  const [run, setRun] = useState(null)          // what the camera screen works with: it never changes on the way
  const topRef = useRef(null)

  const now = todayState({ plan, waiting: waiting.filter((x) => x.summary && !x.failed).map((x) => x.summary), linked: Boolean(user.physio), welcomed: true })
  const program = now.program
  const items = now.exercises
  const at = Math.max(0, items.findIndex((_, i) => now.progress[i].key === key))
  const item = items[at]

  // Where to begin: the exercise that was tapped, else the first one not done yet
  const begin = useRef(start)
  useEffect(() => {
    if (key || !items.length) return
    const i = Number.isInteger(begin.current) ? begin.current : now.progress.findIndex((x) => x.state !== 'done')
    setKey(now.progress[Math.max(0, i)].key)
  }, [key, items.length, now.progress])

  // Another step: start at the top, and tell screen readers where we are
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); topRef.current?.focus({ preventScroll: true }) }, [phase, key])

  // A changed plan is shown here with its changes (check below), so it doesn't end the routine
  const stopped = !item || (!now.canStart && now.state !== 'changed')

  // Before turning on the camera: is this still the plan?
  const check = async (next) => {
    setChecking(true)
    const fresh = await reload({ timeout: 15000 })
    setChecking(false)
    // s = the plan and today's results as they are at this moment
    const go = (s) => {
      const i = s.progress.findIndex((x) => x.key === key)
      setRun({ item: s.exercises[i], version: s.program.version, already: s.progress[i].state === 'done' ? 0 : s.progress[i].attempted })
      setPhase(next)
    }
    if (!fresh) { setNotice({ unknown: true }); go(now); return } // offline: go on with the last version
    const s = todayState({ plan: fresh, waiting: pendingSessions(user._id).filter((x) => x.summary && !x.failed).map((x) => x.summary), linked: Boolean(user.physio), welcomed: true })
    if (!s.canStart && s.state !== 'changed') { setNotice(null); setPhase('preview'); return }
    if (s.program.version !== program.version) {
      setNotice({ changes: programChanges(program, s.program) })
      if (!s.progress.some((x) => x.key === key)) setKey(null)
      setPhase('preview')
      return
    }
    // Finished meanwhile (another tab or phone): don't ask for it a second time
    if (s.progress.find((x) => x.key === key).state === 'done' && now.progress[at].state !== 'done') { setNotice(null); setKey(null); setPhase('preview'); return }
    setNotice(null)
    go(s)
  }

  const release = useRef(null)
  useEffect(() => {
    if (phase !== 'coach') return
    release.current = holdDraft(user._id)
    return () => release.current?.()
  }, [phase, user._id])

  // The version that was being followed, even if a newer one arrives meanwhile
  const withPlan = (summary) => ({ ...summary, programVersion: (run?.version ?? program?.version) || undefined })
  const patchLast = (patch) => setDone((list) => list.map((x, i) => (i === list.length - 1 ? { ...x, ...patch } : x)))

  const save = async (summary) => {
    try {
      const saved = await saveSession(user._id, summary)
      patchLast({ save: saved.state, saved, error: null })
      if (summary.source === 'camera' && summary.endReason !== 'stopped') milestone('first_setup')
    } catch (e) {
      if (e.status === 401) logout()
      patchLast({ save: 'failed', error: e.message })
    }
    refreshWaiting()
    reload()
  }
  const finish = (raw) => {
    const summary = withPlan(raw)
    // Stopped before the first repetition is still worth telling; just looking around is not
    if (!summary.reps.length && summary.endReason === 'interrupted') { dropDraft(user._id); setPhase('preview'); return }
    setDone((list) => [...list, { summary, save: 'saving', name: exerciseName(run?.item ?? item, { t, lang, catalog }) }])
    setPhase('result')
    save(summary) // on this device first, then to the server (sessionQueue.js)…
    dropDraft(user._id) // …so from here the draft is no longer needed
  }
  const byHand = () => {
    const time = new Date().toISOString()
    finish({
      clientId: newId(), exerciseId: item.exerciseId, side: item.side, reps: [], source: 'self_report', endReason: 'finished', startedAt: time, performedAt: time,
      plan: { startAngle: item.startAngle, targetAngle: item.targetAngle, permittedMin: item.permittedMin, permittedMax: item.permittedMax, reps: item.reps, ...(item.sets > 1 ? { sets: item.sets } : {}) },
    })
  }

  const last = done.at(-1)
  const report = async (answers) => {
    try {
      const state = await addSessionReport(user._id, last.saved ?? { clientId: last.summary.clientId }, last.summary, answers)
      patchLast({ report: state, summary: { ...last.summary, ...answers } })
      if (Object.keys(answers).length && last.summary.endReason !== 'stopped') milestone('first_checkin')
    } catch (e) { patchLast({ report: 'failed', error: e.message }) }
    refreshWaiting()
    reload()
  }

  // Next = the following one in order that is not done yet
  const nextIndex = useMemo(() => {
    const order = [...items.keys()].map((i) => (at + 1 + i) % (items.length || 1))
    return order.find((i) => i !== at && now.progress[i]?.state === 'todo') ?? order.find((i) => i !== at && now.progress[i]?.state === 'partial')
  }, [items, at, now.progress])
  const goNext = () => { setKey(now.progress[nextIndex].key); setPhase('preview') }

  if (phase === 'coach' && run) {
    // Measured as this version of the plan says, even if the exercise was edited since
    if (run.item.movement) registerCustomExercises([{ id: run.item.exerciseId, movement: run.item.movement, side: run.item.madeSide ?? run.item.side, motion: run.item.motion }].filter((e) => e.id.startsWith('custom:')))
    const how = howTo(run.item, { lang, catalog })
    return (
      <ExerciseCoach key={key} assignment={run.item} name={exerciseName(run.item, { t, lang, catalog })} lang={loadLang() ?? lang} already={run.already}
        help={how && { setup: how.setup, camera: how.camera, lang: how.lang }}
        demo={<ExerciseDemo item={run.item} catalog={catalog} />}
        onProgress={(s) => keepDraft(user._id, withPlan(s))} onFinish={finish} onCancel={() => setPhase('preview')} />
    )
  }

  const head = (title, back = onClose) => (
    <div className="flex items-start gap-2">
      <button className="btn-ghost -ms-2 px-2.5" onClick={back} aria-label={c.back}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /></button>
      <div className="min-w-0 flex-1">
        {items.length > 1 && phase !== 'summary' && <p className="text-sm font-semibold text-muted">{c.step(at + 1, items.length)}</p>}
        <h2 ref={topRef} tabIndex={-1} className="text-2xl font-semibold leading-tight outline-none">{title}</h2>
      </div>
    </div>
  )

  if (phase === 'summary') {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        {head(c.summary)}
        <p className="text-lg text-body">{now.state === 'complete' ? `${c.today.completeTitle} ${c.today.completeText}` : now.state === 'stopped' ? (now.pending ? c.today.stoppedPending : c.today.stoppedText) : c.today.partialText}</p>
        <ul className="flex flex-col gap-3">
          {done.map((x) => (
            <li key={x.summary.clientId} className="card p-4">
              <p className="flex flex-wrap items-center gap-2 font-bold text-ink"><bdi>{x.name}</bdi> <span className="chip">{t[choiceOf(x.summary)]}</span> <EndedChip session={x.summary} /></p>
              <p className="text-sm"><RecordedLine session={x.summary} /></p>
              <SaveState x={x} onRetry={null} />
            </li>
          ))}
        </ul>
        <button className="btn-primary btn-lg self-start" onClick={onClose}>{c.close}</button>
      </div>
    )
  }

  if (phase === 'result' && last) {
    const s = last.summary
    const early = s.endReason === 'stopped'
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        {head(last.name, () => setPhase('summary'))}
        <section className="panel flex flex-col gap-4" aria-label={c.summary}>
          <p className="flex flex-wrap items-center gap-2"><span className="chip bg-accent-tint text-accent-hover">{t[choiceOf(s)]}</span> <EndedChip session={s} /></p>
          <SaveState x={last} onRetry={() => { patchLast({ save: 'saving' }); save(s) }} />
          {early && <p className="well text-sm">{c.encourage.stopped}</p>}
          <SessionResult session={s} />
        </section>
        {last.report && last.report !== 'failed'
          ? <p role="status" className="notice bg-accent-tint text-accent-hover"><CircleCheck aria-hidden /> {last.report === 'saved' ? c.reportSaved : c.reportPending}</p>
          : last.save !== 'failed' && <FeelForm key={s.clientId} stopped={early} onSave={report} />}
        {last.report === 'failed' && <p role="alert" className="alert-error">{tr(last.error)}</p>}
        <div className="flex flex-wrap gap-3">
          {/* After an early stop nothing invites to more: the list on Today stays there */}
          {nextIndex !== undefined && !stopped && !early ? (
            <>
              <button className="btn-primary btn-lg" onClick={goNext} disabled={last.save === 'saving'}>{c.next} <ArrowRight aria-hidden className="rtl:-scale-x-100" /></button>
              <button className="btn-secondary btn-lg" onClick={() => setPhase('summary')}>{c.endHere}</button>
            </>
          ) : <button className="btn-primary btn-lg" onClick={() => setPhase('summary')}>{c.finishRoutine}</button>}
        </div>
      </div>
    )
  }

  if (stopped) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        {head(c.routine)}
        <p role="alert" className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden /> {c.planStopped}</p>
        <button className="btn-primary self-start" onClick={onClose}>{c.back}</button>
      </div>
    )
  }

  const progress = now.progress[at]
  const missing = item.exerciseId.startsWith('custom:') && !item.movement && !catalog?.exercises.some((e) => e.id === item.exerciseId)
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      {head(<ExerciseTitle item={item} catalog={catalog} className="" />)}
      {notice?.changes && (
        <div role="alert" className="notice bg-info-tint text-ink"><Info aria-hidden /><div><p>{c.planChanged}</p><ul className="mt-1 list-disc ps-5 text-sm">{notice.changes.map((x, i) => <li key={i}>{changeText(x, { t, lang, locale, catalog })}</li>)}</ul></div></div>
      )}
      {notice?.unknown && <p role="status" className="notice bg-amber-tint text-amber-ink"><CloudOff aria-hidden /> {c.planUnknown}</p>}
      {progress.state === 'stopped' && <p className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden /> {c.stoppedNote}</p>}
      {progress.state === 'partial' && <p className="notice"><Info aria-hidden /> {c.startedToday(progress.attempted, progress.planned)}</p>}
      <p className="text-muted">{c.previewIntro}</p>
      <ExerciseInfo item={item} catalog={catalog} resources={resources} open />
      {phase === 'hand' ? (
        <section className="panel flex flex-col gap-3">
          <h3 className="text-lg font-semibold">{c.handTitle}</h3>
          <p className="text-sm text-muted">{c.handText}</p>
          <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={byHand}><Hand aria-hidden /> {c.handGo}</button><button className="btn-ghost" onClick={() => setPhase('preview')}>{t.cancel}</button></div>
        </section>
      ) : (
        <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-3 bg-white/95 px-4 py-3 sm:static sm:mx-0 sm:p-0">
          <button className="btn-primary btn-lg" onClick={() => check('coach')} disabled={checking || missing}>{checking ? <LoaderCircle aria-hidden className="animate-spin" /> : <Camera aria-hidden />} {c.begin}</button>
          {missing && <p role="alert" className="alert-error w-full flex-wrap items-center"><span className="me-auto">{c.loadFailed}</span><button className="btn-secondary" onClick={reloadCatalog}>{c.retry}</button></p>}
          {item.allowSelfReport && <button className="btn-secondary btn-lg" onClick={() => check('hand')} disabled={checking}>{c.logByHand}</button>}
        </div>
      )}
    </div>
  )
}

function SaveState({ x, onRetry }) {
  const { t, tr } = useLang()
  const c = t.care.state
  if (x.save === 'saving') return <p role="status" className="flex items-center gap-2 text-sm text-muted"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> {c.saving}</p>
  if (x.save === 'saved') return <p role="status" className="flex items-center gap-2 text-sm font-medium text-success"><CircleCheck aria-hidden className="h-4 w-4 shrink-0" /> {c.saved}</p>
  if (x.save === 'pending') return <p role="status" className="flex items-start gap-2 text-sm font-medium text-amber-ink"><CloudOff aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {c.pending}</p>
  return (
    <p role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.failed} {tr(x.error)}</span>
      {onRetry && <button className="btn-secondary" onClick={onRetry}>{t.care.retry}</button>}</p>
  )
}
