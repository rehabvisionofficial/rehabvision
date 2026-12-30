// stage.js — light, floor, soft shadows and camera around the body. No React.
// Draws only when asked (render), to save battery.

import * as THREE from 'three'
import { LEN } from './rig.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export const VIEWS = { // camera direction, in degrees around the body (0 = facing the person) and up
  front: [0, 4], quarter: [-38, 9], side: [-90, 4], quarterLeft: [38, 9], sideLeft: [90, 4], back: [180, 6],
}
const CENTER = new THREE.Vector3(0, 182, 0)
export function placeCamera(camera, view, { center = CENTER, distance = 940 } = {}) {
  const [turn, up] = Array.isArray(view) ? view : VIEWS[view], a = THREE.MathUtils.degToRad(turn), b = THREE.MathUtils.degToRad(up)
  camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(distance).add(center)
  camera.lookAt(center)
}

function blot() { // a soft dark spot, drawn once
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64)
  r.addColorStop(0, 'rgba(16,42,67,.55)'); r.addColorStop(0.45, 'rgba(16,42,67,.22)'); r.addColorStop(1, 'rgba(16,42,67,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export function makeStage(canvas, { pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1), preserve = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: preserve })
  renderer.setPixelRatio(pixelRatio)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 20, 4000)
  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), env = pm.fromScene(room, 0.05)
  scene.environment = env.texture; scene.environmentIntensity = 0.58
  room.dispose?.(); pm.dispose()
  const key = new THREE.DirectionalLight('#fff8ee', 1.05); key.position.set(-240, 860, 620); key.target.position.set(0, 170, 0)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 1.1
  Object.assign(key.shadow.camera, { left: -260, right: 260, top: 300, bottom: -260, near: 100, far: 1700 })
  const rim = new THREE.DirectionalLight('#fff1de', 1.5); rim.position.set(420, 380, -420)
  const fill = new THREE.DirectionalLight('#fff4e6', 1.0); fill.position.set(60, 120, 400); camera.add(fill, fill.target); fill.target.position.set(0, 0, -900) // goes round with the viewer, so the back is never dark
  scene.add(key, key.target, rim, camera)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(420, 64), new THREE.ShadowMaterial({ color: '#102A43', opacity: 0.13 }))
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
  const texture = blot(), spots = ['r', 'l'].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(56, 96), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -1; scene.add(m); return m })
  return {
    renderer, scene, camera, key,
    // under each foot: fainter the higher the foot is
    ground(bones) { ['r', 'l'].forEach((s, i) => { const p = new THREE.Vector3(0, -LEN.sole, 14).applyMatrix4(bones[s + 'foot']), z = new THREE.Vector3(0, 0, 1).transformDirection(bones[s + 'foot']); spots[i].position.set(p.x, 0.3 + i * 0.05, p.z); spots[i].rotation.z = Math.atan2(z.x, z.z); spots[i].material.opacity = Math.max(0, 1 - p.y / 45) }) },
    size(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() },
    render() { renderer.render(scene, camera) },
    dispose() { spots.forEach((m) => { m.geometry.dispose(); m.material.dispose() }); texture.dispose(); floor.geometry.dispose(); floor.material.dispose(); env.dispose(); key.shadow.map?.dispose(); renderer.dispose() },
  }
}
