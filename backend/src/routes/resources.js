// =============================================================================
// resources.js — what physios attach to exercises (built-in or their own):
// videos (recorded in the app or uploaded), photos, PDFs and links. Their
// patients see them with that exercise, in the physio's order.
//   GET    /api/resources/mine                   physio: all my resources
//   POST   /api/resources/:exerciseId/link       physio: { url, title } add a link
//   POST   /api/resources/:exerciseId/file       physio: add a file (multipart "file", "title")
//   PUT    /api/resources/:exerciseId/order      physio: { ids } new order
//   DELETE /api/resources/item/:id               physio: remove one
//   GET    /api/resources/for-me                 patient: my physio's, for my exercises
//   GET    /api/resources/file/:id               the file (its physio, or their patients)
// =============================================================================

import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import ExerciseResource, { MAX_PER_EXERCISE } from '../models/ExerciseResource.js'
import { requireAuth, requireRole, requireWorkspace } from '../middleware/auth.js'
import { deleteFile, fileStoreEnabled, getFile, putFile } from '../storage/fileStore.js'
import { detectMime } from '../storage/readUpload.js'
import { lockDownFileResponse } from '../config/security.js'

const router = Router()
router.use(requireAuth, requireWorkspace)

const MB = 1024 * 1024
// Without R2 the bytes go into a MongoDB document, which can't pass 16 MB
export const maxVideoBytes = () => (fileStoreEnabled() ? 50 * MB : 15 * MB)
export const MAX_DOC_BYTES = 10 * MB // photos and PDFs
export const QUOTA_BYTES = 1024 * MB // per physio
const EX_ID = /^(custom:[0-9a-f]{24}|[a-z0-9_]{1,60})$/

// The real type of a video from its first bytes
export function videoMime(b) {
  if (!b || b.length < 12) return null
  if (b.subarray(4, 8).toString('latin1') === 'ftyp') return b.subarray(8, 10).toString('latin1') === 'qt' ? 'video/quicktime' : 'video/mp4'
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm'
  return null
}

// A link the website can show: https only, no password in it, sensible length
export function cleanLink(url) {
  if (typeof url !== 'string' || url.trim().length > 500) return null
  let u
  try { u = new URL(url.trim()) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null
  return u.href
}

const title = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '')

const BAD_FILE = 'Upload a video, photo or PDF'
const TOO_BIG = 'This file is too big'
const parse = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * MB, files: 1, fields: 2, fieldSize: 200 } }).single('file')
// shortcut: files pass through server memory (up to 50 MB each); move to direct uploads to R2 if uploads get busy
const readFile = (req, res, next) => parse(req, res, (err) => {
  if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? TOO_BIG : BAD_FILE })
  const buf = req.file?.buffer
  const mime = buf && (videoMime(buf) ?? detectMime(buf))
  if (!mime) return res.status(400).json({ error: BAD_FILE })
  const isVideo = mime.startsWith('video/')
  if (buf.length > (isVideo ? maxVideoBytes() : MAX_DOC_BYTES)) return res.status(400).json({ error: TOO_BIG })
  req.file.detectedMime = mime
  req.file.kind = isVideo ? 'video' : mime === 'application/pdf' ? 'file' : 'photo'
  next()
})

const exId = (req, res) => {
  if (EX_ID.test(req.params.exerciseId)) return req.params.exerciseId
  res.status(400).json({ error: 'Unknown exercise' })
  return null
}

// Room for one more on this exercise? Returns the next order number, or sends the error
async function nextOrder(req, res, exerciseId) {
  const list = await ExerciseResource.find({ owner: req.user._id, exerciseId }).select('order')
  if (list.length >= MAX_PER_EXERCISE) {
    res.status(400).json({ error: `An exercise can have at most ${MAX_PER_EXERCISE} resources` })
    return null
  }
  return list.reduce((m, r) => Math.max(m, r.order ?? 0), -1) + 1
}

router.get('/mine', requireRole('physio'), async (req, res, next) => {
  try {
    res.json({ resources: await ExerciseResource.find({ owner: req.user._id }).sort({ order: 1, createdAt: 1 }) })
  } catch (e) { next(e) }
})

