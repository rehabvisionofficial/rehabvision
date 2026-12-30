// =============================================================================
// patient.js — things only a logged-in PATIENT can do.
//   GET    /api/patient/invite/:code      -> who sent this invite (shows their name)
//   PUT    /api/patient/physio  { code }  -> link to that physio (uses the invite up)
//   DELETE /api/patient/physio            -> unlink from current physio
//   PUT    /api/patient/waitlist { region } -> wait for a physio in that region
//   DELETE /api/patient/waitlist          -> stop waiting
// Patients can only link with a one-time invite from the physio (data/invites.js),
// so a physio never gets patients they didn't agree to. Finding physios (search,
// profiles, contact details): routes/directory.js.
// The patient's assigned exercises come with GET /api/auth/me.
// =============================================================================

import { Router } from 'express'
import User from '../models/User.js'
import Invite from '../models/Invite.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { endPrograms } from '../data/programs.js'
import { publicUser } from './auth.js'
import { isPaused, isVerified, maxPatients } from '../data/physioStatus.js'
import { isRegion, REGION_NEEDED } from '../data/waitlist.js'
import { inviteState, normalizeInvite } from '../data/invites.js'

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
    await endPrograms(patient)
    patient.physio = physio._id
    patient.linkedAt = new Date()
    patient.waitlist = undefined
    await patient.save()
    res.json({ user: await publicUser(patient) })
  } catch (e) {
    next(e)
  }
})

router.delete('/physio', async (req, res, next) => {
  try {
    const patient = req.user
    await endPrograms(patient) // the plan belonged to that physio
    await patient.save()
    res.json({ user: await publicUser(patient) })
  } catch (e) {
    next(e)
  }
})

router.put('/waitlist', async (req, res, next) => {
  try {
    const patient = req.user
    const { region } = req.body ?? {}
    if (!isRegion(region)) return res.status(400).json({ error: REGION_NEEDED })
    if (patient.physio) return res.status(409).json({ error: 'You already have a physiotherapist' })
    patient.region = region
    if (!patient.waitlist?.joinedAt) patient.waitlist = { joinedAt: new Date() }
    await patient.save()
    res.json({ user: await publicUser(patient) })
  } catch (e) {
    next(e)
  }
})

router.delete('/waitlist', async (req, res, next) => {
  try {
    req.user.waitlist = undefined
    await req.user.save()
    res.json({ user: await publicUser(req.user) })
  } catch (e) {
    next(e)
  }
})

export default router
