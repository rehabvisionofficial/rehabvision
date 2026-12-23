// =============================================================================
// business.js — the operator's details and prices, used by the footer and the
// policy pages (in every language). Change them here only.
// =============================================================================

export const BUSINESS = {
  name: 'RehabVision',
  country: 'Lebanon',
  email: 'rehabvisionofficial@gmail.com',
  privacyEmail: 'rehabvisionofficial@gmail.com',
  lastUpdated: '2026-12-23', // date these policies take effect (YYYY-MM-DD)
}

// Monthly price per physiotherapist, by how many active patients they can have
// (business plan slide 4; the app's own numbers live in src/billing/pricing.js).
// Patients never pay.
import { PLANS as PRICED } from '../billing/pricing'
export const PLANS = Object.values(PRICED)

// Policy numbers, so all three languages always say the same thing
export const POLICY = {
  deletionDays: 30,       // account deleted within this many days of a request
  moneyBackDays: 14,      // full refund of a physiotherapist's FIRST payment within this window
  refundRequestDays: 30,  // how long after a charge a refund can be requested
  refundReplyDays: 10,    // business days to answer a refund request
  refundPayDays: 14,      // days to pay an approved refund
  outageHours: 72,        // continuous downtime that earns a pro-rata refund
  latePaymentDays: 7,     // grace before an unpaid account is paused (backend physioStatus.js PAY_GRACE_DAYS)
  verifyDays: 30,         // to get the documents approved (backend physioStatus.js VERIFY_DAYS)
  exploreDays: 7,         // to look around before paying (EXPLORE_DAYS)
  trialDays: 30,          // free days, pilot physios only (TRIAL_DAYS)
  priceNoticeDays: 30,    // notice before a price change
  adultAge: 18,           // under this age, patients need a supervising parent or guardian
  // Featured listing on the Physiotherapists page (backend/src/data/directory.js;
  // the price per day is set by the review team and shown in the app before paying)
  featureDays: '1, 3, 7, 14, 30', // durations a physio can buy
  featureSlots: 10,         // default number of featured physios per region at once (backend data/directory.js DEFAULT_SETTINGS)
  minRatings: 3,            // the average is shown from this many ratings
}

export const mailto = (address) => <a href={`mailto:${address}`}>{address}</a>
