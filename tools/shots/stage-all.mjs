#!/usr/bin/env node
/**
 * 每種活動的投影畫面（檢查版面有沒有填滿、說明頁 act-*.webp 用）：對本機站（DEV_LOGIN=1）建立示範場次，
 * 每種活動放一些作答，截 1600×900 與 1920×1080 的舞台。用法：node tools/shots/stage-all.mjs [輸出資料夾] [--url …]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');
const args = process.argv.slice(2);
const OUT = args[0] && !args[0].startsWith('--') ? args[0] : 'reports/stage-all';
const BASE = args.includes('--url') ? args[args.indexOf('--url') + 1] : 'http://127.0.0.1:8787';
const WS = BASE.replace(/^http/, 'ws');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function api(method, path, body, ck = cookie) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(ck ? { cookie: ck } : {}) },
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${await r.text()}`);
  for (const c of r.headers.getSetCookie?.() ?? []) if (c.startsWith('irs_s=')) cookie = c.split(';')[0];
  return r.json();
}
function bot(token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WS}/ws?token=${encodeURIComponent(token)}`);
    const acks = new Map();
    let n = 0;
    const b = {
      op: (msg) =>
        new Promise((res, rej) => {
          const op = 'o' + ++n + Math.random().toString(36).slice(2, 6);
          acks.set(op, { res, rej });
          ws.send(JSON.stringify({ ...msg, op }));
        }),
      close: () => ws.close(),
    };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 2 }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state' && !b.ready) {
        b.ready = true;
        resolve(b);
      }
      if (m.t === 'ack') (acks.get(m.op)?.res(m), acks.delete(m.op));
      if (m.t === 'err' && m.op) (acks.get(m.op)?.rej(new Error(m.code)), acks.delete(m.op));
    };
  });
}

await api('POST', '/api/auth/dev', { email: 'dev@example.com' });
const s = await api('POST', '/api/sessions', { title: '115 學年度教師增能研習', mode: 'anonymous' });
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket`)).token);
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
const joins = await Promise.all(
  Array.from({ length: 24 }, () => api('POST', '/api/join', { code: s.code }, '')),
);
const bots = await Promise.all(joins.map((j) => bot(j.token)));
// 固定的假亂數（每次截圖一樣）
const R = (i, k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

const ACTS = [
  [
    'poll',
    { question: '你帶過分組討論嗎？', options: ['常常', '偶爾', '還沒有'], multi: false },
    (i) => ({ choices: [i % 3 === 2 ? 0 : i % 3] }),
  ],
  [
    'wordcloud',
    { question: '用一個詞形容你的班級' },
    (i) => ({ word: ['活潑', '好奇', '安靜', '熱情', '活潑', '有創意'][i % 6] }),
  ],
  [
    'opentext',
    { prompt: '今天最大的收穫是什麼？', bank: [] },
    (i) =>
      i < 8
        ? {
            text: [
              '分組引導技巧',
              '計時器讓節奏清楚',
              '提問牆很好用',
              '文字雲收集想法',
              '和其他老師交流',
              '想要更多實作',
              '學到評量設計',
              '回去馬上試',
            ][i],
          }
        : null,
  ],
  [
    'scale',
    { question: '今天的研習', items: ['內容實用', '講師清楚', '願意推薦'] },
    (i) => ({ ratings: [5 - (i % 3 === 0), 4 + (i % 2), 5 - (i % 4 === 0)] }),
  ],
  [
    'ranking',
    { question: '最想先改善哪一項？', options: ['課堂秩序', '學生參與', '作業繳交', '親師溝通'] },
    (i) => ({
      order: [
        [0, 1, 2, 3],
        [1, 0, 2, 3],
        [1, 2, 0, 3],
        [2, 1, 3, 0],
      ][i % 4],
    }),
  ],
  [
    'quadrant',
    { question: '這件事有多重要、多緊急？' },
    (i) => ({ x: 0.15 + Math.abs(R(i, 1)) * 0.8, y: 0.2 + Math.abs(R(i, 2)) * 0.75 }),
  ],
  [
    'quiz',
    { question: '布魯姆分類中最高層次是？', options: ['記憶', '理解', '應用', '創造'], correct: 3 },
    (i) => ({ choice: i % 5 === 0 ? 2 : 3 }),
  ],
  [
    'qa',
    { prompt: '有問題嗎？' },
    (i) =>
      i < 5
        ? {
            text: [
              '可以分享簡報嗎？',
              '分組人數幾人最好？',
              '低年級也適用嗎？',
              '要怎麼處理不參與的學生？',
              '計時器可以自訂嗎？',
            ][i],
          }
        : null,
  ],
];

const browser = await chromium.launch();
const sizes = [
  ['1600', { width: 1600, height: 900 }],
  ['1080p', { width: 1920, height: 1080 }],
  ['laptop', { width: 1366, height: 768 }],
];
const pages = [];
for (const [, vp] of sizes) {
  const c = await browser.newContext({ viewport: vp });
  const p = await c.newPage();
  await p.goto(`${BASE}/stage/${s.id}#t=${encodeURIComponent(stageTok)}&p=1`);
  pages.push(p);
}
await sleep(1200);
for (const [type, config, ans] of ACTS) {
  const a = await host.op({ t: 'host.add', type, title: '', config });
  await host.op({ t: 'host.status', aid: a.id, status: 'open' });
  await host.op({ t: 'host.current', aid: a.id });
  await Promise.all(
    bots.map((b, i) => {
      const d = ans(i);
      return d
        ? b.op({ t: 'submit', aid: a.id, data: d }).catch((e) => console.error(type, e.message))
        : null;
    }),
  );
  if (type === 'quiz') await host.op({ t: 'host.status', aid: a.id, status: 'revealed' }).catch(() => {});
  await sleep(1500);
  for (const [k, [name]] of sizes.entries())
    await pages[k].screenshot({ path: `${OUT}/${type}-${name}.png` });
  if (process.env.DBG && type === 'quadrant')
    console.log(
      await pages[0].evaluate(() => {
        const sec = document.querySelector('.stage-body');
        const svg = document.querySelector('svg.plane');
        return {
          sec: [sec.clientWidth, sec.clientHeight],
          zoom: sec.firstElementChild.style.zoom,
          svg: [
            svg.getBoundingClientRect().width,
            getComputedStyle(svg).maxWidth,
            getComputedStyle(svg).fontSize,
          ],
        };
      }),
    );
  console.log('✓', type);
}
await browser.close();
for (const b of bots) b.close();
host.close();
process.exit(0);
