// =============================================================================
// admin.js — the review team (emails in ADMIN_EMAILS). Business plan slides 8–9.
//   POST /api/admin/login                    { username, password } -> admin page token
//   GET  /api/admin/summary                  -> what is waiting (counts) and who is signed in
//   GET  /api/admin/queue                    -> pending verifications, aid, payments
//   POST /api/admin/verification/:id         { decision: 'approve'|'reject', note, specialist }
//   POST /api/admin/aid/:id                  { decision: 'approve'|'reject'|'fraud', pct, sponsorPct, note }
//   POST /api/admin/payment/:id              { decision: 'confirm'|'reject' }
//   POST /api/admin/physio/:id/free-month    -> use one referral/pilot credit
//   POST /api/admin/physio/:id/pilot         { on } -> pilot: month 1 free, then half price for 12 months
//   GET  /api/admin/physio/:id               -> one physio in full: profile, subscription, aid, patients, documents
//   POST /api/admin/physio/:id/aid-ban       { lift: true } -> lift a financial-aid ban early
//   GET  /api/admin/custom-requests          -> physio-made exercises suggested for the catalog
//   POST /api/admin/custom-requests/:id      { decision: 'approve'|'reject', note }
//   GET  /api/admin/demo-requests            -> physios asking for demo access, and those who have it
//   POST /api/admin/demo-requests/:id        { decision: 'approve'|'reject'|'revoke', note }
//   ...and the Physiotherapists page tools (featuring, reported notes, photos): routes/adminDirectory.js
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Document from '../models/Document.js'
import { checkAdminLogin, requireAdmin, signAdminToken } from '../middleware/auth.js'
import { authLimiter } from '../middleware/rateLimiter.js'
import { regionalDiscount, MAX_TOTAL, PLANS, REGIONS } from '../data/pricing.js'
import {
  accessStage, addMonths, coveredUntil, currentQuote, isVerified, maxPatients, startPilotDays, verifyByAfterReview,
} from '../data/physioStatus.js'
import CustomExercise from '../models/CustomExercise.js'
import Feedback, { FEEDBACK_KINDS } from '../models/Feedback.js'
import { catalogBrief, toCatalogEntry } from '../data/customExercises.js'
import Featuring from '../models/Featuring.js'
import Rating from '../models/Rating.js'
import { sendBillingEmail } from '../config/billingMail.js'
import Invoice, { nextInvoiceNumber } from '../models/Invoice.js'
import directoryAdminRoutes from './adminDirectory.js'
import Session from '../models/Session.js'
import { decide as decideDemo } from '../data/demo.js'

const router = Router()

const isUnpaid = (physio) => ['pay', 'paused'].includes(accessStage(physio))
// The admin page signs in here (shared admin account or a reviewer's own email).
// Same rate limit as the normal login; the same error for any wrong detail.
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const who = await checkAdminLogin(req.body?.username, req.body?.password)
    if (!who) return res.status(401).json({ error: 'Invalid username or password' })
    res.json({ token: signAdminToken(who), name: who.name })
  } catch (e) {
    next(e)
  }
})

router.use(requireAdmin)

router.get('/summary', async (req, res, next) => {
  try {
    const [verifications, aid, payments, freeMonths, catalog, feedback, featuring, reports, demo] = await Promise.all([
      User.countDocuments({ role: 'physio', 'verification.status': 'pending' }),
      User.countDocuments({ role: 'physio', 'aid.status': 'pending' }),
      User.countDocuments({ role: 'physio', 'billing.pending.reference': { $exists: true } }),
      User.countDocuments({ role: 'physio', 'billing.freeMonths': { $gt: 0 } }),
      CustomExercise.countDocuments({ 'catalogRequest.status': 'pending' }),
      Feedback.countDocuments({ status: 'new' }),
      Featuring.countDocuments({ status: 'pending' }),   // featuring payments to confirm
      Rating.countDocuments({ reportState: 'open' }),    // reported patient notes
      User.countDocuments({ role: 'physio', 'demo.status': 'pending' }), // demo access requests
    ])
    res.json({ name: req.admin.name, waiting: { verifications, aid, payments, freeMonths, catalog, feedback, featuring, reports, demo } })
  } catch (e) {
    next(e)
  }
})

