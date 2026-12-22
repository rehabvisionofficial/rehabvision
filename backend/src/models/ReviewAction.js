// =============================================================================
// ReviewAction.js — what a physio did about one item on their review list.
// The items themselves are worked out from sessions and messages
// (data/review.js); only the decisions are stored, with who and when.
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types
export const ACTIONS = ['acknowledged', 'reviewed', 'replied', 'handled', 'open'] // 'open' = put back

const schema = new mongoose.Schema(
  {
    physio: { type: ObjectId, ref: 'User', required: true },
    patient: { type: ObjectId, ref: 'User', required: true, index: true },
    ref: { type: String, required: true },   // "session:<id>", "thread:<patient>", "signal:<kind>:<patient>:<week>"
    status: { type: String, enum: ACTIONS, required: true },
    eventAt: { type: Date, required: true }, // the report it answers; a newer one opens the item again
    history: [{ _id: false, status: String, at: Date, by: { type: ObjectId, ref: 'User' }, byName: String }],
  },
  { timestamps: true },
)
schema.index({ physio: 1, ref: 1 }, { unique: true })

export default mongoose.model('ReviewAction', schema)
