// =============================================================================
// PatientWorkspace.jsx — one patient: overview, program, timeline, results,
// messages and private notes. The section is in the address (?section=…); so are
// the full-page steps "edit" (program editor) and "print-program" / "print-report".
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'react-hot-toast'
import { ArrowLeft, CalendarOff, History, LoaderCircle, Lock, MessageSquareText, Pencil, Printer, Save, Scale, Trash2 } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { loadCatalog } from '../../pose/catalog'
import { sessionStats } from '../../pose/sessionStats'
import { exerciseName } from '../../care/names'
import { changeText, longDay, mediumDay, onDay, scheduleText, when } from '../../care/text'
import MessageThread from '../../care/MessageThread'
import SessionResult, { EndedChip, Fact, RecordedLine, SessionReport } from '../../care/SessionResult'
import TrendChart from '../../care/TrendChart'
import WeekStrip from '../../care/WeekStrip'
import { StopWhen } from '../../care/ExerciseInfo'
import { exerciseKey, isPausedOn, versionOn, weekView } from '../../shared/schedule.js'
import useConfirm from '../../components/useConfirm'
import { Menu, More } from '../../components/More'
import ProgramEditor from './ProgramEditor'
import { ReviewList, useReviewAct } from './ReviewInbox'
import { PrintProgram, PrintReport } from './PrintViews'
import { choiceOf } from '../../shared/motion.js'

const TABS = ['overview', 'program', 'results', 'messages']
const REST = ['timeline', 'notes'] // under "More"

export default function PatientWorkspace({ id, section, go }) {
  const { logout } = useAuth()
  const { t, tr } = useLang()
  const c = t.care
  const [params, setParams] = useSearchParams()
  const [w, setW] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api(`/physio/patients/${id}/workspace`)
      setW(d)
      setError('')
      return d
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [id, logout])
  useEffect(() => { load(); loadCatalog().then(setCatalog).catch((e) => setError(e.message)) }, [load])

  const act = useReviewAct(useCallback((item) => setW((x) => ({ ...x, review: x.review.map((r) => (r._id === item._id ? item : r)) })), []))
  const to = (s, extra = {}) => { setParams({ patient: id, ...(s === 'overview' ? {} : { section: s }), ...extra }); window.scrollTo({ top: 0, behavior: 'instant' }) }

  if (!w || !catalog) {
    return error
      ? <div className="flex flex-col gap-4"><button className="btn-ghost self-start" onClick={() => go('patients')}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {c.allPatients}</button><div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={() => { load(); loadCatalog().then(setCatalog).catch(() => {}) }}>{c.retry}</button></div></div>
      : <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />
  }
  if (section === 'edit') return <ProgramEditor workspace={w} catalog={catalog} reload={load} onClose={() => to('program')} onPublished={() => { load(); to('program') }} />
  if (section === 'print-program') return <PrintProgram workspace={w} catalog={catalog} onClose={() => to('program')} />
  if (section === 'print-report') return <PrintReport workspace={w} catalog={catalog} onClose={() => to('results')} />

  const tab = [...TABS, ...REST].includes(section) ? section : 'overview'
  const unread = w.messages.filter((m) => m.from === 'patient' && !m.seenAt).length
  const shared = { w, setW, catalog, load, to, act }
  const Section = { overview: Overview, program: Program, timeline: Timeline, results: Results, messages: Messages, notes: Notes }[tab]
  return (
    <div className="flex flex-col gap-6">
      <div>
        <button className="btn-ghost -ms-3" onClick={() => go('patients')}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {c.allPatients}</button>
        <h2 className="mt-1 text-2xl font-semibold sm:text-3xl"><bdi>{w.patient.name}</bdi></h2>
        <p className="text-sm text-muted"><bdi dir="ltr">{w.patient.email}</bdi></p>
      </div>
      <nav aria-label={w.patient.name} className="sub-nav"><ul>{TABS.map((k) => (
        <li key={k}><button aria-current={tab === k ? 'page' : undefined} onClick={() => to(k)}>{c.tabs[k]}{k === 'messages' && unread > 0 && <span className="nav-badge">{unread}</span>}</button></li>
      ))}</ul><Menu text={REST.includes(tab) ? c.tabs[tab] : c.navMore} label={REST.includes(tab) ? c.tabs[tab] : c.navMore} current={REST.includes(tab)} items={REST.map((k) => ({ label: c.tabs[k], Icon: k === 'notes' ? Lock : History, onClick: () => to(k) }))} /></nav>
      <Section key={tab} {...shared} focus={params.get('session')} />
    </div>
  )
}

