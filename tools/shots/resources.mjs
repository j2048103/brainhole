#!/usr/bin/env node
/**
 * 課程資料與課後複習頁：整套流程自我驗收＋截圖（對本機站：pnpm dev，DEV_LOGIN=1）。
 * 講師加連結與檔案 → 學員看到「現在給」的 → 推播 → 結束研習 → 課後複習頁（有沒有憑證兩種）。
 * 用法：node tools/shots/resources.mjs [輸出資料夾] [--url …] [--dsf 2]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const args = process.argv.slice(2);
const OUT = args[0] && !args[0].startsWith('--') ? args[0] : 'reports/resources';
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const BASE = opt('--url', 'http://127.0.0.1:8787');
const DSF = Number(opt('--dsf', '1'));
const WS = BASE.replace(/^http/, 'ws');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function api(method, path, body, ck = cookie, raw = false) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(ck ? { cookie: ck } : {}) },
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (raw) return r;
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
      state: null,
      op: (msg) =>
        new Promise((res, rej) => {
          const op = 'o' + ++n + Math.random().toString(36).slice(2, 8);
          acks.set(op, { res, rej });
          ws.send(JSON.stringify({ ...msg, op }));
        }),
      close: () => ws.close(),
    };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 2 }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state') {
        b.state = m;
        if (!b.ready) ((b.ready = true), resolve(b));
      }
      if (m.t === 'ack') (acks.get(m.op)?.res(m), acks.delete(m.op));
      if (m.t === 'err' && m.op)
        (acks.get(m.op)?.rej(new Error(m.code + ' ' + (m.msg ?? ''))), acks.delete(m.op));
    };
  });
}

await api('POST', '/api/auth/dev', { email: 'dev@example.com' });
const s = await api('POST', '/api/sessions', { title: 'AI 教學設計工作坊', mode: 'named', theme: 'coral' });
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket`)).token);
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;

// 議程：文字雲＋投票
const wc = await host.op({
  t: 'host.add',
  type: 'wordcloud',
  title: '',
  config: { question: '今天最想帶走的一個詞？' },
});
const poll = await host.op({
  t: 'host.add',
  type: 'poll',
  title: '',
  config: { question: '你最想先試哪個 AI 工具？', options: ['ChatGPT', 'Claude', 'Gemini', 'NotebookLM'] },
});
for (const id of [wc.id, poll.id]) await host.op({ t: 'host.status', aid: id, status: 'open' });
await host.op({ t: 'host.current', aid: wc.id });

const NAMES = ['王小明', '林怡君', '陳志豪', '張雅婷', '李建宏', '黃淑芬', '吳宗翰', '劉佩珊'];
const WORDS = ['提示詞', '備課', '提示詞', '回饋', '差異化', '提示詞', '備課', '素養'];
const joins = await Promise.all(NAMES.map((name) => api('POST', '/api/join', { code: s.code, name }, '')));
const bots = await Promise.all(joins.map((j) => bot(j.token)));
for (const [i, b] of bots.entries()) {
  await b.op({ t: 'submit', aid: wc.id, data: { word: WORDS[i] } });
  await b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 4] } });
}

// 學員不能動課程資料（伺服器端擋）
await assert.rejects(
  bots[0].op({ t: 'host.res', action: 'add', kind: 'link', url: 'https://x.tw' }),
  /forbidden/,
);

// 範例 PDF（用瀏覽器印一頁）
const browser = await chromium.launch();
const tmp = await browser.newPage();
await tmp.setContent(
  '<h1 style="font-family:sans-serif">AI 教學設計工作坊</h1><p style="font-family:sans-serif">今日簡報（範例）</p>',
);
const pdf = await tmp.pdf({ format: 'A4' });
const pngBuf = await tmp.screenshot({ clip: { x: 0, y: 0, width: 200, height: 120 } });
await tmp.close();

async function upload(name, buf) {
  const r = await fetch(`${BASE}/api/sessions/${s.id}/resfile?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { cookie, origin: BASE },
    body: buf,
  });
  assert.equal(r.status, 200, await r.clone().text());
  return (await r.json()).id;
}
const pdfId = await upload('今日簡報.pdf', pdf);
// 不接受的檔案
const bad = await fetch(`${BASE}/api/sessions/${s.id}/resfile?name=x.html`, {
  method: 'POST',
  headers: { cookie, origin: BASE },
  body: '<html><script>alert(1)</script>'.padEnd(40),
});
assert.equal(bad.status, 400);

await host.op({ t: 'host.res', action: 'add', kind: 'file', file: pdfId, title: '今日簡報', when: 'now' });
await host.op({
  t: 'host.res',
  action: 'add',
  kind: 'link',
  url: 'www.naer.edu.tw/PageDoc/Detail?fid=1',
  title: '延伸閱讀：教學設計',
  note: '課後可以慢慢看',
  when: 'now',
});
const imgId = await upload('分組名單.png', pngBuf);
await host.op({
  t: 'host.res',
  action: 'add',
  kind: 'file',
  file: imgId,
  title: '分組名單（課後才給）',
  when: 'after',
});
await host.op({
  t: 'host.res',
  action: 'add',
  kind: 'link',
  url: 'https://forms.gle/AbCdEf123',
  title: '課後回饋表單',
  when: 'after',
});
await sleep(300);
const hres = host.state.session.res;
assert.equal(hres.length, 4);
const after = hres.find((r) => r.title.startsWith('分組名單'));
const feedback = hres.find((r) => r.title === '課後回饋表單');
assert.equal(bots[0].state.session.res.length, 2, '學員只看到現在給的');
assert.ok(!bots[0].state.session.res.some((r) => r.when === 'after'));
assert.equal((await fetch(BASE + after.url)).status, 404, '課後才給的檔案上課中拿不到');
const pdfRes = await fetch(BASE + hres[0].url);
assert.equal(pdfRes.status, 200);
assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
assert.ok(pdfRes.headers.get('content-disposition').includes(encodeURIComponent('今日簡報.pdf')));
assert.equal(
  (await api('GET', `/api/review?code=${s.code}`, null, '', true)).status,
  410,
  '上課中沒有複習頁',
);

// 推播回饋表單
await host.op({ t: 'host.res', action: 'push', id: feedback.id });
await sleep(300);
assert.equal(bots[0].state.session.push.id, feedback.id);
assert.equal(bots[0].state.session.res.length, 3, '推播的會改成現在給');

const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: DSF === 1 ? 2 : DSF,
  isMobile: true,
  hasTouch: true,
};
const desk = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: DSF };
const proj = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: DSF };
const errors = [];
async function ctxFor(opts, tok) {
  const ctx = await browser.newContext({ colorScheme: 'light', ...opts });
  if (tok)
    await ctx.addInitScript(
      ([k, v]) => localStorage.setItem(k, v),
      [`irs.tok.participant.${s.code}`, JSON.stringify(tok)],
    );
  return ctx;
}
async function open(ctx, url) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(url + ' ' + e.message));
  await p.goto(BASE + url);
  await sleep(1500);
  return p;
}
const snap = async (p, name, full = false) => {
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log('✓', name);
};

// 學員手機：推播卡片
const me = { token: joins[0].token, name: joins[0].name, sid: joins[0].sid };
const pc = await ctxFor(phone, me);
const pp = await open(pc, `/room/${s.code}`);
await pp.getByRole('alertdialog').waitFor();
await snap(pp, 'phone-push');
await pp.getByRole('button', { name: '知道了' }).click();
await pp.getByRole('button', { name: /資料/ }).click();
await sleep(500);
await snap(pp, 'phone-files');
await pp.keyboard.press('Escape');

// 投影：推播的大 QR
const sc = await ctxFor(proj);
const sp = await open(sc, `/stage/${s.id}#t=${stageTok}`);
await snap(sp, 'stage-push');

// 講師控制台：課程資料
const hc = await ctxFor(desk);
const [ck, cv] = cookie.split('=');
await hc.addCookies([{ name: ck, value: cv, url: BASE }]);
const hp = await open(hc, `/host/${s.id}`);
await hp
  .getByRole('button', { name: /課程資料/ })
  .first()
  .click();
await sleep(600);
await snap(hp, 'host-res');
const dlg = hp.locator('dialog[open] .body');
// 資料清單：每則的推播、現在給／課後才給、QR、複製、修改、上下移、刪除
await dlg.evaluate((el) => {
  const sec = el.querySelector('section');
  el.parentElement.scrollTop = sec.offsetTop - 40;
});
await hp.getByRole('button', { name: '修改', exact: true }).nth(1).click();
await sleep(400);
await snap(hp, 'host-res-list');
await hp.getByRole('button', { name: '取消' }).click();
await dlg.evaluate((el) => (el.parentElement.scrollTop = 99999));
await sleep(300);
await snap(hp, 'host-review');

// 結束研習：公開文字雲
await host.op({ t: 'host.res', action: 'unpush' });
await host.op({ t: 'host.session', patch: { review: { on: true, days: 30, acts: [wc.id] } } });
await host.op({ t: 'host.current', aid: null });
await api('PATCH', `/api/sessions/${s.id}`, { status: 'ended' });
await sleep(400);
assert.equal((await fetch(BASE + after.url)).status, 200, '結束後課後才給的檔案拿得到');

const anon = await (await api('GET', `/api/review?code=${s.code}`, null, '', true)).json();
assert.equal(anon.res.length, 4);
assert.deepEqual(
  anon.acts.map((a) => [a.info.id, a.pub]),
  [[wc.id, true]],
  '沒憑證只看到公開的活動',
);
assert.equal(anon.you, null);
const mine = await (
  await fetch(`${BASE}/api/review?code=${s.code}`, { headers: { authorization: `Bearer ${joins[0].token}` } })
).json();
assert.equal(mine.you.name, '王小明');
const mp = mine.acts.find((a) => a.info.id === poll.id);
assert.equal(mp.pub, false);
assert.equal(mp.view.agg, undefined, '不公開的活動不給全班結果');
assert.deepEqual(mp.view.mine.choices, [0]);
// 別場次的憑證不算
const other = await api('POST', '/api/sessions', { title: '別場', mode: 'anonymous' });
const oj = await api('POST', '/api/join', { code: other.code }, '');
const cross = await (
  await fetch(`${BASE}/api/review?code=${s.code}`, { headers: { authorization: `Bearer ${oj.token}` } })
).json();
assert.equal(cross.you, null);

// 學員：結束畫面、複習頁（有憑證）
const ep = await open(pc, `/room/${s.code}`);
await snap(ep, 'phone-ended', true);
const rp = await open(pc, `/r/${s.code}`);
await snap(rp, 'phone-review', true);
// 換一支手機：點原本的加入網址 → 直接到複習頁
const nc = await ctxFor(phone);
const np = await open(nc, `/j/${s.code}`);
assert.ok(np.url().endsWith(`/r/${s.code}`), '加入網址自動帶到複習頁：' + np.url());
await snap(np, 'phone-review-newphone', true);

// 關掉複習頁
await host.op({ t: 'host.session', patch: { review: { on: false, days: 30, acts: [] } } });
assert.equal((await api('GET', `/api/review?code=${s.code}`, null, '', true)).status, 410);

for (const b of [host, ...bots]) b.close();
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('全部通過');
