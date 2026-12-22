// PushDevice.js — one browser that agreed to reminders. The endpoint and keys
// let anyone holding them send to it, so they never leave the server.
import mongoose from 'mongoose'

const pushDeviceSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  endpointHash: { type: String, required: true, unique: true }, // one browser = one account at a time
  endpoint: { type: String, required: true, select: false },
  keys: { type: { p256dh: String, auth: String, _id: false }, required: true, select: false },
  label: { type: String, maxlength: 60 },  // "Chrome on Android"
  createdAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
})

export default mongoose.model('PushDevice', pushDeviceSchema)
