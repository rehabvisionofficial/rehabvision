// =============================================================================
// auth.js — login tokens (JWT) and route protection.
//
// After login/register, the server gives the browser a signed token. The
// browser sends it back on every request as:  Authorization: Bearer <token>
// requireAuth checks the signature, loads the user, and puts it on req.user.
// The admin page (/admin) uses its own short-lived token: requireAdmin.
// =============================================================================

import { createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import * as bcrypt from '../config/passwords.js'
import { accessStage, neverPaid } from '../data/physioStatus.js'
import User from '../models/User.js'

const TOKEN_LIFETIME = '7d'

function secret() {
  const s = process.env.JWT_SECRET
  if (!s || s.startsWith('[')) throw new Error('JWT_SECRET is not set in .env')
  return s
}

// Create a token that proves "this is user X" for 7 days
export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, secret(), { expiresIn: TOKEN_LIFETIME })
}

// Blocks the request unless it carries a valid token for an existing user
// who has confirmed their email (accounts made before the email check have
// no emailVerified value and are let through).
export const requireAuth = (req, res, next) => authenticate(req, res, next, false)

// The same, but also lets in accounts that haven't confirmed their email yet:
// only for what the "check your inbox" screen needs (who am I, send a new link,
// language, log out happens in the browser).
export const requireLogin = (req, res, next) => authenticate(req, res, next, true)

async function authenticate(req, res, next, allowUnconfirmed) {
  const header = req.get('authorization') || ''
  const [scheme, token] = header.split(' ')
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Please log in' })
  }

  let payload
  try {
    payload = jwt.verify(token, secret(), { algorithms: ['HS256'] })
  } catch {
    return res.status(401).json({ error: 'Your session has expired, please log in again' })
  }
  // An admin-page token is not a user login
  if (payload.admin) return res.status(401).json({ error: 'Please log in' })

  try {
    // Load the user fresh from the database, so deleted users are locked out
    const user = await User.findById(payload.sub)
    if (!user) return res.status(401).json({ error: 'Please log in' })
    // Password was reset after this token was issued: log out old devices.
    // (iat is in seconds; compare at second precision so the token issued
    // right after the reset still works.)
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
      return res.status(401).json({ error: 'Your password was changed, please log in again' })
    }
    if (user.banned?.at) return res.status(403).json({ error: 'This account has been suspended' })
    if (user.emailVerified === false && !allowUnconfirmed) return res.status(403).json({ error: 'Please confirm your email address first' })
    req.user = user
    next()
  } catch (e) {
    next(e)
  }
}

// Making exercises and templates needs an approved account, and a payment after
// the first week. Reading and deleting stay open: it is their own data.
export async function requireWorkspace(req, res, next) {
  try {
    if (req.user.role !== 'physio' || !['POST', 'PUT', 'PATCH'].includes(req.method)) return next()
    const stage = await currentStage(req.user)
    if (['demo', 'verify'].includes(stage)) return res.status(403).json({ error: 'Get verified to use this' })
    if (stage === 'pay') return res.status(402).json({ error: 'Choose a plan and pay to continue' })
    next()
  } catch (e) {
    next(e)
  }
}

// The step a physio is on (physioStatus.js). One who already has patients keeps
// seeing them: paused, never locked out.
export async function currentStage(physio) {
  const stage = accessStage(physio)
  return neverPaid(physio) && await User.exists({ role: 'patient', physio: physio._id }) ? 'paused' : stage
}

