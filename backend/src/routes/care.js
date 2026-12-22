// =============================================================================
// care.js — the physio's day: review list, one patient's page, messages, private
// notes, pauses and templates. Every route reads the patient again through
// findMyPatient, so access ends the moment the link does.
//   GET    /api/physio/review?status=open|all&patient=&kind=&page=
//   POST   /api/physio/review              { ref, status, eventAt }
//   GET    /api/physio/patients/:id        -> everything on the patient's page (no private notes)
//   PUT    /api/physio/patients/:id/pause  { until: "YYYY-MM-DD" | null }     DELETE -> resume
//   GET/POST /api/physio/patients/:id/messages   { text, session?, clientId }
//   GET/POST /api/physio/patients/:id/notes      { text }     (private)
//   PUT/DELETE /api/physio/patients/:id/notes/:noteId
//   GET/POST /api/physio/templates         { name, exercises, schedule }     DELETE /templates/:id
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Session from '../models/Session.js'
import Message from '../models/Message.js'
import PrivateNote from '../models/PrivateNote.js'
import ProgramTemplate from '../models/ProgramTemplate.js'
import ProgramVersion from '../models/ProgramVersion.js'
import ReviewAction, { ACTIONS } from '../models/ReviewAction.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { findMyPatient } from './physio.js'
import { isPaused } from '../data/physioStatus.js'
import { SIDES, isValidExerciseId } from '../data/exercises.js'
import { isCustomId } from '../data/customExercises.js'
import { isDate, isPausedOn, localDate, validateSchedule } from '../data/schedule.js'
import { LIVE_FIELDS, nameSessions, progressFor, templateFrom, templateSchedule, zoneOf } from '../data/program.js'
import { reportFilter, reviewItems } from '../data/review.js'
import { notifyReply } from '../data/reminders.js'

const router = Router()
router.use(requireAuth, requireRole('physio'))

const PAGE = 25
const REF_RE = /^(session:[0-9a-f]{24}|thread:[0-9a-f]{24}|signal:(missing|quality|tracking|quiet):[0-9a-f]{24}:\d{4}-\d{2}-\d{2})$/
const MAX_TEMPLATES = 50
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next)

// Messages from patients that came after my last answer: one per patient
export async function unanswered(physioId, patientIds) {
  const rows = await Message.aggregate([
    { $match: { physio: physioId, patient: { $in: patientIds } } },
    { $sort: { createdAt: 1 } },
    { $group: { _id: '$patient', from: { $last: '$from' }, text: { $last: '$text' }, at: { $last: '$createdAt' }, session: { $last: '$session' } } },
    { $match: { from: 'patient' } },
  ])
  return rows.map((r) => ({ patient: r._id, text: r.text, at: r.at, session: r.session }))
}

// shortcut: a physio's whole list is worked out in memory (50 patients at most per
// plan); store the items if a plan ever allows hundreds of patients.
async function myItems(physio, patients) {
  const ids = patients.map((p) => p._id)
  const [sessions, threads, progress, actions] = await Promise.all([
    Session.find({ patient: { $in: ids }, physio: physio._id, ...reportFilter }).select(`patient ${LIVE_FIELDS}`).sort({ performedAt: -1 }).limit(1000).lean().then(nameSessions),
    unanswered(physio._id, ids),
    progressFor(patients),
    ReviewAction.find({ physio: physio._id, patient: { $in: ids } }).lean(),
  ])
  return reviewItems({ patients, sessions, threads, progress, actions })
}

// For the physio's optional daily digest (data/reminders.js)
export async function openReviewCount(physio) {
  const patients = await User.find({ role: 'patient', physio: physio._id }).select('name exercises program')
  return (await myItems(physio, patients)).filter((i) => !i.resolved).length
}

router.get('/review', wrap(async (req, res) => {
  const { status = 'open', patient, kind, page } = req.query
  if (patient !== undefined && !mongoose.isObjectIdOrHexString(patient)) return res.status(404).json({ error: 'Patient not found' })
  const patients = await User.find({ role: 'patient', physio: req.user._id, ...(patient && { _id: patient }) }).select('name exercises program')
  const all = await myItems(req.user, patients)
  const open = all.filter((i) => !i.resolved)
  const list = (status === 'all' ? all : open).filter((i) => !kind || i.kind === kind)
  const n = Math.max(1, Number.parseInt(page, 10) || 1)
  res.json({
    items: list.slice((n - 1) * PAGE, n * PAGE), total: list.length, pageSize: PAGE,
    counts: { open: open.length, all: all.length, byPatient: open.reduce((m, i) => ({ ...m, [i.patient]: (m[i.patient] ?? 0) + 1 }), {}), questions: open.filter((i) => i.kind === 'question').length },
  })
}))

