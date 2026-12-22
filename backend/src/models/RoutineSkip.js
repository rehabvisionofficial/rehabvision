// RoutineSkip.js — a patient said "not today" for one day, optionally why.
// It is its own answer: not a completed day, and not a missing record either.
import mongoose from 'mongoose'
import { BARRIERS } from '../shared/review.js'

const skipSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD in the program's time zone
  barrier: { type: String, enum: BARRIERS, default: undefined },
  at: { type: Date, default: Date.now },
})
skipSchema.index({ patient: 1, date: 1 }, { unique: true })

export default mongoose.model('RoutineSkip', skipSchema)
