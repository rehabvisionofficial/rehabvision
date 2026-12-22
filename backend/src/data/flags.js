// =============================================================================
// flags.js — which of a physio's patients "need attention" this week
// (GET /api/physio/flags). The database adds up each patient's week in one
// query (weeklyStatsPipeline); flagPatients applies the rules. The website
// rebuilds the same reasons in every language (PhysioHome.jsx flagReasons).
//
// A patient is flagged if, in the last 7 days:
//   - fewer than 50% of their reps reached the target, or
//   - their sessions had no completed reps, or
//   - they rated pain 7/10 or more, or reported an incident.
// How many sessions to expect depends on each patient's schedule, so missing ones are
// on the review list instead (shared/review.js). This list is for older app versions.
// Worst first: incidents, then highest pain, then lowest share of good reps.
// =============================================================================

export const FLAG_DAYS = 7
export const MIN_QUALITY = 0.5
export const HIGH_PAIN = 7

// One row per patient who exercised since `since`: sessions, reps, last seen,
// highest pain and the incidents they reported (oldest first).
export const weeklyStatsPipeline = (patientIds, since) => [
  { $match: { patient: { $in: patientIds }, performedAt: { $gte: since } } },
  { $sort: { performedAt: 1 } },
  {
    $group: {
      _id: '$patient',
      sessions: { $sum: 1 },
      total: { $sum: { $ifNull: ['$totalReps', 0] } },
      good: { $sum: { $ifNull: ['$goodReps', 0] } },
      lastSeen: { $max: '$performedAt' },
      maxPain: { $max: { $ifNull: ['$painScore', 0] } },
      incidents: { $push: '$incident' },
    },
  },
]

// patients: [{ _id, name }]; stats: rows from weeklyStatsPipeline
export function flagPatients(patients, stats) {
  const byPatient = new Map(stats.map((s) => [String(s._id), s]))
  const flagged = []
  for (const p of patients) {
    const s = byPatient.get(String(p._id))
    const sessions = s?.sessions ?? 0
    const total = s?.total ?? 0
    const good = s?.good ?? 0
    const quality = total > 0 ? good / total : 0
    const maxPain = s?.maxPain ?? 0
    const incidents = (s?.incidents ?? []).filter(Boolean)

    const reasons = []
    if (total > 0 && quality < MIN_QUALITY) reasons.push(`only ${Math.round(quality * 100)}% of reps reached the target`)
    if (sessions > 0 && total === 0) reasons.push('sessions had no completed reps')
    if (maxPain >= HIGH_PAIN) reasons.push(`pain rated ${maxPain}/10`)
    if (incidents.length) reasons.push(`reported: ${incidents.join(' | ')}`)

    if (reasons.length) {
      flagged.push({ patientId: p._id, name: p.name, sessions, total, good, quality, lastSeen: s?.lastSeen ?? null, maxPain, incidents, reasons })
    }
  }
  // Safety first: incidents and high pain, then lowest quality
  return flagged.sort((a, b) => (b.incidents.length > 0) - (a.incidents.length > 0) || b.maxPain - a.maxPain || a.quality - b.quality)
}
