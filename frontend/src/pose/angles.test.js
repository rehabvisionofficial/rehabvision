// Tests for the angle maths and rep counting. Run with:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  jointAngle, flexionAngle, hipAbductionAngle, makeRepCounter, measureAngle, methodFor,
  outsideSafeRange, EXERCISES, MOVEMENTS, ankleDorsiflexion, anklePlantarflexion, heelRaiseAngle, fingerBend,
  registerCustomExercises, modelFor,
} from "./angles.js";
import { MOVEMENTS as SERVER_MOVEMENTS } from "../../../backend/src/data/movements.js";

const p = (x, y, z = 0) => ({ x, y, z });
const close = (actual, expected, tol = 0.5) =>
  assert.ok(Math.abs(actual - expected) <= tol, `expected ~${expected}, got ${actual}`);

// Moves from `from` to `to` and back, `times` times, in 5° steps
function cycles(from, to, times, back = from) {
  const out = [];
  const step = (a, b) => {
    const s = a < b ? 5 : -5;
    for (let v = a; s > 0 ? v <= b : v >= b; v += s) out.push(v);
  };
  for (let i = 0; i < times; i++) { step(from, to); step(to, back); }
  return out;
}
// Feeds the angles to a rep counter, each one held for `hold` camera frames
// (3 frames per 5° step is about 50°/s at 30 fps, a normal rehab pace)
function run(plan, angles, hold = 3) {
  const count = makeRepCounter(plan);
  const done = [];
  let last;
  for (const a of angles) {
    for (let i = 0; i < hold; i++) {
      last = count(a);
      if (last.completed) done.push(last.completed);
    }
  }
  return { reps: last.reps, done };
}

test("jointAngle: right angle and straight line", () => {
  close(jointAngle(p(1, 0), p(0, 0), p(0, 1)), 90);
  close(jointAngle(p(-1, 0), p(0, 0), p(1, 0)), 180);
  assert.equal(jointAngle(p(0, 0), p(0, 0), p(1, 0)), null);
});

test("flexionAngle: straight joint is 0°, right angle is 90°", () => {
  close(flexionAngle(p(0, -1), p(0, 0), p(0, 1)), 0);
  close(flexionAngle(p(0, -1), p(0, 0), p(1, 0)), 90);
});

test("hip abduction: 0° straight down, 30° out, 0° when moving inwards", () => {
  // y points down (like MediaPipe). Right hip at x=0.1, left hip at x=-0.1.
  const shoulder = p(0.1, -0.5), hip = p(0.1, 0), other = p(-0.1, 0);
  const L = 0.45, rad = (d) => (d * Math.PI) / 180;
  close(hipAbductionAngle(shoulder, hip, p(0.1, L), other), 0);
  close(hipAbductionAngle(shoulder, hip, p(0.1 + L * Math.sin(rad(30)), L * Math.cos(rad(30))), other), 30);
  assert.equal(hipAbductionAngle(shoulder, hip, p(0.1 - 0.1, L), other), 0); // inwards
});

test("hip abduction: works with y pointing up, and with a tilted body", () => {
  const flip = (q) => p(q.x, -q.y);
  const L = 0.45, rad = (d) => (d * Math.PI) / 180;
  const knee30 = p(0.1 + L * Math.sin(rad(30)), L * Math.cos(rad(30)));
  close(hipAbductionAngle(flip(p(0.1, -0.5)), flip(p(0.1, 0)), flip(knee30), flip(p(-0.1, 0))), 30);
  // Rotate everything 10° (pelvis tilted): still 30°
  const rot = (q, d = rad(10)) => p(q.x * Math.cos(d) - q.y * Math.sin(d), q.x * Math.sin(d) + q.y * Math.cos(d));
  close(hipAbductionAngle(rot(p(0.1, -0.5)), rot(p(0.1, 0)), rot(knee30), rot(p(-0.1, 0))), 30);
});

