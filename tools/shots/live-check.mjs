#!/usr/bin/env node
/**
 * 正式站上線檢查：用壓測帳號建立一個檢查用場次，截首頁、說明頁、學員手機、投影（等待、投票、文字雲），
 * 並檢查新版檔案（sw.js 版本、圖示、插圖）都拿得到、頁面沒有錯誤。跑完刪掉場次。
 * 用法（GitHub Actions → Live check）：LOADTEST_KEY=… node tools/shots/live-check.mjs --url https://irs.winnie.tw reports/live
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const args = process.argv.slice(2);
const OUT = args.find((a) => !a.startsWith('--') && !a.startsWith('http')) ?? 'reports/live';
const BASE = args[args.indexOf('--url') + 1]?.startsWith('http')
  ? args[args.indexOf('--url') + 1]
  : 'https://irs.winnie.tw';
const WS = BASE.replace(/^http/, 'ws');
const KEY = process.env.LOADTEST_KEY || '';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function api(method, path, body, ck = cookie, extra = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(ck ? { cookie: ck } : {}), ...extra },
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

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`);
};

// 1. 新版檔案
const sw = await (await fetch(BASE + '/sw.js')).text();
const swVer = sw.match(/brainhole-v\d+/)?.[0] ?? '?';
const want = readFileSync(new URL('../../apps/web/public/sw.js', import.meta.url), 'utf8').match(
  /brainhole-v\d+/,
)?.[0];
check('sw.js 版本', swVer === want, `正式站 ${swVer}，程式碼 ${want}`);
const pre = [...sw.matchAll(/'(\/[^']+\.(?:png|ico))'/g)].map((m) => m[1]);
for (const p of pre) {
  const r = await fetch(BASE + p);
  check('圖示 ' + p, r.ok && Number(r.headers.get('content-length') ?? 1) > 0, String(r.status));
}

// 2. 建立檢查場次
await api('POST', '/api/auth/loadtest', undefined, '', { 'x-loadtest-key': KEY });
const s = await api('POST', '/api/sessions', {
  title: '上線檢查（自動刪除）',
  mode: 'anonymous',
  theme: 'coral',
});
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket`)).token);
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
const hop = async (m) => (await sleep(400), host.op(m));
const poll = await hop({
  t: 'host.add',
  type: 'poll',
  title: '',
  config: { question: '今天的步調如何？', options: ['剛好', '有點快', '有點慢'] },
});
const wc = await hop({
  t: 'host.add',
  type: 'wordcloud',
  title: '',
  config: { question: '用一個詞形容你的班級', perPerson: 3 },
});
await hop({ t: 'host.status', aid: poll.id, status: 'open' });
await hop({ t: 'host.status', aid: wc.id, status: 'open' });
const joins = await Promise.all(
  Array.from({ length: 10 }, () => api('POST', '/api/join', { code: s.code }, '')),
);
const bots = await Promise.all(joins.map((j) => bot(j.token)));
await Promise.all(
  bots.map((b, i) => b.op({ t: 'submit', aid: poll.id, data: { choices: [[0, 0, 1, 0, 2][i % 5]] } })),
);
const WORDS = ['團結', '活潑', '有創意', '好奇', '溫暖', '團結', '活潑', '團結', '認真', '熱情'];
await Promise.all(bots.map((b, i) => b.op({ t: 'submit', aid: wc.id, data: { word: WORDS[i] } })));

// 3. 截圖
const browser = await chromium.launch();
const errors = [];
const page = async (opts, url) => {
  const c = await browser.newContext({ colorScheme: 'light', ...opts });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${url}: ${m.text()}`));
  await p.goto(BASE + url);
  await sleep(1500);
  return p;
};
const shot = async (p, name) => {
  await sleep(1200);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  // 在記錄裡印一份小 JPEG（base64），不用下載 Artifacts 也能看截圖
  if (process.env.PRINT_SHOTS) {
    const jpg = await p.screenshot({ type: 'jpeg', quality: 55, scale: 'css' });
    console.log(`SHOT ${name} ${jpg.toString('base64')}`);
  }
  console.log('📸', name);
};
const imgsOk = (p) =>
  p.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const proj = { viewport: { width: 1600, height: 900 } };
const desk = { viewport: { width: 1440, height: 900 } };

const home = await page(phone, '/');
await shot(home, 'phone-home');
let bad = await imgsOk(home);
check('首頁插圖都載入', !bad.length, bad.join(' '));
const fav = await home.evaluate(() =>
  [...document.querySelectorAll('link[rel~=icon],link[rel=apple-touch-icon]')].map((l) =>
    l.getAttribute('href'),
  ),
);
check(
  '網頁圖示是新檔名',
  fav.every((h) => /-v\d+\./.test(h) && pre.includes(h)),
  fav.join(' '),
);
const footer = await home.evaluate(() => document.body.innerText);
check('頁尾兩行', footer.includes('Winnie EdTech Lab') && footer.includes('專業讓你稱職 熱情使你傑出'));

// 體驗入口（擁有者在管理頁開著時）：首頁有入口，按「開始體驗」進到示範場次（資料 24 小時後自動刪除）
const cfg = await fetch(BASE + '/api/auth/config').then((r) => r.json());
if (cfg.trial) {
  check('首頁有體驗入口', (await home.locator('a[href="/demo"]').count()) > 0);
  const demo = await page(desk, '/demo');
  await demo.getByRole('button', { name: '開始體驗' }).click();
  await demo.waitForURL(/\/host\/s/, { timeout: 15000 }).catch(() => {});
  await demo.waitForSelector('[role="note"]', { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  await shot(demo, 'desk-demo-host');
  check(
    '體驗入口進到示範場次',
    /\/host\/s/.test(demo.url()) && (await demo.getByText(/體驗模式/).count()) > 0,
    demo.url(),
  );
  // 講師控制台要看得到「加入連結」（學員點了直接加入），也有「分享加入連結」按鈕
  const jl = await demo
    .locator('.join input')
    .inputValue({ timeout: 5000 })
    .catch(() => '');
  check(
    '控制台有加入連結可分享',
    jl.startsWith(BASE + '/j/') && (await demo.getByRole('button', { name: /分享加入連結/ }).count()) > 0,
    jl,
  );
} else console.log('⏭️  體驗入口已關閉，略過');

const help = await page(desk, '/help');
await shot(help, 'desk-help');
await help.evaluate(() => window.scrollTo(0, 900));
await help.evaluate(() =>
  Promise.all([...document.images].map((i) => ((i.loading = 'eager'), i.decode().catch(() => {})))),
);
await shot(help, 'desk-help-2');
bad = await imgsOk(help);
check('說明頁截圖都載入', !bad.length, bad.join(' '));

// 動態使用說明（/motion）：說明頁有入口、按播放會動
check('說明頁有動畫說明入口', (await help.locator('a[href="/motion/"]').count()) > 0);
const motion = await page(phone, '/motion');
await motion.waitForFunction(() => window.__guide, null, { timeout: 15000 }).catch(() => {});
await shot(motion, 'phone-motion');
await motion.click('#bigplay').catch(() => {});
await sleep(2500);
const mt = await motion.evaluate(() => window.__guide?.time ?? 0);
check('動畫說明會播放', mt > 1 && mt < 6, `播到 ${mt.toFixed(1)} 秒`);
bad = await imgsOk(motion);
check('動畫說明插圖都載入', !bad.length, bad.join(' '));
const login = await page(desk, '/host');
await shot(login, 'desk-login');

// 網址有 # 時按語言切換也要換（Winnie 回報：說明頁點過目錄後按「中」沒反應）
await help.goto(BASE + '/help#bigqr');
await sleep(800);
const flip = async () => {
  await help
    .getByRole('button', { name: /語言|Language/ })
    .first()
    .click();
  await help.waitForLoadState('load');
  await sleep(1200);
  return help.evaluate(() => document.documentElement.lang);
};
const toEn = await flip();
const toZh = await flip();
check('網址有 # 也能切換中英文', toEn === 'en' && toZh === 'zh-Hant', `${toEn} → ${toZh}`);

const st = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
await shot(st, 'stage-wait');
bad = await imgsOk(st);
check('投影等待頁插圖載入', !bad.length, bad.join(' '));

const stu = await page(phone, `/j/${s.code}`);
const enter = stu
  .getByRole('button')
  .filter({ hasText: /進入|加入|開始/ })
  .first();
if (await enter.count()) await enter.click();
await sleep(1500);
await shot(stu, 'phone-waiting');
bad = await imgsOk(stu);
check('學員等待畫面插圖載入', !bad.length, bad.join(' '));

await hop({ t: 'host.current', aid: poll.id });
await shot(st, 'stage-poll');
await shot(stu, 'phone-poll');
check('學員看到投票', (await stu.getByText('今天的步調如何？').count()) > 0);

await hop({ t: 'host.current', aid: wc.id });
await shot(st, 'stage-wordcloud');
await shot(stu, 'phone-wordcloud');
const cloudWords = await st.evaluate(() => document.body.innerText);
check(
  '投影文字雲有詞',
  ['團結', '活潑', '溫暖'].every((w) => cloudWords.includes(w)),
);

// 研習工具：提問牆、分組（新功能上線時加在這裡）
const wq = await hop({ t: 'host.add', type: 'qa', title: '提問牆', config: { prompt: '隨時提問' } });
await hop({ t: 'host.session', patch: { wall: wq.id } });
await sleep(1500);
check('學員看到「提問」按鈕', (await stu.getByRole('button', { name: /提問/ }).count()) > 0);
const gr = await hop({ t: 'host.groups', action: 'make', by: 'random', n: 2 }).then(
  () => 'ok',
  (e) => String(e),
);
await sleep(1500);
check('學員看到自己的組別', gr === 'ok' && (await stu.getByText(/你在第/).count()) > 0, gr);
await shot(stu, 'phone-tools');
// 分組名單投影在大螢幕時開計時器：角落的倒數要在名單上面看得到（2026-12-20 總檢修正）
await hop({ t: 'host.session', patch: { showGroups: true } });
await hop({ t: 'host.timer', action: 'start', secs: 120 });
await sleep(1500);
const timerOnTop = await st.evaluate(() => {
  const el = [...document.querySelectorAll('.card.fixed')].find((e) => /\d:\d\d/.test(e.textContent));
  if (!el) return '找不到計時器';
  const r = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ? 'ok' : '被蓋住';
});
await shot(st, 'stage-groups-timer');
check('分組名單投影時看得到計時器', timerOnTop === 'ok', timerOnTop);
await hop({ t: 'host.session', patch: { showGroups: false } });
await hop({ t: 'host.timer', action: 'hide' });
await hop({ t: 'host.add', type: 'segment', title: '休息', common: { plan: 5 }, config: { kind: 'break' } });
await hop({ t: 'host.current', aid: wc.id });
const nx = await hop({ t: 'host.next' }).then(
  (a) => (a.id ? 'ok' : 'no-id'),
  (e) => String(e),
);
await sleep(1500);
check('下一步自動計時，學員看到倒數', nx === 'ok' && (await stu.getByText(/4:5\d|5:00/).count()) > 0, nx);
await shot(st, 'stage-flow');
await hop({
  t: 'host.session',
  patch: { cert: { on: true, org: '上線檢查', hours: 1, date: '', signer: '', need: null } },
});
await sleep(1500);
const cg = await bots[0].op({ t: 'cert.get', name: '上線檢查' }).then(
  (a) => (a.cert?.ok ? 'ok' : a.cert?.why),
  (e) => String(e),
);
const gl = await hop({ t: 'host.add', type: 'gallery', title: '作品牆', config: { prompt: '上線檢查' } });
await hop({ t: 'host.status', aid: gl.id, status: 'open' });
await hop({ t: 'host.current', aid: gl.id });
const png = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);
const upG = () =>
  fetch(`${BASE}/api/upload?aid=${gl.id}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${joins[1].token}`, 'content-type': 'image/png' },
    body: png,
  }).then((r) => r.json());
const gres = await Promise.all([upG(), upG()])
  .then(([a, b]) =>
    bots[1].op({ t: 'submit', aid: gl.id, data: { img: a.id, thumb: b.id, text: '上線檢查作品' } }),
  )
  .then(
    () => 'ok',
    (e) => String(e),
  );
await sleep(1500);
check('作品牆上傳與顯示', gres === 'ok' && (await stu.getByText('上線檢查作品').count()) > 0, gres);
await shot(stu, 'phone-gallery');
check(
  '研習證明可以下載',
  cg === 'ok' && (await stu.getByRole('button', { name: /研習證明/ }).count()) > 0,
  cg,
);

// 結束研習後：講師按「下一步」會被擋下，投影停在「研習結束」畫面
await api('PATCH', `/api/sessions/${s.id}`, { status: 'ended' });
const nextAfterEnd = await hop({ t: 'host.next', lang: 'zh' }).then(
  () => 'ok',
  (e) => String(e),
);
await sleep(1500);
await shot(st, 'stage-ended');
check(
  '結束後不會被推回活動',
  /closed/.test(nextAfterEnd) && (await st.getByText(/研習結束/).count()) > 0,
  nextAfterEnd,
);

check('頁面沒有錯誤', !errors.length, errors.slice(0, 5).join(' | '));

await browser.close();
bots.forEach((b) => b.close());
host.close();
await api('DELETE', `/api/sessions/${s.id}`).catch(() => {});
writeFileSync(`${OUT}/result.json`, JSON.stringify(results, null, 2));
if (process.env.GITHUB_STEP_SUMMARY)
  writeFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## 正式站檢查 ${BASE}\n\n` +
      results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? '：' + r.detail : ''}`).join('\n') +
      '\n',
    { flag: 'a' },
  );
const fails = results.filter((r) => !r.ok).length;
console.log(fails ? `❌ ${fails} 項沒過` : '✅ 全部通過');
process.exit(fails ? 1 : 0);