const SECOND_REVIEW_ABOVE = 50 // % total discount that needs a second reviewer
const NOTE_MAX = 500

async function findPhysio(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(404).json({ error: 'Not found' })
    return null
  }
  const physio = await User.findOne({ _id: req.params.id, role: 'physio' })
  if (!physio) res.status(404).json({ error: 'Not found' })
  return physio
}

const cleanNote = (note) => (typeof note === 'string' ? note.trim().slice(0, NOTE_MAX) : undefined)

router.get('/queue', async (_req, res, next) => {
  try {
    const physios = await User.find({
      role: 'physio',
      $or: [
        { 'verification.status': 'pending' },
        { 'aid.status': 'pending' },
        { 'billing.pending.reference': { $exists: true } },
        { 'billing.freeMonths': { $gt: 0 } },
      ],
    }).select('name email publicId region phone clinic languages verification aid billing createdAt')
    const docs = await Document.find({ owner: { $in: physios.map((p) => p._id) } }).sort({ createdAt: 1 })
    const all = await User.find({ role: 'physio' }).select('name email publicId region verification billing aid banned createdAt').sort({ name: 1 })
    res.json({
      queue: physios.map((p) => ({
        ...p.toJSON(),
        verified: isVerified(p),
        regionalPct: regionalDiscount(p.region),
        quote: currentQuote(p),
        docs: docs.filter((d) => d.owner.equals(p._id)),
      })),
      physios: all.map((p) => ({ ...p.toJSON(), verified: isVerified(p), paused: isUnpaid(p) })),
    })
  } catch (e) {
    next(e)
  }
})