// Reviewers (verification, aid, payments, catalog suggestions) are the accounts
// whose email is in ADMIN_EMAILS (comma-separated). No one can make themselves a reviewer.
const adminEmails = () => (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const isAdmin = (user) => !!user && adminEmails().includes(user.email)

// --- Admin page (/admin) -----------------------------------------------------
// One login form, two ways in:
//   the shared admin account: ADMIN_USERNAME + ADMIN_PASSWORD_HASH (a bcrypt
//     hash; the password itself is never stored on the server or in the code), or
//   a reviewer's own email + password (ADMIN_EMAILS), so decisions that need two
//     different reviewers (aid above 50%) can still get them.
const ADMIN_TOKEN_LIFETIME = '8h'
export const SHARED_ADMIN_ID = 'admin'
// The token carries this, so changing the admin password ends existing admin sessions
const adminKeyVersion = () => createHash('sha256').update(cleanSetting(process.env.ADMIN_PASSWORD_HASH)).digest('hex').slice(0, 16)
// Failed logins run bcrypt too, so a wrong username takes as long as a wrong password
let dummyHash
const dummy = () => (dummyHash ??= bcrypt.hashSync('not-a-real-password', 10))

// Settings pasted into a hosting dashboard often pick up spaces or quotes:
// "  'abc'  " -> abc
const cleanSetting = (v) => (v ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim()
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/

// Problems with the admin settings, in plain words, for the server log at startup
export function adminSettingsProblems(env = process.env) {
  const user = cleanSetting(env.ADMIN_USERNAME)
  const hash = cleanSetting(env.ADMIN_PASSWORD_HASH)
  if (!user && !hash) return ['ADMIN_USERNAME and ADMIN_PASSWORD_HASH are not set: the shared admin account is off (reviewers in ADMIN_EMAILS can still sign in).']
  const problems = []
  if (!user) problems.push('ADMIN_USERNAME is empty.')
  if (!hash) problems.push('ADMIN_PASSWORD_HASH is empty.')
  else if (!BCRYPT_HASH.test(hash)) problems.push('ADMIN_PASSWORD_HASH is not a bcrypt hash (it should start with $2a$ or $2b$ and be 60 characters). Paste the hash, not the password.')
  return problems
}

// Returns { id, name } for valid admin-page credentials, otherwise null
export async function checkAdminLogin(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 254 || password.length > 200) return null
  const u = username.trim()
  const pw = password.trim() // copy-paste often adds a trailing space or newline
  const ADMIN_USERNAME = cleanSetting(process.env.ADMIN_USERNAME)
  const ADMIN_PASSWORD_HASH = cleanSetting(process.env.ADMIN_PASSWORD_HASH)
  if (ADMIN_USERNAME && ADMIN_PASSWORD_HASH && u === ADMIN_USERNAME) {
    return (await bcrypt.compare(pw, ADMIN_PASSWORD_HASH)) ? { id: SHARED_ADMIN_ID, name: 'Admin' } : null
  }
  if (adminEmails().includes(u.toLowerCase())) {
    const user = await User.findOne({ email: u.toLowerCase() })
    if (user?.passwordHash && (await bcrypt.compare(password, user.passwordHash))) return { id: String(user._id), name: user.name }
    return null
  }
  await bcrypt.compare(password, dummy())
  return null
}

export function signAdminToken({ id, name }) {
  return jwt.sign({ sub: id, name, admin: true, v: adminKeyVersion() }, secret(), { expiresIn: ADMIN_TOKEN_LIFETIME })
}

// Lets the review team through and puts { id, name } on req.admin:
// an admin-page token, or (as before) a reviewer's normal login.
export async function requireAdmin(req, res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ')
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Please log in' })
  let payload
  try {
    payload = jwt.verify(token, secret(), { algorithms: ['HS256'] })
  } catch {
    return res.status(401).json({ error: 'Your session has expired, please log in again' })
  }
  if (!payload.admin) {
    return requireAuth(req, res, () => {
      if (!isAdmin(req.user)) return res.status(403).json({ error: 'Only reviewers can do this' })
      req.admin = { id: String(req.user._id), name: req.user.name }
      next()
    })
  }
  try {
    if (payload.sub === SHARED_ADMIN_ID) {
      // admin password changed or removed since this token was issued
      if (!cleanSetting(process.env.ADMIN_PASSWORD_HASH) || payload.v !== adminKeyVersion()) {
        return res.status(401).json({ error: 'Your session has expired, please log in again' })
      }
    } else {
      // a reviewer's own admin session: still on the team, password unchanged
      const user = await User.findById(payload.sub)
      if (!user || !isAdmin(user)) return res.status(403).json({ error: 'Only reviewers can do this' })
      if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
        return res.status(401).json({ error: 'Your password was changed, please log in again' })
      }
    }
    req.admin = { id: payload.sub, name: payload.name }
    next()
  } catch (e) {
    next(e)
  }
}

// For routes both users and the admin page use (opening a physio's document):
// an admin-page token goes through requireAdmin (req.user = null); anything else requireAuth.
export function requireUserOrAdmin(req, res, next) {
  const [, token] = (req.get('authorization') || '').split(' ')
  if (token && jwt.decode(token)?.admin) {
    req.user = null
    return requireAdmin(req, res, next)
  }
  return requireAuth(req, res, next)
}

// Use after requireAuth: only lets one role through (e.g. requireRole('physio'))
export function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: `Only ${role} accounts can do this` })
    }
    next()
  }
}
