// =============================================================================
// Message.js — short written messages between a patient and their physio,
// optionally about one session. Both can read them; nothing is sent by itself.
// (Private clinician notes are a separate collection: PrivateNote.js.)
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types

const schema = new mongoose.Schema(
  {
    patient: { type: ObjectId, ref: 'User', required: true },
    physio: { type: ObjectId, ref: 'User', required: true },
    session: { type: ObjectId, ref: 'Session', default: undefined },
    from: { type: String, enum: ['patient', 'physio'], required: true },
    authorName: { type: String, required: true },
    text: { type: String, required: true, maxlength: 1000 },
    clientId: { type: String, default: undefined }, // a retried send is stored once
    readAt: { type: Date, default: undefined },     // opened by the other person
  },
  { timestamps: true },
)
schema.index({ patient: 1, physio: 1, createdAt: -1 })
schema.index({ patient: 1, from: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } })

export default mongoose.model('Message', schema)
