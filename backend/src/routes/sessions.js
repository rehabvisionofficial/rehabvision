// =============================================================================
// sessions.js — exercise sessions, for logged-in PATIENTS.
//   POST /api/sessions       -> save a finished session
//   GET  /api/sessions/mine  -> my recent sessions
// (Physios see sessions through /api/physio/...)
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import Session from '../models/Session.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { isValidExerciseId, SIDES } from '../data/exercises.js'
import CustomExercise from '../models/CustomExercise.js'
import { isCustomId, objectIdOf } from '../data/customExercises.js'
import Program from '../models/Program.js'
import { addNames, loadPrograms, nameForRecord, zoneOf } from '../data/programs.js'
import { CLIENT_ID } from '../data/messages.js'
import { reviewSession } from '../data/reviews.js'
import { MAX_SETS } from '../shared/program.js'
import { BARRIERS } from '../shared/review.js'
import { addDays, isDate, localDate, zonedInstant } from '../shared/schedule.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))

const MAX_REPS_PER_SESSION = 1000
const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180
const validSides = (s, side) => s === undefined || (side === 'both' && s && typeof s === 'object' && isAngle(s.left) && isAngle(s.right))

// What a patient can report with a result, right away or a moment later.
// Returns { error } or { set } with only the fields that were sent.
const DIFFICULTY = ['easy', 'right', 'hard']
export function parseReport(b = {}) {
  const set = {}
  const given = (v) => v !== undefined && v !== null
  if (given(b.painScore)) {
    if (!Number.isInteger(b.painScore) || b.painScore < 0 || b.painScore > 10) return { error: 'painScore must be a whole number from 0 to 10' }
    set.painScore = b.painScore
  }
  if (given(b.incident)) {
    if (typeof b.incident !== 'string' || b.incident.length > 500) return { error: 'Invalid incident report' }
    if (b.incident.trim()) set.incident = b.incident.trim()
  }
  if (given(b.note)) {
    if (typeof b.note !== 'string' || b.note.length > 500) return { error: 'Invalid note' }
    if (b.note.trim()) set.note = b.note.trim()
  }
  if (given(b.difficulty)) {
    if (!DIFFICULTY.includes(b.difficulty)) return { error: 'Invalid report' }
    set.difficulty = b.difficulty
  }
  if (given(b.barrier)) {
    if (!BARRIERS.includes(b.barrier)) return { error: 'Invalid report' }
    set.barrier = b.barrier
  }
  return { set }
}

const count = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : undefined)

