// =============================================================================
// draft.js — the exercise being done right now, noted on this device after every
// repetition. If the app closes in the middle, the repetitions are saved as an
// interrupted exercise the next time it opens. A lock tells whether another tab
// is still doing it. Only numbers are kept, for this person, until they are sent.
// =============================================================================

import { saveSession } from '../api'

const key = (userId) => `routineDraft:${userId}`
const lock = (userId) => `routine-${userId}`
const OLD_MS = 30 * 60 * 1000 // without lock support: surely not running any more

export function keepDraft(userId, summary) {
  try { localStorage.setItem(key(userId), JSON.stringify({ at: Date.now(), summary })) } catch { /* storage blocked */ }
}
export function dropDraft(userId) {
  try { localStorage.removeItem(key(userId)) } catch { /* ignore */ }
}

// Held while the camera screen is open; returns the function that lets go
export function holdDraft(userId) {
  if (!navigator.locks) return () => {}
  let release
  navigator.locks.request(lock(userId), () => new Promise((r) => { release = r })).catch(() => {})
  let gone = false
  return () => { if (!gone) { gone = true; if (release) release(); else setTimeout(() => release?.(), 500) } }
}

export async function recoverDraft(userId) {
  let draft = null
  try { draft = JSON.parse(localStorage.getItem(key(userId))) } catch { /* ignore */ }
  if (!draft?.summary) return
  const save = async () => {
    const saving = saveSession(userId, draft.summary).catch(() => {}) // written to the waiting list at once
    dropDraft(userId)
    await saving
  }
  if (navigator.locks) await navigator.locks.request(lock(userId), { ifAvailable: true }, (free) => (free ? save() : null))
  else if (Date.now() - draft.at > OLD_MS) await save()
}
