// =============================================================================
// both.js — several joints as one movement, on MADE-UP movements only. In the frontend folder:
//   node src/pose/reps/bench/both.js          seeds 401 to 406 (not used while the rules were written)
// "real" = repetitions the plan asks for; everything counted beyond that is wrong. The older counter
// cannot follow two sides at once, so there is nothing to compare with here.
// =============================================================================

import { registerCustomExercises } from '../../angles.js'
import { makeTracker } from '../tracker.js'
import { film, story } from './scenes.js'

const SEEDS = [401, 402, 403, 404, 405, 406], FPS = [10, 15, 24, 30, 60], NOISE = [0.004, 0.008, 0.014]
const J = (movement, side, start, end, how = 'line') => ({ movement, side, start, end, how }), pair = (m, a, b, how) => ['right', 'left'].map((s) => J(m, s, a, b, how))
const quick = { frames: [{}, {}], times: { move: [0, 0.5], hold: [0, 0], back: 0.5 } }
registerCustomExercises([
  { id: 'custom:jack', movement: 'shoulder_elevation', side: 'both', pose: quick, motion: { joints: [...pair('shoulder_elevation', 12, 150), ...pair('hip_abduction', 4, 24)] } },
  { id: 'custom:press', movement: 'shoulder_elevation', side: 'both', motion: { joints: [...pair('shoulder_elevation', 12, 160), ...pair('elbow_flexion', 10, 125, 'path')] } },
  { id: 'custom:cross', movement: 'shoulder_elevation', side: 'right', motion: { joints: [J('shoulder_elevation', 'right', 20, 100), J('hip_flexion_extension', 'left', 16, 48)] } },
])
const REST = { rShoulderAbd: 10, lShoulderAbd: 10, rElbow: 10, lElbow: 10, rHipAbd: 4, lHipAbd: 4, rShoulder: 0, lShoulder: 0, rHip: 0, lHip: 0, rKnee: 0, lKnee: 0, trunk: 0 }
const two = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [['r' + k, v], ['l' + k, v]])), UP = two({ ShoulderAbd: 152, HipAbd: 25 })
const go = (poses, n, out, back, rest) => (s) => { for (let i = 0; i < n; i++) for (const p of poses) s.go(p, out).go(REST, back).wait(rest) }
const curlPress = (s) => { for (let i = 0; i < 4; i++) s.go(two({ Elbow: 125 }), 1).go(two({ Elbow: 15, ShoulderAbd: 162 }), 1.2).go(two({ Elbow: 125, ShoulderAbd: 10 }), 1.2).go(REST, 1).wait(0.5) }
const P = {
  raise: { exerciseId: 'standing_shoulder_abduction', side: 'both', startAngle: 10, targetAngle: 90 }, curl: { exerciseId: 'standing_bicep_curl', side: 'both', startAngle: 10, targetAngle: 95 },
  turns: { exerciseId: 'standing_shoulder_abduction', side: 'both', rhythm: 'alternating', startAngle: 10, targetAngle: 90 }, march: { exerciseId: 'standing_hip_flexion', side: 'both', rhythm: 'alternating', startAngle: 0, targetAngle: 60 },
  jack: { exerciseId: 'custom:jack', side: 'both', startAngle: 12, targetAngle: 150 }, press: { exerciseId: 'custom:press', side: 'both', startAngle: 12, targetAngle: 160 }, cross: { exerciseId: 'custom:cross', side: 'right', startAngle: 20, targetAngle: 90 },
}
// The angles of 'custom:' exercises are what the camera reads from the figure, as in a demonstration.
// [what is done, plan, real repetitions, the movement, turned from the camera]
const DONE = [
  ['Both arms raised together', P.raise, 4, go([two({ ShoulderAbd: 94 })], 4, 1.2, 1.3, 0.5)],
  ['Both elbows bent together', P.curl, 4, go([two({ Elbow: 112 })], 4, 1.2, 1.3, 0.5)],
  ['Arms raised in turns', P.turns, 4, go([{ rShoulderAbd: 94 }, { lShoulderAbd: 94 }], 4, 1.1, 1.2, 0.4)],
  ['Marching', P.march, 4, go([{ rHip: 66, rKnee: 70 }, { lHip: 66, lKnee: 70 }], 4, 0.9, 0.9, 0.3), 40],
  ['Jumping jacks, calm', P.jack, 6, go([UP], 6, 1, 1, 0.3)],
  ['Jumping jacks, 1 a second', P.jack, 10, go([UP], 10, 0.5, 0.5, 0.02)],
  ['Curl, then press', P.press, 4, curlPress],
  ['Right arm with left leg', P.cross, 4, go([{ rShoulderAbd: 94, lHip: 46 }], 4, 1.2, 1.3, 0.5), 35],
]
const NOT = [
  ['Both arms asked, only one moves', P.raise, 0, go([{ rShoulderAbd: 94 }], 4, 1.2, 1.3, 0.5)],
  ['In turns asked, always the same arm', P.turns, 0, go([{ rShoulderAbd: 94 }], 4, 1.1, 1.2, 0.4)],
  ['Jumping jack without the legs', P.jack, 0, go([two({ ShoulderAbd: 152 })], 6, 0.6, 0.6, 0.2)],
  ['Jumping jack without the arms', P.jack, 0, go([two({ HipAbd: 25 })], 6, 0.6, 0.6, 0.2)],
  ['Jumping jack with one arm', P.jack, 0, go([{ ...UP, lShoulderAbd: 12 }], 6, 0.6, 0.6, 0.2)],
  ['Arm without the other leg', P.cross, 0, go([{ rShoulderAbd: 94 }], 4, 1.2, 1.3, 0.5), 35],
  ['Press without the curl', P.press, 0, go([two({ ShoulderAbd: 162 })], 4, 1.2, 1.3, 0.5)],
]
const run = ([, plan, , build, yaw = 0], fps, noise, seed) => {
  const s = story('armRaise', seed); s.ex.yaw = yaw; s.go(REST, 0.01).wait(1); build(s); s.go(REST, 0.3).wait(1.2)
  const tr = makeTracker(plan); let last; for (const f of film(s, { fps, noise, seed })) last = tr.frame(f)
  return last.reps
}
for (const [title, list] of [['The movement is done', DONE], ['It is not the movement', NOT]]) {
  console.log(`\n${title} (made-up movements, seeds ${SEEDS[0]} to ${SEEDS.at(-1)})`)
  console.table(list.map((d) => {
    const row = { done: d[0], clips: 0, real: 0, counted: 0, missed: 0, extra: 0 }, slow = { missed: 0, extra: 0 }
    for (const seed of SEEDS) for (const fps of FPS) for (const noise of fps === 30 ? NOISE : [0.008]) { const n = run(d, fps, noise, seed); row.clips++; row.real += d[2]; row.counted += n; const m = Math.max(0, d[2] - n), e = Math.max(0, n - d[2]); row.missed += m; row.extra += e; if (fps === 10) { slow.missed += m; slow.extra += e } }
    return { ...row, 'missed at 10 pictures/s': slow.missed }
  }))
}
