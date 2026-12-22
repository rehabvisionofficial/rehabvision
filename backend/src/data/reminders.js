// =============================================================================
// reminders.js — notifications outside the app (Web Push), for people who asked
// for them. A sweep runs every few minutes, looks at each person's situation at
// that moment and sends at most one notification per event:
//   routine  a planned day (fixed days only) not started yet, at the chosen time
//   reply    a new message from the physio
//   recap    Monday, about the week before (off unless chosen)
//   digest   physios: something waits on the review list, once per workday
// Nothing is queued ahead, so a finished, stopped, paused or changed plan simply
// has nothing to send, and an outage is never followed by a burst.
// The text is always the same general sentence: a lock screen is not private.
// =============================================================================

import { sendNotification } from 'web-push'
import User from '../models/User.js'
import Message from '../models/Message.js'
import Preference from '../models/Preference.js'
import PushSubscription from '../models/PushSubscription.js'
import ReminderLog from '../models/ReminderLog.js'
import { addDays, isTimeZone, weekday, zoned } from './schedule.js'
import { progressFor, zoneOf } from './program.js'

const MIN = 60000
export const WINDOW_MIN = 120          // a reminder is only useful around its time
const REPLY_HOURS = 24
export const BACKOFF_MIN = [1, 5, 15]  // waits after a failed send, then we give up

export const GENERIC_TEXT = {
  en: 'You have an update in RehabVision.',
  fr: 'Vous avez une nouveauté dans RehabVision.',
  ar: 'لديك تحديث في RehabVision.',
  hyw: 'Նորութիւն մը ունիք RehabVision-ի մէջ։',
  es: 'Tienes una novedad en RehabVision.',
  de: 'Es gibt etwas Neues in RehabVision.',
  it: 'Hai una novità in RehabVision.',
  tr: 'RehabVision’da bir güncellemeniz var.',
}

export const REMINDER_DEFAULTS = { enabled: false, routines: true, replies: true, recaps: false, digest: false, time: '18:00', quietFrom: '21:00', quietTo: '08:00', followUp: false }

const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
export const inQuietHours = (minutes, from, to) => {
  const [a, b] = [minutesOf(from), minutesOf(to)]
  return a === b ? false : a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b
}

// What should go out for this person right now? Pure, so a test can hold the clock.
// state: { today: todayView(), week: { mode, from }, reply: { id, at } | null, review: open items }
export function dueEvents({ role, reminders, state, now }) {
  const r = { ...REMINDER_DEFAULTS, ...reminders }
  if (!r.enabled) return []
  const zone = isTimeZone(r.timeZone) ? r.timeZone : undefined
  const { date, minutes } = zoned(now, zone)
  if (r.pausedUntil && date < r.pausedUntil) return []
  if (inQuietHours(minutes, r.quietFrom, r.quietTo)) return []
  const start = minutesOf(r.time)
  const inWindow = (from) => minutes >= from && minutes < Math.min(from + WINDOW_MIN, 24 * 60)
  const t = new Date(now).getTime()
  const events = []

  if (role === 'physio') {
    if (r.digest && weekday(date) >= 1 && weekday(date) <= 5 && inWindow(start) && state.review > 0) events.push({ event: 'digest', occurrence: date })
    return events.map((e) => ({ ...e, expiresAt: new Date(t + WINDOW_MIN * MIN) }))
  }

  if (r.replies && state.reply && t - new Date(state.reply.at).getTime() < REPLY_HOURS * 60 * MIN) {
    events.push({ event: 'reply', occurrence: String(state.reply.id), expiresAt: new Date(new Date(state.reply.at).getTime() + REPLY_HOURS * 60 * MIN) })
  }
  // Only a planned day nobody has touched: not after a stop, a pause, part of it or all of it
  if (r.routines && state.today?.state === 'due' && state.week?.mode === 'days') {
    const occurrence = state.today.date
    const snoozed = r.snoozedUntil ? new Date(r.snoozedUntil).getTime() : null
    const snoozedToday = snoozed && zoned(snoozed, zone).date === date
    const expiresAt = new Date(t + WINDOW_MIN * MIN)
    if (snoozedToday) { // takes the place of the day's reminder
      if (t >= snoozed && t < snoozed + WINDOW_MIN * MIN) events.push({ event: 'routine-snoozed', occurrence: `${occurrence}@${snoozed}`, expiresAt })
    } else if (inWindow(start)) events.push({ event: 'routine', occurrence, expiresAt })
    else if (r.followUp && inWindow(start + WINDOW_MIN)) events.push({ event: 'routine-followup', occurrence, expiresAt })
  }
  if (r.recaps && weekday(date) === 1 && inWindow(start) && ['days', 'weekly'].includes(state.week?.mode)) {
    events.push({ event: 'recap', occurrence: addDays(date, -7), expiresAt: new Date(t + WINDOW_MIN * MIN) })
  }
  return events
}

// ---- Sending --------------------------------------------------------------------
export const pushConfigured = (env = process.env) => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT)

// Browsers only ever hand out addresses at these services. Anything else could
// make our server call an address of someone's choosing.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*notify\.windows\.com$/]
export function isPushEndpoint(value) {
  try {
    const u = new URL(value)
    return value.length <= 1000 && u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((re) => re.test(u.hostname))
  } catch { return false }
}

