// =============================================================================
// motion.js — an exercise as ONE motion of several joints, on one side or both.
// Pure functions; the SAME file is in backend/src/shared and frontend/src/shared.
//
//   assignment.side   'left' | 'right' | 'both'
//   assignment.rhythm only with 'both': 'alternating' = right and left in turns; left out = together.
//                     One repetition is always BOTH sides once.
//   exercise.motion   (physio-made exercises, optional) { rhythm?, joints: [{ movement, side, start, end, how }] }
//     how 'line' = this joint goes there and back in time with the lead joint, and drives the counting
//         'path' = it moves in its own order (a curl before a press): it must take part, nothing more
//     The lead joint is exercise.movement; startAngle and endAngle are ITS angles.
//     side 'both', together:    joints lists both sides
//     side 'both', alternating: joints lists what ONE side does; the other side's turn is the mirror image
//     side 'left' or 'right':   joints lists that side's version (it may use the other side too: right arm
//                               with left leg); on the other side it is the mirror image
//   exercise.motion left out = the lead joint only, as before.
// Joints that only the figure shows (trunk, turning) are in pose.frames, not here.
// =============================================================================

export const SIDES = ['left', 'right', 'both']
export const RHYTHMS = ['together', 'alternating']
export const MAX_JOINTS = 14
export const otherSide = (s) => (s === 'left' ? 'right' : 'left')
export const mirrorJoints = (joints) => joints.map((j) => ({ ...j, side: otherSide(j.side) }))
const same = (a, b) => a.movement === b.movement && a.side === b.side

// What can be done with both sides. A starting list by the developers: a physiotherapist should review it.
const BOTH_LEGS_ANYWAY = ['mini_squat', 'wall_squat', 'sit_to_stand', 'glute_bridge', 'wall_push_up'] // no turns
const IN_TURNS_ONLY = ['standing_hip_flexion', 'standing_hip_extension', 'standing_hip_abduction', 'standing_knee_flexion', 'supine_straight_leg_raise', 'seated_marching'] // one leg must carry, or both at once strains the back
const ONE_SIDE_ONLY = ['side_lying_hip_abduction']
// -> some of 'left', 'right', 'both', 'alternating'
export function sideChoices(exerciseId, movement) {
  if (ONE_SIDE_ONLY.includes(exerciseId) || movement === 'finger_flexion') return ['left', 'right'] // the hand model follows one hand
  if (BOTH_LEGS_ANYWAY.includes(exerciseId)) return ['left', 'right', 'both']
  if (IN_TURNS_ONLY.includes(exerciseId)) return ['left', 'right', 'alternating']
  return ['left', 'right', 'both', 'alternating']
}
export const choiceOf = (a) => (a.side === 'both' && a.rhythm === 'alternating' ? 'alternating' : a.side)
export const fromChoice = (v) => (v === 'alternating' ? { side: 'both', rhythm: 'alternating' } : { side: v, rhythm: undefined })

// Checks exercise.motion. Returns undefined when it is wrong, null when there is none. side: the exercise's own
export function checkMotion(m, { movement, side, isMovement }) {
  if (m === undefined || m === null) return null
  if (typeof m !== 'object' || !Array.isArray(m.joints) || m.joints.length < 1 || m.joints.length > MAX_JOINTS) return undefined
  if (m.rhythm !== undefined && !RHYTHMS.includes(m.rhythm)) return undefined
  const angle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180, joints = []
  for (const j of m.joints) {
    if (!j || !isMovement(j.movement) || j.movement === 'finger_flexion' || !['left', 'right'].includes(j.side) || !angle(j.start) || !angle(j.end) || Math.abs(j.end - j.start) < 10) return undefined
    if (j.how !== undefined && !['line', 'path'].includes(j.how)) return undefined
    if (joints.some((x) => same(x, j))) return undefined
    joints.push({ movement: j.movement, side: j.side, start: Math.round(j.start), end: Math.round(j.end), how: j.how ?? 'line' })
  }
  // The lead joint is always part of it: on both sides when they move together, else on the side it was made for
  const needed = side === 'both' && m.rhythm !== 'alternating' ? ['left', 'right'] : side === 'left' || side === 'right' ? [side] : [null]
  if (!needed.every((s) => joints.some((j) => j.movement === movement && j.how === 'line' && (!s || j.side === s)))) return undefined
  if (m.rhythm === 'alternating' && side !== undefined && side !== 'both') return undefined
  return { ...(m.rhythm === 'alternating' ? { rhythm: 'alternating' } : {}), joints }
}

// The joints to measure for one assignment -> [{ side, joints: [{ movement, side, start, end, how, lead }] }]
// Together or one side: one group. In turns: the right group, then the left. The plan's angles are the lead
// joint's; the other joints keep their recorded way, made smaller (never larger) when the plan is smaller.
export function groupsFor(plan, { movement, side: made, motion } = {}) {
  const lead = (s) => ({ movement: movement ?? null, side: s, start: plan.startAngle, end: plan.targetAngle, how: 'line', lead: true })
  const turns = plan.side === 'both' && plan.rhythm === 'alternating'
  if (!motion) return turns ? ['right', 'left'].map((s) => ({ side: s, joints: [lead(s)] })) : [{ side: plan.side, joints: plan.side === 'both' ? [lead('right'), lead('left')] : [lead(plan.side)] }]

  const joints = motion.joints, whole = made === 'both' && motion.rhythm !== 'alternating'
  const home = made === 'left' || made === 'right' ? made : joints.find((j) => j.movement === movement)?.side ?? 'right'
  const own = (s) => (whole ? joints.filter((j) => j.side === s) : s === home ? joints : mirrorJoints(joints))
  const first = joints.find((j) => j.movement === movement) ?? joints[0]
  const scale = Math.min(1, Math.abs(plan.targetAngle - plan.startAngle) / Math.max(1, Math.abs(first.end - first.start)))
  const finish = (list, s) => {
    const all = list.filter((j, i) => list.findIndex((x) => same(x, j)) === i)
    const isLead = (j) => j.movement === movement && j.how !== 'path' && (s === 'both' || j.side === s || !all.some((x) => x.movement === movement && x.side === s))
    return { side: s, joints: all.map((j) => (isLead(j) ? lead(j.side) : { ...j, end: Math.round(j.start + (j.end - j.start) * scale), lead: false })) }
  }
  if (turns) return ['right', 'left'].map((s) => finish(own(s), s))
  return [finish(plan.side === 'both' ? [...own('right'), ...own('left')] : own(plan.side), plan.side)]
}