function Overview({ w, catalog, to, act, setW, load }) {
  const { t, lang, locale } = useLang()
  const c = t.care
  const [pausing, setPausing] = useState(false)
  const now = Date.now()
  const week = w.sessions.filter((s) => now - new Date(s.performedAt) <= 7 * 864e5)
  // The highest report of the last 7 days stays visible next to a calmer, later one
  const worst = week.filter((s) => s.painScore != null).sort((a, b) => b.painScore - a.painScore)[0]
  const last = w.sessions[0]
  const open = w.review.filter((r) => r.status !== 'handled')
  const at = (s) => <span>{exerciseName(s, { t, lang, catalog })}, {when(s.performedAt, locale)}</span>
  const latest = w.programs.at(-1)
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Fact label={c.latest} value={last ? onDay(last.performedAt, locale) : '–'} note={last ? at(last) : c.never} />
        <Fact label={c.highestPain(7)} value={worst ? `${worst.painScore}/10` : '–'} note={worst ? at(worst) : c.noPain} />
        <Fact label={c.program} value={latest?.exercises.length ? (latest.version ? c.versionN(latest.version) : c.exercises(latest.exercises.length)) : '–'} note={latest?.exercises.length ? (latest.version ? (w.planSeen >= latest.version ? c.seenByPatient : c.notSeenYet) : c.legacy) : c.noneYet} />
      </dl>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => to('edit')} data-tour="edit-exercises"><Pencil aria-hidden /> {latest?.exercises.length ? c.editProgram : c.createProgram}</button>
        <Menu text={c.navMore} label={c.actions} items={[{ label: c.writeTo(w.patient.name), Icon: MessageSquareText, onClick: () => to('messages') }, (canPause(w) && { label: c.pauseGo, Icon: CalendarOff, onClick: () => setPausing(true) })]} />
        <PauseControl w={w} setW={setW} load={load} open={pausing} setOpen={setPausing} />
      </div>
      <section><h2 className="section-title">{c.reviewTitle}</h2>
        {open.length === 0 ? <p className="text-sm text-muted">{c.reviewEmpty}</p>
          : <ReviewList items={open} catalog={catalog} onAct={act} onReply={(x) => to('messages', x.session ? { session: x.session._id } : {})} onOpen={(x) => to('results', x.session ? { session: x.session._id } : {})} onAmend={() => to('edit')} />}
      </section>
      {latest?.exercises.length > 0 && <section className="card p-5"><h2 className="mb-1 text-xl font-semibold">{c.week}</h2><WeekStrip week={weekView({ ...w, tz: w.timeZone })} today={w.today} explain={false} /></section>}
    </div>
  )
}

const pausedOn = (w) => isPausedOn(w.pauses, w.today) && w.pauses.find((p) => p.from <= w.today && (!p.until || w.today <= p.until))
const canPause = (w) => Boolean(w.programs.at(-1)?.exercises.length) && !pausedOn(w)

// A running break always shows; the form for a new one opens from "More"
function PauseControl({ w, setW, load, open, setOpen }) {
  const { t, tr, locale } = useLang()
  const c = t.care
  const [from, setFrom] = useState(w.today)
  const [until, setUntil] = useState('')
  const [busy, setBusy] = useState(false)
  const now = pausedOn(w)
  const send = async (method, body) => {
    setBusy(true)
    try {
      const { pauses } = await api(`/physio/patients/${w.patient._id}/pause`, { method, body })
      setW((x) => ({ ...x, pauses }))
      setOpen(false)
      load()
    } catch (e) { toast.error(tr(e.message)) } finally { setBusy(false) }
  }
  if (!w.programs.at(-1)?.exercises.length) return null
  if (now) return <span className="notice flex-wrap items-center"><CalendarOff aria-hidden /> {c.pausedNow(now.until && mediumDay(now.until, locale))}<button className="btn-secondary" disabled={busy} onClick={() => send('DELETE')}>{c.resumeGo}</button></span>
  return (
    <>
      {open && (
        <form className="card flex basis-full flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); send('POST', { from, until: until || null }) }}>
          <p className="basis-full font-semibold text-ink">{c.pauseTitle} <span className="block text-sm font-normal text-muted">{c.pauseText}</span></p>
          <label className="field-label text-ink">{c.pauseFrom}<input type="date" className="field-sm" required autoFocus min={w.today} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field-label text-ink">{c.pauseUntil}<input type="date" className="field-sm" min={from} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
          <button className="btn-primary" disabled={busy}>{c.pauseGo}</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t.cancel}</button>
        </form>
      )}
    </>
  )
}

