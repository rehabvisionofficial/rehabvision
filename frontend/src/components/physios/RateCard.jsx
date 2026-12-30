// =============================================================================
// RateCard.jsx — "Rate your physiotherapist" on the patient's home page.
// Shown once the patient can rate (a completed session with that physio),
// then "Edit your rating". After the 3rd session, a gentle prompt if not rated.
// Physios the patient saw before (sessions, now unlinked) can still be rated,
// edited or deleted: the rating describes past care.
//
// Animation: stars pop one by one (StarInput); on submit the stars shimmer,
// then a check mark draws in with "Thank you" and ~1 s of teal/amber confetti.
// With "reduce motion": instant states, no confetti.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { More } from '../More'
import { Avatar, Confetti, StarInput, StarsStatic, reducedMotion } from './parts'
import useConfirm from '../useConfirm'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'

const NOTE_MAX = 500

// Same rule as the server (backend/src/data/directory.js shortName)
const shortName = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return ''
  return parts.length > 1 ? `${parts[0]} ${[...parts[parts.length - 1]][0].toUpperCase()}.` : parts[0]
}

function Thanks() {
  const { t } = useLang()
  return (
    <div role="status" className="relative flex flex-col items-center gap-2 py-4 text-center">
      <Confetti />
      <svg viewBox="0 0 52 52" className="check-draw h-14 w-14 animate-pop" aria-hidden>
        <circle cx="26" cy="26" r="24" className="fill-accent" />
        <path d="M15 27l7 7 15-15" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="text-xl font-semibold">{t.rateThanks}</p>
      <p className="text-sm text-muted">{t.rateThanksSub}</p>
    </div>
  )
}

function RateForm({ item, onSaved }) {
  const { user } = useAuth()
  const { t, tr, lang, locale } = useLang()
  const r = item.rating
  const [editing, setEditing] = useState(!r)
  const [stars, setStars] = useState(r?.stars ?? 0)
  const [note, setNote] = useState(r?.note ?? '')
  const [showName, setShowName] = useState(r?.showName ?? false)
  const [allowFeature, setAllowFeature] = useState(r?.allowFeature ?? false)
  const [phase, setPhase] = useState('idle') // idle | saving | sweep | thanks
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const submit = async (e) => {
    e.preventDefault()
    if (!stars) return setError(t.rateStarsRequired)
    setError('')
    setPhase('saving')
    try {
      await api(`/directory/ratings/${item.physio.publicId}`, {
        method: 'PUT', body: { stars, note, showName, allowFeature, lang },
      })
      if (reducedMotion()) {
        setPhase('thanks')
      } else {
        setPhase('sweep') // the light sweeps across the stars, then the thank-you
        await new Promise((res) => setTimeout(res, 650))
        setPhase('thanks')
      }
      setTimeout(() => { setPhase('idle'); setEditing(false); onSaved() }, 2200)
    } catch (err) {
      setPhase('idle')
      setError(err.message)
    }
  }

  const remove = async () => {
    const ok = await confirm({ title: t.rateDeleteTitle, message: t.rateDeleteMsg, confirmLabel: t.rateDelete })
    if (!ok) return
    try {
      await api(`/directory/ratings/${item.physio.publicId}`, { method: 'DELETE' })
      toast.success(t.rateDeleted)
      setStars(0); setNote(''); setShowName(false); setAllowFeature(false)
      setEditing(true)
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  if (phase === 'thanks') return <Thanks />

  if (!editing && r) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <StarsStatic value={r.stars} label={t.starsChosen(r.stars)} />
          <span className="text-xs text-muted">{t.rateUpdatedOn(date(r.updatedAt))}</span>
        </div>
        {r.note && <p className="well whitespace-pre-line text-sm" dir="auto">{r.note}</p>}
        {r.hidden && <p className="notice bg-amber-tint text-sm text-amber-ink">{t.rateHiddenNote}</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => setEditing(true)}><Pencil aria-hidden /> {t.rateEdit}</button>
          <button className="btn-danger" onClick={remove}><Trash2 aria-hidden /> {t.rateDelete}</button>
        </div>
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
        {confirmDialog}
      </div>
    )
  }

  const busy = phase !== 'idle'
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-muted">{t.rateStarsLabel}</legend>
        <StarInput value={stars} onChange={(n) => { setStars(n); setError('') }} sweep={phase === 'sweep'} disabled={busy} />
      </fieldset>
      <label className="field-label">
        {t.rateNote}
        <textarea className="field min-h-[6rem]" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} dir="auto" lang={lang} disabled={busy} />
        <span className="text-xs font-normal">{t.rateNoteHelp(NOTE_MAX - note.length)}</span>
      </label>
      {note.trim() && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-muted">{t.rateShowAs}</legend>
            <label className="consent"><input type="radio" name={`show-${item.physio.publicId}`} checked={showName} onChange={() => setShowName(true)} disabled={busy} /><span>{t.rateShowName(shortName(user.name))}</span></label>
            <label className="consent"><input type="radio" name={`show-${item.physio.publicId}`} checked={!showName} onChange={() => setShowName(false)} disabled={busy} /><span>{t.rateAnonymous}</span></label>
          </fieldset>
          <label className="consent">
            <input type="checkbox" checked={allowFeature} onChange={(e) => setAllowFeature(e.target.checked)} disabled={busy} />
            <span>{t.rateAllowFeature}</span>
          </label>
        </>
      )}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>
          {phase === 'saving' && <LoaderCircle aria-hidden className="animate-spin" />} {r ? t.rateUpdate : t.rateSubmit}
        </button>
        {r && <button type="button" className="btn-secondary" onClick={() => setEditing(false)} disabled={busy}>{t.cancel}</button>}
      </div>
    </form>
  )
}

