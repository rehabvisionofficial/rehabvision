// =============================================================================
// PrivateNote.js — a physio's own notes about a patient. Kept in their own
// collection and read ONLY by routes/care.js for the physio who wrote them:
// never by a patient route, a notification, a patient document or statistics.
// =============================================================================

import mongoose from 'mongoose'

export const MAX_NOTE = 4000
const privateNoteSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: MAX_NOTE },
  },
  { timestamps: true },
)
privateNoteSchema.index({ physio: 1, patient: 1, createdAt: -1 })

export default mongoose.model('PrivateNote', privateNoteSchema)