function Program({ w, catalog, to, setW, load }) {
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const ctx = { t, lang, locale, catalog }
  const [name, setName] = useState(null) // saving as a template
  const [pausing, setPausing] = useState(false)
  const now = versionOn(w.programs, w.today)
  const latest = w.programs.at(-1)
  const saveTemplate = async (e) => {
    e.preventDefault()
    try {
      const plain = ({ exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, sets, restSec, instructions, stopCriteria, allowSelfReport, recognition }) => ({ exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, sets, restSec, instructions, stopCriteria, allowSelfReport, recognition })
      await api('/physio/templates', { method: 'POST', body: { name, exercises: latest.exercises.map(plain), schedule: { ...latest.schedule, endDate: undefined } } })
      toast.success(c.ed.templateSaved)
      setName(null)
    } catch (x) { toast.error(tr(x.message)) }
  }
  const card = (p) => (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{p.version ? c.versionN(p.version) : c.legacy}{p.effectiveFrom && ` · ${c.print.valid} ${longDay(p.effectiveFrom, locale)}`} · {scheduleText(p.schedule, ctx)}{p.version > 0 && ` · ${w.planSeen >= p.version ? c.seenByPatient : c.notSeenYet}`}</p>
      <ol className="flex flex-col gap-3">{p.exercises.map((a, i) => (
        <li key={exerciseKey(a)} className="card flex flex-col gap-2 p-4"><p className="font-bold text-ink"><bdi>{i + 1}. {exerciseName(a, ctx)} · {t[choiceOf(a)]}</bdi></p>
          <p className="text-sm">{c.dose(a.sets ?? 1, a.reps)}{a.restSec > 0 && ` · ${c.rest(a.restSec)}`} · <bdi>{c.fromTo(a.startAngle, a.targetAngle)}</bdi> · {c.ed.safe} <bdi dir="ltr">{a.permittedMin}°–{a.permittedMax}°</bdi>{a.allowSelfReport && ` · ${c.ed.selfReport}`}</p>
          {a.instructions && <p className="text-sm"><b>{c.instructions}:</b> <bdi>{a.instructions}</bdi></p>}<StopWhen item={a} /></li>
      ))}</ol>
    </div>
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => to('edit')} data-tour="edit-exercises"><Pencil aria-hidden /> {latest?.exercises.length ? c.editProgram : c.createProgram}</button>
        {latest?.exercises.length > 0 && <Menu text={c.navMore} label={c.actions} items={[
          { label: c.print.program, Icon: Printer, onClick: () => to('print-program') },
          { label: c.ed.saveTemplate, Icon: Save, onClick: () => setName('') },
          (canPause(w) && { label: c.pauseGo, Icon: CalendarOff, onClick: () => setPausing(true) }),
        ]} />}
        <PauseControl w={w} setW={setW} load={load} open={pausing} setOpen={setPausing} />
      </div>
      {name !== null && <form onSubmit={saveTemplate} className="card flex flex-wrap items-end gap-3 p-4"><label className="field-label min-w-0 flex-1 text-ink">{c.ed.templateName}<input className="field-sm" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} dir="auto" autoFocus /></label><button className="btn-primary">{c.save}</button><button type="button" className="btn-ghost" onClick={() => setName(null)}>{t.cancel}</button></form>}
      {!latest?.exercises.length ? <p className="card border-dashed px-5 py-8 text-center text-muted">{c.noneYet}</p> : (
        <>
          {now && <section><h2 className="section-title mb-1">{c.currentProgram}</h2>{card(now)}</section>}
          {latest !== now && <section><h2 className="section-title mb-1">{c.startsOn(longDay(latest.effectiveFrom, locale))}</h2>{card(latest)}</section>}
        </>
      )}
      {w.programs.some((p) => p.version) && (
        <More label={c.versions} hint={w.programs.length}>
          <ul className="flex flex-col gap-2">{[...w.programs].reverse().map((p) => (
            <li key={p.version} className="card p-4"><details><summary>{p.version ? c.versionN(p.version) : c.legacy}{p.publishedAt && ` · ${when(p.publishedAt, locale)}`}{p.publishedByName && <> · <bdi>{p.publishedByName}</bdi></>}</summary>
              {p.changes?.length > 0 && <ul className="mt-2 list-disc ps-5 text-sm">{p.changes.map((x, i) => <li key={i}>{changeText(x, ctx)}</li>)}</ul>}
              <div className="mt-3">{card(p)}</div></details></li>
          ))}</ul>
        </More>
      )}
    </div>
  )
}