export default function RateCard({ refreshKey }) {
  const { t } = useLang()
  const [data, setData] = useState(null)

  const load = useCallback(() => api('/directory/ratings/mine').then(setData).catch(() => setData({ items: [] })), [])
  useEffect(() => { load() }, [load, refreshKey])

  if (!data) return null
  const eligible = data.items.filter((i) => i.canRate)
  if (!eligible.length) return null
  const current = eligible.find((i) => i.current)
  const past = eligible.filter((i) => !i.current)
  const prompt = current && !current.rating && current.sessions >= data.promptAfter

  return (
    // open only when it is time to ask (after a few sessions)
    <More className={`panel py-3 sm:py-4 ${prompt ? 'ring-2 ring-amber/70' : ''}`} label={current?.rating ? t.rateEdit : t.rateTitle} open={prompt}>
      {current && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={current.physio.name} photoKey={current.physio.photoKey} size="h-11 w-11 text-sm" />
            <div>
              <p className="font-semibold">{current.physio.name}</p>
              {current.physio.title && <p className="text-sm text-muted" dir="auto">{current.physio.title}</p>}
            </div>
          </div>
          {prompt
            ? <p className="notice bg-amber-tint text-sm text-amber-ink"><Sparkles aria-hidden /> {t.ratePrompt(current.physio.name)}</p>
            : !current.rating && <p className="text-sm text-muted">{t.rateIntro(current.physio.name)}</p>}
          <RateForm key={current.physio.publicId} item={current} onSaved={load} />
        </div>
      )}
      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">{t.ratePastTitle} ({past.length})</summary>
          <ul className="mt-4 flex flex-col gap-6">
            {past.map((item) => (
              <li key={item.physio.publicId} className="flex flex-col gap-3 border-t border-rule pt-4 first:border-0 first:pt-0">
                <p className="flex items-center gap-3 font-semibold">
                  <Avatar name={item.physio.name} photoKey={item.physio.photoKey} size="h-9 w-9 text-xs" /> {item.physio.name}
                </p>
                <RateForm item={item} onSaved={load} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </More>
  )
}
