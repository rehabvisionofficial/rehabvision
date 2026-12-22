// =============================================================================
// sampleData.js — the made-up patients in the demo (/demo). Nobody real:
// names and emails are invented (@demo.rehabvision.org is not a real inbox).
// Each has a program built from the catalog's recommended angles, and sessions
// over the last days, so the review list, the workspace and the patient view all
// have something to show. Dates are counted back from the moment the demo starts.
// =============================================================================

import { DEFAULT_TIME_ZONE, localDate } from '../shared/schedule.js'

const DAY = 24 * 3600 * 1000
const TZ = DEFAULT_TIME_ZONE

const ids = {
  lina: '00000000000000000000d001', karim: '00000000000000000000d002', maria: '00000000000000000000d003',
}

// An exercise with the catalog's text and recommended angles (backend JSON
// recommended_angles_deg), with fallbacks so the demo still works with an older server
function exercise(catalog, exerciseId, side, dose, stopCriteria, fallback) {
  const e = catalog?.exercises?.find((x) => x.id === exerciseId)
  const rec = e?.recommended_angles_deg
  const [startAngle, targetAngle, permittedMin, permittedMax] = rec ? [rec.start, rec.target, rec.permitted_min, rec.permitted_max] : fallback
  return {
    exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, ...dose, stopCriteria, clinicalClearance: true,
    name: e?.name ?? exerciseId, lang: 'en', movement: e?.movement, setup: e?.setup, steps: e?.ideal_form, camera: e?.measurement?.preferred_camera_view ?? null, media: [],
  }
}

