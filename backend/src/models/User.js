// =============================================================================
// User.js — patients and physiotherapists are both "users", with a role.
//
//   physio  -> has a publicId (e.g. "PT-7K3Q9X") they share with patients
//   patient -> can link to one physio (by that publicId) and receives up to
//              3 exercises the physio assigns
// =============================================================================

import mongoose from 'mongoose'
import { MAX_EXERCISES_PER_PATIENT } from '../data/exercises.js'
import { SIDES } from '../shared/motion.js'

// One exercise the physio prescribed for a patient. All angles are in degrees,
// using the clinical convention from the exercise catalog (0° = neutral,
// e.g. a straight knee).
const assignmentSchema = new mongoose.Schema(
  {
    exerciseId: { type: String, required: true },          // id from the catalog JSON
    side: { type: String, enum: SIDES, required: true },
    rhythm: { type: String, enum: ['alternating'] },                  // side 'both' in turns; missing = together
    startAngle: { type: Number, required: true, min: 0, max: 180 },   // resting position
    targetAngle: { type: Number, required: true, min: 0, max: 180 },  // goal of each rep
    permittedMin: { type: Number, required: true, min: 0, max: 180 }, // safe range, low end
    permittedMax: { type: Number, required: true, min: 0, max: 180 }, // safe range, high end
    reps: { type: Number, required: true, min: 1, max: 100 },         // repetitions prescribed (per set)
    sets: { type: Number, min: 1, max: 10 },                          // missing = 1
    restSec: { type: Number, min: 0, max: 600 },                      // rest between sets
    instructions: { type: String, maxlength: 500 },                   // extra instructions for this patient
    allowSelfReport: Boolean,                                         // may be logged without the camera
    recognition: mongoose.Schema.Types.Mixed,                         // how the camera counts for this patient (checked in shared/program.js)
    stopCriteria: { type: String, required: true, maxlength: 500 },   // when to stop (pain etc.)
    clinicalClearance: { type: Boolean, required: true },             // physio confirmed it's safe
  },
  { _id: true, timestamps: true },
)

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true }, // never the real password
    role: { type: String, enum: ['patient', 'physio'], required: true },
    // App language (en, fr, ar, hyw, es, de, it, tr): emails are sent in it.
    // Set at registration / login and whenever the person switches language.
    lang: { type: String, default: undefined },

    // Forgot password: only a SHA-256 hash of the emailed reset token is
    // stored, so a database leak can't be used to reset anyone's password.
    resetTokenHash: { type: String, default: null, index: true },
    resetTokenExpires: { type: Date, default: null },
    // Set when the password changes; login tokens issued before this stop working
    passwordChangedAt: { type: Date, default: null },

    // Email check: false until the person opens the link we email at sign-up.
    // Accounts made before this existed have no value and are not asked.
    // Only a SHA-256 hash of the link's token is stored (like resetTokenHash).
    emailVerified: { type: Boolean, default: undefined },
    emailTokenHash: { type: String, default: undefined, index: { sparse: true } },
    emailTokenExpires: { type: Date, default: undefined },
    // First-login guide: true for new accounts until they finish or skip it
    showTour: { type: Boolean, default: undefined },

    // Physio only: the ID patients type in to find them. "sparse" lets
    // patients (who have none) share the unique index.
    publicId: { type: String, unique: true, sparse: true },

    // --- Physio only: profile, verification, financial aid and billing --------
    // (business plan slides 4–9). All optional so existing accounts still load.
    region: { type: String, default: null },       // pricing region, see data/pricing.js
    phone: { type: String, default: null, maxlength: 30 },
    clinic: { type: String, default: null, maxlength: 120 },
    languages: { type: [String], default: undefined }, // e.g. ['ar', 'en', 'fr']
    listed: { type: Boolean, default: false },     // shown in the patient directory
    // Public profile on the patients' "Physiotherapists" page (data/directory.js).
    // Visible only when verified + listed + region and years filled in.
    profile: {
      photoKey: { type: String, default: undefined },  // Photo.key (served by GET /api/photos/:key)
      title: { type: String, maxlength: 60 },          // e.g. "Physiotherapist, MSc"
      area: { type: String, maxlength: 60 },           // town / area only, never a street address
      clinicAddress: { type: String, maxlength: 120 },
      mapUrl: { type: String, maxlength: 300 },
      years: { type: Number, min: 0, max: 60 },
      specialties: { type: [String], default: undefined },
      bio: { type: String, maxlength: 400 },
      bioLang: { type: String, maxlength: 5 },         // app language when written (lang="" on the page)
      homeVisits: Boolean,
      online: Boolean,
      whatsapp: Boolean,                               // opt-in: WhatsApp button with their phone number
      featuredNoteIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined }, // up to 3 Rating ids
    },
    // Denormalised from the Rating collection, recomputed on every change
    rating: {
      avg: { type: Number, default: undefined },
      count: { type: Number, default: undefined },
    },
    // Banned by the review team: can't log in or use the app, hidden from patients
    banned: { at: Date, reason: { type: String, maxlength: 500 }, by: String },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verification: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: undefined },
      submittedAt: Date,
      reviewedAt: Date,
      firstApprovedAt: Date, // starts the week to look around before paying
      verifyBy: Date,        // moved by the time a rejected review took
      verifiedUntil: Date,   // re-verified yearly, with a 30-day grace period
      specialist: Boolean,   // optional insurance/certificates were checked
      note: String,          // reviewer's note to the physio
    },
    // Demo access (/demo): a sandbox with sample patients, no verification or
    // documents needed. The physio asks, the review team approves (data/demo.js).
    demo: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: undefined },
      requestedAt: Date,
      reviewedAt: Date,
      reviewedBy: { type: String, maxlength: 100 },
      note: { type: String, maxlength: 500 },
    },
    aid: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: undefined },
      tracks: { type: Object, default: undefined }, // { A: true, B: 'under250', C: 'damaged', D: true, E: 'NGO name' }
      suggestedPct: Number,
      approvedPct: Number,   // aid %, clinic location included
      sponsorPct: Number,    // track E: share a sponsor pays
      // >50% total needs 2 different reviewers: user ids, or 'admin' for the shared admin account
      approvals: [String],
      submittedAt: Date,
      validUntil: Date,      // 6 months, then renew with fresh proof
      bannedUntil: Date,     // false documents: no aid for 12 months
      note: String,
    },
    billing: {
      plan: { type: String, enum: ['starter', 'growth', 'practice'], default: undefined },
      annual: Boolean,
      paidUntil: Date,
      firstPaidAt: Date,     // first confirmed payment: "subscribed since"
      freeMonths: Number,    // referral credits, applied by a reviewer
      pilotFreeAt: Date,     // when the pilot's free days were given (once)
      pilotUntil: Date,      // pilot physios pay half until this date
      cancelledAt: Date,     // the physio cancelled: access runs to paidUntil, then pauses (no grace)
      cancelReason: { type: String, maxlength: 300 },
      dueReminderFor: Date,  // the paid-until date we already sent a "payment due" reminder for
      pending: {             // a Whish transfer waiting to be confirmed
        method: { type: String, enum: ['whish', 'omt'] }, // Whish only now; 'omt' kept for older records
        reference: String,
        amount: Number,
        months: Number,
        submittedAt: Date,
        // the price as quoted when they paid, for the invoice
        plan: String,
        list: Number,
        discountPct: Number,
        monthly: Number,
      },
    },

    // Patient only: their physio, and the exercises that physio assigned
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    exercises: {
      type: [assignmentSchema],
      default: undefined, // physios don't get an empty array
      validate: {
        validator: (arr) => !arr || arr.length <= MAX_EXERCISES_PER_PATIENT,
        message: `A patient can have at most ${MAX_EXERCISES_PER_PATIENT} exercises`,
      },
    },
    // (exercises above is a copy of the Program version in effect, see models/Program.js)
    linkedAt: Date,                    // when they joined their current physio
    // Waiting for a physio in their region (data/waitlist.js); gone once they have one
    waitlist: { type: { _id: false, joinedAt: Date, notifiedAt: Date }, default: undefined },
    planSeen: Number,                  // newest program version they opened
    // Breaks set by the physio: [{ from, until|null }] in YYYY-MM-DD
    programPauses: { type: [{ _id: false, from: String, until: { type: String, default: null }, at: Date }], default: undefined },
    // The patient's own display choices and private goal
    care: {
      goal: { type: String, maxlength: 200 },     // their own words; never sent to the physio
      hideProgress: Boolean,
      quiet: Boolean,                             // no celebrations
      tone: { type: String, enum: ['minimal', 'encouraging'] },
      milestones: { type: [String], default: undefined }, // each is given once
    },

    // Reminders, patients and physios (data/reminders.js)
    reminders: {
      push: Boolean,                              // may be sent to their devices
      routine: Boolean, replies: Boolean, recap: Boolean, digest: Boolean, followUp: Boolean,
      time: String,                               // HH:MM, local
      timeZone: String,
      quietFrom: String, quietTo: String,         // HH:MM; no notifications in between
      snoozeUntil: Date,
      pausedUntil: String,                        // YYYY-MM-DD, that day included
      asked: Boolean,                             // answered the offer: never ask again by itself
    },
  },
  { timestamps: true },
)

// The reminder job looks for people with something switched on
userSchema.index({ 'reminders.push': 1 }, { sparse: true })

// Never send the password hash (or Mongo's internal __v) to the browser
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash
    delete ret.resetTokenHash
    delete ret.resetTokenExpires
    delete ret.passwordChangedAt
    delete ret.emailTokenHash
    delete ret.emailTokenExpires
    delete ret.__v
    return ret
  },
})

export default mongoose.model('User', userSchema)
