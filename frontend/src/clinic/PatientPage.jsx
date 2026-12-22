// =============================================================================
// PatientPage.jsx — one patient: overview, program, results, messages, timeline
// and private notes. The name stays in sight on every page, so nobody edits the
// wrong person. One request loads it all except the notes, which are asked for
// only on their own page.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ArrowLeft, CalendarDays, ChartNoAxesColumn, Ellipsis, LayoutDashboard, Lock, MessagesSquare, Pause, Play, Printer, ScrollText, UserMinus } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { loadCatalog } from '../pose/catalog'
import Tabs from '../components/Tabs'
import useConfirm from '../components/useConfirm'
import { useLang } from '../i18n/AppLanguage'
import SessionDetail from '../program/SessionDetail'
import Thread from '../program/Thread'
import Week from '../program/Week'
import { fmtDay, fmtWhen, sessionFacts } from '../program/format'
import { addDays } from '../program/schedule'
import Notes from './Notes'
import PrintSheet from './PrintSheet'
import Program from './Program'
import Results from './Results'
import ReviewItem from './ReviewItem'
import Timeline from './Timeline'
import { StatePill, useNames, useQuery } from './shared'

const VIEWS = { overview: LayoutDashboard, program: CalendarDays, results: ChartNoAxesColumn, messages: MessagesSquare, timeline: ScrollText, notes: Lock }
const LEAVE = { patient: null, view: null, edit: null, session: null, print: null }

function PauseForm({ data, onDone, onCancel }) {
  const { t, tr } = useLang()
  const c = t.clinic
  const [until, setUntil] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try { await api(`/physio/patients/${data.patient._id}/pause`, { method: 'PUT', body: { until: until || null } }); toast.success(c.pausedDone); onDone() } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <form onSubmit={save} className="panel flex flex-col gap-3">
      <h3 className="text-lg font-semibold">{c.pause}</h3>
      <p className="text-sm">{c.pauseHelp}</p>
      <label className="field-label max-w-xs text-ink">{c.pauseUntil}<input type="date" className="field" min={addDays(data.today.date, 1)} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy}>{c.pause}</button><button type="button" className="btn-ghost" onClick={onCancel}>{t.cancel}</button></div>
    </form>
  )
}

