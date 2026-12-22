// The points of the trend chart, oldest first. `joined` = may be connected to the
// point before: same start angle, same direction, same measuring method.
// Results from before the method was recorded are never joined to newer ones.
import { sessionStats } from '../pose/sessionStats.js'

export function trendPoints(sessions) {
  const pts = sessions.filter((s) => s.source !== 'self_report').map((s) => {
    const st = sessionStats(s)
    return st.bestAngle == null ? null : {
      id: s._id, at: new Date(s.performedAt).getTime(), angle: st.bestAngle, target: s.plan.targetAngle, start: s.plan.startAngle, grows: st.grows,
      total: st.total, good: st.good, planned: st.planned, method: s.method ?? null, version: s.programVersion ?? null, gaps: s.trackingGaps ?? 0,
    }
  }).filter(Boolean).sort((a, b) => a.at - b.at)
  return pts.map((p, i) => ({ ...p, joined: i > 0 && comparable(p, pts[i - 1]) }))
}
export const comparable = (a, b) => a.start === b.start && a.grows === b.grows && a.method === b.method
