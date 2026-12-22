// =============================================================================
// me.js — my own settings, for patients and physios. Nobody else can read them.
//   GET    /api/me/preferences        -> settings, push status, my devices
//   PUT    /api/me/preferences        { goal, guide, hideProgress, hideCelebrations, seenVersion, milestone, reminders }
//   POST   /api/me/push               { endpoint, keys: { p256dh, auth }, label }
//   DELETE /api/me/push               { endpoint }   this browser (log out, switch off)
//   DELETE /api/me/push/:id                          one of my other devices
//   POST   /api/me/push/test
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import Preference from '../models/Preference.js'
import PushSubscription from '../models/PushSubscription.js'
import { requireAuth } from '../middleware/auth.js'
import { REMINDER_DEFAULTS, isPushEndpoint, pushReady, sendTest } from '../data/reminders.js'
import { isDate, isTimeZone } from '../data/schedule.js'

const router = Router()
router.use(requireAuth)
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next)

export const MILESTONES = ['firstSetup', 'firstCheckIn', 'firstQuestion', 'firstPlanReview']
const MAX_DEVICES = 10
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const isBool = (v) => typeof v === 'boolean'
const emptyOr = (ok) => (v) => v === null || ok(v)
const isMoment = (v) => typeof v === 'string' && v.length <= 40 && !Number.isNaN(new Date(v).getTime())

const FIELDS = {
  goal: emptyOr((v) => typeof v === 'string' && v.length <= 200), guide: (v) => ['encouraging', 'minimal'].includes(v),
  hideProgress: isBool, hideCelebrations: isBool, seenVersion: (v) => Number.isInteger(v) && v >= 0,
}
const REMINDER_FIELDS = {
  enabled: isBool, routines: isBool, replies: isBool, recaps: isBool, digest: isBool, followUp: isBool, time: isTime, quietFrom: isTime, quietTo: isTime,
  timeZone: isTimeZone, pausedUntil: emptyOr(isDate), snoozedUntil: emptyOr(isMoment), askedAt: emptyOr(isMoment),
}

// Turns a request into a database update, or { error }
export function preferenceUpdate(body) {
  const $set = {}
  const $unset = {}
  const put = (path, v) => { if (v === null || v === '') $unset[path] = 1; else $set[path] = v }
  const { reminders = {}, milestone, ...own } = body ?? {}
  for (const [k, v] of Object.entries(own)) {
    if (!Object.hasOwn(FIELDS, k) || !FIELDS[k](v)) return { error: 'Invalid settings' }
    put(k, typeof v === 'string' ? v.trim() : v)
  }
  if (!reminders || typeof reminders !== 'object') return { error: 'Invalid settings' }
  for (const [k, v] of Object.entries(reminders)) {
    if (!Object.hasOwn(REMINDER_FIELDS, k) || !REMINDER_FIELDS[k](v)) return { error: 'Invalid settings' }
    put(`reminders.${k}`, v)
  }
  if (milestone !== undefined && !MILESTONES.includes(milestone)) return { error: 'Invalid settings' }
  return { update: { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) }, milestone }
}

async function view(userId) {
  const [pref, devices] = await Promise.all([
    Preference.findOne({ user: userId }).lean(),
    PushSubscription.find({ user: userId }).sort({ updatedAt: -1 }).lean(),
  ])
  const { goal = '', guide = 'encouraging', hideProgress = false, hideCelebrations = false, seenVersion = 0, milestones = {}, reminders } = pref ?? {}
  return {
    preferences: { goal, guide, hideProgress, hideCelebrations, seenVersion, milestones, reminders: { ...REMINDER_DEFAULTS, ...reminders } },
    // never the endpoint: whoever has it can send to that browser
    push: { configured: pushReady(), publicKey: process.env.VAPID_PUBLIC_KEY ?? null, devices: devices.map((d) => ({ _id: d._id, label: d.label, createdAt: d.createdAt })) },
  }
}

router.get('/preferences', wrap(async (req, res) => res.json(await view(req.user._id))))

router.put('/preferences', wrap(async (req, res) => {
  const { error, update, milestone } = preferenceUpdate(req.body)
  if (error) return res.status(400).json({ error })
  const user = req.user._id
  await Preference.updateOne({ user }, { ...update, $setOnInsert: { user } }, { upsert: true })
  let first = false
  if (milestone) { // each one is given once, ever
    const r = await Preference.updateOne({ user, [`milestones.${milestone}`]: { $exists: false } }, { $set: { [`milestones.${milestone}`]: new Date().toISOString() } })
    first = r.modifiedCount === 1
  }
  res.json({ ...await view(user), milestone: first ? milestone : null })
}))

router.post('/push', wrap(async (req, res) => {
  if (!pushReady()) return res.status(503).json({ error: 'Notifications are not set up on this server yet' })
  const { endpoint, keys, label } = req.body ?? {}
  const key = (v) => typeof v === 'string' && /^[\w-]{16,200}=*$/.test(v)
  if (!isPushEndpoint(endpoint) || !key(keys?.p256dh) || !key(keys?.auth)) return res.status(400).json({ error: 'Invalid notification details' })
  const mine = await PushSubscription.countDocuments({ user: req.user._id })
  if (mine >= MAX_DEVICES) await PushSubscription.findOneAndDelete({ user: req.user._id }, { sort: { updatedAt: 1 } })
  // The same browser used by another account now belongs to this one only
  await PushSubscription.findOneAndUpdate(
    { endpoint }, { $set: { user: req.user._id, keys: { p256dh: keys.p256dh, auth: keys.auth }, label: typeof label === 'string' ? label.slice(0, 80) : undefined } }, { upsert: true },
  )
  await Preference.updateOne({ user: req.user._id }, { $set: { 'reminders.enabled': true } }, { upsert: true })
  res.status(201).json(await view(req.user._id))
}))

router.delete('/push', wrap(async (req, res) => {
  const { endpoint } = req.body ?? {}
  if (typeof endpoint === 'string') await PushSubscription.deleteOne({ user: req.user._id, endpoint })
  res.json(await view(req.user._id))
}))

router.delete('/push/:id', wrap(async (req, res) => {
  if (mongoose.isObjectIdOrHexString(req.params.id)) await PushSubscription.deleteOne({ user: req.user._id, _id: req.params.id })
  res.json(await view(req.user._id))
}))

router.post('/push/test', wrap(async (req, res) => {
  if (!pushReady()) return res.status(503).json({ error: 'Notifications are not set up on this server yet' })
  const result = await sendTest(req.user)
  if (result !== 'sent') return res.status(502).json({ error: 'The test could not be sent. Turn notifications off and on again.' })
  res.json({ ok: true })
}))

export default router
