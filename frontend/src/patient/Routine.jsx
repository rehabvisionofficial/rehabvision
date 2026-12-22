// =============================================================================
// Routine.jsx — from "Get ready" to the summary: preview, then each exercise in
// order (camera, or a self-report if the plan allows it), a word about how it
// felt, and an end. After a stop or strong pain nothing further is offered.
// Before every next exercise the plan is read again: if the physio changed or
// paused it meanwhile, the routine ends there and says so.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, CircleCheck, CloudOff, LoaderCircle, Play, TriangleAlert } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { addSessionReport, saveDraft, saveSession } from '../api'
import ExerciseCoach from '../pose/ExerciseCoach'
import { LANGUAGES, loadLang, saveLang } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import Feedback, { cleanFeedback } from '../program/Feedback'
import SessionDetail from '../program/SessionDetail'
import { dose, sessionFacts } from '../program/format'
import { itemKey } from '../program/schedule'
import { usePatient } from './context'
import ExerciseInfo, { WhenToStop } from './ExerciseInfo'

const SOUND_KEY = 'coachSoundOff'
export const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== '1' } catch { return true } }
export const setSoundOn = (on) => { try { if (on) localStorage.removeItem(SOUND_KEY); else localStorage.setItem(SOUND_KEY, '1') } catch { /* lasts until reload */ } }

export function SaveState({ save, onRetry }) {
  const { t, tr } = useLang()
  const c = t.care
  if (save.state === 'saving') return <p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />{t.saving}</p>
  if (save.state === 'saved') return <p role="status" className="flex items-center gap-2 text-sm font-medium text-success"><CircleCheck aria-hidden className="h-4 w-4 shrink-0" />{c.saved}</p>
  return (
    <div role="alert" className="notice flex-wrap items-center bg-amber-tint text-amber-ink">
      <CloudOff aria-hidden /><span className="min-w-0 flex-1 basis-60">{save.state === 'pending' ? c.pending : `${c.saveFailed} ${tr(save.error)}`}</span>
      {onRetry && <button type="button" className="btn-secondary" onClick={onRetry}>{t.histRetry}</button>}
    </div>
  )
}

const Head = ({ ref, children }) => <h2 ref={ref} tabIndex={-1} className="text-2xl font-semibold outline-none">{children}</h2>

