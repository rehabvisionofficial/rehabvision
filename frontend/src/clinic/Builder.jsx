// =============================================================================
// Builder.jsx — writing a patient's plan. Nothing reaches the patient before
// "Publish" on the last screen, which names them, the first day, what changes
// and shows what they will read. The draft stays in this tab (sessionStorage,
// per physio and patient; removed at logout). If someone published in the
// meantime the server refuses (409) and the draft is kept.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ArrowDown, ArrowUp, LoaderCircle, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import useConfirm from '../components/useConfirm'
import { ResourcePicker } from '../components/ExerciseResources'
import ExercisePicker from '../components/ExercisePicker'
import { useLang } from '../i18n/AppLanguage'
import ExerciseInfo from '../patient/ExerciseInfo'
import PlanDiff from '../program/PlanDiff'
import { diffPlans } from '../program/diff'
import { fmtDay, scheduleText, weekdayName } from '../program/format'
import { MODES, affectedDays, isTimeZone, itemKey, validateSchedule } from '../program/schedule'
import { START_REST, defaultsFor, fromRow, move, newRow, rowErrors, toNumber, toRow } from './plan'

const WEEK = [1, 2, 3, 4, 5, 6, 0]
const ANGLE = { min: '0', max: '180' }
const zones = () => { try { return Intl.supportedValuesOf('timeZone') } catch { return [] } }

const formSchedule = (s) => ({ mode: s?.mode ?? 'none', days: s?.days ?? [], perWeek: String(s?.perWeek ?? 3), start: s?.start ?? '', end: s?.end ?? '' })
const toSchedule = (f) => ({ mode: f.mode, ...(f.mode === 'days' && { days: f.days }), ...(f.mode === 'weekly' && { perWeek: toNumber(f.perWeek) }), ...(f.mode !== 'none' && { start: f.start || undefined, end: f.end || undefined }) })
const fromPlan = (plan, clearance) => ({
  rows: plan.exercises.map((a) => toRow(a, clearance)), schedule: formSchedule(plan.program?.schedule ?? plan.schedule),
  allowSelfReport: Boolean(plan.program?.allowSelfReport ?? plan.allowSelfReport), message: '',
})