// Adds one decision. Opening an item never calls this: only a deliberate button does.
export async function decide(physio, { ref, patient, status, eventAt }) {
  return ReviewAction.findOneAndUpdate(
    { physio: physio._id, ref },
    {
      $set: { status, eventAt, patient },
      $push: { history: { $each: [{ status, at: new Date(), by: physio._id, byName: physio.name }], $slice: -50 } },
    },
    { upsert: true, returnDocument: 'after' },
  )
}

router.post('/review', wrap(async (req, res) => {
  const { ref, status, eventAt } = req.body ?? {}
  if (typeof ref !== 'string' || !REF_RE.test(ref) || !ACTIONS.includes(status) || typeof eventAt !== 'string' || Number.isNaN(new Date(eventAt).getTime())) {
    return res.status(400).json({ error: 'Invalid review' })
  }
  const [type, a, b] = ref.split(':')
  const patientId = type === 'session' ? (await Session.findOne({ _id: a, physio: req.user._id }).select('patient').lean())?.patient : type === 'thread' ? a : b
  const mine = patientId && await User.exists({ _id: patientId, role: 'patient', physio: req.user._id })
  if (!mine) return res.status(404).json({ error: 'Not found' })
  const saved = await decide(req.user, { ref, patient: patientId, status, eventAt: new Date(eventAt) })
  res.json({ status: saved.status, history: saved.history })
}))

router.get('/patients/:id', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const [progress, sessions, versions, messages, items] = await Promise.all([
    progressFor([patient]),
    Session.find({ patient: patient._id }).sort({ performedAt: -1 }).limit(200).select(`patient ${LIVE_FIELDS}`).lean().then(nameSessions),
    ProgramVersion.find({ patient: patient._id, physio: req.user._id }).sort({ version: -1 }).limit(50).lean(),
    Message.find({ patient: patient._id, physio: req.user._id }).sort({ createdAt: -1 }).limit(200).lean(),
    myItems(req.user, [patient]),
  ])
  await Message.updateMany({ patient: patient._id, physio: req.user._id, from: 'patient', readAt: { $exists: false } }, { $set: { readAt: new Date() } })
  const { sessions: _s, ...now } = progress.get(String(patient._id))
  res.json({
    patient: { _id: patient._id, name: patient.name, email: patient.email, createdAt: patient.createdAt, exercises: patient.exercises, program: patient.program ?? null },
    timeZone: zoneOf(patient), ...now, sessions, versions, messages: messages.reverse(), review: items,
  })
}))

// ---- Pause and resume: days in between are not due and send no reminder --------
router.put('/patients/:id/pause', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  if (!patient.program) return res.status(400).json({ error: 'Publish a plan first' })
  const until = req.body?.until ?? null
  const today = localDate(new Date(), zoneOf(patient))
  if (until !== null && (!isDate(until) || until <= today)) return res.status(400).json({ error: 'Choose a day after today' })
  const pauses = (patient.program.pauses ?? []).filter((p) => !isPausedOn([p], today) && p.from < today)
  const current = (patient.program.pauses ?? []).find((p) => isPausedOn([p], today))
  patient.program.pauses = [...pauses, { from: current?.from ?? today, until: until ?? undefined }]
  await patient.save()
  res.json({ program: patient.program })
}))

router.delete('/patients/:id/pause', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const today = localDate(new Date(), zoneOf(patient))
  if (patient.program?.pauses) {
    // today is the first day back; a pause that also began today never happened
    patient.program.pauses = patient.program.pauses.map((p) => (isPausedOn([p], today) ? { from: p.from, until: today } : p)).filter((p) => !p.until || p.until > p.from)
    await patient.save()
  }
  res.json({ program: patient.program ?? null })
}))

// ---- Messages -----------------------------------------------------------------
export function validateMessage(body) {
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > 1000) return { error: 'Write a message (max 1000 characters)' }
  if (body.clientId !== undefined && (typeof body.clientId !== 'string' || !/^[\w-]{8,64}$/.test(body.clientId))) return { error: 'Invalid message' }
  if (body.session !== undefined && body.session !== null && !mongoose.isObjectIdOrHexString(body.session)) return { error: 'Invalid message' }
  return { text, clientId: body.clientId, session: body.session ?? undefined }
}

// Stores a message once, however often it is sent
export async function addMessage({ patient, physio, from, author, input }) {
  if (input.session && !await Session.exists({ _id: input.session, patient })) return null
  try {
    return { message: await Message.create({ patient, physio, from, authorName: author.name, text: input.text, clientId: input.clientId, session: input.session }), fresh: true }
  } catch (e) {
    if (e.code !== 11000) throw e
    return { message: await Message.findOne({ patient, from, clientId: input.clientId }), fresh: false }
  }
}

router.get('/patients/:id/messages', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const messages = await Message.find({ patient: patient._id, physio: req.user._id }).sort({ createdAt: -1 }).limit(200).lean()
  res.json({ messages: messages.reverse() })
}))

