#!/usr/bin/env node
/**
 * 把「講師快速上手」頁（/help/start）印成一頁 A4 橫式 PDF → apps/web/brand/winnie/public/help/quickstart-v2.pdf
 * 先 pnpm --filter @irs/web build、啟動本機站，再跑：node tools/shots/quickstart-pdf.mjs
 * 英文版：加 --en → apps/web/brand/winnie/public/help/quickstart-en-v1.pdf
 * 內容改了就換新檔名（v2…），strings.help.ts 的 quickPdf 一起改，避免手機拿到舊快取。
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');
const EN = process.argv.includes('--en');
const OUT = EN
  ? 'apps/web/brand/winnie/public/help/quickstart-en-v1.pdf'
  : 'apps/web/brand/winnie/public/help/quickstart-v2.pdf';

const browser = await chromium.launch();
const p = await browser.newPage();
await p.goto('http://127.0.0.1:8787/help/start' + (EN ? '?lang=en' : ''));
await p.waitForLoadState('networkidle');
await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
await p.pdf({ path: OUT, preferCSSPageSize: true, printBackground: true });
await browser.close();
console.log('✓', OUT);
