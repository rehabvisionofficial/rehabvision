// =============================================================================
// schedule.js — when exercises are planned, and what a day or week adds up to.
// Pure functions, no database and no React. The SAME file is in backend/src/shared
// and frontend/src/shared (the two are deployed separately); a test compares them.
//
// Dates are civil dates, "YYYY-MM-DD", in the program's own time zone. A session
// belongs to the day it was STARTED there, so crossing midnight, daylight saving
// changes or a phone in another country never moves it. Weeks run Monday to Sunday.
//
// program version = { version, effectiveFrom, endedOn?, exercises, schedule }
// schedule = { type: 'none' }                              no days set: "Assigned exercises"
//          | { type: 'days', days: [1..7], endDate? }      1 = Monday
//          | { type: 'weekly', perWeek: 1..7, endDate? }   a weekly goal, no fixed days
// =============================================================================

const DAY = 24 * 3600 * 1000
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const DEFAULT_TIME_ZONE = 'Asia/Beirut'

// ---- Civil dates -------------------------------------------------------------
const utc = (date) => new Date(`${date}T00:00:00Z`)
export const isDate = (s) => typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(utc(s).getTime()) && utc(s).toISOString().slice(0, 10) === s
export const addDays = (date, n) => new Date(utc(date).getTime() + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY)
export const weekday = (date) => utc(date).getUTCDay() || 7 // 1 = Monday … 7 = Sunday
export const weekStart = (date) => addDays(date, 1 - weekday(date))

// ---- Time zones ----------------------------------------------------------------
export function isTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 60) return false
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false }
}
const formats = new Map()
function parts(instant, tz) {
  if (!formats.has(tz)) {
    formats.set(tz, new Intl.DateTimeFormat('en-CA-u-ca-gregory-nu-latn', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }))
  }
  return Object.fromEntries(formats.get(tz).formatToParts(new Date(instant)).map((p) => [p.type, p.value]))
}
export const localDate = (instant, tz = DEFAULT_TIME_ZONE) => { const p = parts(instant, tz); return `${p.year}-${p.month}-${p.day}` }
export const localTime = (instant, tz = DEFAULT_TIME_ZONE) => { const p = parts(instant, tz); return `${p.hour}:${p.minute}` }

// The moment a wall clock in `tz` shows this date and time. A time skipped by
// daylight saving gives the first moment after the gap; a repeated one, the first.
export function zonedInstant(date, time, tz = DEFAULT_TIME_ZONE) {
  const want = `${date} ${time}`
  const shown = (ms) => `${localDate(ms, tz)} ${localTime(ms, tz)}`
  const naive = Date.parse(`${date}T${time}:00Z`)
  // every zone is within 14 hours of UTC; clocks only change by whole quarter hours
  let best = null
  for (let off = -14 * 4; off <= 14 * 4; off++) {
    const ms = naive + off * 15 * 60 * 1000
    if (shown(ms) === want) return new Date(ms)
    if (best === null && shown(ms) > want) best = ms
  }
  return new Date(best)
}

// ---- Which plan applies --------------------------------------------------------
export const isPausedOn = (pauses, date) => (pauses ?? []).some((p) => p.from <= date && (!p.until || date <= p.until))

// The version in effect on a date: the newest one that has started and not ended
export function versionOn(programs, date) {
  let best = null
  for (const p of programs ?? []) {
    if (p.effectiveFrom <= date && (!p.endedOn || date < p.endedOn) && (!best || p.version > best.version)) best = p
  }
  return best
}

const inWindow = (program, date) => !program.schedule?.endDate || date <= program.schedule.endDate
export function isPlannedOn(program, date) {
  const s = program?.schedule
  return !!s && s.type === 'days' && s.days.includes(weekday(date)) && inWindow(program, date) && program.effectiveFrom <= date
}

// The next planned date after `after` (exclusive), or null
export function nextPlanned(programs, pauses, after, horizon = 60) {
  for (let i = 1; i <= horizon; i++) {
    const date = addDays(after, i)
    if (!isPausedOn(pauses, date) && isPlannedOn(versionOn(programs, date), date)) return date
  }
  return null
}

// ---- What was done -------------------------------------------------------------
export const exerciseKey = (a) => `${a.exerciseId}:${a.side}`
export const plannedReps = (plan) => (plan?.reps ?? 0) * (plan?.sets ?? 1)
const attempts = (s) => s.totalReps ?? s.reps?.length ?? 0

// Does this record show that something was done? An empty record from an older
// version (0 repetitions, no report) is kept in the history but proves nothing.
export const isActivity = (s) => attempts(s) > 0 || s.source === 'self_report' || s.endReason === 'stopped'

