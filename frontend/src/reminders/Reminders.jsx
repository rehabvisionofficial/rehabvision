// =============================================================================
// Reminders.jsx — notification settings for a patient or a physio. The preview
// comes first; the browser's own question only follows a tap on "Turn on".
// Without notifications everything still shows inside the app (the Today page,
// the messages, the review list), and the page says so.
// settings: GET /me/preferences; onSettings(new settings)
// =============================================================================

import { useEffect, useState } from 'react'
import { BellRing, LoaderCircle } from 'lucide-react'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen } from '../program/format'
import { currentSubscription, pushSupport, subscribe, unsubscribe } from './push'

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function Switch({ label, help, checked, onChange, disabled }) {
  return (
    <label className="flex min-h-[2.75rem] cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" className="check mt-0.5 h-5 w-5 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="block font-semibold text-ink">{label}</span>{help && <span className="block text-sm">{help}</span>}</span>
    </label>
  )
}

export default function Reminders({ settings, onSettings, forPhysio = false }) {
  const { t, tr, locale } = useLang()
  const c = t.care.rem
  const [here, setHere] = useState(null) // is this browser switched on? null = not known yet
  const [support] = useState(pushSupport)
  const [status, setStatus] = useState(null) // { ok, text }
  const [busy, setBusy] = useState(false)
  const r = settings.preferences.reminders
  const { push } = settings
  useEffect(() => { currentSubscription().then((s) => setHere(Boolean(s)), () => setHere(false)) }, [])

  const run = async (fn) => {
    setBusy(true)
    setStatus(null)
    try { await fn() } catch (e) { setStatus({ ok: false, text: e.status === undefined ? c.failed : tr(e.message) }) } finally { setBusy(false) }
  }
  const save = (reminders) => run(async () => onSettings(await api('/me/preferences', { method: 'PUT', body: { reminders } })))
  const turnOn = () => run(async () => {
    const res = await subscribe(push.publicKey)
    if (res.state !== 'on') return setStatus({ ok: false, text: c[res.state] })
    setHere(true)
    onSettings(await api('/me/preferences', { method: 'PUT', body: { reminders: { enabled: true, timeZone: deviceZone(), askedAt: new Date().toISOString(), ...(forPhysio && { digest: true }) } } }))
    setStatus({ ok: true, text: c.onNow })
  })
  const turnOff = () => run(async () => {
    const next = await unsubscribe()
    setHere(false)
    if (next) onSettings(next)
    setStatus({ ok: true, text: c.offNow })
  })
  const test = () => run(async () => {
    await api('/me/push/test', { method: 'POST' })
    setStatus({ ok: true, text: c.testSent })
  })

  const blocked = !push.configured ? 'notConfigured' : support !== 'ready' ? support : null
  const snoozed = r.snoozedUntil && new Date(r.snoozedUntil) > new Date()
  const switches = forPhysio ? ['digest'] : ['routines', 'replies', 'recaps', 'followUp']
  const time = (key, label) => <label className="field-label text-ink">{label}<input type="time" className="field w-36" defaultValue={r[key]} key={r[key]} onBlur={(e) => e.target.value && e.target.value !== r[key] && save({ [key]: e.target.value })} /></label>

  return (
    <section id="reminders" aria-labelledby="rem-title" className="flex scroll-mt-20 flex-col gap-5">
      <h2 id="rem-title" className="section-title !mb-0">{c.title}</h2>
      <p>{forPhysio ? c.introPhysio : c.intro}</p>

      <div className="max-w-sm rounded-2xl bg-paper p-3 ring-1 ring-rule">
        <p className="mb-2 text-xs font-semibold text-muted">{c.previewTitle}</p>
        <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-rule"><img src="/favicon-192.png" alt="" className="h-9 w-9" /><p className="text-sm"><b className="block text-ink">RehabVision</b>{c.generic}</p></div>
        <p className="mt-2 text-xs">{c.previewNote}</p>
      </div>

      {blocked && (
        <div className="notice bg-info-tint text-ink"><BellRing aria-hidden /><div><p>{c[blocked]}</p>{blocked === 'install' && <ol className="mt-2 list-decimal ps-5">{c.installSteps.map((s) => <li key={s}>{s}</li>)}</ol>}</div></div>
      )}
      {!blocked && here === false && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary btn-lg" disabled={busy} onClick={turnOn}>{busy && <LoaderCircle aria-hidden className="animate-spin" />}{c.turnOn}</button>
          {!r.askedAt && <button className="btn-secondary btn-lg" disabled={busy} onClick={() => save({ askedAt: new Date().toISOString() })}>{c.later}</button>}
        </div>
      )}
      {here && (
        <div className="flex flex-wrap items-center gap-2"><p className="me-2 font-semibold text-success">{c.onHere}</p>
          {!blocked && <button className="btn-secondary" disabled={busy} onClick={test}>{c.test}</button>}
          <button className="btn-secondary" disabled={busy} onClick={turnOff}>{c.turnOff}</button>
        </div>
      )}
      {status && <p role={status.ok ? 'status' : 'alert'} className={status.ok ? 'text-sm font-medium text-success' : 'alert-error'}>{status.text}</p>}

      {(here || push.devices.length > 0) && (
        <fieldset className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-rule sm:p-5">
          <legend className="px-1 font-semibold">{c.what}</legend>
          <Switch label={c.all} checked={r.enabled} disabled={busy} onChange={(v) => save({ enabled: v })} />
          {r.enabled && <>
            <div className="border-s-2 border-rule ps-4">{switches.map((k) => <Switch key={k} label={c.kinds[k][0]} help={c.kinds[k][1]} checked={r[k]} disabled={busy} onChange={(v) => save({ [k]: v })} />)}</div>
            <div className="flex flex-wrap gap-3">{time('time', c.time)}{time('quietFrom', c.quietFrom)}{time('quietTo', c.quietTo)}</div>
            <p className="text-sm">{c.zone} <bdi dir="ltr">{r.timeZone ?? deviceZone()}</bdi> {r.timeZone && r.timeZone !== deviceZone() && <button className="link min-h-[2.75rem]" onClick={() => save({ timeZone: deviceZone() })}>{c.useZone(deviceZone())}</button>}</p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="field-label text-ink">{c.pauseUntil}<input type="date" className="field w-44" value={r.pausedUntil ?? ''} onChange={(e) => save({ pausedUntil: e.target.value || null })} /></label>
              {snoozed ? <button className="btn-secondary" disabled={busy} onClick={() => save({ snoozedUntil: null })}>{c.snoozed(fmtWhen(r.snoozedUntil, locale, undefined, { timeStyle: 'short' }))}</button>
                : <button className="btn-secondary" disabled={busy} onClick={() => save({ snoozedUntil: new Date(Date.now() + 3600000).toISOString() })}>{c.snooze}</button>}
            </div>
          </>}
        </fieldset>
      )}
      {push.devices.length > 0 && (
        <div><h3 className="mb-2 font-semibold">{c.devices}</h3>
          <ul className="flex flex-col divide-y divide-rule rounded-2xl ring-1 ring-rule">
            {push.devices.map((d) => <li key={d._id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm"><span className="me-auto"><bdi>{d.label || c.unknownDevice}</bdi> · {fmtWhen(d.createdAt, locale, undefined, { dateStyle: 'medium' })}</span><button className="btn-ghost" disabled={busy} onClick={() => run(async () => onSettings(await api(`/me/push/${d._id}`, { method: 'DELETE' })))}>{c.removeDevice}</button></li>)}
          </ul>
        </div>
      )}
      <p className="text-sm text-muted">{c.limits}</p>
    </section>
  )
}
