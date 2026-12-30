// BodyStage.jsx — the 3D picture of the editor. Drag the round handle to move the joint, drag
// anywhere else to look around. Draws only when something changes.
// React gives it what to show; while playing, the parent calls api.current.show(pose) itself.

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { angleAt, makeHandle, openness } from './handle'
import { loadBody, makeBody } from './model'
import { rig } from './rig'
import { VIEWS, makeStage } from './stage'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const WHOLE = new THREE.Vector3(0, 182, 0)
const TIPS = [['head', 0, 184, 0], ...['r', 'l'].flatMap((s) => [[s + 'upper', 0, 12, 0], [s + 'fore', 0, 0, 0], [s + 'hand', 0, -46, 0], [s + 'thigh', 0, 0, -20], [s + 'shin', 0, 0, 0], [s + 'foot', 0, -26, 46], [s + 'foot', 0, -26, -12]])]
// Where to look from so that the whole movement stays in the picture, clear of the buttons at the top
function framing(poses, name, camera) {
  const points = poses.flatMap((p) => { const { bones } = rig(p); return TIPS.map(([b, x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(bones[b])) })
  const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()), [turn, up] = VIEWS[name].map(THREE.MathUtils.degToRad)
  const back = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)), right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), above = back.clone().cross(right)
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); let distance = 700
  for (const p of points) { const d = p.clone().sub(target), depth = d.dot(back); distance = Math.max(distance, (Math.abs(d.dot(right)) + 16) / (tan * camera.aspect) + depth, (Math.abs(d.dot(above)) * 1.14 + 14) / tan + depth) }
  return [target.addScaledVector(above, distance * tan * 0.055), Math.min(1480, distance)]
}

