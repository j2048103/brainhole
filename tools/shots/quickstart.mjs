#!/usr/bin/env node
/**
 * 「講師快速上手」一頁圖解的截圖：每一步截一張，框出要按的按鈕。
 * 先啟動本機站（DEV_LOGIN=1），再跑：node tools/shots/quickstart.mjs [輸出資料夾]
 * 之後用 python3 tools/shots/quickstart-crop.py <輸出資料夾> 裁切成 public/help/qs-*.webp
 * 英文版：加 --en（英文介面、英文示範內容），裁切也加 --en → public/help/en/qs-*.webp
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const EN = process.argv.includes('--en');
const OUT = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'reports/quickstart';
/** 中文或英文版的字 */
const T = (zh, en) => (EN ? en : zh);
const CLICK = T('按這裡', 'Click here');
// 瀏覽器用正式網址開（對應到本機），截圖上的網址和 QR code 才和正式站一樣
const LOCAL = 'http://127.0.0.1:8787';
const BASE = 'http://irs.winnie.tw';
const WS = LOCAL.replace(/^http/, 'ws');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function api(method, path, body, ck = cookie) {
  const r = await fetch(LOCAL + path, {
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
    };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 2 }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state' && !b.ready) ((b.ready = true), resolve(b));
      if (m.t === 'ack') (acks.get(m.op)?.res(m), acks.delete(m.op));
      if (m.t === 'err' && m.op) (acks.get(m.op)?.rej(new Error(m.code)), acks.delete(m.op));
    };
  });
}

/** 在畫面上框出要按的地方；回傳框的位置（CSS 像素），裁切時用 */
async function ring(p, loc, label = CLICK, side = 'top') {
  const box = await loc.boundingBox();
  if (!box) throw new Error('找不到要框的按鈕');
  await p.evaluate(
    ({ box, label, side }) => {
      // 截圖上的標示用藍色，和介面的主色（紅）分得開
      const c = '#1d4ed8';
      const pad = 7;
      const r = document.createElement('div');
      r.className = 'qs-ring';
      Object.assign(r.style, {
        position: 'fixed',
        left: box.x - pad + 'px',
        top: box.y - pad + 'px',
        width: box.width + pad * 2 + 'px',
        height: box.height + pad * 2 + 'px',
        border: `4px solid ${c}`,
        borderRadius: '18px',
        boxShadow: `0 0 0 6px color-mix(in srgb, ${c} 22%, transparent)`,
        zIndex: 99999,
        pointerEvents: 'none',
      });
      document.body.appendChild(r);
      if (!label) return;
      const t = document.createElement('div');
      t.textContent = label;
      Object.assign(t.style, {
        position: 'fixed',
        zIndex: 99999,
        background: c,
        color: '#fff',
        font: '700 20px/1 system-ui, "Noto Sans TC", sans-serif',
        padding: '9px 14px',
        borderRadius: '999px',
        whiteSpace: 'nowrap',
        boxShadow: '0 4px 12px rgba(0,0,0,.18)',
        pointerEvents: 'none',
      });
      document.body.appendChild(t);
      const tw = t.offsetWidth;
      const th = t.offsetHeight;
      const cx = box.x + box.width / 2;
      if (side === 'top') ((t.style.left = cx - tw / 2 + 'px'), (t.style.top = box.y - pad - th - 12 + 'px'));
      if (side === 'bottom')
        ((t.style.left = cx - tw / 2 + 'px'), (t.style.top = box.y + box.height + pad + 12 + 'px'));
      if (side === 'left')
        ((t.style.left = box.x - pad - tw - 12 + 'px'),
          (t.style.top = box.y + box.height / 2 - th / 2 + 'px'));
      if (side === 'right')
        ((t.style.left = box.x + box.width + pad + 12 + 'px'),
          (t.style.top = box.y + box.height / 2 - th / 2 + 'px'));
    },
    { box, label, side },
  );
  return box;
}
const meta = {};
async function snap(p, name, focus) {
  await sleep(300);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  meta[name] = focus ?? null;
  console.log('✓', name);
}

