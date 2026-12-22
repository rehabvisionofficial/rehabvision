// =============================================================================
// ProgramTemplate.js — a physio's reusable program. Only exercise settings and
// a schedule: no patient, notes, messages or clinical clearance (each patient's
// program is confirmed again). Changing a template never changes a program.
// =============================================================================

import mongoose from 'mongoose'

export const MAX_TEMPLATES = 50
const templateSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    exercises: { type: [mongoose.Schema.Types.Mixed], default: [] },
    schedule: { type: mongoose.Schema.Types.Mixed, default: { type: 'none' } },
  },
  { timestamps: true, minimize: false },
)

export default mongoose.model('ProgramTemplate', templateSchema)
