// Marina Chat service worker (scope /): solo push.
// No intercepta fetch ni cachea; app separada de Bit-Towns (scope /).
self.addEventListener('install', () => self.skipWaiting());
// Fetch passthrough (sin caché): criterio clásico de instalabilidad.
self.addEventListener('fetch', () => {});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || '🚨 Marina Chat';
  const options = {
    body: data.body || 'Aviso prioritario',
    icon: '/icon.svg',
    badge: '/icon.svg',
    vibrate: [300, 120, 300, 120, 500],
    requireInteraction: true,
    tag: 'marina-priority',
    renotify: true,
    data: { url: '/' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (new URL(c.url).pathname.startsWith('/') && 'focus' in c) return c.focus(); }
    return clients.openWindow('/');
  }));
});
