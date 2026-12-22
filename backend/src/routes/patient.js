// =============================================================================
// patient.js — things only a logged-in PATIENT can do.
//   GET    /api/patient/invite/:code      -> who sent this invite (shows their name)
//   PUT    /api/patient/physio  { code }  -> link to that physio (uses the invite up)
//   DELETE /api/patient/physio            -> unlink from current physio
//   GET    /api/patient/care?week=        -> today, this week, plan versions, messages
//   POST   /api/patient/messages          { text, session?, clientId }
//   POST   /api/patient/messages/read     -> I have seen the answers
// Patients can only link with a one-time invite from the physio (data/invites.js),
// so a physio never gets patients they didn't agree to. Finding physios (search,
// profiles, contact details): routes/directory.js.
// The patient's assigned exercises come with GET /api/auth/me.
// =============================================================================

import { Router } from 'express'
import User from '../models/User.js'
import Invite from '../models/Invite.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { publicUser } from './auth.js'
import { isPaused, isVerified, maxPatients } from '../data/physioStatus.js'
import { inviteState, normalizeInvite } from '../data/invites.js'
import { endPrograms, progressFor, versionsFor, zoneOf } from '../data/program.js'
import { isDate } from '../data/schedule.js'
import Message from '../models/Message.js'
import ProgramVersion from '../models/ProgramVersion.js'
import Session from '../models/Session.js'
import { addMessage, validateMessage } from './care.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))

const BAD_INVITE = 'This invite code is not valid. Ask your physiotherapist for a new one.'

// An open invite and its (verified) physio, or an error message
async function openInvite(value) {
  const code = normalizeInvite(value)
  if (!code) return { error: 'Invite codes look like K7QM-29XH' }
  const invite = await Invite.findOne({ code })
  if (!invite || inviteState(invite) !== 'open') return { error: BAD_INVITE }
  const physio = await User.findOne({ _id: invite.physio, role: 'physio' })
  if (!physio || !isVerified(physio)) return { error: BAD_INVITE }
  return { invite, physio }
}

// Step 1: the patient opens the link or types the code, and sees who sent it
router.get('/invite/:code', async (req, res, next) => {
  try {
    const { physio, error } = await openInvite(req.params.code)
    if (error) return res.status(404).json({ error })
    res.json({ physio: { name: physio.name, publicId: physio.publicId } })
  } catch (e) {
    next(e)
  }
})

// Step 2: the patient confirms; the invite is used up
router.put('/physio', async (req, res, next) => {
  try {
    const { invite, physio, error } = await openInvite(req.body?.code)
    if (error) return res.status(404).json({ error })
    const patient = req.user
    if (patient.physio?.equals(physio._id)) return res.json({ user: await publicUser(patient) })

    // The physio's plan caps how many patients they can have
    const count = await User.countDocuments({ role: 'patient', physio: physio._id })
    if (count >= maxPatients(physio) || isPaused(physio)) {
      return res.status(409).json({ error: "This physiotherapist can't take new patients right now" })
    }
    // One use only, even if two people try the same code at once
    const used = await Invite.findOneAndUpdate(
      { _id: invite._id, usedBy: null, revokedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedBy: patient._id, usedAt: new Date() } },
    )
    if (!used) return res.status(404).json({ error: BAD_INVITE })

    // Switching to a new physio: the old physio's exercise plan no longer applies
    patient.physio = physio._id
    patient.exercises = []
    await endPrograms(patient)
    patient.program = undefined
    await patient.save()
    res.json({ user: await publicUser(patient) })
  } catch (e) {
    next(e)
  }
})

router.delete('/physio', async (req, res, next) => {
  try {
    const patient = req.user
    patient.physio = null
    patient.exercises = [] // the plan belonged to that physio
    await endPrograms(patient)
    patient.program = undefined
    await patient.save()
    res.json({ user: await publicUser(patient) })
  } catch (e) {
    next(e)
  }
})

// Everything the patient's Today page needs, worked out from the same records the physio sees
router.get('/care', async (req, res, next) => {
  try {
    const me = req.user
    const week = req.query.week
    if (week !== undefined && !isDate(week)) return res.status(400).json({ error: 'Invalid history page' })
    const physio = me.physio ?? null
    const [progress, shown, stored, messages, last] = await Promise.all([
      progressFor([me]),
      week ? progressFor([me], new Date(), week) : null,
      ProgramVersion.find({ patient: me._id }).sort({ version: 1 }).lean(),
      Message.find({ patient: me._id }).sort({ createdAt: -1 }).limit(100).lean(),
      Session.findOne({ patient: me._id, outcome: { $ne: 'skipped' } }).sort({ performedAt: -1 }).select('performedAt').lean(),
    ])
    const { today, next: nextDay, week: current } = progress.get(String(me._id))
    res.json({
      timeZone: zoneOf(me), today, next: nextDay, week: shown?.get(String(me._id)).week ?? current,
      program: me.program ?? null, exercises: me.exercises ?? [],
      versions: versionsFor(me, stored).filter((v) => v.version > 0).map(({ version, effectiveFrom, endedOn, message, physioName, schedule, exercises }) => ({ version, effectiveFrom, endedOn, message, physioName, schedule, exercises })),
      messages: messages.reverse().map(({ _id, from, authorName, text, session, createdAt, readAt }) => ({ _id, from, authorName, text, session, createdAt, readAt })),
      unread: messages.filter((m) => m.from === 'physio' && !m.readAt && physio?.equals(m.physio)).length,
      lastActivity: last?.performedAt ?? null,
    })
  } catch (e) {
    next(e)
  }
})

router.post('/messages', async (req, res, next) => {
  try {
    const me = req.user
    if (!me.physio) return res.status(403).json({ error: 'You are not connected to a physiotherapist' })
    const input = validateMessage(req.body)
    if (input.error) return res.status(400).json({ error: input.error })
    const done = await addMessage({ patient: me._id, physio: me.physio, from: 'patient', author: me, input })
    if (!done) return res.status(404).json({ error: 'Not found' })
    const { _id, from, authorName, text, session, createdAt } = done.message
    res.status(done.fresh ? 201 : 200).json({ message: { _id, from, authorName, text, session, createdAt } })
  } catch (e) {
    next(e)
  }
})

router.post('/messages/read', async (req, res, next) => {
  try {
    await Message.updateMany({ patient: req.user._id, from: 'physio', readAt: { $exists: false } }, { $set: { readAt: new Date() } })
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

export default router
