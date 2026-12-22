// =============================================================================
// coachFlow.js — the steps of ONE exercise on the camera screen, as a plain
// reducer (no React, no camera), so every path can be tested.
//
//   explain -> setup -> active <-> paused
//                         |  \-> rest -> active (next set, only when the patient says so)
//                         \-> done (the last planned repetition ends it by itself)
//   stopped can be reached from anywhere
//
// Nothing starts by itself: not the camera, not counting, not the next set.
// Repetitions already counted are never lost by pausing, a lost picture or
// leaving the page, and nothing is counted beyond what was planned.
// =============================================================================

export const MIN_GAP_MS = 1000 // a shorter loss of sight is just a flicker

// already: repetitions of this exercise done earlier today (picking up again)
export function startFlow(assignment, already = 0) {
  const perSet = assignment.reps
  const sets = assignment.sets ?? 1
  const before = already > 0 && already < perSet * sets ? already : 0
  return {
    phase: 'explain', sets, perSet, set: Math.floor(before / perSet) + 1, inSet: before % perSet,
    before, counted: 0, seen: false, away: false, lostSince: null, gaps: 0, lostMs: 0,
  }
}

const endGap = (s, now) => {
  if (s.lostSince === null) return s
  const ms = now - s.lostSince
  return ms >= MIN_GAP_MS ? { ...s, lostSince: null, gaps: s.gaps + 1, lostMs: s.lostMs + ms } : { ...s, lostSince: null }
}
const go = (s, phase, now) => ({ ...endGap(s, now), phase })

export function coachFlow(s, event) {
  const now = event.now ?? 0
  switch (event.type) {
    case 'open': return s.phase === 'explain' ? { ...s, phase: 'setup', seen: false } : s
    case 'seen':
      if (event.seen === s.seen) return s
      if (s.phase !== 'active') return { ...s, seen: event.seen }
      return event.seen ? { ...endGap(s, now), seen: true } : { ...s, seen: false, lostSince: now }
    // Only when the camera sees the patient
    case 'ready': return s.phase === 'setup' && s.seen ? { ...s, phase: 'active', away: false } : s
    case 'rep': {
      if (s.phase !== 'active') return s
      const next = { ...s, counted: s.counted + 1, inSet: s.inSet + 1 }
      if (next.inSet < s.perSet) return next
      return s.set >= s.sets ? go(next, 'done', now) : { ...go(next, 'rest', now), set: s.set + 1, inSet: 0, restFrom: now }
    }
    case 'pause': return s.phase === 'active' ? go(s, 'paused', now) : s
    // The page went to the background or the camera stopped: the camera is off now
    case 'away': return ['active', 'paused', 'rest', 'setup'].includes(s.phase) ? { ...go(s, 'paused', now), away: true, seen: false } : s
    case 'resume': // with the camera off, the patient first gets back into the picture
      return s.phase === 'paused' ? { ...s, phase: s.away ? 'setup' : 'active' } : s
    case 'next': return s.phase === 'rest' ? { ...s, phase: 'active' } : s
    case 'stop': return ['done', 'stopped'].includes(s.phase) ? s : go(s, 'stopped', now)
    default: return s
  }
}

export const plannedTotal = (s) => s.perSet * s.sets
export const doneTotal = (s) => s.before + s.counted
export const restLeft = (s, restSec, now) => Math.max(0, Math.ceil((restSec ?? 0) - (now - (s.restFrom ?? now)) / 1000))

// getUserMedia's error -> which help to show
export function cameraProblem(error, hasCameraApi = true) {
  if (!hasCameraApi) return 'unsupported'
  const name = error?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'missing'
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy'
  return 'unknown'
}

// Body point numbers -> the parts to name on screen
const PART = { 11: 'shoulder', 12: 'shoulder', 13: 'elbow', 14: 'elbow', 15: 'wrist', 16: 'wrist', 23: 'hip', 24: 'hip', 25: 'knee', 26: 'knee', 27: 'ankle', 28: 'ankle' }
export const partsOf = (points, model) => (model === 'hand' ? ['hand'] : [...new Set(points.map((p) => PART[p] ?? 'foot'))])
