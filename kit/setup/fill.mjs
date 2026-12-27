// 把網站範本裡的 {{NAME}} 這類位置填上名字、顏色和圖示。
// 建置（apps/web/vite.config.ts）和安裝精靈（setup/core.mjs）共用同一份。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** 有位置要填的檔案（相對於網站的公開資料夾） */
export const FILL_FILES = ['index.html', 'manifest.webmanifest', 'sw.js'];

const html = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inJson = (s) => JSON.stringify(String(s)).slice(1, -1);

/** version：分享版每次上架都不同，手機才會發現有新版本 */
export function fillText(name, text, site, version = '') {
  const values = {
    NAME: site.name,
    FULL: site.en ? `${site.name} ${site.en}` : site.name,
    ICON: site.icon,
    THEME: site.theme,
    VERSION: version,
  };
  // 放在 <script> 裡，< 要跳脫才不會提早結束
  const raw = { SITE: JSON.stringify(site).replace(/</g, '\\u003c') };
  const esc = name.endsWith('.html') ? html : name.endsWith('.webmanifest') ? inJson : String;
  return text.replace(/\{\{([A-Z]+)\}\}/g, (all, k) =>
    k in raw ? raw[k] : k in values ? esc(values[k]) : all,
  );
}

export function fillDir(dir, site, version = '') {
  for (const f of FILL_FILES) {
    const file = join(dir, f);
    writeFileSync(file, fillText(f, readFileSync(file, 'utf8'), site, version));
  }
}
