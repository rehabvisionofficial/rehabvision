// =============================================================================
// Preference.js — a person's own settings: how the Guide talks, what progress
// they want to see, their private goal, and their reminders. Never shown to
// anyone else (a patient's physio can't see the goal or the reminder choices).
// =============================================================================

import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    goal: { type: String, maxlength: 200, default: undefined },
    guide: { type: String, enum: ['encouraging', 'minimal'], default: 'encouraging' },
    hideProgress: Boolean,
    hideCelebrations: Boolean,
    seenVersion: Number,                       // last program version they looked at
    milestones: { type: Object, default: undefined }, // { firstCheckIn: ISO date }: each given once
    reminders: {
      enabled: Boolean,                        // reminders outside the app (Web Push)
      routines: { type: Boolean, default: true },
      replies: { type: Boolean, default: true },
      recaps: { type: Boolean, default: false },
      digest: { type: Boolean, default: false }, // physios: one update per workday
      time: { type: String, default: '18:00' },
      timeZone: String,                        // the person's own zone
      quietFrom: { type: String, default: '21:00' },
      quietTo: { type: String, default: '08:00' },
      followUp: Boolean,                       // one more, two hours later; only if they ask
      pausedUntil: String,                     // "YYYY-MM-DD", first day back
      snoozedUntil: Date,                      // replaces the reminder waiting to go out
      askedAt: Date,                           // "Maybe later" / refused: we don't ask again
    },
  },
  { timestamps: true },
)

export default mongoose.model('Preference', schema)
