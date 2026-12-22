// =============================================================================
// todayState.js — the ONE thing the patient's home page asks for now.
// Pure, tested. Returns { state, …facts }; the texts are t.care.today.<state>Title/
// Text/Go. The day and week rules are in shared/schedule.js.
// =============================================================================

import { programChanges } from '../shared/program.js'
import { addDays, daysBetween, exerciseProgress, localDate, sessionDay, versionOn, weekStart, weekView } from '../shared/schedule.js'

export const GAP_DAYS = 14 // this long without any record: a "welcome back" before anything else

// A result that is still on this device, in the shape of a saved one
export const asSession = (summary) => ({
  ...summary, totalReps: summary.reps?.length ?? 0, goodReps: (summary.reps ?? []).filter((r) => r.reachedTarget).length, onDevice: true,
})

/**
 * plan    = GET /patient/plan
 * waiting = summaries on this device that were not sent yet
 * canStart: only then may an exercise be started, on this page or in the routine
 * linked  = has a physiotherapist;  welcomed = the "welcome back" was already dismissed
 */
export function todayState(args) {
  const now = situation(args)
  return { ...now, canStart: now.exercises.length > 0 && !['unlinked', 'noplan', 'paused', 'ended', 'changed'].includes(now.state) }
}
function situation({ plan, waiting = [], linked, welcomed = false, now = new Date() }) {
  const { programs, pauses, timeZone: tz, skips } = plan
  const today = localDate(now, tz)
  const known = new Set(plan.sessions.map((s) => s.clientId).filter(Boolean))
  const sessions = [...plan.sessions, ...waiting.filter((s) => !known.has(s.clientId)).map(asSession)]
  const program = versionOn(programs, today)
  const week = weekView({ programs, pauses, sessions, skips, today, tz })
  const mine = sessions.filter((s) => sessionDay(s, tz) === today)
  const exercises = program?.exercises ?? []
  const progress = exerciseProgress(exercises, mine)
  const day = week.days.find((d) => d.date === today).status
  const base = { today, week, program, exercises, progress, sessions: mine, next: week.next }
  const is = (state, more) => ({ ...base, state, ...more })

  if (!linked) return is('unlinked')
  // A break, the end or a change of the plan comes before anything else: nothing may
  // be started then, whatever else is new. (Unread messages are shown next to it.)
  if (!exercises.length) return plan.unread > 0 ? is('reply') : is('noplan', { upcoming: programs.find((p) => p.effectiveFrom > today && p.exercises.length) ?? null })
  const pause = (pauses ?? []).find((p) => p.from <= today && (!p.until || today <= p.until))
  if (pause) return is('paused', { until: pause.until ?? null })
  if (program.schedule?.endDate && today > program.schedule.endDate) return is('ended')
  const changes = unseenChanges(plan, program)
  if (changes.length) return is('changed', { changes })
  if (plan.unread > 0) return is('reply')

  const done = progress.filter((x) => x.state === 'done').length
  if (day === 'completed') return is('complete')
  if (day === 'stopped') return is('stopped', { pending: mine.some((s) => s.onDevice && s.endReason === 'stopped') })
  if (day === 'partial') return is('partial', { done })
  if (day === 'skipped') return is('skipped')
  if (!welcomed && plan.lastActivity && !mine.length && daysBetween(localDate(plan.lastActivity, tz), today) >= GAP_DAYS) return is('gap')
  if (day === 'due') return is('due')
  if (day === 'rest') return is('rest')
  if (program.schedule?.type === 'weekly') return is(week.completed >= week.goal ? 'weekDone' : 'weekly')
  return is('assigned')
}

// What is different from the version this patient last looked at: several versions may
// have been published since. The very first plan is not a "change".
export function unseenChanges(plan, program) {
  const seen = plan.planSeen == null ? plan.programs[0] : [...plan.programs].reverse().find((p) => p.version <= plan.planSeen) ?? plan.programs[0]
  return program?.version > (seen?.version ?? 0) ? programChanges(seen, program) : []
}
export const lastWeek = (today) => addDays(weekStart(today), -7)
