// =============================================================================
// ReviewPanel.jsx — the review team's tools on the admin page, one tab at a
// time (tab = verification | aid | payments | free | catalog | physios):
// verify physios, decide financial aid (a second reviewer above 50% total) and
// lift aid bans, confirm Whish payments, apply free months, catalog
// suggestions, and every physio's full record (PhysioTracker).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Ban, Check, Gift, LoaderCircle, RefreshCw, ShieldOff, X } from 'lucide-react'
import { DocThumb } from '../../components/DocCapture'
import { StatusPill } from './VerificationPanel'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'
import { AID_TRACKS, MAX_TOTAL, locationAid } from '../../billing/pricing'
import PhysioTracker from './PhysioTracker'
import FeedbackInbox from './FeedbackInbox'

function Decision({ title, children }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-paper p-4">
      <h4 className="font-semibold">{title}</h4>
      {children}
    </section>
  )
}

// kind: which decision this card is for (verification | aid | payments | free)
function QueueItem({ p, kind, onDone }) {
  const { t, tr, locale } = useLang()
  const [note, setNote] = useState('')
  const [specialist, setSpecialist] = useState(false)
  const [pct, setPct] = useState(p.aid?.suggestedPct ?? 0)
  const [sponsor, setSponsor] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const send = (key, path, body) => async () => {
    setError('')
    setBusy(key)
    try {
      const res = await api(path, { method: 'POST', body })
      toast.success(res.needsSecondReviewer ? t.needsSecond : t.decisionSaved)
      await onDone()
    } catch (err) {
      setError(err.message)
      setBusy('')
    }
  }

  const btn = (key, cls, Icon, label, path, body) => (
    <button className={cls} disabled={!!busy} onClick={send(key, path, body)}>
      {busy === key ? <LoaderCircle aria-hidden className="animate-spin" /> : <Icon aria-hidden />} {label}
    </button>
  )
  const tracks = p.aid?.tracks ?? {}

  return (
    <li className="panel flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{p.name} <bdi dir="ltr" className="text-sm font-medium text-muted">{p.publicId}</bdi></h3>
          <p className="text-sm text-muted">
            <bdi dir="ltr">{p.email}</bdi>{p.phone && <>, <bdi dir="ltr">{p.phone}</bdi></>}
            {p.region && <>, {t.regions[p.region]}</>}{p.clinic && <>, {p.clinic}</>}
          </p>
        </div>
        <StatusPill status={p.verification?.status}>{t.vStatus[p.verification?.status ?? 'none']?.split(':')[0]}</StatusPill>
      </div>

      {['verification', 'aid'].includes(kind) && p.docs.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {p.docs.map((d) => (
            <li key={d._id} className="flex flex-col gap-1">
              <DocThumb doc={d} />
              <span className="text-xs text-muted">{t.docKinds[d.kind]?.[0] ?? d.kind}</span>
            </li>
          ))}
        </ul>
      )}

      {['verification', 'aid'].includes(kind) && (
        <label className="field-label">{t.noteToPhysio}
          <input className="field-sm" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}

      {kind === 'verification' && (
        <Decision title={`${t.reviewVerification}, ${t.submitted(date(p.verification.submittedAt))}`}>
          <label className="consent"><input type="checkbox" checked={specialist} onChange={(e) => setSpecialist(e.target.checked)} /><span>{t.markSpecialist}</span></label>
          <div className="flex flex-wrap gap-2">
            {btn('vok', 'btn-primary', Check, t.approve, `/admin/verification/${p._id}`, { decision: 'approve', note, specialist })}
            {btn('vno', 'btn-danger', X, t.reject, `/admin/verification/${p._id}`, { decision: 'reject', note })}
          </div>
        </Decision>
      )}

      {kind === 'aid' && (
        <Decision title={t.reviewAid}>
          {Object.keys(tracks).length > 0 && <p className="text-sm">
            <b>{t.tracksChosen}</b>{' '}
            {Object.entries(tracks).map(([k, v]) => {
              const pct = typeof v === 'string' ? AID_TRACKS[k]?.options?.[v] : AID_TRACKS[k]?.pct
              return `${k} ${t.trackTitles[k][0]}${typeof v === 'string' ? ` (${t.bandOptions[v] ?? t.warOptions[v] ?? v})` : ''}${pct ? ` +${pct}%` : ''}`
            }).join(', ')}
          </p>}
          <p className="text-sm"><b>{t.aidWhere}:</b> {t.regions[p.region] ?? '—'}{p.clinic && `, ${p.clinic}`}{locationAid(p.region) > 0 && ` +${locationAid(p.region)}%`}</p>
          <p className="text-sm text-muted">{t.suggested(p.aid.suggestedPct)}</p>
          <div className="flex flex-wrap gap-3">
            <label className="field-label">{t.aidPct}
              <input className="field-sm w-24" type="number" min="0" max={MAX_TOTAL} value={pct} onChange={(e) => setPct(e.target.value)} />
            </label>
            {tracks.E && (
              <label className="field-label">{t.sponsorPct}
                <input className="field-sm w-24" type="number" min="0" max="100" value={sponsor} onChange={(e) => setSponsor(e.target.value)} />
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {btn('aok', 'btn-primary', Check, t.approve, `/admin/aid/${p._id}`, { decision: 'approve', pct: Number(pct), sponsorPct: Number(sponsor), note })}
            {btn('ano', 'btn-secondary', X, t.reject, `/admin/aid/${p._id}`, { decision: 'reject', note })}
            {btn('afr', 'btn-danger', Ban, t.rejectFraud, `/admin/aid/${p._id}`, { decision: 'fraud', note })}
          </div>
        </Decision>
      )}

      {kind === 'payments' && (
        <Decision title={t.reviewPayment}>
          <p className="text-sm">
            {t.paymentPending(p.billing.pending.amount, p.billing.pending.reference)} ({p.billing.pending.method.toUpperCase()}, {t.forMonths(p.billing.pending.months)})
          </p>
          <div className="flex flex-wrap gap-2">
            {btn('pok', 'btn-primary', Check, t.confirmPayment, `/admin/payment/${p._id}`, { decision: 'confirm' })}
            {btn('pno', 'btn-danger', X, t.rejectPayment, `/admin/payment/${p._id}`, { decision: 'reject' })}
          </div>
        </Decision>
      )}

      {kind === 'free' && (
        <Decision title={t.reviewCredits}>
          <p className="text-sm">{t.freeMonthsLeft(p.billing.freeMonths)}</p>
          {btn('free', 'btn-secondary self-start', Gift, t.useFreeMonth, `/admin/physio/${p._id}/free-month`, {})}
        </Decision>
      )}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
    </li>
  )
}

// Option D: physio-made exercises suggested for the shared catalog, each with
// its generated brief (catalog entry, angles.js line, what is left to do).
function CatalogRequests({ onDone }) {
  const { t, tr, locale } = useLang()
  const [requests, setRequests] = useState(null)
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(async () => {
    try {
      setRequests((await api('/admin/custom-requests')).requests)
    } catch (err) {
      setError(err.message)
      setRequests((r) => r ?? [])
    }
  }, [])
  useEffect(() => { load() }, [load])

  const decide = async (r, decision) => {
    setError('')
    setBusy(r._id + decision)
    try {
      await api(`/admin/custom-requests/${r._id}`, { method: 'POST', body: { decision, note: notes[r._id] ?? '' } })
      toast.success(t.decisionSaved)
      await load()
      onDone?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const copy = async (r) => {
    const b = r.brief
    const text = `${JSON.stringify(b.entry, null, 2)}\n\n// frontend/src/pose/angles.js\n${b.anglesCode}\n\n${b.checklist.map((c) => `- ${c}`).join('\n')}`
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t.copied)
    } catch {
      toast.error(t.copyFailed)
    }
  }

  return (
    <section className="panel flex flex-col gap-4">
      <h2 className="section-title mb-0">{t.cxReviewTitle}</h2>
      <p className="text-sm text-muted">{t.cxGeneratedHelp}</p>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {requests === null ? <div className="skeleton h-24" aria-busy="true" aria-label={t.loading} />
        : requests.length === 0 ? <p className="text-center text-muted">{t.cxReviewEmpty}</p>
          : (
            <ul className="flex flex-col gap-4">
              {requests.map((r) => (
                <li key={r._id} className="flex flex-col gap-3 rounded-2xl bg-paper p-4">
                  <div>
                    <h3 className="text-lg font-semibold" lang={r.exercise.lang} dir="auto">{r.exercise.name}</h3>
                    <p className="text-sm text-muted">
                      {t.cxFrom(r.owner?.name ?? '?')} <bdi dir="ltr">{r.owner?.publicId}</bdi> · {t.submitted(date(r.requestedAt))}
                    </p>
                    <p className="text-sm">
                      {t[`cxMove_${r.exercise.movement}`]} · {r.exercise.illustrative_motion_deg.start}° → {r.exercise.illustrative_motion_deg.end}°
                    </p>
                  </div>
                  <details className="rounded-xl bg-white p-3 text-sm">
                    <summary>{t.cxGenerated}</summary>
                    <pre dir="ltr" className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-xs"><code>{JSON.stringify(r.brief.entry, null, 2)}</code></pre>
                    <pre dir="ltr" className="mt-2 overflow-auto whitespace-pre-wrap text-xs"><code>{r.brief.anglesCode}</code></pre>
                    <ul dir="ltr" lang="en" className="mt-2 list-disc ps-5 text-xs">{r.brief.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
                  </details>
                  <label className="field-label">
                    {t.noteToPhysio}
                    <input className="field-sm" maxLength={500} value={notes[r._id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [r._id]: e.target.value }))} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-secondary" onClick={() => copy(r)}>{t.cxCopy}</button>
                    <button className="btn-primary" disabled={!!busy} onClick={() => decide(r, 'approve')}>
                      {busy === r._id + 'approve' ? <LoaderCircle aria-hidden className="animate-spin" /> : <Check aria-hidden />} {t.cxAccept}
                    </button>
                    <button className="btn-danger" disabled={!!busy} onClick={() => decide(r, 'reject')}>
                      {busy === r._id + 'reject' ? <LoaderCircle aria-hidden className="animate-spin" /> : <X aria-hidden />} {t.cxDecline}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
    </section>
  )
}

// Which queue entries belong to which tab
const IN_TAB = {
  verification: (p) => p.verification?.status === 'pending',
  aid: (p) => p.aid?.status === 'pending',
  payments: (p) => !!p.billing?.pending?.reference,
  free: (p) => p.billing?.freeMonths > 0,
}

// tab: which tab to show; onChanged: called after anything is decided (the
// admin page refreshes its counts)
export default function ReviewPanel({ tab = 'verification', onChanged }) {
  const { t, tr, locale } = useLang()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await api('/admin/queue'))
      onChanged?.()
    } catch (err) {
      setError(err.message)
      setData((d) => d ?? { queue: [], physios: [] })
    }
  }, [onChanged])
  useEffect(() => { load() }, [load])

  const liftBan = async (p) => {
    setBusy(p._id)
    try {
      await api(`/admin/physio/${p._id}/aid-ban`, { method: 'POST', body: { lift: true } })
      toast.success(t.adminBanLifted)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  if (tab === 'catalog') return <CatalogRequests onDone={onChanged} />
  if (tab === 'feedback') return <FeedbackInbox onDone={onChanged} />
  if (!data) return <div className="skeleton h-48" aria-busy="true" aria-label={t.loading} />
  if (tab === 'physios') return <PhysioTracker physios={data.physios} onChanged={load} />

  const items = data.queue.filter(IN_TAB[tab] ?? (() => false))
  const banned = data.physios.filter((p) => p.aid?.bannedUntil && new Date(p.aid.bannedUntil) > new Date())

  return (
    <div className="stagger flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">{t.reviewIntro}</p>
        <button className="btn-secondary" onClick={load}><RefreshCw aria-hidden /> {t.refreshList}</button>
      </div>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {items.length === 0
        ? <p className="panel text-center text-muted">{t.queueEmpty}</p>
        : <ul className="flex flex-col gap-5">{items.map((p) => <QueueItem key={p._id + tab} p={p} kind={tab} onDone={load} />)}</ul>}

      {/* Financial aid tab: physios banned after false documents, and lifting a ban early */}
      {tab === 'aid' && (
        <section className="panel flex flex-col gap-3">
          <h2 className="section-title mb-0">{t.adminBannedTitle}</h2>
          {banned.length === 0 ? <p className="text-sm text-muted">{t.adminNoBans}</p> : (
            <ul className="divide-y divide-rule">
              {banned.map((p) => (
                <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>
                    <span className="font-semibold">{p.name}</span> <bdi dir="ltr" className="text-sm text-muted">{p.publicId}</bdi>
                    <span className="block text-sm text-danger">{t.adminBannedUntil(date(p.aid.bannedUntil))}</span>
                  </span>
                  <button className="btn-secondary" disabled={busy === p._id} onClick={() => liftBan(p)}>
                    {busy === p._id ? <LoaderCircle aria-hidden className="animate-spin" /> : <ShieldOff aria-hidden />} {t.adminLiftBan}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
