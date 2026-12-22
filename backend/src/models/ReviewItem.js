// =============================================================================
// ReviewItem.js — something on a physio's review list (rules: shared/review.js).
// Opening it changes nothing; only acknowledge / handle / reopen do, and every
// step stays in `history`. `key` makes sure one event gives one item.
// =============================================================================

import mongoose from 'mongoose'

const { ObjectId, Mixed } = mongoose.Schema.Types

const reviewItemSchema = new mongoose.Schema(
  {
    physio: { type: ObjectId, ref: 'User', required: true },
    patient: { type: ObjectId, ref: 'User', required: true },
    key: { type: String, required: true },      // session:<id>, message:<id>, skip:<date>, missed:<week>…
    kind: { type: String, enum: ['session', 'message', 'skip', 'period'], required: true },
    reasons: { type: [String], default: [] },
    session: { type: ObjectId, ref: 'Session', default: null },
    data: { type: Mixed, default: {} },         // the facts shown with it (dates, counts)
    eventAt: { type: Date, required: true },    // when it happened, not when it was noticed
    status: { type: String, enum: ['new', 'acknowledged', 'handled'], default: 'new' },
    history: { type: [{ _id: false, action: String, by: ObjectId, byName: String, at: Date }], default: [] },
  },
  { timestamps: true, minimize: false },
)
reviewItemSchema.index({ physio: 1, patient: 1, key: 1 }, { unique: true })
reviewItemSchema.index({ physio: 1, status: 1, eventAt: -1 })

export default mongoose.model('ReviewItem', reviewItemSchema)