await api('POST', '/api/auth/dev', { email: 'dev@example.com' });
const browser = await chromium.launch();
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
async function ctxWith(opts, login = true) {
  const ctx = await browser.newContext(opts);
  if (EN) await ctx.addInitScript(() => localStorage.setItem('irs.lang', 'en'));
  // 瀏覽器以為自己在 irs.winnie.tw：網頁請求和 WebSocket 都轉給本機伺服器
  await ctx.route(BASE + '/**', async (r) => {
    const req = r.request();
    const headers = { ...req.headers() };
    delete headers.origin;
    const res = await r.fetch({ url: req.url().replace(BASE, LOCAL), headers });
    await r.fulfill({ response: res });
  });
  await ctx.routeWebSocket(/\/ws\?/, (ws) => {
    const up = new WebSocket(ws.url().replace(BASE.replace('http', 'ws'), WS));
    const queue = [];
    up.onopen = () => queue.splice(0).forEach((m) => up.send(m));
    up.onmessage = (e) => ws.send(e.data);
    up.onclose = () => ws.close();
    ws.onMessage((m) => (up.readyState === 1 ? up.send(m) : queue.push(m)));
    ws.onClose(() => up.close());
  });
  if (login) {
    const [k, v] = cookie.split('=');
    await ctx.addCookies([{ name: k, value: v, url: BASE }]);
  }
  return ctx;
}

// 1 登入（本機沒有 Google 設定，假裝有，畫面才和正式站一樣）
{
  const ctx = await ctxWith(desk, false);
  const p = await ctx.newPage();
  await p.route('**/api/auth/config', (r) => r.fulfill({ json: { google: true, dev: false } }));
  await p.goto(BASE + '/host');
  await sleep(1200);
  const box = await ring(p, p.getByText(T('用 Google 登入', 'Sign in with Google')), CLICK, 'bottom');
  await snap(p, '1-login', box);
  await ctx.close();
}

// 2 建立場次（畫面高一點，「建立」按鈕才在畫面內）
{
  const ctx = await ctxWith({ ...desk, viewport: { width: 1440, height: 1100 } });
  const p = await ctx.newPage();
  await p.goto(BASE + '/host');
  await sleep(1200);
  await p
    .getByLabel(T('場次名稱', 'Session name'))
    .first()
    .fill(T('12/5 教師增能研習', '12/5 Teacher Workshop'));
  await p.getByText(T('研習開場（破冰）', 'Workshop opener (icebreaker)')).click();
  await sleep(300);
  const box = await ring(
    p,
    p.getByRole('button', { name: T('建立', 'Create'), exact: true }),
    CLICK,
    'right',
  );
  await snap(p, '2-create', box);
  await ctx.close();
}