test("measureAngle uses the right landmarks for each exercise and side", () => {
  const world = Array.from({ length: 33 }, () => p(0, 0));
  // Right leg bent 90°: hip(24) above knee(26), ankle(28) to the side
  world[24] = p(0, -1); world[26] = p(0, 0); world[28] = p(1, 0);
  close(measureAngle("supine_heel_slide", "right", world), 90);
  // Left side points are all at the origin -> no angle
  assert.equal(measureAngle("supine_heel_slide", "left", world), null);
  assert.equal(measureAngle("unknown", "right", world), null);
  assert.equal(Object.keys(EXERCISES).length, 24);
});

test("bicep curl: straight arm 0°, elbow bent to a right angle 90°", () => {
  const world = Array.from({ length: 33 }, () => p(0, 0));
  // Left arm: shoulder(11) above elbow(13); wrist(15) straight down, then forward
  world[11] = p(0, -1); world[13] = p(0, 0); world[15] = p(0, 1);
  close(measureAngle("standing_bicep_curl", "left", world), 0);
  world[15] = p(1, 0);
  close(measureAngle("standing_bicep_curl", "left", world), 90);
  // A curl from 0° to 130° x2 counts 2 good reps
  const { reps, done } = run({ start: 0, target: 130 }, cycles(0, 130, 2));
  assert.equal(reps, 2);
  assert.ok(done.every((d) => d.reachedTarget));
});

test("every exercise in the catalog JSON has matching angle code and landmark IDs", () => {
  const catalog = JSON.parse(readFileSync(
    new URL("../../../backend/src/data/rehabilitation_exercises_mediapipe.json", import.meta.url), "utf8"));
  const ids = catalog.exercises.map((e) => e.id).sort();
  assert.deepEqual(Object.keys(EXERCISES).sort(), ids);
  for (const e of catalog.exercises) {
    for (const side of ["left", "right"]) {
      assert.deepEqual(EXERCISES[e.id].landmarks[side], e.measurement.mediapipe_ids[side], `${e.id} ${side}`);
    }
  }
});

test("heel slide 0° -> 90° x3: 3 good reps", () => {
  const { reps, done } = run({ start: 0, target: 90 }, cycles(0, 90, 3));
  assert.equal(reps, 3);
  assert.ok(done.every((d) => d.reachedTarget && d.peakAngle === 90));
});

test("seated knee extension 90° -> 0° (angle goes DOWN): 3 good reps", () => {
  const { reps, done } = run({ start: 90, target: 0 }, cycles(90, 0, 3));
  assert.equal(reps, 3);
  assert.ok(done.every((d) => d.reachedTarget && d.peakAngle === 0));
});

test("lenient: patient who only returns to 15° (not 0°) still gets reps", () => {
  const { reps } = run({ start: 0, target: 90 }, [0, ...cycles(15, 90, 3)]);
  assert.equal(reps, 3);
});

test("lenient: reaching 75° of a 90° target counts as good", () => {
  const { done } = run({ start: 0, target: 90 }, cycles(0, 75, 2));
  assert.equal(done.length, 2);
  assert.ok(done.every((d) => d.reachedTarget));
});

test("half-way rep counts but is not good", () => {
  const { done } = run({ start: 0, target: 90 }, cycles(0, 45, 1));
  assert.equal(done.length, 1);
  assert.equal(done[0].reachedTarget, false);
});

test("tiny movements don't count", () => {
  const { reps } = run({ start: 0, target: 90 }, cycles(0, 30, 5));
  assert.equal(reps, 0);
});

test("wobbling around one point doesn't double count", () => {
  const wobble = [0, 40, 80, 90, 60, 25, 21, 24, 19, 22, 18, 25, 20, 0];
  const { reps } = run({ start: 0, target: 90 }, wobble);
  assert.equal(reps, 1);
});

