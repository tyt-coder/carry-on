// Keeps the app itself on the phone so it opens in airplane mode.
// Downloaded books live in the browser database, so they are not cached twice here.
const CACHE = 'carry-on-reader-v18';
const FILES = ['./', 'index.html', 'video.js', 'stream.js', 'icon.png', 'catalog.json', 'simplified.json', 'traditional.json', 'young-serif.woff'];

self.addEventListener('install', e =>
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e =>
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('carry-on-reader-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// A web page may only replace the saved app if it really is the app, not an error, login or Wi-Fi page.
async function genuine(r) {
  if (!r.ok || r.redirected) return false;
  const page = (r.headers.get('content-type') || '').includes('text/html');
  return !page || (await r.clone().text()).includes('<title>Carry-On</title>');
}

// Answer from the phone first, then refresh the saved copy when online.
self.addEventListener('fetch', e => {
  const url = e.request.url, scope = self.registration.scope;
  if (e.request.method !== 'GET' || !url.startsWith(scope) || url.startsWith(scope + 'books/')) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const saved = await cache.match(e.request, { ignoreSearch: true });
    if (saved && url.startsWith(scope + 'covers/')) return saved;
    const fresh = fetch(url, { cache: 'no-cache' }).then(async r => { if (await genuine(r)) await cache.put(e.request, r.clone()); return r; });
    if (saved) { e.waitUntil(fresh.catch(() => {})); return saved; }
    return fresh;
  }));
});
