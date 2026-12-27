// Keeps a copy of the app so it opens without a connection.
// It always tries the network first, so people get new versions straight away.
const CACHE = 'faultline';
const FILES = [
  './',
  'src/calls.js',
  'src/office.js',
  'src/session.js',
  'src/shell.js',
  'web/app.js',
  'web/fonts/mono.woff2',
  'web/fonts/text.woff2',
  'web/icon.svg',
  'web/style.css',
  'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) await cache.put(e.request, fresh.clone());
      return fresh;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
