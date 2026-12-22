// =============================================================================
// sessions.js — exercise sessions, for logged-in PATIENTS.
//   POST /api/sessions       -> save a finished session
//   GET  /api/sessions/mine  -> my recent sessions
// (Physios see sessions through /api/physio/...)
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import Session, { OUTCOMES, STOP_REASONS } from '../models/Session.js'
import ProgramVersion from '../models/ProgramVersion.js'
import ReviewAction from '../models/ReviewAction.js'
import Message from '../models/Message.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { EXERCISES_BY_ID, isValidExerciseId, SIDES } from '../data/exercises.js'
import CustomExercise from '../models/CustomExercise.js'
import { isCustomId, objectIdOf } from '../data/customExercises.js'
import { LIVE_FIELDS, nameSessions, zoneOf } from '../data/program.js'
import { isDate, localDate, plannedReps } from '../data/schedule.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))

const MAX_REPS_PER_SESSION = 1000
const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

// The name this patient knows an exercise by, or null if it was never theirs.
// A deleted exercise is still theirs if a plan of theirs had it (results saved
// offline can arrive days later).
async function knownName(user, exerciseId) {
  if (isValidExerciseId(exerciseId)) return EXERCISES_BY_ID[exerciseId].name
  if (!isCustomId(exerciseId)) return null
  const now = user.exercises?.find((a) => a.exerciseId === exerciseId)
  if (now?.name) return now.name
  const version = await ProgramVersion.findOne({ patient: user._id, 'exercises.exerciseId': exerciseId }).sort({ version: -1 }).select('exercises').lean()
  const kept = version?.exercises.find((x) => x.exerciseId === exerciseId)?.name
  if (kept) return kept
  const owner = now || !user.physio ? {} : { owner: user.physio }
  if (!now && !user.physio) return null
  return (await CustomExercise.findOne({ _id: objectIdOf(exerciseId), ...owner }).select('name').lean())?.name ?? null
}

const optional = (v, ok) => v === undefined || v === null || ok(v)
const wholeUpTo = (max) => (v) => Number.isInteger(v) && v >= 0 && v <= max
const isMoment = (v) => typeof v === 'string' && v.length <= 40 && !Number.isNaN(new Date(v).getTime())

// Checks a finished (or stopped, or skipped) exercise. Returns { error } or { value }.
export function validateSession(body, now = Date.now()) {
  const { side, plan, reps, painScore, incident, performedAt, startedAt, clientId, source, reportedReps, outcome, stopReason, difficulty, trackingGaps, measure, programVersion } = body ?? {}
  if (!SIDES.includes(side)) return { error: 'side must be left or right' }
  if (!plan || typeof plan !== 'object' ||
      !['startAngle', 'targetAngle', 'permittedMin', 'permittedMax'].every((k) => isAngle(plan[k])) ||
      !Number.isInteger(plan.reps) || plan.reps < 1 || plan.reps > 100 ||
      !optional(plan.sets, (v) => Number.isInteger(v) && v >= 1 && v <= 10) || !optional(plan.restSeconds, wholeUpTo(600))) {
    return { error: 'Invalid plan' }
  }
  if (!Array.isArray(reps) || reps.length > MAX_REPS_PER_SESSION) return { error: 'Invalid reps' }
  for (const r of reps) {
    if (!r || !isAngle(r.peakAngle) || typeof r.reachedTarget !== 'boolean' ||
        typeof r.t !== 'number' || !Number.isFinite(r.t)) return { error: 'Invalid reps' }
  }
  if (!optional(source, (v) => ['camera', 'self_report'].includes(v)) || !optional(outcome, (v) => OUTCOMES.includes(v)) ||
      !optional(stopReason, (v) => STOP_REASONS.includes(v)) || !optional(difficulty, (v) => ['easy', 'ok', 'hard'].includes(v)) ||
      !optional(trackingGaps, wholeUpTo(10000)) || !optional(measure, (v) => typeof v === 'string' && v.length <= 20) ||
      !optional(programVersion, wholeUpTo(1e6)) || !optional(clientId, (v) => typeof v === 'string' && /^[\w-]{8,64}$/.test(v))) {
    return { error: 'Invalid session details' }
  }
  const self = source === 'self_report'
  // Numbers typed by the patient never sit where measured ones go
  if (self ? reps.length > 0 : reportedReps !== undefined && reportedReps !== null) return { error: 'Invalid session details' }
  if (!optional(reportedReps, wholeUpTo(1000))) return { error: 'Invalid session details' }
  // Nothing measured is only kept when the person says what happened (stopped, skipped, self-reported)
  if (reps.length === 0 && !self && !['stopped', 'skipped'].includes(outcome)) return { error: 'A session needs at least one rep' }

  if (!optional(painScore, (v) => Number.isInteger(v) && v >= 0 && v <= 10)) return { error: 'painScore must be a whole number from 0 to 10' }
  if (!optional(incident, (v) => typeof v === 'string' && v.length <= 500)) return { error: 'Invalid incident report' }

  // Sessions saved offline are sent later, so keep the time they were really
  // done — but not in the future (allow 5 minutes for clock differences).
  let when = new Date(now)
  if (performedAt !== undefined) {
    const d = new Date(performedAt)
    if (Number.isNaN(d.getTime()) || d.getTime() > now + 5 * 60 * 1000) return { error: 'Invalid performedAt' }
    when = d
  }
  if (!optional(startedAt, (v) => isMoment(v) && new Date(v) <= when && when - new Date(v) < 12 * 3600 * 1000)) return { error: 'Invalid performedAt' }

  const cleanReps = reps.map((r) => ({ peakAngle: r.peakAngle, reachedTarget: r.reachedTarget, t: r.t }))
  const cleanPlan = Object.fromEntries(['startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSeconds']
    .filter((k) => plan[k] !== undefined && plan[k] !== null).map((k) => [k, plan[k]]))
  // "Completed" by camera means the planned reps were recorded, whatever the phone says
  const enough = cleanReps.length >= plannedReps(cleanPlan)
  const settled = outcome === 'completed' && !self && !enough ? 'partial' : outcome ?? undefined
  return {
    value: {
      side, plan: cleanPlan, reps: cleanReps,
      // Totals are calculated here rather than trusted from the browser
      totalReps: cleanReps.length,
      goodReps: cleanReps.filter((r) => r.reachedTarget).length,
      painScore: painScore ?? undefined,
      incident: incident?.trim() || undefined,
      performedAt: when,
      startedAt: startedAt ? new Date(startedAt) : when,
      clientId: clientId ?? undefined, source: source ?? undefined, reportedReps: reportedReps ?? undefined, outcome: settled,
      stopReason: settled === 'stopped' || settled === 'partial' ? stopReason ?? undefined : undefined,
      difficulty: difficulty ?? undefined, trackingGaps: trackingGaps ?? undefined, measure: measure ?? undefined,
      programVersion: programVersion ?? undefined,
    },
  }
}