router.post('/verification/:id', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const { decision, note, specialist } = req.body ?? {}
    if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' })
    if (physio.verification?.status !== 'pending') return res.status(409).json({ error: 'Nothing to review' })

    const firstApproval = decision === 'approve' && !physio.verification.verifiedUntil
    physio.verification = {
      ...physio.toJSON().verification,
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewedAt: new Date(),
      verifiedUntil: decision === 'approve' ? addMonths(new Date(), 12) : physio.verification.verifiedUntil,
      specialist: decision === 'approve' ? !!specialist : physio.verification.specialist,
      note: cleanNote(note),
      ...(decision === 'approve'
        ? { firstApprovedAt: physio.verification.firstApprovedAt ?? (firstApproval ? new Date() : physio.verification.reviewedAt) }
        : { verifyBy: verifyByAfterReview(physio) }),
    }
    startPilotDays(physio)
    // Referral: one free month each, once, when the new physio is first verified
    if (firstApproval && physio.referredBy) {
      physio.billing = { ...physio.toJSON().billing, freeMonths: (physio.billing?.freeMonths ?? 0) + 1 }
      await User.updateOne({ _id: physio.referredBy, role: 'physio' }, { $inc: { 'billing.freeMonths': 1 } })
    }
    await physio.save()
    sendBillingEmail(physio, decision === 'approve' ? 'verificationApproved' : 'verificationRejected', {
      until: physio.verification.verifiedUntil, note: physio.verification.note,
      exploreUntil: accessStage(physio) === 'explore' ? coveredUntil(physio) : null,
    })
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.post('/aid/:id', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const { decision, pct, sponsorPct, note } = req.body ?? {}
    if (!['approve', 'reject', 'fraud'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' })
    if (physio.aid?.status !== 'pending') return res.status(409).json({ error: 'Nothing to review' })
    const aid = physio.toJSON().aid

    if (decision !== 'approve') {
      physio.aid = {
        ...aid,
        status: 'rejected',
        note: cleanNote(note),
        // False documents: aid removed and a 12-month ban (slide 8)
        bannedUntil: decision === 'fraud' ? addMonths(new Date(), 12) : aid.bannedUntil,
      }
      await physio.save()
      return res.json({ ok: true })
    }

    const aidPct = Number(pct)
    const sponsor = Number(sponsorPct ?? 0)
    if (!Number.isInteger(aidPct) || aidPct < 0 || aidPct > MAX_TOTAL) return res.status(400).json({ error: 'Aid must be 0–75%' })
    // regional discount + aid can never pass the cap (and so never 100%)
    if (regionalDiscount(physio.region) + aidPct > MAX_TOTAL) {
      return res.status(400).json({ error: `Regional discount plus aid can be at most ${MAX_TOTAL}%` })
    }
    if (!Number.isInteger(sponsor) || sponsor < 0 || sponsor > 100 || (sponsor > 0 && !aid.tracks?.E)) {
      return res.status(400).json({ error: 'Sponsor share must be 0–100%, for sponsored seats only' })
    }
    const approvals = (aid.approvals ?? []).map(String)
    // each reviewer counts once: the shared admin account is one, each reviewer's own login another
    if (!approvals.includes(req.admin.id)) approvals.push(req.admin.id)
    const total = regionalDiscount(physio.region) + aidPct
    const done = total <= SECOND_REVIEW_ABOVE || approvals.length >= 2

    physio.aid = {
      ...aid,
      approvals,
      approvedPct: aidPct,
      sponsorPct: sponsor,
      note: cleanNote(note),
      ...(done ? { status: 'approved', validUntil: addMonths(new Date(), 6) } : {}),
    }
    await physio.save()
    res.json({ ok: true, needsSecondReviewer: !done })
  } catch (e) {
    next(e)
  }
})

// The price as quoted when the physio paid; older pending payments didn't keep
// it, so fall back to today's price (only the total is certain for those).
async function issueInvoice(physio, pending, periodFrom, periodTo) {
  const q = pending.plan ? pending : currentQuote(physio)
  const now = new Date()
  return Invoice.create({
    number: await nextInvoiceNumber(now),
    physio: physio._id,
    issuedAt: now,
    billedTo: { name: physio.name, email: physio.email, publicId: physio.publicId, clinic: physio.clinic ?? undefined },
    plan: q.plan ?? physio.billing?.plan ?? 'starter',
    months: pending.months || 1,
    periodFrom,
    periodTo,
    list: q.list,
    discountPct: q.discountPct,
    monthly: q.monthly,
    total: pending.amount,
    method: pending.method || 'whish',
    reference: pending.reference,
  })
}

router.post('/payment/:id', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const { decision } = req.body ?? {}
    // A plain copy: the live sub-document is emptied once billing.pending is removed and saved
    const pending = physio.toJSON().billing?.pending
    if (!pending?.reference) return res.status(409).json({ error: 'Nothing to review' })
    if (!['confirm', 'reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' })

    const billing = physio.toJSON().billing
    delete billing.pending
    let from
    if (decision === 'confirm') {
      from = billing.paidUntil && new Date(billing.paidUntil) > new Date() ? billing.paidUntil : new Date()
      billing.paidUntil = addMonths(from, pending.months || 1)
      billing.firstPaidAt ??= new Date()
      // Paying again means they're staying: undo an earlier cancellation
      delete billing.cancelledAt
      delete billing.cancelReason
    }
    physio.billing = billing
    await physio.save()
    if (decision === 'reject') {
      sendBillingEmail(physio, 'rejected', { reference: pending.reference })
      return res.json({ ok: true })
    }
    // Confirmed: issue an invoice and email it. The payment is already saved,
    // so a failure here is logged and the physio still gets a plain receipt.
    let invoice = null
    try {
      invoice = await issueInvoice(physio, pending, from, billing.paidUntil)
    } catch (e) {
      console.error('Could not issue invoice:', e.message)
    }
    sendBillingEmail(physio, 'confirmed', {
      amount: pending.amount, months: pending.months || 1, reference: pending.reference, until: billing.paidUntil, invoice,
    })
    res.json({ ok: true, invoice: invoice?.number ?? null })
  } catch (e) {
    next(e)
  }
})