// Each exercise of a plan against the sessions of one day.
// 'done' = every planned repetition was attempted (whether or not it reached the target)
export function exerciseProgress(exercises, sessions) {
  return (exercises ?? []).map((a) => {
    const mine = sessions.filter((s) => exerciseKey(s) === exerciseKey(a))
      .sort((x, y) => new Date(x.performedAt) - new Date(y.performedAt))
    const attempted = mine.reduce((n, s) => n + attempts(s), 0)
    const reached = mine.reduce((n, s) => n + (s.goodReps ?? 0), 0)
    const planned = plannedReps(a)
    const selfReported = mine.some((s) => s.source === 'self_report' && s.endReason !== 'stopped')
    const done = (planned > 0 && attempted >= planned) || selfReported
    const state = done ? 'done' : mine.at(-1)?.endReason === 'stopped' ? 'stopped' : mine.some(isActivity) ? 'partial' : 'todo'
    return { key: exerciseKey(a), planned, attempted, reached, selfReported, state }
  })
}

// One day: 'completed' | 'stopped' | 'partial' | 'skipped' | 'none' (nothing recorded).
// If the plan changed that same day, finishing the version the person was following counts.
export function dayResult(programs, date, sessions, skipped = false) {
  const current = versionOn(programs, date)
  const used = new Set(sessions.map((s) => s.programVersion).filter((v) => v != null))
  const versions = [current, ...(programs ?? []).filter((p) => used.has(p.version) && p !== current)].filter(Boolean)
  const views = versions.map((v) => exerciseProgress(v.exercises, sessions))
  if (views.some((v) => v.length > 0 && v.every((x) => x.state === 'done'))) return 'completed'
  // Stopped early, and that exercise was not taken up again afterwards. A different
  // exercise done later never hides the stop.
  const stopped = sessions.filter((s) => s.endReason === 'stopped')
  if (stopped.some((s) => !sessions.some((o) => o.endReason !== 'stopped' && exerciseKey(o) === exerciseKey(s) && new Date(o.performedAt) > new Date(s.performedAt)))) return 'stopped'
  if (sessions.some(isActivity)) return 'partial'
  return skipped ? 'skipped' : 'none'
}

export const sessionDay = (s, tz) => s.occurrence ?? localDate(s.startedAt ?? s.performedAt, tz)

/**
 * One Monday-to-Sunday week.
 * days[].status: completed | partial | stopped | skipped (recorded) · due (today, open) ·
 *   unlogged (planned, day over, nothing recorded: not proof that nothing was done) ·
 *   upcoming · rest · paused · open (no fixed plan for that day)
 * goal: planned sessions in the whole week (null = no schedule)
 * toDate: only days that are over, or already recorded today; never future, paused or rest days
 * percent: completed / eligible to date, or null when that has no meaning
 */
export function weekView({ programs, pauses = [], sessions = [], skips = [], today, tz = DEFAULT_TIME_ZONE, start = weekStart(today) }) {
  const byDay = new Map()
  for (const s of sessions) {
    const d = sessionDay(s, tz)
    byDay.set(d, [...(byDay.get(d) ?? []), s])
  }
  const skipped = new Set(skips.map((x) => x.date ?? x))
  const toDate = { eligible: 0, completed: 0, partial: 0, stopped: 0, skipped: 0, unlogged: 0 }
  let plannedDays = 0
  let done = 0 // unique days completed, planned or not
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i)
    const program = versionOn(programs, date)
    const paused = isPausedOn(pauses, date)
    // A break or a new version that starts today doesn't take back what was already done today
    const did = (byDay.get(date) ?? []).filter(isActivity)
    const followed = [program, ...(programs ?? []).filter((p) => did.some((s) => s.programVersion === p.version))]
    const planned = (!paused && isPlannedOn(program, date)) ||
      (did.length > 0 && !(pauses ?? []).some((p) => p.from < date && (!p.until || date <= p.until)) && followed.some((p) => isPlannedOn(p, date)))
    const result = dayResult(programs, date, byDay.get(date) ?? [], skipped.has(date))
    let status = result
    if (result === 'none') {
      status = paused ? 'paused' : planned ? (date < today ? 'unlogged' : date === today ? 'due' : 'upcoming')
        : program?.schedule?.type === 'days' && inWindow(program, date) ? 'rest' : 'open'
    }
    if (planned) {
      plannedDays += 1
      if (date < today || (date === today && status !== 'due')) {
        toDate.eligible += 1
        toDate[status] += 1
      }
    }
    if (result === 'completed') done += 1
    return { date, weekday: i + 1, planned, status }
  })
  const now = versionOn(programs, start > today ? start : today < addDays(start, 6) ? today : addDays(start, 6))
  const type = now?.schedule?.type ?? 'none'
  const goal = type === 'weekly' ? now.schedule.perWeek : plannedDays || null
  const completed = type === 'weekly' ? done : days.filter((d) => d.planned && d.status === 'completed').length
  return {
    start, end: addDays(start, 6), days, type, goal, completed,
    toDate, percent: type === 'days' && toDate.eligible ? Math.round((toDate.completed / toDate.eligible) * 100) : null,
    next: nextPlanned(programs, pauses, today),
  }
}