export default function Builder({ data, catalog, nameOf, source, onDone, onClose }) {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const { patient } = data
  const storeKey = `planDraft:${user._id}:${patient._id}`
  const [base, setBase] = useState({ exercises: patient.exercises, program: patient.program }) // the plan this draft is compared with
  const [draft, setDraft] = useState(() => {
    if (source) return { ...fromPlan(source, false), zone: data.timeZone, version: patient.program?.version ?? null, touched: true, recheck: true }
    try {
      const kept = JSON.parse(sessionStorage.getItem(storeKey))
      if (Array.isArray(kept?.rows)) return kept
    } catch { /* storage off or broken: start from the plan */ }
    return { ...fromPlan(patient, true), zone: data.timeZone, version: patient.program?.version ?? null, touched: false }
  })
  const [templates, setTemplates] = useState([])
  const [limit, setLimit] = useState(undefined) // exercises allowed by the subscription; null = no limit
  const [tried, setTried] = useState(false) // "fill this in" errors wait for the first try
  const [step, setStep] = useState('edit') // edit | check | conflict
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [naming, setNaming] = useState(null) // template name while saving one
  const [confirm, confirmDialog] = useConfirm()
  const rootRef = useRef(null)
  const { rows, schedule: sched } = draft

  useEffect(() => {
    api('/physio/templates').then((d) => setTemplates(d.templates)).catch(() => {}) // only a shortcut: the editor works without it
    api('/physio/patients').then((d) => setLimit(d.maxExercises)).catch(() => {}) // the server checks the limit again
  }, [])
  useEffect(() => {
    if (!draft.touched) return
    try { sessionStorage.setItem(storeKey, JSON.stringify(draft)) } catch { /* the draft lasts until the page closes */ }
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft, storeKey])
  useEffect(() => { rootRef.current?.focus(); rootRef.current?.scrollIntoView({ block: 'start' }) }, [step])

  const change = (patch) => { setError(''); setDraft((d) => ({ ...d, ...patch, touched: true })) }
  const setRow = (i, patch) => change({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const setSched = (patch) => change({ schedule: { ...sched, ...patch } })
  const forget = () => { try { sessionStorage.removeItem(storeKey) } catch { /* nothing kept */ } }

  const errors = rows.map((r) => rowErrors(r, t, rows))
  const shown = errors.map((e) => (tried ? e : Object.fromEntries(Object.entries(e).filter(([f]) => !['stopCriteria', 'clinicalClearance'].includes(f)))))
  const before = new Map(base.exercises.map((a) => [itemKey(a), a]))
  const checked = validateSchedule(toSchedule(sched))
  const plan = useMemo(() => rows.map(fromRow), [rows])
  const zoneList = useMemo(zones, [])
  const uncleared = rows.filter((r) => !r.clinicalClearance)
  const full = limit != null && rows.length >= limit

  const startFrom = async (value) => {
    if (draft.touched && !await confirm({ title: c.replaceQ, message: c.replaceMsg, confirmLabel: c.replace })) return
    const template = templates.find((x) => x._id === value)
    const known = (list) => list.filter((a) => catalog.exercises.some((e) => e.id === a.exerciseId)) // a deleted exercise of mine can't be assigned again
    const next = value === 'blank' ? { rows: [], schedule: formSchedule(), allowSelfReport: false, message: '' }
      : value === 'current' ? fromPlan(base, true) : fromPlan({ ...template, exercises: known(template.exercises) }, false)
    setTried(false)
    change({ ...next, recheck: Boolean(template) })
  }
  const discard = async () => {
    if (draft.touched && !await confirm({ title: c.discard, message: c.replaceMsg, confirmLabel: c.discard })) return
    forget()
    onClose()
  }
  const focusRow = (i) => requestAnimationFrame(() => rootRef.current?.querySelector(`[data-row="${i}"] [aria-invalid="true"]`)?.focus())

  const check = () => {
    setTried(true)
    const bad = errors.findIndex((e) => Object.keys(e).length)
    if (bad >= 0) {
      // only clearance missing is the usual case: say exactly that, and for which exercise
      const onlyClearance = errors.every((e) => Object.keys(e).every((f) => f === 'clinicalClearance'))
      setError(onlyClearance ? c.clearanceMissing(uncleared.map((r) => nameOf(r)).join(', ')) : t.fixHighlighted)
      return focusRow(bad)
    }
    if (checked.error) return setError(checked.error)
    if (!isTimeZone(draft.zone)) return setError('Invalid time zone')
    setStep('check')
  }
  const publish = async () => {
    setBusy(true)
    setError('')
    try {
      await api(`/physio/patients/${patient._id}/exercises`, { method: 'PUT', body: { exercises: plan, schedule: checked.schedule, timeZone: draft.zone, allowSelfReport: draft.allowSelfReport, message: draft.message, baseVersion: draft.version } })
      forget()
      toast.success(c.published(patient.name))
      onDone()
    } catch (e) {
      if (e.status === 401) return logout()
      if (e.status === 409) {
        try { // the new plan, to compare with
          const now = (await api(`/physio/patients/${patient._id}`)).patient
          setBase({ exercises: now.exercises, program: now.program })
          setStep('conflict')
        } catch (err) { setError(err.message) }
      } else setError(e.message)
    } finally { setBusy(false) }
  }
  const saveTemplate = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const { template } = await api('/physio/templates', { method: 'POST', body: { name: naming, exercises: plan, schedule: checked.schedule } })
      setTemplates([...templates, template])
      setNaming(null)
      toast.success(c.templateSaved)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  // Error text sits under the field and is announced with it (aria-describedby)
  const invalid = (i, f) => ({ 'aria-invalid': Boolean(shown[i][f]), 'aria-describedby': shown[i][f] ? `err-${rows[i].key}-${f}` : undefined })
  const fieldError = (i, f) => shown[i][f] && <span id={`err-${rows[i].key}-${f}`} className="field-error">{shown[i][f]}</span>
  const number = (i, f, label, props, unit) => {
    const old = before.get(itemKey(rows[i]))
    const was = old && (f === 'sets' ? old.sets ?? 1 : old[f])
    return (
      <label className="field-label text-ink">{label}
        <input className="field-sm w-24" type="number" inputMode="numeric" {...props} {...invalid(i, f)} value={rows[i][f]} onChange={(e) => setRow(i, { [f]: e.target.value, ...(f === 'sets' && toNumber(e.target.value) > 1 && rows[i].restSeconds === '' && { restSeconds: START_REST }) })} />
        {was != null && was !== toNumber(rows[i][f]) && <span className="text-xs font-semibold text-info">{c.now(`${was}${unit}`)}</span>}
        {fieldError(i, f)}
      </label>
    )
  }

  const heading = <h3 ref={rootRef} tabIndex={-1} className="scroll-mt-28 text-xl font-semibold outline-none">{step === 'edit' ? c.planFor(patient.name) : step === 'check' ? c.publishTitle(patient.name) : c.conflictTitle}</h3>
  const alert = error && <p role="alert" className="alert-error">{tr(error)}</p>

  if (step === 'conflict') {
    return (
      <div className="panel flex flex-col gap-4">{heading}
        <p>{c.conflictBody}</p>
        <PlanDiff changes={diffPlans(base.exercises, plan)} name={nameOf} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => { change({ version: base.program?.version ?? null }); setStep('edit') }}>{c.keepMine}</button>
          <button className="btn-secondary" onClick={() => { forget(); setTried(false); setDraft({ ...fromPlan(base, true), zone: base.program?.timeZone ?? draft.zone, version: base.program?.version ?? null, touched: false }); setStep('edit') }}>{c.takeNew}</button>
        </div>
      </div>
    )
  }

  if (step === 'check') {
    const today = data.today.date
    const days = affectedDays({ exercises: base.exercises, schedule: base.program?.schedule }, { exercises: plan, schedule: checked.schedule }, patient.program?.pauses, today)
    const first = days.find((d) => d.after)
    return (
      <div className="panel flex flex-col gap-6">{confirmDialog}{heading}
        <div><p>{c.appliesNow(fmtDay(today, locale))}</p>{checked.schedule.mode === 'days' && first && <p>{c.appliesFrom(fmtDay(first.date, locale))}</p>}</div>
        {plan.length === 0 && <p className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden />{c.emptyPlan}</p>}
        <section><h4 className="mb-2 font-semibold">{c.whatChanges}</h4><PlanDiff changes={diffPlans(base.exercises, plan)} name={nameOf} />
          <p className="mt-2 text-sm"><b className="text-ink">{c.days}:</b> {scheduleText(checked.schedule, t, locale)}</p>
        </section>
        {days.length > 0 && <section><h4 className="mb-2 font-semibold">{c.nextTwo}</h4>
          <ul className="flex flex-wrap gap-2">{days.map((d) => <li key={d.date} className={`chip ${d.after ? '' : 'text-muted line-through'}`}>{fmtDay(d.date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}{d.after !== d.before && <b className="no-underline">· {d.after ? c.dayNew : c.dayGone}</b>}</li>)}</ul>
        </section>}
        {plan.length > 0 && <section><h4 className="mb-2 font-semibold">{c.willSee(patient.name)}</h4>
          <div className="flex flex-col gap-4 rounded-3xl p-4 ring-2 ring-info/40">
            {draft.message.trim() && <p dir="auto" className="whitespace-pre-wrap rounded-2xl bg-info-tint px-4 py-3">{draft.message.trim()}</p>}
            {plan.map((a) => <details key={itemKey(a)}><summary className="text-ink"><bdi>{nameOf(a)}</bdi> · {t[a.side]}</summary><div className="mt-2"><ExerciseInfo item={a} catalog={catalog} /></div></details>)}
          </div>
        </section>}
        {alert}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy} onClick={publish} data-tour="publish">{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.publish}</button>
          <button className="btn-secondary" disabled={busy} onClick={() => setStep('edit')}>{c.keepEditing}</button>
        </div>
      </div>
    )
  }

  return (
    <div className="panel flex flex-col gap-5">{confirmDialog}
      <div className="flex flex-wrap items-end justify-between gap-3">{heading}
        <label className="field-label text-ink">{c.startWith}
          <select className="field" value="" onChange={(e) => startFrom(e.target.value)}>
            <option value="" disabled>{c.startChoose}</option><option value="current">{c.srcCurrent}</option><option value="blank">{c.srcBlank}</option>
            {templates.map((x) => <option key={x._id} value={x._id}>{c.srcTemplate(x.name)}</option>)}
          </select>
        </label>
      </div>
      {draft.touched && <p role="status" className="notice bg-info-tint text-ink">{c.draftOpen}</p>}
      {draft.recheck && <p className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden />{c.recheck}</p>}
      <p className="text-sm">{t.editorIntro(limit ?? null)}</p>

      <ol className="flex flex-col gap-4">
        {rows.map((r, i) => {
          const name = nameOf(r)
          const old = before.get(itemKey(r))
          const change1 = diffPlans(base.exercises, plan).find((d) => d.kind !== 'removed' && itemKey(d.item) === itemKey(r))
          return (
            <li key={r.key} data-row={i} className="flex flex-col gap-4 rounded-3xl bg-white p-4 ring-1 ring-rule sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="min-w-0 flex-1 font-semibold">{i + 1}. <bdi>{name}</bdi> · {t[r.side]} {!old && <span className="pill-wait text-xs">{c.newItem}</span>}</h4>
                <button className="btn-secondary px-3" aria-label={c.up(name)} disabled={i === 0} onClick={() => change({ rows: move(rows, i, -1) })}><ArrowUp aria-hidden /></button>
                <button className="btn-secondary px-3" aria-label={c.down(name)} disabled={i === rows.length - 1} onClick={() => change({ rows: move(rows, i, 1) })}><ArrowDown aria-hidden /></button>
                <button className="btn-danger px-3" aria-label={`${t.removeExercise}: ${name}`} onClick={() => change({ rows: rows.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></button>
              </div>
              {(change1?.turned || change1?.otherSide) && <p role="status" className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden />{change1.turned ? t.care.turned : t.care.otherSide}</p>}
              <fieldset className="flex flex-wrap items-start gap-3"><legend className="mb-1 text-sm font-semibold text-muted">{c.group.move}</legend>
                <ExercisePicker catalog={catalog} label={t.exercise} value={r.exerciseId} onChange={(id) => setRow(i, { ...defaultsFor(catalog, id), clinicalClearance: false })} />
                <label className="field-label text-ink">{t.side}<select className="field-sm" value={r.side} {...invalid(i, 'side')} onChange={(e) => setRow(i, { side: e.target.value, clinicalClearance: false })}><option value="left">{t.left}</option><option value="right">{t.right}</option></select>{fieldError(i, 'side')}</label>
                {number(i, 'startAngle', t.startDeg, ANGLE, '°')}{number(i, 'targetAngle', t.targetDeg, ANGLE, '°')}
              </fieldset>
              <div className="flex flex-wrap gap-x-8 gap-y-4">
                <fieldset className="flex flex-wrap items-start gap-3"><legend className="mb-1 text-sm font-semibold text-muted">{c.group.range}</legend>
                  {number(i, 'permittedMin', t.safeMinDeg, ANGLE, '°')}{number(i, 'permittedMax', t.safeMaxDeg, ANGLE, '°')}
                </fieldset>
                <fieldset className="flex flex-wrap items-start gap-3"><legend className="mb-1 text-sm font-semibold text-muted">{c.group.dose}</legend>
                  {number(i, 'sets', c.sets, { min: '1', max: '10' }, '')}{number(i, 'reps', c.perSet, { min: '1', max: '100' }, '')}
                  {toNumber(r.sets) > 1 && <div className="max-w-[16rem]">{number(i, 'restSeconds', c.rest, { min: '0', max: '600' }, '')}{!old?.restSeconds && r.restSeconds === START_REST && <p className="text-xs text-muted">{c.restHelp}</p>}</div>}
                </fieldset>
              </div>
              <label className="field-label text-ink">{c.note}<textarea className="field" dir="auto" maxLength={500} rows={2} value={r.note} onChange={(e) => setRow(i, { note: e.target.value })} /></label>
              <fieldset className="flex flex-col gap-3"><legend className="mb-1 text-sm font-semibold text-muted">{c.group.safety}</legend>
                <label className="field-label text-ink">{t.stopIfLabel}<input className="field" dir="auto" maxLength={500} value={r.stopCriteria} placeholder={t.stopIfPlaceholder} {...invalid(i, 'stopCriteria')} onChange={(e) => setRow(i, { stopCriteria: e.target.value })} />{fieldError(i, 'stopCriteria')}</label>
                <label className={`flex cursor-pointer items-start gap-2.5 rounded-2xl bg-caution-tint px-3 py-2.5 text-sm font-medium text-caution ${shown[i].clinicalClearance ? 'outline outline-2 outline-danger' : ''}`}>
                  <input type="checkbox" checked={r.clinicalClearance} {...invalid(i, 'clinicalClearance')} onChange={(e) => setRow(i, { clinicalClearance: e.target.checked })} />{t.clearance}
                </label>
                {fieldError(i, 'clinicalClearance')}
              </fieldset>
              <ResourcePicker key={r.exerciseId} exerciseId={r.exerciseId} />
            </li>
          )
        })}
      </ol>
      <button className="btn-secondary self-start" onClick={() => change({ rows: [...rows, newRow(catalog)] })} disabled={full}><Plus aria-hidden /> {t.addExercise}</button>

      <fieldset className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-rule sm:p-5" data-tour="schedule">
        <legend className="float-start text-lg font-semibold text-ink">{c.whichDays}</legend>
        <div className="flex flex-wrap gap-2">{MODES.map((m) => <label key={m} className="chip-toggle"><input type="radio" className="sr-only" name="mode" checked={sched.mode === m} onChange={() => setSched({ mode: m })} />{c.mode[m]}</label>)}</div>
        <p className="text-sm">{c.modeHelp[sched.mode]}</p>
        {sched.mode === 'days' && <div role="group" aria-label={c.days} className="flex flex-wrap gap-2">{WEEK.map((d) => <label key={d} className="chip-toggle"><input type="checkbox" className="sr-only" checked={sched.days.includes(d)} onChange={(e) => setSched({ days: e.target.checked ? [...sched.days, d] : sched.days.filter((x) => x !== d) })} />{weekdayName(d, locale)}</label>)}</div>}
        {sched.mode === 'weekly' && <label className="field-label text-ink">{c.perWeek}<input type="number" min="1" max="7" className="field-sm w-24" value={sched.perWeek} onChange={(e) => setSched({ perWeek: e.target.value })} /></label>}
        {sched.mode !== 'none' && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="field-label text-ink">{c.firstDay}<input type="date" className="field" value={sched.start} onChange={(e) => setSched({ start: e.target.value })} /></label>
            <label className="field-label text-ink">{c.lastDay}<input type="date" className="field" min={sched.start || undefined} value={sched.end} onChange={(e) => setSched({ end: e.target.value })} /></label>
            <label className="field-label text-ink">{c.zone}<select className="field" value={draft.zone} onChange={(e) => change({ zone: e.target.value })}>{[...new Set([draft.zone, ...zoneList])].map((z) => <option key={z}>{z}</option>)}</select></label>
          </div>
        )}
      </fieldset>
      <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-1" checked={draft.allowSelfReport} onChange={(e) => change({ allowSelfReport: e.target.checked })} /><span><b className="text-ink">{c.selfReport}</b><span className="block">{c.selfReportHelp}</span></span></label>
      <label className="field-label text-ink">{c.planMessage}<textarea className="field" dir="auto" rows={2} maxLength={500} value={draft.message} onChange={(e) => change({ message: e.target.value })} /></label>

      {alert}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={check} data-tour="check-publish">{c.check}</button>
        <button className="btn-ghost" onClick={discard}>{draft.touched ? c.discard : t.closeEditor}</button>
        {rows.length > 0 && naming === null && <button className="btn-ghost ms-auto" onClick={() => setNaming('')}>{c.templateSave}</button>}
      </div>
      {naming !== null && (
        <form onSubmit={saveTemplate} className="flex flex-wrap items-end gap-2">
          <label className="field-label min-w-0 flex-1 basis-60 text-ink">{c.templateName}<input className="field" dir="auto" maxLength={80} autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} /></label>
          <button className="btn-secondary" disabled={busy || !naming.trim()}>{c.templateSave}</button><button type="button" className="btn-ghost" onClick={() => setNaming(null)}>{t.cancel}</button>
        </form>
      )}
    </div>
  )
}
