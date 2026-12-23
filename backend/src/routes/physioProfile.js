// =============================================================================
// physioProfile.js — the physio's PUBLIC profile on the patients'
// "Physiotherapists" page, their patients' notes, and paid featuring.
//   GET    /api/physio/public-profile          -> profile, checklist, preview, notes, featuring
//   PUT    /api/physio/public-profile          { title, area, clinicAddress, mapUrl, years,
//                                                specialties, bio, homeVisits, online, whatsapp, lang }
//   POST   /api/physio/photo                   multipart: file (JPG/PNG/WebP, 512×512 from the app)
//   DELETE /api/physio/photo
//   PUT    /api/physio/featured-notes          { ids: [up to 3 rating ids] }
//   POST   /api/physio/notes/:id/report        { reason } -> a note about me breaks the rules
//   POST   /api/physio/featuring               { days, method, reference } -> pay to be featured
//   DELETE /api/physio/featuring/:id           -> withdraw a request still waiting for review
// Region, clinic, languages and the "listed" consent stay in PUT /api/physio/profile.
// =============================================================================

import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import mongoose from 'mongoose'
import Rating from '../models/Rating.js'
import Featuring from '../models/Featuring.js'
import Photo from '../models/Photo.js'
import { featuringSettings } from '../models/Setting.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import readUpload from '../storage/readUpload.js'
import { deleteFile, fileStoreEnabled, putFile } from '../storage/fileStore.js'
import {
  FEATURE_DAYS, LIMITS, MAX_FEATURED_NOTES, featuringQuote, isPublic, profileMissing, validateProfile,
} from '../data/directory.js'
import {
  featuredNotes, nextFreeDate, physioFeaturings, sweepFeaturing, toNote, toProfile,
} from '../data/directoryStore.js'
import { isVerified, whishNumberFor } from '../data/physioStatus.js'

const router = Router()
const physioOnly = [requireAuth, requireRole('physio')]

const APP_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']
const REF_RE = /^[A-Za-z0-9-]{4,40}$/

// Removes a stored photo (and its file). A file that fails to delete is only logged.
export async function removePhoto(physio) {
  const key = physio.profile?.photoKey
  if (!key) return
  const photo = await Photo.findOne({ key }).select('+storageKey')
  physio.profile.photoKey = undefined
  await physio.save()
  if (photo) {
    await Photo.deleteOne({ _id: photo._id })
    if (photo.storageKey) deleteFile(photo.storageKey).catch((e) => console.error('Could not delete photo file', e.message))
  }
}

router.get('/public-profile', ...physioOnly, async (req, res, next) => {
  try {
    sweepFeaturing().catch((e) => console.error('Featuring sweep failed:', e.message))
    const me = req.user
    const now = new Date()
    const [notes, chosen, settings, featurings] = await Promise.all([
      Rating.find({ physio: me._id, note: { $ne: null } }).sort({ updatedAt: -1 }).limit(200).lean(),
      featuredNotes(me),
      featuringSettings(),
      physioFeaturings(me._id, now),
    ])
    const featuredNow = featurings.some((f) => f.state === 'active' && f.region === me.region)
    const prof = me.profile ?? {}
    res.json({
      profile: {
        title: prof.title ?? '', area: prof.area ?? '', clinicAddress: prof.clinicAddress ?? '', mapUrl: prof.mapUrl ?? '',
        years: prof.years ?? null, specialties: prof.specialties ?? [], bio: prof.bio ?? '',
        homeVisits: !!prof.homeVisits, online: !!prof.online, whatsapp: !!prof.whatsapp,
        photoKey: prof.photoKey ?? null,
        featuredNoteIds: chosen.map((n) => String(n._id)),
      },
      base: { name: me.name, region: me.region, clinic: me.clinic, phone: me.phone, languages: me.languages ?? [], listed: !!me.listed, verified: isVerified(me) },
      missing: profileMissing(me, now),
      isPublic: isPublic(me, now),
      preview: toProfile(me, { featured: featuredNow, notes: chosen }),
      notes: notes.map((n) => ({
        ...toNote(n), allowFeature: n.allowFeature, hidden: n.hidden,
        reportedByMe: n.reports?.some((r) => String(r.by) === String(me._id)) ?? false,
      })),
      featuring: {
        days: FEATURE_DAYS,
        settings,
        quotes: FEATURE_DAYS.map((days) => featuringQuote({ days, pricePerDay: settings.pricePerDay })),
        nextFree: me.region ? await nextFreeDate(me.region, FEATURE_DAYS[0], now) : null,
        whishNumber: whishNumberFor(me, now),
        list: featurings,
      },
    })
  } catch (e) {
    next(e)
  }
})

