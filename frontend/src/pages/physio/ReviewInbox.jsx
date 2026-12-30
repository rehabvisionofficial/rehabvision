// =============================================================================
// ReviewInbox.jsx — what patients reported or asked, and missing records. An item
// stays until the physio marks it as handled; every step is noted with name and
// time. Opening something never marks it. Shown for everybody, and per patient.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { CheckCheck, Eye, FileSearch, MessageSquareText, Pencil, RotateCcw } from 'lucide-react'
import { api } from '../../api'
import { Menu, More } from '../../components/More'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { loadCatalog } from '../../pose/catalog'
import { exerciseName } from '../../care/names'
import { reasonText, when } from '../../care/text'
import { RecordedLine } from '../../care/SessionResult'
import { urgency } from '../../shared/review.js'
import { choiceOf } from '../../shared/motion.js'

const silent = (i) => i.reasons.every((r) => ['missed', 'quiet'].includes(r)) // only missing records, nothing reported

// The list: what patients reported or asked first; "nothing recorded" together in one line below
export function ReviewList({ items, ...rest }) {
  const { t } = useLang()
  const c = t.care
  const rows = (list, extra) => <ul className="flex flex-col gap-3">{list.map((i) => <ReviewItem key={i._id} item={i} {...rest} {...extra} />)}</ul>
  const missing = items.filter((i) => silent(i) && i.status !== 'handled'), told = items.filter((i) => !missing.includes(i))
  return (
    <>
      {told.length > 0 && rows(told)}
      {missing.length > 0 && <More label={`${c.reasonShort.missed} (${missing.length})`} open={!told.length}><p className="text-sm text-muted">{c.noProof}</p>{rows(missing, { explained: true })}</More>}
    </>
  )
}

