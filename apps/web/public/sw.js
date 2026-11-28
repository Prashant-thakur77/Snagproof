// Snagproof service worker: the app keeps opening with zero bars.
// - Page loads: network first, falling back to the cached app shell (index.html), so /capture reloads offline.
// - Built assets (/assets/*, /fonts/*, icons): stale-while-revalidate.
// - Hand-tracking runtime (MediaPipe WebAssembly + model): cache first, fetched once.
// - Firebase, AI Logic and Google APIs are never cached: data goes through Firestore's own offline cache,
//   and AI calls are routed by the app (on device with no signal, queued for the cloud otherwise).
const VERSION = 'snagproof-v2';
const SHELL = ['/', '/capture', '/app', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      for (const url of SHELL) {
        try {
          await cache.add(new Request(url, { cache: 'reload' }));
        } catch {
          /* best effort */
        }
      }
      // Pre-cache every built chunk (listed at build time), so any screen opens offline.
      try {
        const { files } = await (await fetch('/asset-manifest.json', { cache: 'reload' })).json();
        await cache.addAll(files);
      } catch {
        /* best effort */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

const isRuntimeAsset = (url) =>
  url.origin === self.location.origin && (/^\/(assets|fonts|icons|eval|mock-api)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest');
const isHandTracking = (url) =>
  (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('@mediapipe/tasks-vision')) ||
  (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/'));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          const cache = await caches.open(VERSION);
          cache.put('/', fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(VERSION);
          return (await cache.match(req)) || (await cache.match('/')) || Response.error();
        }
      })(),
    );
    return;
  }

  if (isRuntimeAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        const fetching = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || fetching;
      })(),
    );
    return;
  }

  if (isHandTracking(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
  }
});