export function sampleState(catalog, now = Date.now()) {
  const at = (days, hours = 0) => new Date(now - days * DAY - hours * 3600 * 1000).toISOString()
  const day = (days) => localDate(new Date(now - days * DAY), TZ)
  const version = (n, days, exercises, schedule, changes = []) => ({ version: n, effectiveFrom: day(days), timeZone: TZ, exercises, schedule, changes, publishedAt: at(days), physioName: '' })
  const patient = (id, name, programs, more = {}) => ({
    _id: id, name, email: `${name.split(' ')[0].toLowerCase()}@demo.rehabvision.org`, createdAt: at(24), linkedAt: at(21), programs, pauses: [], planSeen: programs.at(-1).version, care: {}, ...more,
  })
  const slide = (sets, reps) => exercise(catalog, 'supine_heel_slide', 'right', { reps, ...(sets > 1 ? { sets, restSec: 30 } : {}) }, 'Sharp pain or swelling in the knee', [15, 90, 0, 90])
  const linaDose = { type: 'weekly', perWeek: 3 }

  let n = 0
  // peaks: the furthest angle of each repetition; reached = at least 80% of the way to the target
  const session = (who, versionNo, exerciseId, side, [start, target], planned, peaks, daysAgo, extra = {}) => {
    const t0 = now - daysAgo * DAY - 3600 * 1000
    const reps = peaks.map((peakAngle, i) => ({ peakAngle, reachedTarget: Math.abs(peakAngle - start) >= 0.8 * Math.abs(target - start), t: t0 + i * 6000 }))
    const e = catalog?.exercises?.find((x) => x.id === exerciseId)
    return {
      _id: `00000000000000000000f${String(++n).padStart(3, '0')}`, patient: who, exerciseId, side, exerciseName: e?.name ?? exerciseId, exerciseLang: 'en',
      plan: { startAngle: start, targetAngle: target, permittedMin: Math.min(start, target), permittedMax: Math.max(start, target), reps: planned },
      reps, totalReps: reps.length, goodReps: reps.filter((r) => r.reachedTarget).length,
      performedAt: new Date(t0).toISOString(), startedAt: new Date(t0).toISOString(), occurrence: localDate(new Date(t0), TZ),
      programVersion: versionNo, source: 'camera', endReason: 'finished', method: 'pose', ...extra,
    }
  }
  const shoulder = [10, 90]
  return {
    patients: [
      // Lina: on track, any three days a week, and her plan grew once
      patient(ids.lina, 'Lina Haddad', [
        version(1, 21, [slide(1, 10)], linaDose),
        version(2, 7, [slide(2, 8), exercise(catalog, 'seated_knee_extension', 'right', { reps: 10 }, 'Sharp pain or the knee giving way', [90, 15, 0, 100])], linaDose, [
          { type: 'changed', exerciseId: 'supine_heel_slide', side: 'right', field: 'reps', from: 10, to: 8 },
          { type: 'changed', exerciseId: 'supine_heel_slide', side: 'right', field: 'sets', from: 1, to: 2 },
          { type: 'changed', exerciseId: 'supine_heel_slide', side: 'right', field: 'restSec', from: 0, to: 30 },
          { type: 'added', exerciseId: 'seated_knee_extension', side: 'right' },
        ]),
      ]),
      // Karim: high pain two days ago, a calmer session since. Both stay visible.
      patient(ids.karim, 'Karim Nassar', [
        version(1, 14, [
          exercise(catalog, 'standing_shoulder_forward_flexion', 'left', { reps: 10 }, 'Sharp pain or pins and needles in the arm', [10, 90, 0, 90]),
          exercise(catalog, 'standing_shoulder_scaption', 'left', { reps: 10 }, 'Sharp pain at the top of the shoulder', [10, 90, 0, 90]),
        ], { type: 'none' }),
      ]),
      // Maria: every day is planned, nothing recorded for ten days
      patient(ids.maria, 'Maria Sarkis', [
        version(1, 14, [
          exercise(catalog, 'sit_to_stand', 'right', { reps: 8 }, 'Dizziness or pain in the hip', [90, 15, 0, 100]),
          exercise(catalog, 'standing_hip_abduction', 'right', { reps: 10 }, 'Pain in the groin or hip', [10, 30, 0, 30]),
        ], { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] }),
      ]),
    ],
    sessions: [
      session(ids.lina, 1, 'supine_heel_slide', 'right', [15, 90], 10, [70, 72, 75, 78, 74, 77, 80, 76, 79, 78], 13, { painScore: 3, difficulty: 'hard' }),
      session(ids.lina, 1, 'supine_heel_slide', 'right', [15, 90], 10, [78, 82, 85, 88, 84, 87, 90, 86, 89, 88], 10, { painScore: 3, difficulty: 'right' }),
      session(ids.lina, 2, 'supine_heel_slide', 'right', [15, 90], 8, [84, 88, 90, 87, 91, 89, 88, 90, 85, 88, 87, 89, 90, 88, 86, 90], 4, { painScore: 2, difficulty: 'right', plan: { startAngle: 15, targetAngle: 90, permittedMin: 0, permittedMax: 90, reps: 8, sets: 2 } }),
      session(ids.lina, 2, 'seated_knee_extension', 'right', [90, 15], 10, [28, 24, 22, 20, 21, 19, 18, 20, 17, 18], 4, { painScore: 2 }),
      session(ids.lina, 2, 'supine_heel_slide', 'right', [15, 90], 8, [88, 91, 90, 92, 93, 90, 91, 92, 89, 90, 91, 92, 90, 93, 91, 90], 2, { painScore: 1, difficulty: 'easy', trackingGaps: 1, lostMs: 4000, plan: { startAngle: 15, targetAngle: 90, permittedMin: 0, permittedMax: 90, reps: 8, sets: 2 } }),
      session(ids.karim, 1, 'standing_shoulder_forward_flexion', 'left', shoulder, 10, [52, 58, 61, 55, 60, 57, 63, 59, 54, 56], 5, { painScore: 4, difficulty: 'hard' }),
      session(ids.karim, 1, 'standing_shoulder_forward_flexion', 'left', shoulder, 10, [60, 66, 72, 64, 70, 68], 2, { painScore: 8, endReason: 'stopped', incident: 'Sharp pain at the front of the shoulder on repetition 6' }),
      session(ids.karim, 1, 'standing_shoulder_scaption', 'left', shoulder, 10, [62, 65, 64, 68, 66, 67, 63, 66, 65, 64], 1, { painScore: 0, difficulty: 'right' }),
      session(ids.maria, 1, 'sit_to_stand', 'right', [90, 15], 8, [22, 18, 20, 16, 19, 17, 18, 20], 10, { painScore: 2 }),
    ],
    messages: [
      { _id: '00000000000000000000a001', patient: ids.lina, from: 'physio', text: 'Well done this week. I added a second exercise.', session: null, sentAt: at(7), seenAt: at(6) },
      { _id: '00000000000000000000a002', patient: ids.karim, from: 'patient', text: 'Should I keep going when the front of my shoulder hurts?', session: '00000000000000000000f007', sentAt: at(2), seenAt: null },
    ],
    notes: [{ _id: '00000000000000000000b001', patient: ids.lina, text: 'Example note: ask about stairs at the next visit.', createdAt: at(7), updatedAt: at(7) }],
    templates: [{
      _id: '00000000000000000000c001', name: 'Knee, first weeks (example)', schedule: linaDose,
      exercises: [slide(1, 10), exercise(catalog, 'seated_knee_extension', 'right', { reps: 8 }, 'Sharp pain or the knee giving way', [90, 15, 0, 100])]
        .map(({ exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, stopCriteria }) => ({ exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, stopCriteria })),
    }],
    skips: [], reviews: [], invites: [], custom: [],
  }
}
