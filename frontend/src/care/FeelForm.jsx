// =============================================================================
// FeelForm.jsx — after an exercise: pain, difficulty, what got in the way, a
// problem, a note. Everything is optional and nothing is pre-selected, so an
// unanswered question is stored as unanswered and never as "no pain".
// =============================================================================

import { useState } from 'react'
import { LoaderCircle, Save } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { BARRIERS, HIGH_PAIN } from '../shared/review.js'

export function Choices({ legend, name, options, value, onChange, help }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-ink">{legend}</legend>
      {help && <p className="mb-2 text-sm text-muted">{help}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map(([v, label]) => (
          <label key={String(v)} className={`choice ${value === v ? 'choice-on' : ''}`}>
            <input type="radio" name={name} className="sr-only" checked={value === v} onChange={() => onChange(v)} /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function PainScale({ value, onChange, name = 'pain' }) {
  const { t } = useLang()
  const c = t.care
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold text-ink">{c.painQ}</legend>
      <p className="mb-3 text-sm text-muted">{c.painNone}</p>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" dir="ltr">
        {Array.from({ length: 11 }, (_, n) => (
          <label key={n} className={`choice justify-center px-0 ${value === n ? (n >= HIGH_PAIN ? 'choice-on !bg-danger !ring-danger' : 'choice-on') : ''}`}>
            <input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} />{n}
          </label>
        ))}
      </div>
      <label className={`choice mt-1.5 w-fit ${value === null ? 'choice-on' : ''}`}>
        <input type="radio" name={name} className="sr-only" checked={value === null} onChange={() => onChange(null)} /> {c.painSkip}
      </label>
    </fieldset>
  )
}

export default function FeelForm({ onSave, stopped }) {
  const { t } = useLang()
  const c = t.care
  const [r, setR] = useState({ painScore: undefined, difficulty: null, barrier: null, incident: '', note: '' })
  const [busy, setBusy] = useState(false)
  const set = (patch) => setR((x) => ({ ...x, ...patch }))
  const answers = Object.fromEntries(Object.entries({ ...r, incident: r.incident.trim(), note: r.note.trim() }).filter(([, v]) => v != null && v !== ''))
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    await onSave(answers)
    setBusy(false)
  }
  return (
    <form onSubmit={submit} className="panel flex flex-col gap-6" aria-labelledby="feel-title">
      <div>
        <h3 id="feel-title" className="text-xl font-semibold">{c.feel}</h3>
        <p className="text-sm text-muted">{c.feelOptional}</p>
      </div>
      <PainScale value={r.painScore} onChange={(painScore) => set({ painScore })} />
      {r.painScore >= HIGH_PAIN && <p role="alert" className="alert-error">{t.painHigh}</p>}
      <Choices legend={c.difficultyQ} name="difficulty" options={['easy', 'right', 'hard'].map((k) => [k, c.difficulty[k]])} value={r.difficulty} onChange={(difficulty) => set({ difficulty })} />
      {stopped && <Choices legend={c.barrierQ} name="barrier" options={BARRIERS.map((k) => [k, c.barriers[k]])} value={r.barrier} onChange={(barrier) => set({ barrier })} />}
      <label className="field-label text-ink">{c.incidentQ}
        <textarea className="field min-h-[4.5rem]" maxLength={500} placeholder={t.incidentPlaceholder} value={r.incident} onChange={(e) => set({ incident: e.target.value })} dir="auto" />
      </label>
      <label className="field-label text-ink">{c.noteQ}
        <textarea className="field min-h-[4.5rem]" maxLength={500} value={r.note} onChange={(e) => set({ note: e.target.value })} dir="auto" />
      </label>
      <p className="text-sm text-muted">{c.limits}</p>
      <button className="btn-secondary btn-lg self-start" disabled={busy || !Object.keys(answers).length}>
        {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />} {c.reportGo}
      </button>
    </form>
  )
}
