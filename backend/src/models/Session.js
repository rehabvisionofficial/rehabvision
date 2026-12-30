// =============================================================================
// Session.js — one time a patient did one exercise (e.g. 10 heel slides).
//
// Privacy: the camera picture and body points never leave the patient's phone.
// What is stored: angles, counts and times, a copy of the plan, and what the
// patient chose to report (pain, difficulty, a problem, a note).
// =============================================================================

import mongoose from 'mongoose'
import { SIDES } from '../shared/motion.js'
import { BARRIERS } from '../shared/review.js'

// One repetition inside a session
const repSchema = new mongoose.Schema(
  {
    peakAngle: Number,      // furthest the joint moved towards the target (degrees)
    reachedTarget: Boolean, // got close enough to the physio's target?
    t: Number,              // when the rep finished (timestamp in ms)
    sides: { type: { left: Number, right: Number, _id: false }, default: undefined }, // both sides: how far each came; peakAngle is the one that came less far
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
    reps: Number,          // per set
    sets: Number,          // missing = one set (all records from before sets existed)
  },
  { _id: false },
)

const sessionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    exerciseId: { type: String, required: true }, // id from the catalog JSON
    side: { type: String, enum: SIDES, required: true },
    rhythm: { type: String, enum: ['alternating'] }, // side 'both' in turns; missing = together
    plan: planSnapshotSchema,
    reps: [repSchema],
    totalReps: Number, // calculated by the server from reps
    goodReps: Number,  // reps that reached the target
    painScore: { type: Number, min: 0, max: 10 }, // optional, 0–10
    // Incident log (clinical liability): the patient says something went wrong
    incident: { type: String, maxlength: 500, default: undefined },
    performedAt: { type: Date, default: Date.now, index: true },

    // --- Added with programs (all optional: older records don't have them) ---
    clientId: { type: String, maxlength: 64 },      // made by the phone; saving twice gives one record
    exerciseName: { type: String, maxlength: 80 },  // the name at that time, kept after a rename or deletion
    exerciseLang: String,
    programVersion: Number,                         // Program.version that was followed
    occurrence: String,                             // YYYY-MM-DD it counts for (program time zone)
    startedAt: Date,
    source: { type: String, enum: ['camera', 'self_report'] }, // missing = camera
    endReason: { type: String, enum: ['finished', 'stopped', 'interrupted'] },
    method: { type: String, maxlength: 20 },        // version of the way angles are measured
    trackingGaps: Number,                           // times the camera lost the joint during a set
    lostMs: Number,                                 // for how long in total
    difficulty: { type: String, enum: ['easy', 'right', 'hard'] },
    barrier: { type: String, enum: BARRIERS },      // what got in the way
    note: { type: String, maxlength: 500 },         // for the physiotherapist
    // Set only when the physio marks it as reviewed, never by opening it
    review: { type: { at: Date, byName: String, _id: false }, default: undefined },
  },
  { timestamps: true },
)

// A patient's sessions by date: the weekly flags and the session lists use it
sessionSchema.index({ patient: 1, performedAt: -1 })
// The same upload sent twice (lost reply, double tap, two tabs) is stored once
sessionSchema.index({ patient: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } })

export default mongoose.model('Session', sessionSchema)
