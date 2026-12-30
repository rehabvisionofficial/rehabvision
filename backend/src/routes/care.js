// =============================================================================
// care.js — a PHYSIOTHERAPIST's daily work with linked patients (/api/physio).
//   GET    /overview                         -> patients, counts for the dashboard
//   GET    /review?status=open|handled       -> review list (?patient=<id> for one)
//   POST   /review/:id  { action }           -> acknowledge | handle | reopen
//   GET    /patients/:id/workspace           -> everything about one patient
//   GET    /patients/:id/results?before=     -> older results, a page at a time
//   POST   /patients/:id/program/preview     -> what publishing would change
//   POST   /patients/:id/program             -> publish { …, baseVersion }
//   POST   /patients/:id/pause {from,until}  -> pause the plan;  DELETE = resume
//   POST   /patients/:id/messages            -> send;  PUT …/messages/seen
//   POST   /patients/:id/notes, PUT|DELETE /notes/:id -> private notes
//   GET|POST /templates, PUT|DELETE /templates/:id
// Every request checks again that the patient is linked to this physio.
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Session from '../models/Session.js'
import Program from '../models/Program.js'
import ReviewItem from '../models/ReviewItem.js'
import RoutineSkip from '../models/RoutineSkip.js'
import Message from '../models/Message.js'
import PrivateNote, { MAX_NOTE } from '../models/PrivateNote.js'
import ProgramTemplate, { MAX_TEMPLATES } from '../models/ProgramTemplate.js'
import CustomExercise from '../models/CustomExercise.js'
import { requireAuth, requireRole, requireWorkspace } from '../middleware/auth.js'
import { isValidExerciseId, MAX_EXERCISES_PER_PATIENT } from '../data/exercises.js'
import { customId } from '../data/customExercises.js'
import { isPaused, maxExercises } from '../data/physioStatus.js'
import { addNames, draftProgram, loadPrograms, publishProgram, zoneOf } from '../data/programs.js'
import { openCounts, syncReviews } from '../data/reviews.js'
import { affectedDates, checkAssignments, checkSchedule } from '../shared/program.js'
import { ACTIONS, ROLLING_DAYS } from '../shared/review.js'
import { addDays, isDate, localDate, nextPlanned, versionOn } from '../shared/schedule.js'
import { sendMessage, shownUpTo } from '../data/messages.js'

const router = Router()
router.use(requireAuth, requireRole('physio'))
router.use('/templates', requireWorkspace)

const DAY = 24 * 3600 * 1000
const PAGE = 40
const NOT_FOUND = { error: 'Not found' }
const EXPIRED = { error: 'Your subscription has ended. Renew it in the Billing tab to make changes.' }
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next)
const isId = (v) => mongoose.isObjectIdOrHexString(v)

// Runs before every /patients/:id route: 404 unless the patient is mine right now
router.param('patientId', async (req, res, next, id) => {
  try {
    const patient = isId(id) && await User.findOne({ _id: id, role: 'patient', physio: req.user._id })
    if (!patient) return res.status(404).json({ error: 'Patient not found' })
    req.patient = patient
    next()
  } catch (e) { next(e) }
})

