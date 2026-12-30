// =============================================================================
// config.js — every number the repetition recognition uses, in one place.
// These are ENGINEERING starting values, chosen with made-up movements. They are not
// clinical limits: a physiotherapist should review them.
//
// Progress: 0 = the plan's start angle, 1 = the plan's target angle. It works the same
// whether the angle grows (arm raise) or shrinks (knee extension).
// =============================================================================

export const DEFAULTS = {
  mode: 'cycle',        // cycle: there and back | oneWay: there | isometric: hold only
  // --- positions ---
  startTol: null,       // degrees around the start that still count as "at the start"; null = from the range
  minRom: 0.5,          // this share of the way must be covered, else it is an incomplete attempt
  reach: 0.8,           // from here on the target counts as reached (as in saved results until now)
  stages: null,         // [{ at: 0.5, holdMs: 1000 }, …]: positions to pass in this order
  // --- time (ms) ---
  startMs: 250,         // the start position must be seen this long before the first repetition
  settleMs: 80,         // and this long at the end of each one
  minLegMs: 200,        // the way there, and the way back, cannot be quicker than this (pauses not included)
  minRepMs: 600,
  maxRepMs: 60000,
  holdMs: 0,            // 0 = no hold is asked for
  holdDipMs: 300,       // a tremble out of the hold zone this short does not end the hold
  // --- movement ---
  maxSpeed: 400,        // degrees a second; more than half of the way faster than this is a jerk
  tremor: 8,            // degrees of shaking to and fro that is not a change of direction
  minEfficiency: 0.45,  // direct way / real way. Only used together with maxReversals
  maxReversals: 2,
  maxPumps: 0,          // times the limb may go up again from the middle of the way without returning to the start
  // --- camera ---
  bridgeMs: 350,        // sight lost this briefly changes nothing
  maxGapMs: 1500,       // lost for longer: the attempt cannot be verified
  maxHidden: 0.5,       // share of the way that may happen unseen
  // --- other body parts ---
  compensation: 'note', // note: big deviations are noted | reject: do not count them | ignore
  countDeviations: true, // a complete repetition with a deviation still counts
}

// strictness: a physiotherapist's single switch over several of the numbers above
const STRICTNESS = {
  lenient: { minRom: 0.4, minLegMs: 170, minRepMs: 500, tremor: 13, minEfficiency: 0.35, maxReversals: 4, maxPumps: 2 },
  standard: {},
  strict: { minRom: 0.7, minLegMs: 300, minRepMs: 900, minEfficiency: 0.55, maxReversals: 1, compensation: 'reject' },
}

// Other joints, per kind of exercise. Change during ONE repetition, in degrees.
//   note = a deviation worth noting, no = this is another movement, need = must move this much too.
// Only what the camera sees is judged; a hidden joint is "not observable", never "wrong".
// shift: how far the body may travel sideways in the picture, in trunk lengths (walking away).
// rest: what the camera may still read when the joint is at rest at 0. A straight hip reads 5 to 17 degrees, because the
// shoulders are wider than the hips; without this a plan that starts at 0 would never see the start position.
// over: this many degrees past the target it is something else (sitting down instead of a small squat).
// In degrees, not as a share of the way: 22 degrees too deep is a deep squat, however small the plan is.
const JOINTS = {
  elbow: { maxSpeed: 450, others: { shoulder: { note: 30, no: 55 }, trunk: { note: 15, no: 40 } } },
  shoulder: { maxSpeed: 350, others: { elbow: { note: 40, no: 80 }, trunk: { note: 15, no: 40 } } },
  hip: { maxSpeed: 350, rest: 18, others: { trunk: { note: 20, no: 45 } } },
  hipOut: { maxSpeed: 300, others: { trunk: { note: 15, no: 40 }, knee: { note: 40 } } },
  knee: { maxSpeed: 400, others: { hip: { note: 30, no: 55 }, trunk: { note: 20, no: 45 } } },
  squat: { maxSpeed: 350, over: 38, others: { hip: { need: 15 }, otherKnee: { need: 15 }, trunk: { note: 45 } } },
  stand: { maxSpeed: 350, shift: 1.6, others: { hip: { need: 25 }, otherKnee: { need: 20 } } },
  bridge: { maxSpeed: 250, others: { knee: { note: 35 } } },
  push: { maxSpeed: 350, others: {} },
  ankle: { maxSpeed: 250, others: { knee: { note: 30, no: 60 } } },
  small: { maxSpeed: 500, others: {} },
  any: { maxSpeed: 450, shift: 1.6, others: {} },
}
const KIND = {
  seated_elbow_flexion: 'elbow', standing_bicep_curl: 'elbow', wall_push_up: 'push',
  standing_shoulder_forward_flexion: 'shoulder', standing_shoulder_abduction: 'shoulder', standing_shoulder_scaption: 'shoulder',
  standing_shoulder_extension: 'shoulder', seated_shoulder_flexion: 'shoulder', supine_shoulder_flexion: 'shoulder',
  standing_hip_flexion: 'hip', supine_straight_leg_raise: 'hip', standing_hip_extension: 'hip', seated_marching: 'hip',
  standing_hip_abduction: 'hipOut', side_lying_hip_abduction: 'hipOut', glute_bridge: 'bridge',
  seated_knee_extension: 'knee', standing_knee_flexion: 'knee', prone_knee_flexion: 'knee', short_arc_quad: 'knee',
  supine_heel_slide: 'any', mini_squat: 'squat', wall_squat: 'squat', sit_to_stand: 'stand',
}
// An exercise a physiotherapist made can be anything built from one joint (a knee bend may be
// a squat), so its other joints are only judged when its recording shows that they stay still.
const CUSTOM = {
  elbow_flexion: 'elbow', shoulder_elevation: 'shoulder', hip_flexion_extension: 'hip', hip_abduction: 'hipOut', knee_flexion: 'knee',
  ankle_dorsiflexion: 'ankle', ankle_plantarflexion: 'ankle', heel_raise: 'ankle', wrist_flexion_extension: 'small', finger_flexion: 'small',
}
const POSE_KEY = { shoulder: ['Shoulder', 'ShoulderAbd'], elbow: ['Elbow'], hip: ['Hip', 'HipAbd'], knee: ['Knee'] }

