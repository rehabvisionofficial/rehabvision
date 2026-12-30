// =============================================================================
// group.js — several joints seen as ONE movement: both arms, or arms and legs together.
//
// The idea: every joint has a way to go, from its start angle to its end angle. Added up, that is
// the whole way of the movement. In every picture we ask "how much of the whole way is done?".
// A joint with a long way (an arm going up 140 degrees) weighs more than one with a short way
// (a leg going out 20 degrees), because the camera's error of a few degrees matters less there.
// That single number goes into the same engine as before (engine.js), so the rules for pauses,
// lost sight, speed and shaking are the same for a jumping jack and for a knee bend.
//
// One joint must not hide behind another: at the end every joint has to have done its own part
// ("need" in judge.js), else the repetition is not counted and the patient hears "move together".
// =============================================================================

import { EXERCISES, MOVEMENTS, landmarksFor, measureAngle, measureMovement, modelFor, visibleEnough } from '../angles.js'
import { groupsFor } from '../../shared/motion.js'
import { kindFor } from './config.js'
import { makeAngleFilter } from './filter.js'

// The joints of an assignment, with the exercise as it was registered (angles.js)
export const groupsOf = (plan) => groupsFor(plan, { movement: EXERCISES[plan.exerciseId]?.movement, side: EXERCISES[plan.exerciseId]?.side, motion: EXERCISES[plan.exerciseId]?.motion })
export const pointsOf = (plan, j) => (j.lead ? landmarksFor(plan.exerciseId, j.side) : MOVEMENTS[j.movement].ids[j.side])
// The body points of every joint of an assignment, one list each; null for an unknown exercise. lead: only the lead joint
export function jointPoints(plan, { lead = false } = {}) {
  if (!EXERCISES[plan.exerciseId]) return null
  return groupsOf(plan).flatMap((g) => g.joints.filter((j) => j.lead || !lead).map((j) => pointsOf(plan, j)))
}
export const pointsFor = (plan, o) => { const all = jointPoints(plan, o); return all && [...new Set(all.flat())] }
const angleOf = (plan, j, world, picture) => (j.lead ? measureAngle(plan.exerciseId, j.side, world, picture) : measureMovement(j.movement, j.side, world, picture))
const share = (j, a) => (a - j.start) / (j.end - j.start || 1)

// The angle(s) of the lead joint in one picture: { left?, right? }, null where it is not visible
export function leadAngles(plan, groups, image, world, picture) {
  const out = {}, hand = modelFor(plan.exerciseId) === 'hand'
  for (const j of groups.flatMap((g) => g.joints)) if (j.lead) out[j.side] = hand || visibleEnough(image, pointsOf(plan, j)) ? angleOf(plan, j, world, picture) : null
  return out
}
// One number to show. Together: the side that is less far, so nobody is told a target is reached by one arm only.
// In turns: the side that is moving
export function shownAngle(plan, angles, turns) {
  const list = Object.values(angles).filter((a) => a != null); if (!list.length) return null
  const far = (a) => (a - plan.startAngle) / (plan.targetAngle - plan.startAngle || 1)
  return list.reduce((a, b) => ((turns ? far(b) > far(a) : far(b) < far(a)) ? b : a))
}

// What the engine needs to know beyond the lead joint: which joints must take part, and which must stay still
export function rulesFor(plan, group, { movement, recording, minRom }) {
  const kind = kindFor(plan.exerciseId, { movement, recording }), rules = {}, sides = new Set(group.joints.filter((j) => j.lead).map((j) => j.side))
  const used = new Set(group.joints.map((j) => MOVEMENTS[j.movement]?.joint).filter(Boolean)) // belongs to the movement: cannot be a deviation
  for (const [joint, rule] of Object.entries(kind.others)) {
    if (used.has(joint)) continue
    rules[joint] = rule
    if (sides.size > 1 && ['shoulder', 'elbow', 'hip', 'knee'].includes(joint)) rules[`${joint}2`] = rule // the same on the other side
  }
  for (const j of group.joints) {
    const way = Math.abs(j.end - j.start)
    rules[keyOf(j)] = { need: Math.max(6, way * (j.lead ? minRom * 0.9 : minRom * 0.75)), part: true }
  }
  return rules
}
export const keyOf = (j) => `${j.side}:${j.movement ?? 'lead'}`

export function makeGroup(plan, group) {
  const { joints } = group, leads = joints.filter((j) => j.lead), line = joints.filter((j) => j.how !== 'path')
  const filters = new Map(joints.map((j) => [j, makeAngleFilter()])), weight = (j) => Math.abs(j.end - j.start)
  const all = line.reduce((s, j) => s + weight(j), 0)
  let trail = [] // the lead angles lately: [t, { left, right }]

  // -> { angle: the fused one on the lead joint's scale, or null; others: every joint's own angle; conf }
  function read({ t, image, world, width, height }) {
    const picture = { points: image, width, height }, others = {}, own = {}
    let sum = 0, seen = 0, conf = 0, n = 0, lost = false
    for (const j of joints) {
      const points = pointsOf(plan, j), a = visibleEnough(image, points) ? angleOf(plan, j, world, picture) : null
      if (a == null) { others[keyOf(j)] = null; if (j.lead) lost = true; continue }
      const f = filters.get(j).step(t, a)
      others[keyOf(j)] = f.spike ? null : f.angle
      if (j.lead && !f.spike) own[j.side] = f.angle
      conf += points.reduce((s, i) => s + image[i].visibility, 0) / points.length; n += 1
      if (j.how !== 'path') { sum += weight(j) * share(j, a); seen += weight(j) }
    }
    if (Object.keys(own).length) { trail.push([t, own]); while (trail.length > 4000) trail.shift() }
    // Both sides of the lead joint must be visible. Of the others most is enough: the rest is judged at the end
    if (lost || seen < 0.6 * all) return { angle: null, others, conf: 0 }
    return { angle: plan.startAngle + (sum / seen) * (plan.targetAngle - plan.startAngle), others, conf: conf / n }
  }
  const progress = (a) => (a - plan.startAngle) / (plan.targetAngle - plan.startAngle || 1)
  // How far each side really came during one attempt. The side that came less far is the result
  function result(from, to, reach) {
    const sides = {}
    for (const { side } of leads) {
      let best = null; for (const [t, own] of trail) if (t >= from && t <= to && own[side] != null && (best == null || progress(own[side]) > progress(best))) best = own[side]
      if (best != null) sides[side] = Math.round(best)
    }
    trail = trail.filter(([t]) => t >= to)
    const least = Object.values(sides).reduce((a, b) => (a == null || progress(b) < progress(a) ? b : a), null)
    return least == null ? null : { peakAngle: least, peakProgress: progress(least), reachedTarget: progress(least) >= reach, ...(leads.length > 1 ? { sides } : {}) }
  }
  const reset = () => { for (const f of filters.values()) f.reset() }
  return { read, result, reset, side: leads[0].side === 'left' ? 'left' : 'right', points: [...new Set(leads.flatMap((j) => pointsOf(plan, j)))] }
}

// Two results of one repetition done in turns -> one result
export function joinTurns(a, b) {
  const least = a.done.peakProgress <= b.done.peakProgress ? a.done : b.done
  return { peakAngle: least.peakAngle, peakProgress: least.peakProgress, reachedTarget: a.done.reachedTarget && b.done.reachedTarget, sides: { [a.side]: a.done.peakAngle, [b.side]: b.done.peakAngle } }
}
