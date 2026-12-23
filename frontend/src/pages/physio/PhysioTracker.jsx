// =============================================================================
// PhysioTracker.jsx — admin page, "Physiotherapists" tab: every physio, one at
// a time. Search the list, open a physio, and see everything about them:
// profile, verification, subscription (plan, price, discounts, paid until,
// pending payment, free months, pilot), financial aid (status, %, until when,
// ban + lift), region, patients vs. plan limit, custom exercises,
// and their documents. Data: GET /api/admin/physio/:id.
// =============================================================================

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ArrowLeft, Ban, CalendarPlus, Gift, LoaderCircle, Search, ShieldOff } from 'lucide-react'
import useConfirm from '../../components/useConfirm'
import { DocThumb } from '../../components/DocCapture'
import { StatusPill } from './VerificationPanel'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'
import { REGIONS } from '../../billing/pricing'

function Section({ title, children }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h3 className="section-title mb-0">{title}</h3>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{children}</dl>
    </section>
  )
}
const Row = ({ label, children }) => (
  <div className="flex flex-col">
    <dt className="text-xs font-semibold text-muted">{label}</dt>
    <dd className="text-sm text-ink">{children ?? '—'}</dd>
  </div>
)

// Admin control of the subscription: plan, monthly/yearly, paid-until, add or remove months
function SubscriptionControls({ p, busy, act }) {
  const { t } = useLang()
  const b = p.billing ?? {}
  const [plan, setPlan] = useState(b.plan ?? 'starter')
  const [annual, setAnnual] = useState(!!b.annual)
  const [region, setRegion] = useState(p.region ?? '')
  const [until, setUntil] = useState(b.paidUntil ? new Date(b.paidUntil).toISOString().slice(0, 10) : '')
  const path = `/admin/physio/${p._id}/subscription`
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-paper p-4 sm:col-span-2">
      <p className="text-xs font-semibold text-muted">{t.adminSubControl}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="field-label">{t.currentPlan}
          <select className="field-sm" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {['starter', 'growth', 'practice'].map((k) => <option key={k} value={k}>{t.plans[k]}</option>)}
          </select>
        </label>
        <label className="field-label">{t.region}
          <select className="field-sm" value={region} onChange={(e) => setRegion(e.target.value)}>
            {!region && <option value="">—</option>}
            {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
          </select>
        </label>
        <label className="field-label">{t.adminRenewal}
          <input className="field-sm" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm font-medium"><input type="checkbox" checked={annual} onChange={(e) => setAnnual(e.target.checked)} /> {t.adminAnnual}</label>
        <button className="btn-primary" disabled={!!busy} onClick={act('sub', path, { plan, annual, paidUntil: until || null, ...(region ? { region } : {}) }, t.decisionSaved)}>
          {busy === 'sub' && <LoaderCircle aria-hidden className="animate-spin" />} {t.adminSaveSub}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {[1, 12, -1].map((n) => (
          <button key={n} className="btn-secondary" disabled={!!busy} onClick={act(`m${n}`, path, { addMonths: n }, t.decisionSaved)}>
            {busy === `m${n}` ? <LoaderCircle aria-hidden className="animate-spin" /> : <CalendarPlus aria-hidden />} {t.adminAddMonths(n)}
          </button>
        ))}
      </div>
    </div>
  )
}

