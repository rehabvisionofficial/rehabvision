// =============================================================================
// push.js — what this browser can do about notifications, and switching them on
// or off for this browser. Nothing here asks for permission by itself: only
// subscribe() does, from a tap on "Turn on" after the preview.
// =============================================================================

import { api, getToken, networkApi } from '../api.js'

// ready | insecure | install (iPhone/iPad: add to the Home Screen first) | unsupported | denied
export function pushSupport(w = window) {
  if (!w.isSecureContext) return 'insecure'
  const nav = w.navigator
  if (!('serviceWorker' in nav) || !('PushManager' in w) || !('Notification' in w)) {
    // iPadOS calls itself a Mac, but has a touch screen
    const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
    const installed = nav.standalone === true || w.matchMedia?.('(display-mode: standalone)').matches
    return apple && !installed ? 'install' : 'unsupported'
  }
  return w.Notification.permission === 'denied' ? 'denied' : 'ready'
}

const registration = () => navigator.serviceWorker.register('/sw.js')
export async function currentSubscription() {
  if (pushSupport() === 'unsupported' || !('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return (await reg?.pushManager?.getSubscription()) ?? null
}

const toBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0))
const deviceName = () => {
  const ua = navigator.userAgent
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''
  return [browser, os].filter(Boolean).join(' · ')
}

// Call from a tap. Returns { state: 'on', settings } or { state: 'denied' | 'dismissed' }
export async function subscribe(publicKey) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { state: permission === 'denied' ? 'denied' : 'dismissed' }
  await registration()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) })
  const { endpoint, keys } = sub.toJSON()
  return { state: 'on', settings: await api('/me/push', { method: 'POST', body: { endpoint, keys, label: deviceName() } }) }
}

// Off for this browser: the server forgets it first, then the browser does
export async function unsubscribe() {
  const sub = await currentSubscription()
  if (!sub) return null
  const settings = await api('/me/push', { method: 'DELETE', body: { endpoint: sub.endpoint } })
  await sub.unsubscribe()
  return settings
}

// Logging out: the next person on this browser must not get this one's
// notifications. Must run before the login token is thrown away; the browser
// side is dropped even if the server can't be reached (it then forgets the dead
// address at the next send).
export async function detachOnLogout() {
  const token = getToken() // read before anything waits: the caller forgets it next
  if (!token) return
  const sub = await currentSubscription().catch(() => null)
  if (!sub) return
  networkApi('/me/push', { method: 'DELETE', body: { endpoint: sub.endpoint }, token }).catch(() => {})
  sub.unsubscribe().catch(() => {})
}
