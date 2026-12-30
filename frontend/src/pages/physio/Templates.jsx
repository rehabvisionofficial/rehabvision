// Templates.jsx — reusable programs without patient details or clearance.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { loadCatalog } from '../../pose/catalog'
import { exerciseName } from '../../care/names'
import { scheduleText } from '../../care/text'
import useConfirm from '../../components/useConfirm'
import { Menu, More } from '../../components/More'
import ProgramFields, { ScheduleFields } from './ProgramFields'
import { cleanSchedule, fromRow, rowErrors, scheduleErrors, toRow } from './programRows'
import { choiceOf } from '../../shared/motion.js'

export default function Templates() {
  const { logout } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const [catalog, setCatalog] = useState(null)
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null) // null | {} (new) | a template
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()

  const load = useCallback(async () => {
    try {
      const [cat, d] = await Promise.all([loadCatalog(), api('/physio/templates')])
      setCatalog(cat); setList(d.templates); setError('')
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [logout])
  useEffect(() => { load() }, [load])

  const remove = async (x) => {
    if (!await confirm({ title: c.tpl.deleteTitle(x.name), message: c.tpl.deleteText, confirmLabel: c.remove })) return
    try { await api(`/physio/templates/${x._id}`, { method: 'DELETE' }); load() } catch (e) { toast.error(tr(e.message)) }
  }
  if (editing && catalog) return <TemplateEditor template={editing} catalog={catalog} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast.success(c.ed.templateSaved); load() }} />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="section-title mb-0">{c.tpl.title}</h2><button className="btn-primary" onClick={() => setEditing({})} disabled={!catalog}><Plus aria-hidden /> {c.tpl.create}</button></div>
      <div className="-mt-3"><p className="max-w-prose text-sm text-muted">{c.tpl.use}</p>
        <More label={c.simple.about}><p className="max-w-prose text-sm text-muted">{c.tpl.intro}</p></More></div>
      {error && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div>}
      {list === null ? !error && <div className="skeleton h-32" aria-label={t.loading} /> : list.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{c.tpl.none}</p> : (
        <ul className="grid gap-4 md:grid-cols-2">{list.map((x) => (
          <li key={x._id} className="card flex flex-col gap-2 p-5"><h3 className="text-lg font-semibold"><bdi>{x.name}</bdi></h3>
            <p className="text-sm text-muted">{scheduleText(x.schedule, { t, locale })}</p>
            <ul className="list-disc ps-5 text-sm">{x.exercises.map((a) => <li key={`${a.exerciseId}${a.side}`}><bdi>{exerciseName(a, { t, lang, catalog })} · {t[choiceOf(a)]} · {c.dose(a.sets ?? 1, a.reps)}</bdi></li>)}</ul>
            <div className="mt-auto flex gap-2 pt-2"><button className="btn-secondary" onClick={() => setEditing(x)}>{c.edit}</button><Menu label={`${c.actions}: ${x.name}`} items={[{ label: c.remove, Icon: Trash2, onClick: () => remove(x), danger: true }]} /></div>
          </li>
        ))}</ul>
      )}
      {confirmDialog}
    </div>
  )
}

function TemplateEditor({ template, catalog, onClose, onSaved }) {
  const { t, tr } = useLang()
  const c = t.care
  const [name, setName] = useState(template.name ?? '')
  const [rows, setRows] = useState(() => (template.exercises ?? []).map((a) => toRow(a)))
  const [schedule, setSchedule] = useState(template.schedule ?? { type: 'none' })
  const [open, setOpen] = useState(null)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const errors = rows.map((r) => rowErrors(r, rows, t, { clearance: false }))
  const sched = scheduleErrors(schedule, { ending: false })
  const count = errors.reduce((n, e) => n + Object.keys(e).length, 0) + Object.keys(sched).length
  const save = async (e) => {
    e.preventDefault()
    setTried(true)
    if (count) { const i = errors.findIndex((x) => Object.keys(x).length); if (i >= 0) { setOpen(rows[i].key); setTimeout(() => document.getElementById(`${rows[i].key}-${Object.keys(errors[i])[0]}`)?.focus(), 60) } return }
    setBusy(true)
    try {
      await api(`/physio/templates${template._id ? `/${template._id}` : ''}`, { method: template._id ? 'PUT' : 'POST', body: { name, exercises: rows.map((r) => ({ ...fromRow(r), clinicalClearance: undefined })), schedule: cleanSchedule(schedule) } })
      onSaved()
    } catch (x) { setError(x.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="flex max-w-3xl flex-col gap-5">
      <h2 className="section-title mb-0">{template._id ? c.edit : c.tpl.create}</h2>
      <label className="field-label text-ink">{c.tpl.name}<input className="field" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} dir="auto" /></label>
      <ProgramFields rows={rows} setRows={setRows} open={open} setOpen={setOpen} catalog={catalog} limit={50} tried={tried} clearance={false} />
      <ScheduleFields schedule={schedule} setSchedule={setSchedule} errors={sched} tried={tried} ending={false} />
      {tried && count > 0 && <p role="alert" className="alert-error">{c.ed.fix(count)}</p>}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex gap-3"><button className="btn-primary" disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.save}</button><button type="button" className="btn-secondary" onClick={onClose}>{t.cancel}</button></div>
    </form>
  )
}
