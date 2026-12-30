// =============================================================================
// demoBackend.js — the pretend server behind /demo. While the demo is open,
// api.js hands every request to handleDemoRequest() instead of the network,
// so the real pages (patients, exercise editor, invites, My exercises) run
// unchanged on sample patients. Nothing is sent to the server or saved there:
// the sample data lives in this browser only (localStorage, per physio).
//
// A few read-only requests still go to the real server: who am I, the app
// language, the exercise catalog, and the demo status itself. Anything else
// that would touch real data (payments, documents, uploads...) is refused with
// DEMO_BLOCKED, so the demo can never change the physio's real account.
// =============================================================================

import { MOVEMENTS } from '../pose/angles.js'
import { SIDES, checkMotion } from '../shared/motion.js'
import { handleCare } from './demoCare.js'
import { sampleState } from './sampleData.js'

export const DEMO_BLOCKED = 'Not available in the demo'
const PASS_THROUGH = [
  ['GET', /^\/auth\/me$/],
  ['PUT', /^\/auth\/lang$/],
  ['GET', /^\/exercises$/],
  ['GET', /^\/demo$/],
]

// Same values as the server (data/customExercises.js)
const MIN_RANGE_DEG = 10
const POSITIONS = ['standing', 'sitting', 'lying_back', 'lying_front', 'lying_side']
const APP_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']

export class DemoError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}
const fail = (status, message) => { throw new DemoError(message, status) }

const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n / 2)), (b) => b.toString(16).padStart(2, '0')).join('')
const clone = (v) => JSON.parse(JSON.stringify(v))

// ---- State: one sandbox per physio, kept on this device ----------------------
const key = (userId) => `demoState:${userId}`

export function freshState(catalog) {
  return { v: 2, ...sampleState(catalog) }
}

export function loadState(userId, catalog) {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) || 'null')
    if (saved?.v === 2 && Array.isArray(saved.patients)) return saved
  } catch { /* storage blocked or broken: start again */ }
  return freshState(catalog)
}

export function saveState(userId, state) {
  try { localStorage.setItem(key(userId), JSON.stringify(state)) } catch { /* ignore */ }
}

export function clearState(userId) {
  try { localStorage.removeItem(key(userId)) } catch { /* ignore */ }
}

// ---- The same checks as the server, so the demo behaves like the real app ----
const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

const text = (v, max, required = true) => typeof v === 'string' && v.trim().length <= max && (!required || v.trim().length > 0)
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

export function validateCustom(b) {
  if (!b || typeof b !== 'object') return { error: 'Invalid exercise details' }
  if (!text(b.name, 80)) return { error: 'Exercise name is required (max 80 characters)' }
  if (!Object.hasOwn(MOVEMENTS, b.movement)) return { error: 'Unknown movement' }
  if (!['template', 'mannequin', 'ai'].includes(b.source) || !POSITIONS.includes(b.position) || !SIDES.includes(b.side)) {
    return { error: 'Invalid exercise details' }
  }
  if (!isAngle(b.startAngle) || !isAngle(b.endAngle) || Math.abs(b.endAngle - b.startAngle) < MIN_RANGE_DEG) {
    return { error: 'Angles must be numbers from 0 to 180, at least 10° apart' }
  }
  if (!text(b.setup, 400)) return { error: 'The starting position is required (max 400 characters)' }
  if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > 8 || !b.steps.every((s) => text(s, 200))) {
    return { error: 'Add 1 to 8 steps (max 200 characters each)' }
  }
  if (!text(b.camera ?? '', 200, false) || !text(b.equipment ?? '', 100, false)) return { error: 'Invalid exercise details' }
  if (!int(b.holdSeconds ?? 0, 0, 60) || !int(b.defaultReps ?? 10, 1, 100) || !APP_LANGS.includes(b.lang)) return { error: 'Invalid exercise details' }
  const motion = checkMotion(b.motion, { movement: b.movement, side: b.side, isMovement: (m) => Object.hasOwn(MOVEMENTS, m) })
  if (motion === undefined || (b.side === 'both' && b.movement === 'finger_flexion')) return { error: 'Invalid exercise details' }
  return { value: b }
}