// POST /api/sessions
// Body: { exerciseId, side, plan: {startAngle, targetAngle, permittedMin, permittedMax, reps, sets?},
//         reps: [{ peakAngle, reachedTarget, t, sides? }], rhythm?, performedAt?, + the report (parseReport),
//         clientId?, programVersion?, startedAt?, source?, endReason?, method?, trackingGaps?, lostMs? }
// The patient is taken from the login token, never from the body, so nobody
// can save sessions for someone else. Sending the same clientId again returns
// the record that is already there (200) instead of making a second one.
router.post('/', async (req, res, next) => {
  try {
    const body = req.body ?? {}
    const { exerciseId, side, plan, reps, performedAt, clientId } = body
    if (clientId !== undefined && (typeof clientId !== 'string' || !CLIENT_ID.test(clientId))) return res.status(400).json({ error: 'Invalid session' })

    const report = parseReport(body)
    if (report.error) return res.status(400).json({ error: report.error })
    const again = async () => {
      const existing = clientId && await Session.findOne({ patient: req.user._id, clientId })
      return existing ? saveReport(existing, report.set, { keep: true }) : null
    }
    const saved = await again()
    if (saved) return res.json({ session: saved, repeated: true })

    if (!SIDES.includes(side)) return res.status(400).json({ error: 'side must be left, right or both' })
    if (body.rhythm !== undefined && !(side === 'both' && body.rhythm === 'alternating')) return res.status(400).json({ error: 'Invalid session' })
    // The program version the phone says it followed (only this patient's own)
    const program = Number.isInteger(body.programVersion) && body.programVersion > 0
      ? await Program.findOne({ patient: req.user._id, version: body.programVersion }).lean()
      : null
    const planned = program?.exercises.find((a) => a.exerciseId === exerciseId && a.side === side)

    // Built-in, a custom one that still exists, or one that was in that program (sessions
    // saved offline may arrive after the physio deleted the exercise)
    const known = isValidExerciseId(exerciseId) || !!planned ||
      (isCustomId(exerciseId) && await CustomExercise.exists({ _id: objectIdOf(exerciseId) }))
    if (!known) return res.status(400).json({ error: 'Unknown exercise' })

    if (!plan || typeof plan !== 'object' ||
        !['startAngle', 'targetAngle', 'permittedMin', 'permittedMax'].every((k) => isAngle(plan[k])) ||
        !Number.isInteger(plan.reps) || plan.reps < 1 || plan.reps > 100 ||
        (plan.sets !== undefined && !(Number.isInteger(plan.sets) && plan.sets >= 1 && plan.sets <= MAX_SETS))) {
      return res.status(400).json({ error: 'Invalid plan' })
    }

    const source = body.source ?? 'camera'
    const endReason = body.endReason
    if (!['camera', 'self_report'].includes(source) || (endReason !== undefined && !['finished', 'stopped', 'interrupted'].includes(endReason))) {
      return res.status(400).json({ error: 'Invalid session' })
    }
    if (!Array.isArray(reps) || reps.length > MAX_REPS_PER_SESSION) {
      return res.status(400).json({ error: 'Invalid reps' })
    }
    if (source === 'self_report') {
      // Logged by hand: only where the physio allowed it, and never with camera numbers
      if (!planned?.allowSelfReport) return res.status(400).json({ error: 'This exercise needs the camera' })
      if (reps.length) return res.status(400).json({ error: 'Invalid reps' })
    } else if (reps.length === 0 && endReason !== 'stopped' && !Object.keys(report.set).length) {
      // An empty session would show the physio a session that never happened.
      // Stopping early or reporting something is worth keeping, even with 0 reps.
      return res.status(400).json({ error: 'A session needs at least one rep' })
    }
    for (const r of reps) {
      if (!r || !isAngle(r.peakAngle) || typeof r.reachedTarget !== 'boolean' ||
          typeof r.t !== 'number' || !Number.isFinite(r.t) || !validSides(r.sides, side)) {
        return res.status(400).json({ error: 'Invalid reps' })
      }
    }

    // Sessions saved offline are sent later, so keep the time they were really
    // done — but not in the future (allow 5 minutes for clock differences).
    let when = new Date()
    if (performedAt !== undefined) {
      const d = new Date(performedAt)
      if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 5 * 60 * 1000) {
        return res.status(400).json({ error: 'Invalid performedAt' })
      }
      when = d
    }
    // It counts for the day it was started, in the program's time zone
    const began = new Date(body.startedAt ?? when)
    const startedAt = !Number.isNaN(began.getTime()) && began <= when && when - began < 12 * 3600 * 1000 ? began : when
    const timeZone = program?.timeZone ?? zoneOf(await loadPrograms(req.user))

    const cleanReps = reps.map((r) => ({ peakAngle: r.peakAngle, reachedTarget: r.reachedTarget, t: r.t, ...(r.sides ? { sides: { left: r.sides.left, right: r.sides.right } } : {}) }))
    let session
    try {
      session = await Session.create({
        patient: req.user._id,
        // Sent later, after changing physio: it belongs to the physio whose plan it was
        physio: program?.physio ?? req.user.physio ?? null,
        exerciseId,
        side, rhythm: body.rhythm,
        ...await nameForRecord(exerciseId, program, side),
        plan: {
          startAngle: plan.startAngle,
          targetAngle: plan.targetAngle,
          permittedMin: plan.permittedMin,
          permittedMax: plan.permittedMax,
          reps: plan.reps,
          sets: plan.sets,
        },
        reps: cleanReps,
        // Totals are calculated here rather than trusted from the browser
        totalReps: cleanReps.length,
        goodReps: cleanReps.filter((r) => r.reachedTarget).length,
        ...report.set,
        performedAt: when, startedAt, occurrence: localDate(startedAt, timeZone),
        clientId, programVersion: program?.version, source, endReason,
        ...(source === 'camera' ? {
          method: typeof body.method === 'string' ? body.method.slice(0, 20) : undefined,
          trackingGaps: count(body.trackingGaps, 1000), lostMs: count(body.lostMs, 24 * 3600 * 1000),
        } : {}),
      })
    } catch (e) {
      const other = e.code === 11000 && await again() // the same upload, a moment ago
      if (!other) throw e
      return res.json({ session: other, repeated: true })
    }
    await reviewSession(session)
    res.status(201).json({ session })
  } catch (e) {
    next(e)
  }
})