router.post('/patients/:id/messages', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const input = validateMessage(req.body)
  if (input.error) return res.status(400).json({ error: input.error })
  const waiting = await unanswered(req.user._id, [patient._id])
  const done = await addMessage({ patient: patient._id, physio: req.user._id, from: 'physio', author: req.user, input })
  if (!done) return res.status(404).json({ error: 'Not found' })
  if (done.fresh) {
    // The answer goes on the record of what it answers; reports still need "reviewed" to close
    if (waiting[0]) await decide(req.user, { ref: `thread:${patient._id}`, patient: patient._id, status: 'replied', eventAt: waiting[0].at })
    const report = input.session && await Session.findOne({ _id: input.session, physio: req.user._id, ...reportFilter }).select('reportedAt performedAt').lean()
    if (report) {
      const before = await ReviewAction.findOne({ physio: req.user._id, ref: `session:${report._id}` }).select('status').lean()
      if (!['reviewed', 'handled'].includes(before?.status)) await decide(req.user, { ref: `session:${report._id}`, patient: patient._id, status: 'replied', eventAt: report.reportedAt ?? report.performedAt })
    }
    notifyReply(patient, done.message).catch((e) => console.error('Reply notification failed:', e.message))
  }
  res.status(done.fresh ? 201 : 200).json({ message: done.message })
}))

// ---- Private notes: only here, only for the physio who wrote them ----------------
const noteText = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 2000 ? v.trim() : null)
const toNote = (n) => ({ _id: n._id, text: n.text, createdAt: n.createdAt, updatedAt: n.updatedAt })

router.get('/patients/:id/notes', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const notes = await PrivateNote.find({ physio: req.user._id, patient: patient._id }).sort({ createdAt: -1 }).limit(200)
  res.json({ notes: notes.map(toNote) })
}))
router.post('/patients/:id/notes', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const text = noteText(req.body?.text)
  if (!text) return res.status(400).json({ error: 'Write a note (max 2000 characters)' })
  res.status(201).json({ note: toNote(await PrivateNote.create({ physio: req.user._id, patient: patient._id, text })) })
}))
router.put('/patients/:id/notes/:noteId', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  const text = noteText(req.body?.text)
  if (!text) return res.status(400).json({ error: 'Write a note (max 2000 characters)' })
  const note = mongoose.isObjectIdOrHexString(req.params.noteId) &&
    await PrivateNote.findOneAndUpdate({ _id: req.params.noteId, physio: req.user._id, patient: patient._id }, { $set: { text } }, { returnDocument: 'after' })
  if (!note) return res.status(404).json({ error: 'Not found' })
  res.json({ note: toNote(note) })
}))
router.delete('/patients/:id/notes/:noteId', wrap(async (req, res) => {
  const patient = await findMyPatient(req, res)
  if (!patient) return
  if (mongoose.isObjectIdOrHexString(req.params.noteId)) await PrivateNote.deleteOne({ _id: req.params.noteId, physio: req.user._id, patient: patient._id })
  res.json({ ok: true })
}))

// ---- Templates ------------------------------------------------------------------
router.get('/templates', wrap(async (req, res) => {
  const list = await ProgramTemplate.find({ physio: req.user._id }).sort({ name: 1 }).lean()
  res.json({ templates: list.map(({ _id, name, exercises, schedule, updatedAt }) => ({ _id, name, exercises, schedule, updatedAt })) })
}))
router.post('/templates', wrap(async (req, res) => {
  if (isPaused(req.user)) return res.status(402).json({ error: 'Your subscription has ended. Renew it in the Billing tab to make changes.' })
  const { name, exercises, schedule } = req.body ?? {}
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return res.status(400).json({ error: 'Name the template (max 80 characters)' })
  // Values are checked in full when the plan is published for a patient
  if (!Array.isArray(exercises) || !exercises.length || exercises.length > 50 ||
      !exercises.every((a) => a && (isValidExerciseId(a.exerciseId) || isCustomId(a.exerciseId)) && SIDES.includes(a.side)) || JSON.stringify(exercises).length > 60000) {
    return res.status(400).json({ error: 'Add at least one exercise first' })
  }
  const days = validateSchedule(schedule)
  if (days.error) return res.status(400).json({ error: days.error })
  if (await ProgramTemplate.countDocuments({ physio: req.user._id }) >= MAX_TEMPLATES) return res.status(400).json({ error: 'You can keep at most 50 templates' })
  const t = await ProgramTemplate.create({ physio: req.user._id, name: name.trim(), exercises: templateFrom(exercises), schedule: templateSchedule(days.schedule) })
  res.status(201).json({ template: { _id: t._id, name: t.name, exercises: t.exercises, schedule: t.schedule, updatedAt: t.updatedAt } })
}))
router.delete('/templates/:id', wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
  await ProgramTemplate.deleteOne({ _id: req.params.id, physio: req.user._id })
  res.json({ ok: true })
}))

export default router