router.put('/public-profile', ...physioOnly, async (req, res, next) => {
  try {
    const { profile, error } = validateProfile(req.body ?? {})
    if (error) return res.status(400).json({ error })
    const me = req.user
    me.profile ??= {}
    for (const [k, v] of Object.entries(profile)) me.profile[k] = v ?? undefined
    // The bio is shown as written; remember its language for lang="" on the page
    if (profile.bio !== undefined) me.profile.bioLang = APP_LANGS.includes(req.body.lang) ? req.body.lang : undefined
    await me.save()
    res.json({ ok: true, missing: profileMissing(me), isPublic: isPublic(me) })
  } catch (e) {
    next(e)
  }
})

// The photo arrives already cropped to a 512×512 square by the app; the server
// still checks the real type from its bytes (readUpload) and the 4 MB limit.
router.post('/photo', ...physioOnly, readUpload, async (req, res, next) => {
  let storageKey = null
  try {
    const { buffer, detectedMime: mime } = req.file
    if (!mime.startsWith('image/')) return res.status(400).json({ error: 'Upload a photo (JPG, PNG or WebP)' })
    const key = randomUUID()
    if (fileStoreEnabled()) {
      storageKey = `photos/${req.user._id}/${key}` // random name: no personal data in the bucket
      await putFile(storageKey, buffer, mime)
    }
    await Photo.create({ owner: req.user._id, key, mime, size: buffer.length, ...(storageKey ? { storageKey } : { data: buffer }) })
    storageKey = null
    await removePhoto(req.user) // the old one, only once the new one is safely saved
    req.user.profile ??= {}
    req.user.profile.photoKey = key
    await req.user.save()
    res.status(201).json({ photoKey: key })
  } catch (e) {
    if (storageKey) deleteFile(storageKey).catch(() => {})
    next(e)
  }
})

router.delete('/photo', ...physioOnly, async (req, res, next) => {
  try {
    await removePhoto(req.user)
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.put('/featured-notes', ...physioOnly, async (req, res, next) => {
  try {
    const ids = req.body?.ids
    if (!Array.isArray(ids) || ids.some((id) => !mongoose.isObjectIdOrHexString(id))) return res.status(400).json({ error: 'Invalid rating' })
    const unique = [...new Set(ids.map(String))]
    if (unique.length > MAX_FEATURED_NOTES) return res.status(400).json({ error: 'Choose up to 3 notes' })
    const ok = await Rating.countDocuments({ _id: { $in: unique }, physio: req.user._id, allowFeature: true, hidden: false, note: { $ne: null } })
    if (ok !== unique.length) return res.status(400).json({ error: 'This note cannot be featured' })
    req.user.profile ??= {}
    req.user.profile.featuredNoteIds = unique
    await req.user.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// Report one of MY notes (abuse, false claims, personal data...)
router.post('/notes/:id/report', ...physioOnly, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const rating = await Rating.findOne({ _id: req.params.id, physio: req.user._id })
    if (!rating) return res.status(404).json({ error: 'Not found' })
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (reason.length > LIMITS.report) return res.status(400).json({ error: 'Reasons can be up to 300 characters' })
    if (rating.reports.some((r) => r.by.equals(req.user._id) && rating.reportState === 'open')) {
      return res.status(409).json({ error: 'You already reported this note' })
    }
    rating.reports.push({ by: req.user._id, role: 'physio', reason: reason || null })
    rating.reportState = 'open'
    await rating.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// --- Paid featuring, in the physio's own practice region -----------------------

router.post('/featuring', ...physioOnly, async (req, res, next) => {
  try {
    const me = req.user
    const { days, method, reference } = req.body ?? {}
    if (!isPublic(me)) return res.status(403).json({ error: 'Complete your public profile first' })
    if (!FEATURE_DAYS.includes(days)) return res.status(400).json({ error: 'Choose 1, 3, 7, 14 or 30 days' })
    if (method !== undefined && method !== 'whish') return res.status(400).json({ error: 'Payments are by Whish only' })
    if (typeof reference !== 'string' || !REF_RE.test(reference.trim())) {
      return res.status(400).json({ error: 'Enter the transfer reference from your receipt' })
    }
    if (await Featuring.exists({ physio: me._id, status: 'pending' })) {
      return res.status(409).json({ error: 'You already have a featuring request waiting' })
    }
    const { pricePerDay } = await featuringSettings()
    const q = featuringQuote({ days, pricePerDay })
    const f = await Featuring.create({
      physio: me._id, region: me.region, days, pricePerDay, amount: q.amount,
      method: 'whish', reference: reference.trim(), status: 'pending',
    })
    res.status(201).json({ featuring: f, nextFree: await nextFreeDate(me.region, days) })
  } catch (e) {
    next(e)
  }
})

router.delete('/featuring/:id', ...physioOnly, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const f = await Featuring.findOneAndUpdate(
      { _id: req.params.id, physio: req.user._id, status: 'pending' },
      { $set: { status: 'cancelled' } },
    )
    if (!f) return res.status(404).json({ error: 'Not found' })
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

export default router
