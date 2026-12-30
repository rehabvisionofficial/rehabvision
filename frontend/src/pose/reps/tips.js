// =============================================================================
// tips.js — picks ONE sentence for the patient, or none. The texts are in i18n/care/*.js
// (coach.tips); a tip is only its key. Rules:
//   - the most important first, and a new one replaces a shown one only if it matters more
//   - something must be true for a while before it is said, and it stays long enough to read
//   - it only says what was measured; it never asks for more than the plan's target
// Safety ("past the safe range") and "I can't see you" are separate and stay above this.
// =============================================================================

const ORDER = ['interrupted', 'changed', 'slower', 'holdLonger', 'steadyArm', 'steadyTrunk', 'steadyLeg', 'together', 'whole', 'further', 'otherSide', 'nextSide', 'hold', 'returnFully', 'returnStart']
const SHOW = 3500 // ms an event stays
const STEADY = { shoulder: 'steadyArm', elbow: 'steadyArm', trunk: 'steadyTrunk', hip: 'steadyLeg', knee: 'steadyLeg' }

const steady = (joint) => STEADY[String(joint).replace('2', '')] ?? null // shoulder2 = the other shoulder

export function tipFor(attempt) { // what to say about the attempt that just ended
  if (!attempt) return null
  const { reason, detail, counted, notes } = attempt
  if (!counted) {
    if (reason === 'changed') return 'changed'
    if (attempt.kind === 'unverified') return 'interrupted'
    if (reason === 'tooFast' || reason === 'noPath') return 'slower'
    if (reason === 'smallRange') return attempt.measures?.peakProgress > 0.42 ? 'further' : null // a fidget needs no comment
    if (reason === 'holdShort') return 'holdLonger'
    if (reason === 'otherMovement' || reason === 'compensation') return steady(detail)
    if (reason === 'notFullyBack') return 'returnFully'
    if (reason === 'notTogether') return 'together'
    return null
  }
  const moved = notes.find((n) => n.note === 'compensation')
  return moved ? steady(moved.joint) : null
}

// whole: several joints are one movement (group.js), so the sentence is not only about hips and knees
export function makeTips(config, { whole = false } = {}) {
  let shown = null // { key, until }
  const since = {} // when each lasting condition began
  const lasting = (key, on, t, wait) => { if (!on) { since[key] = null; return false } since[key] ??= t; return t - since[key] >= wait }

  function next({ t, state, attempt, live }, other) {
    const found = []
    const event = whole && tipFor(attempt) === 'together' ? 'whole' : tipFor(attempt); if (event) found.push([event, SHOW])
    if (live.changed) found.push(['changed', SHOW])
    if (lasting('returnStart', state === 'waiting' && live.seen && !live.inZone, t, 1500)) found.push(['returnStart', 1200])
    if (lasting('returnFully', state === 'out' && live.pumped, t, 200)) found.push(['returnFully', 2000])
    if (lasting('hold', state === 'holding' && config.holdMs > 0, t, 250)) found.push(['hold', 400])
    if (lasting('otherSide', state === 'ready' && live.inZone && other > 0.6, t, 700)) found.push(['otherSide', 2000])
    found.sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))
    const best = found[0]
    if (best && (!shown || t >= shown.until || ORDER.indexOf(best[0]) <= ORDER.indexOf(shown.key))) shown = { key: best[0], until: t + best[1] }
    else if (shown && t >= shown.until) shown = null
    if (shown?.key === 'hold' && state !== 'holding') shown = null
    return shown?.key ?? null
  }
  return { next }
}
