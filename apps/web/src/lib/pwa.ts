/** PWA：Service Worker 註冊與「有新版本」提示（Winnie 的 PWA 固定設定）。 */
import { writable } from 'svelte/store';

export const updateAvailable = writable(false);

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker
    .register('/sw.js')
    .then((reg) => {
      setInterval(() => reg.update(), 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update();
      });
    })
    .catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) updateAvailable.set(true);
  });
}
