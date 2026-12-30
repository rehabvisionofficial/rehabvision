// =============================================================================
// mannequin.js — the maths behind the body model physios pose with the mouse.
// No React. A pose is one set of joint angles (degrees, 0 = hanging straight
// down / straight) that both views show, so a movement can use both:
//   <s>ShoulderAbd, <s>HipAbd = out to the side (front view; negative = across)
//   <s>Shoulder, <s>Hip       = forward (side view; negative = back)
//   <s>Elbow, <s>Knee = bend; trunk = forward lean (side view)
//   <s>Ankle = toes up towards the shin (+) or pointed (−) (side view)
//   <s>Wrist = hand bent forward/palm side (+) or back (−); <s>Fingers = curl, 0 open, 90 fist
//   (wrist and fingers show in the 3D view only: Body3D.jsx)
// Each view draws the 3D limb flattened onto its own plane (an arm raised
// forward looks short from the front).
// A recording is { view, side, frames: [pose, ...] } (2–8 positions in order).
// detectMovement() turns it into one of the camera's MOVEMENTS.
// =============================================================================

export const POSE_KEYS = ["rShoulder", "rElbow", "lShoulder", "lElbow", "rHip", "rKnee", "lHip", "lKnee", "trunk",
  "rShoulderAbd", "lShoulderAbd", "rHipAbd", "lHipAbd", "rAnkle", "lAnkle", "rWrist", "lWrist", "rFingers", "lFingers"];
export const NEUTRAL = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
export const MAX_FRAMES = 8;
export const VIEW = { x: -60, y: -60, w: 420, h: 480 };

const UA = 62, FA = 58, TH = 92, SH = 92, TRUNK = 116, FOOT = 34;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const add = (p, v, len) => ({ x: p.x + v.x * len, y: p.y + v.y * len });

export const LIMITS = { trunk: [-30, 90], Shoulder: [-90, 180], ShoulderAbd: [-40, 180], Elbow: [0, 160], Hip: [-45, 140], HipAbd: [-25, 80], Knee: [0, 160], Ankle: [-50, 30], Wrist: [-70, 70], Fingers: [0, 90] };
const limit = (key, v) => {
  const [lo, hi] = LIMITS[key === "trunk" ? "trunk" : key.slice(1)];
  return Math.round(clamp(v, lo, hi)) || 0; // no -0
};

// Older recordings: { start, end }, and front-view Shoulder/Hip meant "out to the side"
export function upgradeRecording(rec) {
  if (!rec) return { view: "side", side: "r", frames: [] };
  if (rec.frames) return rec;
  const fix = (p) => {
    if (!p) return null;
    const q = { ...NEUTRAL, ...p };
    if (rec.view === "front" && p.rShoulderAbd === undefined)
      for (const s of ["r", "l"]) Object.assign(q, { [`${s}ShoulderAbd`]: p[`${s}Shoulder`] ?? 0, [`${s}HipAbd`]: p[`${s}Hip`] ?? 0, [`${s}Shoulder`]: 0, [`${s}Hip`]: 0 });
    return q;
  };
  return { view: rec.view ?? "side", side: rec.side ?? "r", frames: [fix(rec.start), fix(rec.end)].filter(Boolean) };
}

const p0 = (pose, k) => pose[k] ?? 0;

export const FLOOR_Y = 398;
function onFloor(fig) {
  const feet = ["rLeg", "lLeg", "leg", "legBack"].filter((k) => fig.limbs[k]).flatMap((k) => fig.limbs[k].slice(2).map((p) => p.y));
  const dy = FLOOR_Y - Math.max(...feet);
  const move = (p) => ({ x: p.x, y: p.y + dy });
  return {
    head: move(fig.head), neck: move(fig.neck), trunk: fig.trunk.map(move),
    limbs: Object.fromEntries(Object.entries(fig.limbs).map(([k, pts]) => [k, pts.map(move)])),
  };
}

// Points to draw. Front: the person faces you (their right is on your left).
// Side: facing right; the chosen side in front, the other side faded behind.
// Top: seen from above, facing the bottom of the screen (their right on your left).
export function figure(pose, view, side = "r") {
  if (view === "top") return topFigure(pose);
  return onFloor(view === "front" ? frontFigure(pose) : sideFigure(pose, side));
}

