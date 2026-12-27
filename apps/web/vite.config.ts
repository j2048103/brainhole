import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { FILL_FILES, fillDir, fillText } from '../../kit/setup/fill.mjs';

/**
 * 品牌：BRAND=winnie 是 irs.winnie.tw 用的（部署流程會設定），沒設定就是中性的 default。
 * KIT=1（tools/kit/build.mjs）保留 {{NAME}} 這些位置，等安裝精靈填。
 */
const BRAND = process.env.BRAND || 'default';
const KIT = process.env.KIT === '1';
const brandDir = resolve(import.meta.dirname, 'brand', BRAND);
if (!existsSync(resolve(brandDir, 'site.json'))) throw new Error(`沒有這個品牌：${BRAND}`);
const site = JSON.parse(readFileSync(resolve(brandDir, 'site.json'), 'utf8')) as object;

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
  '.js': 'text/javascript',
};

/** 把品牌資料夾的 public/ 蓋進輸出，並填好名字 */
function brand(): Plugin {
  let out = '';
  return {
    name: 'brand',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir);
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) => (ctx.server ? fillText('index.html', html, site) : html),
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '').split('?')[0]!);
        const name = path.slice(1);
        const type = TYPES[extname(path)];
        if (!type || path.includes('..')) return next();
        if (FILL_FILES.includes(name)) {
          res.setHeader('content-type', type);
          return res.end(fillText(name, readFileSync(resolve('public', name), 'utf8'), site));
        }
        const file = resolve(brandDir, 'public', name);
        if (!existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('content-type', type);
        res.end(readFileSync(file));
      });
    },
    closeBundle() {
      if (!existsSync(resolve(out, 'index.html'))) return;
      cpSync(resolve(brandDir, 'public'), out, { recursive: true });
      if (!KIT) fillDir(out, site);
    },
  };
}

// 本機開發：前端 5173，API／WebSocket 轉給 wrangler dev（8787）
export default defineConfig({
  plugins: [tailwindcss(), svelte(), brand()],
  resolve: { alias: { $brand: brandDir } },
  // 給 irs.winnie.tw 擁有者看的「開發與操作說明」只放進她的站
  define: { __OWNER_GUIDE__: JSON.stringify(BRAND === 'winnie') },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
  build: {
    target: 'es2022',
    // 分享版不附原始碼對照檔，下載比較小
    sourcemap: !KIT,
    // 產生 manifest，CI 用來計算「學員端」實際會下載的 JS（tools/size/student-js.mjs）
    manifest: true,
    // 字型分片一律另存檔案（不內嵌成 data:，CSP 只允許同網域字型）
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
});
