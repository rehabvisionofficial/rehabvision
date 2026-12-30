// =============================================================================
// Program.js — every published version of a patient's exercise program.
// Versions are only ever added; the one in effect on a date is the newest that
// has started (shared/schedule.js versionOn). Old results keep pointing at the
// version they were done with, so names, sides and targets never change later.
// User.exercises stays as a copy of the current version for older app versions.
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId, Mixed } = mongoose.Schema.Types

const programSchema = new mongoose.Schema(
  {
    patient: { type: ObjectId, ref: 'User', required: true },
    physio: { type: ObjectId, ref: 'User', required: true },
    physioName: String,                          // responsible clinician, as published
    version: { type: Number, required: true },   // 1, 2, 3… per patient
    effectiveFrom: { type: String, required: true }, // YYYY-MM-DD in timeZone
    endedOn: { type: String, default: undefined },   // disconnected: not in effect from this day
    timeZone: { type: String, required: true },
    // Checked by shared/program.js, plus a snapshot of the exercise as it was
    // written then: { name, lang, movement, setup, steps, camera, equipment, holdSeconds, media,
    // and for physio-made ones motion, madeSide }
    exercises: { type: [Mixed], default: [] },
    schedule: { type: Mixed, default: { type: 'none' } },
    changes: { type: [Mixed], default: [] },     // programChanges() against the version before
    publishedAt: { type: Date, default: Date.now },
  },
  { minimize: false },
)
// Two editors publishing at the same moment can't both become version 4
programSchema.index({ patient: 1, version: 1 }, { unique: true })
programSchema.index({ physio: 1 })

export default mongoose.model('Program', programSchema)