// From above: a segment's out-to-side part (x) and forward part (down the screen)
function topFigure(pose) {
  const seg = (a, f, sign) => ({ x: sign * Math.sin(rad(a)) * Math.cos(rad(f)), y: Math.sin(rad(f)) });
  const arm = (S, s, sign) => {
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`);
    const e = add(S, seg(a, f, sign), UA);
    return [S, e, add(e, seg(a, f + p0(pose, `${s}Elbow`), sign), FA)];
  };
  const leg = (H, s, sign) => {
    const a = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`);
    const k = add(H, seg(a, h, sign), TH);
    return [H, k, add(k, seg(a, h - p0(pose, `${s}Knee`), sign), SH)];
  };
  const rS = { x: 108, y: 150 }, lS = { x: 192, y: 150 }, rH = { x: 132, y: 150 }, lH = { x: 168, y: 150 };
  return {
    head: { x: 150, y: 150 }, neck: { x: 150, y: 150 }, trunk: [rS, lS],
    limbs: { rArm: arm(rS, "r", -1), lArm: arm(lS, "l", 1), rLeg: leg(rH, "r", -1), lLeg: leg(lH, "l", 1) },
  };
}

// Top-view drag: keep how high the limb is raised, turn it around the body
// (e.g. arm at shoulder height swung from the side to the front).
function swing(pose, abdKey, flexKey, theta, sign) {
  const a = p0(pose, abdKey), f = p0(pose, flexKey);
  const vert = Math.cos(rad(a)) * Math.cos(rad(f)); // downward part, unchanged
  const h = Math.sqrt(Math.max(0, 1 - vert * vert)); // horizontal reach
  const F = h * Math.cos(rad(theta)), L = h * sign * Math.sin(rad(theta));
  return { [flexKey]: limit(flexKey, deg(Math.asin(clamp(F, -1, 1)))), [abdKey]: limit(abdKey, deg(Math.atan2(L, vert))) };
}

// The pose change for dragging handle h to point p
export function dragPatch(pose, h, pivot, p) {
  const theta = deg(Math.atan2(p.x - pivot.x, p.y - pivot.y));
  return h.swing ? swing(pose, h.swing[0], h.swing[1], theta, h.sign) : { [h.key]: limit(h.key, h.angle(pose, theta)) };
}

function frontFigure(pose) {
  // a limb segment: out-to-side angle a, forward angle f (shortens it)
  const seg = (a, f, sign) => ({ x: sign * Math.sin(rad(a)) * Math.cos(rad(f)), y: Math.cos(rad(a)) * Math.cos(rad(f)) });
  const arm = (S, s, sign) => {
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`);
    const e = add(S, seg(a, f, sign), UA);
    return [S, e, add(e, seg(a, f + p0(pose, `${s}Elbow`), sign), FA)];
  };
  const leg = (H, s, sign) => {
    const a = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`);
    const k = add(H, seg(a, h, sign), TH);
    return [H, k, add(k, seg(a, h - p0(pose, `${s}Knee`), sign), SH)];
  };
  const rS = { x: 118, y: 92 }, lS = { x: 182, y: 92 }, rH = { x: 132, y: 208 }, lH = { x: 168, y: 208 };
  return {
    head: { x: 150, y: 50 }, neck: { x: 150, y: 74 }, trunk: [rS, lS, lH, rH],
    limbs: { rArm: arm(rS, "r", -1), lArm: arm(lS, "l", 1), rLeg: leg(rH, "r", -1), lLeg: leg(lH, "l", 1) },
  };
}

function sideFigure(pose, side) {
  const T = p0(pose, "trunk");
  const H = { x: 150, y: 208 };
  const up = { x: Math.sin(rad(T)), y: -Math.cos(rad(T)) };
  const S = add(H, up, TRUNK);
  const head = add(S, up, 42);
  const neck = add(S, up, 16);
  // forward angle u, shortened by the out-to-side angle a, then turned with the trunk
  const seg = (u, a) => {
    const x = Math.sin(rad(u)), y = Math.cos(rad(a)) * Math.cos(rad(u)), c = Math.cos(rad(-T)), s = Math.sin(rad(-T));
    return { x: x * c + y * s, y: -x * s + y * c };
  };
  const arm = (s) => {
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`);
    const e = add(S, seg(f, a), UA);
    return [S, e, add(e, seg(f + p0(pose, `${s}Elbow`), a), FA)];
  };
  const leg = (s) => {
    const a = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`);
    const k = add(H, seg(h, a), TH);
    const ankle = add(k, seg(h - p0(pose, `${s}Knee`), a), SH);
    // the foot: at a right angle to the shin, pointing forward, turned by the ankle
    const d = { x: (ankle.x - k.x) / SH, y: (ankle.y - k.y) / SH };
    const A = rad(p0(pose, `${s}Ankle`));
    const toe = add(ankle, { x: d.y * Math.cos(A) - d.x * Math.sin(A), y: -d.x * Math.cos(A) - d.y * Math.sin(A) }, FOOT);
    return [H, k, ankle, toe];
  };
  const other = side === "r" ? "l" : "r";
  return {
    head, neck, trunk: [S, H],
    limbs: { spine: [H, S, head], arm: arm(side), leg: leg(side), armBack: arm(other), legBack: leg(other) },
  };
}

