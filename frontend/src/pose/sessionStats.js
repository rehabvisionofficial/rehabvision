// =============================================================================
// sessionStats.js — turns a saved session's numbers (the reps the pose model
// counted, see angles.js makeRepCounter) into the figures the patient sees on
// the summary screen after "Finish session" and in their session history.
// Works on the summary the coach hands over AND on sessions from the server.
// =============================================================================

// Does this exercise move towards bigger angles (e.g. bending a knee 0° -> 90°)
// or smaller ones (e.g. straightening it 90° -> 0°)?
const growsTowardsTarget = (plan) => (plan?.targetAngle ?? 0) >= (plan?.startAngle ?? 0)

/**
 * session = { plan: { startAngle, targetAngle, reps }, reps: [{ peakAngle, reachedTarget, t }] }
 * Returns {
 *   total, good          — reps counted / reps that reached the target
 *   planned              — reps the physio asked for, all sets together
 *   grows                — the angle gets bigger towards the target
 *   bestAngle            — the furthest angle reached towards the target (null if no reps)
 *   averageAngle         — average peak angle over all reps (null if no reps)
 *   bestProgress         — best rep as a share of the planned movement, 0–1+ (1 = target)
 *   durationSec          — first to last rep, in seconds (null with under 2 reps)
 *   peaks                — every rep's peak angle, in order (for the chart)
 * }
 */
export function sessionStats(session) {
  const plan = session?.plan ?? {}
  const reps = Array.isArray(session?.reps) ? session.reps : []
  const peaks = reps.map((r) => r.peakAngle).filter((a) => typeof a === 'number' && Number.isFinite(a))
  const good = reps.filter((r) => r.reachedTarget).length
  const grows = growsTowardsTarget(plan)

  const bestAngle = peaks.length ? (grows ? Math.max(...peaks) : Math.min(...peaks)) : null
  const averageAngle = peaks.length ? Math.round(peaks.reduce((a, b) => a + b, 0) / peaks.length) : null
  const range = (plan.targetAngle ?? 0) - (plan.startAngle ?? 0)
  const bestProgress = bestAngle == null || range === 0 ? null : Math.max(0, (bestAngle - plan.startAngle) / range)

  const times = reps.map((r) => r.t).filter((t) => typeof t === 'number' && Number.isFinite(t))
  const durationSec = times.length >= 2 ? Math.round((Math.max(...times) - Math.min(...times)) / 1000) : null

  return {
    // lists without single repetitions still have the server's totals
    total: reps.length || (session?.totalReps ?? 0),
    good: reps.length ? good : (session?.goodReps ?? 0),
    planned: plan.reps ? plan.reps * (plan.sets ?? 1) : null,
    grows,
    bestAngle,
    averageAngle,
    bestProgress,
    durationSec,
    peaks,
  }
}

// Share of good reps: 'good' (80%+), 'mixed' (50%+) or 'low' — the same
// thresholds the physio's session table uses for its colours.
export function qualityTone(good, total) {
  const ratio = total ? good / total : 0
  return ratio >= 0.8 ? 'good' : ratio >= 0.5 ? 'mixed' : 'low'
}

// Colours for each tone (Tailwind classes)
export const TONE_CLASS = {
  good: 'bg-accent-tint text-accent-hover',
  mixed: 'bg-amber-tint text-amber-ink',
  low: 'bg-danger-tint text-danger',
}

// Seconds -> "m:ss" (e.g. 75 -> "1:15"); digits read the same in every app language
export function formatDuration(sec) {
  if (sec == null) return null
  const m = Math.floor(sec / 60)
  return `${m}:${String(sec % 60).padStart(2, '0')}`
}
