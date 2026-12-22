// =============================================================================
// Review.jsx — the whole review list, filtered by kind and state, 25 at a time.
// The filters are in the address (kind, state, page).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import { loadCatalog } from '../pose/catalog'
import ReviewItem from './ReviewItem'
import { useNames, useQuery } from './shared'

export default function Review() {
  const { logout } = useAuth()
  const { t, tr } = useLang()
  const c = t.clinic
  const [q, set] = useQuery()
  const [data, setData] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const nameOf = useNames(catalog)
  const kind = c.kinds[q.get('kind')] ? q.get('kind') : ''
  const status = q.get('state') === 'all' ? 'all' : 'open'
  const page = Math.max(1, Number(q.get('page')) || 1)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      setData(await api(`/physio/review?status=${status}&page=${page}${kind ? `&kind=${kind}` : ''}`))
      setError('')
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }, [status, page, kind, logout])
  useEffect(() => { load() }, [load])
  useEffect(() => { loadCatalog().then(setCatalog).catch(() => {}) }, []) // names only: the list works without it

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  return (
    <section aria-labelledby="review-title" aria-busy={busy} data-tour="review">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="review-title" className="section-title mb-0">{c.tileReview}</h2>
        <button className="btn-secondary" onClick={load} disabled={busy}><RefreshCw aria-hidden className={busy ? 'animate-spin' : ''} /> {t.refreshList}</button>
      </div>
      <p className="mt-2 max-w-2xl text-sm">{c.reviewHelp}</p>
      <div className="my-4 flex flex-wrap gap-3">
        <label className="field-label text-ink">{c.show}
          <select className="field" value={kind} onChange={(e) => set({ kind: e.target.value, page: null })}><option value="">{c.kindAll}</option>{Object.entries(c.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field-label text-ink">{t.status ?? c.tabReview}
          <select className="field" value={status} onChange={(e) => set({ state: e.target.value === 'all' ? 'all' : null, page: null })}>{Object.entries(c.rvStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      {error && <p role="alert" className="alert-error mb-4">{tr(error)} {data && c.stale}</p>}
      {!data ? !error && <div className="skeleton h-48" aria-label={t.loading} /> : data.items.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm">{c.nothingOpen}</p> : (
        <>
          <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
            {data.items.map((i) => <ReviewItem key={i.ref} item={i} nameOf={nameOf} onChanged={load} show={(view, extra) => set({ tab: null, patient: i.patient, view, ...extra })} />)}
          </ul>
          <p className="mt-3 text-sm text-muted">{c.patientSees}</p>
        </>
      )}
      {pages > 1 && (
        <nav aria-label={c.tileReview} className="mt-4 flex items-center justify-center gap-3">
          <button className="btn-secondary px-3" aria-label={c.prev} disabled={page <= 1} onClick={() => set({ page: page > 2 ? String(page - 1) : null })}><ChevronLeft aria-hidden className="rtl:-scale-x-100" /></button>
          <span role="status">{c.page(page, pages)}</span>
          <button className="btn-secondary px-3" aria-label={c.next} disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}><ChevronRight aria-hidden className="rtl:-scale-x-100" /></button>
        </nav>
      )}
    </section>
  )
}
