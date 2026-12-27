/* 每次部署把版本號加一 */
const CACHE_NAME = 'brainhole-guide-v1';
const FILES = [
  './',
  'index.html',
  'style.css',
  'draw.js',
  'parts.js',
  'film.js',
  'sound.js',
  'app.js',
  'fonts/guide-tc-v1.woff2',
  'img/mascot.webp',
  'img/waiting.webp',
  'img/deco-pencil.webp',
  'img/deco-star.webp',
  'img/deco-tape.webp',
  'img/deco-clip.webp',
  'manifest.webmanifest',
  'favicon-v1.ico',
  'apple-touch-icon-v1.png',
  'icon-192-v1.png',
  'icon-512-v1.png',
  'icon-maskable-512-v1.png',
];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks.filter((k) => k.startsWith('brainhole-guide-') && k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || Response.error())),
  );
});