// 準備一個有活動、有學員的場次
const s = await api('POST', '/api/sessions', {
  title: T('12/5 教師增能研習', '12/5 Teacher Workshop'),
  mode: 'anonymous',
  theme: 'coral',
  lang: T('zh', 'en'),
});
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket${T('', '?lang=en')}`)).token);
const QUESTION = T('今天最想學會哪一招？', 'What do you want to learn today?');
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
const poll = await host.op({
  t: 'host.add',
  type: 'poll',
  title: '',
  config: {
    question: QUESTION,
    options: T(
      ['分組討論', '即時回饋', '數位評量', '課堂經營'],
      ['Group discussion', 'Instant feedback', 'Digital assessment', 'Classroom management'],
    ),
    multi: false,
  },
});
await host.op({
  t: 'host.add',
  type: 'wordcloud',
  title: '',
  config: { question: T('用一個詞形容你的班級', 'One word to describe your class') },
});
await host.op({
  t: 'host.add',
  type: 'scale',
  title: '',
  config: T(
    { question: '今天的研習', items: ['內容實用', '節奏剛好'] },
    {
      question: 'Today’s workshop',
      items: ['Useful content', 'Good pace'],
      minLabel: 'Strongly disagree',
      maxLabel: 'Strongly agree',
    },
  ),
});
const joins = await Promise.all(
  Array.from({ length: 23 }, () => api('POST', '/api/join', { code: s.code, lang: T('zh', 'en') }, '')),
);
const bots = await Promise.all(joins.map((j) => bot(j.token)));

// 3 安排活動：打開「新增活動」
{
  const ctx = await ctxWith(desk);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/host/${s.id}`);
  await sleep(1800);
  const add = p.getByRole('button', { name: T(/新增活動/, /Add activity/) }).first();
  const box = await ring(p, add, CLICK, 'bottom');
  await snap(p, '3-agenda', box);
  await p.evaluate(() => document.querySelectorAll('.qs-ring, .qs-ring ~ div').forEach((e) => e.remove()));
  await add.click();
  await sleep(600);
  await snap(p, '3-picker', null);
  await ctx.close();
}

// 4 投影＋學員掃 QR
{
  const ctx = await ctxWith(desk);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/host/${s.id}`);
  await sleep(2500);
  const box = await ring(
    p,
    p.getByRole('button', { name: T('投影', 'Present'), exact: true }).first(),
    CLICK,
    'bottom',
  );
  await snap(p, '4-present', box);
  await ctx.close();
  const st = await ctxWith({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 }, false);
  const sp = await st.newPage();
  await sp.goto(`${BASE}/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await sleep(2000);
  await snap(sp, '4-stage', null);
  await st.close();
  const ph = await ctxWith(phone, false);
  const pp = await ph.newPage();
  await pp.goto(`${BASE}/j/${s.code}`);
  await sleep(1500);
  await snap(pp, '4-join', null);
  await ph.close();
}

// 5 帶活動：選投票，「開放並投影」
{
  const ctx = await ctxWith(desk);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/host/${s.id}`);
  await sleep(1800);
  await p.getByText(QUESTION).first().click();
  await sleep(600);
  const box = await ring(
    p,
    p.getByRole('button', { name: T(/開放並投影/, /Open & present/) }),
    CLICK,
    'right',
  );
  await snap(p, '5-go', box);
  await ctx.close();
}
await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
await host.op({ t: 'host.current', aid: poll.id });
await Promise.all(
  bots.map((b, i) =>
    b.op({ t: 'submit', aid: poll.id, data: { choices: [[0, 1, 1, 2, 1, 3, 0, 1][i % 8]] } }),
  ),
);
{
  const ph = await ctxWith(phone, false);
  const pp = await ph.newPage();
  await pp.goto(`${BASE}/j/${s.code}`);
  await sleep(1000);
  const enter = pp
    .getByRole('button')
    .filter({ hasText: /進入|加入|開始|Join/ })
    .first();
  if (await enter.count()) await enter.click();
  await sleep(2000);
  await snap(pp, '5-phone', null);
  await ph.close();
  const st = await ctxWith({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 }, false);
  const sp = await st.newPage();
  await sp.goto(`${BASE}/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await sleep(2500);
  await snap(sp, '5-stage', null);
  await st.close();
}

// 6 結束研習
{
  const ctx = await ctxWith(desk);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/host/${s.id}`);
  await sleep(1800);
  const btn = p.getByRole('button', { name: T(/結束研習/, /End session/) }).first();
  const box = await ring(p, btn, T('最後按這裡', 'Finally, click here'), 'bottom');
  await snap(p, '6-endbtn', box);
  await p.evaluate(() => document.querySelectorAll('.qs-ring, .qs-ring ~ div').forEach((e) => e.remove()));
  await btn.click();
  await sleep(800);
  await snap(p, '6-dialog', null);
  await ctx.close();
}

writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));
await browser.close();
process.exit(0);