function Timeline({ w, catalog, to }) {
  const { t, lang, locale } = useLang()
  const c = t.care
  const [count, setCount] = useState(30)
  const events = useMemo(() => [
    ...w.programs.filter((p) => p.version).map((p) => ({ at: p.publishedAt, title: c.tl.program(p.version), go: () => to('program') })),
    ...w.sessions.map((s) => ({ at: s.performedAt, title: `${c.tl.session}: ${exerciseName(s, { t, lang, catalog })} (${t[choiceOf(s)]})`, s, go: () => to('results', { session: s._id }) })),
    ...w.skips.map((x) => ({ at: x.at, title: c.tl.skip, text: x.barrier && c.barriers[x.barrier] })),
    ...w.messages.map((m) => ({ at: m.sentAt, title: m.from === 'patient' ? c.tl.messageIn : c.tl.messageOut, text: m.text, go: () => to('messages') })),
    ...w.review.flatMap((r) => (r.history ?? []).map((h) => ({ at: h.at, title: `${c.tl.review}: ${h.byName ? `${h.byName} ` : ''}${c.did[h.action] ?? h.action}`, text: r.reasons.map((x) => c.reasonShort[x]).join(', ') }))),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)), [w, c, t, lang, catalog, to])
  if (!events.length) return <p className="card border-dashed px-5 py-8 text-center text-muted">{c.tlEmpty}</p>
  return (
    <>
      <ol className="border-s-2 border-rule ps-5">{events.slice(0, count).map((e, i) => (
        <li key={i} className="relative pb-5 before:absolute before:-start-[1.72rem] before:top-1.5 before:h-3 before:w-3 before:rounded-full before:bg-accent before:ring-4 before:ring-white">
          <time dateTime={e.at} className="text-sm text-muted">{when(e.at, locale)}</time>
          <p className="font-semibold text-ink">{e.go ? <button className="link text-start" onClick={e.go}><bdi>{e.title}</bdi></button> : <bdi>{e.title}</bdi>}</p>
          {e.s && <p className="flex flex-wrap gap-2 text-sm"><RecordedLine session={e.s} /> <EndedChip session={e.s} />{e.s.painScore != null && <span className={e.s.painScore >= 7 ? 'font-semibold text-danger' : ''}>{c.painReported(e.s.painScore)}</span>}</p>}
          {e.text && <p className="line-clamp-2 text-sm"><bdi>{e.text}</bdi></p>}
        </li>
      ))}</ol>
      {events.length > count && <button className="btn-secondary self-start" onClick={() => setCount(count + 30)}>{c.loadOlder}</button>}
    </>
  )
}