const realTransport = (subscription, payload, ttl) => sendNotification(subscription, payload, {
  TTL: ttl, timeout: 10000,
  vapidDetails: { subject: process.env.VAPID_SUBJECT, publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY },
})
let transport = null // tests put a pretend one here
export const setTransport = (fn) => { transport = fn }
export const pushReady = () => Boolean(transport) || pushConfigured()

export const payloadFor = (lang, event = 'update') => JSON.stringify({ title: 'RehabVision', body: GENERIC_TEXT[lang] ?? GENERIC_TEXT.en, tag: `rv-${event.split('-')[0]}`, url: '/?from=reminder' })

// One device gets it: the one used last. A browser that is gone is forgotten and
// the next one is tried. Returns 'sent', 'none' (no device left) or 'error'.
async function sendToUser(user, event, expiresAt, now) {
  const devices = await PushSubscription.find({ user: user._id }).select('+endpoint +keys').sort({ updatedAt: -1 })
  const ttl = Math.max(60, Math.round((expiresAt - now) / 1000))
  for (const d of devices) {
    try {
      await (transport ?? realTransport)({ endpoint: d.endpoint, keys: { p256dh: d.keys.p256dh, auth: d.keys.auth } }, payloadFor(user.lang, event), ttl)
      await PushSubscription.updateOne({ _id: d._id }, { $set: { lastOkAt: now } }, { timestamps: false })
      return 'sent'
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await PushSubscription.deleteOne({ _id: d._id })
      else { console.error('Push failed:', e.statusCode ?? e.code ?? 'unknown'); return 'error' } // never log the endpoint
    }
  }
  return 'none'
}

// True for exactly one caller per event, however many servers run this
async function claim(userId, e, now) {
  const key = `${userId}|${e.event}|${e.occurrence}|push`
  try {
    return await ReminderLog.create({ key, user: userId, status: 'sending', attempts: 1, expiresAt: e.expiresAt })
  } catch (err) {
    if (err.code !== 11000) throw err
    return ReminderLog.findOneAndUpdate({ key, status: 'retry', nextAt: { $lte: now }, expiresAt: { $gt: now } }, { $set: { status: 'sending' }, $inc: { attempts: 1 } }, { returnDocument: 'after' })
  }
}

// The person's situation, read from the database now
async function stateOf(user, reminders, now, openReviews) {
  if (user.role === 'physio') return { review: reminders.digest ? await openReviews(user) : 0 }
  if (!user.physio) return {}
  const [progress, reply] = await Promise.all([
    progressFor([user], now),
    Message.findOne({ patient: user._id, physio: user.physio, from: 'physio', readAt: { $exists: false } }).sort({ createdAt: -1 }).select('createdAt').lean(),
  ])
  const { today, week } = progress.get(String(user._id))
  return { today, week, reply: reply && { id: reply._id, at: reply.createdAt } }
}

export async function dispatchFor(userId, { now = new Date(), openReviews = async () => 0 } = {}) {
  if (!pushReady()) return 0
  const [user, pref] = await Promise.all([User.findById(userId), Preference.findOne({ user: userId }).lean()])
  if (!user || user.banned?.at || !pref?.reminders?.enabled) return 0
  const reminders = { ...pref.reminders, timeZone: pref.reminders.timeZone ?? zoneOf(user) }
  let sent = 0
  for (const e of dueEvents({ role: user.role, reminders, state: await stateOf(user, reminders, now, openReviews), now })) {
    const log = await claim(user._id, e, now)
    if (!log) continue
    const result = await sendToUser(user, e.event, e.expiresAt, now)
    const wait = result === 'error' ? BACKOFF_MIN[log.attempts - 1] : undefined
    log.status = result === 'sent' ? 'sent' : wait ? 'retry' : 'failed'
    log.nextAt = wait ? new Date(now.getTime() + wait * MIN) : undefined
    await log.save()
    if (result === 'sent') sent++
  }
  return sent
}

export async function sweepReminders(opts = {}) {
  if (!pushReady()) return 0
  const users = await Preference.find({ 'reminders.enabled': true }).distinct('user')
  let sent = 0
  for (const id of users) sent += await dispatchFor(id, opts).catch((e) => { console.error('Reminder failed:', e.message); return 0 })
  return sent
}

// Right after the physio answers (quiet hours and preferences still apply)
export const notifyReply = (patient) => dispatchFor(patient._id)

// "Send a test": this person's newest device, whatever the time. Same general text.
export const sendTest = (user, now = new Date()) => sendToUser(user, 'test', new Date(now.getTime() + 5 * MIN), now)

export function startReminders(openReviews) {
  if (!pushConfigured()) { console.warn('Web Push is not configured (VAPID keys): reminders show inside the app only. See backend/.env.example.'); return }
  let busy = false
  setInterval(async () => {
    if (busy) return
    busy = true
    await sweepReminders({ openReviews }).catch((e) => console.error('Reminder sweep failed:', e.message))
    busy = false
  }, 5 * MIN).unref()
}
