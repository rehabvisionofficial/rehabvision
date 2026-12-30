// props.js — the few things around the mannequin: mat, pillow, chair, wall, support, towel roll, weight.
// Plain and pale, so that the body stays what one looks at. No React.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { LEN } from '../body/rig.js'
import { SEAT } from './scenes.js'

const CLOTH = '#BFD9D5', SOFT = '#F4F7F9', FRAME = '#8FA3B0', WALL = '#E3EAF0', IRON = '#3B4C5A'
const THIN = 6 // the mat

// first: the figure at the start, as { bones (in the room), hand(side) }. Returns { group, fit, move(bones), dispose() }
export function makeProps(list, first) {
  const group = new THREE.Group(), made = [], follow = [], fit = new THREE.Box3() // fit: what should be in the picture
  const paint = (color, more) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more }); made.push(m); return m }
  const add = (geometry, material, x, y, z, parent = group) => { made.push(geometry); const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); if (parent === group) fit.expandByObject(m); return m }
  const block = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
  const rod = (r, l) => new THREE.CylinderGeometry(r, r, l, 20)
  for (const p of list) {
    if (p.kind === 'mat') { // under the whole body, just below the floor line, so nothing has to move up
      const b = first.box, w = Math.max(110, b.max.x - b.min.x + 26), d = Math.max(110, b.max.z - b.min.z + 22)
      add(block(w, THIN, d, 3), paint(CLOTH), (b.min.x + b.max.x) / 2, -THIN / 2, (b.min.z + b.max.z) / 2)
    }
    if (p.kind === 'pillow') {
      const h = new THREE.Vector3(0, 156, 0).applyMatrix4(first.bones.head), side = Boolean(p.under), low = side ? h.y - 17 : h.y - 19
      add(block(side ? 46 : 62, Math.max(6, low), side ? 60 : 44, 6), paint(SOFT), h.x, Math.max(3, low / 2), h.z)
    }
    if (p.kind === 'roll') for (const s of p.sides) {
      const k = new THREE.Vector3(0, -LEN.thigh + 6, -15).applyMatrix4(first.bones[s + 'thigh']), r = Math.max(5, k.y / 2)
      add(rod(r, 44), paint(SOFT), k.x, r, k.z).rotation.z = Math.PI / 2
    }
    if (p.kind === 'chair') {
      const top = (p.hip ?? SEAT) - 19, cloth = paint(CLOTH), frame = paint(FRAME), z = p.hip ? new THREE.Vector3().setFromMatrixPosition(first.bones.pelvis).z : 0
      add(block(82, 8, 74, 4), cloth, 0, top - 4, z + 4)
      add(block(78, 46, 6, 3), cloth, 0, top + 62, z - 36)
      for (const x of [-35, 35]) { add(rod(2.2, top + 80), frame, x, (top + 80) / 2, z - 34); add(rod(2.2, top - 6), frame, x, (top - 6) / 2, z + 34) }
    }
    if (p.kind === 'wall') { const g = new THREE.BoxGeometry(230, 330, 6), m = new THREE.Mesh(g, paint(WALL, { emissive: WALL, emissiveIntensity: 0.3 })); made.push(g); m.position.set(0, 165, p.side === 'front' ? p.at + 3 : -BACKS); m.receiveShadow = true; group.add(m) }
    if (p.kind === 'rail') {
      const frame = paint(FRAME), grip = (s) => new THREE.Vector3(0, -21, 5).applyMatrix4(first.bones[s + 'hand']), both = p.hand === 'both', g = both ? grip('r').add(grip('l')).multiplyScalar(0.5) : grip(p.hand)
      const bar = add(rod(3, both ? 120 : 84), frame, g.x, g.y, g.z); if (both) bar.rotation.z = Math.PI / 2; else bar.rotation.x = Math.PI / 2
      for (const e of [-1, 1]) add(rod(2.4, g.y), frame, g.x + (both ? e * 54 : 0), g.y / 2, g.z + (both ? 0 : e * 36))
    }
    if (p.kind === 'weight') for (const s of p.sides) {
      const w = new THREE.Group(), iron = paint(IRON, { roughness: 0.6 }); w.matrixAutoUpdate = false; group.add(w)
      add(rod(2, 30), iron, 0, -21, 7, w).rotation.z = Math.PI / 2
      for (const x of [-15, 15]) add(rod(7.5, 9), iron, x, -21, 7, w).rotation.z = Math.PI / 2
      follow.push((bones) => { w.matrix.copy(bones[s + 'hand']); w.matrixWorldNeedsUpdate = true })
    }
  }
  return { group, fit, move: (bones) => follow.forEach((f) => f(bones)), dispose: () => made.forEach((x) => x.dispose()) }
}
const BACKS = 26 + 3 // the wall behind the back
