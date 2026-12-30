// =============================================================================
// CustomExercisesPanel.jsx — "My exercises": exercises a physio makes themself.
// One way in: the body model. Pose a figure start -> end, or describe the
// exercise and let the AI builder pose it and fill in the form (AiBuilder,
// server: routes/custom.js POST /draft); either way the movement, side and
// angles are detected from the poses (pose/mannequin.js detectMovement).
// Older exercises made from a movement template open on the body model too.
// The editor has five steps: choose how, pose, check, describe, try and save. Saved exercises can be assigned to this
// physio's own patients right away, tried with the camera, or suggested for
// the shared catalog (D): the review team gets a generated catalog entry.
// The physio's own text is shown to patients as written; every label here is
// translated (i18n/custom.js).
// =============================================================================

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Camera, LoaderCircle, Pencil, PersonStanding, Send, Sparkles, Trash2, X } from 'lucide-react'
import { api } from '../../api'
import { useLang, APP_LANGS } from '../../i18n/AppLanguage'
import useConfirm from '../../components/useConfirm'
import { Menu, More } from '../../components/More'
import { reveal } from '../../components/reveal'
import Mannequin from '../../components/Mannequin'
import ExerciseCoach from '../../pose/ExerciseCoach'
import ExerciseDemo from '../../show/ExerciseDemo'
import { ResourcePicker } from '../../components/ExerciseResources'
import { MOVEMENTS, registerCustomExercises } from '../../pose/angles'
import { detectMovement, recordingFor, upgradeRecording } from '../../pose/mannequin'
import { fromRecording, toRecording } from '../../body/motion'
import { fromDemonstration, motionOf, partsFor, proposeParts } from '../../body/parts'
import { choiceOf, fromChoice, sideChoices } from '../../shared/motion'

const POSITIONS = ['standing', 'sitting', 'lying_back', 'lying_front', 'lying_side']
const DRAFT_ID = 'custom:draft' // try-out of an unsaved exercise
// The new 3D body editor, for comparing. Only in the development server: a release build leaves it out.
const BodyEditor = import.meta.env.DEV ? lazy(() => import('../../body/BodyEditor')) : null
const Demonstrate = import.meta.env.DEV ? lazy(() => import('../../demonstrate/Demonstrate')) : null // English only until the team decides

// The positions as text, to see whether they were changed by hand since the angles were set
const posed = (rec) => (rec.frames.length < 2 ? null : JSON.stringify(toRecording(fromRecording(rec)).frames))

const emptyDraft = (lang) => ({
  aiMade: false, aiRound: 0, name: '', movement: 'knee_flexion', side: 'right', position: 'standing',
  startAngle: '0', endAngle: '90', setup: '', stepsText: '', camera: '', equipment: '',
  holdSeconds: '0', defaultReps: '10', lang,
  recording: { view: 'side', side: 'r', frames: [] }, parts: [], kept: null,
})

const fromEntry = (e) => { const x = readEntry(e), on = e.motion?.joints ?? []
  // what was saved stays as it was until the pose is changed; other joints that move are offered
  const more = proposeParts(x.recording, { movement: e.movement, side: e.side === 'both' ? on[0]?.side ?? 'right' : e.side }).parts.filter((p) => !on.some((j) => j.movement === p.movement && j.side === p.side))
  return { ...x, kept: posed(x.recording), rhythm: e.side === 'both' ? e.motion?.rhythm : undefined, parts: [...on.map((j) => ({ ...j, on: true })), ...more.map((p) => ({ ...p, on: false }))] } }
const readEntry = (e) => ({
  id: e.id.slice('custom:'.length), aiMade: e.source === 'ai', aiRound: 0, name: e.name, movement: e.movement, side: e.side, position: e.position,
  startAngle: String(e.illustrative_motion_deg.start), endAngle: String(e.illustrative_motion_deg.end),
  setup: e.setup, stepsText: e.ideal_form.join('\n'), camera: e.measurement.preferred_camera_view ?? '',
  equipment: e.equipment ?? '', holdSeconds: String(e.hold_seconds ?? 0), defaultReps: String(e.default_reps ?? 10), lang: e.lang,
  // older template exercises have no pose: build one from their movement and angles
  recording: e.pose
    ? upgradeRecording({ side: e.side === 'left' ? 'l' : 'r', ...e.pose })
    : recordingFor({ position: e.position, movement: e.movement, side: e.side, startAngle: e.illustrative_motion_deg.start, endAngle: e.illustrative_motion_deg.end }),
})

