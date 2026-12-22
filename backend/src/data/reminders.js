// =============================================================================
// reminders.js — who should be reminded of what, and sending it.
//
// itemsFor()  what the reminder center in the app shows right now
// dueFor()    the few of those that may also go to a device, each with a unique
//             key and the time after which it is pointless
// Both are worked out from the current state every time. Nothing is queued, so
// after an outage there is no burst, and a finished, stopped, skipped, paused or
// disconnected routine simply is not due any more. Just before sending, the
// state is read again.
//
// runReminders() is called every 5 minutes while the server runs. On a host that
// sleeps when nobody visits (Render's free plan) use an uptime check or a paid
// instance, otherwise device reminders can be late or missing: docs/REHABVISION_2.0.md.
// =============================================================================

import User from '../models/User.js'
import Session from '../models/Session.js'
import RoutineSkip from '../models/RoutineSkip.js'
import Message from '../models/Message.js'
import ReviewItem from '../models/ReviewItem.js'
import PushDevice from '../models/PushDevice.js'
import ReminderDelivery from '../models/ReminderDelivery.js'
import { payloadFor, pushPublicKey, sendPush } from '../config/push.js'
import { loadPrograms, zoneOf } from './programs.js'
import { addDays, isTimeZone, localDate, localTime, weekday, weekStart, weekView, zonedInstant } from '../shared/schedule.js'

const MIN = 60 * 1000
const HOUR = 60 * MIN
export const WINDOW_MS = 3 * HOUR // a routine reminder later than this is no use
export const MAX_ATTEMPTS = 3

const DEFAULTS = {
  patient: { push: false, routine: true, replies: true, recap: true, followUp: false, time: '17:00', quietFrom: '21:00', quietTo: '08:00' },
  physio: { push: false, digest: true, replies: true, time: '08:30', quietFrom: '20:00', quietTo: '07:00' },
}
export const prefsOf = (user) => ({ ...DEFAULTS[user.role], ...JSON.parse(JSON.stringify(user.reminders ?? {})) })

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
export function inQuietHours(time, from, to) {
  if (!from || !to || from === to) return false
  return from < to ? time >= from && time < to : time >= from || time < to
}

// Checks changes to the settings. Returns { error } or { set }
export function parsePrefs(b = {}, now = new Date()) {
  const set = {}
  for (const k of ['push', 'routine', 'replies', 'recap', 'digest', 'followUp', 'asked']) {
    if (b[k] === undefined) continue
    if (typeof b[k] !== 'boolean') return { error: 'Invalid reminder settings' }
    set[k] = b[k]
  }
  for (const k of ['time', 'quietFrom', 'quietTo']) {
    if (b[k] === undefined) continue
    if (typeof b[k] !== 'string' || !TIME.test(b[k])) return { error: 'Invalid reminder settings' }
    set[k] = b[k]
  }
  if (b.timeZone !== undefined) {
    if (!isTimeZone(b.timeZone)) return { error: 'Invalid reminder settings' }
    set.timeZone = b.timeZone
  }
  if (b.pausedUntil !== undefined) {
    if (b.pausedUntil !== null && !/^\d{4}-\d{2}-\d{2}$/.test(b.pausedUntil)) return { error: 'Invalid reminder settings' }
    set.pausedUntil = b.pausedUntil
  }
  if (b.snoozeMinutes !== undefined) {
    if (![0, 30, 60, 120, 180].includes(b.snoozeMinutes)) return { error: 'Invalid reminder settings' }
    set.snoozeUntil = b.snoozeMinutes ? new Date(now.getTime() + b.snoozeMinutes * MIN) : null // replaces an earlier snooze
  }
  return { set }
}

// ---- Rules (no database) -----------------------------------------------------
// state: { user, programs, pauses, sessions, skips, unread: [{_id, sentAt}], reviews }
export function itemsFor(state, now = new Date()) {
  const { user } = state
  const p = prefsOf(user)
  const mine = p.timeZone ?? zoneOf(state.programs ?? [])
  if (p.pausedUntil && localDate(now, mine) <= p.pausedUntil) return []
  const items = []
  if (user.role === 'physio') {
    if (p.digest && state.reviews > 0) items.push({ kind: 'digest', count: state.reviews })
    return items
  }
  if (!user.physio) return []
  if (p.replies && state.unread.length) items.push({ kind: 'reply', count: state.unread.length, at: state.unread.at(-1).sentAt, id: String(state.unread.at(-1)._id) })
  const newest = state.programs.at(-1)
  if (p.replies && newest?.version > 0 && newest.version > (user.planSeen ?? 0)) items.push({ kind: 'plan', version: newest.version, at: newest.publishedAt })

  const tz = zoneOf(state.programs)
  const today = localDate(now, tz)
  const view = (start) => weekView({ programs: state.programs, pauses: state.pauses, sessions: state.sessions, skips: state.skips, today, tz, start })
  // 'due' = planned today, not paused, and nothing recorded: not finished, stopped, started or skipped
  const day = view(weekStart(today)).days.find((d) => d.date === today)
  if (p.routine && day.status === 'due') items.push({ kind: 'routine', date: today })
  if (p.recap && weekday(today) <= 2) {
    const last = view(addDays(weekStart(today), -7))
    if (last.type !== 'none' && last.goal) items.push({ kind: 'recap', week: last.start, completed: last.completed, goal: last.goal })
  }
  return items
}

