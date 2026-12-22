// =============================================================================
// review.js — what goes on a physiotherapist's review list, and why.
// Pure functions; the SAME file is in backend/src/shared and frontend/src/shared
// (a test compares them).
//
// The rules are the ones the app already had (pain 7/10 or more, a reported
// problem, under half of the repetitions reaching the target), plus things a
// patient says themself (stopped early, camera trouble, a question). There is no
// risk score. "Too few sessions" only exists when a schedule says what to expect,
// and a missing record is worded as missing, never as "did not exercise".
//
// One item per session: its reasons stay together, with that session's own time.
// A later, calmer session never changes or hides it.
// =============================================================================

import { addDays, weekView } from './schedule.js'

export const HIGH_PAIN = 7
export const MIN_QUALITY = 0.5
export const ROLLING_DAYS = 7
export const BARRIERS = ['time', 'discomfort', 'unclear', 'camera', 'equipment', 'other']
// Most urgent first; used for sorting only
export const REASONS = ['incident', 'pain', 'stopped', 'discomfort', 'question', 'unclear', 'camera', 'equipment', 'low_target', 'no_reps', 'missed', 'quiet']
export const urgency = (item) => Math.min(...(item.reasons ?? []).map((r) => REASONS.indexOf(r)).filter((i) => i >= 0), REASONS.length)
export const ACTIONS = ['acknowledge', 'handle', 'reopen']

export function sessionReasons(s) {
  const out = []
  if (s.incident) out.push('incident')
  if (typeof s.painScore === 'number' && s.painScore >= HIGH_PAIN) out.push('pain')
  if (s.endReason === 'stopped') out.push('stopped')
  if (s.note) out.push('question')
  if (['discomfort', 'unclear', 'camera', 'equipment'].includes(s.barrier)) out.push(s.barrier)
  return out
}

/**
 * Things seen over the last 7 days (rolling, today included) for one patient.
 * Returns [{ reason, key, ...facts }]; the key keeps one item per calendar week.
 */
export function periodSignals({ programs, pauses, sessions, recentFrom, skips, today, tz, assignedSince, week }) {
  const out = []
  // sessions: two calendar weeks, for the planned days; the rates look at the last 7 days only
  const recent = recentFrom ? sessions.filter((s) => new Date(s.performedAt) >= recentFrom) : sessions
  const total = recent.reduce((n, s) => n + (s.totalReps ?? 0), 0)
  const good = recent.reduce((n, s) => n + (s.goodReps ?? 0), 0)
  const camera = recent.filter((s) => s.source !== 'self_report')
  if (total > 0 && good / total < MIN_QUALITY) out.push({ reason: 'low_target', key: `low_target:${week}`, good, total })
  if (camera.length > 0 && total === 0 && !camera.some((s) => s.endReason === 'stopped')) out.push({ reason: 'no_reps', key: `no_reps:${week}`, sessions: camera.length })

  const from = addDays(today, 1 - ROLLING_DAYS)
  const days = [week, addDays(week, -7)].flatMap((start) => weekView({ programs, pauses, sessions, skips, today, tz, start }).days)
  const planned = days.filter((d) => d.planned && d.date >= from && d.date < today)
  const missed = planned.filter((d) => d.status === 'unlogged').map((d) => d.date).sort()
  if (missed.length) out.push({ reason: 'missed', key: `missed:${week}`, dates: missed, planned: planned.length })
  else if (!planned.length && programs.at(-1)?.exercises?.length && !recent.length && assignedSince && assignedSince <= from) {
    out.push({ reason: 'quiet', key: `quiet:${week}` })
  }
  return out
}
