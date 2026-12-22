// =============================================================================
// User.js — patients and physiotherapists are both "users", with a role.
//
//   physio  -> has a publicId (e.g. "PT-7K3Q9X") they share with patients
//   patient -> can link to one physio (by that publicId) and receives up to
//              3 exercises the physio assigns
// =============================================================================

import mongoose from 'mongoose'
import { MAX_EXERCISES_PER_PATIENT } from '../data/exercises.js'

// One exercise the physio prescribed for a patient. All angles are in degrees,
// using the clinical convention from the exercise catalog (0° = neutral,
// e.g. a straight knee).
const assignmentSchema = new mongoose.Schema(
  {
    exerciseId: { type: String, required: true },          // id from the catalog JSON
    side: { type: String, enum: ['left', 'right'], required: true },
    startAngle: { type: Number, required: true, min: 0, max: 180 },   // resting position
    targetAngle: { type: Number, required: true, min: 0, max: 180 },  // goal of each rep
    permittedMin: { type: Number, required: true, min: 0, max: 180 }, // safe range, low end
    permittedMax: { type: Number, required: true, min: 0, max: 180 }, // safe range, high end
    reps: { type: Number, required: true, min: 1, max: 100 },         // repetitions prescribed
    stopCriteria: { type: String, required: true, maxlength: 500 },   // when to stop (pain etc.)
    clinicalClearance: { type: Boolean, required: true },             // physio confirmed it's safe
    // Optional (missing on plans made before programs had versions):
    sets: { type: Number, min: 1, max: 10, default: undefined },      // reps are per set; missing = 1 set
    restSeconds: { type: Number, min: 0, max: 600, default: undefined },
    note: { type: String, maxlength: 500, default: undefined },       // for this patient, shown with the exercise
    name: { type: String, maxlength: 120, default: undefined },       // name when it was assigned
    // Physio-made exercises: the text as published, so later edits don't change a plan silently
    instructions: { type: Object, default: undefined },               // { lang, setup, steps, camera, equipment, holdSeconds }
  },
  { _id: true, timestamps: true },
)

// The plan around the exercises: its version, days and pauses. Missing on older
// plans, which stay "assigned exercises" with no days. Every published version
// is also kept in ProgramVersion, so past sessions keep their meaning.
const programSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    publishedAt: Date,
    effectiveFrom: String,            // "YYYY-MM-DD" in timeZone
    timeZone: String,                 // the days are counted in this zone (data/schedule.js)
    schedule: { type: Object, default: undefined },
    pauses: { type: [{ _id: false, from: String, until: String }], default: undefined },
    allowSelfReport: Boolean,         // may be logged without the camera
    message: { type: String, maxlength: 500 }, // what changed, shown to the patient
  },
  { _id: false },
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
      approvedPct: Number,   // aid % on top of the regional discount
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
      freeMonths: Number,    // referral / pilot credits, applied by a reviewer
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
    program: { type: programSchema, default: undefined },
  },
  { timestamps: true },
)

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