// Inverse of the flattening: drag direction theta (0 = down, + towards +x)
// back to the angle, given how much the other plane shortens the segment.
const unflatten = (theta, shrink) => {
  const g = Math.abs(shrink) < 0.05 ? (shrink < 0 ? -0.05 : 0.05) : shrink;
  return deg(Math.atan2(Math.sin(rad(theta)) * Math.sign(g), Math.cos(rad(theta)) / Math.abs(g) * Math.sign(g)));
};
const cosd = (d) => Math.cos(rad(d));

// Draggable handles: joint (pose key), limb, pivot point, dragged point, and
// how a drag direction becomes the joint angle.
export function handles(view, side = "r") {
  if (view === "top") {
    return [["r", -1], ["l", 1]].flatMap(([s, sign]) => [
      { key: `${s}ShoulderAbd`, limb: `${s}Arm`, pivot: 0, tip: 1, sign, swing: [`${s}ShoulderAbd`, `${s}Shoulder`] },
      { key: `${s}HipAbd`, limb: `${s}Leg`, pivot: 0, tip: 1, sign, swing: [`${s}HipAbd`, `${s}Hip`] },
    ]);
  }
  if (view === "front") {
    const hs = [];
    for (const [s, sign] of [["r", -1], ["l", 1]]) {
      hs.push(
        { key: `${s}ShoulderAbd`, limb: `${s}Arm`, pivot: 0, tip: 1, angle: (p, th) => frontAngle(sign * th, p0(p, `${s}Shoulder`)) },
        { key: `${s}HipAbd`, limb: `${s}Leg`, pivot: 0, tip: 1, angle: (p, th) => frontAngle(sign * th, p0(p, `${s}Hip`)) },
      );
    }
    return hs;
  }
  const s = side;
  const local = (p, th) => th + p0(p, "trunk");
  return [
    { key: "trunk", limb: "spine", pivot: 0, tip: 2, angle: (_p, th) => wrap(180 - th) },
    { key: `${s}Shoulder`, limb: "arm", pivot: 0, tip: 1, angle: (p, th) => unflatten(local(p, th), cosd(p0(p, `${s}ShoulderAbd`))) },
    { key: `${s}Elbow`, limb: "arm", pivot: 1, tip: 2, angle: (p, th) => wrap(unflatten(local(p, th), cosd(p0(p, `${s}ShoulderAbd`))) - p0(p, `${s}Shoulder`)) },
    { key: `${s}Hip`, limb: "leg", pivot: 0, tip: 1, angle: (p, th) => unflatten(local(p, th), cosd(p0(p, `${s}HipAbd`))) },
    { key: `${s}Knee`, limb: "leg", pivot: 1, tip: 2, angle: (p, th) => wrap(p0(p, `${s}Hip`) - unflatten(local(p, th), cosd(p0(p, `${s}HipAbd`)))) },
    { key: `${s}Ankle`, limb: "leg", pivot: 2, tip: 3, angle: (p, th) => wrap(th - shinDir(p, s) - 90) },
  ];
}
// Direction of the shin (knee -> ankle) in the side view, same convention as a drag (0 = down)
function shinDir(pose, s) {
  const [, k, a] = sideFigure(pose, s).limbs.leg;
  return deg(Math.atan2(a.x - k.x, a.y - k.y));
}
// front: the segment is (sin a·cos f, cos a·cos f); when cos f < 0 it points the other way
const frontAngle = (th, f) => (cosd(f) < 0 ? wrap(th + 180) : th);

export function angleFromDrag(pose, h, pivot, p) {
  const theta = deg(Math.atan2(p.x - pivot.x, p.y - pivot.y));
  return limit(h.key, h.angle(pose, theta));
}

// Sliders for fine-tuning one joint group: [pose key, label key, min, max]
export function sliders(key) {
  const s = key[0], j = key === "trunk" ? "trunk" : key.slice(1).replace("Abd", "");
  const row = (k, label) => [k, label, ...LIMITS[k === "trunk" ? "trunk" : k.slice(1)]];
  if (j === "trunk") return [row("trunk", "cxSlLean")];
  if (j === "Shoulder" || j === "Elbow") return [row(`${s}ShoulderAbd`, "cxSlOut"), row(`${s}Shoulder`, "cxSlFwd"), row(`${s}Elbow`, "cxSlBend")];
  if (j === "Ankle") return [row(`${s}Ankle`, "cxSlAnkle")];
  if (j === "Wrist" || j === "Fingers") return [row(`${s}Wrist`, "cxSlWrist"), row(`${s}Fingers`, "cxSlFingers")];
  return [row(`${s}HipAbd`, "cxSlOut"), row(`${s}Hip`, "cxSlFwd"), row(`${s}Knee`, "cxSlBend")];
}
export const setJoint = (pose, key, v) => ({ ...pose, [key]: limit(key, v) });