test("shoulder raise 0° -> 120° x2 counts on the way back down", () => {
  const { reps, done } = run({ start: 0, target: 120 }, cycles(0, 120, 2));
  assert.equal(reps, 2);
  assert.ok(done.every((d) => d.peakAngle === 120));
});

test("missing frames (null) are ignored", () => {
  const { reps } = run({ start: 0, target: 90 }, [0, null, 50, null, 90, null, 10], 5);
  assert.equal(reps, 1);
});

test("going past the target and back to it is one rep, not two", () => {
  // Target 90°: up to 110°, back to 85°, up to 105°, back to 80°, then rest
  const angles = [...cycles(0, 110, 1, 85), ...cycles(85, 105, 1, 80), ...cycles(80, 0, 1, 0)];
  const { reps, done } = run({ start: 0, target: 90 }, angles);
  assert.equal(reps, 1);
  assert.equal(done[0].peakAngle, 110);
  assert.ok(done[0].reachedTarget);
});

test("overshoot then back: 3 reps of 0° -> 110° -> 0° with a 90° target count 3", () => {
  const { reps } = run({ start: 0, target: 90 }, cycles(0, 110, 3));
  assert.equal(reps, 3);
});

test("one noisy frame never starts or ends a rep", () => {
  // At rest, a single frame reads 70°: no rep
  assert.equal(run({ start: 0, target: 90 }, [0, 0, 0, 70, 0, 0, 0], 1).reps, 0);
  // Mid-rep, a single frame reads 5°: the rep goes on, then counts once
  const glitch = [...Array(10).fill(90), 5, ...Array(10).fill(90), ...Array(5).fill(0)];
  assert.equal(run({ start: 0, target: 90 }, glitch, 1).reps, 1);
});

test("flickering around the start threshold doesn't count", () => {
  // 44° and 46° alternate around 45° (50% of 90°) without ever holding
  const flicker = [0, 44, 46, 44, 46, 44, 46, 44, 0, 0, 0, 0];
  assert.equal(run({ start: 0, target: 90 }, flicker, 1).reps, 0);
});

test("a jerk faster than any real rep doesn't count", () => {
  // 0° -> 90° -> 0° in 8 frames (about a quarter of a second)
  assert.equal(run({ start: 0, target: 90 }, [0, 90, 90, 90, 0, 0, 0, 0], 1).reps, 0);
});

test("safety range has a 5° margin", () => {
  const plan = { permittedMin: 0, permittedMax: 100 };
  assert.equal(outsideSafeRange(104, plan), false);
  assert.equal(outsideSafeRange(106, plan), true);
  assert.equal(outsideSafeRange(-6, plan), true);
});

// ---- The 10 exercises added in catalog v1.1 ----
const body = () => Array.from({ length: 33 }, () => p(0, 0));

test("hip flexion (knee raise): thigh in line with trunk 0°, thigh forward 90°", () => {
  const w = body();
  // Right side: shoulder(12) above hip(24); knee(26) below, then forward
  w[12] = p(0, -1); w[24] = p(0, 0); w[26] = p(0, 1);
  close(measureAngle("standing_hip_flexion", "right", w), 0);
  w[26] = p(1, 0);
  close(measureAngle("standing_hip_flexion", "right", w), 90);
  // Lying down (straight leg raise): same maths, rotated body
  w[12] = p(-1, 0); w[24] = p(0, 0); w[26] = p(Math.cos(Math.PI / 4), -Math.sin(Math.PI / 4));
  close(measureAngle("supine_straight_leg_raise", "right", w), 45);
});

test("hip extension: leg 20° behind the trunk line reads 20°", () => {
  const w = body(), rad = (d) => (d * Math.PI) / 180;
  w[11] = p(0, -1); w[23] = p(0, 0); w[25] = p(-Math.sin(rad(20)), Math.cos(rad(20)));
  close(measureAngle("standing_hip_extension", "left", w), 20);
});