// ---- Dashboard ---------------------------------------------------------------
router.get('/overview', wrap(async (req, res) => {
  const now = new Date()
  await syncReviews(req.user, { now })
  const patients = await User.find({ role: 'patient', physio: req.user._id }).select('name email exercises programPauses planSeen createdAt linkedAt').sort({ name: 1 }).lean()
  const ids = patients.map((p) => p._id)
  const [open, last, versions, unread, recentSessions] = await Promise.all([
    openCounts(req.user._id),
    Session.aggregate([{ $match: { patient: { $in: ids } } }, { $group: { _id: '$patient', at: { $max: '$performedAt' } } }]),
    Program.find({ patient: { $in: ids }, physio: req.user._id, endedOn: { $exists: false } }).select('patient version effectiveFrom timeZone schedule exercises.exerciseId publishedAt').sort({ version: 1 }).lean(),
    Message.aggregate([{ $match: { physio: req.user._id, patient: { $in: ids }, from: 'patient', seenAt: null } }, { $group: { _id: '$patient', n: { $sum: 1 } } }]),
    Session.countDocuments({ patient: { $in: ids }, performedAt: { $gte: new Date(now.getTime() - ROLLING_DAYS * DAY) } }),
  ])
  const lastAt = new Map(last.map((x) => [String(x._id), x.at]))
  const unreadBy = new Map(unread.map((x) => [String(x._id), x.n]))
  const list = patients.map((p) => {
    const id = String(p._id)
    const mine = versions.filter((v) => String(v.patient) === id)
    const today = localDate(now, zoneOf(mine))
    const current = versionOn(mine, today)
    return {
      _id: p._id, name: p.name, email: p.email, createdAt: p.createdAt, linkedAt: p.linkedAt ?? null,
      lastActivity: lastAt.get(id) ?? null,
      exercises: current ? current.exercises.length : (p.exercises ?? []).length,
      schedule: current?.schedule ?? { type: 'none' },
      version: mine.at(-1)?.version ?? 0,
      paused: (p.programPauses ?? []).some((x) => x.from <= today && (!x.until || today <= x.until)),
      next: nextPlanned(mine, p.programPauses, addDays(today, -1)),
      open: open.get(id)?.open ?? 0, reasons: open.get(id)?.reasons ?? [], unread: unreadBy.get(id) ?? 0,
    }
  })
  res.json({
    patients: list, maxExercises: maxExercises(req.user), at: now,
    counts: { patients: list.length, reviews: list.reduce((n, p) => n + p.open, 0), recentSessions, days: ROLLING_DAYS },
  })
}))

// ---- Review list -------------------------------------------------------------
const RESULT_FIELDS = 'exerciseId side plan totalReps goodReps painScore incident performedAt exerciseName exerciseLang endReason source barrier difficulty note occurrence programVersion trackingGaps lostMs clientId review patient'

async function reviewItems(filter, limit) {
  const items = await ReviewItem.find(filter).sort({ eventAt: -1 }).limit(limit).populate('patient', 'name physio').populate('session', RESULT_FIELDS).lean()
  // A patient who left since: their items are no longer shown
  const mine = items.filter((i) => i.patient?.physio?.equals(i.physio))
  const sessions = new Map((await addNames(mine.map((i) => i.session).filter(Boolean))).map((s) => [String(s._id), s]))
  return mine.map((i) => ({
    _id: i._id, kind: i.kind, reasons: i.reasons, data: i.data, eventAt: i.eventAt, status: i.status, history: i.history,
    patient: { _id: i.patient._id, name: i.patient.name }, session: i.session ? sessions.get(String(i.session._id)) : null,
  }))
}

router.get('/review', wrap(async (req, res) => {
  await syncReviews(req.user)
  const filter = { physio: req.user._id, status: req.query.status === 'handled' ? 'handled' : { $ne: 'handled' } }
  if (req.query.patient !== undefined) {
    if (!isId(req.query.patient)) return res.status(404).json(NOT_FOUND)
    filter.patient = req.query.patient
  }
  res.json({ items: await reviewItems(filter, 300) })
}))

router.post('/review/:id', wrap(async (req, res) => {
  const { action } = req.body ?? {}
  if (!isId(req.params.id)) return res.status(404).json(NOT_FOUND)
  if (!ACTIONS.includes(action)) return res.status(400).json({ error: 'Unknown action' })
  const item = await ReviewItem.findOne({ _id: req.params.id, physio: req.user._id })
  if (!item || !await User.exists({ _id: item.patient, physio: req.user._id })) return res.status(404).json(NOT_FOUND)
  const status = { acknowledge: 'acknowledged', handle: 'handled', reopen: 'new' }[action]
  if (item.status !== status) {
    const at = new Date()
    // Only from the state that was seen, so two clicks leave one line in the history
    await ReviewItem.updateOne({ _id: item._id, status: item.status }, { $set: { status }, $push: { history: { action, by: req.user._id, byName: req.user.name, at } } })
    // The patient may see that their result was reviewed: a deliberate step, never just opening it
    if (item.session && action !== 'reopen') {
      await Session.updateOne({ _id: item.session, review: { $exists: false } }, { $set: { review: { at, byName: req.user.name } } })
    }
  }
  res.json({ item: (await reviewItems({ _id: item._id }, 1))[0] })
}))