// POST /api/sessions
// Body: { exerciseId, side, plan: {startAngle, targetAngle, permittedMin, permittedMax, reps, sets?, restSeconds?},
//         reps: [{ peakAngle, reachedTarget, t }], painScore?, incident?, performedAt?, startedAt?, clientId?,
//         outcome?, stopReason?, source?, reportedReps?, difficulty?, trackingGaps?, measure?, programVersion? }
// The patient is taken from the login token, never from the body, so nobody
// can save sessions for someone else. clientId makes a re-sent result safe:
// the first copy is kept and returned.
router.post('/', async (req, res, next) => {
  try {
    const user = req.user
    const exerciseId = req.body?.exerciseId
    const name = await knownName(user, exerciseId)
    if (!name) return res.status(400).json({ error: 'Unknown exercise' })
    const { error, value } = validateSession(req.body)
    if (error) return res.status(400).json({ error })
    if (value.source === 'self_report' && !user.program?.allowSelfReport) {
      return res.status(400).json({ error: 'Your plan does not allow logging without the camera' })
    }
    const { startedAt, ...fields } = value
    const doc = {
      ...fields, patient: user._id, physio: user.physio ?? null, exerciseId, exerciseName: name,
      occurrence: localDate(startedAt, zoneOf(user)),
      reportedAt: fields.painScore !== undefined || fields.incident || fields.outcome === 'stopped' ? new Date() : undefined,
    }
    let session
    try {
      session = await Session.create(doc)
    } catch (e) {
      if (e.code !== 11000 || !fields.clientId) throw e
      session = await Session.findOne({ patient: user._id, clientId: fields.clientId })
      return res.json({ session, duplicate: true })
    }
    // The plan changed while they were exercising: the record keeps the old one, the app shows the new one
    const planChanged = value.programVersion !== undefined && value.programVersion !== (user.program?.version ?? 0)
    res.status(201).json({ session, planChanged })
  } catch (e) {
    next(e)
  }
})

