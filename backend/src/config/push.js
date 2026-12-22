// =============================================================================
// push.js — sending Web Push notifications (npm "web-push", the VAPID standard).
// Off unless VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT are set (see
// backend/.env.example); the app then only offers reminders inside the app.
//
// The text on a lock screen can be read by anyone nearby, so it is always the
// same neutral sentence: no names, exercises, pain, messages or identifiers.
// =============================================================================

const TEXT = {
  en: 'You have an update in RehabVision.',
  fr: 'Vous avez une nouveauté dans RehabVision.',
  ar: 'لديك تحديث في RehabVision.',
  hyw: 'RehabVision-ի մէջ նորութիւն մը ունիք։',
  es: 'Tienes una novedad en RehabVision.',
  de: 'Es gibt Neuigkeiten in RehabVision.',
  it: 'Hai una novità in RehabVision.',
  tr: 'RehabVision’da bir güncellemeniz var.',
}
export const payloadFor = (lang) => ({ title: 'RehabVision', body: TEXT[lang] ?? TEXT.en, lang: TEXT[lang] ? lang : 'en', url: '/?view=reminders' })

const settings = (env = process.env) => {
  const [publicKey, privateKey, subject] = [env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].map((v) => v?.trim())
  return publicKey && privateKey && /^(mailto:|https:\/\/)/.test(subject ?? '') ? { publicKey, privateKey, subject } : null
}
export const pushPublicKey = (env) => settings(env)?.publicKey ?? null

// The browser gives us the address to send to. Only the browsers' own push
// services are accepted, so nobody can make this server call another address.
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/
export function validSubscription(s) {
  if (typeof s?.endpoint !== 'string' || s.endpoint.length > 1000) return false
  let u
  try { u = new URL(s.endpoint) } catch { return false }
  const key = (v) => typeof v === 'string' && /^[\w+/=-]{16,200}$/.test(v)
  return u.protocol === 'https:' && !u.port && !u.username && HOSTS.test(u.hostname) && key(s.keys?.p256dh) && key(s.keys?.auth)
}

// Throws on failure; e.statusCode 404/410 means the browser unsubscribed
export async function sendPush(device, payload, { ttl, topic }) {
  const vapidDetails = settings()
  if (!vapidDetails) throw new Error('Push is not configured')
  const { default: webpush } = await import('web-push')
  await webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify(payload), { vapidDetails, TTL: ttl, topic, timeout: 10000 })
}
