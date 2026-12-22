// =============================================================================
// Message.js — written messages between a patient and their physiotherapist.
// BOTH can read these. Notes only the physio may read are in PrivateNote.js.
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types
export const MAX_MESSAGE = 1000

const messageSchema = new mongoose.Schema({
  patient: { type: ObjectId, ref: 'User', required: true },
  physio: { type: ObjectId, ref: 'User', required: true },
  from: { type: String, enum: ['patient', 'physio'], required: true },
  authorName: { type: String, required: true },
  text: { type: String, required: true, maxlength: MAX_MESSAGE },
  session: { type: ObjectId, ref: 'Session', default: null }, // about this result
  clientId: { type: String, required: true },                 // sending twice gives one message
  sentAt: { type: Date, default: Date.now },
  seenAt: { type: Date, default: null },                      // the other person opened the conversation
})
messageSchema.index({ patient: 1, physio: 1, sentAt: 1 })
messageSchema.index({ patient: 1, physio: 1, from: 1, clientId: 1 }, { unique: true })

export default mongoose.model('Message', messageSchema)
