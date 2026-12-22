// =============================================================================
// PatientList.jsx — the physio's first page: what is waiting, the way to invite
// someone, and all patients with search, filters and order. Coming back from a
// patient finds the list as it was (search, filter, length, scroll), kept in memory
// only: names never go into the address.
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ChevronRight, CreditCard, Ellipsis, MessageSquareText, RefreshCw, Search, UserPlus } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { atTime, longDay, onDay } from '../../care/text'
import DemoCta from '../../demo/DemoCta'
import useConfirm from '../../components/useConfirm'
import InvitePanel from './InvitePanel'
import { FILTERS, SORTS, patientsShown } from './patientFilter'

const STEP = 20
const START = { query: '', filter: 'all', sort: 'review', count: STEP, scroll: 0 }
let kept = { user: null, ...START }

export default function PatientList({ canInvite, go, onCounts, demo = false }) {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(() => (kept.user === user._id ? kept : { user: user._id, ...START }))
  const [inviting, setInviting] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const set = (patch) => setView((v) => { kept = { ...v, count: STEP, ...patch }; return kept })

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const d = await api('/physio/overview')
      setData(d)
      setError('')
      onCounts(d.counts.reviews)
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }, [logout, onCounts])
  useEffect(() => { load() }, [load])

  // Back where the list was left
  const loaded = Boolean(data)
  useLayoutEffect(() => { if (loaded && kept.scroll) { window.scrollTo({ top: kept.scroll, behavior: 'instant' }); kept = { ...kept, scroll: 0 } } }, [loaded])
  const open = (p, section) => { kept = { ...view, scroll: window.scrollY }; go('patients', { patient: p._id, ...(section ? { section } : {}) }) }

  const shown = useMemo(() => patientsShown(data?.patients ?? [], view, { locale }), [data, view, locale])
  const remove = async (p) => {
    if (!await confirm({ title: t.removePatientTitle(p.name), message: t.removePatientMsg, confirmLabel: t.removePatient })) return
    try { await api(`/physio/patients/${p._id}`, { method: 'DELETE' }); load() } catch (e) { toast.error(tr(e.message)) }
  }

  const glance = data && [
    [c.mReviews, data.counts.reviews, () => go('review')],
    [c.mPatients, data.counts.patients, () => { set({ filter: 'all', query: '' }); document.getElementById('patients')?.scrollIntoView() }],
    [c.mSessions(data.counts.days), data.counts.recentSessions, () => { set({ filter: 'recent', query: '' }); document.getElementById('patients')?.scrollIntoView() }],
  ]
  const showInvite = canInvite && (inviting || data?.patients.length === 0)

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold sm:text-3xl">{c.patients}</h2>
        <div className="flex flex-wrap gap-2">
          {!demo && <button className="btn-ghost" onClick={() => go('billing')} data-tour="public-id"><CreditCard aria-hidden /> {c.payHelp}</button>}
          {canInvite && <button className="btn-primary" aria-expanded={showInvite} onClick={() => setInviting(!inviting)} data-tour="invite"><UserPlus aria-hidden /> {c.invite}</button>}
        </div>
      </div>
      {showInvite && <InvitePanel />}
      {error && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{data ? c.stale(atTime(data.at, locale)) : c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div>}

      <section aria-label={c.glance} data-tour="flags">
        {glance ? (
          <ul className="grid grid-cols-3 gap-2 sm:gap-3">{glance.map(([label, n, act], i) => (
            <li key={label}><button className={`card card-hover flex w-full h-full items-center justify-between gap-3 p-3 text-start sm:p-4 ${i === 0 && n ? 'ring-2 ring-accent' : ''}`} onClick={act}>
              <span><span className="block text-3xl font-bold tabular-nums text-ink">{n}</span><span className="text-xs font-medium text-muted sm:text-sm">{label}</span></span><ChevronRight aria-hidden className="hidden h-5 w-5 text-muted sm:block rtl:-scale-x-100" />
            </button></li>
          ))}</ul>
        ) : !error && <div className="skeleton h-20" aria-busy="true" aria-label={t.loading} />}
      </section>

      <section id="patients" data-tour="patients" className="scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="field-label min-w-0 basis-full text-ink sm:flex-1 sm:basis-52">{t.searchPatients}
            <span className="relative block"><Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input className="field-sm w-full ps-9" type="search" value={view.query} onChange={(e) => set({ query: e.target.value })} /></span>
          </label>
          <label className="field-label min-w-0 flex-1 text-ink sm:flex-none">{c.show}<select className="field-sm" value={view.filter} onChange={(e) => set({ filter: e.target.value })}>{FILTERS.map((k) => <option key={k} value={k}>{c.filter[k]}</option>)}</select></label>
          <label className="field-label min-w-0 flex-1 text-ink sm:flex-none">{c.sortBy}<select className="field-sm" value={view.sort} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map((k) => <option key={k} value={k}>{c.sort[k]}</option>)}</select></label>
          <button className="btn-ghost px-3" onClick={load} disabled={busy} aria-label={t.refreshList} title={t.refreshList}><RefreshCw aria-hidden className={busy ? 'animate-spin' : ''} /></button>
        </div>
        {!data ? !error && <div className="skeleton h-40" aria-busy="true" aria-label={t.loadingPatients} />
          : data.patients.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{c.noPatients}</p>
            : (
              <>
                <p role="status" className="mb-2 text-sm text-muted">{shown.length ? c.shown(shown.length, data.patients.length) : c.noPatientMatch}</p>
                <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule empty:hidden">
                  {shown.slice(0, view.count).map((p) => (
                    <li key={p._id} className="flex items-center gap-1 pe-2">
                      <button className="patient-row" onClick={() => open(p)}>
                        <span className="min-w-0"><span className="block truncate font-bold text-ink"><bdi>{p.name}</bdi></span><bdi dir="ltr" className="block truncate text-sm text-muted">{p.email}</bdi></span>
                        <span className="text-sm"><span className="text-muted">{c.lastSeen}: </span>{p.lastActivity ? onDay(p.lastActivity, locale) : c.never}</span>
                        <span className="text-sm">{p.paused ? c.pausedChip : p.exercises ? c.exercises(p.exercises) : c.noProgram}{!p.paused && p.next && <span className="block text-muted">{c.nextOn}: {longDay(p.next, locale)}</span>}</span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {p.open > 0 && <span className="pill-wait text-xs">{c.openItems(p.open)}{p.reasons[0] && `: ${c.reasonShort[p.reasons[0]]}`}</span>}
                          {p.unread > 0 && <span className="chip text-xs"><MessageSquareText aria-hidden className="me-1 inline h-3.5 w-3.5" />{c.unread(p.unread)}</span>}
                        </span>
                      </button>
                      <details className="row-menu"><summary aria-label={`${c.actions}: ${p.name}`}><Ellipsis aria-hidden className="h-5 w-5" /></summary>
                        <ul><li><button className="side-link" data-tour="edit-exercises" onClick={() => open(p, 'edit')}>{p.exercises ? c.editProgram : c.createProgram}</button></li><li><button className="side-link text-danger" onClick={() => remove(p)}>{t.removePatient}</button></li></ul>
                      </details>
                    </li>
                  ))}
                </ul>
                {shown.length > view.count && <button className="btn-secondary mt-4" onClick={() => set({ count: view.count + STEP })}>{c.more} ({c.shown(view.count, shown.length)})</button>}
              </>
            )}
      </section>
      {!demo && <DemoCta />}
      {confirmDialog}
    </div>
  )
}
