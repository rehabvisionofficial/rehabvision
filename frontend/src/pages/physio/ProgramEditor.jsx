// =============================================================================
// ProgramEditor.jsx — write a patient's next program version. Nothing reaches the
// patient before "Publish", which first shows who, from when, and what changes.
//   - the draft stays in this tab until it is published or discarded
//   - if someone published in the meantime, the draft is kept and compared again
//   - clinical clearance is never confirmed automatically
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ArrowLeft, Eye, LoaderCircle, Send, TriangleAlert } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { exerciseName } from '../../care/names'
import { changeText, longDay, scheduleText } from '../../care/text'
import ExerciseInfo, { ExerciseTitle } from '../../care/ExerciseInfo'
import { programChanges } from '../../shared/program.js'
import { localDate } from '../../shared/schedule.js'
import useConfirm from '../../components/useConfirm'
import { More } from '../../components/More'
import ProgramFields, { ScheduleFields } from './ProgramFields'
import { cleanSchedule, fromRow, rowErrors, scheduleErrors, toRow } from './programRows'
import { choiceOf } from '../../shared/motion.js'

const read = (k) => { try { return JSON.parse(sessionStorage.getItem(k)) } catch { return null } }
const write = (k, v) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k) } catch { /* ignore */ } }

export default function ProgramEditor({ workspace: w, catalog, reload, onClose, onPublished }) {
  const { user, logout } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const ctx = { t, lang, locale, catalog }
  const latest = w.programs.at(-1)
  const storeKey = `programDraft:${user._id}:${w.patient._id}`
  // The first program is planned in the physio's own time zone; later ones keep the patient's
  const timeZone = w.programs.length ? w.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = localDate(new Date(), timeZone)

  const fresh = (p = latest) => ({
    base: latest?.version ?? 0, from: today, schedule: p?.schedule ?? { type: 'none' },
    rows: (p?.exercises ?? []).map((a) => toRow(a, { clearance: p === latest })),
  })
  const [restored] = useState(() => read(storeKey))
  const [draft, setDraft] = useState(() => (restored?.rows ? { ...restored, from: restored.from < today ? today : restored.from } : fresh()))
  const [changed, setChanged] = useState(Boolean(restored?.rows))
  const [open, setOpen] = useState(null)
  const [tried, setTried] = useState(false)
  const [preview, setPreview] = useState(false)
  const [templates, setTemplates] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState(null) // what the server says publishing would change
  const [confirm, confirmDialog] = useConfirm()
  const dialog = useRef(null)
  const root = useRef(null)

  useEffect(() => { api('/physio/templates').then((d) => setTemplates(d.templates)).catch(() => {}) }, [])
  useEffect(() => { if (changed) write(storeKey, draft) }, [changed, draft, storeKey])
  // Closing the tab would lose the draft
  useEffect(() => {
    if (!changed) return
    const ask = (e) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [changed])
  useEffect(() => { if (plan) dialog.current?.showModal() }, [plan])

  const edit = (patch) => { setDraft((d) => ({ ...d, ...patch })); setChanged(true); setError('') }
  const stale = draft.base !== (latest?.version ?? 0)
  const schedule = useMemo(() => cleanSchedule(draft.schedule), [draft.schedule])
  const exercises = useMemo(() => draft.rows.map(fromRow), [draft.rows])
  const changes = useMemo(() => programChanges(latest ?? null, { exercises, schedule }), [latest, exercises, schedule])
  const errors = draft.rows.map((r) => rowErrors(r, draft.rows, t))
  const schedErrors = scheduleErrors(draft.schedule, { from: draft.from, today })
  const count = errors.reduce((n, e) => n + Object.keys(e).length, 0) + Object.keys(schedErrors).length
  const nameOf = (r) => `${exerciseName(r, ctx)} (${t[choiceOf(r)]})`

  const startFrom = async (value) => {
    if (!value) return
    if (changed && !await confirm({ title: c.ed.discard, message: c.ed.leave, confirmLabel: c.ed.discard })) return
    const [kind, id] = value.split(':')
    if (kind === 'blank') edit({ rows: [] })
    else if (kind === 'current') { setDraft(fresh()); setChanged(false); write(storeKey, null) }
    else if (kind === 'version') { const p = w.programs.find((x) => String(x.version) === id); edit({ rows: p.exercises.map((a) => toRow(a)), schedule: p.schedule ?? { type: 'none' } }) }
    else { const x = templates.find((y) => y._id === id); edit({ rows: x.exercises.map((a) => toRow(a)), schedule: x.schedule ?? { type: 'none' } }) }
    setOpen(null)
  }
  const discard = async () => {
    if (changed && !await confirm({ title: c.ed.discard, message: c.ed.leave, confirmLabel: c.ed.discard })) return
    write(storeKey, null)
    onClose()
  }

  const review = async () => {
    setTried(true)
    setError('')
    if (count) { // open and focus the first thing that needs attention
      const i = errors.findIndex((e) => Object.keys(e).length)
      if (i >= 0) {
        setPreview(false)
        setOpen(draft.rows[i].key)
        setTimeout(() => document.getElementById(`${draft.rows[i].key}-${Object.keys(errors[i])[0]}`)?.focus(), 60)
      } else setTimeout(() => root.current?.querySelector('[id^="sched-"]')?.scrollIntoView({ block: 'center' }), 60)
      return
    }
    setBusy(true)
    try {
      setPlan(await api(`/physio/patients/${w.patient._id}/program/preview`, { method: 'POST', body: { exercises, schedule, effectiveFrom: draft.from, timeZone } }))
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }
  const publish = async () => {
    setBusy(true)
    try {
      await api(`/physio/patients/${w.patient._id}/program`, { method: 'POST', body: { exercises, schedule, effectiveFrom: draft.from, timeZone, baseVersion: draft.base } })
      write(storeKey, null)
      setChanged(false)
      dialog.current?.close()
      toast.success(c.ed.published(w.patient.name))
      onPublished()
    } catch (e) {
      dialog.current?.close()
      setPlan(null)
      if (e.status === 401) logout()
      else if (e.status === 409) await reload() // the notice above the form explains it
      else setError(e.message)
    } finally { setBusy(false) }
  }

  return (
    <div ref={root} className="flex flex-col gap-5">
      <div className="flex items-start gap-2">
        <button className="btn-ghost -ms-2 px-2.5" onClick={onClose} aria-label={c.back}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /></button>
        <div><h2 className="text-2xl font-semibold">{c.ed.title(w.patient.name)}</h2><p className="text-sm text-muted">{c.ed.limit(w.maxExercises)}</p></div>
      </div>
      {restored?.rows && changed && <p role="status" className="notice flex-wrap"><span className="me-auto">{c.ed.draftBack}</span><button className="btn-ghost" onClick={() => { setDraft(fresh()); setChanged(false); write(storeKey, null) }}>{c.ed.discard}</button></p>}
      {stale && <div role="alert" className="notice flex-wrap items-center bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden /><span className="flex-1">{c.ed.stale}</span><button className="btn-secondary" onClick={() => edit({ base: latest.version })}>{c.ed.useNewest}</button></div>}

      {/* an empty program needs a starting point; one with exercises is usually only changed */}
      <More label={c.ed.startFrom} hint={!changed && latest && c.ed.current} open={draft.rows.length === 0}>
        <select className="field max-w-sm" aria-label={c.ed.startFrom} value="" onChange={(e) => startFrom(e.target.value)}>
          <option value="">{changed ? '…' : latest ? c.ed.current : c.ed.blank}</option>
          {latest && <option value="current">{c.ed.current}</option>}
          <option value="blank">{c.ed.blank}</option>
          {w.programs.length > 1 && w.programs.slice(0, -1).reverse().map((p) => <option key={p.version} value={`version:${p.version}`}>{c.ed.earlier(p.version)}</option>)}
          {templates.map((x) => <option key={x._id} value={`template:${x._id}`}>{c.ed.template}: {x.name}</option>)}
        </select>
      </More>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {preview ? <PatientPreview exercises={exercises} schedule={schedule} from={draft.from} catalog={catalog} /> : (
            <>
              <ProgramFields rows={draft.rows} setRows={(rows) => edit({ rows })} open={open} setOpen={setOpen} catalog={catalog} limit={w.maxExercises} tried={tried} />
              {draft.rows.length === 0 && <p className="text-sm text-muted">{c.ed.empty}</p>}
              <ScheduleFields schedule={draft.schedule} setSchedule={(s) => edit({ schedule: s })} from={draft.from} setFrom={(from) => edit({ from })} today={today} timeZone={timeZone} errors={schedErrors} tried={tried} />
            </>
          )}
        </div>
        <aside className="card flex flex-col gap-4 p-5 lg:sticky lg:top-24">
          <h3 className="text-lg font-semibold">{c.newPlan}</h3>
          {changes.length === 0 ? <p className="text-sm text-muted">{c.ed.unchanged}</p> : <ul className="max-h-72 list-disc space-y-1 overflow-y-auto ps-5 text-sm">{changes.map((x, i) => <li key={i}>{changeText(x, ctx)}</li>)}</ul>}
          {tried && count > 0 && (
            <div role="alert" className="alert-error flex-col text-sm"><b>{c.ed.fix(count)}</b>
              <ul className="list-disc ps-5">{errors.flatMap((e, i) => Object.entries(e).map(([f, m]) => <li key={`${i}${f}`}>{f === 'clinicalClearance' ? c.ed.clearanceMissing(nameOf(draft.rows[i])) : `${nameOf(draft.rows[i])}: ${m}`}</li>))}{Object.values(schedErrors).map((m) => <li key={m}>{c.ed[m]}</li>)}</ul>
            </div>
          )}
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          <button className="btn-secondary" aria-pressed={preview} onClick={() => setPreview(!preview)}><Eye aria-hidden /> {preview ? c.edit : c.ed.preview}</button>
          <button className="btn-primary" onClick={review} disabled={busy || stale || (!changes.length && latest && !changed)}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.ed.review}</button>
          <button className="btn-danger" onClick={discard}>{changed ? c.ed.discard : t.cancel}</button>
          {changed && <p className="text-xs text-muted">{c.ed.leave}</p>}
        </aside>
      </div>

      {plan && (
        <dialog ref={dialog} className="dialog" aria-labelledby="publish-title" onClose={() => setPlan(null)}>
          <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-6">
            <h2 id="publish-title" className="text-xl font-semibold">{c.ed.publishTitle(w.patient.name)}</h2>
            <p>{c.ed.publishText(w.patient.name, longDay(draft.from, locale))}</p>
            {exercises.length === 0 && <p className="notice bg-amber-tint text-amber-ink"><TriangleAlert aria-hidden /> {c.ed.emptyPublish}</p>}
            <div><h3 className="font-semibold">{c.newPlan}</h3>{plan.changes.length ? <ul className="list-disc space-y-1 ps-5 text-sm">{plan.changes.map((x, i) => <li key={i}>{changeText(x, ctx)}</li>)}</ul> : <p className="text-sm text-muted">{c.noChanges}</p>}</div>
            <p className="text-sm text-muted">{c.ed.affected}: {[c.ed.kept(plan.affected.kept.length), c.ed.added(plan.affected.added.length), c.ed.dropped(plan.affected.dropped.length)].join(' · ')}</p>
            <div className="flex flex-wrap justify-end gap-3"><button className="btn-secondary" autoFocus onClick={() => dialog.current.close()}>{t.cancel}</button><button className="btn-primary" onClick={publish} disabled={busy}>{busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Send aria-hidden className="rtl:-scale-x-100" />} {c.ed.publish}</button></div>
          </div>
        </dialog>
      )}
      {confirmDialog}
    </div>
  )
}

export function PatientPreview({ exercises, schedule, from, catalog }) {
  const { t, locale } = useLang()
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border-4 border-ink/10 bg-white p-4">
      <p className="text-sm font-medium text-muted">{t.care.ed.preview} · {scheduleText(schedule, { t, locale })}{from && ` · ${t.care.startsOn(longDay(from, locale))}`}</p>
      {exercises.map((x) => <article key={`${x.exerciseId}${x.side}`} className="card flex flex-col gap-3 p-4"><h3><ExerciseTitle item={x} catalog={catalog} /></h3><ExerciseInfo item={x} catalog={catalog} /></article>)}
      {!exercises.length && <p className="text-sm text-muted">{t.care.today.noplanTitle}</p>}
    </div>
  )
}
