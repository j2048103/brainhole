#!/usr/bin/env node
/**
 * 畫面截圖（設計前後對照用）：對已啟動的本機站（pnpm dev，DEV_LOGIN=1）建立示範場次，
 * 截講師、舞台、學員各主要畫面。用法：node tools/shots/shots.mjs [輸出資料夾] [--url http://127.0.0.1:8787]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// 用全域安裝的 Playwright（不加進專案依賴）
const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const OUT = args.find((a) => !a.startsWith('--') && !a.startsWith('http')) ?? 'reports/shots';
const BASE = args[args.indexOf('--url') + 1]?.startsWith('http')
  ? args[args.indexOf('--url') + 1]
  : 'http://127.0.0.1:8787';
const WS = BASE.replace(/^http/, 'ws');
const DARK = args.includes('--dark');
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
const s = await api('POST', '/api/sessions', {
  title: '113 學年度教師增能研習',
  mode: 'anonymous',
  theme: process.env.THEME || 'coral',
});
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket`)).token);
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;

const poll = await host.op({
  t: 'host.add',
  type: 'poll',
  title: '',
  config: {
    question: '今天最想學會哪一招？',
    options: ['分組討論', '即時回饋', '數位評量', '課堂經營'],
    multi: false,
  },
});
const word = await host
  .op({ t: 'host.add', type: 'wordcloud', title: '', config: { prompt: '用一個詞形容你的班級' } })
  .catch(() => null);
const board = await host
  .op({
    t: 'host.add',
    type: 'board',
    title: '',
    config: { frames: [{ id: 'f1', bg: 'grid', label: '這學期想嘗試的新教法' }], mode: 'all' },
  })
  .catch((e) => (console.error('board', e), null));

// 20 位學員投票
const joins = await Promise.all(
  Array.from({ length: 24 }, () => api('POST', '/api/join', { code: s.code }, '')),
);
const bots = await Promise.all(joins.map((j) => bot(j.token)));
await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
await Promise.all(
  bots.map((b, i) =>
    b.op({ t: 'submit', aid: poll.id, data: { choices: [[0, 1, 1, 2, 1, 3, 0, 1][i % 8]] } }),
  ),
);

const browser = await chromium.launch();
const shot = async (ctxOpts, url, name, fn) => {
  const ctx = await browser.newContext({ colorScheme: DARK ? 'dark' : 'light', ...ctxOpts });
  if (ctxOpts.cookie) {
    const [k, v] = ctxOpts.cookie.split('=');
    await ctx.addCookies([{ name: k, value: v, url: BASE }]);
  }
  const p = await ctx.newPage();
  await p.goto(BASE + url);
  await sleep(1200);
  if (fn) await fn(p);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: !ctxOpts.noFull });
  console.log('✓', name);
  return { ctx, p };
};
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const proj = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, noFull: true };

// 首頁、加入頁
await (await shot({ ...phone }, '/', 'p-home')).ctx.close();
await (await shot({ ...phone }, `/j/${s.code}`, 'p-join')).ctx.close();
// 講師
await (await shot({ ...desk, cookie }, '/host', 'h-dashboard')).ctx.close();

// 舞台等待頁
const st = await shot({ ...proj }, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`, 's-waiting');

// 學員：加入，先看等待畫面
const stu = await browser.newContext({ ...phone, colorScheme: DARK ? 'dark' : 'light' });
const sp = await stu.newPage();
await sp.goto(`${BASE}/j/${s.code}`);
await sleep(1000);
const enter = sp
  .getByRole('button')
  .filter({ hasText: /進入|加入|開始/ })
  .first();
if (await enter.count()) await enter.click();
await sleep(1500);
await sp.screenshot({ path: `${OUT}/p-waiting.png` });
console.log('✓ p-waiting');

// 投票投影
await host.op({ t: 'host.current', aid: poll.id });
await sleep(1200);
await st.p.screenshot({ path: `${OUT}/s-poll.png` });
console.log('✓ s-poll');

await sleep(1500);
await sp.screenshot({ path: `${OUT}/p-poll.png` });
console.log('✓ p-poll');

// 講師控制台（投票選中＋新增活動選單）
await (
  await shot({ ...desk, cookie }, `/host/${s.id}`, 'h-host', async (p) => {
    const first = p.getByText('今天最想學會哪一招？').first();
    if (await first.count()) await first.click();
    await sleep(500);
    // 說明頁用：只截一個畫面高的控制台
    await p.screenshot({ path: `${OUT}/h-console.png` });
    const add = p.getByRole('button', { name: /新增活動/ }).first();
    if (await add.count()) await add.click();
    await sleep(400);
  })
).ctx.close();

// 白板
if (board) {
  await host.op({ t: 'host.status', aid: board.id, status: 'open' });
  await host.op({ t: 'host.current', aid: board.id });
  const notes = [
    ['學習共同體', '#fff176', 140, 160],
    ['桌遊教學', '#ffab91', 340, 200],
    ['翻轉教室', '#a5d6a7', 560, 150],
    ['PBL 專題', '#90caf9', 800, 220],
    ['學思達', '#f48fb1', 1020, 170],
    ['分組合作', '#fff176', 260, 420],
    ['用 AI 出題', '#ce93d8', 520, 460],
    ['戶外教育', '#a5d6a7', 900, 440],
  ];
  await Promise.all(
    notes.map(([text, color, x, y], i) =>
      bots[i]
        .op({
          t: 'board.op',
          aid: board.id,
          ops: [
            {
              k: 'add',
              obj: {
                id: 'n' + i + Math.random().toString(36).slice(2, 8),
                frame: 'f1',
                kind: 'note',
                x,
                y,
                w: 160,
                h: 160,
                color,
                text,
              },
            },
          ],
        })
        .catch((e) => console.error('note', e.message)),
    ),
  );
  await sleep(1500);
  await st.p.screenshot({ path: `${OUT}/s-board.png` });
  console.log('✓ s-board');
  await sleep(500);
  await sp.screenshot({ path: `${OUT}/p-board.png` });
  console.log('✓ p-board');
}
if (word) {
  await host.op({ t: 'host.status', aid: word.id, status: 'open' });
  await host.op({ t: 'host.current', aid: word.id });
  await sleep(1200);
  await sp.screenshot({ path: `${OUT}/p-word.png` });
  console.log('✓ p-word');
}
await browser.close();
for (const b of bots) b.close();
host.close();
process.exit(0);
