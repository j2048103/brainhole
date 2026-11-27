#!/usr/bin/env node
/**
 * 學員端 JS 體積（規格：上限 150 KB gzip）。
 * 從 index.html 入口出發，算學員手機實際會下載的程式：靜態 import 全部算，
 * 動態 import 只排除講師／舞台／管理頁（src/routes/ 底下、學員不會進去的頁面）。
 * 用法：node tools/size/student-js.mjs [上限 KB，預設 150]
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = Number(process.argv[2] ?? 150) * 1024;
const DIST = 'apps/web/dist';
const manifest = JSON.parse(readFileSync(`${DIST}/.vite/manifest.json`, 'utf8'));
// 學員會用到的頁面（App.svelte 靜態載入）；其他 routes 是講師、舞台、管理用
const STUDENT_ROUTES = ['Home', 'Join', 'Room', 'NotFound'];
const teacherOnly = (key) =>
  /src\/routes\//.test(key) && !STUDENT_ROUTES.some((r) => key.endsWith(`src/routes/${r}.svelte`));

const seen = new Set();
const files = [];
function walk(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const m = manifest[key];
  if (!m) return;
  if (m.file.endsWith('.js')) files.push(m.file);
  for (const k of m.imports ?? []) walk(k);
  for (const k of m.dynamicImports ?? []) if (!teacherOnly(k)) walk(k);
}
walk('index.html');
const all = Buffer.concat(files.map((f) => readFileSync(`${DIST}/${f}`)));
const size = gzipSync(all, { level: 9 }).length;
console.log(
  `學員端 JS：${files.length} 個檔，gzip ${(size / 1024).toFixed(1)} KB（上限 ${LIMIT / 1024} KB）`,
);
if (size >= LIMIT) process.exit(1);