function Overview({ data, nameOf, reload, show }) {
  const { t, locale } = useLang()
  const c = t.clinic
  const open = data.review.filter((i) => !i.resolved)
  const latest = data.sessions.find((s) => s.outcome !== 'skipped')
  const since = Date.now() - 7 * 86400000
  const pain = data.sessions.filter((s) => s.painScore != null && new Date(s.performedAt) >= since).reduce((a, s) => (!a || s.painScore > a.painScore ? s : a), null)
  const line = (s) => <><bdi>{nameOf(s)}</bdi> · {t[s.side]} · {fmtWhen(s.performedAt, locale)}</>
  return (
    <div className="flex flex-col gap-8">
      {open.length > 0 && (
        <section aria-labelledby="open-title"><h3 id="open-title" className="section-title">{c.openItems}</h3>
          <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">{open.map((i) => <ReviewItem key={i.ref} item={i} nameOf={nameOf} withPatient={false} onChanged={reload} show={show} />)}</ul>
        </section>
      )}
      <section aria-labelledby="week-title"><h3 id="week-title" className="section-title">{t.care.weekTitle}</h3>
        <Week week={data.week} next={data.next} forPhysio />
        <p className="mt-2 text-xs text-muted">{c.zoneNote(data.timeZone)}</p>
      </section>
      {/* two separate facts on purpose: the newest record is not the worst one */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5"><h3 className="font-semibold">{c.latest}</h3>
          {latest ? <><p className="text-ink">{line(latest)}</p><p className="text-sm">{sessionFacts(latest, t).text}{latest.painScore != null && ` · ${t.histPain(latest.painScore)}`}</p><button className="btn-secondary mt-3" onClick={() => show('results', { session: latest._id })}>{c.open}</button></> : <p className="text-sm">{c.noResults}</p>}
        </section>
        <section className="card p-5"><h3 className="font-semibold">{c.painWeek}</h3>
          {pain ? <><p className={`text-lg font-semibold ${pain.painScore >= 7 ? 'text-danger' : 'text-ink'}`}>{t.histPain(pain.painScore)}</p><p className="text-sm">{line(pain)}</p><button className="btn-secondary mt-3" onClick={() => show('results', { session: pain._id })}>{c.open}</button></> : <p className="text-sm">{c.painNone}</p>}
        </section>
      </div>
    </div>
  )
}

export default function PatientPage({ id, catalog: given }) {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.clinic
  const [q, set] = useQuery()
  const [data, setData] = useState(null)
  const [catalog, setCatalog] = useState(given)
  const [error, setError] = useState('')
  const [pausing, setPausing] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const nameOf = useNames(catalog)
  const view = VIEWS[q.get('view')] ? q.get('view') : 'overview'
  const show = (next, extra) => set({ view: next === 'overview' ? null : next, edit: null, session: null, print: null, ...extra })

  const load = useCallback(async () => {
    try { setData(await api(`/physio/patients/${id}`)); setError('') } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [id, logout])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!catalog) loadCatalog().then(setCatalog).catch((e) => setError(e.message)) }, [catalog])
  useEffect(() => { window.scrollTo(0, 0) }, [view, id])

  const back = <button className="btn-ghost -ms-3 self-start" onClick={() => set(LEAVE)}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {c.allPatients}</button>
  if (!data) return <div className="flex flex-col gap-4">{back}{error ? <p role="alert" className="alert-error">{tr(error)}</p> : <div className="skeleton h-64" aria-label={t.loading} />}</div>

  const { patient } = data
  if (q.get('print')) return <PrintSheet data={data} kind={q.get('print') === 'progress' ? 'progress' : 'program'} catalog={catalog} nameOf={nameOf} physioName={user.name} onClose={() => set({ print: null })} />

  const paused = data.today.state === 'paused'
  const resume = async () => { try { await api(`/physio/patients/${id}/pause`, { method: 'DELETE' }); toast.success(c.resumedDone); load() } catch (e) { toast.error(tr(e.message)) } }
  const remove = async () => {
    if (!await confirm({ title: t.removePatientTitle(patient.name), message: t.removePatientMsg, confirmLabel: t.removePatient })) return
    try { await api(`/physio/patients/${id}`, { method: 'DELETE' }); set(LEAVE) } catch (e) { toast.error(tr(e.message)) }
  }
  const menu = (e, run) => { e.currentTarget.closest('details').open = false; run() }
  const aboutSession = data.sessions.find((s) => s._id === q.get('session'))
  const labelOf = (sid) => { const s = data.sessions.find((x) => x._id === sid); return s ? `${nameOf(s)} · ${t[s.side]} · ${fmtWhen(s.performedAt, locale)}` : '' }
  const waiting = data.review.filter((i) => i.kind === 'question' && !i.resolved).length

  return (
    <div className="flex flex-col gap-5">
      {confirmDialog}
      {back}
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        <h2 className="min-w-0 break-words text-2xl font-semibold" dir="auto">{patient.name}</h2>
        <StatePill state={data.today.state} />
        <details className="menu relative ms-auto">
          <summary className="btn-secondary" aria-label={c.moreActions}><Ellipsis aria-hidden /></summary>
          <div className="menu-pop">
            <button onClick={(e) => menu(e, () => set({ print: 'program' }))}><Printer aria-hidden />{c.printProgram}</button>
            <button onClick={(e) => menu(e, () => set({ print: 'progress' }))}><Printer aria-hidden />{c.printProgress}</button>
            {patient.program && (paused ? <button onClick={(e) => menu(e, resume)}><Play aria-hidden />{c.resume}</button> : <button onClick={(e) => menu(e, () => setPausing(true))}><Pause aria-hidden />{c.pause}</button>)}
            <button className="text-danger" onClick={(e) => menu(e, remove)}><UserMinus aria-hidden />{t.removePatient}</button>
          </div>
        </details>
        <bdi dir="ltr" className="w-full truncate text-sm text-muted">{patient.email}</bdi>
      </div>
      <Tabs label={c.patientNav} idPrefix="pt" value={view} onChange={(v) => show(v)} prevLabel={t.tabsPrev} nextLabel={t.tabsNext}
        tabs={Object.entries(VIEWS).map(([k, Icon]) => [k, c.views[k], Icon, k === 'messages' ? waiting : 0])} />
      {error && <p role="alert" className="alert-error">{tr(error)} {c.stale}</p>}
      {paused && <p className="notice flex-wrap items-center bg-amber-tint text-amber-ink"><Pause aria-hidden /><span className="flex-1">{data.today.until ? c.pausedUntil(fmtDay(data.today.until, locale)) : c.pausedOpen}</span><button className="btn-secondary" onClick={resume}>{c.resume}</button></p>}
      {pausing && !paused && <PauseForm data={data} onDone={() => { setPausing(false); load() }} onCancel={() => setPausing(false)} />}
      <div id="pt-panel" role="tabpanel" aria-labelledby={`pt-${view}`} className="min-h-[50vh]">
        {view === 'overview' && <Overview data={data} nameOf={nameOf} reload={load} show={show} />}
        {view === 'program' && <Program data={data} catalog={catalog} nameOf={nameOf} reload={load} editing={q.get('edit') === '1'} setEditing={(on) => set({ edit: on ? '1' : null })} />}
        {view === 'results' && <Results data={data} nameOf={nameOf} reload={load} open={q.get('session')} onWrite={(s) => show('messages', { session: s._id })} />}
        {view === 'messages' && (
          <div className="flex flex-col gap-5">
            {aboutSession && <details className="card p-4"><summary>{labelOf(aboutSession._id)}</summary><div className="mt-3"><SessionDetail session={aboutSession} forPhysio /></div></details>}
            <Thread messages={data.messages} me="physio" draftKey={`msgDraft:${user._id}:${id}`} quickReplies={c.quick} previewName={patient.name} labelOf={labelOf}
              about={aboutSession && { _id: aboutSession._id, label: labelOf(aboutSession._id) }} onAbout={() => set({ session: null })}
              send={(body) => api(`/physio/patients/${id}/messages`, { method: 'POST', body })} onSent={load} />
          </div>
        )}
        {view === 'timeline' && <Timeline data={data} nameOf={nameOf} show={show} />}
        {view === 'notes' && <Notes patientId={id} />}
      </div>
    </div>
  )
}