router.post('/physio/:id/free-month', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const billing = physio.toJSON().billing ?? {}
    if (!(billing.freeMonths > 0)) return res.status(409).json({ error: 'No free months to use' })
    const from = billing.paidUntil && new Date(billing.paidUntil) > new Date() ? billing.paidUntil : new Date()
    physio.billing = { ...billing, freeMonths: billing.freeMonths - 1, paidUntil: addMonths(from, 1) }
    await physio.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.post('/physio/:id/pilot', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const billing = physio.toJSON().billing ?? {}
    const on = req.body?.on === true
    physio.billing = {
      ...billing,
      pilotUntil: on ? (billing.pilotUntil ?? addMonths(new Date(), 12)) : undefined,
    }
    startPilotDays(physio) // the free days, now or when the documents are approved
    await physio.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// Ban a physio from the whole website (login and every page), or lift it.
//   POST /api/admin/physio/:id/ban  { ban: true, reason } | { ban: false }
router.post('/physio/:id/ban', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    if (req.body?.ban === true) {
      physio.banned = { at: new Date(), reason: cleanNote(req.body.reason) ?? '', by: req.admin.id }
      physio.listed = false
    } else if (req.body?.ban === false) physio.banned = undefined
    else return res.status(400).json({ error: 'Invalid decision' })
    await physio.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// Change a subscription by hand: plan, monthly/yearly, paid-until date,
// or add/remove months. Every field is optional.
//   POST /api/admin/physio/:id/subscription  { plan, annual, paidUntil: 'YYYY-MM-DD'|null, addMonths }
router.post('/physio/:id/subscription', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const { plan, annual, paidUntil, addMonths: add, region } = req.body ?? {}
    if (region !== undefined) {
      if (!REGIONS[region]) return res.status(400).json({ error: 'Invalid subscription details' })
      physio.region = region // the region sets the regional discount
    }
    const billing = physio.toJSON().billing ?? {}
    const bad = () => res.status(400).json({ error: 'Invalid subscription details' })
    if (plan !== undefined) { if (!PLANS[plan]) return bad(); billing.plan = plan }
    if (annual !== undefined) { if (typeof annual !== 'boolean') return bad(); billing.annual = annual }
    if (paidUntil !== undefined) {
      if (paidUntil === null) delete billing.paidUntil
      else {
        const d = new Date(paidUntil)
        if (typeof paidUntil !== 'string' || Number.isNaN(d.getTime())) return bad()
        billing.paidUntil = d
      }
    }
    if (add !== undefined) {
      if (!Number.isInteger(add) || add === 0 || Math.abs(add) > 36) return bad()
      const from = billing.paidUntil && new Date(billing.paidUntil) > new Date() ? billing.paidUntil : new Date()
      billing.paidUntil = addMonths(from, add)
    }
    if (billing.paidUntil && new Date(billing.paidUntil) > new Date()) billing.firstPaidAt ??= new Date()
    physio.billing = billing
    await physio.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// One physio in full, for the admin page's Physiotherapists tab
router.get('/physio/:id', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const [patientCount, customCount, docs, pastPatients, current] = await Promise.all([
      User.countDocuments({ role: 'patient', physio: physio._id }),
      CustomExercise.countDocuments({ owner: physio._id }),
      Document.find({ owner: physio._id }).sort({ createdAt: 1 }),
      Session.distinct('patient', { physio: physio._id }),
      User.find({ role: 'patient', physio: physio._id }).distinct('_id'),
    ])
    const allTime = new Set([...pastPatients, ...current].map(String)).size
    res.json({
      physio: {
        ...physio.toJSON(),
        verified: isVerified(physio),
        regionalPct: regionalDiscount(physio.region),
        quote: currentQuote(physio),
        maxPatients: maxPatients(physio),
        paused: isUnpaid(physio),
        patientCount,
        patientsAllTime: allTime,
        customCount,
        docs,
      },
    })
  } catch (e) {
    next(e)
  }
})

// Lift a financial-aid ban early (e.g. after an appeal). The physio can apply again.
router.post('/physio/:id/aid-ban', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    if (req.body?.lift !== true) return res.status(400).json({ error: 'Invalid decision' })
    if (!physio.aid?.bannedUntil) return res.status(400).json({ error: 'Nothing to review' })
    physio.aid = { ...physio.toJSON().aid, bannedUntil: undefined }
    await physio.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})


// --- Option D: physio-made exercises suggested for the shared catalog --------
// Each comes with its generated brief: the catalog entry, the angles.js line
// and the checklist (translations, sources) for adding it for everyone.
router.get('/custom-requests', async (_req, res, next) => {
  try {
    const docs = await CustomExercise.find({ 'catalogRequest.status': 'pending' })
      .sort({ 'catalogRequest.requestedAt': 1 }).populate('owner', 'name email publicId')
    res.json({
      requests: docs.map((d) => ({
        _id: d._id,
        owner: d.owner,
        requestedAt: d.catalogRequest.requestedAt,
        exercise: toCatalogEntry(d),
        brief: catalogBrief(d),
      })),
    })
  } catch (e) {
    next(e)
  }
})

router.post('/custom-requests/:id', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const doc = await CustomExercise.findOne({ _id: req.params.id, 'catalogRequest.status': 'pending' })
    if (!doc) return res.status(400).json({ error: 'Nothing to review' })
    const { decision } = req.body ?? {}
    if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' })
    doc.catalogRequest = {
      ...doc.catalogRequest.toObject(),
      status: decision === 'approve' ? 'approved' : 'rejected',
      note: cleanNote(req.body.note),
      decidedAt: new Date(),
    }
    await doc.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// ---- Demo access (/demo): physios who asked, and those who have it ------------
router.get('/demo-requests', async (_req, res, next) => {
  try {
    const physios = await User.find({ role: 'physio', 'demo.status': { $in: ['pending', 'approved'] } })
      .select('name email publicId region clinic verification demo createdAt')
      .sort({ 'demo.requestedAt': 1 })
    res.json({
      requests: physios.map((p) => ({
        _id: p._id, name: p.name, email: p.email, publicId: p.publicId, region: p.region, clinic: p.clinic,
        verified: isVerified(p), createdAt: p.createdAt, demo: p.demo,
      })),
    })
  } catch (e) {
    next(e)
  }
})

router.post('/demo-requests/:id', async (req, res, next) => {
  try {
    const physio = await findPhysio(req, res)
    if (!physio) return
    const { error, demo } = decideDemo(physio, req.body?.decision, req.body?.note, req.admin.name)
    if (error) return res.status(error === 'Invalid decision' ? 400 : 409).json({ error })
    physio.demo = demo
    await physio.save()
    res.json({ ok: true, status: demo.status })
  } catch (e) {
    next(e)
  }
})


// ---- Feedback from patients and physios ----------------------------------------
//   GET  /api/admin/feedback?status=new|done&kind=   -> messages, newest first, with who sent them
//   POST /api/admin/feedback/:id  { status: 'new'|'done', reply }

router.get('/feedback', async (req, res, next) => {
  try {
    const filter = {}
    if (['new', 'done'].includes(req.query.status)) filter.status = req.query.status
    if (FEEDBACK_KINDS.includes(req.query.kind)) filter.kind = req.query.kind
    const feedback = await Feedback.find(filter).sort({ createdAt: -1 }).limit(200).populate('user', 'name email publicId role')
    res.json({ feedback })
  } catch (e) {
    next(e)
  }
})

router.post('/feedback/:id', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const fb = await Feedback.findById(req.params.id)
    if (!fb) return res.status(404).json({ error: 'Not found' })
    const { status, reply } = req.body ?? {}
    if (status !== undefined) {
      if (!['new', 'done'].includes(status)) return res.status(400).json({ error: 'Invalid decision' })
      fb.status = status
    }
    if (reply !== undefined) {
      if (typeof reply !== 'string' || reply.length > 2000) return res.status(400).json({ error: 'Invalid decision' })
      fb.reply = reply.trim()
      fb.repliedAt = new Date()
    }
    fb.handledBy = req.admin.id
    await fb.save()
    res.json({ feedback: fb })
  } catch (e) {
    next(e)
  }
})

// Physiotherapists page: featuring, ratings moderation, profile photos (routes/adminDirectory.js)
router.use(directoryAdminRoutes)

export default router
