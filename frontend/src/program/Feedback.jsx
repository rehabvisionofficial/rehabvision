// =============================================================================
// Feedback.jsx — after an exercise: how hard, pain 0-10, a short note. All of it
// is optional, and pain has no value until the person picks one: "nothing said"
// must never be saved as "no pain". 7+ or a note goes on the physio's review list.
// =============================================================================

import { useId, useState } from 'react'
import { useLang } from '../i18n/AppLanguage'

const scaleColor = (n) => (n >= 7 ? 'bg-danger' : n >= 4 ? 'bg-amber-ink' : 'bg-accent')

// value: { painScore, difficulty, incident }
export default function Feedback({ value, onChange }) {
  const { t } = useLang()
  const c = t.care
  const id = useId()
  const [note, setNote] = useState(Boolean(value.incident))
  const set = (patch) => onChange({ ...value, ...patch })
  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">{t.painQuestion}</legend>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" dir="ltr">
          {Array.from({ length: 11 }, (_, n) => (
            <label key={n} className="cursor-pointer rounded-xl has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-accent">
              <input type="radio" name={`${id}-pain`} className="sr-only" checked={value.painScore === n} onChange={() => set({ painScore: n })} />
              <span className={`grid h-11 place-items-center rounded-xl text-base font-semibold ${value.painScore === n ? `${scaleColor(n)} text-white` : 'bg-paper text-ink ring-1 ring-muted/50 hover:bg-accent-tint'}`}>{n}</span>
            </label>
          ))}
        </div>
        {value.painScore !== undefined && <button type="button" className="link mt-2 min-h-[2.75rem] text-sm" onClick={() => set({ painScore: undefined })}>{c.clearAnswer}</button>}
      </fieldset>
      {value.painScore >= 7 && <p role="alert" className="alert-error">{t.painHigh}</p>}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">{c.difficultyQ}</legend>
        <div className="grid grid-cols-3 gap-2">
          {['easy', 'ok', 'hard'].map((d) => (
            <button key={d} type="button" aria-pressed={value.difficulty === d} onClick={() => set({ difficulty: value.difficulty === d ? undefined : d })}
              className={`btn min-h-[2.75rem] whitespace-normal px-2 ${value.difficulty === d ? 'bg-accent text-white' : 'bg-paper text-ink ring-1 ring-muted/50'}`}>{c.difficulty[d]}</button>
          ))}
        </div>
      </fieldset>
      {note ? (
        <label className="field-label text-ink">
          {t.incidentLabel}
          <textarea className="field min-h-[5rem]" maxLength={500} dir="auto" placeholder={t.incidentPlaceholder} value={value.incident ?? ''} onChange={(e) => set({ incident: e.target.value })} />
        </label>
      ) : <button type="button" className="btn-secondary self-start" onClick={() => setNote(true)}>{t.incidentLabel}</button>}
    </div>
  )
}

export const cleanFeedback = (v) => {
  const out = Object.fromEntries(Object.entries({ ...v, incident: v.incident?.trim() }).filter(([, x]) => x !== undefined && x !== ''))
  return Object.keys(out).length ? out : null
}
