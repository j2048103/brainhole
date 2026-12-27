// Service Worker。每次部署請把 CACHE_NAME 版本號 +1；換圖示用新檔名（brand/<品牌>/site.json 的 icon）。
// 分享版由安裝精靈在每次上架時填入不同的 VERSION。
const CACHE_NAME = 'brainhole-v58{{VERSION}}';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon-32-{{ICON}}.png',
  '/favicon-{{ICON}}.ico',
  '/apple-touch-icon-{{ICON}}.png',
  '/icon-192-{{ICON}}.png',
  '/icon-512-{{ICON}}.png',
  '/icon-maskable-512-{{ICON}}.png',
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