function Detail({ id, onBack, onChanged }) {
  const { t, tr, locale } = useLang()
  const [p, setP] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [banReason, setBanReason] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const date = (d) => (d ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d)) : null)
  const money = (n) => `$${Number(n).toFixed(2)}`
  // time since they joined, in the biggest fitting unit
  const since = (d) => {
    const days = Math.max(0, Math.floor((Date.now() - new Date(d)) / 864e5))
    const [n, unit] = days >= 365 ? [Math.floor(days / 365), 'year'] : days >= 30 ? [Math.floor(days / 30), 'month'] : [days, 'day']
    return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(n)
  }

  const load = async () => {
    try {
      setP((await api(`/admin/physio/${id}`)).physio)
    } catch (err) {
      setError(err.message)
    }
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const act = (key, path, body, done) => async () => {
    setError('')
    setBusy(key)
    try {
      await api(path, { method: 'POST', body })
      toast.success(done)
      await load()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  if (!p) return error ? <p role="alert" className="alert-error">{tr(error)}</p> : <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />

  const b = p.billing ?? {}
  const a = p.aid ?? {}
  const v = p.verification ?? {}
  const q = p.quote
  const now = new Date()
  const banned = a.bannedUntil && new Date(a.bannedUntil) > now
  const pilot = b.pilotUntil && new Date(b.pilotUntil) > now
  const plan = b.plan ?? 'starter'

  return (
    <div className="flex flex-col gap-5 animate-fade-up">
      {confirmDialog}
      <button className="btn-ghost self-start" onClick={onBack}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {t.adminBack}</button>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{p.name} <bdi dir="ltr" className="text-base font-medium text-muted">{p.publicId}</bdi></h2>
          <p className="text-sm text-muted"><bdi dir="ltr">{p.email}</bdi> · {t.adminJoined(date(p.createdAt))}</p>
        </div>
        <StatusPill status={p.verified ? 'approved' : v.status}>{t.vStatus[p.verified ? 'approved' : v.status ?? 'none']?.split(':')[0]}</StatusPill>
      </header>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <Section title={t.adminSubscription}>
        <Row label={t.currentPlan}>{t.plans[plan]} · {t.patientsUsed(p.patientCount, p.maxPatients)}</Row>
        <Row label={t.adminSubscribedSince}>{b.firstPaidAt ? date(b.firstPaidAt) : t.notPaidYet}</Row>
        <Row label={t.adminRenewal}>
          {b.paidUntil ? date(b.paidUntil) : null}
          {b.cancelledAt && <span className="chip ms-1 bg-danger-tint text-danger">{t.adminCancelledOn(date(b.cancelledAt))}</span>}
        </Row>
        {b.cancelReason && <Row label={t.cancelReason}><span dir="auto">{b.cancelReason}</span></Row>}
        <Row label={t.adminOnApp}>{since(p.createdAt)}</Row>
        <Row label={t.adminPatientsCount}>{t.adminPatientsNowAll(p.patientCount, p.maxPatients, p.patientsAllTime)}</Row>
        <Row label={t.listPrice}>{money(q.list)}{t.perMonth}</Row>
        <Row label={t.monthly}>{money(q.monthly)}{t.perMonth} {b.annual && <span className="chip ms-1">{t.adminAnnual}</span>}</Row>
        <Row label={t.region}>{p.region ? t.regions[p.region] : '—'}</Row>
        <Row label={t.aidDiscount}>{q.discountPct ? `−${q.discountPct}%` : '—'}</Row>
        <Row label={t.sponsorShare}>{q.sponsorPct ? `−${q.sponsorPct}%` : '—'}</Row>
        <Row label={t.pilotPrice}>{pilot ? t.adminUntil(date(b.pilotUntil)) : '—'}</Row>
        <Row label={t.reviewCredits}>{b.freeMonths || 0}</Row>
        <Row label={t.reviewPayment}>{b.pending?.reference ? t.paymentPending(b.pending.amount, b.pending.reference) : '—'}</Row>
        <SubscriptionControls p={p} busy={busy} act={act} />
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className="btn-secondary" disabled={!!busy} onClick={act('pilot', `/admin/physio/${p._id}/pilot`, { on: !pilot }, t.decisionSaved)}>
            {busy === 'pilot' && <LoaderCircle aria-hidden className="animate-spin" />} {pilot ? t.pilotOff : t.pilotOn}
          </button>
          {b.freeMonths > 0 && (
            <button className="btn-secondary" disabled={!!busy} onClick={act('free', `/admin/physio/${p._id}/free-month`, {}, t.decisionSaved)}>
              {busy === 'free' ? <LoaderCircle aria-hidden className="animate-spin" /> : <Gift aria-hidden />} {t.useFreeMonth}
            </button>
          )}
        </div>
      </Section>

      <section className={`panel flex flex-col gap-3 ${p.banned?.at ? 'ring-2 ring-danger/50' : ''}`}>
        <h3 className="section-title mb-0">{t.adminAccountBan}</h3>
        {p.banned?.at ? (
          <>
            <p className="alert-error">{t.adminBannedSince(date(p.banned.at))}{p.banned.reason ? ` — ${p.banned.reason}` : ''}</p>
            <button className="btn-secondary self-start" disabled={!!busy} onClick={act('unban', `/admin/physio/${p._id}/ban`, { ban: false }, t.adminUnbanned)}>
              {busy === 'unban' ? <LoaderCircle aria-hidden className="animate-spin" /> : <ShieldOff aria-hidden />} {t.adminUnban}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{t.adminBanHelp}</p>
            <textarea className="field min-h-[4rem]" maxLength={500} placeholder={t.adminBanReason} value={banReason} onChange={(e) => setBanReason(e.target.value)} dir="auto" />
            <button className="btn-danger self-start" disabled={!!busy} onClick={async () => {
              if (await confirm({ title: t.adminBanConfirm(p.name), message: t.adminBanHelp, confirmLabel: t.adminBan })) act('ban', `/admin/physio/${p._id}/ban`, { ban: true, reason: banReason }, t.adminBannedDone)()
            }}>
              {busy === 'ban' ? <LoaderCircle aria-hidden className="animate-spin" /> : <Ban aria-hidden />} {t.adminBan}
            </button>
          </>
        )}
      </section>

      <Section title={t.tabAid}>
        <Row label={t.adminStatus}>{t.aidStatus[a.status ?? 'none']?.split(':')[0]}</Row>
        <Row label={t.aidPct}>{a.approvedPct != null && a.status === 'approved' ? t.aidApproved(a.approvedPct, date(a.validUntil)) : '—'}</Row>
        <Row label={t.tracksChosen}>{a.tracks ? Object.keys(a.tracks).map((k) => t.trackTitles[k]?.[0] ?? k).join(', ') : '—'}</Row>
        <Row label={t.adminBannedTitle}>{banned ? <span className="text-danger">{t.adminBannedUntil(date(a.bannedUntil))}</span> : '—'}</Row>
        {banned && (
          <div className="sm:col-span-2">
            <button className="btn-secondary" disabled={!!busy} onClick={act('ban', `/admin/physio/${p._id}/aid-ban`, { lift: true }, t.adminBanLifted)}>
              {busy === 'ban' ? <LoaderCircle aria-hidden className="animate-spin" /> : <ShieldOff aria-hidden />} {t.adminLiftBan}
            </button>
          </div>
        )}
      </Section>

      <Section title={t.adminProfile}>
        <Row label={t.region}>{p.region ? t.regions[p.region] : null}</Row>
        <Row label={t.phone}>{p.phone && <bdi dir="ltr">{p.phone}</bdi>}</Row>
        <Row label={t.clinic}>{p.clinic}</Row>
        <Row label={t.languagesSpoken}>{p.languages?.length ? p.languages.map((l) => t.langNames[l] ?? l).join(', ') : null}</Row>
        <Row label={t.tabVerification}>{v.verifiedUntil ? t.verifiedUntil(date(v.verifiedUntil)) : t.vStatus[v.status ?? 'none']?.split(':')[0]}{v.specialist && <span className="chip ms-1">{t.specialistBadge}</span>}</Row>
        <Row label={t.directoryTitle}>{p.listed ? t.adminListed : t.adminNotListed}</Row>
        <Row label={t.myPatients}>{t.patientsUsed(p.patientCount, p.maxPatients)}</Row>
        <Row label={t.tabCustom}>{p.customCount}</Row>
      </Section>

      {p.docs.length > 0 && (
        <section className="panel flex flex-col gap-3">
          <h3 className="section-title mb-0">{t.docsTitle}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {p.docs.map((d) => (
              <li key={d._id} className="flex flex-col gap-1">
                <DocThumb doc={d} />
                <span className="text-xs text-muted">{t.docKinds[d.kind]?.[0] ?? d.kind}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export default function PhysioTracker({ physios, onChanged }) {
  const { t, locale } = useLang()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(null)
  const date = (d) => (d ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d)) : null)

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? physios.filter((p) => [p.name, p.email, p.publicId].some((s) => s?.toLowerCase().includes(q))) : physios
  }, [physios, query])

  if (open) return <Detail id={open} onBack={() => setOpen(null)} onChanged={onChanged} />

  return (
    <div className="flex flex-col gap-4">
      <label className="relative block">
        <span className="sr-only">{t.adminSearchPh}</span>
        <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input className="field ps-11" type="search" placeholder={t.adminSearchPh} value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {shown.length === 0 ? <p className="panel text-center text-muted">{t.adminNoMatch}</p> : (
        <ul className="stagger flex flex-col gap-2">
          {shown.map((p) => {
            const plan = p.billing?.plan ?? 'starter'
            const banned = p.aid?.bannedUntil && new Date(p.aid.bannedUntil) > new Date()
            return (
              <li key={p._id}>
                <button className="card card-hover flex w-full flex-wrap items-center justify-between gap-3 p-4 text-start" onClick={() => setOpen(p._id)}>
                  <span>
                    <span className="font-semibold">{p.name}</span> <bdi dir="ltr" className="text-sm text-muted">{p.publicId}</bdi>
                    <span className="block text-sm text-muted">
                      {t.plans[plan]} · {p.billing?.paidUntil ? t.paidUntil(date(p.billing.paidUntil)) : t.notPaidYet}
                      {p.billing?.cancelledAt && <> · <span className="text-danger">{t.adminCancelledOn(date(p.billing.cancelledAt))}</span></>}
                      {p.region && <> · {t.regions[p.region]}</>}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {p.paused && <span className="pill-wait text-xs">{t.adminPaused}</span>}
                    {p.aid?.status === 'approved' && <span className="pill-ok text-xs">{t.aidStatus.approved}</span>}
                    {banned && <span className="pill-bad text-xs">{t.adminBannedTitle}</span>}
                    {p.banned?.at && <span className="pill-bad text-xs">{t.adminAccountBanned}</span>}
                    <StatusPill status={p.verified ? 'approved' : p.verification?.status}>{t.vStatus[p.verified ? 'approved' : p.verification?.status ?? 'none']?.split(':')[0]}</StatusPill>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
