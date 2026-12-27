// Spross Service Worker: App-Hülle offline + Push-Erinnerungen
// Speichert nie Supabase-Daten, nur die Dateien der App selbst.
importScripts('config.js');
const CACHE = 'spross-v11';
const FN_URL = self.SPROSS_CONFIG.url + '/functions/v1/spross-push';
// Alles, was die App zum Starten braucht, liegt nach der Installation auf dem Gerät
const SHELL = ['./', 'config.js', 'demo.js', 'manifest.json', 'vendor/supabase.min.js', 'vendor/fraunces-latin-opsz-normal.woff2', 'vendor/fraunces-latin-ext-opsz-normal.woff2',
  'vendor/nunito-latin-wght-normal.woff2', 'vendor/nunito-latin-ext-wght-normal.woff2', 'icon-192.png', 'icon-512.png', 'badge-96.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('spross-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const page = req.mode === 'navigate';
  const net = fetch(req).then((res) => {
    // Seitenaufrufe immer unter './' ablegen, damit keine Adressen mit Einladungscode liegen bleiben
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(page ? './' : req, copy))); }
    return res;
  });
  const saved = () => caches.match(page ? './' : req, { ignoreSearch: true });
  // Bei hängender Verbindung nach 3 Sekunden den gespeicherten Stand nehmen
  const slow = new Promise((r) => setTimeout(r, 3000)).then(saved).then((r) => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then((r) => r || Response.error())));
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

// Browser erneuert das Push-Abo von sich aus: neues Abo holen und dem Server melden
function b64ToU8(b64) { const p = '='.repeat((4 - b64.length % 4) % 4); const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map((c) => c.charCodeAt(0))); }
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    try {
      const old = e.oldSubscription && e.oldSubscription.endpoint;
      let sub = e.newSubscription;
      if (!sub) {
        const { publicKey } = await (await fetch(FN_URL + '?action=key')).json();
        sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(publicKey) });
      }
      if (old) await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resub', old, sub: sub.toJSON() }) });
    } catch (err) { /* die App holt das beim nächsten Öffnen nach */ }
  })());
});
