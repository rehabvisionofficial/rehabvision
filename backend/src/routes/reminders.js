// =============================================================================
// reminders.js — reminder settings and devices, for patients and physios.
//   GET    /api/reminders            -> what to show now, my settings, my devices
//   PUT    /api/reminders            -> change settings
//   POST   /api/reminders/devices    -> this browser may receive reminders
//   DELETE /api/reminders/devices/:id -> stop one;  DELETE /devices {endpoint} = this browser
// Push addresses are write-only: they are never sent back.
// =============================================================================

import { createHash } from 'node:crypto'
import { Router } from 'express'
import mongoose from 'mongoose'
import PushDevice from '../models/PushDevice.js'
import { requireAuth } from '../middleware/auth.js'
import { pushPublicKey, validSubscription } from '../config/push.js'
import { itemsFor, loadState, parsePrefs, prefsOf } from '../data/reminders.js'

const router = Router()
router.use(requireAuth)
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next)
const hash = (endpoint) => createHash('sha256').update(endpoint).digest('hex')
const MAX_DEVICES = 10

const devicesOf = async (user) => (await PushDevice.find({ user: user._id }).sort({ lastSeenAt: -1 }).lean())
  .map((d) => ({ _id: d._id, label: d.label, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, id: d.endpointHash.slice(0, 16) }))

router.get('/', wrap(async (req, res) => {
  const now = new Date()
  res.json({ items: itemsFor(await loadState(req.user, now), now), prefs: prefsOf(req.user), devices: await devicesOf(req.user), pushKey: pushPublicKey() })
}))

router.put('/', wrap(async (req, res) => {
  const { error, set } = parsePrefs(req.body)
  if (error) return res.status(400).json({ error })
  for (const [k, v] of Object.entries(set)) req.user.set(`reminders.${k}`, v ?? undefined)
  await req.user.save()
  res.json({ prefs: prefsOf(req.user) })
}))

router.post('/devices', wrap(async (req, res) => {
  if (!pushPublicKey()) return res.status(503).json({ error: 'Device reminders are not set up yet' })
  const { subscription, label, refresh } = req.body ?? {}
  if (!validSubscription(subscription)) return res.status(400).json({ error: 'This browser can’t receive reminders' })
  const endpointHash = hash(subscription.endpoint)
  const existing = await PushDevice.findOne({ endpointHash })
  // refresh: the app checking in when it opens. It never adds a device by itself.
  if (refresh && !existing?.user.equals(req.user._id)) return res.json({ devices: await devicesOf(req.user), known: false })
  if (!existing && await PushDevice.countDocuments({ user: req.user._id }) >= MAX_DEVICES) return res.status(400).json({ error: 'Remove another device first' })
  // The same browser with another account: it now belongs to this one only
  await PushDevice.updateOne({ endpointHash }, {
    $set: {
      user: req.user._id, endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
      label: typeof label === 'string' ? label.replace(/[^\w ()./-]/g, '').slice(0, 60) : '', lastSeenAt: new Date(),
    },
    $setOnInsert: { createdAt: new Date() },
  }, { upsert: true })
  if (!refresh) {
    req.user.set('reminders.push', true)
    req.user.set('reminders.asked', true)
    await req.user.save()
  }
  res.status(201).json({ devices: await devicesOf(req.user), known: true })
}))

router.delete('/devices', wrap(async (req, res) => {
  if (typeof req.body?.endpoint === 'string') await PushDevice.deleteOne({ endpointHash: hash(req.body.endpoint), user: req.user._id })
  res.json({ devices: await devicesOf(req.user) })
}))
router.delete('/devices/:id', wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
  await PushDevice.deleteOne({ _id: req.params.id, user: req.user._id })
  res.json({ devices: await devicesOf(req.user) })
}))

export default router
