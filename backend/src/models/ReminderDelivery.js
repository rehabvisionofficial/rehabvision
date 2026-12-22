// ReminderDelivery.js — one row per reminder decided for one person and event.
// The unique key is the lock: two servers, a restart or a retry can't send twice.
import mongoose from 'mongoose'

const deliverySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  key: { type: String, required: true, unique: true }, // <user>:<event>:<occurrence>:push:<window>
  kind: String,
  state: { type: String, enum: ['claimed', 'retry', 'sent', 'failed', 'dropped'], default: 'claimed' },
  attempts: { type: Number, default: 1 },
  nextTryAt: Date,
  // Rows are only needed to avoid repeats: removed after 60 days
  createdAt: { type: Date, default: Date.now, expires: 60 * 24 * 3600 },
})

export default mongoose.model('ReminderDelivery', deliverySchema)