export function dueFor(state, now = new Date()) {
  const { user } = state
  const p = prefsOf(user)
  if (!p.push || user.banned?.at) return []
  const tz = p.timeZone ?? zoneOf(state.programs ?? [])
  if (inQuietHours(localTime(now, tz), p.quietFrom, p.quietTo)) return []
  const items = itemsFor(state, now)
  const day = localDate(now, tz)
  const at = zonedInstant(day, p.time, tz).getTime()
  const within = (from, length) => now.getTime() >= from && now.getTime() < from + length
  const out = []
  const add = (kind, occurrence, until) => out.push({ kind, key: `${user._id}:${kind}:${occurrence}:push`, until: new Date(until) })

  const routine = items.find((i) => i.kind === 'routine')
  if (routine) {
    // A snooze from today replaces the usual time (and any follow-up)
    const snooze = p.snoozeUntil && localDate(p.snoozeUntil, tz) === day ? new Date(p.snoozeUntil).getTime() : null
    if (snooze) {
      if (within(snooze, WINDOW_MS)) add('routine', `${routine.date}:snoozed:${snooze}`, snooze + WINDOW_MS)
    } else if (within(at, WINDOW_MS)) {
      if (p.followUp && now.getTime() >= at + 2 * HOUR) add('routine', `${routine.date}:second`, at + WINDOW_MS)
      else add('routine', routine.date, at + (p.followUp ? 2 * HOUR : WINDOW_MS))
    }
  }
  const reply = items.find((i) => i.kind === 'reply')
  // At most one a day, and only for something recent
  if (reply && now - new Date(reply.at) < 24 * HOUR) add('reply', day, now.getTime() + 12 * HOUR)
  const recap = items.find((i) => i.kind === 'recap')
  if (recap && !routine && weekday(day) === 1 && within(at, WINDOW_MS)) add('recap', recap.week, at + WINDOW_MS)
  if (items.some((i) => i.kind === 'digest') && weekday(day) <= 5 && within(at, WINDOW_MS)) add('digest', day, at + WINDOW_MS)
  return out
}

// ---- State and sending ---------------------------------------------------------
export async function loadState(user, now = new Date()) {
  if (user.role === 'physio') {
    const patients = await User.find({ role: 'patient', physio: user._id }).distinct('_id') // not those who left
    return { user, programs: [], reviews: await ReviewItem.countDocuments({ physio: user._id, patient: { $in: patients }, status: 'new' }) }
  }
  const [programs, sessions, skips, unread] = await Promise.all([
    loadPrograms(user),
    Session.find({ patient: user._id, performedAt: { $gte: new Date(now.getTime() - 16 * 24 * HOUR) } }).select('-reps').lean(),
    RoutineSkip.find({ patient: user._id }).sort({ date: -1 }).limit(20).lean(),
    user.physio ? Message.find({ patient: user._id, physio: user.physio._id ?? user.physio, from: 'physio', seenAt: null }).sort({ sentAt: 1 }).select('sentAt').lean() : [],
  ])
  return { user, programs, pauses: user.programPauses ?? [], sessions, skips, unread }
}

const wait = (attempt) => attempt * attempt * 5 * MIN // 5, then 20 minutes

// Reserves the right to send this reminder. Only one server or run can get it.
async function claim(user, due, now) {
  try {
    return await ReminderDelivery.create({ user: user._id, key: due.key, kind: due.kind })
  } catch (e) {
    if (e.code !== 11000) throw e
    return ReminderDelivery.findOneAndUpdate({ key: due.key, state: 'retry', nextTryAt: { $lte: now } }, { $set: { state: 'claimed' }, $inc: { attempts: 1 } }, { returnDocument: 'after' })
  }
}

/** One pass over everyone who allowed device reminders. Returns how many were sent. */
export async function runReminders({ now = () => new Date(), send = sendPush } = {}) {
  let sent = 0
  const users = await User.find({ 'reminders.push': true }).select('_id').lean()
  for (const { _id } of users) {
    try {
      const user = await User.findById(_id)
      for (const due of dueFor(await loadState(user, now()), now())) {
        const row = await claim(user, due, now())
        if (!row) continue
        const finish = (set) => ReminderDelivery.updateOne({ _id: row._id }, { $set: set })
        // Read everything again: it may have been finished, paused or switched off meanwhile
        const fresh = await User.findById(_id)
        const still = fresh && dueFor(await loadState(fresh, now()), now()).find((d) => d.key === due.key)
        if (!still) { await finish({ state: 'dropped' }); continue }
        // One device, the one used last: the same reminder on every device is noise.
        // Browsers that unsubscribed are removed and the next one is tried.
        const devices = await PushDevice.find({ user: _id }).sort({ lastSeenAt: -1 }).select('+endpoint +keys')
        let state = 'dropped'
        for (const device of devices) {
          try {
            await send(device, payloadFor(fresh.lang), { ttl: Math.max(60, Math.round((still.until - now()) / 1000)), topic: due.kind })
            state = 'sent'
            break
          } catch (e) {
            if ([404, 410].includes(e.statusCode)) { await device.deleteOne(); continue }
            state = row.attempts < MAX_ATTEMPTS ? 'retry' : 'failed'
            console.error(`Reminder could not be sent (${e.statusCode ?? 'no answer'})`) // no endpoint or person in the log
            break
          }
        }
        if (state === 'sent') sent++
        await finish(state === 'retry' ? { state, nextTryAt: new Date(now().getTime() + wait(row.attempts)) } : { state })
      }
    } catch (e) {
      console.error('Reminder check failed:', e.message)
    }
  }
  return sent
}

let timer = null
let running = false
export function startReminders() {
  if (timer) return
  if (!pushPublicKey()) return console.log('Device reminders are off (VAPID keys not set); reminders inside the app still work.')
  timer = setInterval(async () => {
    if (running) return // a slow pass is never overlapped by the next
    running = true
    try { await runReminders() } catch (e) { console.error('Reminders failed:', e.message) } finally { running = false }
  }, 5 * MIN)
  timer.unref()
}
