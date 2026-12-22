// =============================================================================
// schedule.js — what is planned on which day, and what was done about it.
// Pure date logic, no database. The website and the demo use the same rules:
// keep frontend/src/program/schedule.js identical to this file
// (schedule.test.js checks).
//
// Words used here:
//   program time zone  the zone the physio's days are counted in (default
//                      Asia/Beirut). A day is that zone's calendar day, wherever
//                      the phone happens to be, and daylight saving never moves it.
//   week               Monday to Sunday.
//   version            { version, effectiveFrom, endedOn?, schedule, exercises }:
//                      one published plan. Past days keep the plan of that day.
//   schedule           { mode: 'none' }                 no days given: never due
//                      { mode: 'days', days: [1, 3, 5] } fixed days (0 = Sunday)
//                      { mode: 'weekly', perWeek: 3 }    a weekly goal, any days
//                      + optional start / end dates ("YYYY-MM-DD", both included)
//   occurrence         one planned day. It can hold several exercises and
//                      several tries, and still counts once.
// =============================================================================

export const DEFAULT_TIME_ZONE = 'Asia/Beirut'
export const MODES = ['none', 'days', 'weekly']
const DAY_MS = 24 * 3600 * 1000
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// ---- Dates --------------------------------------------------------------------
const formats = new Map() // Intl formatters are slow to create
const formatFor = (timeZone) => {
  if (!formats.has(timeZone)) {
    formats.set(timeZone, new Intl.DateTimeFormat('en-CA-u-nu-latn', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))
  }
  return formats.get(timeZone)
}
export function isTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 60) return false
  try { formatFor(tz); return true } catch { return false }
}
// The day and the minute of the day in a time zone
export function zoned(at, timeZone = DEFAULT_TIME_ZONE) {
  const p = Object.fromEntries(formatFor(timeZone).formatToParts(new Date(at)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}
export const localDate = (at, timeZone) => zoned(at, timeZone).date
const toUtc = (date) => Date.parse(`${date}T00:00:00Z`)
export const isDate = (v) => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(toUtc(v)) && new Date(toUtc(v)).toISOString().slice(0, 10) === v
export const addDays = (date, n) => new Date(toUtc(date) + n * DAY_MS).toISOString().slice(0, 10)
export const weekday = (date) => new Date(toUtc(date)).getUTCDay()
export const weekStart = (date) => addDays(date, -((weekday(date) + 6) % 7))
export const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS)

// ---- Schedules ----------------------------------------------------------------
export function validateSchedule(input) {
  if (input === undefined || input === null) return { schedule: { mode: 'none' } }
  const { mode, days, perWeek, start, end } = input
  if (!MODES.includes(mode)) return { error: 'Invalid schedule' }
  if (mode === 'none') return { schedule: { mode } } // no days, so no dates either
  const schedule = { mode }
  if (mode === 'days') {
    if (!Array.isArray(days) || !days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return { error: 'Choose at least one day of the week' }
    schedule.days = [...new Set(days)].sort()
  } else {
    if (!Number.isInteger(perWeek) || perWeek < 1 || perWeek > 7) return { error: 'Sessions per week must be from 1 to 7' }
    schedule.perWeek = perWeek
  }
  for (const [k, v] of [['start', start], ['end', end]]) {
    if (v === undefined || v === null || v === '') continue
    if (!isDate(v)) return { error: 'Invalid schedule dates' }
    schedule[k] = v
  }
  if (schedule.start && schedule.end && schedule.end < schedule.start) return { error: 'The end date must be after the start date' }
  return { schedule }
}

const inWindow = (s, date) => (!s?.start || date >= s.start) && (!s?.end || date <= s.end)
export const isPausedOn = (pauses, date) => (pauses ?? []).some((p) => date >= p.from && (!p.until || date < p.until)) // until = first day back
export const plansDay = (version, date) => version?.schedule?.mode === 'days' && Boolean(version.exercises?.length) &&
  inWindow(version.schedule, date) && version.schedule.days.includes(weekday(date))

// Plans in force at some moment of a day, oldest first (two when it changed that day)
export function versionsOn(versions, date) {
  const open = [...versions].sort((a, b) => a.version - b.version).filter((v) => v.effectiveFrom <= date && (!v.endedOn || v.endedOn >= date))
  const before = open.filter((v) => v.effectiveFrom < date).slice(-1)
  return [...before, ...open.filter((v) => v.effectiveFrom === date)]
}

// The plan that counts from now on: none once the link ended, even if that was today
const liveOn = (versions, date) => versionsOn(versions, date).filter((v) => !v.endedOn || v.endedOn > date).at(-1)

// ---- What was done ------------------------------------------------------------
export const itemKey = (x) => `${x.exerciseId}:${x.side}`
export const plannedReps = (x) => (x?.reps ?? 0) * (x?.sets ?? 1)
const when = (s) => new Date(s.performedAt).getTime()

// One exercise on one day, from all its tries: none | partial | completed | stopped | skipped
export function itemStatus(item, tries) {
  let reps = 0
  let status = 'none'
  for (const s of [...tries].sort((a, b) => when(a) - when(b))) {
    reps += s.totalReps ?? 0
    if (status === 'completed') continue // finished once is finished
    if (s.outcome === 'skipped') { if (status === 'none') status = 'skipped' }
    else if (s.outcome === 'stopped') status = 'stopped'
    else if (s.outcome === 'completed' || (plannedReps(item) > 0 && reps >= plannedReps(item))) status = 'completed'
    else if (reps > 0 && status !== 'stopped') status = 'partial'
    // nothing measured (for example the camera never started): no claim either way
  }
  return { status, reps }
}

function statusUnder(version, sessions) {
  const items = (version?.exercises ?? []).map((x) => ({ ...itemStatus(x, sessions.filter((s) => itemKey(s) === itemKey(x))), key: itemKey(x) }))
  const has = (st) => items.some((i) => i.status === st)
  const status = !items.length ? 'none'
    : items.every((i) => i.status === 'completed') ? 'completed'
      : has('stopped') ? 'stopped'
        : items.every((i) => i.status === 'skipped') ? 'skipped'
          : has('completed') || has('partial') ? 'partial' : 'none'
  return { status, items }
}
const RANK = { completed: 4, stopped: 3, partial: 2, skipped: 1, none: 0 }

// One day. status: completed | partial | stopped | skipped | unlogged (planned, past,
// nothing recorded) | due (today) | upcoming | rest | paused | none (no fixed days); weekView adds: logged (some of them done, no fixed days)
// `logged` = something was recorded that day.
export function dayView({ versions, pauses, sessions, today, date }) {
  const inForce = versionsOn(versions, date)
  const last = inForce.at(-1)
  const views = inForce.map((v) => ({ v, ...statusUnder(v, sessions) }))
  const best = views.reduce((a, b) => (b.status !== 'none' && RANK[b.status] >= RANK[a?.status ?? 'none'] ? b : a), null)
  const paused = isPausedOn(pauses, date)
  // a day already worked on stays planned even if the plan changed later that day
  const planned = plansDay(last, date) || views.some((x) => x.status !== 'none' && plansDay(x.v, date))
  const done = best?.status ?? 'none'
  const fixed = last?.schedule?.mode === 'days'
  let status = done
  if (done === 'none') {
    status = paused ? 'paused' : planned ? (date < today ? 'unlogged' : date === today ? 'due' : 'upcoming') : fixed ? 'rest' : 'none'
  }
  return { date, status, planned: planned && !(paused && done === 'none'), logged: sessions.some((s) => s.outcome !== 'skipped') }
}

// A week, Monday to Sunday.
//   planned     sessions planned for the whole week (or the weekly goal)
//   due         planned days up to today; today only counts once it is settled
//   percent     completed ÷ due, only for fixed days and only when something was due
export function weekView({ versions, pauses = [], sessions, now, timeZone = DEFAULT_TIME_ZONE, week }) {
  const today = localDate(now, timeZone)
  const monday = weekStart(week ?? today)
  const byDay = new Map()
  for (const s of sessions) {
    const d = s.occurrence ?? localDate(s.performedAt, timeZone)
    byDay.set(d, [...(byDay.get(d) ?? []), s])
  }
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    .map((date) => dayView({ versions, pauses, sessions: byDay.get(date) ?? [], today, date }))
    // without fixed days nothing was planned, so doing some of the exercises isn't "part" of a day
    .map((d) => (d.status === 'partial' && (versionsOn(versions, d.date).at(-1)?.schedule?.mode ?? 'none') === 'none' ? { ...d, status: 'logged' } : d))
  const current = versionsOn(versions, today > addDays(monday, 6) ? addDays(monday, 6) : today < monday ? monday : today).at(-1)
  const mode = current?.schedule?.mode ?? 'none'
  const count = (st, list = days) => list.filter((d) => d.status === st).length
  const flexible = mode === 'weekly'
  const pool = mode === 'days' ? days.filter((d) => d.planned) : days
  const settled = ['completed', 'stopped', 'skipped']
  const due = mode === 'days' ? pool.filter((d) => d.date < today || (d.date === today && settled.includes(d.status))) : null
  const completed = count('completed', pool)
  return {
    from: monday, to: addDays(monday, 6), today, mode, days,
    planned: mode === 'days' ? pool.length : flexible ? current.schedule.perWeek : null,
    completed,
    partial: count('partial', pool), stopped: count('stopped', pool), skipped: count('skipped', pool), unlogged: count('unlogged', pool),
    due: due?.length ?? null,
    dueCompleted: due ? count('completed', due) : null,
    percent: due?.length ? Math.round((count('completed', due) / due.length) * 100) : null,
  }
}

// The next planned day after `date` (fixed days only; null if there is none in the next 60 days)
export function nextPlanned({ versions, pauses }, date) {
  const last = liveOn(versions, date)
  for (let i = 1; i <= 60; i++) {
    const d = addDays(date, i)
    if (plansDay(last, d) && !isPausedOn(pauses, d)) return d
  }
  return null
}

// What the patient can do right now:
//   noPlan | paused | notStarted | ended | unscheduled | due | interrupted | stopped | complete | rest | goalMet
export function todayView({ versions, pauses = [], sessions, now, timeZone = DEFAULT_TIME_ZONE }) {
  const today = localDate(now, timeZone)
  const current = liveOn(versions, today)
  const mine = sessions.filter((s) => (s.occurrence ?? localDate(s.performedAt, timeZone)) === today)
  const day = dayView({ versions, pauses, sessions: mine, today, date: today })
  const items = statusUnder(current, mine).items
  const next = nextPlanned({ versions, pauses }, today)
  // 7/10 is the app's existing "strong pain" mark (flags.js): no invitation to go on after it
  const base = { date: today, items, next, day: day.status, highPain: mine.some((s) => s.painScore >= 7) }
  if (!current?.exercises?.length) return { ...base, state: 'noPlan' }
  const pause = (pauses ?? []).find((p) => isPausedOn([p], today))
  if (pause) return { ...base, state: 'paused', until: pause.until ?? null }
  const { schedule } = current
  if (schedule.start && today < schedule.start) return { ...base, state: 'notStarted', next: next ?? schedule.start }
  if (schedule.end && today > schedule.end) return { ...base, state: 'ended' }
  // Whatever else was done: after a stop, nothing more is asked for today
  if (mine.some((s) => s.outcome === 'stopped')) return { ...base, state: 'stopped' }
  if (day.status === 'completed') return { ...base, state: 'complete' }
  if (day.status === 'stopped') return { ...base, state: 'stopped' }
  if (day.status === 'skipped') return { ...base, state: 'complete', skipped: true }
  if (day.status === 'partial') return { ...base, state: 'interrupted' }
  if (schedule.mode === 'none') return { ...base, state: 'unscheduled' }
  if (schedule.mode === 'weekly') {
    const week = weekView({ versions, pauses, sessions, now, timeZone })
    return { ...base, state: week.completed >= schedule.perWeek ? 'goalMet' : 'due' }
  }
  return { ...base, state: day.planned ? 'due' : 'rest' }
}

// Planned days that a new schedule adds, keeps or removes in the next `count` days
export function affectedDays(before, after, pauses, from, count = 14) {
  return Array.from({ length: count }, (_, i) => addDays(from, i))
    .map((date) => ({ date, before: plansDay(before, date) && !isPausedOn(pauses, date), after: plansDay(after, date) && !isPausedOn(pauses, date) }))
    .filter((d) => d.before || d.after)
}
