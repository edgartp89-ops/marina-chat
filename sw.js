// Marina Chat service worker v4 (scope /): solo push.
// No intercepta fetch ni cachea; app separada de Bit-Towns (scope /).
self.addEventListener('install', () => self.skipWaiting());
// Fetch passthrough (sin caché): criterio clásico de instalabilidad.
self.addEventListener('fetch', () => {});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || '🚨 Marina Chat';
  // Tag ÚNICO por aviso: con un tag fijo + requireInteraction, Android trata
  // los push siguientes como actualización de la notificación que sigue en
  // la bandeja y no vuelve a alertar (ni sonido ni vibración ni heads-up)
  // hasta que se abre la app. Cada prioritario debe ser una notificación
  // nueva; las anteriores de Marina se cierran para no apilar bandeja.
  const uniqueId = data.id || (Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  const options = {
    body: data.body || 'Aviso prioritario',
    icon: '/icon.svg',
    badge: '/icon.svg',
    vibrate: [400, 150, 400, 150, 400, 150, 800],
    requireInteraction: true,
    silent: false,
    timestamp: data.sentAt || Date.now(),
    tag: 'marina-priority-' + uniqueId,
    renotify: true,
    // Botón OÍDO en la propia notificación: cierra el aviso sin abrir la
    // app (y si la app está abierta con sirena, la para por postMessage).
    actions: [{ action: 'oido', title: '✓ OÍDO · PARAR' }],
    data: { url: data.url || '/', marina: true }
  };
  // Siempre mostrar, haya o no clientes abiertos: nunca depender de la app.
  event.waitUntil((async () => {
    try {
      const prev = await self.registration.getNotifications();
      for (const n of prev) {
        if (n.tag === 'marina-terminal') continue; // notificación persistente del terminal fijo
        if ((n.tag && n.tag.startsWith('marina-priority')) || (n.data && n.data.marina)) n.close();
      }
    } catch (e) { /* si falla la limpieza, mostrar igualmente */ }
    await self.registration.showNotification(title, options);
  })());
});

// Si el navegador rota la suscripción (pasa con la app cerrada), re-suscribir
// y guardar el nuevo endpoint en Supabase sin esperar a que se abra la app.
// La configuración (rol fijado, URL y clave anon pública, VAPID pública) la
// deja la página en Cache Storage al activar/renovar el push.
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

async function marinaPushConfig() {
  try {
    const cache = await caches.open('marina-push-config-v1');
    const res = await cache.match('/__marina_push_config__');
    return res ? await res.json() : null;
  } catch (e) { return null; }
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const cfg = await marinaPushConfig();
    if (!cfg || !cfg.role || !cfg.supabaseUrl || !cfg.anonKey) return;
    const oldKey = event.oldSubscription && event.oldSubscription.options
      ? event.oldSubscription.options.applicationServerKey : null;
    const applicationServerKey = oldKey || (cfg.vapidPublicKey ? urlBase64ToUint8Array(cfg.vapidPublicKey) : null);
    if (!applicationServerKey) return;
    const sub = event.newSubscription || await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey
    });
    const subJson = sub.toJSON();
    const row = {
      endpoint: subJson.endpoint,
      role: cfg.role,
      subscription: subJson,
      updated_at: new Date().toISOString()
    };
    const headers = {
      'apikey': cfg.anonKey,
      'Authorization': 'Bearer ' + cfg.anonKey,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    };
    const tableUrl = cfg.supabaseUrl + '/rest/v1/marina_push_subscriptions';
    // INSERT y, si el endpoint ya existe (409), UPDATE por endpoint:
    // anon tiene INSERT+UPDATE pero no SELECT, así que nada de upsert.
    let res = await fetch(tableUrl, { method: 'POST', headers, body: JSON.stringify(row) });
    if (res.status === 409) {
      res = await fetch(tableUrl + '?endpoint=eq.' + encodeURIComponent(row.endpoint), {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ role: row.role, subscription: row.subscription, updated_at: row.updated_at })
      });
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'oido') {
    // OÍDO desde la notificación: NO abrir ni enfocar la app. Si hay una
    // ventana abierta con la sirena sonando, avisarle para que la pare.
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) c.postMessage({ type: 'marina-stop-alarm' });
    }));
    return;
  }
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (new URL(c.url).pathname.startsWith('/') && 'focus' in c) return c.focus(); }
    return clients.openWindow(target);
  }));
});
