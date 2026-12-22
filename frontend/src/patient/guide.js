// =============================================================================
// guide.js — what "Guide" says on the Today page. Fixed sentences chosen from
// facts the app has (plan, days, saved sessions, messages): it never answers for
// the physio, judges pain or adds exercise. Pure, so every state is tested.
// Returns { key, icon, action, secondary }: texts are t.care.guide[key].
// =============================================================================

const GAP_DAYS = 14

export function guideState({ connected, today, unread, newPlan, lastActivity, known, now = Date.now() }) {
  if (!connected) return { key: 'connect', icon: 'link', action: 'invite' }
  const s = today.state
  // A person's answer comes before anything the app has to say
  if (unread > 0) return { key: 'reply', icon: 'message', action: 'messages' }
  if (s === 'noPlan') return { key: 'noPlan', icon: 'wait', action: 'team' }
  if (newPlan) return { key: 'newPlan', icon: 'plan', action: 'plan' }
  // Strong pain reported today counts like a stop: no invitation to go on
  if (s === 'stopped' || (today.highPain && s !== 'complete')) return { key: 'stopped', icon: 'saved', action: 'summary' }
  if (['paused', 'notStarted', 'ended'].includes(s)) return { key: s, icon: 'rest', action: 'week' }
  if (s === 'complete' || s === 'goalMet') return { key: s === 'goalMet' ? 'goalMet' : today.skipped ? 'skipped' : 'complete', icon: 'done', action: 'summary' }
  if (s === 'rest') return { key: 'rest', icon: 'rest', action: 'week' }
  if (s === 'interrupted') return { key: 'interrupted', icon: 'go', action: 'resume' }
  const gap = known && lastActivity && now - new Date(lastActivity).getTime() > GAP_DAYS * 86400000
  if (gap) return { key: 'gap', icon: 'plan', action: s === 'due' ? 'start' : 'exercises' }
  return s === 'due' ? { key: 'due', icon: 'go', action: 'start' } : { key: 'unscheduled', icon: 'plan', action: 'exercises' }
}
