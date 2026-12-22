// =============================================================================
// PushSubscription.js — one browser that agreed to show notifications. The
// endpoint and keys let anyone send to that browser, so they are never returned
// by the API (select: false) or logged.
// =============================================================================

import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true, maxlength: 1000, select: false },
    keys: { type: { _id: false, p256dh: String, auth: String }, required: true, select: false },
    label: { type: String, maxlength: 80 },   // e.g. "Chrome on Android", so people can recognise it
    lastOkAt: Date,
  },
  { timestamps: true },
)

export default mongoose.model('PushSubscription', schema)