function toCatalogEntry(id, b, catalogRequest = 'none') {
  return {
    id, custom: true, name: b.name.trim(), lang: b.lang, movement: b.movement, position: b.position, source: b.source, side: b.side,
    setup: b.setup.trim(), ideal_form: b.steps.map((s) => s.trim()), equipment: (b.equipment ?? '').trim() || null,
    hold_seconds: b.holdSeconds ?? 0, default_reps: b.defaultReps ?? 10,
    illustrative_motion_deg: { start: b.startAngle, end: b.endAngle, label: 'set by the physiotherapist who created this exercise' },
    measurement: { joint: MOVEMENTS[b.movement].joint, mediapipe_ids: MOVEMENTS[b.movement].ids, preferred_camera_view: (b.camera ?? '').trim() || null },
    pose: b.pose ?? null, motion: b.motion ?? null,
    catalogRequest,
  }
}

// ---- The pretend server -----------------------------------------------------
// ctx: { state, save(), catalog, catalogIds: Set, passThrough(path, opts), physio, patientId }
// patientId: the sample patient whose own pages are open (the "Patient view" tab)
export async function handleDemoRequest(path, { method = 'GET', body } = {}, ctx) {
  const route = path.split('?')[0]
  if (PASS_THROUGH.some(([m, re]) => m === method && re.test(route))) return ctx.passThrough(path, { method, body })
  const { state } = ctx
  const done = (value) => { ctx.save(); return clone(value) }

  // Programs, reviews, messages, notes, templates and the patient's own pages
  const care = handleCare(route, new URLSearchParams(path.split('?')[1] ?? ''), method, body, { ctx, fail, done, newId: () => randomHex(24) })
  if (care !== undefined) return care
  if (method === 'GET' && route === '/support/status') return { enabled: false } // the assistant would use the real account
  let m

  // Invites (a sample code: nobody can join a demo)
  if (method === 'GET' && route === '/physio/invites') return clone({ invites: state.invites })
  if (method === 'POST' && route === '/physio/invites') {
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 60) : ''
    const code = `${randomHex(4)}-${randomHex(4)}`.toUpperCase()
    const now = new Date()
    const invite = { _id: randomHex(24), code, label, state: 'open', createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 14 * 86400000).toISOString(), usedAt: null, usedBy: null }
    state.invites.unshift(invite)
    return done({ invite })
  }
  m = route.match(/^\/physio\/invites\/([0-9a-f]{24})$/)
  if (m && method === 'DELETE') {
    const invite = state.invites.find((i) => i._id === m[1] && i.state === 'open')
    if (!invite) fail(404, 'Not found')
    invite.state = 'revoked'
    return done({ invite })
  }

  // My exercises (physio-made)
  if (method === 'GET' && route === '/custom-exercises') return clone({ exercises: state.custom })
  if (method === 'POST' && route === '/custom-exercises') {
    const { error } = validateCustom(body)
    if (error) fail(400, error)
    if (state.custom.length >= 100) fail(400, 'You can create at most 100 exercises')
    const entry = toCatalogEntry(`custom:${randomHex(24)}`, body)
    state.custom.unshift(entry)
    return done({ exercise: entry })
  }
  m = route.match(/^\/custom-exercises\/([0-9a-f]{24})(\/request)?$/)
  if (m) {
    const id = `custom:${m[1]}`
    const i = state.custom.findIndex((c) => c.id === id)
    if (i < 0) fail(404, 'Not found')
    if (method === 'PUT' && !m[2]) {
      const { error } = validateCustom(body)
      if (error) fail(400, error)
      state.custom[i] = toCatalogEntry(id, body, state.custom[i].catalogRequest)
      return done({ exercise: state.custom[i] })
    }
    if (method === 'DELETE' && !m[2]) {
      if (state.patients.some((p) => p.programs.at(-1)?.exercises.some((a) => a.exerciseId === id))) {
        fail(400, 'This exercise is assigned to a patient. Remove it from their plan first.')
      }
      state.custom.splice(i, 1)
      return done({ ok: true })
    }
    if (method === 'POST' && m[2]) {
      if (state.custom[i].catalogRequest === 'pending') fail(400, 'Already sent for review')
      // The review team never sees demo suggestions; the status shows how it works
      state.custom[i].catalogRequest = 'pending'
      return done({ ok: true })
    }
  }

  // Exercise videos, photos and links: none in the demo (uploads would reach the real server)
  if (method === 'GET' && (route === '/resources/mine' || route === '/resources/for-me')) return { resources: [] }

  fail(403, DEMO_BLOCKED)
}
