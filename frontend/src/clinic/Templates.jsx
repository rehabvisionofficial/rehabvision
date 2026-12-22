// Templates.jsx — the physio's saved plan templates (they are made and used in Builder.jsx)
import { useEffect, useState } from 'react'
import { api } from '../api'
import { loadCatalog } from '../pose/catalog'
import useConfirm from '../components/useConfirm'
import { useLang } from '../i18n/AppLanguage'
import { angles, dose, scheduleText } from '../program/format'
import { itemKey } from '../program/schedule'
import { useNames } from './shared'

export default function Templates() {
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const [list, setList] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const nameOf = useNames(catalog)
  useEffect(() => { api('/physio/templates').then((d) => setList(d.templates)).catch((e) => setError(e.message)); loadCatalog().then(setCatalog).catch(() => {}) }, [])
  const remove = async (x) => {
    if (!await confirm({ title: c.templateDeleteQ(x.name), message: c.templateDeleteMsg, confirmLabel: c.noteDelete })) return
    try { await api(`/physio/templates/${x._id}`, { method: 'DELETE' }); setList(list.filter((y) => y._id !== x._id)) } catch (e) { setError(e.message) }
  }
  return (
    <section aria-labelledby="templates-title">{confirmDialog}
      <h2 id="templates-title" className="section-title">{c.templates}</h2>
      <p className="mb-4 max-w-2xl text-sm">{c.templatesHelp}</p>
      {error && <p role="alert" className="alert-error mb-3">{tr(error)}</p>}
      {list === null ? !error && <div className="skeleton h-20" aria-label={t.loading} /> : list.length === 0 ? <p className="text-sm">{c.templatesNone}</p> : (
        <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
          {list.map((x) => (
            <li key={x._id} className="p-4"><details>
              <summary className="text-ink"><span className="inline-block max-w-[calc(100%-2rem)] align-top"><bdi>{x.name}</bdi><span className="block text-sm font-normal text-body">{scheduleText(x.schedule, t, locale)}</span></span></summary>
              <ul className="my-3 text-sm">{x.exercises.map((a) => <li key={itemKey(a)}><bdi>{nameOf(a)}</bdi> · {t[a.side]} · {dose(a, t)} · {angles(a, t)}</li>)}</ul>
              <button className="btn-danger" onClick={() => remove(x)}>{c.noteDelete}</button>
            </details></li>
          ))}
        </ul>
      )}
    </section>
  )
}