export default function Routine({ items, single = false, onClose }) {
  const { user } = useAuth()
  const { t, lang: appLang } = useLang()
  const c = t.care
  const { care, loadCare, flush, setPending, nameOf, catalog, resources, milestone } = usePatient()
  const [phase, setPhase] = useState('preview') // preview | coach | self | after | changed
  const [i, setI] = useState(0)
  const [results, setResults] = useState([]) // [{ item, summary, save, feedback }]
  const [feedback, setFeedback] = useState({})
  const [selfReps, setSelfReps] = useState('')
  const [busy, setBusy] = useState(false)
  const [coachChoice, setCoachChoice] = useState(loadLang)
  const coachLang = coachChoice ?? appLang // until the patient picks one, the coach speaks the app language
  const startVersion = useRef(care.program?.version ?? 0)
  const headRef = useRef(null)
  const item = items[i]
  const last = results.at(-1)
  // physio-made exercises can be measured only once their movement is loaded (pose/catalog.js)
  const notReady = !catalog && items.some((x) => x.exerciseId.startsWith('custom:'))
  const version = startVersion.current || undefined

  // Every step is a new screen: start at its top and tell screen readers
  useEffect(() => { window.scrollTo(0, 0); headRef.current?.focus({ preventScroll: true }) }, [phase, i])

  const store = async (summary) => {
    const index = results.length
    const put = (save) => setResults((r) => r.map((x, n) => (n === index ? { ...x, save } : x)))
    setResults((r) => [...r, { item, summary, save: { state: 'saving' } }])
    setFeedback({})
    setPhase('after')
    try {
      const save = await saveSession(user._id, summary)
      saveDraft(user._id, null)
      put(save)
      setPending()
      if (save.state === 'saved') loadCare()
    } catch (e) {
      put({ state: 'failed', error: e.message })
    }
    if (summary.reps.length) milestone('firstSetup')
  }

  const retry = async () => {
    if (last.save.state === 'failed') { setResults((r) => r.slice(0, -1)); return store(last.summary) }
    await flush()
    // the server knows this result by its clientId: asking again only fetches its id
    const save = await saveSession(user._id, { ...last.summary, ...cleanFeedback(feedback) }).catch((e) => ({ state: 'failed', error: e.message }))
    setPending()
    setResults((r) => [...r.slice(0, -1), { ...last, save }])
    if (save.state === 'saved') loadCare()
  }

  const strongPain = feedback.painScore >= 7
  const stopped = last?.summary.outcome === 'stopped' || last?.summary.outcome === 'partial'
  const isLast = i + 1 >= items.length
  const canGoOn = !isLast && !stopped && !strongPain

  // Sends the words about this exercise, then goes on or ends
  const leaveAfter = async (goOn) => {
    setBusy(true)
    const report = cleanFeedback(feedback)
    if (report && last.save.state !== 'failed') {
      try {
        const r = await addSessionReport(user._id, { id: last.save.id, clientId: last.summary.clientId }, report)
        if (r.state === 'saved') milestone('firstCheckIn')
      } catch (e) {
        setBusy(false)
        setResults((r) => [...r.slice(0, -1), { ...last, save: { state: 'failed', error: e.message } }])
        return
      }
    }
    setPending()
    const fresh = await loadCare()
    setBusy(false)
    if (!goOn) return onClose(results)
    if (last.save.planChanged || (fresh && ((fresh.program?.version ?? 0) !== startVersion.current || ['paused', 'noPlan'].includes(fresh.today.state)))) return setPhase('changed')
    setI(i + 1)
    setPhase('coach')
  }

  if (phase === 'coach') {
    return (
      <ExerciseCoach key={itemKey(item)} assignment={item} name={nameOf(item)} lang={coachLang} sound={soundOn()}
        onProgress={(s) => saveDraft(user._id, { ...s, programVersion: version })}
        onSelfReport={care.program?.allowSelfReport ? () => setPhase('self') : undefined}
        onFinish={(s) => store({ ...s, programVersion: version })}
        onCancel={() => (results.length ? onClose(results) : setPhase('preview'))} />
    )
  }

  if (phase === 'changed') {
    return (
      <div className="panel mx-auto flex max-w-xl flex-col gap-4">
        <Head ref={headRef}>{c.planChangedTitle}</Head>
        <p>{c.planChangedNow}</p>
        <button className="btn-primary btn-lg" onClick={() => onClose(results)}>{c.seePlan}</button>
      </div>
    )
  }

  if (phase === 'self') {
    const n = selfReps === '' ? undefined : Number(selfReps)
    const bad = n !== undefined && (!Number.isInteger(n) || n < 0 || n > 1000)
    const log = (outcome) => store({
      exerciseId: item.exerciseId, side: item.side, reps: [], source: 'self_report', outcome, reportedReps: n, programVersion: version,
      plan: Object.fromEntries(['startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSeconds'].filter((k) => item[k] != null).map((k) => [k, item[k]])),
      clientId: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, performedAt: new Date().toISOString(),
    })
    return (
      <div className="panel mx-auto flex max-w-xl flex-col gap-4">
        <Head ref={headRef}>{c.coach.selfReport}</Head>
        <p className="font-semibold text-ink">{nameOf(item)} · {t[item.side]} · {dose(item, t)}</p>
        <p className="text-sm">{c.selfHelp}</p>
        <WhenToStop text={item.stopCriteria} />
        <label className="field-label text-ink">{c.selfCount}<input className="field max-w-[8rem]" type="number" inputMode="numeric" min="0" max="1000" value={selfReps} onChange={(e) => setSelfReps(e.target.value)} aria-invalid={bad} /></label>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary btn-lg" disabled={bad} onClick={() => log('completed')}>{c.selfAll}</button>
          <button className="btn-secondary btn-lg" disabled={bad} onClick={() => log('partial')}>{c.selfPart}</button>
          <button className="btn-ghost btn-lg" onClick={() => setPhase('preview')}>{c.coach.back}</button>
        </div>
      </div>
    )
  }

  if (phase === 'after' && last) {
    const next = items[i + 1]
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <section className="panel flex flex-col gap-4">
          <Head ref={headRef}>{last.summary.outcome === 'stopped' ? c.stoppedTitle : last.summary.outcome === 'partial' ? c.partialTitle : isLast ? c.doneTitle : c.exerciseDone(i + 1, items.length)}</Head>
          <p className="font-semibold text-ink"><bdi>{nameOf(last.item)}</bdi> · {t[last.item.side]}</p>
          <SaveState save={last.save} onRetry={['pending', 'failed'].includes(last.save.state) ? retry : null} />
          <p className="text-lg font-semibold text-ink">{sessionFacts(last.summary, t).text}</p>
          <details><summary>{t.histDetails}</summary><div className="mt-3"><SessionDetail session={{ ...last.summary, ...cleanFeedback(feedback) }} /></div></details>
          {stopped && <p className="text-sm">{c.stoppedText}</p>}
        </section>
        <section className="panel flex flex-col gap-4">
          <h3 className="text-lg font-semibold">{c.howWasIt}</h3>
          <Feedback key={i} value={feedback} onChange={setFeedback} />
          <p className="text-sm text-muted">{c.delay}</p>
        </section>
        {canGoOn && (
          <section className="panel flex flex-col gap-2">
            <h3 className="text-lg font-semibold">{c.upNext}: <bdi>{nameOf(next)}</bdi></h3>
            <p className="text-sm">{t[next.side]} · {dose(next, t)}</p>
            <details><summary>{t.howToDoIt}</summary><div className="mt-3"><ExerciseInfo item={next} catalog={catalog} resources={resources[next.exerciseId]} /></div></details>
          </section>
        )}
        {last.save.state !== 'saved' && last.save.state !== 'saving' && <p className="text-sm text-amber-ink">{last.save.state === 'failed' ? c.leaveFailed : c.leavePending}</p>}
        <div className="flex flex-col gap-2 pb-4">
          {canGoOn && <button className="btn-primary btn-lg min-h-[3.75rem] text-lg" disabled={busy || last.save.state === 'saving'} onClick={() => leaveAfter(true)}><Play aria-hidden className="rtl:-scale-x-100" /> {c.nextExercise}</button>}
          <button className={`${canGoOn ? 'btn-secondary' : 'btn-primary min-h-[3.75rem] text-lg'} btn-lg`} disabled={busy || last.save.state === 'saving'} onClick={() => leaveAfter(false)}>
            {busy && <LoaderCircle aria-hidden className="animate-spin" />} {canGoOn ? c.endHere : c.finish}
          </button>
        </div>
      </div>
    )
  }

  // ---- Preview: everything can be read before the camera is asked for
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <button type="button" className="btn-ghost -ms-3 self-start" onClick={() => onClose(null)}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {c.coach.back}</button>
      <div><Head ref={headRef}>{single ? c.beforeStart : c.routineTitle(items.length)}</Head><p className="mt-1 text-sm">{c.previewHelp}</p></div>
      <button className="btn-primary btn-lg min-h-[3.75rem] text-lg" disabled={notReady} onClick={() => setPhase('coach')}><Camera aria-hidden /> {c.openCamera}</button>
      <ol className="flex flex-col gap-3">
        {items.map((x, n) => (
          <li key={itemKey(x)} className="card p-4">
            <details open={items.length === 1}>
              <summary className="text-ink"><span className="text-muted">{n + 1}.</span> <bdi>{nameOf(x)}</bdi> · {t[x.side]} <span className="block ps-6 font-normal text-body">{dose(x, t)}</span></summary>
              <div className="mt-3"><ExerciseInfo item={x} catalog={catalog} resources={resources[x.exerciseId]} /></div>
            </details>
          </li>
        ))}
      </ol>
      <section className="rounded-2xl bg-info-tint px-4 py-3 text-sm">
        <h3 className="font-semibold">{c.cameraTitle}</h3>
        <p>{c.cameraWhat}</p><p className="mt-1">{c.cameraSaved}</p><p className="mt-1">{c.cameraPlace}</p>
      </section>
      <label className="field-label text-ink">{t.coachLanguage}
        <select value={coachLang} onChange={(e) => { setCoachChoice(e.target.value); saveLang(e.target.value) }} className="field max-w-xs">
          {Object.entries(LANGUAGES).map(([code, l]) => <option key={code} value={code} lang={code}>{l.name}</option>)}
        </select>
      </label>
      {care.program?.allowSelfReport && items.length === 1 && <button type="button" className="btn-secondary self-start" onClick={() => setPhase('self')}>{c.coach.selfReport}</button>}
      {notReady && <p role="status" className="flex items-center gap-2 text-sm"><TriangleAlert aria-hidden className="h-4 w-4" />{t.loading}</p>}
    </div>
  )
}
