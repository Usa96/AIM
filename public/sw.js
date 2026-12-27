// Keeps the app itself on the phone, so it opens without a connection. Book pages and data are never stored here.
const NAME = 'app-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const page = e.request.mode === 'navigate' && !url.pathname.startsWith('/assets/');
  const key = page ? '/' : e.request;
  const load = async () => {
    const r = await fetch(e.request);
    if (r.ok && r.type === 'basic') { const c = await caches.open(NAME); await c.put(key, r.clone()); }
    return r;
  };
  e.respondWith((async () => {
    const saved = await caches.match(key);
    if (saved && url.pathname.startsWith('/assets/')) return saved;
    return load().catch((err) => { if (saved) return saved; throw err; });
  })());
});