// ---- One patient ---------------------------------------------------------------
// What a physio may read (privacy policy, "Who can see your data"): every result
// recorded while the patient was with them, and of the rest only the 50 newest.
const RECENT = 50
const results = async (physio, patient, before, limit = PAGE) => {
  const edge = await Session.find({ patient: patient._id }).sort({ performedAt: -1 }).skip(RECENT - 1).limit(1).select('performedAt').lean()
  const allowed = edge.length ? { $or: [{ physio: physio._id }, { performedAt: { $gte: edge[0].performedAt } }] } : {}
  const found = await Session.find({ patient: patient._id, ...allowed, ...(before ? { performedAt: { $lt: before } } : {}) }).sort({ performedAt: -1 }).limit(limit + 1).lean()
  return { sessions: await addNames(found.slice(0, limit)), more: found.length > limit }
}

router.get('/patients/:patientId/workspace', wrap(async (req, res) => {
  const p = req.patient
  const mine = { physio: req.user._id, patient: p._id }
  await syncReviews(req.user, { patientIds: [p._id] })
  const [programs, page, skips, messages, notes, review] = await Promise.all([
    loadPrograms(p), results(req.user, p, null, 100),
    RoutineSkip.find(mine).sort({ date: -1 }).limit(60).select('date barrier at').lean(),
    Message.find(mine).sort({ sentAt: -1 }).limit(200).lean(),
    PrivateNote.find(mine).sort({ createdAt: -1 }).limit(200).lean(),
    reviewItems(mine, 100),
  ])
  const timeZone = zoneOf(programs)
  res.json({
    patient: { _id: p._id, name: p.name, email: p.email, linkedAt: p.linkedAt ?? null },
    programs, pauses: p.programPauses ?? [], planSeen: p.planSeen ?? null, timeZone, today: localDate(new Date(), timeZone),
    ...page, skips, messages: messages.reverse(), notes, review, maxExercises: maxExercises(req.user),
  })
}))

router.get('/patients/:patientId/results', wrap(async (req, res) => {
  const before = new Date(String(req.query.before))
  if (Number.isNaN(before.getTime())) return res.status(400).json({ error: 'Invalid history page' })
  res.json(await results(req.user, req.patient, before))
}))

// ---- Program -------------------------------------------------------------------
router.post('/patients/:patientId/program/preview', wrap(async (req, res) => {
  const draft = await draftProgram(req.user, req.patient, req.body, { clearance: false })
  if (draft.error) return res.status(400).json({ error: draft.error })
  const { programs, next, changes } = draft
  res.json({ changes, next, base: programs.at(-1)?.version ?? 0, affected: affectedDates(programs, { ...next, version: Infinity }, req.patient.programPauses) })
}))

router.post('/patients/:patientId/program', wrap(async (req, res) => {
  if (isPaused(req.user)) return res.status(402).json(EXPIRED)
  if (!Number.isInteger(req.body?.baseVersion)) return res.status(400).json({ error: 'baseVersion is required' })
  const draft = await draftProgram(req.user, req.patient, req.body)
  if (draft.error) return res.status(400).json({ error: draft.error })
  const out = await publishProgram(req.patient, draft, req.body.baseVersion)
  if (out.stale) return res.status(409).json({ error: 'This program was changed somewhere else since you opened it', version: out.version })
  res.status(201).json({ program: out.program })
}))

router.post('/patients/:patientId/pause', wrap(async (req, res) => {
  const p = req.patient
  const today = localDate(new Date(), zoneOf(await loadPrograms(p)))
  const { from = today, until = null } = req.body ?? {}
  if (!isDate(from) || from < today || (until !== null && (!isDate(until) || until < from))) return res.status(400).json({ error: 'Choose valid dates for the break' })
  // One break at a time: a new one replaces what is left of the current one
  p.programPauses = [...endPauses(p.programPauses, today), { from, until, at: new Date() }]
  await p.save()
  res.json({ pauses: p.programPauses })
}))
router.delete('/patients/:patientId/pause', wrap(async (req, res) => {
  const p = req.patient
  p.programPauses = endPauses(p.programPauses, localDate(new Date(), zoneOf(await loadPrograms(p))))
  await p.save()
  res.json({ pauses: p.programPauses })
}))
// Past breaks stay as they were; one that is running ends yesterday; later ones are removed
const endPauses = (pauses, today) => (pauses ?? []).filter((x) => x.from < today)
  .map((x) => ({ from: x.from, until: x.until && x.until < today ? x.until : addDays(today, -1), at: x.at }))

