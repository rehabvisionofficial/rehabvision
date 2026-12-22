// =============================================================================
// Reminders.jsx — for patients and physios: what is waiting now, notifications on
// this device (seen before they are allowed), when they may come, and the devices.
// Notifications never name a person, an exercise or anything about health.
// =============================================================================

import { useCallback, useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'react-hot-toast'
import { BellRing, ChevronRight, LoaderCircle, Smartphone } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { atTime, mediumDay, onDay } from './text'
import { pushSupport, thisDevice, turnOff, turnOn } from './push'
import { addDays, localDate } from '../shared/schedule.js'

export function Switch({ label, on, onChange, disabled }) {
  const { t } = useLang()
  const id = useId()
  return (
    <div className="flex min-h-[2.75rem] items-center justify-between gap-4">
      <span id={id} className="font-medium text-ink">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} disabled={disabled} onClick={() => onChange(!on)} className={`switch ${on ? 'switch-on' : ''}`}><span className="text-xs">{on ? t.care.on : t.care.off}</span><i aria-hidden /></button>
    </div>
  )
}

const TARGET = { routine: {}, plan: {}, reply: { view: 'messages' }, recap: { view: 'progress' }, digest: { tab: 'review' } }

export default function Reminders() {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const c = t.care
  const [, setParams] = useSearchParams()
  const [d, setD] = useState(null)
  const [mine, setMine] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [support, setSupport] = useState(() => pushSupport())
  const physio = user.role === 'physio'

  const load = useCallback(async () => {
    try { setD(await api('/reminders')); setMine(await thisDevice()); setError('') } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [logout])
  useEffect(() => { load() }, [load])

  const save = async (change) => {
    try { const { prefs } = await api('/reminders', { method: 'PUT', body: change }); setD((x) => ({ ...x, prefs })) } catch (e) { toast.error(tr(e.message)) }
  }
  const enable = async () => {
    setBusy(true)
    try {
      const r = await turnOn(d.pushKey)
      if (r.denied) setSupport(pushSupport())
      else await load()
    } catch (e) { toast.error(e.status ? tr(e.message) : c.push.failed) } finally { setBusy(false) }
  }
  const removeDevice = async (x) => {
    try {
      if (x.id === mine) await turnOff()
      else await api(`/reminders/devices/${x._id}`, { method: 'DELETE' })
      await load()
    } catch (e) { toast.error(tr(e.message)) }
  }

  if (!d) return error ? <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div> : <div className="skeleton h-48" aria-label={t.loading} />

  const p = d.prefs
  const here = d.devices.some((x) => x.id === mine)
  const item = (i) => ({ routine: c.remItem.routine, plan: c.remItem.plan, reply: c.remItem.reply(i.count), recap: c.remItem.recap(i.completed, i.goal), digest: c.remItem.digest(i.count) }[i.kind])
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const kinds = physio ? ['digest'] : ['routine', 'replies', 'recap', 'followUp']
  const today = localDate(new Date(), p.timeZone ?? zone)

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <section>
        <h2 className="section-title mb-1">{c.reminders}</h2>
        <p className="mb-4 text-sm text-muted">{c.remindersIntro}</p>
        {d.items.length === 0 ? <p className="card border-dashed px-5 py-6 text-center text-sm text-muted">{c.noReminders}</p> : (
          <ul className="flex flex-col gap-2">{d.items.map((i) => (
            <li key={i.kind}><button className="card card-hover flex w-full items-center gap-3 p-4 text-start font-semibold text-ink" onClick={() => setParams(TARGET[i.kind])}><BellRing aria-hidden className="h-5 w-5 shrink-0 text-accent" /><span className="flex-1">{item(i)}</span><ChevronRight aria-hidden className="h-5 w-5 text-muted rtl:-scale-x-100" /></button></li>
          ))}</ul>
        )}
      </section>

      <section className="panel flex flex-col gap-4" aria-labelledby="push-title">
        <h3 id="push-title" className="text-xl font-semibold">{c.push.title}</h3>
        {!d.pushKey ? <p className="text-sm text-muted">{c.push.unconfigured}</p>
          : here ? <p className="notice bg-accent-tint text-accent-hover"><Smartphone aria-hidden /> {c.push.onThis}</p>
            : support === 'ios' ? <div className="text-sm"><p>{c.push.ios}</p><ol className="mt-2 list-decimal space-y-1 ps-5">{c.push.iosSteps.map((x) => <li key={x}>{x}</li>)}</ol></div>
              : support !== 'ready' ? <p className="text-sm text-muted">{c.push[support]}</p> : (
                <>
                  <p className="text-sm font-semibold text-ink">{c.remindPreview}:</p>
                  <div className="flex max-w-sm items-center gap-3 rounded-2xl bg-white p-3 shadow-lift ring-1 ring-rule"><img src="/logo-mark.png" alt="" className="h-9 w-9" /><div><p className="text-sm font-bold text-ink" dir="ltr">RehabVision</p><p className="text-sm">{c.remindPreviewText}</p></div></div>
                  <p className="text-sm text-muted">{c.remindPrivacy}</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-primary" onClick={enable} disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {c.remindOn}</button>
                    {!p.asked && <button className="btn-secondary" onClick={() => { save({ asked: true }); setParams({}) }}>{c.remindNo}</button>}
                  </div>
                </>
              )}
        {d.devices.length > 0 && (
          <div><h4 className="mb-1 font-semibold">{c.push.devices}</h4>
            <ul className="divide-y divide-rule">{d.devices.map((x) => (
              <li key={x._id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><span className="me-auto"><bdi dir="ltr">{x.label || '–'}</bdi>{x.id === mine && ` · ${c.push.thisOne}`} · <span className="text-muted">{c.push.lastUsed(onDay(x.lastSeenAt, locale))}</span></span><button className="btn-danger" onClick={() => removeDevice(x)}>{c.remove}</button></li>
            ))}</ul></div>
        )}
      </section>

      {d.pushKey && (
        <section className="panel flex flex-col gap-3">
          {kinds.map((k) => <Switch key={k} label={c.pref[k]} on={Boolean(p[k])} onChange={(v) => save({ [k]: v })} />)}
          <div className="flex flex-wrap items-end gap-4 border-t border-rule pt-4">
            <label className="field-label text-ink">{c.pref.time}<input type="time" className="field-sm w-32" defaultValue={p.time} onBlur={(e) => e.target.value && e.target.value !== p.time && save({ time: e.target.value })} /></label>
            <fieldset className="flex flex-wrap items-end gap-2"><legend className="mb-1.5 text-sm font-semibold text-ink">{c.pref.quiet}</legend>
              {['quietFrom', 'quietTo'].map((k) => <label key={k} className="flex items-center gap-2 text-sm text-muted">{k === 'quietFrom' ? c.pref.from : c.pref.to}<input type="time" className="field-sm w-32" defaultValue={p[k]} onBlur={(e) => e.target.value && e.target.value !== p[k] && save({ [k]: e.target.value })} /></label>)}
            </fieldset>
          </div>
          {p.timeZone && <p className="text-sm text-muted">{c.pref.zone(p.timeZone)}</p>}
          {p.timeZone !== zone && <button className="btn-ghost -ms-2 self-start px-3" onClick={() => save({ timeZone: zone })}>{c.pref.useHere} (<bdi dir="ltr">{zone}</bdi>)</button>}
          {!physio && (
            <div className="border-t border-rule pt-4"><p className="mb-2 text-sm font-semibold text-ink">{c.pref.snooze}</p>
              <div className="flex flex-wrap gap-2">{[30, 60, 120, 180].map((m) => <button key={m} className="choice" onClick={() => save({ snoozeMinutes: m })}>{c.pref.minutes(m)}</button>)}</div>
              {p.snoozeUntil && new Date(p.snoozeUntil) > new Date() && <p role="status" className="mt-2 text-sm text-muted">{c.pref.snoozed(atTime(p.snoozeUntil, locale))}</p>}</div>
          )}
          <div className="flex flex-wrap items-end gap-3 border-t border-rule pt-4">
            {p.pausedUntil && p.pausedUntil >= today ? <><p className="me-auto text-sm">{c.pref.pausedTo(mediumDay(p.pausedUntil, locale))}</p><button className="btn-secondary" onClick={() => save({ pausedUntil: null })}>{c.pref.resume}</button></>
              : <label className="field-label text-ink">{c.pref.pause}<input type="date" className="field-sm" min={today} max={addDays(today, 365)} onChange={(e) => e.target.value >= today && save({ pausedUntil: e.target.value })} /></label>}
          </div>
        </section>
      )}
    </div>
  )
}
