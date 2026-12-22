// =============================================================================
// ProgramTemplate.js — a physio's reusable program. Exercise settings and days
// only: no patient, notes, messages, clearance or dates (data/program.js
// templateFrom removes them). A copy is made when it is used, so editing a
// template never changes anyone's plan.
// =============================================================================

import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    exercises: [{ type: Object }],
    schedule: Object,
  },
  { timestamps: true },
)

export default mongoose.model('ProgramTemplate', schema)