router.get('/for-me', requireRole('patient'), async (req, res, next) => {
  try {
    const ids = (req.user.exercises ?? []).map((a) => a.exerciseId)
    res.json({ resources: req.user.physio ? await ExerciseResource.find({ owner: req.user.physio, exerciseId: { $in: ids } }).sort({ order: 1, createdAt: 1 }) : [] })
  } catch (e) { next(e) }
})

router.post('/:exerciseId/link', requireRole('physio'), async (req, res, next) => {
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const url = cleanLink(req.body?.url)
    if (!url) return res.status(400).json({ error: 'Paste a link that starts with https://' })
    const order = await nextOrder(req, res, exerciseId)
    if (order === null) return
    const resource = await ExerciseResource.create({ owner: req.user._id, exerciseId, kind: 'link', url, title: title(req.body?.title), order })
    res.status(201).json({ resource })
  } catch (e) { next(e) }
})

router.post('/:exerciseId/file', requireRole('physio'), readFile, async (req, res, next) => {
  let storageKey = null
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const { buffer, detectedMime: mime, kind } = req.file
    const [used] = await ExerciseResource.aggregate([{ $match: { owner: req.user._id } }, { $group: { _id: null, bytes: { $sum: '$size' } } }])
    if ((used?.bytes ?? 0) + buffer.length > QUOTA_BYTES) return res.status(400).json({ error: 'Your storage is full (1 GB). Remove some files first.' })
    const order = await nextOrder(req, res, exerciseId)
    if (order === null) return
    if (fileStoreEnabled()) {
      storageKey = `resources/${req.user._id}/${randomUUID()}`
      await putFile(storageKey, buffer, mime)
    }
    const resource = await ExerciseResource.create({
      owner: req.user._id, exerciseId, kind, title: title(req.body?.title), order, mime, size: buffer.length,
      ...(storageKey ? { storageKey } : { data: buffer }),
    })
    storageKey = null
    res.status(201).json({ resource })
  } catch (e) {
    if (storageKey) deleteFile(storageKey).catch(() => {})
    next(e)
  }
})

router.put('/:exerciseId/order', requireRole('physio'), async (req, res, next) => {
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const ids = req.body?.ids
    if (!Array.isArray(ids) || ids.length > MAX_PER_EXERCISE || !ids.every((id) => mongoose.isObjectIdOrHexString(id))) {
      return res.status(400).json({ error: 'Invalid order' })
    }
    await ExerciseResource.bulkWrite(ids.map((id, order) => ({
      updateOne: { filter: { _id: id, owner: req.user._id, exerciseId }, update: { $set: { order } } },
    })))
    res.json({ resources: await ExerciseResource.find({ owner: req.user._id, exerciseId }).sort({ order: 1, createdAt: 1 }) })
  } catch (e) { next(e) }
})

router.delete('/item/:id', requireRole('physio'), async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const r = await ExerciseResource.findOne({ _id: req.params.id, owner: req.user._id }).select('+storageKey')
    if (!r) return res.status(404).json({ error: 'Not found' })
    await r.deleteOne()
    // a failed delete leaves an orphan in R2, never exposes data
    if (r.storageKey) deleteFile(r.storageKey).catch((e) => console.error('Could not delete stored file', r.storageKey, e.message))
    res.json({ ok: true })
  } catch (e) { next(e) }
})

router.get('/file/:id', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const v = await ExerciseResource.findById(req.params.id).select('+data +storageKey')
    const me = req.user
    const allowed = v?.mime && (v.owner.equals(me._id) || (me.role === 'patient' && me.physio?.equals(v.owner)))
    if (!allowed) return res.status(404).json({ error: 'Not found' })
    lockDownFileResponse(res) // inert: no scripts, no framing, no sniffing
    res.set({ 'Content-Type': v.mime, 'Content-Length': String(v.size), 'Cache-Control': 'private, max-age=3600' })
    if (!v.storageKey) return res.send(v.data)
    const body = await getFile(v.storageKey)
    body.on('error', (e) => res.destroy(e))
    body.pipe(res)
  } catch (e) { next(e) }
})

export default router
