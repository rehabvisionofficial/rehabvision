// =============================================================================
// paymentReminders.js — "your payment is due" emails, a few days before a
// physio's paid time (or free first month) ends.
//
// Who gets one: verified physios (only they can pay), not banned, not
// cancelled (they chose not to renew and already got an email saying so),
// whose paid time ends within REMIND_DAYS. Each paid-until date is reminded
// once: billing.dueReminderFor remembers it, so paying (which moves
// paidUntil forward) arms the next reminder.
//
// startPaymentReminders() checks every hour while the server runs. The free
// Render plan sleeps when nobody uses the site; because the window is a few
// days wide, a check after it wakes up still catches everyone.
// =============================================================================

import User from '../models/User.js'
import { sendMail } from '../config/mailer.js'
import { composeBillingEmail } from '../config/billingMail.js'
import { coveredUntil, currentQuote, isCancelled, isVerified, neverPaid, pausedFrom } from './physioStatus.js'

const DAY = 24 * 3600 * 1000
export const REMIND_DAYS = 3
const HOUR = 3600 * 1000

const sameTime = (a, b) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime()

// Should this physio get a reminder right now?
export function needsDueReminder(physio, now = new Date()) {
  if (physio?.role !== 'physio' || physio.banned?.at || isCancelled(physio) || neverPaid(physio) || !isVerified(physio, now)) return false
  const until = coveredUntil(physio)
  const left = new Date(until).getTime() - now.getTime()
  if (left <= 0 || left > REMIND_DAYS * DAY) return false
  return !sameTime(physio.billing?.dueReminderFor, until)
}

// The email for one physio (what the job sends)
export function dueReminderEmail(physio, now = new Date()) {
  return composeBillingEmail(physio, 'paymentDue', {
    amount: currentQuote(physio, now).monthly,
    until: coveredUntil(physio),
    pausedFrom: pausedFrom(physio),
  })
}

// One pass: find who is due, claim each one in the database (so two servers
// never both send), then send. Returns how many emails went out.
export async function sendDueReminders({ now = new Date(), Users = User, send = sendMail } = {}) {
  const physios = await Users.find({
    role: 'physio',
    'banned.at': { $exists: false },
    'billing.cancelledAt': { $exists: false },
  })
  let sent = 0
  for (const physio of physios) {
    if (!needsDueReminder(physio, now)) continue
    const until = coveredUntil(physio)
    const claim = await Users.updateOne(
      { _id: physio._id, 'billing.dueReminderFor': { $ne: until } },
      { $set: { 'billing.dueReminderFor': until } },
    )
    if (!claim.modifiedCount) continue
    try {
      await send(dueReminderEmail(physio, now))
      sent++
    } catch (e) {
      // Let the next check try again
      await Users.updateOne({ _id: physio._id }, { $unset: { 'billing.dueReminderFor': 1 } }).catch(() => {})
      console.error(`Could not send payment reminder to physio ${physio._id}:`, e.message)
    }
  }
  return sent
}

let timer = null
export function startPaymentReminders() {
  if (timer) return
  const run = () =>
    sendDueReminders()
      .then((n) => n && console.log(`Payment reminders sent: ${n}`))
      .catch((e) => console.error('Payment reminders failed:', e.message))
  setTimeout(run, 60 * 1000).unref() // shortly after start-up
  timer = setInterval(run, HOUR)
  timer.unref()
}
