// Spross Service Worker: App-Hülle offline + Push-Erinnerungen
// Speichert nie Supabase-Daten, nur die Dateien der App selbst.
const CACHE = 'spross-shell-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./')))
  );
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Spross', body: e.data && e.data.text() }; }
  const actions = d.itemId ? [{ action: 'done', title: d.kind === 'projekt' ? '⏱️ Zeit eintragen' : '✓ Erledigt' }] : [];
  e.waitUntil(self.registration.showNotification(d.title || '🌱 Spross', {
    body: d.body || '',
    tag: d.tag || 'spross',
    renotify: true,
    icon: 'icon-192.png',
    badge: 'badge-96.png',
    vibrate: [80, 40, 80],
    data: { itemId: d.itemId || null },
    actions
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const itemId = e.notification.data && e.notification.data.itemId;
  const act = e.action || 'open';
  const url = new URL(itemId ? `./?item=${itemId}&act=${act}` : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all.find((c) => c.url.startsWith(self.registration.scope));
    if (client) {
      await client.focus();
      if (itemId) client.postMessage({ type: 'notif', itemId, act });
      return;
    }
    return self.clients.openWindow(url);
  })());
});
