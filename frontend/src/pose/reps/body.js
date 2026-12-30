// =============================================================================
// body.js — is this picture believable, is it still the same person, and what do the
// OTHER joints do? Looks at body points only and keeps numbers, never a picture.
//   observe({ t, image, world, width, height }) -> { ok, why, changed, others, at }
//     ok = false: do not use this picture. changed = another person, or the points jumped for good:
//       it then waits until the first person is back, or 5 seconds. It cannot recognise WHO somebody is.
//     others = { shoulder, elbow, hip, knee, otherKnee, trunk } in degrees, null = not observable;
//       shoulder2, elbow2, hip2, knee2 = the same on the other side
//     at = where the trunk is in the picture, in trunk lengths
// =============================================================================

import { flexionAngle, jointAngle } from '../angles.js'

const SEEN = 0.6
const AWAY = 5000 // ms
const PAIRS = [[11, 12], [23, 24], [25, 26], [13, 14]] // left and right shoulder, hip, knee, elbow
const LIMBS = { left: [[11, 13], [13, 15], [23, 25], [25, 27]], right: [[12, 14], [14, 16], [24, 26], [26, 28]] }
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 })

export function makeBody({ side = 'right', points = [] } = {}) {
  const s = side === 'left' ? 0 : 1, id = (n) => n + s, other = (n) => n + 1 - s
  const limbs = LIMBS[side].filter(([a, b]) => points.includes(a) && points.includes(b)) // only the measured limb
  let was = null   // the last believable picture: { t, centre, size, flat }
  let odd = null   // { since, why }: something changed suddenly
  let owner = null // { centre, size, until }: who was measured before a sudden change
  let usual = null // usual length of each measured limb, in metres

  function observe({ t, image, world, width = 4, height = 3 }) {
    const vis = (...ids) => ids.every((i) => (image[i]?.visibility ?? 0) >= SEEN)
    const flat = image.map((p) => p && { x: (p.x * width) / height, y: p.y, v: p.visibility ?? 0 })
    let why = null, now = null
    if ([11, 12, 23, 24].every((i) => flat[i]?.v >= 0.4)) {
      const up = mid(flat[11], flat[12]), low = mid(flat[23], flat[24])
      now = { t, centre: mid(up, low), size: far(up, low) || 0.01, flat }
      if (owner && far(now.centre, owner.centre) < 0.5 * owner.size && Math.abs(Math.log(now.size / owner.size)) < 0.25) { owner = null; was = null; odd = null; usual = null } // the earlier person is back
      if (was && t - was.t < 1000) {
        // Another person, or the model jumped to something else. A real body needs time for this.
        const quick = Math.max(1, ((odd?.since ?? t) - was.t) / 100), grew = now.size / was.size
        if (far(now.centre, was.centre) > 0.45 * was.size * quick) why = 'jumped'
        else if (Math.max(grew, 1 / grew) > 1 + 0.4 * quick) why = 'size'
        else if (swapped(flat, was)) why = 'sides'
      }
    }
    const lengths = limbs.map(([a, b]) => (world[a] && world[b] ? len(world[a], world[b]) : null))
    if (!why && usual && lengths.some((l, i) => l && usual[i] && (l > usual[i] * 1.6 || l < usual[i] * 0.5))) why = 'limb'

    if (why) {
      odd ??= { since: t, why }
      if (t - odd.since < 500) return { ok: false, why: odd.why, others: {}, at: null }
    }
    // It stayed like this for half a second: this is the picture now, but no running attempt goes on in it
    const changed = why ? odd.why : null
    odd = null
    if (changed) { usual = null; if (was && changed !== 'limb') owner ??= { centre: was.centre, size: was.size, until: t + AWAY } }
    if (now) was = now
    if (owner) { // counting goes on when the earlier person is back, or after a while in the new place
      if (t > owner.until) owner = null
      else return { ok: false, why: 'changed', changed, others: {}, at: null }
    }
    usual = lengths.map((l, i) => { const u = usual?.[i]; return l == null ? u ?? null : u == null ? l : u + 0.05 * (l - u) })
    return { ok: true, changed, others: angles(world, vis), at: now && { x: now.centre.x / now.size, y: now.centre.y / now.size } }
  }

  // Did left and right change places since the last picture? Only where they are clearly apart
  function swapped(flat, before) {
    let votes = 0, known = 0
    for (const [l, r] of PAIRS) {
      const L = before.flat[l], R = before.flat[r]
      if ([flat[l], flat[r], L, R].some((p) => !(p?.v >= 0.5)) || far(L, R) < 0.25 * before.size) continue
      known += 1
      if (far(flat[l], R) + far(flat[r], L) < 0.4 * (far(flat[l], L) + far(flat[r], R))) votes += 1
    }
    return known >= 2 && votes === known
  }

  function angles(w, vis) {
    const three = (fn, a, b, c) => (vis(a, b, c) ? fn(w[a], w[b], w[c]) : null)
    let trunk = null
    // The trunk has no fixed neighbour, so this one is measured against the picture's upright: the camera must stand still
    if (vis(id(11), id(23))) {
      const a = vis(11, 12) ? mid(w[11], w[12]) : w[id(11)], b = vis(23, 24) ? mid(w[23], w[24]) : w[id(23)], l = len(a, b)
      if (l > 0) trunk = (Math.acos(Math.max(-1, Math.min(1, (b.y - a.y) / l))) * 180) / Math.PI
    }
    return {
      shoulder: three(jointAngle, id(23), id(11), id(13)), elbow: three(flexionAngle, id(11), id(13), id(15)),
      hip: three(flexionAngle, id(11), id(23), id(25)), knee: three(flexionAngle, id(23), id(25), id(27)),
      otherKnee: three(flexionAngle, other(23), other(25), other(27)), trunk,
      shoulder2: three(jointAngle, other(23), other(11), other(13)), elbow2: three(flexionAngle, other(11), other(13), other(15)),
      hip2: three(flexionAngle, other(11), other(23), other(25)), knee2: three(flexionAngle, other(23), other(25), other(27)),
    }
  }
  return { observe }
}