export function ReviewItem({ item, onAct, onReply, onOpen, onAmend, showPatient, catalog, explained }) {
  const { t, lang, locale } = useLang()
  const c = t.care
  const [busy, setBusy] = useState(false)
  const s = item.session
  const act = async (action) => { setBusy(true); await onAct(item, action); setBusy(false) }
  const urgent = urgency(item) <= 1
  return (
    <li className={`card flex flex-col gap-3 border-s-4 p-4 sm:p-5 ${item.status === 'handled' ? 'border-s-rule' : urgent ? 'border-s-danger' : 'border-s-amber-ink'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-bold text-ink">{showPatient && <><bdi>{item.patient.name}</bdi> · </>}<time className="text-sm font-normal text-muted" dateTime={item.eventAt}>{when(item.eventAt, locale)}</time></p>
        <span className={`${item.status === 'handled' ? 'pill-ok' : item.status === 'new' ? 'pill-wait' : 'pill-quiet'} text-xs`}>{c.status[item.status]}</span>
      </div>
      <ul className="flex flex-col gap-1">{item.reasons.map((r) => <li key={r} className={`font-semibold ${['incident', 'pain'].includes(r) ? 'text-danger' : 'text-ink'}`}>{reasonText(r, item, { t, locale })}</li>)}</ul>
      {s && <p className="text-sm"><button className="link text-start" onClick={() => onOpen(item)}><bdi>{exerciseName(s, { t, lang, catalog })} · {t[choiceOf(s)]}</bdi></button> · <RecordedLine session={s} /></p>}
      {s?.incident && <p className="rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger"><bdi>{s.incident}</bdi></p>}
      {(s?.note || item.data?.text) && <p className="rounded-xl bg-info-tint px-3 py-2 text-sm"><bdi className="whitespace-pre-line">{s?.note || item.data.text}</bdi></p>}
      {!explained && (item.reasons.includes('missed') || item.reasons.includes('quiet')) && <p className="text-sm text-muted">{c.noProof}</p>}
      <div className="flex flex-wrap gap-2">
        {item.status === 'handled'
          ? <button className="btn-secondary" disabled={busy} onClick={() => act('reopen')}><RotateCcw aria-hidden /> {c.act.reopen}</button>
          : <button className="btn-primary" disabled={busy} onClick={() => act('handle')}><CheckCheck aria-hidden /> {c.act.handle}</button>}
        <button className="btn-secondary" onClick={() => onReply(item)}><MessageSquareText aria-hidden /> {c.reply}</button>
        <Menu text={c.navMore} label={`${c.actions}${item.patient?.name ? `: ${item.patient.name}` : ''}`} items={[
          { label: s ? c.openSession : c.openPatient, Icon: FileSearch, onClick: () => onOpen(item) },
          { label: c.amend, Icon: Pencil, onClick: () => onAmend(item) },
          item.status === 'new' && { label: c.act.acknowledge, Icon: Eye, disabled: busy, onClick: () => act('acknowledge') },
        ]} />
      </div>
      {item.history?.length > 0 && (
        <details className="text-sm text-muted"><summary>{c.trail}</summary><ul className="mt-1 ps-5">{item.history.map((h, i) => <li key={i}>{when(h.at, locale)}: {h.byName && <bdi>{h.byName} </bdi>}{c.did[h.action] ?? h.action}</li>)}</ul></details>
      )}
    </li>
  )
}

// One place for the three steps, used by the inbox and the patient page
export function useReviewAct(onDone) {
  const { logout } = useAuth()
  const { tr } = useLang()
  return useCallback(async (item, action) => {
    try { onDone((await api(`/physio/review/${item._id}`, { method: 'POST', body: { action } })).item) } catch (e) { if (e.status === 401) logout(); else toast.error(tr(e.message)) }
  }, [onDone, logout, tr])
}

export default function ReviewInbox({ go, onCount }) {
  const { logout } = useAuth()
  const { t, tr } = useLang()
  const c = t.care
  const [tab, setTab] = useState('open')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [catalog, setCatalog] = useState(null)
  useEffect(() => { loadCatalog().then(setCatalog).catch(() => {}) }, [])

  const load = useCallback(async () => {
    setItems(null)
    try {
      const d = await api(`/physio/review${tab === 'handled' ? '?status=handled' : ''}`)
      setItems(tab === 'open' ? [...d.items].sort((a, b) => urgency(a) - urgency(b) || new Date(b.eventAt) - new Date(a.eventAt)) : d.items)
      if (tab === 'open') onCount(d.items.length)
      setError('')
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [tab, logout, onCount])
  useEffect(() => { load() }, [load])

  const act = useReviewAct(useCallback((item) => {
    // An item that no longer belongs here leaves the list; the rest stays where it is
    setItems((list) => {
      const next = (list ?? []).flatMap((x) => (x._id !== item._id ? [x] : (item.status === 'handled') === (tab === 'handled') ? [item] : []))
      if (tab === 'open') onCount(next.length)
      return next
    })
  }, [tab, onCount]))
  const to = (section) => (item) => go('patients', { patient: item.patient._id, section, ...(item.session ? { session: item.session._id } : {}) })

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-2xl font-semibold sm:text-3xl">{c.reviewTitle}</h2>
      <div className="-mt-3"><p className="max-w-prose text-sm text-muted">{c.emergencyNote}</p>
        <More label={c.simple.about}><p className="max-w-prose text-sm text-muted">{c.reviewIntro}</p></More></div>
      <div className="flex gap-2" role="group" aria-label={c.show}>{[['open', c.reviewOpen], ['handled', c.reviewHandled]].map(([k, label]) => <button key={k} className={`choice ${tab === k ? 'choice-on' : ''}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div>
      {error && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div>}
      {items === null ? !error && <div className="skeleton h-40" aria-label={t.loading} /> : items.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-muted">{c.reviewEmpty}</p>
        : <ReviewList items={items} showPatient catalog={catalog} onAct={act} onReply={to('messages')} onOpen={(i) => to(i.session ? 'results' : 'overview')(i)} onAmend={to('edit')} />}
    </div>
  )
}
