// =============================================================================
// harness.js — runs the REAL API on this computer with made-up people only.
// The database is a stand-in that lives in this process (memoryMongo.js), and no
// email, push or file service is configured, so nothing can leave the machine.
//   npm run test:integration
// =============================================================================

import { useMemoryMongo } from './memoryMongo.js'

for (const k of Object.keys(process.env)) if (/^(SMTP|R2|OPENROUTER|VAPID|ADMIN|MONGO_URI|WHISH)/.test(k)) delete process.env[k]

export async function startApi() {
  useMemoryMongo()
  Object.assign(process.env, { MONGO_URI: 'memory', JWT_SECRET: 'integration-test-only-not-a-secret', VERCEL: '1', TRUST_PROXY: 'true', NODE_ENV: 'test' })
  const { app } = await import('../src/server.js')
  const mongoose = (await import('mongoose')).default
  const User = (await import('../src/models/User.js')).default
  const { signToken } = await import('../src/middleware/auth.js')
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
  const base = `http://127.0.0.1:${server.address().port}/api`
  let ip = 0
  const call = (token) => async (method, path, body) => {
    ip += 1 // every request from "another" address, so the rate limiter stays out of the way
    const res = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.${ip >> 8}.${ip & 255}`, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: await res.json().catch(() => null) }
  }
  await call()('GET', '/exercises') // connects
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
  let n = 0
  return {
    base,
    async person(role, name, extra = {}) {
      n += 1
      const user = await User.create({
        name, role, email: `person${n}@example.test`, passwordHash: 'x', emailVerified: true,
        ...(role === 'physio' ? { publicId: `PT-TEST${n}`, verification: { status: 'approved', verifiedUntil: new Date(Date.now() + 200 * 864e5) }, billing: { plan: 'practice', paidUntil: new Date(Date.now() + 90 * 864e5) } } : {}),
        ...extra,
      })
      return { id: String(user._id), user, api: call(signToken(user)) }
    },
    async link(physio, patient) {
      const { body } = await physio.api('POST', '/physio/invites', { label: 'test' })
      const r = await patient.api('PUT', '/patient/physio', { code: body.invite.code })
      if (r.status !== 200) throw new Error(JSON.stringify(r))
      return body.invite
    },
    anonymous: call(),
    async stop() {
      server.closeAllConnections?.()
      await new Promise((r) => server.close(r))
      await mongoose.disconnect()
    },
  }
}
