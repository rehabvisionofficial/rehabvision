// =============================================================================
// PilotSection.jsx — invites physiotherapists into the pilot. There is no public
// form endpoint, so the form writes an email to the team's address in the
// visitor's own email app; it never claims anything was sent. Offers match
// /pricing and the backend (pilot: 30 days free then half price; referral month).
// The home page shows the offer (PilotTeaser); the form is on /for-physiotherapists.
// =============================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { Mail } from 'lucide-react'
import { REGIONS } from '../../billing/pricing'
import { BUSINESS } from '../../legal/business'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import CopyButton from './CopyButton'
import { mailtoLink, pilotMessage } from './siteLogic'

const EMPTY = { name: '', clinic: '', contact: '', region: '', message: '' }

function Offers({ className, rowClass }) {
  return (
    <ul className={className}>
      {useSite().pilot.offers.map(([title, text]) => (
        <li key={title} className={rowClass}>
          <p className="text-2xl font-semibold text-amber">{title}</p>
          <p className="mt-1 text-white/80">{text}</p>
        </li>
      ))}
    </ul>
  )
}

export function PilotTeaser() {
  const { pilot: s, ws } = useSite()
  return (
    <section id="pilot" className="site-section bg-ink text-white">
      <div className="site-wrap">
        <div className="flex flex-col gap-x-16 gap-y-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="site-h2 max-w-3xl text-white">{s.title}</h2>
            <p className="site-lead mt-4 text-white/80">{s.text}</p>
          </div>
          <Link to="/for-physiotherapists#pilot" className="btn-secondary btn-lg shrink-0 self-start whitespace-normal lg:self-end">{ws.apply}</Link>
        </div>
        <Offers className="mt-10 grid gap-x-10 gap-y-6 md:grid-cols-3" rowClass="border-t border-white/25 pt-4" />
        <p className="mt-6 text-sm text-white/75">{s.note}</p>
      </div>
    </section>
  )
}

export default function PilotSection() {
  const { t } = useLang()
  const site = useSite()
  const s = site.pilot
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [opened, setOpened] = useState(false)
  const set = (field) => (e) => { setForm({ ...form, [field]: e.target.value }); setErrors({ ...errors, [field]: null }) }

  const text = pilotMessage([
    [s.name, form.name], [s.clinic, form.clinic], [s.contact, form.contact],
    [s.region, form.region && t.regions[form.region]], [s.message, form.message],
  ])

  const submit = (e) => {
    e.preventDefault()
    const bad = { name: form.name.trim() ? null : s.needName, contact: form.contact.trim() ? null : s.needContact }
    setErrors(bad)
    const first = Object.keys(bad).find((k) => bad[k])
    if (first) return document.getElementById(`pilot-${first}`).focus()
    window.location.href = mailtoLink(BUSINESS.email, s.subject, text)
    setOpened(true)
  }

  const label = (field, optional) => (
    <label htmlFor={`pilot-${field}`} className="text-sm font-semibold">{s[field]}{optional && <span className="font-normal text-muted"> ({s.optional})</span>}</label>
  )
  const input = (field, { optional = false, autoComplete } = {}) => (
    <div className="flex flex-col gap-1.5">
      {label(field, optional)}
      <input id={`pilot-${field}`} className="field" value={form[field]} onChange={set(field)} maxLength={150} autoComplete={autoComplete}
        aria-required={!optional} aria-invalid={!!errors[field]} aria-describedby={errors[field] ? `pilot-${field}-error` : undefined} />
      {errors[field] && <p id={`pilot-${field}-error`} className="field-error">{errors[field]}</p>}
    </div>
  )

  return (
    <section id="pilot" className="site-section bg-ink text-white">
      <div className="site-wrap grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="site-h2 text-white">{s.title}</h2>
          <p className="site-lead mt-4 text-white/80">{s.text}</p>
          <Offers className="mt-10 border-t border-white/20" rowClass="border-b border-white/20 py-5" />
          <p className="mt-5 text-sm text-white/75">{s.note}</p>
          <p className="mt-6 text-white/80">{s.account} <Link to="/register?role=physio" className="font-semibold text-white underline underline-offset-4">{site.ws.create}</Link></p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-2xl bg-white p-5 text-ink sm:p-8">
          <div>
            <h3 className="text-2xl font-semibold">{s.formTitle}</h3>
            <p className="mt-2 text-sm text-muted">{s.formNote}</p>
          </div>
          {input('name', { autoComplete: 'name' })}
          {input('contact', { autoComplete: 'email' })}
          <div className="grid items-end gap-4 sm:grid-cols-2">
            {input('clinic', { optional: true, autoComplete: 'organization' })}
            <div className="flex flex-col gap-1.5">
              {label('region', true)}
              <select id="pilot-region" className="field" value={form.region} onChange={set('region')}>
                <option value="">–</option>
                {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            {label('message', true)}
            <textarea id="pilot-message" rows={3} maxLength={1200} className="field" value={form.message} onChange={set('message')} aria-describedby="pilot-health" />
            <p id="pilot-health" className="text-sm text-muted">{s.noHealth}</p>
          </div>
          <button className="btn-primary btn-lg"><Mail aria-hidden /> {s.open}</button>
          <div role="status">{opened && <p className="rounded-xl bg-paper px-4 py-3 text-sm">{s.opened}</p>}</div>
          <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-4">
            <span dir="ltr" className="min-w-0 break-all text-sm font-semibold">{BUSINESS.email}</span>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={BUSINESS.email} label={s.copyEmail} />
              {opened && <CopyButton text={text} label={s.copyMessage} />}
            </div>
          </div>
        </form>
      </div>
    </section>
  )
}
