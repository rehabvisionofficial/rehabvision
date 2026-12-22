// =============================================================================
// ProgramVersion.js — every plan a physio published, exactly as the patient got
// it. Written once and never edited (only endedOn is set, when the link ends),
// so past days and sessions keep their names, targets and days.
// The plan in use now is on the patient (User.exercises + User.program).
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types

const schema = new mongoose.Schema(
  {
    patient: { type: ObjectId, ref: 'User', required: true },
    physio: { type: ObjectId, ref: 'User', required: true },
    physioName: String,
    version: { type: Number, required: true },
    effectiveFrom: { type: String, required: true }, // "YYYY-MM-DD" in timeZone
    endedOn: { type: String, default: undefined },
    timeZone: String,
    schedule: Object,        // data/schedule.js
    allowSelfReport: Boolean,
    message: String,
    measure: String,         // measuring method (data/program.js MEASURE_VERSION)
    // exerciseId, name, side, start/target/safe angles in degrees, direction, reps
    // per set, sets, restSeconds, stopCriteria, note, instructions, media refs
    exercises: [{ type: Object }],
  },
  { timestamps: true },
)
// Two people (or tabs) publishing at once: the second one is refused, never lost silently
schema.index({ patient: 1, version: 1 }, { unique: true })

export default mongoose.model('ProgramVersion', schema)
