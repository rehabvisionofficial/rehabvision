// =============================================================================
// handle.js — the drag arc for one movement of one joint. No React.
// The arc is found by moving the skeleton itself through the whole range, so it always
// lies exactly where the limb will go. Dragging = the angle whose place on screen is
// nearest to the pointer, close to the present angle.
// =============================================================================

import * as THREE from 'three'
import { LEN, limitOf, rig } from './rig.js'

// [bone, turning centre, knob] in the bone's own axes. A fourth value: the bone the centre belongs to, when it is another one.
const GRIP = {
  Shoulder: ['upper', [0, 0, 0], [0, -38, 0]], ShoulderAbd: ['upper', [0, 0, 0], [0, -38, 0]], ShoulderRot: ['upperTurn', [0, -34, 0], [0, -34, 30]],
  Elbow: ['fore', [0, 0, 0], [0, -46, 0]], Forearm: ['foreTurn', [0, -40, 0], [0, -40, 22]],
  Wrist: ['hand', [0, 0, 0], [0, -34, 0]], Fingers: ['fingers', [0, 0, 0], [0, -24, 0]],
  Hip: ['thigh', [0, 0, 0], [0, -56, 0]], HipAbd: ['thigh', [0, 0, 0], [0, -56, 0]], HipRot: ['thighTurn', [0, -50, 0], [0, -50, 36]],
  Knee: ['shin', [0, 0, 0], [0, -56, 0]], Ankle: ['foot', [0, 0, 0], [0, -12, 38]],
  trunk: ['pelvis', [0, 0, 0], [0, 88, 0]], trunkBend: ['chest', [0, LEN.mid, 0], [0, 112, 0], 'pelvis'], trunkSide: ['chest', [0, LEN.mid, 0], [0, 112, 0], 'pelvis'], trunkTwist: ['chest', [0, 82, 0], [0, 82, 46]],
}
const grip = (key) => { const t = key.startsWith('trunk'), [b, c, k, still = b] = GRIP[t ? key : key.slice(1)]; return { bone: t ? b : key[0] + b, still: t ? still : key[0] + still, centre: new THREE.Vector3(...c), knob: new THREE.Vector3(...k) } }

// Points along the movement: [{ angle, at: Vector3 }], and the centre it turns around
export function arcOf(pose, key, step = 5) {
  const g = grip(key), [lo, hi] = limitOf(key), lift = new THREE.Vector3(0, rig(pose).floor, 0), n = Math.max(2, Math.ceil((hi - lo) / step)), points = []
  for (let i = 0; i <= n; i++) { const angle = lo + ((hi - lo) * i) / n; points.push({ angle, at: g.knob.clone().applyMatrix4(rig({ ...pose, [key]: angle }, { ground: false }).bones[g.bone]).add(lift) }) }
  return { points, centre: g.centre.clone().applyMatrix4(rig(pose, { ground: false }).bones[g.still]).add(lift) }
}
export function pointAt(points, angle) {
  const i = Math.min(points.length - 2, Math.max(0, points.findIndex((p) => p.angle >= angle) - 1)), a = points[i], b = points[i + 1]
  return a.at.clone().lerp(b.at, Math.min(1, Math.max(0, (angle - a.angle) / (b.angle - a.angle))))
}

// The angle nearest to the pointer. screen(Vector3) -> { x, y } in pixels; reach: how far it may jump at once
export function angleAt(points, screen, pointer, now, reach = 50) {
  let best = now, near = Infinity
  const s = points.map((p) => screen(p.at))
  for (let i = 0; i < points.length - 1; i++) {
    const a = s[i], b = s[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy
    const t = l < 1e-6 ? 0 : Math.min(1, Math.max(0, ((pointer.x - a.x) * dx + (pointer.y - a.y) * dy) / l))
    const angle = points[i].angle + (points[i + 1].angle - points[i].angle) * t
    if (Math.abs(angle - now) > reach) continue
    const d = Math.hypot(pointer.x - a.x - dx * t, pointer.y - a.y - dy * t) + Math.abs(angle - now) * 0.02 // when two places are as near, stay close to the present angle
    if (d < near) { near = d; best = angle }
  }
  return best
}
// How open the arc looks from here: 0 = seen edge-on (hard to drag), 1 = seen flat
export function openness(points, centre, camera) {
  const a = points[0].at.clone().sub(centre), n = new THREE.Vector3()
  for (const p of points) { const c = a.clone().cross(p.at.clone().sub(centre)); if (c.lengthSq() > n.lengthSq()) n.copy(c) }
  return n.lengthSq() ? Math.abs(n.normalize().dot(camera.position.clone().sub(centre).normalize())) : 1
}

const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
export function makeHandle({ color = '#2563EB' } = {}) {
  const group = new THREE.Group(), mats = { track: flat('#102A43', 0.2), done: flat(color), fan: flat(color, 0.13), ring: flat(color), knob: flat('#FFFFFF') }
  mats.fan.side = THREE.DoubleSide
  const mesh = (m, order) => { const x = new THREE.Mesh(new THREE.BufferGeometry(), mats[m]); x.renderOrder = order; x.frustumCulled = false; group.add(x); return x }
  const fan = mesh('fan', 10), track = mesh('track', 11), done = mesh('done', 12), ring = mesh('ring', 13), knob = mesh('knob', 14)
  ring.geometry = new THREE.SphereGeometry(5.4, 24, 16); knob.geometry = new THREE.SphereGeometry(3.4, 24, 16)
  const tube = (list, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(list), Math.max(8, list.length * 2), r, 8)
  let arc = null
  return {
    group,
    get arc() { return arc },
    // from: where the coloured part starts (the start position), so the size of the movement shows
    set(pose, key, from = 0) {
      group.visible = Boolean(key); if (!key) { arc = null; return }
      arc = arcOf(pose, key)
      const now = pose[key] ?? 0, lo = Math.min(now, from), hi = Math.max(now, from), at = pointAt(arc.points, now)
      const part = [pointAt(arc.points, lo), ...arc.points.filter((p) => p.angle > lo + 0.5 && p.angle < hi - 0.5).map((p) => p.at), pointAt(arc.points, hi)]
      for (const m of [track, done, fan]) m.geometry.dispose()
      track.geometry = tube(arc.points.map((p) => p.at), 0.9)
      done.visible = fan.visible = hi - lo > 1
      if (done.visible) {
        done.geometry = tube(part, 1.35)
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(part.slice(1).flatMap((p, i) => [...arc.centre.toArray(), ...part[i].toArray(), ...p.toArray()]), 3)); fan.geometry = g
      }
      ring.position.copy(at); knob.position.copy(at); arc.knob = at
    },
    dispose() { for (const m of [track, done, fan, ring, knob]) m.geometry.dispose(); Object.values(mats).forEach((m) => m.dispose()) },
  }
}
