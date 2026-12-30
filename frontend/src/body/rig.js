// =============================================================================
// rig.js — the skeleton of the mannequin: joint angles in, one matrix per bone out.
// Uses the same joint angles as pose/mannequin.js, with the same meaning, so every saved
// exercise plays on it unchanged. Bone lengths are fixed and never scale.
//
// Axes: x = towards the person's LEFT, y = up, z = forward. A bone points along its own −y,
// its +z is the side a joint bends towards (elbow, wrist) or the front (leg).
//
// Angles the saved format does not have yet (EXTRA): they work on screen and in local drafts.
//   <s>ShoulderRot, <s>HipRot = turn around the bone, + = inwards
//   <s>Forearm = 0 palm forward (thumb out), 90 palm to the body, 150 palm back
//   trunkSide = + to the person's left; trunkTwist = + turns to the person's left
//   trunkBend = the back itself curves forward (+) or backward (−), between the pelvis and the chest.
//               `trunk` (saved) is still the lean of the whole upper body from the hips.
// The back curves at three places, a third of the way each: under the waist, in it, and under the chest.
// Not in this body: moving the head on its own, single fingers, bending the wrist sideways, rolling the foot.
// =============================================================================

import { Matrix4, Vector3 } from 'three'
import { LIMITS as SAVED, POSE_KEYS } from '../pose/mannequin.js'

export const EXTRA = ['rShoulderRot', 'lShoulderRot', 'rForearm', 'lForearm', 'rHipRot', 'lHipRot', 'trunkBend', 'trunkSide', 'trunkTwist']
export const KEYS = [...POSE_KEYS, ...EXTRA]
// What the editor lets you set: roughly what a body can do. Not clinical limits.
export const LIMITS = { ...SAVED, ShoulderRot: [-90, 90], Forearm: [0, 150], HipRot: [-45, 45], trunkBend: [-30, 80], trunkSide: [-35, 35], trunkTwist: [-45, 45] }
export const limitOf = (key) => LIMITS[key.startsWith('trunk') ? key : key.slice(1)]

// Lengths, for a figure 368 high (1 is about half a centimetre), measured on the reference sheet.
// low, mid, high: where the back bends. Keep equal to LEN in scripts/figure/build-figure.py.
export const LEN = { upper: 53.5, fore: 55.5, thigh: 77, shin: 82, hipX: 19, shoulderX: 46, shoulderY: 105.5, low: 33, mid: 46, high: 60, neck: 121, head: 131, sole: 26, toe: 46, heel: 12 }

const ARM = ['upper', 'upperTurn', 'fore', 'foreTurn', 'hand', 'fingers', 'tips', 'thumb'], LEG = ['thigh', 'thighTurn', 'shin', 'foot']
export const BONES = ['pelvis', 'waist', 'waistTop', 'chest', 'neck', 'head', ...['r', 'l'].flatMap((s) => [...ARM, ...LEG].map((b) => s + b))]
export const BIND = { rShoulderAbd: 90, lShoulderAbd: 90 } // the pose the figure was modelled in: arms out to the side
const rad = (d) => (d * Math.PI) / 180
const turn = (axis, d) => new Matrix4()[`makeRotation${axis}`](rad(d))
const at = (x, y, z) => new Matrix4().makeTranslation(x, y, z)
const chain = (...m) => m.reduce((a, b) => a.multiply(b), new Matrix4())
// A limb out to the side by a and forward by f (as in pose/body3d.js), with the bending side in front
function limb(a, f, sign) {
  const A = rad(a), F = rad(f)
  const y = new Vector3(-sign * Math.sin(A) * Math.cos(F), Math.cos(A) * Math.cos(F), -Math.sin(F))
  const z = new Vector3(-sign * Math.sin(A) * Math.sin(F), Math.cos(A) * Math.sin(F), Math.cos(F))
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z)
}

