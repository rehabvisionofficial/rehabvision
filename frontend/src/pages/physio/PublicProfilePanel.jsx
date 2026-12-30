// =============================================================================
// PublicProfilePanel.jsx — the physio's "Public profile" tab: what patients see
// on the Physiotherapists page. Photo (cropped to 512×512 in the browser),
// title, area, clinic address and map link, years, up to 5 specialties, bio,
// home visits / online, opt-in WhatsApp, the listing consent, a live preview
// of their card with a checklist of what is missing, the up-to-3 patient
// notes they feature, and paid featuring in their region (Whish, confirmed
// by the review team, like the plan payment in BillingPanel).
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'react-hot-toast'
import {
  BadgeCheck, Camera, CheckCircle2, Circle, Clock, EyeOff, Flag, LoaderCircle, Megaphone, Star, Trash2, TriangleAlert,
} from 'lucide-react'
import PhotoCropper from './PhotoCropper'
import PhysioCard from '../../components/physios/PhysioCard'
import NoteItem from '../../components/physios/NoteItem'
import useReport from '../../components/physios/ReportDialog'
import { Avatar } from '../../components/physios/parts'
import { api } from '../../api'
import { More } from '../../components/More'
import { reveal } from '../../components/reveal'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'

const SPECIALTIES = ['orthopaedic', 'sports', 'neurological', 'paediatric', 'geriatric', 'womens_health', 'cardiopulmonary', 'post_surgery', 'chronic_pain', 'home_visits']
const MAX_SPECIALTIES = 5
const BIO_MAX = 400
const amount = (n) => (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(2))

