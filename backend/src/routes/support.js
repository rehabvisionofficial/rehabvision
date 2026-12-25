// =============================================================================
// support.js — the AI support assistant in the Help tab (patients and
// physios). The model knows the website from data/supportKnowledge.js.
//   GET  /api/support/status  -> { enabled } (off when OPENROUTER_KEY isn't set)
//   POST /api/support/chat    { messages: [{ role: 'user'|'assistant', content }], lang }
//                             -> { reply, actions: ['billing', ...], handoff }
// The conversation lives in the browser; nothing is stored here. Only the
// person's first name, account type and app language are sent with it.
// When the assistant can't help, `handoff` shows a button that moves the chat
// to the Feedback form (routes/feedback.js), which emails the team.
// =============================================================================

import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { SUPPORT_LANGS, parseReply, supportSystemPrompt } from '../data/supportKnowledge.js'

const router = Router()
router.use(requireAuth)

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
const MAX_MESSAGES = 20        // the last 20 turns are sent to the model
const MAX_CHARS = 1000         // per message from the person
const MAX_ASSISTANT_CHARS = 4000
const TIMEOUT_MS = 100_000     // free models with reasoning can take a minute

export const enabled = () => Boolean(process.env.OPENROUTER_KEY && !process.env.OPENROUTER_KEY.startsWith('['))

// The browser sends the whole conversation each time: check every message
export function validateChat(b = {}) {
  const { messages } = b
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 60) return { error: 'Invalid conversation' }
  const recent = messages.slice(-MAX_MESSAGES)
  for (const m of recent) {
    if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string') return { error: 'Invalid conversation' }
    const limit = m.role === 'user' ? MAX_CHARS : MAX_ASSISTANT_CHARS
    if (!m.content.trim() || m.content.length > limit) return { error: `Write a message of 1 to ${MAX_CHARS} characters` }
  }
  if (recent.at(-1).role !== 'user') return { error: 'Invalid conversation' }
  const lang = Object.hasOwn(SUPPORT_LANGS, b.lang) ? b.lang : 'en'
  const clean = (s) => s.replace(/\[\[|\]\]/g, '').trim()
  return { value: { messages: recent.map((m) => ({ role: m.role, content: m.role === 'user' ? clean(m.content) : m.content.trim() })), lang } }
}

// Per account: 20 questions per 10 minutes and 150 a day (the model is shared and rate-limited)
const usage = new Map() // userId -> [timestamps]
const WINDOWS = [[10 * 60 * 1000, 20], [24 * 3600 * 1000, 150]]
export function overLimit(userId, now = Date.now(), store = usage) {
  const day = WINDOWS.at(-1)[0]
  const list = (store.get(userId) ?? []).filter((t) => now - t < day)
  if (WINDOWS.some(([ms, max]) => list.filter((t) => now - t < ms).length >= max)) { store.set(userId, list); return true }
  list.push(now)
  store.set(userId, list)
  return false
}
setInterval(() => { // forget old counters
  const now = Date.now()
  for (const [k, list] of usage) if (!list.some((t) => now - t < WINDOWS.at(-1)[0])) usage.delete(k)
}, 3600 * 1000).unref()

// Tried in order. Small free models are easily talked into repeating anything,
// so the default list starts with models that held up against prompt injection.
export const DEFAULT_MODELS = ['nvidia/nemotron-3.5-super-vl:free', 'recursive/flint-v1.0:free', 'openrouter/free']
export const models = (env = process.env) =>
  env.OPENROUTER_MODEL?.trim() ? env.OPENROUTER_MODEL.split(',').map((m) => m.trim()).filter(Boolean).slice(0, 3) : DEFAULT_MODELS

// Also used by the AI exercise builder (routes/custom.js)
export async function askModel(system, messages) {
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_KEY}`,
      'Content-Type': 'application/json',
      'X-Title': 'RehabVision support',
    },
    body: JSON.stringify({
      models: models(),
      messages: [{ role: 'system', content: system }, ...messages],
      reasoning: { enabled: true },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(`OpenRouter ${response.status}: ${data?.error?.message ?? 'no details'}`)
  const text = data?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw new Error('OpenRouter: empty answer')
  return text
}

router.get('/status', (req, res) => res.json({ enabled: enabled() }))

router.post('/chat', async (req, res, next) => {
  try {
    if (!enabled()) return res.status(503).json({ error: 'The assistant is not available right now' })
    const { value, error } = validateChat(req.body)
    if (error) return res.status(400).json({ error })
    if (overLimit(String(req.user._id))) return res.status(429).json({ error: 'Too many requests, please try again later' })

    const system = supportSystemPrompt({ role: req.user.role, name: req.user.name, lang: value.lang })
    let text
    try {
      // The free router sometimes picks a busy model: try once more, unless it timed out
      text = await askModel(system, value.messages).catch((e) => {
        if (e.name === 'TimeoutError') throw e
        console.warn('Support assistant retry:', e.message, e.cause?.code ?? '')
        return new Promise((r) => setTimeout(r, 1000)).then(() => askModel(system, value.messages))
      })
    } catch (e) {
      console.error('Support assistant failed:', e.message, e.cause?.code ?? '')
      return res.status(502).json({ error: 'The assistant is not available right now' })
    }
    const out = parseReply(text, req.user.role)
    if (!out.reply) return res.status(502).json({ error: 'The assistant is not available right now' })
    res.json(out)
  } catch (e) {
    next(e)
  }
})

export default router