test("side-lying hip abduction: body rotated 90° (lying) still reads 30°", () => {
  const w = body(), L = 0.45, rad = (d) => (d * Math.PI) / 180;
  // Standing pose with the right leg 30° out, then rotate the whole body 90°
  const stand = { sh: p(0.1, -0.5), hip: p(0.1, 0), knee: p(0.1 + L * Math.sin(rad(30)), L * Math.cos(rad(30))), other: p(-0.1, 0) };
  const rot = (q) => p(-q.y, q.x);
  w[12] = rot(stand.sh); w[24] = rot(stand.hip); w[26] = rot(stand.knee); w[23] = rot(stand.other);
  close(measureAngle("side_lying_hip_abduction", "right", w), 30);
});

test("shoulder abduction and scaption: arm at side 0°, horizontal 90°", () => {
  const w = body();
  // Left: hip(23) below shoulder(11), elbow(13) straight down, then out to the side
  w[23] = p(0, 1); w[11] = p(0, 0); w[13] = p(0, 1);
  close(measureAngle("standing_shoulder_abduction", "left", w), 0);
  w[13] = p(-1, 0);
  close(measureAngle("standing_shoulder_abduction", "left", w), 90);
  // Scaption: arm horizontal but 30° forward (z), still 90° of elevation in 3D
  w[13] = p(-Math.cos(Math.PI / 6), 0, -Math.sin(Math.PI / 6));
  close(measureAngle("standing_shoulder_scaption", "left", w), 90);
});

test("knee exercises reuse knee flexion: prone bend and mini squat read 90° and 45°", () => {
  const w = body(), rad = (d) => (d * Math.PI) / 180;
  w[24] = p(-1, 0); w[26] = p(0, 0); w[28] = p(0, -1); // lying: shank up = 90°
  close(measureAngle("prone_knee_flexion", "right", w), 90);
  w[24] = p(0, -1); w[26] = p(0, 0); w[28] = p(Math.sin(rad(45)), Math.cos(rad(45)));
  close(measureAngle("mini_squat", "right", w), 45);
  close(measureAngle("standing_knee_flexion", "right", w), 45);
});

test("sit to stand 90° -> 0° (angle goes DOWN): 3 good reps", () => {
  const { reps, done } = run({ start: 90, target: 0 }, cycles(90, 0, 3));
  assert.equal(reps, 3);
  assert.ok(done.every((d) => d.reachedTarget));
});

test("every catalog exercise has a name and How-to in all 8 languages", async () => {
  const catalog = JSON.parse(readFileSync(
    new URL("../../../backend/src/data/rehabilitation_exercises_mediapipe.json", import.meta.url), "utf8"));
  const { LANGUAGES } = await import("../i18n/messages.js");
  const { PATIENT_TEXT } = await import("../i18n/patientText.js");
  for (const e of catalog.exercises) {
    for (const lang of ["en", "fr", "ar", "hyw", "es", "de", "it", "tr"]) {
      assert.ok(LANGUAGES[lang].exercises[e.id], `${e.id}: no ${lang} name`);
      if (lang === "en") continue; // English How-to comes from the catalog itself
      const h = PATIENT_TEXT[lang].howTo[e.id];
      assert.ok(h?.setup && h.form?.length && h.camera, `${e.id}: no ${lang} How-to`);
    }
  }
});

test("ankle angles: 0 at a right angle, toes up = dorsiflexion, pointed = plantarflexion", () => {
  const knee = p(0, -0.4), ankle = p(0, 0), heel = p(-0.05, 0.05);
  close(ankleDorsiflexion(knee, ankle, heel, p(0.15, 0.05)), 0);
  const up = p(-0.05 + 0.2 * Math.cos(Math.PI / 9), 0.05 - 0.2 * Math.sin(Math.PI / 9)); // 20° up
  close(ankleDorsiflexion(knee, ankle, heel, up), 20);
  assert.equal(anklePlantarflexion(knee, ankle, heel, up), 0);
  const down = p(-0.05 + 0.2 * Math.cos(Math.PI / 6), 0.05 + 0.2 * Math.sin(Math.PI / 6)); // 30° pointed
  close(anklePlantarflexion(knee, ankle, heel, down), 30);
});