// recording: the saved positions of a physio-made exercise ({ frames: [pose, …] }; older ones { start, end })
export function kindFor(exerciseId, { movement, recording } = {}) {
  if (KIND[exerciseId]) return JOINTS[KIND[exerciseId]]
  const kind = JOINTS[CUSTOM[movement] ?? 'any'], frames = recording?.frames ?? [recording?.start, recording?.end].filter(Boolean)
  if (frames.length < 2) return { ...kind, shift: 1.6, others: {} } // no recording: judge the measured joint only
  const moved = (keys) => Math.max(...keys.flatMap((k) => ['r', 'l'].map((s) => { const v = frames.map((f) => f[k === 'trunk' ? k : s + k] ?? 0); return Math.max(...v) - Math.min(...v) })))
  const others = Object.fromEntries(Object.entries(kind.others).filter(([joint]) => moved(joint === 'trunk' ? ['trunk'] : POSE_KEY[joint]) <= 10)) // it moves in the recording: it belongs to the exercise
  return { ...kind, shift: 1.6, others }
}
const inside = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined)

// What a physiotherapist may set for one patient (shared/program.js checks it). Blank = the
// values above. Nothing here changes the target.
export function fromSettings(s) {
  const out = { ...(STRICTNESS[s?.strictness] ?? {}) }, put = (k, v) => { if (v !== undefined) out[k] = v }
  if (!s) return out
  put('minRom', inside(s.minRomPct / 100, 0.2, 1))
  put('startTol', inside(s.startTolerance, 2, 45))
  put('holdMs', inside(s.holdSec * 1000, 0, 60000))
  put('maxSpeed', inside(s.maxSpeed, 30, 900))
  put('tremor', inside(s.tremor, 2, 30))
  put('maxGapMs', inside(s.maxGapSec * 1000, 350, 3000))
  if (['note', 'reject', 'ignore'].includes(s.compensation)) out.compensation = s.compensation
  return out
}

// plan: the assignment (exerciseId, startAngle, targetAngle, recognition?). Anything else given overrides, for tests
// tempo: { out, back } ms of the recording. A quick exercise (jumping jacks) may be done as quickly as it was
// shown, and somewhat quicker. It never makes a limit stricter, and a speed the physiotherapist set stays.
export function configFor(plan, { movement, recording, tempo, ...extra } = {}) {
  const kind = kindFor(plan.exerciseId, { movement, recording })
  const c = { ...DEFAULTS, maxSpeed: kind.maxSpeed, shift: kind.shift ?? 0.9, over: kind.over, others: kind.others, ...fromSettings(plan.recognition), ...extra }
  c.range = Math.abs(plan.targetAngle - plan.startAngle) || 1
  if (tempo) {
    const leg = Math.min(tempo.out, tempo.back)
    c.minLegMs = Math.max(110, Math.min(c.minLegMs, leg * 0.45)); c.minRepMs = Math.max(300, Math.min(c.minRepMs, (tempo.out + tempo.back) * 0.5))
    if (plan.recognition?.maxSpeed == null) c.maxSpeed = Math.min(1000, Math.max(c.maxSpeed, (2.6 * 1000 * c.range) / Math.max(1, leg)))
  }
  // At least 7 degrees, because the camera itself wavers by a few; at most a third of the way
  c.zone = c.startTol == null ? Math.min(kind.rest ? 0.45 : 0.35, Math.max(0.22, (kind.rest && Math.min(plan.startAngle, plan.targetAngle) === plan.startAngle ? Math.max(7, kind.rest - plan.startAngle) : 7) / c.range)) : Math.min(0.45, c.startTol / c.range)
  c.leave = c.zone + Math.min(0.1, Math.max(0.05, 4 / c.range)) // the gap between "back" and "left": no flicker in between
  c.minRom = Math.max(c.minRom, c.leave + 0.05)
  return c
}
