// =============================================================================
// format.js — how names, days, doses and results are written, the same for the
// patient, the physio, the printed reports and the sample pages.
// t: uiStrings(lang), locale: AppLanguage's locale. Text lives in i18n/care.js.
// =============================================================================

import { sessionStats } from '../pose/sessionStats.js'

const isCustom = (id) => String(id).startsWith('custom:')

// The name to show for an exercise or a past session. Built-in exercises: the
// name in the reader's language (they are never renamed). Physio-made ones: the
// name on the record, so a later rename or removal changes nothing; then the
// list this person may see. An internal id is never shown.
export function exerciseName(x, { names = {}, catalog, t }) {
  const id = x.exerciseId
  return names[id] ?? x.exerciseName ?? x.name ?? catalog?.exercises.find((e) => e.id === id)?.name
    ?? (isCustom(id) ? t.care.customExercise : t.care.unavailableExercise)
}

// "2026-12-16" is a day, not a moment: formatted without a time zone shift
export const fmtDay = (date, locale, options = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
export const fmtWeekday = (date, locale, weekday = 'long') => fmtDay(date, locale, { weekday })
export const fmtWhen = (at, locale, timeZone, options = { dateStyle: 'medium', timeStyle: 'short' }) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(at))
// 0 = Sunday. The first of January 2023 was a Sunday.
export const weekdayName = (n, locale, weekday = 'long') => fmtDay(`2023-01-0${n + 1}`, locale, { weekday })

export const dose = (a, t) => ((a.sets ?? 1) > 1 ? t.care.setsOf(a.sets, a.reps) : t.care.repsOnly(a.reps))
export const angles = (a, t) => t.care.fromTo(a.startAngle, a.targetAngle)

export function scheduleText(schedule, t, locale) {
  if (schedule?.mode === 'weekly') return t.care.weeklyGoal(schedule.perWeek)
  if (schedule?.mode !== 'days') return t.care.noFixedDays
  const monday = [...schedule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(monday.map((d) => weekdayName(d, locale)))
}

// The counts of a session in words, and what must be said about them.
// planned = sets × reps of that day's plan. Never rescored, never shortened.
export function sessionFacts(session, t) {
  const plan = session.plan ?? {}
  const s = sessionStats(session)
  const recorded = session.totalReps ?? s.total
  const reached = session.goodReps ?? s.good
  const planned = plan.reps ? plan.reps * (plan.sets ?? 1) : null
  const self = session.source === 'self_report'
  const measured = !self && recorded > 0
  const text = self ? (session.reportedReps != null ? t.care.selfReps(session.reportedReps) : t.care.selfReport)
    : measured ? (planned ? t.care.counts(planned, recorded, reached) : t.care.countsNoPlan(recorded, reached)) : t.care.nothingMeasured
  const notes = []
  if (measured && planned && recorded > planned) notes.push(t.care.extra(recorded - planned))
  if (session.trackingGaps > 0) notes.push(t.care.gaps(session.trackingGaps))
  if (measured && !s.peaks.length) notes.push(t.care.noBars)
  return { planned, recorded, reached, measured, self, text, notes, stats: s, grows: (plan.targetAngle ?? 0) >= (plan.startAngle ?? 0) }
}

// Two sessions can sit side by side only if they measured the same thing the same way
export const comparable = (a, b) => a.exerciseId === b.exerciseId && a.side === b.side && (a.source ?? 'camera') === 'camera' &&
  (b.source ?? 'camera') === 'camera' && a.totalReps > 0 && b.totalReps > 0 && (a.measure ?? 'pose-angle-1') === (b.measure ?? 'pose-angle-1')