test("heel raise: flat foot 0°, heel above the toes gives the tilt", () => {
  close(heelRaiseAngle(p(0, 0, 0), p(0.2, 0, 0)), 0);
  close(heelRaiseAngle(p(0, -0.1, 0), p(0.1, 0, 0)), 45);
  assert.equal(heelRaiseAngle(p(0, 0.1), p(0.2, 0)), 0); // toes up: not a heel raise
});

test("the website's movements match the server's (keys, joint, view, landmark IDs)", () => {
  assert.deepEqual(Object.keys(MOVEMENTS), Object.keys(SERVER_MOVEMENTS));
  for (const [k, m] of Object.entries(SERVER_MOVEMENTS)) {
    assert.deepEqual({ joint: MOVEMENTS[k].joint, measure: MOVEMENTS[k].measure, view: MOVEMENTS[k].view, ids: MOVEMENTS[k].ids, model: MOVEMENTS[k].model },
      { joint: m.joint, measure: m.measure, view: m.view, ids: m.ids, model: m.model }, k);
  }
});

test("finger bend: flat hand 0°, a right angle at knuckle and middle joint 90°", () => {
  // four fingers fanning out from the wrist, pointing up (y down in world landmarks)
  const flat = [p(0, 0)], fist = [p(0, 0)];
  for (const x of [-0.03, -0.01, 0.01, 0.03]) {
    const at = (k) => p(x * k, -0.08 * k); // straight on from wrist through the knuckle
    flat.push(at(1), at(1.4), at(1.65));
    fist.push(at(1), p(x, -0.08, 0.03), p(x, -0.05, 0.03)); // bent forward at MCP, then down at PIP
  }
  close(fingerBend(flat), 0);
  close(fingerBend(fist), 90, 12); // fingers fan out, so not exactly 90
});

test("finger exercises run on the hand model, body ones on the pose model", () => {
  registerCustomExercises([{ id: "custom:fist", movement: "finger_flexion" }, { id: "custom:wrist", movement: "wrist_flexion_extension" }]);
  assert.equal(modelFor("custom:fist"), "hand");
  assert.equal(modelFor("custom:wrist"), "pose");
  assert.equal(modelFor("supine_heel_slide"), "pose");
});

// ---- Home-programme exercises added in catalog v1.2, read from the 3D body model ----
test("v1.2 exercises read the expected angles from a posed body", async () => {
  const { skeleton3d } = await import("./body3d.js");
  const { NEUTRAL } = await import("./mannequin.js");
  const ID = { 11: "lShoulder", 12: "rShoulder", 13: "lElbow", 14: "rElbow", 15: "lWrist", 16: "rWrist", 23: "lHip", 24: "rHip", 25: "lKnee", 26: "rKnee", 27: "lAnkle", 28: "rAnkle" };
  const world = (pose) => {
    const sk = skeleton3d({ ...NEUTRAL, ...pose }).joints;
    const w = [];
    for (const [i, k] of Object.entries(ID)) w[i] = { x: sk[k].x, y: -sk[k].y, z: sk[k].z }; // world landmarks: y down
    return w;
  };
  close(measureAngle("standing_shoulder_extension", "right", world({ rShoulder: -30 })), 30, 1);
  close(measureAngle("seated_shoulder_flexion", "left", world({ lShoulder: 90 })), 90, 1);
  close(measureAngle("supine_shoulder_flexion", "right", world({ rShoulder: 120 })), 120, 1);
  close(measureAngle("seated_marching", "right", world({ rHip: 110, rKnee: 90 })), 110, 1);
  close(measureAngle("glute_bridge", "left", world({ lHip: 45, lKnee: 90 })), 45, 1);
  close(measureAngle("short_arc_quad", "right", world({ rKnee: 30 })), 30, 1);
  close(measureAngle("wall_squat", "right", world({ rKnee: 60, rHip: 60 })), 60, 1);
  close(measureAngle("wall_push_up", "left", world({ lShoulder: 90, lElbow: 90 })), 90, 1);
});

