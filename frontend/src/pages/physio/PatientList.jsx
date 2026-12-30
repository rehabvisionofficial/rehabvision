// =============================================================================
// PatientList.jsx — the physio's first page: what is waiting, the way to invite
// someone, and all patients with search. Filters, order and more columns open under
// "Filter and sort". Coming back from a
// patient finds the list as it was (search, filter, length, scroll), kept in memory
// only: names never go into the address.
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ChevronRight, MessageSquareText, Pencil, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { atTime, longDay, onDay } from '../../care/text'
import DemoCta from '../../demo/DemoCta'
import useConfirm from '../../components/useConfirm'
import { Menu, More } from '../../components/More'
import InvitePanel from './InvitePanel'
import { FILTERS, SORTS, patientsShown } from './patientFilter'

const STEP = 20
const START = { query: '', filter: 'all', sort: 'review', details: false, count: STEP, scroll: 0 }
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

  const reviews = data?.counts.reviews
  // Two patients with the same name: their email tells them apart
  const twins = useMemo(() => { const n = (data?.patients ?? []).map((p) => p.name.trim().toLowerCase()); return new Set(n.filter((x, i) => n.indexOf(x) !== i)) }, [data])
  // What is set under "Filter and sort" stays readable while it is closed
  const inUse = [view.filter !== 'all' && c.filter[view.filter], view.sort !== 'review' && c.sort[view.sort]].filter(Boolean).join(' · ')
  const showInvite = canInvite && (inviting || data?.patients.length === 0)

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold sm:text-3xl">{c.patients}</h2>
        {canInvite && <button className="btn-primary" aria-expanded={showInvite} onClick={() => setInviting(!inviting)} data-tour="invite"><UserPlus aria-hidden /> {c.invite}</button>}
      </div>
      {showInvite && <InvitePanel />}
      {error && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{data ? c.stale(atTime(data.at, locale)) : c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div>}

      <section aria-label={c.glance} data-tour="flags">
        {data ? (
          <button className={`card card-hover flex w-full items-center gap-4 p-4 text-start ${reviews ? 'ring-2 ring-accent' : ''}`} onClick={() => go('review')}>
            <span className="text-3xl font-bold tabular-nums text-ink">{reviews}</span><span className="flex-1 font-semibold text-ink">{c.mReviews}</span><ChevronRight aria-hidden className="h-5 w-5 text-muted rtl:-scale-x-100" />
          </button>
        ) : !error && <div className="skeleton h-20" aria-busy="true" aria-label={t.loading} />}
      </section>

      <section id="patients" data-tour="patients" className="scroll-mt-24">
        <label className="field-label max-w-md text-ink">{t.searchPatients}
          <span className="relative block"><Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input className="field-sm w-full ps-9" type="search" value={view.query} onChange={(e) => set({ query: e.target.value })} /></span>
        </label>
        <More className="mb-2" label={c.simple.list} hint={inUse}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="field-label min-w-0 flex-1 text-ink sm:flex-none">{c.show}<select className="field-sm" value={view.filter} onChange={(e) => set({ filter: e.target.value })}>{FILTERS.map((k) => <option key={k} value={k}>{c.filter[k]}</option>)}</select></label>
          <label className="field-label min-w-0 flex-1 text-ink sm:flex-none">{c.sortBy}<select className="field-sm" value={view.sort} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map((k) => <option key={k} value={k}>{c.sort[k]}</option>)}</select></label>
          <button className="btn-ghost px-3" onClick={load} disabled={busy}><RefreshCw aria-hidden className={busy ? 'animate-spin' : ''} /> {t.refreshList}</button>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 text-sm font-medium text-ink"><input type="checkbox" checked={view.details} onChange={(e) => set({ details: e.target.checked })} /> {c.open}</label>
          {data && <p className="text-sm text-muted">{c.mSessions(data.counts.days)}: <b className="tabular-nums text-ink">{data.counts.recentSessions}</b></p>}
        </div>
        </More>
        {!data ? !error && <div className="skeleton h-40" aria-busy="true" aria-label={t.loadingPatients} />
          : data.patients.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{c.noPatients}</p>
            : (
              <>
                <p role="status" className="mb-2 text-sm text-muted">{shown.length ? c.shown(shown.length, data.patients.length) : c.noPatientMatch}</p>
                <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule empty:hidden">
                  {shown.slice(0, view.count).map((p) => (
                    <li key={p._id} className="flex items-center gap-1 pe-2">
                      <button className={`patient-row ${view.details ? '' : 'patient-row-short'}`} onClick={() => open(p)}>
                        <span className="min-w-0"><span className="block truncate font-bold text-ink"><bdi>{p.name}</bdi></span>{(view.details || twins.has(p.name.trim().toLowerCase())) && <bdi dir="ltr" className="block truncate text-sm text-muted">{p.email}</bdi>}</span>
                        <span className="text-sm"><span className="text-muted">{c.lastSeen}: </span>{p.lastActivity ? onDay(p.lastActivity, locale) : c.never}</span>
                        {view.details && <span className="text-sm">{p.paused ? c.pausedChip : p.exercises ? c.exercises(p.exercises) : c.noProgram}{!p.paused && p.next && <span className="block text-muted">{c.nextOn}: {longDay(p.next, locale)}</span>}</span>}
                        <span className="flex flex-wrap items-center gap-1.5">
                          {p.open > 0 && <span className="pill-wait text-xs">{c.openItems(p.open)}{p.reasons[0] && `: ${c.reasonShort[p.reasons[0]]}`}</span>}
                          {p.unread > 0 && <span className="chip text-xs"><MessageSquareText aria-hidden className="me-1 inline h-3.5 w-3.5" />{c.unread(p.unread)}</span>}
                          {!view.details && (p.paused ? <span className="chip text-xs">{c.pausedChip}</span> : !p.exercises && <span className="chip text-xs">{c.noProgram}</span>)}
                        </span>
                      </button>
                      <Menu label={`${c.actions}: ${p.name}`} items={[
                        { label: p.exercises ? c.editProgram : c.createProgram, Icon: Pencil, onClick: () => open(p, 'edit'), 'data-tour': 'edit-exercises' },
                        { label: t.removePatient, Icon: Trash2, onClick: () => remove(p), danger: true },
                      ]} />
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
