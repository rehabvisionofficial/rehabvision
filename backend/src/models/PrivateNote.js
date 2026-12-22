// =============================================================================
// PrivateNote.js — a physio's own notes about a patient. Only read by
// routes/care.js for that physio while the patient is linked to them. Never put
// these in a patient response, message, notification, report or log.
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types

const schema = new mongoose.Schema(
  {
    physio: { type: ObjectId, ref: 'User', required: true },
    patient: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 2000 },
  },
  { timestamps: true },
)
schema.index({ physio: 1, patient: 1, createdAt: -1 })

export default mongoose.model('PrivateNote', schema)
