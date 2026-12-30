// =============================================================================
// profile.js — EXPERIMENTAL. What a recording says about HOW the movement goes, as a few numbers:
// the shape of a repetition over time, how long its parts take, which joints move along and which
// stay still, how the person stood, how alike the repetitions were, and what was wrong with the film.
// It is made from the repetitions analyze.js accepted. Nothing is filled in: what was not seen is null.
// It holds no pictures and no body points. The recognition engine can use it (reps/engine.js,
// `profile`), but only to describe a repetition, never to demand the therapist's range or speed.
// =============================================================================

import { MOVEMENTS } from '../pose/angles.js'
import { makeBody } from '../pose/reps/body.js'
import { STEPS, toPath } from '../pose/reps/trajectory.js'
import { TRACKS, median, swapSides } from './analyze.js'

const round = (v, n = 0) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(n)))

// How far the shoulders are turned away from the camera: 0 = facing it, 90 = from the side
function facing(frames) {
  const turns = frames.flatMap(({ image, world }) => {
    const [l, r] = [11, 12]
    if (Math.min(image[l]?.visibility ?? 0, image[r]?.visibility ?? 0) < 0.5) return []
    return [(Math.atan2(Math.abs(world[l].z - world[r].z), Math.abs(world[l].x - world[r].x)) * 180) / Math.PI]
  })
  return round(median(turns))
}

// r: the result of analyze(); all: the recorded frames; swap: left and right were exchanged
export function profileOf(r, all, { swap = false } = {}) {
  if (!r?.ok || !r.good) return null
  const { main, t } = r, good = r.reps.filter((x) => !x.out), warnings = []
  const frames = all.filter((f) => f.t >= t[0] && f.t <= t.at(-1)).map((f) => (swap ? swapSides(f) : f))

  // the shape: each repetition as 21 values from 0 to 1, then the middle one of each
  const paths = good.map((q) => toPath(t.flatMap((x, i) => (x >= q.from && x <= q.to && main.line[i] != null ? [{ t: x, p: (main.line[i] - q.start) / (q.peak - q.start || 1) }] : [])))).filter(Boolean)
  const path = paths.length ? Array.from({ length: STEPS }, (_, i) => round(median(paths.map((p) => p[i])), 2)) : null
  const spread = paths.length > 1 ? round(Math.max(...Array.from({ length: STEPS }, (_, i) => Math.max(...paths.map((p) => p[i])) - Math.min(...paths.map((p) => p[i])))), 2) : null

  // the other joints: do they move along, and when do they get half of the way, compared with the main joint?
  const half = (line, q) => {
    const a = [], times = []; t.forEach((x, i) => { if (x >= q.from && x <= q.peakAt && line[i] != null) { a.push(line[i]); times.push(x) } })
    if (a.length < 4) return null
    const middle = (a[0] + a.at(-1)) / 2, up = a.at(-1) >= a[0], k = a.findIndex((v) => (up ? v >= middle : v <= middle))
    return k < 0 ? null : (times[k] - q.from) / Math.max(1, q.peakAt - q.from)
  }
  const mainHalf = median(good.map((q) => half(main.line, q)).filter((x) => x != null))
  const along = r.also.filter((a) => a.on).map((a) => {
    const line = r.signals.find((s) => s.id === a.id)?.line, h = line ? median(good.map((q) => half(line, q)).filter((x) => x != null)) : null
    return { joint: a.id, range: a.range, later: h == null || mainHalf == null ? null : round(h - mainHalf, 2) } // later: share of the way out, negative = earlier
  })
  const still = r.signals.filter((s) => s !== main && s.side === main.side && s.seen > 0.8 && s.range < 12).map((s) => s.id)
  const twin = r.signals.find((s) => s.movement === main.movement && s.side !== main.side)

  // what was wrong with the film itself
  const body = makeBody({ side: main.side, points: MOVEMENTS[main.movement].ids[main.side] })
  let jumps = 0, places = []
  for (const f of frames) { const o = body.observe(f); if (o.changed || o.why === 'jump' || o.why === 'sides') jumps += 1; if (o.at) places.push(o.at.x) }
  const rate = ((frames.length - 1) * 1000) / (t.at(-1) - t[0]), moved = places.length > 4 ? Math.max(...places) - Math.min(...places) : 0
  if (rate < 12) warnings.push(`The camera gave only about ${Math.round(rate)} pictures a second. More light or a faster device gives a better recording.`)
  if (jumps > frames.length * 0.02) warnings.push('The body points jumped. Check that only one person is in the picture and nothing moves behind them.')
  if (moved > 0.9) warnings.push('The person walked or moved sideways during the recording.')
  if (spread > 0.35) warnings.push('The repetitions were not done in the same rhythm.')
  if (good.some((q) => q.going < 400 || q.back < 400)) warnings.push('Some repetitions were very quick. A calm pace is easier to follow and to measure.')

  const time = (k) => { const v = good.map((q) => q[k]); return { usual: Math.round(median(v)), least: Math.round(Math.min(...v)), most: Math.round(Math.max(...v)) } }
  return {
    version: 1, movement: main.movement, side: main.side, name: TRACKS[main.movement].name,
    start: r.angles.start, end: r.angles.end, up: r.up, repetitions: good.length, path, spread,
    going: time('going').usual, hold: time('hold').usual, back: time('back').usual, times: { going: time('going'), back: time('back') },
    along, still, bothSides: r.both ? round(Math.min(main.range, twin?.range ?? 0) / Math.max(main.range, twin?.range ?? 1), 2) : null,
    facing: facing(frames), seen: round(main.seen, 2), rate: round(rate), warnings,
  }
}