// "Describe it": the AI drafts the exercise; the physio checks, corrects or edits it
function AiBuilder({ lang, onDraft }) {
  const { t, tr } = useLang()
  const [text, setText] = useState('')
  const [fix, setFix] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reply, setReply] = useState(null) // the last answer from the server

  const ask = async (correction) => {
    setBusy(true)
    setError('')
    try {
      const body = { description: text, lang }
      if (correction) Object.assign(body, { correction, draft: { status: reply.status, questions: reply.questions, notes: reply.notes, exercise: reply.exercise } })
      const r = await api('/custom-exercises/draft', { method: 'POST', body })
      setReply(r)
      setFix('')
      if (r.exercise) onDraft(r.exercise)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const canFix = reply?.exercise

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-paper p-4" data-tour="cx-ai">
      <h4 className="flex items-center gap-2 font-semibold"><Sparkles aria-hidden className="h-5 w-5 text-accent" /> {t.cxAiTitle}</h4>
      <label className="field-label">
        <span className="text-xs font-normal">{t.cxAiHelp}</span>
        <textarea className="field min-h-[5rem]" maxLength={1000} value={text} placeholder={t.cxAiPh} dir="auto" lang={lang}
          onChange={(e) => setText(e.target.value)} disabled={busy} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" disabled={busy || !text.trim()} onClick={() => ask()}>
          {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />} {reply ? t.cxAiAgain : t.cxAiBuild}
        </button>
        {busy && <span className="text-sm text-muted" aria-live="polite">{t.cxAiBusy}</span>}
      </div>
      {error && <p role="alert" className="alert-error text-sm">{tr(error)}</p>}
      {reply && !busy && (
        <div className="flex flex-col gap-2 text-sm" aria-live="polite">
          {reply.status === 'unsupported'
            ? <p className="alert-error">{t.cxAiUnsupported}</p>
            : <p className="alert-success">{t.cxAiDraft}</p>}
          {reply.adjusted.map((a) => <p key={a.field} className="well">{t.cxAiAdjusted(a.from, a.to)}</p>)}
          {reply.questions.length > 0 && (
            <div className="well"><p className="font-semibold">{t.cxAiQuestions}</p><ul className="list-disc ps-5">{reply.questions.map((q) => <li key={q} dir="auto">{q}</li>)}</ul></div>
          )}
          {reply.notes.length > 0 && (
            <div className="well"><p className="font-semibold">{t.cxAiNotes}</p><ul className="list-disc ps-5">{reply.notes.map((n) => <li key={n} dir="auto">{n}</li>)}</ul></div>
          )}
          {canFix && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className="field flex-1" maxLength={500} value={fix} placeholder={t.cxAiFixPh} dir="auto" lang={lang}
                onChange={(e) => setFix(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (fix.trim()) ask(fix.trim()) } }} />
              <button type="button" className="btn-secondary" disabled={busy || !fix.trim()} onClick={() => ask(fix.trim())}>{t.cxAiFix}</button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function StatusPill({ status }) {
  const { t } = useLang()
  if (status === 'pending') return <span className="pill-wait text-xs">{t.cxStatusPending}</span>
  if (status === 'approved') return <span className="pill-ok text-xs">{t.cxStatusApproved}</span>
  if (status === 'rejected') return <span className="pill-quiet text-xs">{t.cxStatusRejected}</span>
  return null
}

function Field({ label, help, children, wide }) {
  return (
    <label className={`field-label ${wide ? 'sm:col-span-2' : ''}`}>
      {label}
      {children}
      {help && <span className="text-xs font-normal">{help}</span>}
    </label>
  )
}

function Editor({ initial, onCancel, onSaved, onTry }) {
  const { t, tr, lang } = useLang()
  const [ai, setAi] = useState(false) // is the drafting assistant available?
  useEffect(() => {
    let on = true
    api('/support/status').then((r) => { if (on) setAi(!!r.enabled) }).catch(() => {})
    return () => { on = false }
  }, [])
  const [d, setD] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (patch) => setD((x) => ({ ...x, ...patch }))
  // A recording sets the movement, side and angles; the physio can still adjust them.
  // A heel raise poses like pointed toes: keep it if that's what was chosen.
  const found = useMemo(() => detectMovement(d.recording), [d.recording])
  const heelRaise = d.movement === 'heel_raise' && found?.movement === 'ankle_plantarflexion'
  const detected = found && heelRaise ? { ...found, movement: 'heel_raise' } : found
  // Joints on both sides that move as one are proposed together (body/parts.js); each can be taken out.
  useEffect(() => {
    if (found) setD((x) => {
      if (x.kept && posed(x.recording) === x.kept) return x // as it was saved or demonstrated
      const movement = x.movement === 'heel_raise' && found.movement === 'ankle_plantarflexion' ? 'heel_raise' : found.movement, { choice, parts } = proposeParts(x.recording, { ...found, movement })
      return { ...x, kept: null, movement, ...fromChoice(choice), parts, startAngle: String(found.startAngle), endAngle: String(found.endAngle) }
    })
  }, [found])
  const choices = sideChoices('', d.movement), choice = choiceOf(d)
  const pickMovement = (movement) => { const fits = sideChoices('', movement).includes(choice); set({ movement, ...(fits ? {} : { side: 'right', rhythm: undefined }) }) }
  const others = d.parts.filter((p) => p.movement !== d.movement)

  // a new draft: fresh body model (aiRound) showing the AI's end pose
  const fromAi = (x) => setD((y) => ({
    ...y, aiMade: true, kept: null, rhythm: undefined, parts: [], aiRound: y.aiRound + 1, name: x.name, movement: x.movement, position: x.position, side: x.side,
    startAngle: String(x.startAngle), endAngle: String(x.endAngle), setup: x.setup, stepsText: x.steps.join('\n'),
    camera: x.camera, equipment: x.equipment, holdSeconds: String(x.holdSeconds), defaultReps: String(x.defaultReps),
    recording: recordingFor(x),
  }))

  const angles = () => ({ startAngle: Math.round(Number(d.startAngle)), endAngle: Math.round(Number(d.endAngle)) })
  const times = d.recording.times?.move.length === d.recording.frames.length ? { times: d.recording.times } : {}
  const body = () => ({
    name: d.name, movement: d.movement, source: d.aiMade ? 'ai' : 'mannequin', position: d.position, side: d.side,
    ...angles(), motion: motionOf(d.parts, { movement: d.movement, side: d.side, rhythm: d.rhythm, ...angles() }),
    setup: d.setup, steps: d.stepsText.split('\n').map((s) => s.trim()).filter(Boolean),
    camera: d.camera, equipment: d.equipment, holdSeconds: Math.round(Number(d.holdSeconds) || 0),
    defaultReps: Math.round(Number(d.defaultReps) || 10), lang: d.lang,
    pose: d.recording.frames.length >= 2
      ? { view: d.recording.view, side: d.recording.side, frames: d.recording.frames, ...times } : null,
  })

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const path = d.id ? `/custom-exercises/${d.id}` : '/custom-exercises'
      await api(path, { method: d.id ? 'PUT' : 'POST', body: body() })
      toast.success(d.id ? `${t.cxSaved} · ${t.care.customEdited}` : t.cxSaved, d.id ? { duration: 8000 } : undefined)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const movementLabel = (m) => t[`cxMove_${m}`]
  // Values changed by hand stay readable while that part is closed
  const adjusted = detected && d.side !== 'both' && !d.kept && [[d.movement, detected.movement], [d.side, detected.side], [d.startAngle, detected.startAngle], [d.endAngle, detected.endAngle]].some(([a, b]) => String(a) !== String(b))
  const cameraHint = MOVEMENTS[d.movement]?.view === 'front' ? t.cxCameraFront : t.cxCameraSide
  const c = t.care

  // Five steps on one form. All stay in the page (hidden), so nothing typed or posed is lost.
  const [stage, setStage] = useState(d.id ? 1 : d.kept ? 2 : 0)
  const top = useRef(null)
  const [newBody, setNewBody] = useState(Boolean(BodyEditor))
  const show = (i) => { setStage(i); requestAnimationFrame(() => { top.current?.scrollIntoView({ block: 'start', behavior: 'instant' }); top.current?.focus({ preventScroll: true }) }) }
  const part = (i) => ({ hidden: stage !== i, 'data-stage': i })
  // Saving or trying: go to the first field that still needs something
  const check = (form) => {
    const bad = form.querySelector(':invalid:not(fieldset)')
    if (!bad) return true
    setStage(Number(bad.closest('[data-stage]').dataset.stage))
    reveal(bad, () => bad.reportValidity()) // it may be in a closed part
    return false
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (stage === 4 && check(e.currentTarget)) save(e) }} noValidate className="panel flex flex-col gap-6 animate-fade-up">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold">{d.id ? t.cxEditTitle : t.cxCreate}</h3>
        <button type="button" className="btn-ghost" onClick={() => onCancel(d !== initial)} aria-label={t.cancel}><X aria-hidden /></button>
      </div>
      <ol className="flex flex-wrap gap-2" ref={top} tabIndex={-1}>
        {c.cx.stages.map((label, i) => (
          <li key={label}><button type="button" className={`choice ${stage === i ? 'choice-on' : ''}`} aria-current={stage === i ? 'step' : undefined} onClick={() => show(i)} data-tour={`cx-stage-${i}`}><span className="tabular-nums">{i + 1}.</span> {label}</button></li>
        ))}
      </ol>

      <section {...part(0)} className="flex flex-col gap-4">
        {ai && <><p className="notice">{c.cx.leaves}</p><AiBuilder lang={d.lang} onDraft={fromAi} />{d.aiRound > 0 && <p className="notice bg-amber-tint text-amber-ink">{c.cx.aiDraft}</p>}</>}
        <button type="button" className="card card-hover flex max-w-xl items-center gap-4 p-5 text-start" onClick={() => show(1)}><PersonStanding aria-hidden className="h-8 w-8 shrink-0 text-accent" /><span className="font-semibold">{t.cxRecTitle}</span></button>
      </section>

      <section {...part(1)} className="flex flex-col gap-3">
        <h4 className="font-semibold">{t.cxRecTitle}</h4>
        {BodyEditor && (
          <div className="segmented max-w-md text-sm font-semibold" lang="en" dir="ltr">
            <span className="segmented-indicator" aria-hidden />
            {[[true, 'New body (preview)'], [false, 'Current editor']].map(([v, label]) => <label key={label}><input className="sr-only" type="radio" name="body-editor" checked={newBody === v} onChange={() => setNewBody(v)} />{label}</label>)}
          </div>
        )}
        {newBody
          ? <Suspense fallback={<div className="skeleton h-96" aria-label={t.loading} />}><BodyEditor key={d.aiRound} recording={d.recording} onChange={(recording) => set({ recording })} /></Suspense>
          : <Mannequin key={d.aiRound} recording={d.recording} onChange={(recording) => set({ recording })} />}
      </section>

      <section {...part(2)} className="grid gap-4 sm:grid-cols-2">
        <p className={`sm:col-span-2 ${detected ? 'alert-success text-sm' : 'well text-sm text-muted'}`} aria-live="polite" data-tour="cx-detected">
          {detected
            ? d.side === 'both' || d.kept ? <bdi>{movementLabel(d.movement)} · {t[choice]} · {d.startAngle}° → {d.endAngle}°</bdi> : t.cxDetected(movementLabel(detected.movement), t[choice], detected.startAngle, detected.endAngle)
            : d.recording.frames.length >= 2 ? t.cxNoMovement : t.cxRecordFirst}
        </p>
        {others.length > 0 && (
          <fieldset className="flex flex-col gap-2 sm:col-span-2" data-parts>
            <legend className="pb-1 text-sm font-semibold text-ink">{c.cx.joints}</legend>
            {others.map((p) => (
              <label key={p.movement + p.side} className="flex items-center gap-2 text-sm text-body"><input type="checkbox" className="h-5 w-5" checked={p.on} onChange={(e) => set({ parts: d.parts.map((x) => (x === p ? { ...x, on: e.target.checked } : x)) })} />
                <bdi>{movementLabel(p.movement)} · {t[p.side]} · {p.start}° → {p.end}°</bdi></label>
            ))}
          </fieldset>
        )}
        <p className="notice sm:col-span-2">{c.cx.limit}</p>
        {['wrist', 'hand'].includes(MOVEMENTS[d.movement]?.joint) && <p className="well text-sm sm:col-span-2">{t.cxHandNote}</p>}
        {/* filled in from the poses; open when nothing was recognised */}
        <More className="sm:col-span-2" label={c.simple.adjust} open={!detected} hint={adjusted && `${movementLabel(d.movement)} · ${t[choice]} · ${d.startAngle}° → ${d.endAngle}°`}>
        <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.cxMovement} help={t.cxMovementDetectedHelp}>
          <select className="field" value={d.movement} onChange={(e) => pickMovement(e.target.value)}>
            {Object.keys(MOVEMENTS).map((m) => <option key={m} value={m}>{movementLabel(m)}</option>)}
          </select>
        </Field>
        <Field label={t.side}>
          <select className="field" value={choice} onChange={(e) => set({ ...fromChoice(e.target.value), parts: partsFor(d.parts, d.movement, e.target.value) })}>
            {choices.map((v) => <option key={v} value={v}>{t[v]}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.cxStart}><input className="field" type="number" min="0" max="180" required value={d.startAngle} onChange={(e) => set({ startAngle: e.target.value })} /></Field>
          <Field label={t.cxEnd}><input className="field" type="number" min="0" max="180" required value={d.endAngle} onChange={(e) => set({ endAngle: e.target.value })} /></Field>
        </div>
        <Field label={t.cxPosition}>
          <select className="field" value={d.position} onChange={(e) => set({ position: e.target.value })}>
            {POSITIONS.map((p) => <option key={p} value={p}>{t[`cxPos_${p}`]}</option>)}
          </select>
        </Field>
        </div>
        </More>
      </section>

      <section {...part(3)} className="grid gap-4 sm:grid-cols-2" data-tour="cx-text">
        <Field label={t.cxName} help={t.cxNameHelp} wide>
          <input className="field" required maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxSetup} wide>
          <textarea className="field min-h-[5rem]" required maxLength={400} value={d.setup} placeholder={t.cxSetupPh}
            onChange={(e) => set({ setup: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxSteps} help={t.cxStepsHelp} wide>
          <textarea className="field min-h-[8rem]" required value={d.stepsText} placeholder={t.cxStepsPh}
            onChange={(e) => set({ stepsText: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <More className="sm:col-span-2" label={c.simple.options} hint={[d.lang !== lang && APP_LANGS.find((l) => l.code === d.lang)?.label, d.camera.trim() && t.cxCamera, d.equipment.trim(), Number(d.holdSeconds) > 0 && c.holdFor(d.holdSeconds)].filter(Boolean).join(' · ')}>
        <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.cxWriteLang} help={t.cxWriteLangHelp} wide>
          <select className="field" value={d.lang} onChange={(e) => set({ lang: e.target.value })}>
            {APP_LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
          </select>
        </Field>
        <Field label={t.cxCamera} wide>
          <input className="field" maxLength={200} value={d.camera} placeholder={cameraHint} onChange={(e) => set({ camera: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxEquipment}>
          <input className="field" maxLength={100} value={d.equipment} placeholder={t.cxEquipmentPh} onChange={(e) => set({ equipment: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.cxHold}><input className="field" type="number" min="0" max="60" value={d.holdSeconds} onChange={(e) => set({ holdSeconds: e.target.value })} /></Field>
          <Field label={t.cxReps}><input className="field" type="number" min="1" max="100" value={d.defaultReps} onChange={(e) => set({ defaultReps: e.target.value })} /></Field>
        </div>
        </div>
        </More>
      </section>

      <section {...part(4)} className="flex flex-col gap-4">
        <div className="card flex flex-col gap-2 p-5" lang={d.lang}>
          <p className="text-lg font-bold text-ink" dir="auto">{d.name || t.cxUntitled}</p>
          <p className="text-sm" lang={lang}><bdi>{movementLabel(d.movement)} · {t[choice]} · {d.startAngle}° → {d.endAngle}°</bdi></p>
          {others.some((p) => p.on) && <p className="text-sm" lang={lang}>{others.filter((p) => p.on).map((p) => `${movementLabel(p.movement)} (${t[p.side]})`).join(', ')}</p>}
          {d.setup && <p dir="auto">{d.setup}</p>}
          <ol className="list-decimal ps-5">{d.stepsText.split('\n').filter((x) => x.trim()).map((x, i) => <li key={i} dir="auto">{x}</li>)}</ol>
        </div>
        <p className="notice">{c.cx.limit}</p>
        {d.aiMade && <p className="notice bg-amber-tint text-amber-ink">{c.cx.aiDraft}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={(e) => check(e.currentTarget.form) && onTry(body())} data-tour="cx-try"><Camera aria-hidden /> {t.cxTry}</button>
          <button className="btn-primary" disabled={busy} data-tour="cx-save">{busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.cxSave}</button>
        </div>
        <p className="text-sm text-muted">{c.cx.assignNext}</p>
      </section>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex justify-between gap-2 border-t border-rule pt-4">
        <button type="button" className="btn-secondary" disabled={stage === 0} onClick={() => show(stage - 1)}>{t.tourBack}</button>
        {stage < 4 && <button type="button" className={stage === 0 && ai ? 'btn-secondary' : 'btn-primary'} onClick={() => show(stage + 1)}>{t.tourNext}</button>}
      </div>
    </form>
  )
}

export default function CustomExercisesPanel() {
  const { t, tr, lang } = useLang()
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null) // a draft, or null
  const [showing, setShowing] = useState(false) // "Create by demonstration"
  const useDemo = (x) => { const made = fromDemonstration(x); setShowing(false); setEditing({ ...emptyDraft(lang), ...made, kept: posed(made.recording) }) }
  const [trying, setTrying] = useState(null)   // { assignment, name } for the camera try-out
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()

  const load = useCallback(async () => {
    try {
      const { exercises } = await api('/custom-exercises')
      registerCustomExercises(exercises)
      setList(exercises)
    } catch (err) {
      setError(err.message)
      setList((l) => l ?? [])
    }
  }, [])
  useEffect(() => { load() }, [load])

  // Try it with the camera: the real coach, nothing saved
  const tryOut = (b, id = DRAFT_ID) => {
    registerCustomExercises([{ id, movement: b.movement, side: b.side, motion: b.motion, pose: b.pose ?? null }])
    const lo = Math.min(b.startAngle, b.endAngle)
    const hi = Math.max(b.startAngle, b.endAngle)
    setTrying({
      name: b.name || t.cxUntitled, entry: b,
      assignment: { _id: 'try', exerciseId: id, side: b.side, rhythm: b.side === 'both' ? b.motion?.rhythm : undefined, startAngle: b.startAngle, targetAngle: b.endAngle,
        permittedMin: lo, permittedMax: hi, reps: b.defaultReps || 10, stopCriteria: '' },
    })
  }

  const remove = async (e) => {
    const ok = await confirm({ title: t.cxDeleteTitle(e.name), message: t.cxDeleteMsg, confirmLabel: t.cxDelete })
    if (!ok) return
    try {
      await api(`/custom-exercises/${e.id.slice('custom:'.length)}`, { method: 'DELETE' })
      toast.success(t.cxDeleted)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const request = async (e) => {
    try {
      await api(`/custom-exercises/${e.id.slice('custom:'.length)}/request`, { method: 'POST' })
      toast.success(t.cxRequested)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  // The editor stays in the page while the camera is tried, so the draft is not lost
  return (
    <>
      {trying && (
      <div className="flex flex-col gap-3">
        <p className="well text-sm">{t.cxTryNote}</p>
        <ExerciseCoach key={trying.assignment.exerciseId + trying.name} assignment={trying.assignment} name={trying.name} lang={lang} demo={<ExerciseDemo item={{ ...trying.assignment, name: trying.name }} entry={trying.entry} />}
          onFinish={() => { setTrying(null); toast.success(t.cxTryDone) }} onCancel={() => setTrying(null)} />
      </div>
      )}
    <div className="flex flex-col gap-6" hidden={Boolean(trying)}>
      {confirmDialog}
      <section className="flex flex-col gap-4">
        <h2 className="section-title mb-0">{t.tabCustom}</h2>
        <p className="max-w-2xl text-sm text-muted">{t.cxIntro}</p>
        {Demonstrate && !editing && (
          <div lang="en" dir="ltr" className="flex flex-col gap-3">
            <button type="button" className="btn-secondary self-start" aria-expanded={showing} onClick={() => setShowing(!showing)} data-demo><Camera aria-hidden /> {showing ? 'Close the demonstration' : 'Create by demonstration (experiment)'}</button>
            {showing && <Suspense fallback={<div className="skeleton h-96" />}><Demonstrate onUse={useDemo} /></Suspense>}
          </div>
        )}
        {!editing && !showing && (
          <button className="card card-hover flex max-w-xl items-start gap-4 p-5 text-start" onClick={() => setEditing(emptyDraft(lang))} data-tour="cx-record">
            <PersonStanding aria-hidden className="h-8 w-8 shrink-0 text-accent" />
            <span><span className="block font-semibold">{t.cxCreate}</span><span className="text-sm text-muted">{t.cxCreateHelp}</span></span>
          </button>
        )}
      </section>

      {editing && (
        <Editor key={editing.id ?? 'new'} initial={editing} onCancel={async (changed) => { if (!changed || await confirm({ title: t.care.ed.discard, message: t.care.noteDeleteText, confirmLabel: t.care.ed.discard })) setEditing(null) }}
          onSaved={() => { setEditing(null); load() }} onTry={(b) => tryOut(b)} />
      )}

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <section>
        {list === null ? (
          <div className="skeleton h-28" aria-label={t.loading} />
        ) : list.length === 0 ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.cxEmpty}</p>
        ) : (
          <ul className="stagger flex flex-col gap-3">
            {list.map((e) => (
              <li key={e.id} className="card flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold" lang={e.lang} dir="auto">{e.name}</h3>
                    <p className="text-sm text-muted">
                      {t[`cxMove_${e.movement}`]} · {t[choiceOf({ side: e.side, rhythm: e.motion?.rhythm })]} · {e.illustrative_motion_deg.start}° → {e.illustrative_motion_deg.end}°
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="chip">{{ mannequin: t.cxSourceRecording, ai: t.cxSourceAi }[e.source] ?? t.cxSourceTemplate}</span>
                    <StatusPill status={e.catalogRequest} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-secondary" onClick={() => setEditing(fromEntry(e))}><Pencil aria-hidden /> {t.cxEdit}</button>
                  <button className="btn-secondary" onClick={() => tryOut({ ...e, movement: e.movement, side: e.side, startAngle: e.illustrative_motion_deg.start, endAngle: e.illustrative_motion_deg.end, defaultReps: e.default_reps }, e.id)}>
                    <Camera aria-hidden /> {t.cxTry}
                  </button>
                  <Menu text={t.care.navMore} label={`${t.care.actions}: ${e.name}`} items={[
                    ['none', 'rejected'].includes(e.catalogRequest) && { label: t.cxRequest, Icon: Send, note: t.cxRequestHelp, onClick: () => request(e) },
                    { label: t.cxDelete, Icon: Trash2, danger: true, onClick: () => remove(e) },
                  ]} />
                </div>
                <ResourcePicker exerciseId={e.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
    </>
  )
}
