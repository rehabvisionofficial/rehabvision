// =============================================================================
// model.js — the RehabVision mannequin: public/body/figure.glb (made by scripts/figure/build-figure.py)
// on the skeleton of rig.js. No React.
//   const body = makeBody(await loadBody())
//   body.pose({ rElbow: 90 }); body.paint({ active: 'rElbow' }); body.dispose()
// =============================================================================

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { BIND, joints, rig } from './rig.js'

export const HEIGHT = 368 / 1.8 // the file is in metres, rig.js counts 368 for the whole figure
// Bone in the file -> bone of rig.js that moves it
const LIMBS = { upperArm: 'upperTurn', forearm: 'fore', hand: 'hand', fingers: 'fingers', fingertips: 'tips', thumb: 'thumb', thigh: 'thighTurn', shin: 'shin', foot: 'foot' }
export const driver = (name) => (/[LR]$/.test(name) ? (name.at(-1) === 'L' ? 'l' : 'r') + LIMBS[name.slice(0, -1).replace('.', '')] : name)

export async function loadBody() {
  const r = await fetch('/body/figure.glb')
  if (!r.ok) throw new Error('body model not found')
  return readBody(await r.arrayBuffer())
}
export async function readBody(buffer) { // the file as one surface in the units of rig.js, with its bones
  const { scene } = await new GLTFLoader().parseAsync(buffer, '')
  scene.updateMatrixWorld(true)
  let mesh; scene.traverse((o) => { if (o.isSkinnedMesh) mesh = o })
  const { bones, boneInverses } = mesh.skeleton, source = mesh.geometry
  const size = new THREE.Matrix4().makeScale(HEIGHT, HEIGHT, HEIGHT), still = size.clone().multiply(bones[0].matrixWorld).multiply(boneInverses[0])
  const geometry = new THREE.BufferGeometry(), p = source.getAttribute('position'), v = new THREE.Vector3(), out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(still).toArray(out, i * 3)
  geometry.setAttribute('position', new THREE.BufferAttribute(out, 3))
  for (const [name, a] of Object.entries(source.attributes)) if (['normal', 'color', 'skinIndex', 'skinWeight'].includes(name)) geometry.setAttribute(name, a)
  geometry.setIndex(source.index)
  mesh.material.dispose()
  return { geometry, bones: bones.map((b) => b.name), at: Object.fromEntries(bones.map((b) => [b.name, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).multiplyScalar(HEIGHT)])), dispose: () => geometry.dispose() }
}

// Which parts a joint moves: they turn blue while it is selected
const TORSO = ['pelvis', 'waist', 'waistTop', 'chest'], HAND = ['hand', 'fingers', 'tips', 'thumb']
export function moved(key) {
  if (!key) return []
  if (key.startsWith('trunk')) return key === 'trunk' ? TORSO : TORSO.slice(1)
  const s = key[0], j = key.slice(1), of = (list) => list.map((b) => s + b)
  if (/^Shoulder/.test(j)) return of(['upperTurn'])
  if (/^(Elbow|Forearm)/.test(j)) return of(['fore', ...HAND])
  if (/^(Wrist|Fingers)/.test(j)) return of(HAND)
  if (/^Hip/.test(j)) return of(['thighTurn'])
  return of([j === 'Knee' ? 'shin' : 'foot'])
}

export const WOOD = '#D5B28A', BLUE = '#2A74F5'
function material(count) {
  const m = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.72, vertexColors: true })
  m.userData.u = { uBlue: { value: new THREE.Color(BLUE) }, uHot: { value: new Float32Array(count) }, uAmount: { value: 1 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uHot[${count}]; varying float vHot;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot = uHot[int(skinIndex.x)] * skinWeight.x + uHot[int(skinIndex.y)] * skinWeight.y + uHot[int(skinIndex.z)] * skinWeight.z;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBlue; uniform float uAmount; varying float vHot;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, uBlue, clamp(vHot, 0., 1.) * uAmount);\n#include <color_fragment>')
  }
  m.customProgramCacheKey = () => `figure-${count}`
  return m
}

export function makeBody(file) {
  const group = new THREE.Group(), from = file.bones.map(driver), bind = rig(BIND, { ground: false }).bones
  const list = file.bones.map((name) => { const b = new THREE.Bone(); b.name = name; b.matrixAutoUpdate = false; group.add(b); return b })
  const skeleton = new THREE.Skeleton(list, from.map((b) => bind[b].clone().invert()))
  const mesh = new THREE.SkinnedMesh(file.geometry, material(list.length))
  mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh)
  let now = null
  return {
    group, mesh,
    get bones() { return now.bones },
    get joints() { return joints(now.bones) },
    pose(pose) { now = rig(pose); list.forEach((b, i) => { b.matrix.copy(now.bones[from[i]]); b.matrixWorldNeedsUpdate = true }); return now },
    paint({ active = null, amount = 0.88 } = {}) { const u = mesh.material.userData.u, hot = moved(active); from.forEach((b, i) => { u.uHot.value[i] = hot.includes(b) ? 1 : 0 }); u.uAmount.value = amount },
    dispose() { mesh.material.dispose(); skeleton.dispose() },
  }
}