// ---- Messages (the patient sees these) and notes (they never do) -----------------
router.post('/patients/:patientId/messages', wrap(async (req, res) => {
  const { error, message, status } = await sendMessage({ from: 'physio', author: req.user, patient: req.patient._id, physio: req.user._id, body: req.body })
  if (error) return res.status(status).json({ error })
  res.status(201).json({ message })
}))
router.put('/patients/:patientId/messages/seen', wrap(async (req, res) => {
  await Message.updateMany({ patient: req.patient._id, physio: req.user._id, from: 'patient', seenAt: null, ...shownUpTo(req.body) }, { $set: { seenAt: new Date() } })
  res.json({ ok: true })
}))

const cleanText = (v, max) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null)
router.post('/patients/:patientId/notes', wrap(async (req, res) => {
  const text = cleanText(req.body?.text, MAX_NOTE)
  if (!text) return res.status(400).json({ error: `Write a note (max ${MAX_NOTE} characters)` })
  res.status(201).json({ note: await PrivateNote.create({ patient: req.patient._id, physio: req.user._id, text }) })
}))
async function myNote(req) {
  const note = isId(req.params.id) && await PrivateNote.findOne({ _id: req.params.id, physio: req.user._id })
  return note && await User.exists({ _id: note.patient, physio: req.user._id }) ? note : null
}
router.put('/notes/:id', wrap(async (req, res) => {
  const note = await myNote(req)
  if (!note) return res.status(404).json(NOT_FOUND)
  const text = cleanText(req.body?.text, MAX_NOTE)
  if (!text) return res.status(400).json({ error: `Write a note (max ${MAX_NOTE} characters)` })
  note.text = text
  await note.save()
  res.json({ note })
}))
router.delete('/notes/:id', wrap(async (req, res) => {
  const note = await myNote(req)
  if (!note) return res.status(404).json(NOT_FOUND)
  await note.deleteOne()
  res.json({ ok: true })
}))

// ---- Templates -------------------------------------------------------------------
async function checkTemplate(physio, body) {
  const name = cleanText(body?.name, 80)
  if (!name) return { error: 'Give the template a name (max 80 characters)' }
  const custom = new Map((await CustomExercise.find({ owner: physio._id }).select('movement').lean()).map((c) => [customId(c), c.movement]))
  const a = checkAssignments(body.exercises, { limit: MAX_EXERCISES_PER_PATIENT, isKnown: (id) => isValidExerciseId(id) || custom.has(id), movementOf: (id) => custom.get(id), clearance: false })
  if (a.error) return a
  if (!a.exercises.length) return { error: 'Add at least one exercise' }
  // End dates belong to one patient's plan
  const s = checkSchedule(body.schedule && { ...body.schedule, endDate: undefined })
  return s.error ? s : { value: { name, exercises: a.exercises, schedule: s.schedule } }
}
router.get('/templates', wrap(async (req, res) => {
  res.json({ templates: await ProgramTemplate.find({ owner: req.user._id }).sort({ name: 1 }).lean() })
}))
router.post('/templates', wrap(async (req, res) => {
  const { error, value } = await checkTemplate(req.user, req.body)
  if (error) return res.status(400).json({ error })
  if (await ProgramTemplate.countDocuments({ owner: req.user._id }) >= MAX_TEMPLATES) return res.status(400).json({ error: `You can save at most ${MAX_TEMPLATES} templates` })
  res.status(201).json({ template: await ProgramTemplate.create({ ...value, owner: req.user._id }) })
}))
router.put('/templates/:id', wrap(async (req, res) => {
  const { error, value } = await checkTemplate(req.user, req.body)
  if (error) return res.status(400).json({ error })
  const template = isId(req.params.id) && await ProgramTemplate.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, { $set: value }, { returnDocument: 'after' })
  if (!template) return res.status(404).json(NOT_FOUND)
  res.json({ template })
}))
router.delete('/templates/:id', wrap(async (req, res) => {
  const r = isId(req.params.id) && await ProgramTemplate.deleteOne({ _id: req.params.id, owner: req.user._id })
  if (!r?.deletedCount) return res.status(404).json(NOT_FOUND)
  res.json({ ok: true })
}))

export default router