function Results({ w, setW, catalog, to, focus }) {
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const nameOf = useCallback((s) => exerciseName(s, { t, lang, catalog }), [t, lang, catalog])
  const [busy, setBusy] = useState(false)
  const target = useRef(null)
  useEffect(() => { target.current?.scrollIntoView({ block: 'start' }) }, [focus])
  const pairs = [...new Map(w.sessions.map((s) => [exerciseKey(s), s])).entries()]
  const [key, setKey] = useState(() => { const s = w.sessions.find((x) => x._id === focus); return s ? exerciseKey(s) : '' })
  const list = w.sessions.filter((s) => !key || exerciseKey(s) === key)
  const older = async () => {
    setBusy(true)
    try {
      const d = await api(`/physio/patients/${w.patient._id}/results?before=${encodeURIComponent(w.sessions.at(-1).performedAt)}`)
      setW((x) => ({ ...x, sessions: [...x.sessions, ...d.sessions.filter((s) => !x.sessions.some((y) => y._id === s._id))], more: d.more }))
    } catch (e) { toast.error(tr(e.message)) } finally { setBusy(false) }
  }
  if (!w.sessions.length) return <p className="card border-dashed px-5 py-8 text-center text-muted">{c.never}</p>
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="field-label min-w-0 max-w-md flex-1 text-ink">{c.filterExercise}<select className="field-sm" value={key} onChange={(e) => setKey(e.target.value)}><option value="">{c.all}</option>{pairs.map(([k, s]) => <option key={k} value={k}>{nameOf(s)} · {t[choiceOf(s)]}</option>)}</select></label>
        <button className="btn-secondary" onClick={() => to('print-report')}><Printer aria-hidden /> {c.print.report}</button>
      </div>
      {key && <TrendChart sessions={list} name={nameOf(list[0])} />}
      <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">{list.map((s) => (
        <li key={s._id} ref={s._id === focus ? target : undefined} className="scroll-mt-24 px-4 py-3 sm:px-5">
          <details open={s._id === focus}>
            <summary className="!flex items-start gap-2 text-ink"><span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3"><bdi className="font-semibold">{nameOf(s)} · {t[choiceOf(s)]}</bdi><time dateTime={s.performedAt} className="text-sm font-normal text-muted">{when(s.performedAt, locale)}</time></span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-normal text-body"><RecordedLine session={s} /> <EndedChip session={s} />{s.painScore != null && <span className={s.painScore >= 7 ? 'font-semibold text-danger' : ''}>{c.painReported(s.painScore)}</span>}{s.incident && <span className="font-semibold text-danger">{c.reasonShort.incident}</span>}</span>
            </span></summary>
            <div className="flex flex-col gap-4 pb-2 pt-4"><SessionReport session={s} /><SessionResult session={s} /><Compare session={s} all={w.sessions} />
              <button className="btn-ghost -ms-2 self-start px-3" onClick={() => to('messages', { session: s._id })}><MessageSquareText aria-hidden /> {c.reply}</button></div>
          </details>
        </li>
      ))}</ul>
      <p className="text-xs leading-relaxed text-muted"><b>{t.measurement}</b> {t.measurementNote}</p>
      {w.more && <button className="btn-secondary self-start" disabled={busy} onClick={older}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.loadOlder}</button>}
    </div>
  )
}

// Two sessions of the same exercise and side, next to each other
function Compare({ session: a, all }) {
  const { t, locale } = useLang()
  const c = t.care
  const others = all.filter((s) => s._id !== a._id && exerciseKey(s) === exerciseKey(a) && s.source !== 'self_report' && sessionStats(s).total > 0)
  const [id, setId] = useState('')
  if (a.source === 'self_report' || !sessionStats(a).total) return null
  if (!others.length) return <p className="text-sm text-muted">{c.compareNone}</p>
  const b = others.find((s) => s._id === id)
  const col = (s) => { const x = sessionStats(s); return [onDay(s.performedAt, locale), `${x.total} / ${x.planned ?? '–'}`, x.good, x.bestAngle == null ? '–' : `${x.bestAngle}°`, x.averageAngle == null ? '–' : `${x.averageAngle}°`, `${s.plan.startAngle}° → ${s.plan.targetAngle}°`, s.painScore == null ? c.noAnswer : `${s.painScore}/10`] }
  const plan = (s) => [s.plan.startAngle, s.plan.targetAngle, s.plan.reps, s.plan.sets ?? 1, s.method ?? ''].join()
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-paper p-4">
      <label className="field-label max-w-xs text-ink"><span className="flex items-center gap-1.5"><Scale aria-hidden className="h-4 w-4" /> {c.compareWith}</span><select className="field-sm" value={id} onChange={(e) => setId(e.target.value)}><option value="">–</option>{others.map((s) => <option key={s._id} value={s._id}>{when(s.performedAt, locale)}</option>)}</select></label>
      {b && (
        <>
          {plan(a) !== plan(b) && <p className="text-sm font-medium text-amber-ink">{c.compareChanged}</p>}
          <div className="overflow-x-auto"><table className="data-table bg-white"><tbody>{[c.thDate, c.thReps, c.thReached, c.thBest, c.average, `${c.ed.movement}`, c.pain].map((h, i) => <tr key={h}><th scope="row">{h}</th><td>{col(a)[i]}</td><td>{col(b)[i]}</td></tr>)}</tbody></table></div>
        </>
      )}
    </div>
  )
}

