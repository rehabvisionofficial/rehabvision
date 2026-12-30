// theatre.js — draws one demonstration on a canvas: mannequin, what stands around it, camera. No React.
//   const play = makeTheatre(canvas, file, demo); play.size(w, h); play.show(t); play.change(otherDemo); play.dispose()
// The file (body/model.js loadBody) may be shared by several theatres.

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { makeBody } from '../body/model.js'
import { makeStage } from '../body/stage.js'
import { makeProps } from './props.js'
import { placed } from './scenes.js'

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), rad = THREE.MathUtils.degToRad
const inRoom = ({ lay, at }) => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromAxisAngle(X, rad(lay[0])).multiply(new THREE.Quaternion().setFromAxisAngle(Z, rad(lay[1])))).setPosition(...at)

export function makeTheatre(canvas, file, first, { preserve = false } = {}) {
  // the same points, but a geometry of its own: nothing of a closed picture stays behind in the shared file
  const geometry = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(file.geometry.attributes)) geometry.setAttribute(name, a); geometry.setIndex(file.geometry.index)
  const stage = makeStage(canvas, { preserve }), { scene, camera } = stage, body = makeBody({ ...file, geometry })
  body.group.matrixAutoUpdate = false; scene.add(body.group)
  let demo, props, steps, edges, target, turned = false, last = 0, ready = false
  const set = (t) => { // the body in its position; gives its bones as they are in the room
    const f = demo.at(t), { bones, floor } = body.pose(f.pose), m = inRoom(f).multiply(new THREE.Matrix4().makeTranslation(0, -floor, 0))
    body.group.matrix.copy(m); body.group.matrixWorldNeedsUpdate = true
    return Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, m.clone().multiply(b)]))
  }
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, { enablePan: false, enableZoom: false, maxPolarAngle: Math.PI * 0.52 })
  canvas.style.touchAction = 'pan-y' // a finger still scrolls the page; sideways it turns the body
  controls.addEventListener('start', () => { turned = true })

  const frame = () => { // the whole movement stays in the picture
    const a = rad(demo.view), b = rad(demo.up), back = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
    if (turned) back.copy(camera.position).sub(controls.target).normalize()
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), above = back.clone().cross(right), tan = Math.tan(rad(camera.fov / 2))
    let far = 380
    const room = (list, more) => { for (const p of list) { const d = p.clone().sub(target), depth = d.dot(back); far = Math.max(far, (Math.abs(d.dot(right)) + more) / (tan * camera.aspect) + depth, (Math.abs(d.dot(above)) + more) / tan + depth) } }
    room(steps, 24); room(edges, 5)
    controls.target.copy(target); camera.position.copy(target).addScaledVector(back, far); controls.update()
  }
  const show = (t) => { last = t; const bones = set(t); props.move(bones); stage.ground(bones); stage.render() }
  const change = (next) => {
    if (next === demo) return
    if (props) { scene.remove(props.group); props.dispose() }
    demo = next; turned = false
    steps = Array.from({ length: 25 }, (_, i) => Object.values(placed(demo.at((demo.total * i) / 24)))).flat()
    const box = new THREE.Box3().setFromPoints(steps)
    props = makeProps(demo.props, { bones: set(0), box }); scene.add(props.group)
    const { min, max } = props.fit
    edges = props.fit.isEmpty() ? [] : [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z)))); box.union(props.fit)
    target = box.getCenter(new THREE.Vector3())
    if (ready) frame()
  }
  change(first)
  controls.addEventListener('change', () => { if (ready) show(last) })
  return {
    show, change, info: () => stage.renderer.info,
    size(w, h) { stage.size(w, h); ready = true; frame(); show(last) },
    dispose() { controls.dispose(); props.dispose(); body.dispose(); geometry.dispose(); stage.dispose(); stage.renderer.forceContextLoss() },
  }
}
