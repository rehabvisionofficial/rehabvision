// =============================================================================
// engine.js — decides when a repetition happened. No camera, no React: numbers in, numbers out.
//
//   waiting ──start seen for 250 ms──> ready ──leaves the start──> out ──> target (──> holding)
//      ^                                 ^                                     │
//      │ sight lost, or too long         └── back at the start: judge() ── returning
//      └───────────────────────────────────────────── (lost: paused while the limb is hidden)
//
// A repetition is only ever counted in one place, finish(), when the limb is back at the start
// after the whole way was seen. Touching the target counts nothing by itself.
//
//   const r = makeRecognizer(plan, { movement, recording, profile })
//   r.step({ t, angle, others, at, conf })  one measured picture (angle = null: the limb is not visible)
//   -> { state, reps, completed, attempt, live, tip }
//      completed = { peakAngle, peakProgress, reachedTarget } when one was counted just now
//      attempt   = the last judged attempt, counted or not, when one ended just now
// =============================================================================

import { configFor } from './config.js'
import { makeAngleFilter } from './filter.js'
import { judge, measure, quality } from './judge.js'

const MAX_HISTORY = 2400 // points kept of one attempt: over a minute at 30 a second

export function makeRecognizer(plan, { profile = null, ...options } = {}) {
  const c = configFor(plan, options), span = plan.targetAngle - plan.startAngle, filter = makeAngleFilter()
  const progress = (a) => (a - plan.startAngle) / (span || 1)
  // Resting further back than the planned start is still the start (a straight arm, a plan from 35 degrees)
  const behind = -Math.max(0.6, 45 / c.range)
  const s = { state: 'waiting', reps: 0, zoneSince: null, zoneCount: 0, last: null, pace: 0, before: [], a: null, now: null, needLeave: false, rest: [], calm: [], shiver: [] }

  const setBack = () => { s.state = 'waiting'; s.zoneSince = null; s.zoneCount = 0; s.a = null; s.before = []; s.calm = [] }
  const begin = () => {
    // from the last moment at the start, so the first part of the way belongs to it
    s.a = { history: s.before.map((h) => ({ ...h })), rest: atRest(), peak: 0, valley: null, gaps: 0, hiddenMs: 0, hiddenWay: 0, held: 0, holdFrom: null, dipFrom: null, stage: 0, stageFrom: null, conf: [], pumped: false }
    s.state = 'out'
  }
  // How the person stands at the start: the middle of the last readings there. The other joints are compared with this
  const atRest = () => {
    const middle = (list) => { const v = list.filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null }
    return { p: middle(s.rest.map((h) => h.p)) ?? 0, noise: middle(s.shiver) ?? 0, o: Object.fromEntries(Object.keys(c.others).map((k) => [k, middle(s.rest.map((h) => h.o?.[k]))])) }
  }
  // A relaxed arm is rarely exactly at the planned start angle. If somebody stands still near it for a
  // second, that place counts as the start too. Never further than 42 % of the way, and not when a
  // physiotherapist set the start tolerance. The target never moves.
  function ownStart(t, p) {
    if (c.startTol != null || p < 0.08 || p > 0.42) { s.calm = []; return }
    s.calm.push([t, p]); while (t - s.calm[0][0] > 1000) s.calm.shift()
    const all = s.calm.map((x) => x[1]), lo = Math.min(...all), hi = Math.max(...all)
    if (t - s.calm[0][0] > 850 && s.calm.length > 5 && hi - lo < Math.max(0.05, 5 / c.range)) { c.zone = Math.max(c.zone, Math.min(0.42, (lo + hi) / 2 + 0.1)); c.leave = c.zone + Math.min(0.1, Math.max(0.05, 4 / c.range)); c.minRom = Math.max(c.minRom, c.leave + 0.05) }
  }
  function close(verdict) { // the attempt is over: judged, or broken off
    const a = s.a, m = a.history.length > 1 ? measure(a, c, profile) : null
    const result = verdict ?? judge(m, c, a), from = a.history[0]?.t ?? 0, to = a.history.at(-1)?.t ?? from
    s.a = null
    if (result.counted) s.reps += 1
    const conf = a.conf.length ? a.conf.reduce((x, y) => x + y, 0) / a.conf.length : 1
    return { ...result, from, to, measures: m, quality: m && c.mode !== 'isometric' ? quality(m, c, profile, conf * (1 - Math.min(1, a.hiddenMs / Math.max(1, to - from)))) : null }
  }
  const out = (t, attempt = null, extra = {}) => ({
    t, state: s.state, reps: s.reps, attempt,
    completed: attempt?.counted ? { peakAngle: attempt.measures.peakAngle, peakProgress: attempt.measures.peakProgress, reachedTarget: attempt.measures.reachedTarget } : null,
    live: { ...s.now, inZone: s.zoneSince != null, held: s.a ? s.a.held : 0, pumped: Boolean(s.a?.pumped), since: s.a?.history[0]?.t ?? null, ...extra },
  })

  function step({ t, angle, others = null, at = null, conf = 1, changed = null, why = null }) {
    if (s.now && t <= s.now.t) return out(t)
    const sight = s.last == null ? 0 : t - s.last
    // The usual time between two pictures is not a loss of sight, so a slow camera gets that much on top
    const bridge = c.bridgeMs + Math.min(120, s.pace)
    // Another person, or the points jumped to another body: nothing from before may be continued
    if (changed) {
      const ended = s.a ? close({ counted: false, kind: 'unverified', reason: 'changed', detail: changed, notes: [] }) : null
      filter.reset(); setBack(); s.last = null; s.now = { t }
      return out(t, ended, { changed })
    }
    const f = angle == null ? null : filter.step(t, angle)
    if (!f || f.spike) {
      s.now = { ...s.now, t, raw: angle, seen: false, spike: Boolean(f?.spike), why }
      if (sight > bridge) {
        s.zoneSince = null; s.zoneCount = 0
        if (sight > c.maxGapMs) {
          const ended = s.a ? close({ counted: false, kind: 'unverified', reason: 'lost', notes: [] }) : null
          setBack(); return out(t, ended)
        }
        if (s.a) s.state = 'lost'
      }
      return out(t)
    }

    const p = progress(f.angle), v = f.velocity / (span || 1), r = progress(angle), was = s.now?.p
    if (sight > 0 && sight < 250) s.pace += 0.1 * (sight - s.pace)
    s.last = t
    s.now = { t, raw: angle, angle: f.angle, p, speed: f.velocity, seen: true, spike: false, others }
    const point = { t, p, a: f.angle, r, o: others, at }

    // ---- the limb was hidden for a moment ----
    if (sight > bridge) {
      const way = was == null ? 1 : Math.abs(r - was)
      if (s.a) {
        s.a.gaps += 1; s.a.hiddenMs += sight; s.a.hiddenWay += way
        const reason = sight > c.maxGapMs ? 'lost' : s.a.hiddenWay > c.maxHidden ? 'hiddenWay' : null
        if (reason) { const ended = close({ counted: false, kind: 'unverified', reason, notes: [] }); setBack(); return out(t, ended) }
        if (s.state === 'lost') s.state = 'out'
      } else if (sight > c.maxGapMs || p > c.leave) setBack() // it left the start unseen: begin again there
    }

    const home = p <= c.zone && p >= behind
    if (home) { s.zoneSince ??= t; s.zoneCount += 1 } else { s.zoneSince = null; s.zoneCount = 0 }

    if (c.mode === 'isometric') return isometric(t, p, point)

    if (home) { s.rest.push(point); if (s.rest.length > 40) s.rest.shift() }
    if (home && Math.abs(v) < 0.3) { s.shiver.push(Math.abs(r - p)); if (s.shiver.length > 60) s.shiver.shift() } // how much the camera wavers for this person here
    if (!s.a) ownStart(t, p)
    if (s.state === 'waiting') {
      if (home && t - s.zoneSince >= c.startMs && s.zoneCount >= 3) s.state = 'ready'
    }
    if (s.state === 'ready') {
      if (home) s.before = [point] // the newest moment at the start
      else s.before.push(point)
      while (s.before.length > 60) s.before.shift()
      if (p > c.leave) begin()
      else return out(t)
    } else if (s.a) s.a.history.push(point)
    if (!s.a) return out(t)

    const a = s.a
    a.conf.push(conf); if (a.conf.length > 600) a.conf.shift()
    if (a.history.length > MAX_HISTORY) a.history = a.history.filter((_, i) => i % 2 === 0) // thinner, never shorter
    if (t - a.history[0].t > c.maxRepMs + c.holdMs) { const ended = close({ counted: false, kind: 'interrupted', reason: 'tooLong', notes: [] }); setBack(); return out(t, ended) }

    // ---- which part of the way is this? (the label; the judging looks at the whole attempt again) ----
    a.peak = Math.max(a.peak, p)
    const turned = Math.max(0.1, c.tremor / c.range)
    if (s.state !== 'returning') {
      if (p < a.peak - turned && v < 0) { s.state = 'returning'; a.valley = p }
      else s.state = p >= c.reach ? (c.holdMs && a.held < c.holdMs ? 'holding' : 'target') : 'out'
    } else {
      a.valley = Math.min(a.valley, p)
      if (p > a.valley + Math.max(0.2, turned)) { s.state = 'out'; a.pumped = true } // up again without going back to the start
    }
    // ---- hold: only while the limb is really seen in the target zone ----
    if (p >= c.reach - 0.05) { a.holdFrom ??= t; a.dipFrom = null; a.held = Math.max(a.held, t - a.holdFrom) }
    else if (a.holdFrom != null) { a.dipFrom ??= t; if (t - a.dipFrom > c.holdDipMs) { a.holdFrom = null; a.dipFrom = null } }
    if (sight > bridge) a.holdFrom = p >= c.reach - 0.05 ? t : null
    // ---- positions to pass in order ----
    const next = c.stages?.[a.stage]
    if (next) {
      if (Math.abs(p - next.at) <= 0.12 || (next.at >= 1 && p >= c.reach)) { a.stageFrom ??= t; if (t - a.stageFrom >= (next.holdMs ?? 0)) { a.stage += 1; a.stageFrom = null } } else a.stageFrom = null
    }

    if (c.mode === 'oneWay') {
      if (p >= c.reach && t - (a.holdFrom ?? t) >= Math.max(c.settleMs, c.holdMs)) { const ended = close(); setBack(); return out(t, ended) } // the next one begins at the start again
      if (home && t - s.zoneSince >= c.settleMs && s.zoneCount >= 2) { const ended = close({ counted: false, kind: 'partial', reason: 'smallRange', notes: [] }); s.state = 'ready'; s.before = [point]; return out(t, ended) }
      return out(t)
    }
    if (home && t - s.zoneSince >= c.settleMs && s.zoneCount >= 2) return finish(t, point)
    return out(t)
  }

  // The only place where a full repetition is counted. The limb is at the start, so the next one may begin
  function finish(t, point) {
    const ended = close()
    s.state = 'ready'; s.before = [point]
    return out(t, ended)
  }

  // Hold only: in the target zone for holdMs = one. It must be left before the next one
  function isometric(t, p, point) {
    const there = p >= c.reach - (s.a ? 0.05 : 0)
    if (s.needLeave) { if (p < c.reach - 0.15) { s.needLeave = false; s.state = 'waiting' } return out(t) }
    if (there) {
      if (!s.a) { s.before = [point]; begin(); s.a.holdFrom = t } else s.a.history.push(point)
      s.state = 'holding'; s.a.held = t - s.a.holdFrom; s.a.dipFrom = null
      if (s.a.gaps) { s.a.gaps = 0; s.a.holdFrom = t } // unseen time is not held time
      if (s.a.held >= Math.max(1000, c.holdMs)) { const ended = close({ counted: true, kind: 'valid', reason: null, notes: [] }); s.needLeave = true; s.state = 'ready'; return out(t, ended) }
    } else if (s.a) {
      s.a.dipFrom ??= t
      if (t - s.a.dipFrom > c.holdDipMs) { const ended = close({ counted: false, kind: 'partial', reason: 'holdShort', notes: [] }); s.state = 'waiting'; return out(t, ended) }
    }
    return out(t)
  }

  return { step, config: c, plan }
}

// Left and right in turn: feed both sides' readings; one counts only after the other side's
export function makeAlternating(plans, options = {}) {
  const sides = Object.fromEntries(Object.entries(plans).map(([side, plan]) => [side, makeRecognizer(plan, options)]))
  let last = null, reps = 0
  return {
    step(readings) {
      const done = []
      for (const [side, r] of Object.entries(sides)) {
        const { completed } = r.step(readings[side])
        if (!completed) continue
        const counted = side !== last
        if (counted) { reps += 1; last = side }
        done.push({ side, counted, ...completed })
      }
      return { reps, done }
    },
  }
}
