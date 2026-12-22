// =============================================================================
// physioStatus.js — answers about one physio, used by several routes:
// are they verified, what do they pay, how many patients may they have.
// =============================================================================

import { PLANS, quote } from './pricing.js'

const DAY = 24 * 3600 * 1000
export const GRACE_DAYS = 30 // re-verification grace period (slide 9)

export const addMonths = (date, n) => {
  const d = new Date(date)
  d.setMonth(d.getMonth() + n)
  return d
}
export const addDays = (date, n) => new Date(new Date(date).getTime() + n * DAY)

// Approved, and the yearly re-check isn't more than 30 days overdue. A yearly
// renewal under review (pending, with an earlier approval) still counts.
export function isVerified(physio, now = new Date()) {
  if (physio?.banned?.at) return false // banned: invisible to patients
  const v = physio?.verification
  return ['approved', 'pending'].includes(v?.status) && !!v.verifiedUntil && addDays(v.verifiedUntil, GRACE_DAYS) > now
}

export function activeAid(physio, now = new Date()) {
  const a = physio?.aid
  if (a?.status !== 'approved' || !a.validUntil || a.validUntil <= now) return { aidPct: 0, sponsorPct: 0 }
  return { aidPct: a.approvedPct ?? 0, sponsorPct: a.sponsorPct ?? 0 }
}

export function planOf(physio) {
  return PLANS[physio?.billing?.plan] ? physio.billing.plan : 'starter'
}

export function currentQuote(physio, now = new Date()) {
  return quote({
    plan: planOf(physio),
    region: physio.region,
    ...activeAid(physio, now),
    pilot: !!physio.billing?.pilotUntil && physio.billing.pilotUntil > now,
    annual: !!physio.billing?.annual,
  })
}

// What a physio may open, step by step:
//   demo    signed up, documents not approved yet: the demo only, for VERIFY_DAYS
//   verify  not approved in time: only sending the documents
//   explore approved: look around and make exercises for EXPLORE_DAYS, no patients
//   pay     that week is over: only plans, payment and financial aid
//   full    paid (or free time given by the review team): everything
//   paused  the paid time ended: they can still log in and their patients keep
//           exercising, but no new patients or program changes until they pay
// Pilot physios get TRIAL_DAYS free once approved (startPilotDays).
export const VERIFY_DAYS = 30
export const EXPLORE_DAYS = 7
export const TRIAL_DAYS = 30
export const PAY_GRACE_DAYS = 7

export const neverPaid = (physio) => !physio?.billing?.paidUntil
// The first approval; yearly renewals don't restart the week. (Accounts from
// before firstApprovedAt was kept: their last review.)
const approvedAt = (physio) => physio.verification.firstApprovedAt ?? physio.verification.reviewedAt ?? new Date(0)
export const verifyBy = (physio) => physio?.verification?.verifyBy ?? addDays(physio?.createdAt ?? new Date(), VERIFY_DAYS)
export const coveredUntil = (physio, now = new Date()) =>
  physio?.billing?.paidUntil ?? (isVerified(physio, now) ? addDays(approvedAt(physio), EXPLORE_DAYS) : verifyBy(physio))
// A cancelled subscription gets no grace period: it pauses the day the paid time ends
export const isCancelled = (physio) => !!physio?.billing?.cancelledAt
export const pausedFrom = (physio) => addDays(coveredUntil(physio), isCancelled(physio) || neverPaid(physio) ? 0 : PAY_GRACE_DAYS)

export function accessStage(physio, now = new Date()) {
  if (!neverPaid(physio)) return pausedFrom(physio) <= now ? 'paused' : 'full'
  if (isVerified(physio, now)) return coveredUntil(physio, now) > now ? 'explore' : 'pay'
  // our own review time never counts against them
  return physio?.verification?.status === 'pending' || verifyBy(physio) > now ? 'demo' : 'verify'
}
// No new patients, no program changes
export const isPaused = (physio, now = new Date()) => accessStage(physio, now) !== 'full'

// Documents rejected: the days left when they were sent start again now
export const verifyByAfterReview = (physio, now = new Date()) =>
  new Date(now.getTime() + new Date(verifyBy(physio)).getTime() - new Date(physio.verification.submittedAt ?? now).getTime())

// The pilot's free days, once, as soon as the physio is both in the pilot and
// approved; the half price runs for 12 months after them.
export function startPilotDays(physio, now = new Date()) {
  const billing = physio.billing ?? {}
  if (!billing.pilotUntil || billing.pilotFreeAt || !isVerified(physio, now)) return
  const paidUntil = addDays(billing.paidUntil && new Date(billing.paidUntil) > now ? billing.paidUntil : now, TRIAL_DAYS)
  physio.billing = { ...(billing.toObject?.() ?? billing), paidUntil, pilotUntil: addMonths(paidUntil, 12), pilotFreeAt: now }
}

export const maxPatients = (physio) => PLANS[planOf(physio)].maxPatients
// Exercises one patient can have at once on this physio's plan (null = no plan limit)
export const maxExercises = (physio) => PLANS[planOf(physio)].maxExercises

// RehabVision's Whish number, given only to verified physios (who are the only
// ones allowed to pay). WHISH_NUMBER in the environment overrides it.
export const WHISH_NUMBER = '+961 03 746 421'
export const whishNumberFor = (physio, now = new Date(), env = process.env) =>
  isVerified(physio, now) ? env.WHISH_NUMBER?.trim() || WHISH_NUMBER : null
