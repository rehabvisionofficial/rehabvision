// =============================================================================
// ReminderLog.js — one row per notification that was due. The unique key makes
// sure two servers, or a restart, never send the same one twice. Holds no
// message text. Removed by the database after 60 days.
// =============================================================================

import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // user|event|occurrence|device
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['sending', 'sent', 'retry', 'failed'], required: true },
    attempts: { type: Number, default: 0 },
    nextAt: Date,       // when to try again
    expiresAt: Date,    // after this it is out of date and is dropped
    createdAt: { type: Date, default: Date.now, expires: 60 * 24 * 3600 },
  },
)

export default mongoose.model('ReminderLog', schema)
