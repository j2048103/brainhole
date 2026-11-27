import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

// 本機開發：前端 5173，API／WebSocket 轉給 wrangler dev（8787）
export default defineConfig({
  plugins: [tailwindcss(), svelte()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // 產生 manifest，CI 用來計算「學員端」實際會下載的 JS（tools/size/student-js.mjs）
    manifest: true,
    // 字型分片一律另存檔案（不內嵌成 data:，CSP 只允許同網域字型）
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
});
