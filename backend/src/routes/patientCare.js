// =============================================================================
// patientCare.js — a PATIENT's plan, week and messages (/api/patient).
//   GET  /plan                 -> versions, breaks, recent results, unread, choices
//   PUT  /plan/seen {version}  -> I have seen this version
//   POST /skip {barrier?}      -> not today;  DELETE /skip = undo
//   GET  /messages             -> my messages (also from an earlier physio)
//   POST /messages, PUT /messages/seen
//   PUT  /care                 -> my goal and display choices
// The physio's private notes are never read here (models/PrivateNote.js).
// =============================================================================

import { Router } from 'express'
import Session from '../models/Session.js'
import Message from '../models/Message.js'
import RoutineSkip from '../models/RoutineSkip.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { addNames, currentProgram, loadPrograms, zoneOf } from '../data/programs.js'
import { sendMessage, shownUpTo } from '../data/messages.js'
import { reviewSkip } from '../data/reviews.js'
import { BARRIERS } from '../shared/review.js'
import { localDate, versionOn } from '../shared/schedule.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next)
const DAY = 24 * 3600 * 1000

export const MILESTONES = ['first_setup', 'first_checkin', 'first_question', 'plan_reviewed']

router.get('/plan', wrap(async (req, res) => {
  const me = req.user
  const now = new Date()
  const programs = await loadPrograms(me)
  const timeZone = zoneOf(programs)
  const current = await currentProgram(me, programs, now)
  const [sessions, skips, unread, reply, last] = await Promise.all([
    Session.find({ patient: me._id, performedAt: { $gte: new Date(now.getTime() - 15 * DAY) } }).select('-reps -physio').sort({ performedAt: -1 }).lean(),
    RoutineSkip.find({ patient: me._id }).sort({ date: -1 }).limit(20).select('date barrier').lean(),
    me.physio ? Message.countDocuments({ patient: me._id, physio: me.physio, from: 'physio', seenAt: null }) : 0,
    me.physio ? Message.findOne({ patient: me._id, physio: me.physio, from: 'physio' }).sort({ sentAt: -1 }).lean() : null,
    Session.findOne({ patient: me._id }).sort({ performedAt: -1 }).select('performedAt').lean(),
  ])
  res.json({
    // Only what the plan needs: the versions of this connection, never another physio's
    programs: programs.map(({ patient, physio, ...p }) => p), current: current?.version ?? null,
    pauses: me.programPauses ?? [], planSeen: me.planSeen ?? null, timeZone, today: localDate(now, timeZone), at: now,
    sessions: await addNames(sessions), skips, unread, lastReply: reply, lastActivity: last?.performedAt ?? null, care: me.care ?? {},
  })
}))

router.put('/plan/seen', wrap(async (req, res) => {
  const newest = (await loadPrograms(req.user)).at(-1)?.version ?? 0
  if (!Number.isInteger(req.body?.version) || req.body.version < 0 || req.body.version > newest) return res.status(400).json({ error: 'Invalid plan' })
  if ((req.user.planSeen ?? -1) < req.body.version) {
    req.user.planSeen = req.body.version
    await req.user.save()
  }
  res.json({ planSeen: req.user.planSeen })
}))

router.post('/skip', wrap(async (req, res) => {
  const me = req.user
  const programs = await loadPrograms(me)
  const today = localDate(new Date(), zoneOf(programs))
  const { barrier } = req.body ?? {}
  if (barrier !== undefined && !BARRIERS.includes(barrier)) return res.status(400).json({ error: 'Unknown reason' })
  if (!versionOn(programs, today)) return res.status(400).json({ error: 'You have no exercises to skip today' })
  const skip = await RoutineSkip.findOneAndUpdate(
    { patient: me._id, date: today }, { $set: { physio: me.physio, ...(barrier ? { barrier } : {}) }, $setOnInsert: { at: new Date() } },
    { upsert: true, returnDocument: 'after' },
  )
  await reviewSkip(skip)
  res.status(201).json({ skip: { date: skip.date, barrier: skip.barrier } })
}))
router.delete('/skip', wrap(async (req, res) => {
  const today = localDate(new Date(), zoneOf(await loadPrograms(req.user)))
  await RoutineSkip.deleteOne({ patient: req.user._id, date: today })
  res.json({ ok: true })
}))

router.get('/messages', wrap(async (req, res) => {
  const messages = await Message.find({ patient: req.user._id }).sort({ sentAt: -1 }).limit(200).lean()
  res.json({ messages: messages.reverse(), canSend: !!req.user.physio })
}))
router.post('/messages', wrap(async (req, res) => {
  if (!req.user.physio) return res.status(403).json({ error: 'You are not connected to a physiotherapist, so messages can’t be sent' })
  const { error, message, status } = await sendMessage({ from: 'patient', author: req.user, patient: req.user._id, physio: req.user.physio, body: req.body })
  if (error) return res.status(status).json({ error })
  res.status(201).json({ message })
}))
router.put('/messages/seen', wrap(async (req, res) => {
  await Message.updateMany({ patient: req.user._id, from: 'physio', seenAt: null, ...shownUpTo(req.body) }, { $set: { seenAt: new Date() } })
  res.json({ ok: true })
}))

router.put('/care', wrap(async (req, res) => {
  const b = req.body ?? {}
  const care = { ...(req.user.toObject().care ?? {}) }
  if (b.goal !== undefined) {
    if (typeof b.goal !== 'string' || b.goal.length > 200) return res.status(400).json({ error: 'Your goal can have at most 200 characters' })
    care.goal = b.goal.trim() || undefined
  }
  for (const k of ['hideProgress', 'quiet']) if (typeof b[k] === 'boolean') care[k] = b[k]
  if (['minimal', 'encouraging'].includes(b.tone)) care.tone = b.tone
  if (MILESTONES.includes(b.milestone)) care.milestones = [...new Set([...(care.milestones ?? []), b.milestone])]
  req.user.care = care
  await req.user.save()
  res.json({ care })
}))

export default router
