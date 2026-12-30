// =============================================================================
// waitlist.js — patients without a physio who asked to hear when one in their
// region takes new patients (User.waitlist). They leave it by joining a physio,
// in the app, or with the link in our email.
// =============================================================================

import { createHmac, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import User from '../models/User.js'
import { REGIONS } from './pricing.js'

export const REGION_NEEDED = 'Choose your region to join the waitlist'
export const isRegion = (r) => typeof r === 'string' && Object.hasOwn(REGIONS, r)

// Only people whose email is confirmed: these numbers are shown to physios as proof
export const waiting = (region) => ({
  role: 'patient', physio: null, 'waitlist.joinedAt': { $exists: true }, emailVerified: { $ne: false },
  region: region ?? { $in: Object.keys(REGIONS) },
})

// Nobody hears from us about the same region more than once in this time
export const QUIET_DAYS = 30
export const canEmail = (waitlist, now = new Date()) => !waitlist?.notifiedAt || now - waitlist.notifiedAt >= QUIET_DAYS * 864e5

// The "leave the waitlist" link works without logging in. Not a JWT, so it can
// never be mistaken for a login token.
const sign = (id) => createHmac('sha256', process.env.JWT_SECRET).update(`leave-waitlist:${id}`).digest('hex')
export const leaveToken = (id) => `${id}.${sign(String(id))}`
export function readLeaveToken(token) {
  const [, id, mac] = (typeof token === 'string' && /^([a-f0-9]{24})\.([a-f0-9]{64})$/.exec(token)) || []
  return id && timingSafeEqual(Buffer.from(mac), Buffer.from(sign(id))) ? new mongoose.Types.ObjectId(id) : null
}

export const leaveWaitlist = (id) => User.updateOne({ _id: id }, { $unset: { waitlist: 1 } })
