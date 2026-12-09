// Kavach service worker: shows family alerts. It caches nothing.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data ? event.data.json() : {} } catch { d = { title: 'Kavach', body: event.data && event.data.text() } }
  event.waitUntil(
    self.registration.showNotification(d.title || 'Kavach', {
      body: d.body || '',
      tag: d.tag || 'kavach',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: d.url || '/#family' },
      requireInteraction: true,
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/#family', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) if (w.url.startsWith(self.location.origin)) { w.navigate(url); return w.focus() }
      return self.clients.openWindow(url)
    }),
  )
})
