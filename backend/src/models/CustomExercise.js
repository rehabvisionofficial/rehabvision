// =============================================================================
// CustomExercise.js — an exercise a physio created (template or mannequin).
// Private to that physio: only they can assign it to their own patients.
// Fields are checked in data/customExercises.js (validateCustom) before saving.
// =============================================================================

import mongoose from 'mongoose'
import { MOVEMENTS } from '../data/movements.js'
import { SIDES } from '../shared/motion.js'
import { APP_LANGS, POSITIONS } from '../data/customExercises.js'

const customExerciseSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    movement: { type: String, enum: Object.keys(MOVEMENTS), required: true },
    source: { type: String, enum: ['template', 'mannequin', 'ai'], required: true }, // 'template': older ones only
    position: { type: String, enum: POSITIONS, required: true },
    side: { type: String, enum: SIDES, required: true }, // default side when assigning
    motion: { type: mongoose.Schema.Types.Mixed, default: null }, // several joints as one movement (shared/motion.js)
    startAngle: { type: Number, min: 0, max: 180, required: true },
    endAngle: { type: Number, min: 0, max: 180, required: true },
    setup: { type: String, required: true, maxlength: 400 },
    steps: { type: [{ type: String, maxlength: 200 }], required: true },
    camera: { type: String, maxlength: 200, default: '' },
    equipment: { type: String, maxlength: 100, default: '' },
    holdSeconds: { type: Number, min: 0, max: 60, default: 0 },
    defaultReps: { type: Number, min: 1, max: 100, default: 10 },
    lang: { type: String, enum: APP_LANGS, required: true }, // language the physio wrote it in
    pose: { type: mongoose.Schema.Types.Mixed, default: null }, // mannequin start/end pose, for playback
    // Option D: suggested for the shared catalog
    catalogRequest: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
      note: { type: String, maxlength: 500 },
      requestedAt: Date,
      decidedAt: Date,
    },
  },
  { timestamps: true },
)

export default mongoose.model('CustomExercise', customExerciseSchema)
