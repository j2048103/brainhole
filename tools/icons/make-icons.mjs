#!/usr/bin/env node
/**
 * 產生 favicon 與桌面圖示（標誌改了就重跑）。用法：node tools/icons/make-icons.mjs v2
 * 依 Winnie 的 PWA 規則：每次換圖用新檔名（-v2、-v3…），再同步更新 index.html、manifest、sw.js。
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const V = process.argv[2] || 'v2';
const OUT = 'apps/web/public';
const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const PAPER = '#f8f3e8';
const mark = `
  <circle cx="32" cy="32" r="30" fill="#d9533a"/>
  <ellipse cx="32" cy="46" rx="18" ry="7.5" fill="#26303a"/>
  <circle cx="32" cy="27" r="9.5" fill="#f2b63f"/>
  <g stroke="#fffdf7" stroke-width="3" stroke-linecap="round"><path d="M32 7.5v4"/><path d="M45 13l-2.8 2.8"/><path d="M19 13l2.8 2.8"/></g>`;
// scale：標誌佔畫面比例；bg：底色（null = 透明）
const svg = (scale, bg) => {
  const s = 64 / scale;
  const o = (s - 64) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-o} ${-o} ${s} ${s}">${bg ? `<rect x="${-o}" y="${-o}" width="${s}" height="${s}" fill="${bg}"/>` : ''}${mark}</svg>`;
};
const jobs = [
  { file: `icon-192-${V}.png`, size: 192, scale: 0.78, bg: PAPER },
  { file: `icon-512-${V}.png`, size: 512, scale: 0.78, bg: PAPER },
  { file: `icon-maskable-512-${V}.png`, size: 512, scale: 0.6, bg: PAPER },
  { file: `apple-touch-icon-${V}.png`, size: 180, scale: 0.74, bg: PAPER },
  { file: `fav-32.png`, size: 32, scale: 1, bg: null, tmp: true },
  { file: `fav-16.png`, size: 16, scale: 1, bg: null, tmp: true },
  { file: `fav-48.png`, size: 48, scale: 1, bg: null, tmp: true },
];
writeFileSync(`${OUT}/logo-${V}.svg`, svg(0.94, null));
const b = await chromium.launch();
for (const j of jobs) {
  const p = await b.newPage({ viewport: { width: j.size, height: j.size } });
  await p.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${svg(j.scale, j.bg)}`,
  );
  await p.screenshot({ path: j.tmp ? `/tmp/${j.file}` : `${OUT}/${j.file}`, omitBackground: !j.bg });
  await p.close();
}
await b.close();
// favicon.ico（16/32/48 合一）
execSync(
  `python3 -c "from PIL import Image; i=Image.open('/tmp/fav-48.png'); i.save('${OUT}/favicon-${V}.ico', sizes=[(16,16),(32,32),(48,48)])"`,
);
console.log('done', V);
