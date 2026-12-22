// RehabVision service worker: shows a reminder and opens the app when it is tapped.
// It deliberately has no fetch handler: pages and personal data are never cached here.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data?.json() ?? {} } catch { /* show the plain text below */ }
  e.waitUntil(self.registration.showNotification(d.title || 'RehabVision', {
    body: d.body || '', tag: d.tag || 'rehabvision', lang: d.lang, dir: d.dir || 'auto',
    icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: d.url },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  // Only ever a page of this site
  const url = new URL(typeof e.notification.data?.url === 'string' ? e.notification.data.url : '/', self.location.origin)
  const target = url.origin === self.location.origin ? url.href : self.location.origin
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    // never move a tab that is in use (an exercise may be running): bring it to the front only if it is there already
    const same = open.find((w) => w.url === target)
    return same ? same.focus() : self.clients.openWindow(target)
  })())
})
