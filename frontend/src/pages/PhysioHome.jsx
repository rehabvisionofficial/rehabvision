// =============================================================================
// PhysioHome.jsx — the physio's first page: what waits for them, then their
// patients (search, filter, sort). Everything chosen here is in the address, so
// opening a patient (clinic/PatientPage.jsx) and coming back changes nothing.
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, RefreshCw, Search, UserPlus, X } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { loadCatalog } from '../pose/catalog'
import { useLang } from '../i18n/AppLanguage'
import InvitePanel from './physio/InvitePanel'
import PatientPage from '../clinic/PatientPage'
import ReviewItem from '../clinic/ReviewItem'
import { StatePill, planState, useNames, useQuery } from '../clinic/shared'
import { choosePatients } from '../clinic/patientList'
import { fmtDay, fmtWhen } from '../program/format'

const PAGE = 20
const FIRST = 5 // review items shown before the list of patients
const settled = (r) => (r.status === 'fulfilled' ? r.value : null)

// canInvite: only verified physios may (the server checks too); onPayment opens the billing page
export default function PhysioHome({ canInvite = true, onPayment }) {
  const { logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const [q, set] = useQuery()
  const [data, setData] = useState({ patients: null, review: null, catalog: null, at: null })
  const [failed, setFailed] = useState({}) // which parts the last load could not get
  const [busy, setBusy] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const scroll = useRef(0)
  const nameOf = useNames(data.catalog)
  const patientId = q.get('patient')

  const load = useCallback(async () => {
    setBusy(true)
    const [p, r, cat] = await Promise.allSettled([api('/physio/patients'), api('/physio/review'), loadCatalog()])
    if (p.reason?.status === 401 || r.reason?.status === 401) return logout()
    // a part that failed keeps its last good answer, and says so
    setData((old) => ({ patients: settled(p) ?? old.patients, review: settled(r) ?? old.review, catalog: settled(cat) ?? old.catalog, at: p.status === 'fulfilled' ? new Date() : old.at }))
    setFailed({ patients: p.reason?.message, review: r.reason?.message, catalog: cat.reason?.message })
    setBusy(false)
  }, [logout])
  useEffect(() => { if (!patientId) load() }, [load, patientId])
  useLayoutEffect(() => { if (!patientId && data.patients) window.scrollTo(0, scroll.current) }, [patientId]) // eslint-disable-line react-hooks/exhaustive-deps

  const openPatient = (id, view, extra) => { scroll.current = window.scrollY; set({ patient: id, view, ...extra }) }
  if (patientId) return <PatientPage key={patientId} id={patientId} catalog={data.catalog} />

  const { patients: answer, review } = data
  const all = answer?.patients ?? []
  const counts = review?.counts.byPatient ?? {}
  const search = q.get('q') ?? ''
  const filter = c.filters[q.get('show')] ? q.get('show') : 'all'
  const sort = c.sorts[q.get('sort')] ? q.get('sort') : 'name'
  const shown = choosePatients(all, { search, filter, sort, counts, locale })
  const count = (f) => choosePatients(all, { filter: f, counts }).length
  const tile = (label, n, onClick) => (
    <button className="card card-hover flex min-w-0 flex-1 basis-40 flex-col gap-1 p-4 text-start" onClick={onClick} disabled={n == null}>
      <span className="text-3xl font-semibold text-ink">{n ?? '–'}</span>
      <span className="text-sm">{label}{n == null && !busy && <span className="block font-semibold text-danger">{c.unavailable}</span>}</span>
    </button>
  )

  return (
    <div className="flex flex-col gap-8">
      <section aria-label={t.myPatients}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {canInvite && <button className="btn-primary" aria-expanded={inviting} onClick={() => setInviting(!inviting)} data-tour="invite-open">{inviting ? <X aria-hidden /> : <UserPlus aria-hidden />} {c.invite}</button>}
          {onPayment && <button className="btn-ghost" onClick={onPayment} data-tour="public-id">{c.payLink}</button>}
          <button className="btn-ghost ms-auto" onClick={load} disabled={busy}><RefreshCw aria-hidden className={busy ? 'animate-spin' : ''} /> {t.refreshList}</button>
        </div>
        {inviting && <div className="mb-6 animate-fade-up"><InvitePanel /></div>}
        {answer === null && !failed.patients ? <div className="skeleton h-24" aria-label={t.loading} /> : (
          <div className="flex flex-wrap gap-3">
            {tile(c.tileReview, review?.counts.open, () => set({ tab: 'review', kind: null, state: null, page: null }))}
            {tile(c.tilePlan, answer && count('plan'), () => set({ show: 'plan', q: null }))}
            {tile(c.tileRecent, answer && count('recent'), () => set({ show: 'recent', sort: 'activity', q: null }))}
          </div>
        )}
        {(failed.patients || failed.review) && <p role="alert" className="alert-error mt-4">{tr(failed.patients ?? failed.review)} {answer && c.stale}</p>}
        {data.at && <p className="mt-2 text-xs text-muted">{c.updated(fmtWhen(data.at, locale, undefined, { timeStyle: 'short' }))}</p>}
      </section>

      <section data-tour="flags" aria-labelledby="first-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="first-title" className="section-title mb-0">{c.reviewFirst}</h2>
          {review?.counts.open > FIRST && <button className="btn-ghost" onClick={() => set({ tab: 'review', kind: null, state: null, page: null })}>{c.seeAll(review.counts.open)} <ChevronRight aria-hidden className="rtl:-scale-x-100" /></button>}
        </div>
        {!review ? (failed.review ? <p className="text-sm font-semibold text-danger">{c.unavailable}</p> : <div className="skeleton h-24" aria-label={t.loading} />)
          : review.counts.open === 0 ? <p className="text-sm">{c.nothingOpen} {c.reviewHelp}</p> : (
            <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
              {review.items.slice(0, FIRST).map((i) => <ReviewItem key={i.ref} item={i} nameOf={nameOf} onChanged={load} show={(view, extra) => openPatient(i.patient, view, extra)} />)}
            </ul>
          )}
      </section>

      <section data-tour="patients" aria-labelledby="patients-title">
        <h2 id="patients-title" className="section-title">{t.myPatients}</h2>
        {answer === null ? (failed.patients ? <p className="text-sm font-semibold text-danger">{c.unavailable}</p> : <div className="skeleton h-40" aria-label={t.loadingPatients} />)
          : all.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm">{t.noPatientsYet}</p> : (
            <>
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <label className="relative min-w-0 flex-1 basis-60">
                  <span className="sr-only">{t.searchPatients}</span>
                  <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input className="field ps-11" type="search" placeholder={t.searchPatients} value={search} onChange={(e) => set({ q: e.target.value }, { replace: true })} />
                </label>
                <label className="field-label text-ink">{c.show}<select className="field" value={filter} onChange={(e) => set({ show: e.target.value === 'all' ? null : e.target.value }, { replace: true })}>{Object.entries(c.filters).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="field-label text-ink">{c.sort}<select className="field" value={sort} onChange={(e) => set({ sort: e.target.value === 'name' ? null : e.target.value }, { replace: true })}>{Object.entries(c.sorts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              </div>
              {shown.length === 0 ? <p role="status" className="card border-dashed px-5 py-8 text-center text-sm">{c.noneHere}</p> : (
                <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
                  {shown.slice(0, limit).map((p) => (
                    <li key={p._id}>
                      <button className="flex w-full items-center gap-3 p-4 text-start hover:bg-paper" aria-label={c.openPatient(p.name)} onClick={() => openPatient(p._id, null)}>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-ink" dir="auto">{p.name}</b><StatePill state={p.summary.state} />{counts[p._id] > 0 && <span className="pill-wait text-xs">{c.toReview(counts[p._id])}</span>}</span>
                          <bdi dir="ltr" className="block truncate text-sm text-muted">{p.email}</bdi>
                          <span className="block text-sm">{p.summary.lastActivity ? c.lastRecord(fmtWhen(p.summary.lastActivity, locale)) : c.noRecord}{planState(p.summary.state) !== 'paused' && p.summary.next && ` · ${c.nextDay(fmtDay(p.summary.next, locale))}`}</span>
                        </span>
                        <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted rtl:-scale-x-100" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {shown.length > limit && <button className="btn-secondary mt-4" onClick={() => setLimit(limit + PAGE)}>{c.showMore(shown.length - limit)}</button>}
            </>
          )}
      </section>

      <details className="text-sm text-muted">
        <summary>{t.safety} {t.measurement}</summary>
        <p className="mt-2">{t.safetyNote}</p>
        <p className="mt-2">{t.measurementNote}</p>
      </details>
    </div>
  )
}