export default function BodyStage({ api, pose, start, active, playing, view, close, poses, label, onDrag, onPick, onTurned }) {
  const wrap = useRef(null), now = useRef({}), [state, setState] = useState('loading')
  now.current = { poses, pose, start, active, playing, close, onDrag, onPick, onTurned }

  useEffect(() => {
    const el = wrap.current, canvas = document.createElement('canvas')
    canvas.className = 'block h-full w-full touch-none'; el.append(canvas)
    let live = true, file, stage, body, controls, handle, frame = 0, fly = null, held = null, shown = {}
    const dots = [], cleanup = []
    const draw = () => { if (!frame && live) frame = requestAnimationFrame(tick) }
    function tick(t) {
      frame = 0
      if (fly) {
        const u = Math.min(1, (t - fly.t0) / fly.ms), e = 1 - (1 - u) ** 3, a = fly.a + (fly.b - fly.a) * e, b = fly.u + (fly.v - fly.u) * e, r = fly.r + (fly.s - fly.r) * e
        controls.target.lerpVectors(fly.from, fly.to, e)
        stage.camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(r).add(controls.target)
        stage.camera.lookAt(controls.target)
        if (u < 1) draw(); else { fly = null; controls.update(); now.current.onTurned?.(open()) }
      }
      stage.render()
    }
    const open = () => (handle.arc ? openness(handle.arc.points, handle.arc.centre, stage.camera) : 1)
    const goTo = (name, target, distance) => {
      const o = stage.camera.position.clone().sub(controls.target), r = o.length(), [turn, up] = name ? VIEWS[name] : [null, null]
      let a = Math.atan2(o.x, o.z), b = name ? THREE.MathUtils.degToRad(turn) : a
      while (b - a > Math.PI) b -= 2 * Math.PI; while (b - a < -Math.PI) b += 2 * Math.PI
      const u = Math.asin(THREE.MathUtils.clamp(o.y / r, -1, 1))
      fly = { t0: performance.now(), ms: calm() ? 1 : 420, a, b, u, v: name ? THREE.MathUtils.degToRad(up) : u, r, s: distance, from: controls.target.clone(), to: target.clone() }
      draw()
    }
    const show = (p) => { // the figure, its dots and its handle in one position
      shown = p
      const bones = body.pose(p).bones, at = body.joints, { active, start, playing } = now.current
      stage.ground(bones); body.paint({ active })
      for (const d of dots) { d.position.copy(at[d.name]); d.visible = !playing }
      handle.set(p, playing ? null : active, start?.[active] ?? 0)
      draw()
    }

    const screen = (v) => { const p = v.clone().project(stage.camera), b = canvas.getBoundingClientRect(); return { x: b.left + ((p.x + 1) / 2) * b.width, y: b.top + ((1 - p.y) / 2) * b.height } }
    const far = (e, v) => { const s = screen(v); return Math.hypot(s.x - e.clientX, s.y - e.clientY) }
    let down = null
    const onDown = (e) => {
      if (e.button) return
      const touch = e.pointerType === 'touch'
      down = { x: e.clientX, y: e.clientY }
      if (handle.arc && !now.current.playing && far(e, handle.arc.knob) < (touch ? 32 : 20)) {
        held = { id: e.pointerId, angle: shown[now.current.active] ?? 0, first: true, arc: handle.arc }
        controls.enabled = false; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'
        e.stopImmediatePropagation()
      }
    }
    const onMove = (e) => {
      if (held?.id === e.pointerId) {
        const { arc } = held, angle = Math.round(angleAt(arc.points, screen, { x: e.clientX, y: e.clientY }, held.angle))
        if (angle !== Math.round(held.angle)) { now.current.onDrag(now.current.active, angle, held.first); held.first = false; held.angle = angle }
      } else if (e.pointerType === 'mouse' && !e.buttons) {
        canvas.style.cursor = handle.arc && !now.current.playing && far(e, handle.arc.knob) < 20 ? 'grab' : near(e, 14) ? 'pointer' : ''
      }
    }
    const near = (e, reach) => { let best = null, d = reach; if (!now.current.playing) for (const x of dots) { const f = far(e, x.position); if (f < d) { d = f; best = x.name } } return best }
    const onUp = (e) => {
      if (held?.id === e.pointerId) { held = null; controls.enabled = true; canvas.style.cursor = ''; return }
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const j = near(e, e.pointerType === 'touch' ? 36 : 24); if (j) now.current.onPick(j) }
      down = null
    }

    loadBody().then((g) => {
      if (!live) { g.dispose(); return }
      file = g; stage = makeStage(canvas); body = makeBody(g); stage.scene.add(body.group)
      canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp)
      controls = new OrbitControls(stage.camera, canvas)
      Object.assign(controls, { enablePan: false, enableDamping: false, minDistance: 240, maxDistance: 1500, maxPolarAngle: Math.PI * 0.56 })
      controls.target.copy(WHOLE)
      controls.addEventListener('change', draw); controls.addEventListener('end', () => now.current.onTurned?.(open()))
      handle = makeHandle(); stage.scene.add(handle.group)
      const ball = new THREE.SphereGeometry(2.3, 16, 12), rim = new THREE.SphereGeometry(3.3, 16, 12)
      const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
      const white = flat('#FFFFFF', 1), green = flat('#087F73', 0.9)
      body.pose(now.current.pose)
      for (const name of Object.keys(body.joints)) { const d = new THREE.Group(); d.name = name; const a = new THREE.Mesh(rim, green), b = new THREE.Mesh(ball, white); a.renderOrder = 8; b.renderOrder = 9; d.add(a, b); stage.scene.add(d); dots.push(d) }
      cleanup.push(() => [ball, rim, white, green].forEach((x) => x.dispose()))
      const fitBox = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) { stage.size(w, h); draw() } }
      const box = new ResizeObserver(fitBox); box.observe(el); cleanup.push(() => box.disconnect()); fitBox()
      const [turn, up] = VIEWS.quarter, a = THREE.MathUtils.degToRad(turn), b = THREE.MathUtils.degToRad(up)
      stage.camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(960).add(WHOLE); controls.update()
      api.current = {
        show, open, screen: (name) => screen(name === 'knob' ? handle.arc.knob : body.joints[name]), arc: () => handle.arc?.points.map((p) => ({ angle: p.angle, ...screen(p.at) })),
        look: (name) => goTo(name, controls.target, stage.camera.position.distanceTo(controls.target)),
        whole: (name) => goTo(name, ...framing(now.current.poses, name, stage.camera)),
        near: (joint) => goTo(null, body.joints[joint] ?? WHOLE, 430),
        info: () => stage.renderer.info,
      }
      show(now.current.pose); setState('ready')
    }).catch((e) => { console.error(e); if (live) setState('failed') })

    return () => {
      live = false; cancelAnimationFrame(frame); api.current = null
      cleanup.forEach((f) => f()); controls?.dispose(); handle?.dispose(); body?.dispose(); file?.dispose()
      stage?.dispose(); stage?.renderer.forceContextLoss(); canvas.remove()
    }
  }, [api])

  useEffect(() => { if (!playing) api.current?.show(pose) }, [api, pose, start, active, playing, state])
  useEffect(() => { if (state === 'ready') { if (close) api.current.near(close); else api.current.whole(view.name) } }, [api, view, close, state])
  useEffect(() => { if (state === 'ready') onTurned?.(api.current.open()) }, [api, active, state]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative h-full w-full">
      <div ref={wrap} className="absolute inset-0" role="img" aria-label={label} />
      {state === 'loading' && <div className="skeleton absolute inset-0 rounded-none" aria-busy="true" />}
      {state === 'failed' && <p className="alert-error absolute inset-x-4 top-4" role="alert">The 3D body could not be shown on this computer. The current editor still works.</p>}
    </div>
  )
}
