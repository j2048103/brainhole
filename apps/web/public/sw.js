// 腦洞 Service Worker。每次部署請把 CACHE_NAME 版本號 +1（換圖示時也要換新檔名並更新下方清單）。
const CACHE_NAME = 'brainhole-v40';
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

// 不攔網路請求：網頁、程式、圖片都讓瀏覽器自己抓（2026-12 有 iPhone 卡在全白載入中，
// 改成這樣就不可能被 Service Worker 卡住）。保留 SW 只為了「加到主畫面」和「有新版本」提示。
