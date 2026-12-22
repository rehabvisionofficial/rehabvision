// trendData.js — what a line over time may show: one exercise, one side, one way of
// measuring; the target of each day; where the plan changed. No averages across
// exercises and no claim about recovery. Oldest first.
import { sessionStats } from '../pose/sessionStats.js'

export function trendOf(sessions, { exerciseId, side }) {
  const same = sessions.filter((s) => s.exerciseId === exerciseId && s.side === side && s.outcome !== 'skipped')
  const measured = same.filter((s) => (s.source ?? 'camera') === 'camera' && s.reps?.length).sort((a, b) => new Date(a.performedAt) - new Date(b.performedAt))
  const measure = measured.at(-1)?.measure ?? 'pose-angle-1'
  const points = measured.filter((s) => (s.measure ?? 'pose-angle-1') === measure).map((s, i, list) => {
    const st = sessionStats(s)
    const prev = list[i - 1]?.plan
    return {
      id: s._id, at: s.performedAt, furthest: st.bestAngle, average: st.averageAngle, reps: st.total, target: s.plan.targetAngle, start: s.plan.startAngle,
      gaps: s.trackingGaps ?? 0, planChanged: Boolean(prev && (prev.targetAngle !== s.plan.targetAngle || prev.startAngle !== s.plan.startAngle)),
    }
  })
  return { points, unmeasured: same.length - points.length }
}

// The exercises (with side) someone has records of, most recent first
export function exercisesIn(sessions) {
  const seen = new Map()
  for (const s of sessions) { const k = `${s.exerciseId}:${s.side}`; if (!seen.has(k)) seen.set(k, { key: k, exerciseId: s.exerciseId, side: s.side, exerciseName: s.exerciseName }) }
  return [...seen.values()]
}
