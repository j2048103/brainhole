import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { applyLang } from './lib/i18n';
import { registerServiceWorker } from './lib/pwa';

// 部署新版後，手機還開著舊畫面時舊的程式檔已經不在：自動重新載入一次就好，不要卡在空白頁
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('irs.reloaded') === '1') return;
    sessionStorage.setItem('irs.reloaded', '1');
  } catch {}
  e.preventDefault();
  location.reload();
});

await applyLang();
const app = mount(App, { target: document.getElementById('app')! });
registerServiceWorker();
try {
  sessionStorage.removeItem('irs.reloaded');
} catch {}
export default app;
