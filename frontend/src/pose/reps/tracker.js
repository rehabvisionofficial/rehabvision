// =============================================================================
// tracker.js — from the body points of one picture to the recognition engine:
//   believable picture? (body.js) -> the app's own angle (angles.js, unchanged) -> engine.js
// and tips.js picks the one sentence worth showing. Used by the coach, the public demo,
// the benchmark and the tests, so all of them count in exactly the same way.
//
//   one joint             oneJoint()   as it always was
//   both sides, or more   together()   all joints as one movement (group.js)
//   right and left        inTurns()    each side counts for itself; one repetition = both sides once
// =============================================================================

import { EXERCISES, landmarksFor, measureAngle, modelFor, visibleEnough } from '../angles.js'
import { makeBody } from './body.js'
import { configFor } from './config.js'
import { makeRecognizer } from './engine.js'
import { groupsOf, joinTurns, makeGroup, rulesFor } from './group.js'
import { makeTips } from './tips.js'

export function makeTracker(plan, options = {}) {
  const groups = EXERCISES[plan.exerciseId] ? groupsOf(plan) : []
  if (groups.length === 2) return inTurns(plan, groups, options)
  if (groups[0]?.joints.length > 1) return together(plan, groups[0], options)
  return oneJoint(plan, options)
}

// tempo: how quickly the recording itself was done. It only ever allows quicker repetitions
const about = (ex) => ({ movement: ex?.movement, recording: ex?.recording, tempo: ex?.tempo })

function oneJoint(plan, options) {
  const { exerciseId, side } = plan, ex = EXERCISES[exerciseId], points = landmarksFor(exerciseId, side), hand = modelFor(exerciseId) === 'hand'
  const engine = makeRecognizer(plan, { ...about(ex), ...options })
  const body = hand ? null : makeBody({ side, points }), otherSide = side === 'left' ? 'right' : 'left', otherPoints = landmarksFor(exerciseId, otherSide)
  const tips = makeTips(engine.config)
  const bothMove = Boolean(engine.config.others.otherKnee) || hand
  let was = null // the other limb's progress lately

  // image, world: the 33 (or 21) points of one picture, or null when nobody was found
  function frame({ t, image, world, width, height }) {
    let result, other = null
    const found = image && world, here = found && body ? body.observe({ t, image, world, width, height }) : { ok: Boolean(found), others: {} }
    if (here.changed) result = engine.step({ t, angle: null, changed: here.changed })
    else if (!here.ok || !(hand || visibleEnough(image, points))) result = engine.step({ t, angle: null, why: found ? here.why ?? 'hidden' : 'nobody' })
    else {
      const picture = { points: image, width, height }
      const conf = hand ? 1 : points.reduce((sum, i) => sum + image[i].visibility, 0) / points.length
      result = engine.step({ t, angle: measureAngle(exerciseId, side, world, picture), others: here.others, at: here.at, conf })
      if (!bothMove && visibleEnough(image, otherPoints)) {
        const a = measureAngle(exerciseId, otherSide, world, picture)
        if (a != null) { was = was == null ? a : was + 0.2 * (a - was); other = (was - plan.startAngle) / (plan.targetAngle - plan.startAngle) }
      }
    }
    return { ...result, tip: tips.next(result, other) }
  }
  return { frame, config: engine.config }
}

// One group of joints with its own engine. step() has no tip yet
function counter(plan, group, options) {
  const given = { ...about(EXERCISES[plan.exerciseId]), ...options }
  const joints = makeGroup(plan, group), { minRom } = configFor(plan, given)
  const engine = makeRecognizer(plan, { ...given, others: rulesFor(plan, group, { ...given, minRom }) })
  const body = makeBody({ side: joints.side, points: joints.points })
  function step({ t, image, world, width, height }) {
    const found = image && world, here = found ? body.observe({ t, image, world, width, height }) : { ok: false, others: {} }
    if (here.changed) { joints.reset(); return engine.step({ t, angle: null, changed: here.changed }) }
    if (!here.ok) return engine.step({ t, angle: null, why: found ? here.why ?? 'hidden' : 'nobody' })
    const now = joints.read({ t, image, world, width, height })
    const r = engine.step({ t, angle: now.angle, others: { ...here.others, ...now.others }, at: here.at, conf: now.conf, why: now.angle == null ? 'hidden' : null })
    if (!r.completed) return r
    return { ...r, completed: joints.result(r.attempt.from, r.attempt.to, engine.config.reach) ?? r.completed }
  }
  return { step, config: engine.config, side: group.side }
}

function together(plan, group, options) {
  const one = counter(plan, group, options), tips = makeTips(one.config, { whole: true })
  return { frame: (f) => { const r = one.step(f); return { ...r, tip: tips.next(r, null) } }, config: one.config }
}

function inTurns(plan, groups, options) {
  const sides = groups.map((g) => counter(plan, g, options)), tips = makeTips(sides[0].config, { whole: true })
  let waiting = null, reps = 0, again = 0 // waiting: the side that is done and waits for the other
  function frame(f) {
    const all = sides.map((s) => ({ side: s.side, r: s.step(f) }))
    let completed = null
    for (const { side, r } of all) {
      if (!r.completed) continue
      if (waiting && waiting.side !== side) { reps += 1; completed = joinTurns(waiting, { side, done: r.completed }); waiting = null }
      else { if (waiting) again = f.t + 3000; waiting = { side, done: r.completed } } // the same side twice: the newer one waits
    }
    if (completed) again = 0
    // What is shown is the side where something happens
    const main = all.find((x) => x.r.attempt) ?? all.find((x) => !['ready', 'waiting'].includes(x.r.state)) ?? all[0]
    const tip = tips.next(main.r, null)
    return { ...main.r, reps, completed, side: main.side, next: waiting ? (waiting.side === 'right' ? 'left' : 'right') : null, tip: again > f.t && !tip ? 'nextSide' : tip }
  }
  return { frame, config: sides[0].config }
}
