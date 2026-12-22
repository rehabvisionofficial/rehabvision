// =============================================================================
// setFlow.js — sets, rests and pauses of one exercise, without any camera or
// screen code. ExerciseCoach sends events and shows the state.
//
//   setup    nothing counts until the person says they are ready
//   steady   waiting until the body has been in view for STEADY_SECONDS
//   active   reps count
//   paused   needs "ready" again (why: 'user' | 'hidden')
//   rest     the prescribed rest counts down, then the next set starts by itself,
//            but only if the body is in view and the page is on screen
//   restOver the rest ended without that: needs "ready"
//   done     every planned set is finished: nothing more is asked for
// =============================================================================

export const STEADY_SECONDS = 2

export const initialFlow = ({ sets = 1, reps, restSeconds = 0 }) =>
  ({ phase: 'setup', set: 1, reps: 0, sets, perSet: reps, restSeconds, restLeft: 0, steady: 0, tracked: false, why: null })

export function setFlow(s, e) {
  switch (e.type) {
    case 'tracking':
      return s.tracked === e.on ? s : { ...s, tracked: e.on, steady: e.on ? s.steady : 0 }
    case 'ready':
      return ['setup', 'paused', 'restOver', 'rest'].includes(s.phase) ? { ...s, phase: 'steady', steady: 0, why: null } : s
    case 'rep': {
      if (s.phase !== 'active') return s
      const reps = s.reps + 1
      if (reps < s.perSet) return { ...s, reps }
      if (s.set >= s.sets) return { ...s, reps, phase: 'done' }
      return { ...s, reps: 0, set: s.set + 1, phase: s.restSeconds > 0 ? 'rest' : 'restOver', restLeft: s.restSeconds }
    }
    case 'pause':
      return ['steady', 'active'].includes(s.phase) ? { ...s, phase: 'paused', why: 'user' } : s.phase === 'rest' ? { ...s, phase: 'restOver' } : s
    case 'hidden': // another tab or app: never carry on in the background
      return ['steady', 'active'].includes(s.phase) ? { ...s, phase: 'paused', why: 'hidden' } : s.phase === 'rest' ? { ...s, phase: 'restOver' } : s
    case 'moreRest':
      return s.phase === 'rest' ? { ...s, restLeft: s.restLeft + 30 } : s.phase === 'restOver' ? { ...s, phase: 'rest', restLeft: 30 } : s
    case 'tick': // once a second
      if (s.phase === 'steady' && s.tracked) return s.steady + 1 >= STEADY_SECONDS ? { ...s, phase: 'active', steady: 0 } : { ...s, steady: s.steady + 1 }
      if (s.phase === 'rest') {
        if (s.restLeft > 1) return { ...s, restLeft: s.restLeft - 1 }
        return { ...s, restLeft: 0, phase: s.tracked ? 'steady' : 'restOver', steady: 0 }
      }
      return s
    default:
      return s
  }
}

// What a stop means for the record. Nothing measured and no health reason: no record.
export function outcomeOf(reason, recorded) {
  if (['pain', 'unwell', 'tired'].includes(reason)) return 'stopped'
  if (recorded > 0) return 'partial'
  return reason === 'other' ? 'stopped' : null
}

// Why the camera didn't start, from the browser's error
export function cameraProblem(error, env = globalThis) {
  if (!env.navigator?.mediaDevices?.getUserMedia) return env.isSecureContext === false ? 'insecure' : 'unsupported'
  return { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', DevicesNotFoundError: 'missing', OverconstrainedError: 'missing', NotReadableError: 'busy', TrackStartError: 'busy', AbortError: 'busy' }[error?.name] ?? 'unknown'
}
