// =============================================================================
// StopDialog.jsx — "Why are you stopping?" One tap answers it and saves what
// was done. Stopping is always fine: no warning, no second question.
// c: the coach texts (i18n/care.js, care.coach) in the coach's language.
// =============================================================================

import { useEffect, useRef } from 'react'

export const REASONS = ['pain', 'unwell', 'tired', 'time', 'camera', 'other']

export default function StopDialog({ open, c, onKeep, onReason }) {
  const ref = useRef(null)
  useEffect(() => { if (open) ref.current?.showModal() }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="stop-title" onCancel={(e) => { e.preventDefault(); onKeep() }}>
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <h2 id="stop-title" className="text-xl font-semibold">{c.stopTitle}</h2>
        <p className="text-sm">{c.stopText}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {REASONS.map((r) => <button key={r} type="button" className="btn-secondary btn-lg whitespace-normal" onClick={() => onReason(r)}>{c.reasons[r]}</button>)}
        </div>
        <button type="button" className="btn-ghost btn-lg" onClick={onKeep}>{c.keepGoing}</button>
      </div>
    </dialog>
  )
}
