// Keeps a copy of the app so it opens without a connection.
// It always tries the network first, so people get new versions straight away.
const CACHE = 'second-look';
const FILES = [
  './',
  'samples/genuine-invoice.eml',
  'samples/genuine-order.eml',
  'samples/genuine-password-notice.eml',
  'samples/invoice-attachment.eml',
  'samples/mailbox-full.eml',
  'samples/manager-favour.eml',
  'samples/normal-newsletter.eml',
  'samples/parcel-fee.eml',
  'samples/password-expiry-2.eml',
  'samples/password-expiry.eml',
  'samples/qr-security.eml',
  'samples/staff-policy.eml',
  'src/analyse.js',
  'src/batch.js',
  'src/disguise.js',
  'src/domains.js',
  'src/links.js',
  'src/mime.js',
  'src/msg.js',
  'src/report.js',
  'src/rules.js',
  'src/words.js',
  'web/app.js',
  'web/fonts/mono.woff2',
  'web/fonts/next.woff2',
  'web/icon.svg',
  'web/style.css',
  'web/training.js',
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
