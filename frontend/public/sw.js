// =============================================================================
// sw.js — shows RehabVision notifications and opens the app when one is tapped.
// That is all it does: it never stores pages or answers from the server, so no
// health data is kept here. The text comes ready from the server and is always
// the same general sentence (backend/src/data/reminders.js).
// =============================================================================

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data?.json() ?? {} } catch { /* shown with the general text */ }
  event.waitUntil(self.registration.showNotification('RehabVision', {
    body: typeof data.body === 'string' ? data.body : 'You have an update in RehabVision.',
    tag: typeof data.tag === 'string' ? data.tag : 'rv', // a newer one replaces the older one
    icon: '/favicon-192.png',
    badge: '/favicon-192.png',
  }))
})

// Opens the Today page, whatever the notification said when it was sent: the app
// then shows how things stand now. It never opens the camera.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => new URL(c.url).origin === self.location.origin)
    if (open) return open.focus() // the app reloads its data when it comes back on screen
    return self.clients.openWindow('/?from=reminder')
  })())
})
