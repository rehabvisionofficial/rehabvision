// =============================================================================
// push.js — notifications in this browser (Web Push). Permission is only asked
// after the person has seen the exact text and pressed "Turn on".
// The service worker (public/sw.js) only shows and opens notifications; it does
// not cache or intercept anything.
// =============================================================================

import { api } from '../api'

const toBytes = (b64) => Uint8Array.from(atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0))
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

// 'ready' | 'insecure' | 'ios' (add to the Home Screen first) | 'unsupported' | 'denied'
export function pushSupport() {
  if (!window.isSecureContext) return 'insecure'
  if (ios() && !installed()) return 'ios'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission === 'denied' ? 'denied' : 'ready'
}

// "Edge on Windows": enough to recognise a device in the list, nothing more
export function deviceLabel(ua = navigator.userAgent) {
  const browser = /Edg/.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome|CriOS/.test(ua) ? 'Chrome' : 'Safari'
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Linux'
  return `${browser} (${os})`
}

const current = async () => {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return (await reg?.pushManager?.getSubscription()) ?? null
}
const idOf = async (sub) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint))
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}
// The id of this browser in the account's device list, or null
export const thisDevice = async () => { const sub = await current().catch(() => null); return sub ? idOf(sub) : null }

export async function turnOn(pushKey) {
  if (await Notification.requestPermission() !== 'granted') return { denied: true }
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(pushKey) })
  return api('/reminders/devices', { method: 'POST', body: { subscription: sub.toJSON(), label: deviceLabel() } })
}

// The app was opened here: reminders go to the browser that was used last. Never asks
// for anything and never adds a device by itself.
export async function checkIn() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const sub = await current().catch(() => null)
  if (sub) await api('/reminders/devices', { method: 'POST', body: { subscription: sub.toJSON(), label: deviceLabel(), refresh: true } }).catch(() => {})
}

// Logging out (or turning off here): this browser stops getting this account's reminders
export async function turnOff() {
  const sub = await current().catch(() => null)
  if (!sub) return
  await Promise.allSettled([api('/reminders/devices', { method: 'DELETE', body: { endpoint: sub.endpoint } }), sub.unsubscribe()])
}