// PATCH /api/sessions/:id/report { painScore, incident, difficulty } — asked right after
// the session is saved, so a session is never lost if the app is closed then
router.patch('/:id/report', async (req, res, next) => {
  try {
    const { painScore, incident, difficulty } = req.body ?? {}
    if (painScore !== undefined && (!Number.isInteger(painScore) || painScore < 0 || painScore > 10)) {
      return res.status(400).json({ error: 'painScore must be a whole number from 0 to 10' })
    }
    if (incident !== undefined && (typeof incident !== 'string' || incident.length > 500)) {
      return res.status(400).json({ error: 'Invalid incident report' })
    }
    if (difficulty !== undefined && !['easy', 'ok', 'hard'].includes(difficulty)) return res.status(400).json({ error: 'Invalid session details' })
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const session = await Session.findOne({ _id: req.params.id, patient: req.user._id })
    if (!session) return res.status(404).json({ error: 'Not found' })
    if (painScore !== undefined) session.painScore = painScore
    if (incident?.trim()) session.incident = incident.trim()
    if (difficulty !== undefined) session.difficulty = difficulty
    // Only a real change counts as a new report (a retry must not re-open the physio's list)
    if (session.isModified('painScore') || session.isModified('incident')) session.reportedAt = new Date()
    await session.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// GET /api/sessions/mine?before=<ISO date>&limit=<1-50>&exerciseId=&side=&from=&to=
// (from / to: program days, "YYYY-MM-DD", both included)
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
  const only = {}
  const { exerciseId, side, from, to } = query
  if (exerciseId !== undefined) {
    if (!isValidExerciseId(exerciseId) && !isCustomId(exerciseId)) return { error: 'Invalid history page' }
    only.exerciseId = exerciseId
  }
  if (side !== undefined) {
    if (!SIDES.includes(side)) return { error: 'Invalid history page' }
    only.side = side
  }
  for (const [k, v] of [['from', from], ['to', to]]) {
    if (v === undefined) continue
    if (!isDate(v)) return { error: 'Invalid history page' }
    only[k] = v
  }
  return { pageSize, before: beforeDate, ...(Object.keys(only).length && { only }) }
}

// Program days as moments. Generous by a day here, exact on `occurrence` below:
// older records have no occurrence, so the time decides for them.
export function historyFilter(patient, q, timeZone) {
  const { exerciseId, side, from, to } = q.only ?? {}
  const filter = { patient, ...(exerciseId && { exerciseId }), ...(side && { side }) }
  const at = {}
  if (from) at.$gte = new Date(new Date(from).getTime() - 86400000)
  if (to) at.$lt = new Date(new Date(to).getTime() + 2 * 86400000)
  if (q.before) at.$lt = at.$lt && at.$lt < q.before ? at.$lt : q.before
  if (Object.keys(at).length) filter.performedAt = at
  const inRange = (s) => {
    const day = s.occurrence ?? localDate(s.performedAt, timeZone)
    return (!from || day >= from) && (!to || day <= to)
  }
  return { filter, inRange }
}

// What the physio did about each session, as the patient may see it: a review
// they chose to mark, or a reply. Never private notes or list decisions.
async function withResponses(user, sessions) {
  const ids = sessions.map((s) => s._id)
  const [reviews, replies] = await Promise.all([
    ReviewAction.find({ patient: user._id, ref: { $in: ids.map((id) => `session:${id}`) }, status: { $in: ['reviewed', 'replied', 'handled'] } }).select('ref history').lean(),
    Message.find({ patient: user._id, session: { $in: ids }, from: 'physio' }).select('session text authorName createdAt').sort({ createdAt: 1 }).lean(),
  ])
  const seen = new Map(reviews.map((r) => [r.ref, r.history.filter((h) => h.status === 'reviewed').at(-1)]))
  return sessions.map((s) => {
    const r = seen.get(`session:${s._id}`)
    return { ...s, reviewed: r ? { at: r.at, by: r.byName } : null, replies: replies.filter((m) => String(m.session) === String(s._id)).map(({ text, authorName, createdAt }) => ({ text, authorName, createdAt })) }
  })
}

router.get('/mine', async (req, res, next) => {
  try {
    const q = parseHistoryQuery(req.query)
    if (q.error) return res.status(400).json({ error: q.error })
    const { filter, inRange } = historyFilter(req.user._id, q, zoneOf(req.user))
    // One extra tells us whether there is another page
    const found = await Session.find(filter)
      .sort({ performedAt: -1 })
      .limit(q.pageSize + 1)
      .select(`patient ${LIVE_FIELDS}`)
      .lean()
    const page = await withResponses(req.user, await nameSessions(found.slice(0, q.pageSize).filter(inRange)))
    // `next`: where the following page starts (the filter may leave fewer rows than a page)
    const body = { sessions: page, more: found.length > q.pageSize, next: found[Math.min(found.length, q.pageSize) - 1]?.performedAt ?? null }
    // First page: totals over ALL the patient's sessions, for the overview tiles
    if (!q.before && !q.only) {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      const [totals] = await Session.aggregate([
        { $match: { patient: req.user._id, outcome: { $ne: 'skipped' } } },
        { $group: {
          _id: null,
          sessions: { $sum: 1 },
          goodReps: { $sum: '$goodReps' },
          totalReps: { $sum: '$totalReps' },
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
