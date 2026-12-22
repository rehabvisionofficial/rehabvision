// =============================================================================
// Session.js — one time a patient did one exercise (e.g. 10 heel slides).
//
// Privacy: only numbers are stored — no video or images ever leave the
// patient's phone.
// =============================================================================

import mongoose from 'mongoose'

// One repetition inside a session
const repSchema = new mongoose.Schema(
  {
    peakAngle: Number,      // furthest the joint moved towards the target (degrees)
    reachedTarget: Boolean, // got close enough to the physio's target?
    t: Number,              // when the rep finished (timestamp in ms)
  },
  { _id: false },
)

// A copy of the plan the patient followed, so the physio can still see it
// later even if they change the patient's exercises afterwards.
const planSnapshotSchema = new mongoose.Schema(
  {
    startAngle: Number,
    targetAngle: Number,
    permittedMin: Number,
    permittedMax: Number,
    reps: Number,        // per set
    sets: Number,        // missing = 1 (recorded before plans had sets)
    restSeconds: Number,
  },
  { _id: false },
)

export const OUTCOMES = ['completed', 'partial', 'stopped', 'skipped']
export const STOP_REASONS = ['pain', 'unwell', 'tired', 'time', 'camera', 'other']

const sessionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    exerciseId: { type: String, required: true }, // id from the catalog JSON
    side: { type: String, enum: ['left', 'right'], required: true },
    plan: planSnapshotSchema,
    reps: [repSchema],
    totalReps: Number, // calculated by the server from reps
    goodReps: Number,  // reps that reached the target
    painScore: { type: Number, min: 0, max: 10 }, // optional, 0–10
    // Incident log (clinical liability): the patient says something went wrong
    incident: { type: String, maxlength: 500, default: undefined },
    performedAt: { type: Date, default: Date.now, index: true },
    // --- Added later; missing on older records, which are never re-scored -------
    exerciseName: { type: String, maxlength: 120, default: undefined }, // name when it was done
    clientId: { type: String, default: undefined },   // made by the phone: a re-sent result is stored once
    source: { type: String, enum: ['camera', 'self_report'], default: undefined }, // missing = camera
    reportedReps: { type: Number, min: 0, max: 1000, default: undefined }, // self-report only, never measured
    outcome: { type: String, enum: OUTCOMES, default: undefined },
    stopReason: { type: String, enum: STOP_REASONS, default: undefined },
    difficulty: { type: String, enum: ['easy', 'ok', 'hard'], default: undefined },
    trackingGaps: { type: Number, min: 0, default: undefined }, // times the camera lost the body mid-exercise
    measure: { type: String, maxlength: 20, default: undefined }, // version of the measuring method
    programVersion: { type: Number, default: undefined },
    occurrence: { type: String, default: undefined },  // the program day it counts for ("YYYY-MM-DD")
    reportedAt: { type: Date, default: undefined },    // when the patient last sent pain or a note
  },
  { timestamps: true },
)

// A patient's sessions by date: the weekly flags and the session lists use it
sessionSchema.index({ patient: 1, performedAt: -1 })

// The same result sent twice (lost reply, two tabs, retry) is stored once
sessionSchema.index({ patient: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } })
sessionSchema.index({ physio: 1, reportedAt: -1 })

export default mongoose.model('Session', sessionSchema)
