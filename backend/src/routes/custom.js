// =============================================================================
// custom.js — physio-made exercises (see data/customExercises.js).
//   GET    /api/custom-exercises              physio: my exercises
//                                             patient: the ones assigned to me
//   POST   /api/custom-exercises              physio: create
//   PUT    /api/custom-exercises/:id          physio: edit my own
//   DELETE /api/custom-exercises/:id          physio: delete my own (not while assigned)
//   POST   /api/custom-exercises/:id/request  physio: suggest it for the shared catalog
//   POST   /api/custom-exercises/draft        physio: AI draft from a description
//                                             { description, lang, draft?, correction? }
//                                             -> { status, questions, notes, adjusted, exercise? }
// Everything is returned in the catalog's shape (toCatalogEntry).
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import CustomExercise from '../models/CustomExercise.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import {
  MAX_CUSTOM_PER_PHYSIO, customId, isCustomId, objectIdOf, toCatalogEntry, validateCustom,
} from '../data/customExercises.js'
import { keepName } from '../data/program.js'
import { draftMessages, draftSystemPrompt, parseDraft, validateDraftRequest } from '../data/exerciseDraft.js'
import { askModel, enabled as aiEnabled, overLimit } from './support.js'

const router = Router()
router.use(requireAuth)

router.get('/', async (req, res, next) => {
  try {
    let docs
    if (req.user.role === 'physio') {
      docs = await CustomExercise.find({ owner: req.user._id }).sort({ createdAt: -1 })
    } else {
      // A patient only gets the custom exercises in their own plan, from their own physio
      const ids = (req.user.exercises ?? []).map((a) => a.exerciseId).filter(isCustomId).map(objectIdOf)
      docs = ids.length && req.user.physio
        ? await CustomExercise.find({ _id: { $in: ids }, owner: req.user.physio })
        : []
    }
    res.json({ exercises: docs.map(toCatalogEntry) })
  } catch (e) {
    next(e)
  }
})

// Finds one of the logged-in physio's own exercises, or sends a 404
async function findMine(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(404).json({ error: 'Not found' })
    return null
  }
  const doc = await CustomExercise.findOne({ _id: req.params.id, owner: req.user._id })
  if (!doc) res.status(404).json({ error: 'Not found' })
  return doc
}

router.post('/', requireRole('physio'), async (req, res, next) => {
  try {
    const { error, value } = validateCustom(req.body)
    if (error) return res.status(400).json({ error })
    if (await CustomExercise.countDocuments({ owner: req.user._id }) >= MAX_CUSTOM_PER_PHYSIO) {
      return res.status(400).json({ error: `You can create at most ${MAX_CUSTOM_PER_PHYSIO} exercises` })
    }
    const doc = await CustomExercise.create({ ...value, owner: req.user._id })
    res.status(201).json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

// The AI exercise builder (data/exerciseDraft.js). Nothing is saved: the
// physio previews the draft, edits it and saves it like any exercise.
const draftUsage = new Map() // its own counters, same limits as the support chat
const UNAVAILABLE = 'The assistant is not available right now'
router.post('/draft', requireRole('physio'), async (req, res, next) => {
  try {
    if (!aiEnabled()) return res.status(503).json({ error: UNAVAILABLE })
    const { error, value } = validateDraftRequest(req.body)
    if (error) return res.status(400).json({ error })
    if (overLimit(String(req.user._id), Date.now(), draftUsage)) return res.status(429).json({ error: 'Too many requests, please try again later' })

    const system = draftSystemPrompt(value.lang)
    const messages = draftMessages(value)
    let out
    try {
      const text = await askModel(system, messages)
      out = parseDraft(text)
      if (out.error) { // one retry, telling the model what was wrong
        out = parseDraft(await askModel(system, [...messages, { role: 'assistant', content: text },
          { role: 'user', content: `That answer is not valid: ${out.error}. Reply with the corrected JSON only.` }]))
      }
    } catch (e) {
      console.error('Exercise builder failed:', e.message, e.cause?.code ?? '')
      return res.status(502).json({ error: UNAVAILABLE })
    }
    if (out.error) return res.status(422).json({ error: "Couldn't build this exercise. Try describing it differently, or pose it by hand." })
    res.json(out.value)
  } catch (e) {
    next(e)
  }
})

router.put('/:id', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    const { error, value } = validateCustom(req.body)
    if (error) return res.status(400).json({ error })
    // The coach measures a patient's exercise with this movement, so it can't change under them
    if (value.movement !== doc.movement && await User.exists({ role: 'patient', 'exercises.exerciseId': customId(doc) })) {
      return res.status(400).json({ error: 'This exercise is in a patient’s plan, so its movement can’t change. Make a new exercise instead.' })
    }
    if (value.name !== doc.name) await keepName(doc)
    doc.set(value)
    await doc.save()
    res.json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

router.delete('/:id', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    // Deleting it would leave patients with an exercise the coach can't measure
    if (await User.exists({ role: 'patient', 'exercises.exerciseId': customId(doc) })) {
      return res.status(400).json({ error: 'This exercise is assigned to a patient. Remove it from their plan first.' })
    }
    await keepName(doc) // past sessions keep a readable name
    await doc.deleteOne()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.post('/:id/request', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    if (['pending', 'approved'].includes(doc.catalogRequest?.status)) {
      return res.status(400).json({ error: 'Already sent for review' })
    }
    doc.catalogRequest = { status: 'pending', requestedAt: new Date() }
    await doc.save()
    res.json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

export default router
