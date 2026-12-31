// Skyloam service worker: keeps a copy of the game so it opens with no connection.
// CACHE is written by "node build.mjs site" from GAME_VERSION in js/config.js.
// Worlds are not in here. They live in IndexedDB ("skyloam"), which an update never touches.
const CACHE = 'skyloam-0.1.009';
const WAIT = 4000;   // on a weak connection, open the saved copy after this long

const ASSETS = [
  './',
  './manifest.webmanifest',
  './fonts/figtree-latin.woff2',
  './fonts/unbounded-latin.woff2',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
];

self.addEventListener('install', e => {
  // All or nothing: a half-saved release must not take over.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Caches are shared by every game on this site, so only this game's old ones may go.
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^skyloam-\d/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// The game is one page, so it can never mix two releases. Newest first, saved copy when offline or slow.
async function page(e) {
  const c = await caches.open(CACHE), saved = await c.match('./');
  const net = fetch(e.request, { cache: 'no-store' }).then(async r => { if (r.ok) await c.put('./', r.clone()); return r; });
  if (!saved) return net;
  e.waitUntil(net.catch(() => { }));
  const late = new Promise(r => setTimeout(r, WAIT, null));
  const r = await Promise.race([net.catch(() => null), late]);
  return r && r.ok ? r : saved;
}

async function file(req) {
  const hit = await (await caches.open(CACHE)).match(req, { ignoreSearch: true });
  return hit || fetch(req);
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const path = new URL(e.request.url).pathname, root = new URL(self.registration.scope).pathname;
  if (e.request.mode === 'navigate') { if (path === root || path === root + 'index.html') e.respondWith(page(e)); return; }
  e.respondWith(file(e.request));
});
