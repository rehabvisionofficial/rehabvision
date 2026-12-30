// The sculpted body: same angles, same meaning as the flat figure; bones never change length;
// movements play smoothly, and what is saved comes back.   node --test src/body/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { skeleton3d } from '../pose/body3d.js'
import { NEUTRAL, detectMovement } from '../pose/mannequin.js'
import { BIND, EXTRA, KEYS, LEN, joints, limitOf, rig } from './rig.js'
import { angleAt, arcOf, pointAt } from './handle.js'
import { copySide, drafts, fromRecording, insertAt, lostIn, mirror, mirrorMotion, newMotion, poseAt, readMotion, removeDraft, removeKey, saveDraft, setAngle, setTime, timing, toRecording } from './motion.js'

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m ?? ''} ${a} ≈ ${b}`)
const random = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
const anyPose = (keys = KEYS) => Object.fromEntries(keys.map((k) => { const [lo, hi] = limitOf(k); return [k, Math.round(lo + (hi - lo) * random())] }))
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

test('limbs point where the current 3D body points them, for every saved angle', () => {
  for (let i = 0; i < 200; i++) {
    const pose = { ...NEUTRAL, ...anyPose(Object.keys(NEUTRAL)), rWrist: 0, lWrist: 0 }
    const a = skeleton3d(pose).joints, b = joints(rig(pose).bones)
    for (const s of ['r', 'l']) for (const [p, q] of [['Shoulder', 'Elbow'], ['Elbow', 'Wrist'], ['Hip', 'Knee'], ['Knee', 'Ankle']]) {
      const u = new Vector3().subVectors(a[s + q], a[s + p]).normalize(), v = b[s + q].clone().sub(b[s + p]).normalize()
      assert.ok(u.distanceTo(v) < 1e-6, `${s}${p}-${q}`)
    }
  }
})
test('bones keep their length and never shear or scale, in 300 random positions', () => {
  for (let i = 0; i < 300; i++) {
    const { bones } = rig(anyPose()), j = joints(bones)
    for (const s of ['r', 'l']) { near(j[s + 'Shoulder'].distanceTo(j[s + 'Elbow']), LEN.upper, 1e-6); near(j[s + 'Elbow'].distanceTo(j[s + 'Wrist']), LEN.fore, 1e-6); near(j[s + 'Hip'].distanceTo(j[s + 'Knee']), LEN.thigh, 1e-6); near(j[s + 'Knee'].distanceTo(j[s + 'Ankle']), LEN.shin, 1e-6) }
    for (const m of Object.values(bones)) near(m.determinant(), 1, 1e-6)
  }
})
test('the angle at the elbow and knee is the number shown: 0, 90 and the largest', () => {
  for (const [k, a, b, c] of [['rElbow', 'rShoulder', 'rElbow', 'rWrist'], ['lKnee', 'lHip', 'lKnee', 'lAnkle']]) for (const v of [0, 90, 160]) {
    const j = joints(rig({ [k]: v }).bones)
    near((j[a].clone().sub(j[b]).angleTo(j[c].clone().sub(j[b])) * 180) / Math.PI, 180 - v, 1e-4, k)
  }
})
test('the lowest foot stands on the floor', () => {
  const { bones } = rig({ rHip: 90, rKnee: 90 })
  near(new Vector3(0, -LEN.sole, 0).applyMatrix4(bones.lfoot).y, 0, 1e-6)
  assert.ok(new Vector3(0, -LEN.sole, 0).applyMatrix4(bones.rfoot).y > 50)
  assert.ok(rig(BIND, { ground: false }).bones.lfoot)
})
test('the back bends: it curves between the hips and the chest, and the legs stay where they are', () => {
  const lean = (m) => (Math.atan2(m.elements[6], m.elements[5]) * 180) / Math.PI // how far a bone is turned forward
  for (const v of [-30, 20, 80]) {
    const { bones } = rig({ trunkBend: v }), still = rig({}).bones
    near(lean(bones.pelvis), 0, 1e-9); near(lean(bones.waist), v * 0.32, 1e-9); near(lean(bones.waistTop), v * 0.68, 1e-9); near(lean(bones.chest), v, 1e-9)
    for (const b of ['rthigh', 'lshin', 'rfoot']) assert.deepEqual(bones[b].elements, still[b].elements)
  }
  const { bones } = rig({ trunk: 40 }); for (const b of ['pelvis', 'waist', 'waistTop', 'chest']) near(lean(bones[b]), 40, 1e-9) // a lean stays straight
})
test('a saved exercise has no bent back, so its back stays as straight as it was; the editor says what is not saved', () => {
  assert.ok(EXTRA.includes('trunkBend')); assert.ok(!('trunkBend' in NEUTRAL))
  for (let i = 0; i < 50; i++) { const { bones } = rig(anyPose(Object.keys(NEUTRAL))); assert.ok(bones.head.elements.every((v, k) => Math.abs(v - bones.pelvis.elements[k]) < 1e-9)) }
  assert.deepEqual(lostIn(setAngle(newMotion(), 1, 'trunkBend', 50)).turns, ['trunkBend'])
})
test('the GLB file has the bones of the rig, in the same places, and every point hangs on them fully', () => {
  const file = readFileSync(new URL('../../public/body/figure.glb', import.meta.url)), size = file.readUInt32LE(12)
  const doc = JSON.parse(file.subarray(20, 20 + size)), data = file.subarray(28 + size), at = {}
  assert.equal(file.toString('latin1', 0, 4), 'glTF'); assert.equal(file.readUInt32LE(8), file.length); assert.ok(file.length < 2e6)
  const walk = (n, from) => {
    const { name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1], children = [] } = doc.nodes[n]
    const m = from.clone().multiply(new Matrix4().compose(new Vector3(...translation), new Quaternion(...rotation), new Vector3(...scale)))
    at[name] = new Vector3().setFromMatrixPosition(m).multiplyScalar(368 / 1.8); for (const c of children) walk(c, m)
  }
  for (const n of doc.scenes[doc.scene ?? 0].nodes) walk(n, new Matrix4())
  const bind = rig(BIND, { ground: false }).bones, place = (b) => new Vector3().setFromMatrixPosition(bind[b]), names = { upperArm: 'upper', forearm: 'fore', hand: 'hand', thigh: 'thigh', shin: 'shin', foot: 'foot' }
  for (const s of ['R', 'L']) for (const [g, b] of Object.entries(names)) {
    const here = at[`${g}.${s}`].clone().sub(at['thigh.R']), there = place(s.toLowerCase() + b).sub(place('rthigh'))
    assert.ok(here.distanceTo(there) < 0.05, `${g}.${s}: ${here.toArray()} instead of ${there.toArray()}`)
  }
  assert.equal(doc.skins[0].joints.length, 24)
  const w = doc.accessors[doc.meshes[0].primitives[0].attributes.WEIGHTS_0], v = doc.bufferViews[w.bufferView]
  for (let i = 0; i < w.count; i++) { const o = v.byteOffset + i * (v.byteStride ?? 4); assert.equal(data[o] + data[o + 1] + data[o + 2] + data[o + 3], 255) }
})
test('every drag handle gives back the angle it stands on, and stays inside the limits', () => {
  const pose = { rElbow: 60, rShoulder: 40, rHip: 30, rKnee: 40 }, screen = (p) => ({ x: p.x * 0.8 + p.z * 0.6, y: -p.y + p.z * 0.35 - p.x * 0.2 })
  for (const key of KEYS) {
    const [lo, hi] = limitOf(key), { points } = arcOf(pose, key)
    for (const v of [lo, (lo + hi) / 2, hi]) near(angleAt(points, screen, screen(pointAt(points, v)), v), v, 0.75, key)
    const far = angleAt(points, screen, { x: 9999, y: 9999 }, lo, 999); assert.ok(far >= lo && far <= hi)
  }
})

const curl = () => setAngle(setAngle(newMotion(), 0, 'rElbow', 10), 1, 'rElbow', 120)
test('a curl plays from start to peak and back, without passing either', () => {
  const m = curl(), { total } = timing(m); let last = 0
  near(poseAt(m, 0).rElbow, 10, 0); near(poseAt(m, 1.2).rElbow, 120, 0); near(poseAt(m, total).rElbow, 10, 1e-9)
  for (let t = 0; t <= 1.2; t += 0.01) { const v = poseAt(m, t).rElbow; assert.ok(v >= last - 1e-9 && v <= 120 + 1e-9); last = v }
})
test('positions on the way are passed without stopping, a pause stands still, and nothing overshoots', () => {
  let m = curl(); const add = insertAt(m, 0.6); m = setAngle(add.motion, add.index, 'rElbow', 80)
  near(timing(m).total, timing(curl()).total, 1e-9)
  const v = (poseAt(m, 0.61).rElbow - poseAt(m, 0.59).rElbow) / 0.02; assert.ok(v > 40, `speed ${v}`)
  for (let t = 0; t < 1.2; t += 0.01) assert.ok(poseAt(m, t).rElbow <= 120 + 1e-9)
  const p = setTime(m, 1, 'hold', 2); near(poseAt(p, 0.7).rElbow, 80, 0); near(poseAt(p, 2.5).rElbow, 80, 0)
  assert.equal(removeKey(m, 1).keys.length, 2); assert.equal(removeKey(curl(), 1).keys.length, 2)
})
test('mirroring twice gives the same movement; copying a side makes both sides equal', () => {
  const pose = anyPose(); assert.deepEqual(mirror(mirror(pose)), pose)
  assert.equal(mirrorMotion(curl()).keys[1].pose.lElbow, 120); assert.equal(mirrorMotion(curl()).keys[1].pose.rElbow, 0)
  const c = copySide(pose, 'l'); assert.equal(c.rKnee, pose.lKnee); assert.equal(c.trunk, pose.trunk)
})
test('the exercise format gets whole numbers and only the joints it knows, and says what it loses', () => {
  const m = setTime(setAngle(curl(), 1, 'rForearm', 90), 1, 'hold', 2), rec = toRecording(m)
  assert.deepEqual(Object.keys(rec).sort(), ['frames', 'side', 'times', 'view']); assert.equal(rec.side, 'r'); assert.equal(rec.view, 'side')
  for (const f of rec.frames) { assert.deepEqual(Object.keys(f).sort(), Object.keys(NEUTRAL).sort()); for (const v of Object.values(f)) assert.ok(Number.isInteger(v)) }
  assert.deepEqual(lostIn(m), { turns: ['rForearm'] }); assert.deepEqual(lostIn(curl()), { turns: [] })
  assert.deepEqual(detectMovement(rec), { movement: 'elbow_flexion', side: 'right', startAngle: 10, endAngle: 120 })
  assert.deepEqual(toRecording(fromRecording(rec)), rec)
})
test('a local draft comes back complete, a changed copy leaves it alone, and broken ones are ignored', () => {
  const store = memory(), m = { ...setTime(setAngle(curl(), 1, 'rForearm', 90), 1, 'hold', 2), name: 'Curl' }, id = saveDraft(m, null, store)
  assert.deepEqual(drafts(store)[0].motion, m)
  setAngle(drafts(store)[0].motion, 1, 'rElbow', 50); assert.equal(drafts(store)[0].motion.keys[1].pose.rElbow, 120)
  saveDraft({ ...m, name: 'Curl 2' }, id, store); assert.equal(drafts(store).length, 1)
  removeDraft(id, store); assert.equal(drafts(store).length, 0)
  assert.equal(readMotion({ ...m, version: 2 }), null); assert.equal(readMotion({ ...m, keys: [] }), null); assert.equal(readMotion(null), null)
  store.setItem('rv-motion-drafts-v1', 'broken'); assert.deepEqual(drafts(store), [])
})
