// =============================================================================
// skeleton.js — how the tracked body is drawn over the camera picture. Used by
// BOTH the public demo (LiveDemo) and the patient's coach (ExerciseCoach), so the
// same movement always looks the same.
//   - the whole tracked body is green
//   - the limb the exercise is measured from is blue, thicker, with a ring around
//     the working joint (so it does not depend on seeing colours)
//   - blue says WHERE we measure, never "right" or "wrong"
// The working limb comes from the exercise and its anatomical side (angles.js),
// never from the picture. An unknown exercise is simply all green.
// This only draws: it does not touch angles, confidence rules or counting.
// =============================================================================

import { landmarksFor, visibleEnough } from './angles.js'

export const SKELETON = {
  body: '#4ADE80',                     // the coach's green
  active: '#2563EB',                   // the working limb (the "info" blue in tailwind.config.cjs)
  bodyEdge: 'rgb(11 34 57 / 0.55)',    // dark edge: keeps green readable on a light wall
  activeEdge: '#FFFFFF',               // white edge: keeps blue readable on dark clothes and next to green
}

// Sizes for a picture whose shorter side is 480 pixels; larger pictures scale up
const SIZE = { bodyLine: 3, bodyDot: 3.5, activeLine: 6, activeDot: 5.5, joint: 8, ring: 13, bodyEdge: 1.25, activeEdge: 2 }

const lines = (...ids) => ids.slice(1).map((end, i) => [ids[i], end])

// Measured points (angles.js) -> the lines between them, and the joint that bends.
// Not always "each point to the next": hip abduction also uses the other hip as a
// reference, and a line from the knee to it would be a bone nobody has.
function chainOf(ids) {
  if (ids.length === 13) { // the hand model: wrist, then three joints of each finger
    return { lines: [0, 3, 6, 9].flatMap((f) => lines(ids[0], ids[f + 1], ids[f + 2], ids[f + 3])), joints: [] }
  }
  if (ids.length === 4 && ids[0] >= 25) { // ankle: knee, ankle, heel, toe
    const [knee, ankle, heel, toe] = ids
    return { lines: [[knee, ankle], [ankle, heel], [heel, toe], [ankle, toe]], joints: [ankle] }
  }
  if (ids.length === 4) return { lines: lines(...ids.slice(0, 3)), joints: [ids[1]] } // hip abduction
  if (ids.length === 2) return { lines: lines(...ids), joints: [ids[0]] }             // heel raise
  return { lines: lines(...ids), joints: [ids[1]] }
}

// The working limb: { lines: [[from, to]], joints, points }. side: 'left', 'right' or 'both'.
export function activeChain(exerciseId, side) {
  return chainFor((side === 'both' ? ['left', 'right'] : [side]).map((s) => landmarksFor(exerciseId, s)).filter(Boolean))
}
// The same for any set of joints: lists of point ids, one for each joint (reps/group.js jointPoints)
export function chainFor(lists) {
  const chains = lists.map(chainOf)
  const all = { lines: chains.flatMap((c) => c.lines), joints: chains.flatMap((c) => c.joints) }
  return { ...all, points: [...new Set(all.lines.flat())] }
}

const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`)

// What to draw for one frame, in order (green first, blue on top). Pure, so both
// screens can be compared number by number.
//   connections -> MediaPipe's list for the model, [{ start, end }]
//   scored      -> the model says how visible each point is (the hand model doesn't)
// A point the model isn't sure of is left out, together with its lines.
export function skeletonPlan(points, chain, connections, { width, height, scored = true }) {
  if (!points?.length) return []
  const k = Math.min(width, height) / 480
  const shown = (i) => Boolean(points[i]) && (!scored || visibleEnough(points, [i]))
  const at = (i) => ({ x: points[i].x * width, y: points[i].y * height })
  const isActive = new Set(chain.lines.map(([a, b]) => key(a, b)))
  const line = (a, b, role) => {
    const on = role === 'active'
    return { type: 'line', role, ids: [a, b], from: at(a), to: at(b), color: on ? SKELETON.active : SKELETON.body, width: (on ? SIZE.activeLine : SIZE.bodyLine) * k,
      edge: on ? SKELETON.activeEdge : SKELETON.bodyEdge, edgeWidth: (on ? SIZE.activeEdge : SIZE.bodyEdge) * k }
  }
  const dot = (i, role) => {
    const on = role !== 'body'
    const radius = role === 'joint' ? SIZE.joint : on ? SIZE.activeDot : SIZE.bodyDot
    return { type: 'dot', role, ids: [i], at: at(i), color: on ? SKELETON.active : SKELETON.body, radius: radius * k,
      edge: on ? SKELETON.activeEdge : SKELETON.bodyEdge, edgeWidth: (on ? SIZE.activeEdge : SIZE.bodyEdge) * k, ring: role === 'joint' ? SIZE.ring * k : 0 }
  }
  const both = ([a, b]) => shown(a) && shown(b)
  const active = new Set(chain.points)
  const joints = new Set(chain.joints)
  return [
    ...connections.map((c) => [c.start, c.end]).filter((l) => both(l) && !isActive.has(key(...l))).map(([a, b]) => line(a, b, 'body')),
    ...points.map((_, i) => i).filter((i) => shown(i) && !active.has(i)).map((i) => dot(i, 'body')),
    ...chain.lines.filter(both).map(([a, b]) => line(a, b, 'active')),
    ...chain.points.filter((i) => shown(i) && !joints.has(i)).map((i) => dot(i, 'active')),
    ...chain.joints.filter(shown).map((i) => dot(i, 'joint')),
  ]
}

// Draws a plan on a canvas the size of the camera picture. The page mirrors picture
// and canvas together, so nothing is mirrored here.
export function drawSkeleton(ctx, plan) {
  ctx.save()
  ctx.lineCap = 'round'
  const stroke = (o, color, width) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(o.from.x, o.from.y)
    ctx.lineTo(o.to.x, o.to.y)
    ctx.stroke()
  }
  const disc = (o, color, radius) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(o.at.x, o.at.y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  const circle = (o, color, width) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(o.at.x, o.at.y, o.ring, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (const role of ['body', 'active']) { // edges first, so an edge never crosses a line of the same limb
    const own = plan.filter((o) => (o.role === 'body') === (role === 'body'))
    for (const o of own) if (o.type === 'line') stroke(o, o.edge, o.width + 2 * o.edgeWidth)
    for (const o of own) if (o.type === 'line') stroke(o, o.color, o.width)
    for (const o of own) {
      if (o.type !== 'dot') continue
      disc(o, o.edge, o.radius + o.edgeWidth)
      disc(o, o.color, o.radius)
      if (o.ring) { circle(o, o.edge, 3.5 * o.edgeWidth); circle(o, o.color, 1.75 * o.edgeWidth) }
    }
  }
  ctx.restore()
}