// Adds a report to a result. keep: a repeated upload never overwrites an answer.
async function saveReport(session, set, { keep = false } = {}) {
  let changed = false
  for (const [k, v] of Object.entries(set)) {
    if (session[k] === v || (keep && session[k] !== undefined && session[k] !== null)) continue
    session[k] = v
    changed = true
  }
  if (changed) {
    await session.save()
    await reviewSession(session)
  }
  return session
}

// PATCH /api/sessions/:id/report { painScore, incident, difficulty, barrier, note } — asked
// right after the session is saved, so a session is never lost if the app is closed then
router.patch('/:id/report', async (req, res, next) => {
  try {
    const report = parseReport(req.body ?? {})
    if (report.error) return res.status(400).json({ error: report.error })
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const session = await Session.findOne({ _id: req.params.id, patient: req.user._id })
    if (!session) return res.status(404).json({ error: 'Not found' })
    await saveReport(session, report.set)
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// GET /api/sessions/mine?before=<ISO date>&limit=<1-50>&exercise=<id>&side=&from=&to=<YYYY-MM-DD>
// The patient's history, newest first, a page at a time: `before` is the
// performedAt of the last session already shown. `more` says if older ones exist.
export const HISTORY_PAGE = 20
export function parseHistoryQuery(query = {}) {
  const { before, limit } = query
  let pageSize = HISTORY_PAGE
  if (limit !== undefined) {
    const n = typeof limit === 'string' && /^\d{1,2}$/.test(limit) ? Number(limit) : NaN
    if (!(n >= 1 && n <= 50)) return { error: 'Invalid history page' }
    pageSize = n
  }
  let beforeDate = null
  if (before !== undefined) {
    const d = typeof before === 'string' && before.length <= 40 ? new Date(before) : null
    if (!d || Number.isNaN(d.getTime())) return { error: 'Invalid history page' }
    beforeDate = d
  }
  const filter = {}
  if (query.exercise !== undefined) {
    if (typeof query.exercise !== 'string' || !/^[\w:]{1,80}$/.test(query.exercise)) return { error: 'Invalid history page' }
    filter.exerciseId = query.exercise
  }
  if (query.side !== undefined) {
    if (!SIDES.includes(query.side)) return { error: 'Invalid history page' }
    filter.side = query.side
  }
  if (query.from !== undefined || query.to !== undefined) {
    if ((query.from !== undefined && !isDate(query.from)) || (query.to !== undefined && !isDate(query.to))) return { error: 'Invalid history page' }
    filter.range = { from: query.from, to: query.to }
  }
  return { pageSize, before: beforeDate, filter }
}

router.get('/mine', async (req, res, next) => {
  try {
    const q = parseHistoryQuery(req.query)
    if (q.error) return res.status(400).json({ error: q.error })
    const { range, ...exact } = q.filter
    const filter = { patient: req.user._id, ...exact }
    if (q.before) filter.performedAt = { $lt: q.before }
    if (range) {
      // Whole days in the program's time zone
      const tz = zoneOf(await loadPrograms(req.user))
      const at = {
        ...(range.from ? { $gte: zonedInstant(range.from, '00:00', tz) } : {}),
        ...(range.to ? { $lt: zonedInstant(addDays(range.to, 1), '00:00', tz) } : {}),
      }
      filter.$and = [{ performedAt: at }]
    }
    // One extra tells us whether there is another page
    const found = await Session.find(filter)
      .sort({ performedAt: -1 })
      .limit(q.pageSize + 1)
      .select('-patient -physio -createdAt -updatedAt -__v')
      .lean()
    const body = { sessions: await addNames(found.slice(0, q.pageSize)), more: found.length > q.pageSize }
    // First page: totals over ALL the patient's sessions, for the overview tiles
    if (!q.before) {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      const [totals] = await Session.aggregate([
        { $match: { patient: req.user._id } },
        { $group: {
          _id: null,
          sessions: { $sum: 1 },
          goodReps: { $sum: '$goodReps' },
          totalReps: { $sum: '$totalReps' },
          // the last 7 days up to now (NOT the calendar week; the week view uses /patient/plan)
          thisWeek: { $sum: { $cond: [{ $gte: ['$performedAt', weekAgo] }, 1, 0] } },
        } },
      ])
      body.totals = { sessions: 0, goodReps: 0, totalReps: 0, thisWeek: 0, ...totals, _id: undefined }
    }
    res.json(body)
  } catch (e) {
    next(e)
  }
})

export default router
