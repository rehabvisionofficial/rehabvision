// Notes.jsx — the physio's own notes about a patient. They have their own table and
// address on the server; nothing the patient, a report or a notification uses reads them.
import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Lock } from 'lucide-react'
import { api } from '../api'
import useConfirm from '../components/useConfirm'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen } from '../program/format'

export default function Notes({ patientId }) {
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const base = `/physio/patients/${patientId}/notes`
  const [notes, setNotes] = useState(null)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(null) // { _id, text }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  useEffect(() => { api(base).then((d) => setNotes(d.notes)).catch((e) => setError(e.message)) }, [base])
  const run = async (fn) => { setBusy(true); setError(''); try { await fn() } catch (e) { setError(e.message) } finally { setBusy(false) } }
  const add = (e) => { e.preventDefault(); run(async () => { const { note } = await api(base, { method: 'POST', body: { text } }); setNotes([note, ...(notes ?? [])]); setText('') }) }
  const save = (e) => { e.preventDefault(); run(async () => { const { note } = await api(`${base}/${editing._id}`, { method: 'PUT', body: { text: editing.text } }); setNotes(notes.map((n) => (n._id === note._id ? note : n))); setEditing(null); toast.success(t.care.settingsSaved) }) }
  const remove = async (n) => {
    if (await confirm({ title: c.noteDeleteQ, message: c.noteDeleteMsg, confirmLabel: c.noteDelete })) run(async () => { await api(`${base}/${n._id}`, { method: 'DELETE' }); setNotes(notes.filter((x) => x._id !== n._id)) })
  }
  return (
    <div className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-amber bg-amber-tint p-4 sm:p-6">
      {confirmDialog}
      <p className="flex items-start gap-2 font-semibold text-amber-ink"><Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />{c.notesHelp}</p>
      <form onSubmit={add} className="flex flex-col gap-2">
        <label className="field-label text-ink">{c.noteNew}<textarea className="field min-h-[5rem]" dir="auto" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="btn-dark self-start" disabled={busy || !text.trim()}>{c.noteAdd}</button>
      </form>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {notes === null ? !error && <div className="skeleton h-20" aria-label={t.loading} /> : notes.length === 0 ? <p className="text-sm">{c.notesNone}</p> : (
        <ul className="flex flex-col gap-3">
          {notes.map((n) => (
            <li key={n._id} className="rounded-2xl bg-white p-4">
              <p className="text-xs font-semibold text-muted">{fmtWhen(n.createdAt, locale)}{n.updatedAt !== n.createdAt && ` · ${c.noteChanged(fmtWhen(n.updatedAt, locale))}`}</p>
              {editing?._id === n._id ? (
                <form onSubmit={save} className="mt-2 flex flex-col gap-2">
                  <textarea aria-label={t.care.edit} className="field min-h-[5rem]" dir="auto" maxLength={2000} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
                  <div className="flex gap-2"><button className="btn-dark" disabled={busy || !editing.text.trim()}>{t.care.save}</button><button type="button" className="btn-ghost" onClick={() => setEditing(null)}>{t.cancel}</button></div>
                </form>
              ) : (
                <>
                  <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-ink">{n.text}</p>
                  <div className="mt-2 flex gap-2"><button className="btn-ghost" onClick={() => setEditing({ _id: n._id, text: n.text })}>{t.care.edit}</button><button className="btn-ghost text-danger" onClick={() => remove(n)}>{c.noteDelete}</button></div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
