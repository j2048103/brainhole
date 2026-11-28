// 腦洞 Service Worker。每次部署請把 CACHE_NAME 版本號 +1（換圖示時也要換新檔名並更新下方清單）。
const CACHE_NAME = 'brainhole-v22';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon-32-v5.png',
  '/favicon-v5.ico',
  '/apple-touch-icon-v5.png',
  '/icon-192-v5.png',
  '/icon-512-v5.png',
  '/icon-maskable-512-v5.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// network-first；/api 與 /ws 等動態路徑不快取
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/ws')) return;
  // 影片用分段請求（Range），交給瀏覽器自己的快取，不經 SW
  if (req.headers.has('range') || /\.(webm|mp4)$/.test(url.pathname)) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : Response.error())),
      ),
  );
});
