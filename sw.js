// Keeps the app itself on the phone so it opens in airplane mode.
// Downloaded books live in the browser database, so they are not cached twice here.
// VERSION and FILES are written by tools/release.mjs. Do not edit them by hand.
const VERSION = '1.31';
const FILES = {
  'index.html': 'd4dfcd1c3dbfea25',
  'stream.js': 'd2521f35b7e7e7d1',
  'video.js': '6b1fb119317c49ba',
  'clips.js': 'd07bfa76843f50ca',
  'blog.js': '207b0f5bf9034001',
  'library.js': 'dda31ce2f5148ff1',
  'version.js': '8173b2b7cfda3a8a',
  'manifest.json': 'ad8b2b36397c7104',
  'icon.png': '3b29681a28a68e42',
  'icon-512.png': 'd9cb9d2c92c4a2d0',
  'catalog.json': '544aa1bcbcdce726',
  'simplified.json': '8080cf2f3f65425e',
  'traditional.json': 'd7b0a64f90de8715',
  'young-serif.woff': 'd8c1faccbe8401ba'
};
const CACHE = 'carry-on-reader-' + VERSION, COVERS = 'carry-on-covers';

const fingerprint = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');

// All or nothing: a missing, half-published or foreign file stops the update, and the saved version stays in use.
self.addEventListener('install', e => e.waitUntil((async () => {
  const got = await Promise.all(Object.entries(FILES).map(async ([name, print]) => {
    const r = await fetch(name, { cache: 'reload' }), buf = await r.arrayBuffer();
    if (!r.ok || await fingerprint(buf) !== print) throw Error(name + ' does not belong to version ' + VERSION);
    return [name, new Response(buf, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } })];
  }));
  const cache = await caches.open(CACHE);
  for (const [name, r] of got) { if (name === 'index.html') await cache.put('./', r.clone()); await cache.put(name, r); }
})()));

self.addEventListener('activate', e =>
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('carry-on-reader-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// A new version waits until the app is next started, unless the app asks for it now.
self.addEventListener('message', e => {
  if (e.data === 'version') e.ports[0]?.postMessage(VERSION);
  if (e.data === 'use') self.skipWaiting();
});

// App files come from the phone only. Covers are kept as they are seen. Everything else goes to the network.
self.addEventListener('fetch', e => {
  const url = e.request.url, scope = self.registration.scope;
  if (e.request.method !== 'GET' || !url.startsWith(scope) || url.startsWith(scope + 'books/')) return;
  const cover = url.startsWith(scope + 'covers/');
  e.respondWith((async () => {
    const cache = await caches.open(cover ? COVERS : CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    if (saved) return saved;
    const r = await fetch(e.request);
    if (cover && r.ok && !r.redirected && /^image\//.test(r.headers.get('content-type') || '')) await cache.put(e.request, r.clone());
    return r;
  })());
});