test("every catalog exercise has recommended angles in the app's convention", () => {
  const catalog = JSON.parse(readFileSync(new URL("../../../backend/src/data/rehabilitation_exercises_mediapipe.json", import.meta.url), "utf8"));
  // the shoulder angle is itself an included angle; knee, elbow and hip values are 180° − the included angle
  const flexion = (e) => e.primary_joint !== "shoulder";
  for (const e of catalog.exercises) {
    const r = e.recommended_angles_deg;
    assert.ok(r, e.id);
    // included angle = 180 − app angle for flexion-type measurements, the same value for the shoulder angle
    const inc = (v) => (flexion(e) ? 180 - v : v);
    assert.deepEqual(r.included_angle_deg, { start: inc(r.start), target: inc(r.target) }, e.id);
  }
});

// Side view of a curl: shoulders one behind the other, the elbow bent `deg` in
// a 640x480 picture, while the 3D points read 30° less (what MediaPipe does).
function curlView(deg, turnedDeg) {
  const arm = (d, len) => {
    const a = (d * Math.PI) / 180;
    return [{ x: 0, y: -len }, { x: 0, y: 0 }, { x: len * Math.sin(a), y: len * Math.cos(a) }];
  };
  const world = [], points = [], t = (turnedDeg * Math.PI) / 180;
  arm(deg - 30, 0.3).forEach((p, i) => { world[[12, 14, 16][i]] = { ...p, z: 0 }; });
  world[11] = { x: world[12].x + 0.35 * Math.cos(t), y: world[12].y, z: 0.35 * Math.sin(t) };
  arm(deg, 100).forEach((p, i) => { points[[12, 14, 16][i]] = { x: (320 + p.x) / 640, y: (240 + p.y) / 480, z: 0 }; });
  return [world, { points, width: 640, height: 480 }];
}

test("elbow exercises filmed from the side use the angle in the picture", () => {
  for (const id of ["standing_bicep_curl", "seated_elbow_flexion"]) {
    close(measureAngle(id, "right", ...curlView(140, 80)), 140, 0.5);
    close(measureAngle(id, "right", ...curlView(140, 40)), 140, 0.5);
    close(measureAngle(id, "right", ...curlView(140, 0)), 110, 0.5);  // facing the camera: 3D only
    close(measureAngle(id, "right", ...curlView(140, 25)), 125, 0.5); // in between: a mix, no jump
    close(measureAngle(id, "right", curlView(140, 80)[0]), 110, 0.5); // no picture given
  }
  // other exercises never look at the picture
  close(measureAngle("wall_push_up", "right", ...curlView(140, 80)), 110, 0.5);
});

test("a full bicep curl reaches the recommended target without a too-far warning", () => {
  const catalog = JSON.parse(readFileSync(new URL("../../../backend/src/data/rehabilitation_exercises_mediapipe.json", import.meta.url), "utf8"));
  const r = catalog.exercises.find((e) => e.id === "standing_bicep_curl").recommended_angles_deg;
  assert.ok(r.target >= 130);
  assert.equal(outsideSafeRange(145, { permittedMin: r.permitted_min, permittedMax: r.permitted_max }), false);
});

test("elbow results carry a new method, so they are not compared with older ones", () => {
  assert.equal(methodFor("standing_bicep_curl"), "mediapipe-2+reps-2");
  assert.equal(methodFor("seated_elbow_flexion"), "mediapipe-2+reps-2");
  assert.equal(methodFor("mini_squat"), "mediapipe-1+reps-2");
});
