// =============================================================================
// siteLogic.js — the public website's plain logic, no React: the sample
// workspace's data and flags, the sample session's movement, links for
// sharing and for the pilot email, and which plan fits how many patients.
// Everything here is made up or worked out on the spot: no API calls, no storage.
// =============================================================================

import { PLANS } from '../../billing/pricing.js'
import { makeRepCounter } from '../../pose/angles.js'

export const SITE_URL = 'https://www.rehabvision.org'
export const SHARE_URL = `${SITE_URL}/for-physiotherapists`

// ---- Sample workspace ---------------------------------------------------------
// peaks: the furthest angle of each repetition. The app accepts 80% of the way as
// "reached"; these samples stay clear of that grey zone so the charts explain themselves.
const session = (daysAgo, start, target, planned, peaks, painScore = null, note = null) => ({
  daysAgo, painScore, note, peaks,
  plan: { startAngle: start, targetAngle: target, reps: planned },
  reps: peaks.map((peakAngle) => ({ peakAngle, reachedTarget: Math.abs(peakAngle - start) >= 0.8 * Math.abs(target - start) })),
})

export const SAMPLE_PATIENTS = [
  {
    id: 'maya', name: 'Maya H.', stop: 'stopKnee',
    plan: { exerciseId: 'supine_heel_slide', side: 'right', startAngle: 15, targetAngle: 90, permittedMin: 0, permittedMax: 90, reps: 10 },
    sessions: [
      session(1, 15, 90, 10, [90, 91, 90, 90, 92, 91, 90, 92, 91, 90], 1),
      session(3, 15, 80, 10, [80, 82, 85, 83, 86, 84, 87, 85, 86, 88], 2),
      session(5, 15, 70, 10, [70, 74, 78, 76, 79, 80, 77, 81, 80, 82], 3),
    ],
  },
  {
    id: 'karim', name: 'Karim A.', stop: 'stopShoulder',
    plan: { exerciseId: 'standing_shoulder_abduction', side: 'left', startAngle: 10, targetAngle: 90, permittedMin: 0, permittedMax: 90, reps: 10 },
    sessions: [
      session(1, 10, 90, 10, [90, 73, 66, 64, 58, 55], 7, 'karimNote'),
      session(4, 10, 90, 10, [72, 90, 70, 68, 71, 66, 64, 62], 5),
      session(6, 10, 90, 10, [70, 90, 91, 69, 65, 67, 66, 63, 60, 61], 4),
    ],
  },
  {
    id: 'nour', name: 'Nour S.', stop: 'stopElbow',
    plan: { exerciseId: 'seated_elbow_flexion', side: 'right', startAngle: 20, targetAngle: 130, permittedMin: 0, permittedMax: 130, reps: 12 },
    sessions: [
      session(0, 20, 130, 12, [130, 131, 130, 130, 132, 130, 131, 130, 131, 132, 130, 131], 0),
      session(2, 20, 120, 12, [120, 121, 123, 122, 124, 126, 125, 124, 126, 127, 125, 126], 1),
      session(4, 20, 110, 12, [110, 114, 117, 115, 119, 120, 118, 121, 120, 122, 119, 121], 1),
    ],
  },
  {
    id: 'jad', name: 'Jad M.', stop: 'stopStand',
    plan: { exerciseId: 'sit_to_stand', side: 'right', startAngle: 90, targetAngle: 15, permittedMin: 0, permittedMax: 100, reps: 8 },
    sessions: [],
  },
]

// Same rules as the app's "To review" list (shared/review.js, for a program without
// set days), on the last 7 days. Returns [string key, argument] pairs.
export function attentionReasons(sessions) {
  const week = sessions.filter((s) => s.daysAgo < 7)
  const reps = week.flatMap((s) => s.reps)
  const quality = reps.length ? reps.filter((r) => r.reachedTarget).length / reps.length : 0
  const pain = Math.max(0, ...week.map((s) => s.painScore ?? 0))
  const out = []
  if (!week.length) out.push(['quiet'])
  if (reps.length && quality < 0.5) out.push(['flagLowQuality', Math.round(quality * 100)])
  if (pain >= 7) out.push(['flagPain', pain])
  return out
}

// Target angles a sample plan may take: inside the safe range and at least 10°
// from the start, as in the real editor
export const targetLimits = ({ startAngle, targetAngle, permittedMin, permittedMax }) => (
  targetAngle >= startAngle ? [startAngle + 10, permittedMax] : [permittedMin, startAngle - 10]
)

// ---- Sample session -------------------------------------------------------------
// A made-up knee angle over time, counted by the app's real repetition counter
export const TOUR_PLAN = { startAngle: 15, targetAngle: 90, reps: 5 }
export const TOUR_FPS = 20
const TOUR_PEAKS = [90, 91, 70, 90, 92]
const TOUR_REST = 10

export function sampleTrace() {
  const count = makeRepCounter({ start: TOUR_PLAN.startAngle, target: TOUR_PLAN.targetAngle })
  const frames = []
  const reps = []
  const push = (angle) => {
    const { reps: total, completed } = count(angle)
    if (completed) reps.push({ peakAngle: completed.peakAngle, reachedTarget: completed.reachedTarget, t: (frames.length * 1000) / TOUR_FPS })
    frames.push({ angle: Math.round(angle), reps: total })
  }
  const rest = () => { for (let i = 0; i < 8; i++) push(TOUR_REST) }
  for (const peak of TOUR_PEAKS) {
    rest()
    for (let i = 0; i <= 44; i++) push(TOUR_REST + ((peak - TOUR_REST) * (1 - Math.cos((i / 44) * 2 * Math.PI))) / 2)
  }
  rest()
  return { frames, reps }
}

// ---- Links ------------------------------------------------------------------------
export const whatsappLink = (message) => `https://wa.me/?text=${encodeURIComponent(`${message.trim()}\n\n${SHARE_URL}`)}`

// rows: [label, value] pairs; empty values are left out
export const pilotMessage = (rows) => rows.filter(([, v]) => v?.trim()).map(([label, v]) => `${label}: ${v.trim()}`).join('\n')
export const mailtoLink = (address, subject, body) =>
  `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`

// An invitation code or link as physios share it (backend/src/data/invites.js):
// 8 letters or digits -> "K7QM-29XH", anything else -> null
export function cleanInvite(text) {
  const s = String(text).trim().split('/').pop().toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : null
}

// ---- Pricing ----------------------------------------------------------------------
export const MAX_PATIENTS = Math.max(...Object.values(PLANS).map((p) => p.maxPatients))
// "12" -> 12; anything that isn't a whole number of patients a plan can hold -> null
export function patientCount(text) {
  const n = Number(String(text).trim() || NaN)
  return Number.isInteger(n) && n >= 1 && n <= MAX_PATIENTS ? n : null
}
export const planFor = (patients) => Object.keys(PLANS).find((k) => patients <= PLANS[k].maxPatients)
export const money = (n) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`)