function Checklist({ missing }) {
  const { t } = useLang()
  const all = ['verified', 'listed', 'region', 'years']
  return (
    <ul className="flex flex-col gap-1.5">
      {all.map((k) => {
        const ok = !missing.includes(k)
        return (
          <li key={k} className={`flex items-center gap-2 text-sm ${ok ? 'text-accent-hover' : 'text-ink'}`}>
            {ok ? <CheckCircle2 aria-hidden className="h-4 w-4" /> : <Circle aria-hidden className="h-4 w-4 text-muted" />}
            <span className={ok ? 'line-through decoration-accent/40' : 'font-semibold'}>{t.ppMissing[k]}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Featuring({ data, base, reload }) {
  const { user } = useAuth()
  const { t, tr, locale } = useLang()
  const f = data.featuring
  const [days, setDays] = useState(f.days[0])
  const [reference, setReference] = useState('')
  const [formKey, setFormKey] = useState(0) // fresh form after sending: the emptied box isn't shown as an error
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const quote = f.quotes.find((q) => q.days === days)
  const pending = f.list.find((x) => x.status === 'pending')
  const regionName = t.regions[base.region] ?? ''
  const full = f.nextFree && new Date(f.nextFree) > new Date(Date.now() + 60 * 1000)

  const run = async (key, fn) => {
    setError('')
    setBusy(key)
    try { await fn(); await reload() } catch (err) { setError(err.message) } finally { setBusy('') }
  }
  const send = (e) => {
    e.preventDefault()
    run('send', async () => {
      await api('/physio/featuring', { method: 'POST', body: { days, method: 'whish', reference } })
      setReference('')
      setFormKey((k) => k + 1)
      toast.success(t.ftSent)
    })
  }
  const withdraw = (id) => run(id, async () => {
    await api(`/physio/featuring/${id}`, { method: 'DELETE' })
    toast.success(t.ftWithdrawn)
  })

  const pill = { active: 'pill-ok', scheduled: 'pill-ok', pending: 'pill-wait', rejected: 'pill-bad', cancelled: 'pill-quiet', ended: 'pill-quiet' }

  return (
    <section className="panel py-3 sm:py-4"><More label={<><Megaphone aria-hidden className="me-1.5 inline h-5 w-5 text-amber-ink rtl:-scale-x-100" /> {t.ftTitle}</>} hint={pending ? t.ftState.pending : f.list.some((x) => x.state === 'active') && t.ftState.active}>
      {!data.isPublic ? <p className="text-sm text-muted">{t.ftNeedProfile}</p> : (
        <>
          <p className="text-muted">{t.ftIntro(regionName, f.settings.slotsPerRegion)}</p>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          {pending ? (
            <p className="notice bg-amber-tint text-amber-ink"><Clock aria-hidden /> {t.ftState.pending}: {t.ftDays(pending.days)}, ${amount(pending.amount)} <bdi dir="ltr">({pending.reference})</bdi></p>
          ) : (
            <form key={formKey} onSubmit={send} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-col gap-4">
              <fieldset>
                <legend className="sr-only">{t.ftTitle}</legend>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {f.quotes.map((q) => (
                    <label key={q.days} className={`card cursor-pointer p-4 transition duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-accent ${days === q.days ? 'ring-2 ring-accent' : 'hover:ring-accent/30'}`}>
                      <input type="radio" name="ft-days" className="sr-only" checked={days === q.days} onChange={() => setDays(q.days)} />
                      <span className="block font-semibold">{t.ftDays(q.days)}</span>
                      <span className="block text-2xl font-semibold tabular-nums">${amount(q.amount)}</span>
                      <span className="block text-xs text-muted">{t.ftPerDay(amount(q.pricePerDay))}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className={full ? 'notice bg-amber-tint text-sm text-amber-ink' : 'pill-ok self-start text-sm'}>
                {full ? <><TriangleAlert aria-hidden /> {t.ftNextFree(date(f.nextFree))}</> : t.ftFreeNow}
              </p>
              <ol className="flex list-decimal flex-col gap-1.5 ps-5 text-sm marker:font-semibold marker:text-accent">
                <li>{t.paySend(amount(quote?.amount ?? 0), !!f.whishNumber)}{f.whishNumber && <> <bdi dir="ltr" className="whitespace-nowrap rounded bg-paper px-1.5 font-semibold tabular-nums select-all">{f.whishNumber}</bdi></>}</li>
                <li>{t.payNoteId} <code dir="ltr" className="rounded bg-paper px-1.5 font-semibold">{user.publicId}</code></li>
                <li>{t.ftPayStep3}</li>
              </ol>
              <p className="flex items-center gap-2 text-sm"><span className="font-semibold text-muted">{t.payMethod}</span> <span className="chip bg-accent-tint font-semibold text-accent-hover" dir="ltr">Whish Money</span></p>
              <label className="field-label">
                {t.payRef}
                <input className="field" dir="ltr" required pattern="[A-Za-z0-9\-]{4,40}" value={reference} onChange={(e) => setReference(e.target.value)} />
                <span className="label-hint">{t.err.refInvalid}</span>
              </label>
              <p className="text-xs text-muted">{t.ftNoRefund}</p>
              <button className="btn-primary self-start" disabled={busy === 'send'}>
                {busy === 'send' && <LoaderCircle aria-hidden className="animate-spin" />} {t.ftSend}
              </button>
            </form>
          )}
        </>
      )}
      {f.list.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-rule pt-4">
          <h3 className="font-semibold">{t.ftHistory}</h3>
          <ul className="flex flex-col gap-2">
            {f.list.map((x) => (
              <li key={x._id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-paper px-4 py-2.5 text-sm">
                <span className={pill[x.state] ?? 'pill-quiet'}>{t.ftState[x.state] ?? x.state}</span>
                <span className="font-semibold">{t.regions[x.region]}</span>
                <span>{t.ftDays(x.days)}</span>
                {x.free ? <span className="text-muted">{t.ftFree}</span> : <span className="tabular-nums text-muted">${amount(x.amount)}</span>}
                {x.state === 'scheduled' && <span className="text-muted">{t.ftFrom(date(x.startsAt))}</span>}
                {['active', 'scheduled'].includes(x.state) && <span className="text-muted">{t.ftUntil(date(x.endsAt))}</span>}
                {x.state === 'active' && <span className="font-semibold text-accent-hover">{t.ftDaysLeft(x.daysLeft)}</span>}
                {x.state === 'pending' && (
                  <button className="btn-ghost ms-auto min-h-0 py-1" onClick={() => withdraw(x._id)} disabled={busy === x._id}>{t.ftWithdraw}</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </More></section>
  )
}

export default function PublicProfilePanel({ reload: reloadAccount }) {
  const { user } = useAuth()
  const { t, tr, lang } = useLang()
  const [data, setData] = useState(null)
  const [form, setForm] = useState(null)
  const [listed, setListed] = useState(false)
  const [featured, setFeatured] = useState([])
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')
  const [cropFile, setCropFile] = useState(null)
  const fileRef = useRef(null)
  const [openReport, reportDialog] = useReport('/physio/notes', () => load())

  const load = useCallback(async () => {
    try {
      const d = await api('/physio/public-profile')
      setData(d)
      return d
    } catch (err) {
      setError(err.message)
      return null
    }
  }, [])

  useEffect(() => {
    load().then((d) => {
      if (!d) return
      const { featuredNoteIds, photoKey, ...rest } = d.profile // eslint-disable-line no-unused-vars
      setForm({ ...rest, years: rest.years ?? '' })
      setListed(d.base.listed)
      setFeatured(featuredNoteIds)
    })
  }, [load])

  if (!data || !form) {
    return error ? <p role="alert" className="alert-error">{tr(error)}</p> : <div className="skeleton h-96" aria-busy="true" aria-label={t.loading} />
  }

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const toggleSpecialty = (s) => set('specialties', form.specialties.includes(s) ? form.specialties.filter((x) => x !== s) : [...form.specialties, s])

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setSaving('profile')
    try {
      if (listed !== data.base.listed) await api('/physio/profile', { method: 'PUT', body: { listed } })
      await api('/physio/public-profile', { method: 'PUT', body: { ...form, years: form.years === '' ? null : Number(form.years), lang } })
      await load()
      await reloadAccount?.()
      toast.success(t.ppSaved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving('')
    }
  }

  const uploadPhoto = async (blob) => {
    setSaving('photo')
    setError('')
    try {
      const body = new FormData()
      body.append('file', blob, blob.type === 'image/webp' ? 'photo.webp' : 'photo.jpg')
      await api('/physio/photo', { method: 'POST', body })
      setCropFile(null)
      await load()
      toast.success(t.ppPhotoSaved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving('')
    }
  }
  const removePhoto = async () => {
    setSaving('photo')
    try {
      await api('/physio/photo', { method: 'DELETE' })
      await load()
      toast.success(t.ppPhotoRemoved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving('')
    }
  }

  const toggleFeatured = async (id) => {
    const next = featured.includes(id) ? featured.filter((x) => x !== id) : [...featured, id]
    if (next.length > 3) return toast.error(t.ppPickMax)
    const before = featured
    setFeatured(next)
    try {
      await api('/physio/featured-notes', { method: 'PUT', body: { ids: next } })
      await load()
      toast.success(t.ppNotesSaved)
    } catch (err) {
      setFeatured(before)
      setError(err.message)
    }
  }

  // The card as patients would see it, from what is typed right now
  const preview = {
    ...data.preview,
    title: form.title || null, area: form.area || null,
    years: form.years === '' ? null : Number(form.years),
    specialties: form.specialties, homeVisits: form.homeVisits, online: form.online,
  }
  // The same rules as the server (data/directory.js profileMissing), live as the form changes
  const missing = [
    !data.base.verified && 'verified',
    !listed && 'listed',
    !data.base.region && 'region',
    form.years === '' && 'years',
  ].filter(Boolean)

  return (
    <div className="stagger flex flex-col gap-6">
      <section className={`panel flex flex-col gap-4 ${data.isPublic ? 'bg-accent-tint/60' : ''}`}>
        <p className={data.isPublic ? 'pill-ok self-start' : 'pill-wait self-start'}>
          {data.isPublic ? <BadgeCheck aria-hidden /> : <EyeOff aria-hidden />} {data.isPublic ? t.ppLive : t.ppNotLive}
        </p>
        <p className="text-muted">{t.ppIntro}</p>
        {!data.isPublic && (
          <div>
            <h2 className="mb-2 font-semibold">{t.ppChecklist}</h2>
            <Checklist missing={missing} />
          </div>
        )}
      </section>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <form onSubmit={save} onInvalidCapture={(e) => { e.preventDefault(); reveal(e.currentTarget.querySelector(':invalid:not(fieldset)')) }} className="panel flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={user.name} photoKey={data.profile.photoKey} size="h-20 w-20 text-2xl" />
            <div className="flex flex-col gap-2">
              <span className="font-semibold">{t.ppPhoto}</span>
              <span className="text-xs text-muted">{t.ppPhotoHelp}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()} disabled={saving === 'photo'}>
                  {saving === 'photo' ? <LoaderCircle aria-hidden className="animate-spin" /> : <Camera aria-hidden />} {data.profile.photoKey ? t.ppPhotoChange : t.ppPhotoChoose}
                </button>
                {data.profile.photoKey && <button type="button" className="btn-danger" onClick={removePhoto} disabled={saving === 'photo'}><Trash2 aria-hidden /> {t.ppPhotoRemove}</button>}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setCropFile(f) }} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">
              {t.ppDisplayName}
              <input className="field" value={user.name} readOnly aria-readonly="true" />
              <span className="text-xs font-normal">{t.ppDisplayNameHelp}</span>
            </label>
            <label className="field-label">
              {t.ppTitle}
              <input className="field" maxLength={60} placeholder={t.ppTitlePh} value={form.title} onChange={(e) => set('title', e.target.value)} dir="auto" />
            </label>
            <label className="field-label">
              {t.ppArea}
              <input className="field" maxLength={60} value={form.area} onChange={(e) => set('area', e.target.value)} dir="auto" />
              <span className="text-xs font-normal">{t.ppAreaHelp}</span>
            </label>
            <label className="field-label">
              {t.ppYears}
              <input className="field" type="number" inputMode="numeric" min="0" max="60" step="1" required value={form.years}
                onChange={(e) => set('years', e.target.value)} />
              <span className="label-hint">{t.err.dirYears}</span>
            </label>
          </div>

          <p className="well text-sm">
            {t.ppFromVerification} <Link className="link" to="/?tab=verification">{t.ppEditThere}</Link>
          </p>

          <fieldset>
            <legend className="mb-1 text-sm font-semibold text-muted">{t.ppSpecialties}</legend>
            <p className="mb-2 text-xs text-muted">{t.ppSpecialtiesHelp(MAX_SPECIALTIES - form.specialties.length)}</p>
            <div className="flex flex-wrap gap-2">
              {SPECIALTIES.map((s) => (
                <label key={s} className="chip-toggle">
                  <input type="checkbox" className="sr-only" checked={form.specialties.includes(s)} onChange={() => toggleSpecialty(s)}
                    disabled={!form.specialties.includes(s) && form.specialties.length >= MAX_SPECIALTIES} />
                  {t.specialtyNames[s]}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="field-label">
            {t.ppBio}
            <textarea className="field min-h-[7rem]" maxLength={BIO_MAX} value={form.bio} onChange={(e) => set('bio', e.target.value)} dir="auto" lang={lang} />
            <span className="text-xs font-normal">{t.ppBioHelp(BIO_MAX - form.bio.length)}</span>
          </label>

          <More label={t.care.simple.options} hint={[form.clinicAddress.trim() && t.ppClinicAddress, form.mapUrl.trim() && t.ppMapUrl, form.homeVisits && t.ppHomeVisits, form.online && t.ppOnline, form.whatsapp && 'WhatsApp'].filter(Boolean).join(' · ')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">
              {t.ppClinicAddress}
              <input className="field" maxLength={120} value={form.clinicAddress} onChange={(e) => set('clinicAddress', e.target.value)} dir="auto" />
            </label>
            <label className="field-label">
              {t.ppMapUrl}
              <input className="field" type="url" dir="ltr" maxLength={300} pattern="https://.+" placeholder="https://" value={form.mapUrl} onChange={(e) => set('mapUrl', e.target.value)} />
              <span className="label-hint">{t.err.dirMapHttps}</span>
              <span className="text-xs font-normal">{t.ppMapHelp}</span>
            </label>
          </div>
          <div className="flex flex-col gap-2">
            <label className="consent"><input type="checkbox" checked={form.homeVisits} onChange={(e) => set('homeVisits', e.target.checked)} /><span>{t.ppHomeVisits}</span></label>
            <label className="consent"><input type="checkbox" checked={form.online} onChange={(e) => set('online', e.target.checked)} /><span>{t.ppOnline}</span></label>
            <label className="consent">
              <input type="checkbox" checked={form.whatsapp} disabled={!data.base.phone} onChange={(e) => set('whatsapp', e.target.checked)} />
              <span>{t.ppWhatsapp}{!data.base.phone && <span className="block text-xs text-muted">{t.ppWhatsappNoPhone}</span>}</span>
            </label>
          </div>
          </More>

          <label className="consent rounded-2xl bg-paper p-4">
            <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} />
            <span><b>{t.ppConsent}</b><span className="block text-sm text-muted">{t.ppConsentHelp}</span></span>
          </label>

          <button className="btn-primary self-start" disabled={saving === 'profile'}>
            {saving === 'profile' && <LoaderCircle aria-hidden className="animate-spin" />} {t.ppSave}
          </button>
        </form>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-24 lg:self-start">
          <h2 className="section-title mb-0">{t.ppPreview}</h2>
          <p className="text-sm text-muted">{t.ppPreviewHelp}</p>
          <PhysioCard p={preview} preview />
        </aside>
      </div>

      <section className="panel py-3 sm:py-4"><More label={t.ppNotesTitle} hint={data.notes.length}>
        <p className="text-sm text-muted">{t.ppNotesHelp}</p>
        {data.notes.length === 0 ? <p className="well text-sm text-muted">{t.ppNoNotes}</p> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.notes.map((n) => {
              const on = featured.includes(String(n._id))
              const can = n.allowFeature && !n.hidden
              return (
                <li key={n._id}>
                  <NoteItem n={n} featured={on} onReport={n.reportedByMe ? undefined : openReport}>
                    <div className="flex flex-wrap items-center gap-2 border-t border-ink/5 pt-2">
                      {n.hidden ? <span className="pill-bad text-xs"><EyeOff aria-hidden /> {t.ppHidden}</span>
                        : !n.allowFeature ? <span className="text-xs text-muted">{t.ppNoConsent}</span>
                          : (
                            <button type="button" className={on ? 'btn-secondary min-h-0 py-1.5' : 'btn-primary min-h-0 py-1.5'} onClick={() => toggleFeatured(String(n._id))} disabled={!can} aria-pressed={on}>
                              <Star aria-hidden className={on ? 'fill-amber text-amber' : ''} /> {on ? t.ppUnfeature : t.ppFeature}
                            </button>
                          )}
                      {on && <span className="pill-ok text-xs">{t.ppFeaturedOn}</span>}
                      {n.reportedByMe && <span className="pill-quiet text-xs"><Flag aria-hidden /> {t.ppReported}</span>}
                    </div>
                  </NoteItem>
                </li>
              )
            })}
          </ul>
        )}
      </More></section>

      <Featuring data={data} base={data.base} reload={load} />

      {cropFile && <PhotoCropper file={cropFile} busy={saving === 'photo'} onCancel={() => setCropFile(null)} onDone={uploadPhoto} />}
      {reportDialog}
    </div>
  )
}
