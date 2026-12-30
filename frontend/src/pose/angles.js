// =============================================================================
// angles.js — the maths behind the coach. No React here, just plain functions:
//   - which body points each exercise uses (MediaPipe landmark IDs)
//   - how to turn those points into a clinical angle (0° = neutral)
//   - how to smooth jittery readings
//   - how to count reps (leniently) and judge them against the physio's target
//
// Exercise IDs match backend/src/data/rehabilitation_exercises_mediapipe.json.
// =============================================================================

// MediaPipe Pose Landmarker finds 33 points on the body, numbered 0–32.
// These are the ones we use (official IDs from Google's documentation).
export const LM = {
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_ELBOW: 13,    R_ELBOW: 14,
  L_WRIST: 15,    R_WRIST: 16,
  L_HIP: 23,      R_HIP: 24,
  L_KNEE: 25,     R_KNEE: 26,
  L_ANKLE: 27,    R_ANKLE: 28,
  L_HEEL: 29,     R_HEEL: 30,
  L_TOE: 31,      R_TOE: 32,   // "foot index": the tip of the foot
};

// Geometric angle at point b (in degrees) formed by a-b-c, using 3D world
// landmarks (meters). Example: hip-knee-ankle gives ~180° for a straight leg.
// World landmarks are better than normalized ones for angles: no image
// aspect-ratio distortion.
export function jointAngle(a, b, c) {
  // Two arrows pointing out from the joint: b->a and b->c
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  // Angle between two arrows: cos(angle) = (v1 · v2) / (|v1| * |v2|)
  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const m1 = Math.hypot(v1.x, v1.y, v1.z); // length of v1
  const m2 = Math.hypot(v2.x, v2.y, v2.z); // length of v2
  if (m1 === 0 || m2 === 0) return null;   // points on top of each other: no angle
  // Clamp to [-1, 1] so tiny rounding errors can't break Math.acos
  const cos = Math.min(1, Math.max(-1, dot / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI; // radians -> degrees
}

// Clinical flexion = 180° − geometric angle, so a straight joint is 0°
// (the convention used in the exercise catalog for knee and elbow).
export function flexionAngle(a, b, c) {
  const g = jointAngle(a, b, c);
  return g == null ? null : 180 - g;
}

// Elbow bend for someone filmed from the side (how the coach asks patients to
// stand). MediaPipe's 3D points read a bent elbow too low: on side-view photos
// of curls, about 125° in the picture came out as 96–100°. Seen from the side,
// the angle in the picture itself is right, so that one is used. It is wrong
// when the person faces the camera (the forearm points at the lens), so it
// fades out to the 3D angle as the shoulders turn towards the camera.
//   world   -> all 33 world landmarks
//   picture -> { points: the 33 normalized landmarks, width, height } in pixels
const FACING_DEG = 15;  // shoulders turned less than this: 3D angle only
const SIDE_ON_DEG = 35; // turned more than this: picture angle only
export function sideViewFlexion(ids, world, picture) {
  const in3d = flexionAngle(...ids.map((i) => world[i]));
  const l = world[LM.L_SHOULDER], r = world[LM.R_SHOULDER];
  const flat = ids.map((i) => picture?.points?.[i]);
  if (in3d == null || !l || !r || flat.some((p) => !p) || !picture.width || !picture.height) return in3d;

  // normalized points are 0–1 on both axes: back to pixels, or a wide picture bends the angle
  const inPicture = flexionAngle(...flat.map((p) => ({ x: p.x * picture.width, y: p.y * picture.height, z: 0 })));
  if (inPicture == null) return in3d;
  const turned = (Math.atan2(Math.abs(l.z - r.z), Math.abs(l.x - r.x)) * 180) / Math.PI;
  const trust = Math.min(1, Math.max(0, (turned - FACING_DEG) / (SIDE_ON_DEG - FACING_DEG)));
  return trust * inPicture + (1 - trust) * in3d;
}

// Hip abduction: how far the thigh (hip -> knee) moves out sideways from its
// neutral "straight down" direction, in the frontal plane (x, y only).
// "Straight down" is measured perpendicular to the line between the two hips,
// so a tilted pelvis doesn't fake abduction. The shoulder tells us which way
// is "down" (away from the trunk). Moving the leg inwards (across the body)
// returns 0.
// Note: this is an estimate, not clinically isolated hip-joint motion.
export function hipAbductionAngle(shoulder, hip, knee, otherHip) {
  // Pelvis line, pointing outwards towards the exercising side
  const pel = { x: hip.x - otherHip.x, y: hip.y - otherHip.y };
  if (Math.hypot(pel.x, pel.y) === 0) return null;

  // Perpendicular to the pelvis line, flipped if needed so it points away
  // from the shoulder (i.e. down the leg)
  let down = { x: -pel.y, y: pel.x };
  const trunkDown = { x: hip.x - shoulder.x, y: hip.y - shoulder.y };
  if (down.x * trunkDown.x + down.y * trunkDown.y < 0) down = { x: -down.x, y: -down.y };

  const thigh = { x: knee.x - hip.x, y: knee.y - hip.y };
  if (Math.hypot(thigh.x, thigh.y) === 0) return null;

  // Leg moving inwards = adduction, not abduction
  if (thigh.x * pel.x + thigh.y * pel.y < 0) return 0;

  const cross = down.x * thigh.y - down.y * thigh.x;
  const dot = down.x * thigh.x + down.y * thigh.y;
  return (Math.atan2(Math.abs(cross), dot) * 180) / Math.PI;
}

// Ankle: angle between the shin (ankle -> knee) and the foot (heel -> toe tip).
// They are ~90° apart when the foot is at a right angle to the shin (0°).
// Toes towards the shin = dorsiflexion, pointed = plantarflexion; each
// returns 0 when the foot goes the other way. Foot points jitter more than the
// knee's: a rough angle, good for counting reps.
function shinFootAngle(knee, ankle, heel, toe) {
  const shin = { x: knee.x - ankle.x, y: knee.y - ankle.y, z: knee.z - ankle.z };
  const zero = { x: 0, y: 0, z: 0 };
  return jointAngle(shin, zero, { x: toe.x - heel.x, y: toe.y - heel.y, z: toe.z - heel.z });
}
export function ankleDorsiflexion(knee, ankle, heel, toe) {
  const g = shinFootAngle(knee, ankle, heel, toe);
  return g == null ? null : Math.max(0, 90 - g);
}
export function anklePlantarflexion(knee, ankle, heel, toe) {
  const g = shinFootAngle(knee, ankle, heel, toe);
  return g == null ? null : Math.max(0, g - 90);
}

// Heel raise: how far the foot (heel -> toe tip) tilts up from flat, with the
// heel above the toes. World landmarks have y pointing down, so "heel higher"
// means a smaller y than the toes. Assumes the camera is held upright.
export function heelRaiseAngle(heel, toe) {
  const flat = Math.hypot(toe.x - heel.x, toe.z - heel.z);
  if (flat === 0 && toe.y === heel.y) return null;
  return Math.max(0, (Math.atan2(toe.y - heel.y, flat) * 180) / Math.PI);
}

// Fingers bending into a fist, from the hand model's 21 points (0 = wrist;
// each finger: knuckle (MCP), middle joint (PIP), end joint (DIP), tip).
// For index, middle, ring and little finger: the average bend at the knuckle
// and at the middle joint. 0° = hand open and flat, about 90° = a full fist.
// Points: [wrist, then MCP, PIP, DIP of each finger]. Thumb not included.
export function fingerBend([wrist, ...f]) {
  const bends = [];
  for (let i = 0; i < 12; i += 3) {
    const [mcp, pip, dip] = f.slice(i, i + 3);
    const a = flexionAngle(wrist, mcp, pip), b = flexionAngle(mcp, pip, dip);
    if (a == null || b == null) return null;
    bends.push((a + b) / 2);
  }
  return bends.reduce((x, y) => x + y, 0) / bends.length;
}

// The exercises from the catalog. For each side: which landmark IDs to
// use, and how to turn them into the clinical angle.
export const EXERCISES = {
  supine_heel_slide: {
    // knee flexion: hip -> knee -> ankle
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  seated_knee_extension: {
    // same knee measurement; the movement goes the other way (bent -> straight)
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  standing_shoulder_forward_flexion: {
    // angle at the shoulder between shoulder->hip and shoulder->elbow:
    // 0° arm at side, ~90° arm in front, ~180° overhead
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  seated_elbow_flexion: {
    // elbow flexion: shoulder -> elbow -> wrist, filmed from the side
    sideView: true,
    landmarks: { left: [11, 13, 15], right: [12, 14, 16] },
    measure: ([shoulder, elbow, wrist]) => flexionAngle(shoulder, elbow, wrist),
  },
  standing_bicep_curl: {
    // bicep curl = elbow flexion with a weight: same shoulder -> elbow -> wrist
    // measurement (the app tracks the angle only, not the weight)
    sideView: true,
    landmarks: { left: [11, 13, 15], right: [12, 14, 16] },
    measure: ([shoulder, elbow, wrist]) => flexionAngle(shoulder, elbow, wrist),
  },
  standing_hip_abduction: {
    // shoulder, hip, knee on the exercising side + the other hip (pelvis reference)
    landmarks: { left: [11, 23, 25, 24], right: [12, 24, 26, 23] },
    measure: ([shoulder, hip, knee, otherHip]) => hipAbductionAngle(shoulder, hip, knee, otherHip),
  },

  // Hip flexion/extension: angle between trunk (hip->shoulder) and thigh (hip->knee);
  // 0° = thigh in line with the trunk. Unsigned, so trunk lean changes it.
  standing_hip_flexion: {
    landmarks: { left: [11, 23, 25], right: [12, 24, 26] },
    measure: ([shoulder, hip, knee]) => flexionAngle(shoulder, hip, knee),
  },
  supine_straight_leg_raise: {
    landmarks: { left: [11, 23, 25], right: [12, 24, 26] },
    measure: ([shoulder, hip, knee]) => flexionAngle(shoulder, hip, knee),
  },
  standing_hip_extension: {
    landmarks: { left: [11, 23, 25], right: [12, 24, 26] },
    measure: ([shoulder, hip, knee]) => flexionAngle(shoulder, hip, knee),
  },
  side_lying_hip_abduction: {
    // same frontal-plane estimate as standing abduction; works lying down
    // because it only uses directions relative to the pelvis and trunk
    landmarks: { left: [11, 23, 25, 24], right: [12, 24, 26, 23] },
    measure: ([shoulder, hip, knee, otherHip]) => hipAbductionAngle(shoulder, hip, knee, otherHip),
  },
  // Knee flexion: hip -> knee -> ankle, 0° = straight leg
  standing_knee_flexion: {
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  prone_knee_flexion: {
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  mini_squat: {
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  sit_to_stand: {
    // ~90° sitting -> 0° standing (the angle goes DOWN, like seated knee extension)
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  // Shoulder elevation: angle at the shoulder between shoulder->hip and
  // shoulder->elbow; 0° arm at side, 90° horizontal. 3D landmarks, so the
  // plane (side or 30° forward) doesn't distort it.
  standing_shoulder_abduction: {
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  standing_shoulder_scaption: {
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  // ---- Home-programme exercises added in catalog v1.2 ----
  // Shoulder: same shoulder-angle measurement (0° arm at side)
  standing_shoulder_extension: {
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  seated_shoulder_flexion: {
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  supine_shoulder_flexion: {
    landmarks: { left: [23, 11, 13], right: [24, 12, 14] },
    measure: ([hip, shoulder, elbow]) => jointAngle(hip, shoulder, elbow),
  },
  // Hip: trunk-thigh angle (sitting reads ~90°, lying with knees bent ~45°)
  seated_marching: {
    landmarks: { left: [11, 23, 25], right: [12, 24, 26] },
    measure: ([shoulder, hip, knee]) => flexionAngle(shoulder, hip, knee),
  },
  glute_bridge: {
    landmarks: { left: [11, 23, 25], right: [12, 24, 26] },
    measure: ([shoulder, hip, knee]) => flexionAngle(shoulder, hip, knee),
  },
  // Knee flexion (0° = straight)
  short_arc_quad: {
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  wall_squat: {
    landmarks: { left: [23, 25, 27], right: [24, 26, 28] },
    measure: ([hip, knee, ankle]) => flexionAngle(hip, knee, ankle),
  },
  // Elbow flexion (0° = straight arm)
  wall_push_up: {
    landmarks: { left: [11, 13, 15], right: [12, 14, 16] },
    measure: ([shoulder, elbow, wrist]) => flexionAngle(shoulder, elbow, wrist),
  },
};

// Landmark IDs an exercise needs on a given side (or null if unknown)
// The hand model's points used for finger bends: wrist, then MCP, PIP, DIP of
// the index, middle, ring and little fingers
const HAND_IDS = [0, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19];

// Movements physios can build their own exercises from (templates and the body
// model). Same keys and landmark IDs as backend/src/data/movements.js (a test
// checks); `measure` names the maths used.
const MEASURES = {
  flexion: ([a, b, c]) => flexionAngle(a, b, c),
  joint: ([a, b, c]) => jointAngle(a, b, c),
  hipAbduction: ([shoulder, hip, knee, otherHip]) => hipAbductionAngle(shoulder, hip, knee, otherHip),
  ankleDorsi: ([knee, ankle, heel, toe]) => ankleDorsiflexion(knee, ankle, heel, toe),
  anklePlantar: ([knee, ankle, heel, toe]) => anklePlantarflexion(knee, ankle, heel, toe),
  heelRaise: ([heel, toe]) => heelRaiseAngle(heel, toe),
  fingers: (points) => fingerBend(points),
};
export const MOVEMENTS = {
  elbow_flexion: { joint: "elbow", measure: "flexion", view: "side", sideView: true, ids: { left: [11, 13, 15], right: [12, 14, 16] } },
  shoulder_elevation: { joint: "shoulder", measure: "joint", view: "front", ids: { left: [23, 11, 13], right: [24, 12, 14] } },
  hip_flexion_extension: { joint: "hip", measure: "flexion", view: "side", ids: { left: [11, 23, 25], right: [12, 24, 26] } },
  hip_abduction: { joint: "hip", measure: "hipAbduction", view: "front", ids: { left: [11, 23, 25, 24], right: [12, 24, 26, 23] } },
  knee_flexion: { joint: "knee", measure: "flexion", view: "side", ids: { left: [23, 25, 27], right: [24, 26, 28] } },
  ankle_dorsiflexion: { joint: "ankle", measure: "ankleDorsi", view: "side", ids: { left: [25, 27, 29, 31], right: [26, 28, 30, 32] } },
  ankle_plantarflexion: { joint: "ankle", measure: "anklePlantar", view: "side", ids: { left: [25, 27, 29, 31], right: [26, 28, 30, 32] } },
  heel_raise: { joint: "ankle", measure: "heelRaise", view: "side", ids: { left: [29, 31], right: [30, 32] } },
  // Wrist bend up or down (either way), from the pose model's rough hand point
  wrist_flexion_extension: { joint: "wrist", measure: "flexion", view: "side", ids: { left: [13, 15, 19], right: [14, 16, 20] } },
  // model "hand": measured with the hand model (ids are its 21 points, same for both hands)
  finger_flexion: { joint: "hand", measure: "fingers", view: "side", model: "hand", ids: { left: HAND_IDS, right: HAND_IDS } },
};

// Makes physio-made exercises ("custom:<id>", from GET /api/custom-exercises)
// measurable by the coach, through their movement. No code per exercise.
export function registerCustomExercises(entries = []) {
  for (const e of entries) {
    const m = MOVEMENTS[e.movement];
    // movement and recording: which other joints belong to it (reps/config.js). Its angle does not depend on them.
    // A plan's own copy of an exercise has no recording: what is already known of it stays
    const pose = e.pose === undefined && EXERCISES[e.id]?.movement === e.movement ? EXERCISES[e.id].recording : e.pose ?? null;
    if (m) EXERCISES[e.id] = { landmarks: m.ids, measure: MEASURES[m.measure], model: m.model, sideView: m.sideView, movement: e.movement, recording: pose, side: e.side, motion: e.motion ?? null, tempo: tempoOf(pose, e.motion?.rhythm === "alternating") };
  }
}

// How quickly the recording was done, in ms, when it says so
function tempoOf(pose, turns) {
  const x = pose?.times; if (!x) return null;
  if (turns) return { out: 1000 * x.move[1], back: 1000 * (x.move[2] ?? x.back) }; // start, right, start, left
  return { out: 1000 * x.move.reduce((a, b) => a + b, 0), back: 1000 * x.back };
}

// The angle of any movement, also of joints that are not an exercise's own (reps/group.js)
export function measureMovement(movement, side, world, picture) {
  const m = MOVEMENTS[movement], ids = m?.ids[side];
  if (!ids) return null;
  const points = ids.map((i) => world[i]);
  if (points.some((p) => !p)) return null;
  return m.sideView ? sideViewFlexion(ids, world, picture) : MEASURES[m.measure](points);
}

// Which model the coach runs for this exercise: "pose" (body) or "hand"
export const modelFor = (exerciseId) => EXERCISES[exerciseId]?.model ?? "pose";

export function landmarksFor(exerciseId, side) {
  return EXERCISES[exerciseId]?.landmarks[side] ?? null;
}

// Version of the way an exercise is measured and its repetitions counted. Saved with
// each result, so results measured differently are never compared as if equal.
// "mediapipe-2": elbow exercises, read from the picture in a side view.
// "+reps-2": repetitions counted by reps/engine.js; without it, by makeRepCounter below.
export const methodFor = (exerciseId) => (EXERCISES[exerciseId]?.sideView ? "mediapipe-2+reps-2" : "mediapipe-1+reps-2");

// Measures the clinical angle for an exercise from MediaPipe world landmarks.
// `picture` (see sideViewFlexion) makes the elbow exercises more accurate;
// without it they use the world landmarks alone.
export function measureAngle(exerciseId, side, world, picture) {
  const ex = EXERCISES[exerciseId];
  const ids = ex?.landmarks[side];
  if (!ids) return null;
  const points = ids.map((i) => world[i]);
  if (points.some((p) => !p)) return null;
  if (ex.sideView) return sideViewFlexion(ids, world, picture);
  return ex.measure(points);
}

// Only trust a frame if all needed landmarks are actually visible.
// MediaPipe gives each point a "visibility" score from 0 to 1; if the knee is
// out of the camera's view, its score is low and the angle would be a guess.
export function visibleEnough(landmarks, idxs, threshold = 0.6) {
  return idxs.every((i) => (landmarks[i]?.visibility ?? 0) >= threshold);
}

// Smooths jittery angles (exponential moving average).
// Each new reading only moves the result `alpha` (30%) of the way towards it,
// so one noisy frame can't make the number jump around.
// Returns a function: call it with each new angle, get back the smoothed angle.
export function makeSmoother(alpha = 0.3) {
  let prev = null; // last smoothed value (remembered between calls)
  return (v) => {
    if (v == null) return prev; // no reading this frame: keep the last value
    prev = prev == null ? v : alpha * v + (1 - alpha) * prev;
    return prev;
  };
}

// ---- Rep counting -----------------------------------------------------------
// Everything is measured as "progress" from the start angle (0) to the
// physio's target angle (1). This works for every exercise, whether the angle
// goes up (heel slide, arm raise) or down (seated knee extension).
//
// Lenient on what counts, strict on when it counts (patients in rehab, and a
// camera that jitters by a few degrees):
//   - a rep STARTS once they get 50% of the way to the target
//   - it COUNTS once they come back to within 20% of the start
//     (they don't need to return all the way)
//   - it's a GOOD rep if it got 80% of the way to the target
//   - going past the target and back towards it is still the SAME rep: only
//     coming back near the start ends it
//   - each change (start, return) must hold for 3 frames in a row, and
//     a rep must last at least 12 frames (~0.4 s), so one noisy frame or a
//     wobble around a threshold never counts as a rep
// The wide gap between 50% and 20% stops small wobbles from counting twice.
export const REP_START_PROGRESS = 0.5;
export const REP_RETURN_PROGRESS = 0.2;
export const REACHED_TARGET_PROGRESS = 0.8;
export const CONFIRM_FRAMES = 3;   // ~0.1 s at 30 frames per second
export const MIN_REP_FRAMES = 12;  // ~0.4 s: faster than any real rehab rep

// Returns a function: call it with each angle (once per camera frame); it
// reports the rep count and, when a rep has just finished, `completed` with
// the furthest angle reached.
export function makeRepCounter({ start, target }) {
  const range = target - start;
  let phase = "rest";        // "rest" (near start) or "active" (doing a rep)
  let reps = 0;
  let streak = 0;            // frames in a row past the next threshold
  let frames = 0;            // frames since the rep started
  let peakProgress = 0;      // furthest progress in the current rep
  let peakAngle = null;      // the angle at that point

  return (angle) => {
    let completed = null;
    if (angle == null || range === 0) return { reps, phase, completed };
    const progress = (angle - start) / range;

    if (phase === "rest") {
      streak = progress >= REP_START_PROGRESS ? streak + 1 : 0;
      if (progress > peakProgress) { peakProgress = progress; peakAngle = angle; }
      if (streak >= CONFIRM_FRAMES) {              // really moving towards the target
        phase = "active";
        streak = 0;
        frames = CONFIRM_FRAMES;
      } else if (streak === 0) {
        peakProgress = 0;                          // not started: forget wobbles
        peakAngle = null;
      }
    } else {
      frames += 1;
      if (progress > peakProgress) {               // new furthest point (past the target too)
        peakProgress = progress;
        peakAngle = angle;
      }
      streak = progress <= REP_RETURN_PROGRESS ? streak + 1 : 0;
      if (streak >= CONFIRM_FRAMES && frames >= MIN_REP_FRAMES) { // came back: one rep done
        phase = "rest";
        streak = 0;
        reps += 1;
        completed = {
          peakAngle: Math.round(peakAngle),
          peakProgress,
          reachedTarget: peakProgress >= REACHED_TARGET_PROGRESS,
        };
        peakProgress = 0;
        peakAngle = null;
      }
    }
    return { reps, phase, completed };
  };
}

// Safety: is the angle outside the physio's permitted range?
// A 5° margin avoids false alarms from measurement noise.
export const SAFETY_MARGIN_DEG = 5;
export function outsideSafeRange(angle, { permittedMin, permittedMax }) {
  return angle < permittedMin - SAFETY_MARGIN_DEG || angle > permittedMax + SAFETY_MARGIN_DEG;
}