// bones: { name: Matrix4 }. floor: how far the figure was moved up so that it stands on y = 0
export function rig(pose, { ground = true } = {}) {
  const p = (k) => { const [lo, hi] = limitOf(k); return Math.min(hi, Math.max(lo, pose[k] ?? 0)) }
  const m = {}
  m.pelvis = turn('X', p('trunk')) // the saved format measures the hips from the trunk, so a lean turns the legs too
  // the back: each bend turns everything above it by its share, so the shares add up to the angle that is set
  const bend = (from, y, k) => chain(from, at(0, y, 0), turn('Y', p('trunkTwist') * k), turn('Z', -p('trunkSide') * k), turn('X', p('trunkBend') * k), at(0, -y, 0))
  m.waist = bend(m.pelvis, LEN.low, 0.32); m.waistTop = bend(m.waist, LEN.mid, 0.36); m.chest = bend(m.waistTop, LEN.high, 0.32)
  const nod = (from, y) => chain(from, at(0, y, 0), turn('X', p('trunkBend') * 0.12), at(0, -y, 0)) // the neck carries the curve on a little
  m.neck = nod(m.chest, LEN.neck); m.head = nod(m.neck, LEN.head)
  for (const [s, sign] of [['r', -1], ['l', 1]]) {
    // above shoulder height the shoulder blade lifts the joint a little, and a hanging arm rests closer to the chest
    const arm = limb(p(s + 'ShoulderAbd'), p(s + 'Shoulder'), sign), high = Math.max(0, -arm.elements[5]), low = Math.max(0, arm.elements[5]) // both 0 = level; 1 = straight up, straight down
    const socket = chain(m.chest, at(sign * (LEN.shoulderX - 3.5 * high - 6 * low * low), LEN.shoulderY + 11 * high - 2 * low * low, 0))
    m[s + 'upper'] = chain(socket, arm)
    m[s + 'upperTurn'] = chain(m[s + 'upper'], turn('Y', -sign * p(s + 'ShoulderRot')))
    const elbow = chain(m[s + 'upperTurn'], at(0, -LEN.upper, 0))
    m[s + 'fore'] = chain(elbow, turn('X', -p(s + 'Elbow')))
    m[s + 'foreTurn'] = chain(m[s + 'fore'], turn('Y', -sign * p(s + 'Forearm')))
    m[s + 'hand'] = chain(m[s + 'foreTurn'], at(0, -LEN.fore, 0), turn('X', -p(s + 'Wrist')))
    const curl = p(s + 'Fingers')
    m[s + 'fingers'] = chain(m[s + 'hand'], at(0, -23, 0), turn('X', -curl * 0.95))
    m[s + 'tips'] = chain(m[s + 'fingers'], at(0, -10.5, 0.6), turn('X', -curl * 1.1))
    m[s + 'thumb'] = chain(m[s + 'hand'], at(sign * 6.5, -8, 2), turn('X', -curl * 0.35), turn('Z', (-sign * curl) / 3))
    const hip = chain(m.pelvis, at(sign * LEN.hipX, 0, 0))
    m[s + 'thigh'] = chain(hip, limb(p(s + 'HipAbd'), p(s + 'Hip'), sign))
    m[s + 'thighTurn'] = chain(m[s + 'thigh'], turn('Y', -sign * p(s + 'HipRot')))
    const knee = chain(m[s + 'thighTurn'], at(0, -LEN.thigh, 0))
    m[s + 'shin'] = chain(knee, turn('X', p(s + 'Knee')))
    const ankle = chain(m[s + 'shin'], at(0, -LEN.shin, 0))
    m[s + 'foot'] = chain(ankle, turn('X', -p(s + 'Ankle')))
  }
  let floor = 0
  if (ground) { // stand on the floor: the lowest heel or toe touches it
    const low = ['r', 'l'].flatMap((s) => [new Vector3(0, -LEN.sole, LEN.toe - 6), new Vector3(0, -LEN.sole, -LEN.heel + 5)].map((v) => v.applyMatrix4(m[s + 'foot']).y))
    floor = -Math.min(...low)
    const up = at(0, floor, 0)
    for (const k of BONES) m[k].premultiply(up)
  }
  return { bones: m, floor }
}

// Where the joints are: for handles, labels and tests
const JOINTS = { Shoulder: 'upper', Elbow: 'fore', Wrist: 'hand', Fingers: 'fingers', Hip: 'thigh', Knee: 'shin', Ankle: 'foot' }
export function joints(bones) {
  const out = { trunk: new Vector3(0, LEN.high + 3, 0).applyMatrix4(bones.chest) }
  for (const s of ['r', 'l']) for (const [j, b] of Object.entries(JOINTS)) out[s + j] = new Vector3().setFromMatrixPosition(bones[s + b])
  return out
}
