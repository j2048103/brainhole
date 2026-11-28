#!/usr/bin/env node
/**
 * 新工具的實機截圖（說明頁與自我驗收用）：對本機站（pnpm dev，DEV_LOGIN=1）建立示範場次，
 * 截手機、講師、投影三種尺寸。用法：node tools/shots/features.mjs <wall|...> [輸出資料夾] [--url …] [--dsf 2]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const args = process.argv.slice(2);
const WHAT = args[0] ?? 'wall';
const OUT = args[1] && !args[1].startsWith('--') ? args[1] : 'reports/features';
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const BASE = opt('--url', 'http://127.0.0.1:8787');
const DSF = Number(opt('--dsf', '1'));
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
export function bot(token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WS}/ws?token=${encodeURIComponent(token)}`);
    const acks = new Map();
    let n = 0;
    const b = {
      state: null,
      wall: new Map(),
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
const s = await api('POST', '/api/sessions', {
  title: '115 學年度教師增能研習',
  mode: 'named',
  theme: process.env.THEME || 'coral',
});
const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket`)).token);
const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
const NAMES = [
  '王小明',
  '林怡君',
  '陳志豪',
  '張雅婷',
  '李建宏',
  '黃淑芬',
  '吳宗翰',
  '劉佩珊',
  '蔡明哲',
  '楊雅雯',
  '許家豪',
  '鄭宜蓁',
  '謝承恩',
  '郭庭瑜',
  '洪志明',
  '曾馨儀',
  '周俊傑',
  '賴怡如',
  '徐振宇',
  '葉佳穎',
];
const joins = await Promise.all(NAMES.map((name) => api('POST', '/api/join', { code: s.code, name }, '')));
const bots = await Promise.all(joins.map((j) => bot(j.token)));

const browser = await chromium.launch();
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: DSF === 1 ? 2 : DSF,
  isMobile: true,
  hasTouch: true,
};
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: DSF };
const proj = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: DSF };
async function page(ctxOpts, url, withCookie = false) {
  const ctx = await browser.newContext({ colorScheme: 'light', ...ctxOpts });
  if (withCookie) {
    const [k, v] = cookie.split('=');
    await ctx.addCookies([{ name: k, value: v, url: BASE }]);
  }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error('pageerror', url, e.message));
  await p.goto(BASE + url);
  await sleep(1200);
  return p;
}
async function student(name) {
  const p = await page(phone, `/j/${s.code}`);
  const f = p.getByRole('textbox').first();
  if (await f.count()) await f.fill(name);
  await p
    .getByRole('button')
    .filter({ hasText: /進入|加入|開始/ })
    .first()
    .click();
  await sleep(1500);
  return p;
}
const snap = async (p, name, full = false) => {
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log('✓', name);
};

if (WHAT === 'wall') {
  // 目前活動是投票，提問牆在旁邊隨時可問
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '今天最想學會哪一招？', options: ['分組討論', '即時回饋', '數位評量', '課堂經營'] },
  });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });
  const qa = await host.op({
    t: 'host.add',
    type: 'qa',
    title: '提問牆',
    config: { prompt: '有什麼想問的？隨時丟上來', anonymous: true, moderate: false },
  });
  await host.op({ t: 'host.session', patch: { wall: qa.id } });
  const qs = [
    '分組時有人一直不講話，怎麼辦？',
    '即時回饋的結果要怎麼放進成績？',
    '學生沒有手機的話可以怎麼參與？',
    '可以示範一次怎麼帶討論嗎？',
    '數位評量會不會讓學生只想猜答案？',
  ];
  const ids = [];
  for (let i = 0; i < qs.length; i++)
    ids.push((await bots[i].op({ t: 'submit', aid: qa.id, data: { text: qs[i] } })).id);
  const likes = [9, 14, 5, 3, 7];
  await Promise.all(
    likes.flatMap((n, k) =>
      bots.slice(0, n).map((b) => b.op({ t: 'react', aid: qa.id, id: ids[k], on: true })),
    ),
  );
  await host.op({ t: 'host.moderate', aid: qa.id, id: ids[3], answered: true });

  const sp = await student('廖老師');
  await snap(sp, 'wall-phone-button');
  await sp.getByRole('button', { name: /提問/ }).first().click();
  await sleep(800);
  await snap(sp, 'wall-phone-open');

  const hp = await page(desk, `/host/${s.id}`, true);
  await hp
    .getByRole('button', { name: /提問牆/ })
    .first()
    .click();
  await sleep(800);
  await snap(hp, 'wall-host');

  const st = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await sleep(800);
  await snap(st, 'wall-stage-hint');
  await host.op({ t: 'host.session', patch: { spot: { aid: qa.id, id: ids[1] } } });
  await sleep(1200);
  await snap(st, 'wall-stage-spot');

  // 手機寬度的講師（遙控）
  const hm = await page(phone, `/host/${s.id}`, true);
  await hm
    .getByRole('button', { name: /提問牆/ })
    .first()
    .click();
  await sleep(800);
  await snap(hm, 'wall-host-phone');
}

if (WHAT === 'groups') {
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '你教哪個學習階段？', options: ['國小', '國中', '高中'] },
  });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });
  await Promise.all(bots.map((b, i) => b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 3] } })));
  const sp = await student('廖老師');
  await sp.getByText('國中').first().click();
  await sp.getByRole('button', { name: /送出/ }).first().click();
  await sleep(500);
  await host.op({ t: 'host.groups', action: 'make', by: 'mix', n: 5, aid: poll.id });
  await sleep(1500);
  await snap(sp, 'groups-phone-notice');
  await sp.getByRole('button', { name: /好/ }).first().click();
  await sleep(400);
  await snap(sp, 'groups-phone-chip');

  const hp = await page(desk, `/host/${s.id}`, true);
  await hp.getByRole('button', { name: /^分組/ }).first().click();
  await sleep(600);
  await hp.getByRole('radio', { name: /異質/ }).first().click();
  await sleep(400);
  await snap(hp, 'groups-host');

  const st = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await host.op({ t: 'host.session', patch: { showGroups: true } });
  await sleep(1200);
  await snap(st, 'groups-stage');
  await host.op({ t: 'host.session', patch: { showGroups: false } });

  // 分組白板
  const g = host.state.session.groups;
  const board = await host.op({
    t: 'host.add',
    type: 'board',
    title: '分組白板',
    config: {
      frames: g.names.map((name, i) => ({ id: 'g' + (i + 1), bg: 'grid', label: name })),
      groups: true,
      follow: false,
      mode: 'own',
    },
  });
  await host.op({ t: 'host.status', aid: board.id, status: 'open' });
  await host.op({ t: 'host.current', aid: board.id });
  const ideas = [
    '先分工再討論',
    '用計時器控時間',
    '每人說一句',
    '畫心智圖',
    '輪流當記錄',
    '最後上台分享',
    '用便利貼投票',
    '先寫再說',
  ];
  const COLS = ['#fff176', '#ffab91', '#a5d6a7', '#90caf9', '#f48fb1'];
  await Promise.all(
    bots.map((b, i) => {
      const gi = b.state.you.group.i;
      return b
        .op({
          t: 'board.op',
          aid: board.id,
          ops: [
            {
              k: 'add',
              obj: {
                id: 'n' + i + Math.random().toString(36).slice(2, 7),
                frame: 'g' + (gi + 1),
                kind: 'note',
                x: 120 + (i % 4) * 300,
                y: 140 + Math.floor(i / 4) * 120,
                w: 170,
                h: 150,
                color: COLS[i % 5],
                text: ideas[i % ideas.length],
              },
            },
          ],
        })
        .catch((e) => console.error('note', e.message));
    }),
  );
  await host.op({ t: 'host.update', aid: board.id, config: { page: 1 } });
  await sleep(1500);
  await snap(st, 'groups-stage-board');
  await snap(sp, 'groups-phone-board');
}

if (WHAT === 'flow') {
  const steps = [
    {
      type: 'segment',
      title: '開場與報到',
      common: { plan: 10 },
      config: { kind: 'talk', note: '掃 QR code 加入' },
    },
    {
      type: 'poll',
      title: '',
      common: { plan: 5 },
      config: { question: '你帶過分組討論嗎？', options: ['常常', '偶爾', '還沒有'] },
    },
    {
      type: 'segment',
      title: '小組討論',
      common: { plan: 15 },
      config: { kind: 'discuss', note: '每組討論：學生不講話時，你會怎麼引導？' },
    },
    {
      type: 'segment',
      title: '休息',
      common: { plan: 10 },
      config: { kind: 'break', note: '喝口水，十分鐘後回來' },
    },
    {
      type: 'scale',
      title: '課後回饋',
      common: { plan: 5 },
      config: { question: '今天的研習', items: ['內容實用', '講師清楚'] },
    },
  ];
  for (const d of steps) await host.op({ t: 'host.add', ...d });
  const sp = await student('廖老師');
  const st = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await host.op({ t: 'host.next' }); // 開場
  await host.op({ t: 'host.next' }); // 投票（5 分鐘）
  await Promise.all(
    bots.map((b, i) =>
      b.op({ t: 'submit', aid: host.state.session.current, data: { choices: [i % 3] } }).catch(() => {}),
    ),
  );
  await sleep(1500);
  await snap(st, 'flow-stage-corner');
  await snap(sp, 'flow-phone-chip');
  await host.op({ t: 'host.next' }); // 小組討論（15 分鐘）
  await sleep(2500);
  await snap(st, 'flow-stage-segment');
  await snap(sp, 'flow-phone-segment');
  const hp = await page(desk, `/host/${s.id}`, true);
  await sleep(500);
  await snap(hp, 'flow-host');
  await hp
    .getByRole('button', { name: /計時|\d+:\d\d/ })
    .first()
    .click();
  await sleep(600);
  await snap(hp, 'flow-host-timer');
  await host.op({ t: 'host.current', aid: null });
  await host.op({ t: 'host.timer', action: 'start', secs: 2, label: '安靜寫下來' });
  await host.op({ t: 'host.timer', action: 'big', big: true });
  await sleep(3500);
  await snap(st, 'flow-stage-up');
}

if (WHAT === 'gallery') {
  // 示範照片：tools 外面先產生好（IMG_DIR，有 full0.jpg / thumb0.jpg …）
  const { readFileSync } = await import('node:fs');
  const DIR = process.env.IMG_DIR;
  const g = await host.op({
    t: 'host.add',
    type: 'gallery',
    title: '小組海報',
    config: { prompt: '拍下你們這組的海報', perPerson: 1, rate: true },
  });
  await host.op({ t: 'host.status', aid: g.id, status: 'open' });
  await host.op({ t: 'host.current', aid: g.id });
  const CAP = [
    '我們的班級公約',
    '小王子心智圖',
    '校園祕密基地',
    '綠豆發芽一週',
    '分數加法四步驟',
    '',
    '老街的故事',
  ];
  const up = (tok, f) =>
    fetch(`${BASE}/api/upload?aid=${g.id}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${tok}`, 'content-type': 'image/jpeg' },
      body: readFileSync(`${DIR}/${f}`),
    }).then((r) => r.json());
  const ids = [];
  for (let i = 0; i < 7; i++) {
    const a = await up(joins[i].token, `full${i}.jpg`);
    const b = await up(joins[i].token, `thumb${i}.jpg`);
    ids.push(
      (await bots[i].op({ t: 'submit', aid: g.id, data: { img: a.id, thumb: b.id, text: CAP[i] } })).id,
    );
  }
  for (let r = 0; r < 20; r++)
    for (let i = 0; i < 7; i++)
      if (r !== i && (r + i) % 3 !== 0)
        await bots[r].op({ t: 'rate', aid: g.id, id: ids[i], v: 5 - ((r * 7 + i) % 3 === 0) - (i === 4) });
  const sp = await student('廖老師');
  await sp.locator('input[type=file]').setInputFiles(`${DIR}/w7.jpg`);
  await sleep(800);
  await sp.getByRole('textbox').first().fill('今天我學到：合作、聆聽、分享');
  await snap(sp, 'gallery-phone-pick');
  await sp.getByRole('button', { name: /上傳作品/ }).click();
  await sleep(2500);
  await sp.evaluate(() => window.scrollTo(0, 520));
  await sleep(600);
  await snap(sp, 'gallery-phone-wall');
  const st = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(stageTok)}`);
  await sleep(1500);
  await snap(st, 'gallery-stage');
  const hp = await page(desk, `/host/${s.id}`, true);
  await sleep(1200);
  await snap(hp, 'gallery-host');
  await host.op({ t: 'host.session', patch: { spot: { aid: g.id, id: ids[1] } } });
  await sleep(1500);
  await snap(st, 'gallery-stage-spot');
  const rp = await page(desk, `/host/${s.id}/report`, true);
  await sleep(1500);
  const [dl] = await Promise.all([
    rp.waitForEvent('download'),
    rp.getByRole('button', { name: /PDF/ }).first().click(),
  ]);
  await dl.saveAs(`${OUT}/gallery-report.pdf`);
}

if (WHAT === 'cert') {
  // 課後回饋：量表＋文字，部分學員作答；設定研習證明
  const sc = await host.op({
    t: 'host.add',
    type: 'scale',
    title: '課後回饋',
    config: { question: '今天的研習', items: ['內容實用', '講師清楚', '願意推薦給同事'] },
  });
  const ot = await host.op({
    t: 'host.add',
    type: 'opentext',
    title: '',
    config: { prompt: '今天最大的收穫是什麼？', bank: [] },
  });
  for (const id of [sc.id, ot.id]) await host.op({ t: 'host.status', aid: id, status: 'open' });
  const SAY = [
    '分組討論的引導技巧，下週就能用在班上',
    '原來計時器加上流程，課堂節奏可以這麼清楚',
    '匿名提問牆讓害羞的學生也敢問問題',
    '學到用文字雲快速收集學生想法',
    '和其他學校老師交流很有收穫',
    '希望下次有更多實作時間',
  ];
  await Promise.all(
    bots.slice(0, 18).map((b, i) =>
      b.op({
        t: 'submit',
        aid: sc.id,
        data: { ratings: [5 - (i % 3 === 0), 5 - (i % 4 === 0), 4 + (i % 2)] },
      }),
    ),
  );
  await Promise.all(
    bots.slice(0, 6).map((b, i) => b.op({ t: 'submit', aid: ot.id, data: { text: SAY[i] } })),
  );
  const cert = {
    on: true,
    org: '示範國中教務處',
    hours: 3,
    date: '2026 年 11 月 28 日',
    signer: '陳老師',
    need: sc.id,
  };
  await host.op({ t: 'host.session', patch: { cert } });
  await host.op({ t: 'host.current', aid: null });
  const sp = await student('廖老師');
  await snap(sp, 'cert-phone-wait');
  await sp
    .getByRole('button', { name: /研習證明/ })
    .first()
    .click();
  await sleep(1200);
  await snap(sp, 'cert-phone-need');
  // 先完成回饋的情況：改成不用先完成，再下載
  await host.op({ t: 'host.session', patch: { cert: { ...cert, need: null } } });
  await sleep(600);
  const [dl] = await Promise.all([
    sp.waitForEvent('download'),
    sp
      .getByRole('button', { name: /下載研習證明/ })
      .last()
      .click(),
  ]);
  await dl.saveAs(`${OUT}/cert.pdf`);
  await sleep(500);
  await snap(sp, 'cert-phone-done');
  await host.op({ t: 'host.session', patch: { cert } });
  const hp = await page(desk, `/host/${s.id}`, true);
  await hp
    .getByRole('button', { name: /研習證明/ })
    .first()
    .click();
  await sleep(1500);
  await snap(hp, 'cert-host');
  // 證明的樣子：預覽，點姓名選起來（說明頁用）
  const cv = hp.locator('dialog[open] canvas');
  await cv.scrollIntoViewIfNeeded();
  const bb = await cv.boundingBox();
  if (bb) await hp.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.41);
  await sleep(500);
  await hp.locator('dialog[open] input[type=range]').scrollIntoViewIfNeeded();
  await snap(hp, 'cert-editor');
  const [dl2] = await Promise.all([
    hp.waitForEvent('download'),
    hp.getByRole('button', { name: /下載全部證明/ }).click(),
  ]);
  await dl2.saveAs(`${OUT}/certs-all.pdf`);
  const rp = await page(desk, `/host/${s.id}/report`, true);
  await sleep(1500);
  const [dl3] = await Promise.all([
    rp.waitForEvent('download'),
    rp.getByRole('button', { name: /PDF/ }).first().click(),
  ]);
  await dl3.saveAs(`${OUT}/report.pdf`);
  console.log('✓ pdfs');
}

await browser.close();
for (const b of bots) b.close();
host.close();
process.exit(0);
