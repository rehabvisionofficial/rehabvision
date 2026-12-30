// =============================================================================
// adminWaitlist.js — the patient waitlist on the admin page (/admin). Mounted
// inside routes/admin.js, after requireAdmin.
//   GET  /api/admin/waitlist         -> per region: patients waiting, physios with room; and who is waiting
//   POST /api/admin/waitlist/notify  { region } -> emails the patients waiting there
// =============================================================================

import { Router } from 'express'
import User from '../models/User.js'
import { REGIONS } from '../data/pricing.js'
import { isPublic } from '../data/directory.js'
import { isPaused, maxPatients } from '../data/physioStatus.js'
import { canEmail, isRegion, waiting } from '../data/waitlist.js'
import { sendWaitlistEmail } from '../config/waitlistMail.js'
import { directoryFilter } from './directory.js'

const router = Router()
const MAX_PEOPLE = 5000
// shortcut: emails go out one by one while the admin waits, so a few per press; a queue if regions pass a few hundred
const PER_PRESS = 40

// Physios patients can find on the Physiotherapists page who can take one more
async function physiosWithRoom() {
  const [physios, counts] = await Promise.all([
    User.find(directoryFilter()),
    User.aggregate([{ $match: { role: 'patient', physio: { $ne: null } } }, { $group: { _id: '$physio', n: { $sum: 1 } } }]),
  ])
  const patients = new Map(counts.map((c) => [String(c._id), c.n]))
  const open = Object.fromEntries(Object.keys(REGIONS).map((r) => [r, 0]))
  for (const p of physios) if (isPublic(p) && !isPaused(p) && (patients.get(p.id) ?? 0) < maxPatients(p)) open[p.region] += 1
  return open
}

router.get('/waitlist', async (_req, res, next) => {
  try {
    const [people, open, unconfirmed] = await Promise.all([
      User.find(waiting()).select('name email region waitlist').sort({ 'waitlist.joinedAt': 1 }).limit(MAX_PEOPLE).lean(),
      physiosWithRoom(),
      User.countDocuments({ ...waiting(), emailVerified: false }),
    ])
    res.json({
      regions: Object.keys(REGIONS).map((region) => {
        const here = people.filter((p) => p.region === region)
        return { region, waiting: here.length, toEmail: here.filter((p) => canEmail(p.waitlist)).length, physios: open[region] }
      }),
      people: people.map((p) => ({ _id: p._id, name: p.name, email: p.email, region: p.region, joinedAt: p.waitlist.joinedAt, notifiedAt: p.waitlist.notifiedAt })),
      unconfirmed,
    })
  } catch (e) {
    next(e)
  }
})

router.post('/waitlist/notify', async (req, res, next) => {
  try {
    const { region } = req.body ?? {}
    if (!isRegion(region)) return res.status(400).json({ error: 'Unknown region' })
    if (!(await physiosWithRoom())[region]) return res.status(409).json({ error: 'No physiotherapist in this region has room right now' })
    const due = (await User.find(waiting(region)).sort({ 'waitlist.joinedAt': 1 })).filter((p) => canEmail(p.waitlist))
    let sent = 0
    for (const p of due.slice(0, PER_PRESS)) {
      const before = p.waitlist.notifiedAt
      // Marked first, and only if nobody else just did: pressing twice never emails someone twice
      const mine = await User.updateOne({ ...waiting(region), _id: p._id, 'waitlist.notifiedAt': before ?? null }, { $set: { 'waitlist.notifiedAt': new Date() } })
      if (!mine.modifiedCount) continue
      try {
        await sendWaitlistEmail(p)
        sent += 1
      } catch (e) {
        console.error('Could not send waitlist email:', e.message)
        await User.updateOne({ _id: p._id, 'waitlist.joinedAt': { $exists: true } }, before ? { $set: { 'waitlist.notifiedAt': before } } : { $unset: { 'waitlist.notifiedAt': 1 } })
        if (!sent) return res.status(502).json({ error: 'The emails could not be sent. Try again later.' })
        break // most likely the mail account's daily limit: the rest stay for next time
      }
    }
    res.json({ sent, left: due.length - sent })
  } catch (e) {
    next(e)
  }
})

export default router