export function nudge(pose, key, step) {
  return { ...pose, [key]: limit(key, p0(pose, key) + step) };
}

// "Copy to the other side": the posed side's arm and leg, mirrored
export function copySide(pose, side) {
  const o = side === "r" ? "l" : "r";
  const out = { ...pose };
  for (const k of ["Shoulder", "Elbow", "Hip", "Knee", "ShoulderAbd", "HipAbd", "Ankle", "Wrist", "Fingers"]) out[o + k] = p0(pose, side + k);
  return out;
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export function between(a, b, t) {
  const e = ease(t);
  return Object.fromEntries(POSE_KEYS.map((k) => [k, p0(a, k) + (p0(b, k) - p0(a, k)) * e]));
}
// Playback through all positions: t from 0 to 1 over the whole movement
export function along(frames, t) {
  const n = frames.length - 1;
  const i = Math.min(n - 1, Math.floor(t * n));
  return between(frames[i], frames[i + 1], t * n - i);
}

// What the camera measures for each movement, from one pose
export const MEASURES = {
  shoulder_elevation: (p, s) => deg(Math.acos(cosd(p0(p, `${s}ShoulderAbd`)) * cosd(p0(p, `${s}Shoulder`)))),
  elbow_flexion: (p, s) => p0(p, `${s}Elbow`),
  hip_abduction: (p, s) => Math.max(0, p0(p, `${s}HipAbd`)),
  hip_flexion_extension: (p, s) => Math.abs(p0(p, `${s}Hip`)),
  knee_flexion: (p, s) => p0(p, `${s}Knee`),
  ankle_dorsiflexion: (p, s) => Math.max(0, p0(p, `${s}Ankle`)),
  ankle_plantarflexion: (p, s) => Math.max(0, -p0(p, `${s}Ankle`)),
  wrist_flexion_extension: (p, s) => Math.abs(p0(p, `${s}Wrist`)),
  finger_flexion: (p, s) => p0(p, `${s}Fingers`),
};

// The measurable movement that changes most (at least 10°): start = first
// position, end = the position furthest from it. null if nothing moved enough.
export function detectMovement(rec) {
  const { frames } = upgradeRecording(rec);
  if (!frames || frames.length < 2) return null;
  let best = null;
  for (const s of ["r", "l"]) {
    for (const [movement, m] of Object.entries(MEASURES)) {
      const from = m(frames[0], s);
      const to = frames.map((f) => m(f, s)).reduce((a, b) => (Math.abs(b - from) > Math.abs(a - from) ? b : a), from);
      if (!best || Math.abs(to - from) > Math.abs(best.to - best.from)) best = { movement, side: s === "r" ? "right" : "left", from, to };
    }
  }
  if (Math.abs(best.to - best.from) < 10) return null;
  return { movement: best.movement, side: best.side, startAngle: Math.round(best.from), endAngle: Math.round(best.to) };
}

// A recording built from choices instead of posing: the position's base pose,
// then the movement's joint at the start and end angles. Used for AI drafts
// and to open older template exercises on the body model.
// Lying positions use the upright figure, as physios pose them by hand.
const BASE = { sitting: { rHip: 90, lHip: 90, rKnee: 90, lKnee: 90 } };
// Starting poses physios can pick on the body model
export const PRESETS = { standing: {}, ...BASE };
const JOINT_OF = {
  elbow_flexion: (a) => ["Elbow", a],
  shoulder_elevation: (a) => ["Shoulder", a],
  hip_flexion_extension: (a) => ["Hip", a],
  hip_abduction: (a) => ["HipAbd", a],
  knee_flexion: (a) => ["Knee", a],
  ankle_dorsiflexion: (a) => ["Ankle", a],
  ankle_plantarflexion: (a) => ["Ankle", -a],
  heel_raise: (a) => ["Ankle", -a],
  wrist_flexion_extension: (a) => ["Wrist", a],
  finger_flexion: (a) => ["Fingers", a],
};
const FRONT = ["hip_abduction"];
export function recordingFor({ position, movement, side, startAngle, endAngle }) {
  const s = side === "left" ? "l" : "r";
  const base = { ...NEUTRAL, ...BASE[position] };
  const at = (a) => {
    const [joint, v] = JOINT_OF[movement](Number(a) || 0);
    return setJoint(base, s + joint, v);
  };
  return { view: FRONT.includes(movement) ? "front" : "side", side: s, frames: [at(startAngle), at(endAngle)] };
}