function Messages({ w, setW, catalog, focus }) {
  const { user } = useAuth()
  const { t } = useLang()
  const c = t.care
  const unread = w.messages.some((m) => m.from === 'patient' && !m.seenAt)
  const upTo = w.messages.at(-1)?.sentAt // only what is on the screen
  const id = w.patient._id
  useEffect(() => {
    if (!unread) return
    api(`/physio/patients/${id}/messages/seen`, { method: 'PUT', body: { upTo } }).then(() => setW((x) => ({ ...x, messages: x.messages.map((m) => (m.from === 'patient' ? { ...m, seenAt: m.seenAt ?? new Date().toISOString() } : m)) }))).catch(() => {})
  }, [unread, upTo, id, setW])
  const send = async (body) => {
    const { message } = await api(`/physio/patients/${id}/messages`, { method: 'POST', body })
    setW((x) => ({ ...x, messages: [...x.messages.filter((m) => m._id !== message._id), message] }))
  }
  return (
    <div className="max-w-3xl"><MessageThread me="physio" messages={w.messages} other={w.patient.name} canSend onSend={send} draftKey={`draft:${user._id}:${id}`} sessions={w.sessions} about={focus} catalog={catalog} quick footer={<p className="text-sm font-medium text-info">{c.visibleToPatient}</p>} /></div>
  )
}

function Notes({ w, setW }) {
  const { t, tr, locale } = useLang()
  const c = t.care
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(null) // { _id, text }
  const [busy, setBusy] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const run = async (fn) => { setBusy(true); try { await fn() } catch (e) { toast.error(tr(e.message)) } finally { setBusy(false) } }
  const add = (e) => { e.preventDefault(); run(async () => { const { note } = await api(`/physio/patients/${w.patient._id}/notes`, { method: 'POST', body: { text } }); setW((x) => ({ ...x, notes: [note, ...x.notes] })); setText('') }) }
  const save = (e) => { e.preventDefault(); run(async () => { const { note } = await api(`/physio/notes/${editing._id}`, { method: 'PUT', body: { text: editing.text } }); setW((x) => ({ ...x, notes: x.notes.map((n) => (n._id === note._id ? note : n)) })); setEditing(null) }) }
  const remove = async (n) => {
    if (!await confirm({ title: c.noteDelete, message: c.noteDeleteText, confirmLabel: c.remove })) return
    run(async () => { await api(`/physio/notes/${n._id}`, { method: 'DELETE' }); setW((x) => ({ ...x, notes: x.notes.filter((y) => y._id !== n._id) })) })
  }
  return (
    <div className="flex max-w-3xl flex-col gap-4 rounded-3xl border-2 border-dashed border-ink/30 bg-paper p-4 sm:p-6">
      <p className="flex items-start gap-2 font-semibold text-ink"><Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /> {c.notesIntro}</p>
      <form onSubmit={add} className="flex flex-col gap-3"><label className="field-label text-ink">{c.noteAdd}<textarea className="field min-h-[5rem]" required maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} dir="auto" /></label><button className="btn-dark self-start" disabled={busy || !text.trim()}>{c.noteAdd}</button></form>
      <ul className="flex flex-col gap-3">{w.notes.map((n) => (
        <li key={n._id} className="card p-4">
          {editing?._id === n._id ? <form onSubmit={save} className="flex flex-col gap-2"><textarea aria-label={c.edit} className="field min-h-[5rem]" required maxLength={2000} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} dir="auto" autoFocus /><div className="flex gap-2"><button className="btn-primary" disabled={busy}>{c.save}</button><button type="button" className="btn-secondary" onClick={() => setEditing(null)}>{t.cancel}</button></div></form> : (
            <><p className="whitespace-pre-line break-words"><bdi>{n.text}</bdi></p><div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted"><span className="me-auto">{when(n.createdAt, locale)}</span><button className="btn-ghost" onClick={() => setEditing({ _id: n._id, text: n.text })}><Pencil aria-hidden /> {c.edit}</button><button className="btn-danger" onClick={() => remove(n)}><Trash2 aria-hidden /> {c.remove}</button></div></>
          )}
        </li>
      ))}</ul>
      {confirmDialog}
    </div>
  )
}
