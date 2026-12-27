#!/usr/bin/env node
/**
 * 使用說明的截圖：英文介面、英文示範內容；加 --lang zh 換成中文（示範內容的中文在 help-zh.json）。
 * 對本機站（DEV_LOGIN=1）拍；分享版的截圖由 tools/kit/help-shots.mjs 一次拍完。
 * 用法：node tools/shots/help-en.mjs [場景…] [--lang zh] [--out 資料夾] [--url …]
 *   環境變數 SHOT_KEY：用通行碼登入；SHOT_WEB：截圖上顯示的網址（連到 --url 的本機站）
 *   場景：core acts wall groups flow timer cert res gallery sessions（不給 = 全部）
 * 之後：python3 tools/shots/to-help.py --en-all <資料夾>（把 PNG 轉成 public/help/en/*.webp）
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { asSite } from './as-site.mjs';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = opt('--out', 'reports/help-en');
const BASE = opt('--url', 'http://127.0.0.1:8787');
const WS = BASE.replace(/^http/, 'ws');
const ALL = ['core', 'acts', 'wall', 'groups', 'flow', 'timer', 'cert', 'res', 'gallery', 'sessions', 'demo'];
const picked = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const LANG = opt('--lang', 'en');
const ZH = LANG === 'zh' ? JSON.parse(readFileSync(new URL('./help-zh.json', import.meta.url), 'utf8')) : {};
/** 示範內容換成目前的語言（物件裡的字全部換） */
const L = (v) =>
  typeof v === 'string'
    ? (ZH[v] ?? v)
    : Array.isArray(v)
      ? v.map(L)
      : v && typeof v === 'object' && !(v instanceof Uint8Array)
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'lang' ? LANG : L(x)]))
        : v;
/** 介面上的字 */
const U = (en, zh) => (LANG === 'zh' ? zh : en);
/** 瀏覽器用的網址：截圖和 QR code 上會出現 */
const WEB = process.env.SHOT_WEB ?? BASE;
const SCENES = picked.length ? picked : ALL;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function api(method, path, body, ck = cookie) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(ck ? { cookie: ck } : {}) },
    body:
      body == null
        ? undefined
        : typeof body === 'string' || body instanceof Uint8Array
          ? body
          : JSON.stringify(L(body)),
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
      state: null,
      op: (msg) =>
        new Promise((res, rej) => {
          const op = 'o' + ++n + Math.random().toString(36).slice(2, 8);
          acks.set(op, { res, rej });
          ws.send(JSON.stringify({ ...L(msg), op }));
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

const NAMES = [
  'Emma Chen',
  'Liam Wang',
  'Olivia Lin',
  'Noah Huang',
  'Ava Chang',
  'Ethan Lee',
  'Mia Wu',
  'Lucas Liu',
  'Sophia Tsai',
  'Mason Yang',
  'Isabella Hsu',
  'Logan Kuo',
  'Amelia Hung',
  'James Tseng',
  'Harper Chou',
  'Henry Lai',
  'Ella Hsieh',
  'Jack Yeh',
  'Grace Lu',
  'Leo Su',
];
const ME = 'Ms. Lee';
/** 建一個場次：講師機器人、投影憑證、n 位學員（named 用英文名字，匿名用英文代號） */
async function session(title, mode = 'anonymous', n = 24) {
  const s = await api('POST', '/api/sessions', { title, mode, theme: 'coral', lang: 'en' });
  const host = await bot((await api('POST', `/api/sessions/${s.id}/ticket?lang=${LANG}`)).token);
  const stageTok = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
  const joins = [];
  for (let i = 0; i < n; i++)
    joins.push(
      await api(
        'POST',
        '/api/join',
        { code: s.code, lang: 'en', ...(mode === 'named' ? { name: NAMES[i % NAMES.length] } : {}) },
        '',
      ),
    );
  const bots = await Promise.all(joins.map((j) => bot(j.token)));
  return { ...s, host, stageTok, joins, bots, close: () => [host, ...bots].forEach((b) => b.close()) };
}

const browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const proj = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 };
const errors = [];
async function page(ctxOpts, url, withCookie = false) {
  const ctx = await browser.newContext({
    colorScheme: 'light',
    serviceWorkers: WEB === BASE ? 'allow' : 'block',
    ...ctxOpts,
  });
  if (WEB !== BASE) await asSite(ctx, WEB, BASE);
  await ctx.addInitScript((l) => localStorage.setItem('irs.lang', l), LANG);
  if (withCookie) {
    const [k, v] = cookie.split('=');
    await ctx.addCookies([{ name: k, value: v, url: WEB }]);
  }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(url + ' ' + e.message));
  await p.goto(WEB + url);
  await sleep(1400);
  return p;
}
async function stage(s) {
  const p = await page(proj, `/stage/${s.id}#t=${encodeURIComponent(s.stageTok)}`);
  // 點一下開啟聲音，左下角的提示才會收起
  await p.mouse.click(800, 880);
  await sleep(300);
  return p;
}
const hostPage = (s, o = desk) => page(o, `/host/${s.id}`, true);
async function student(s, name) {
  const p = await page(phone, `/j/${s.code}`);
  const f = p.getByRole('textbox').first();
  if (name && (await f.count())) await f.fill(L(name));
  await p
    .getByRole('button', { name: U(/^Join/, /^加入/) })
    .first()
    .click();
  await sleep(1600);
  return p;
}
const snap = async (p, name, o = {}) => {
  await p.screenshot({ path: `${OUT}/${name}.png`, ...o });
  console.log('✓', name);
};
const R = (i, k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
const POLL = {
  question: 'Which skill do you most want to learn today?',
  options: ['Group discussion', 'Instant feedback', 'Digital assessment', 'Classroom management'],
  multi: false,
};

if (process.env.SHOT_KEY) await api('POST', '/api/auth/key', { key: process.env.SHOT_KEY });
else await api('POST', '/api/auth/dev', { email: 'dev@example.com' });

/* ---------- 基本流程：建立、控制台、投影、學員、報告、大 QR、抽籤、即時回饋 ---------- */
if (SCENES.includes('core')) {
  const dp = await page(desk, '/host', true);
  await dp.getByRole('textbox').first().fill(L('12/5 Teacher Workshop'));
  await snap(dp, 'create-raw', { fullPage: true });

  const s = await session('Teacher Workshop 2026');
  const { host, bots } = s;
  const poll = await host.op({ t: 'host.add', type: 'poll', title: '', config: POLL });
  await host.op({
    t: 'host.add',
    type: 'wordcloud',
    title: '',
    config: { question: 'One word to describe your class' },
  });
  await host.op({
    t: 'host.add',
    type: 'quiz',
    title: '',
    config: {
      question: 'What is the highest level of Bloom’s taxonomy?',
      options: ['Remember', 'Understand', 'Apply', 'Create'],
      correct: 3,
      explain: 'Create sits at the top of the revised taxonomy.',
    },
  });
  const st = await stage(s);
  await snap(st, 'stage-wait');
  const jp = await page(phone, `/j/${s.code}`);
  await snap(jp, 'join', { fullPage: true });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });
  await Promise.all(
    bots.map((b, i) =>
      b.op({ t: 'submit', aid: poll.id, data: { choices: [[0, 1, 1, 2, 1, 3, 0, 1][i % 8]] } }),
    ),
  );
  await sleep(1500);
  await snap(st, 'stage-poll');
  const sp = await student(s);
  await snap(sp, 'phone-poll');
  const hp = await hostPage(s);
  await hp.getByText(L(POLL.question)).first().click();
  await sleep(700);
  await snap(hp, 'console');
  const rp = await page(desk, `/host/${s.id}/report`, true);
  await sleep(1200);
  await snap(rp, 'report');
  // 大 QR
  await host.op({ t: 'host.session', patch: { bigQr: true } });
  await sleep(1200);
  await snap(st, 'stage-bigqr');
  await host.op({ t: 'host.session', patch: { bigQr: false } });
  // 抽籤
  await host.op({ t: 'host.pick', fresh: true });
  await sleep(2500);
  await snap(st, 'stage-pick');
  await sleep(4000);
  // 即時回饋（小測驗公布後，學員打開回饋）
  const qz = host.state ? null : null;
  void qz;
  s.close();
  // 即時回饋另外開一場（有開放回饋）
  const s2 = await session('Teacher Workshop 2026', 'anonymous', 28);
  await s2.host.op({ t: 'host.session', patch: { pulse: true } });
  const q = await s2.host.op({
    t: 'host.add',
    type: 'quiz',
    title: '',
    config: {
      question: 'What is the highest level of Bloom’s taxonomy?',
      options: ['Remember', 'Understand', 'Apply', 'Create'],
      correct: 3,
      explain: 'Create sits at the top of the revised taxonomy.',
    },
  });
  await s2.host.op({ t: 'host.status', aid: q.id, status: 'open' });
  await s2.host.op({ t: 'host.current', aid: q.id });
  const pp = await student(s2);
  await pp.getByText(L('Create'), { exact: true }).first().click();
  await pp
    .getByRole('button', { name: U(/Submit/, /送出/) })
    .first()
    .click();
  await sleep(400);
  await s2.host.op({ t: 'host.status', aid: q.id, status: 'revealed' });
  await sleep(1200);
  await pp
    .getByRole('button', { name: U(/Feedback/, /回饋/) })
    .last()
    .click();
  await sleep(800);
  await snap(pp, 'phone-pulse');
  s2.close();
}

/* ---------- 九種活動的投影畫面 ---------- */
if (SCENES.includes('acts')) {
  const s = await session('Teacher Workshop 2026');
  const { host, bots } = s;
  const st = await stage(s);
  const ACTS = [
    [
      'wordcloud',
      { question: 'One word to describe your class' },
      (i) => ({
        word: ['Lively', 'Curious', 'Quiet', 'Energetic', 'Lively', 'Creative', 'Curious', 'Lively'][i % 8],
      }),
    ],
    [
      'opentext',
      { prompt: 'What was your biggest takeaway today?', bank: [] },
      (i) =>
        i < 8
          ? {
              text: [
                'Group facilitation tips',
                'The timer keeps the pace clear',
                'The question wall is great',
                'Word clouds collect ideas fast',
                'Talking with other teachers',
                'I want more hands-on time',
                'Assessment design',
                'Trying it in class tomorrow',
              ][i],
            }
          : null,
    ],
    [
      'scale',
      {
        question: 'Today’s workshop',
        items: ['Useful content', 'Clear presenter', 'Would recommend'],
        minLabel: 'Strongly disagree',
        maxLabel: 'Strongly agree',
      },
      (i) => ({ ratings: [5 - (i % 3 === 0), 4 + (i % 2), 5 - (i % 4 === 0)] }),
    ],
    [
      'qa',
      { prompt: 'Any questions?' },
      (i) =>
        i < 5
          ? {
              text: [
                'Can you share the slides?',
                'What group size works best?',
                'Does this work for younger kids?',
                'How do I handle students who don’t join in?',
                'Can I set my own timer?',
              ][i],
            }
          : null,
    ],
    ['board', { frames: [{ id: 'f1', bg: 'grid', label: 'New ideas to try this term' }], mode: 'all' }, null],
    [
      'ranking',
      {
        question: 'What should we improve first?',
        options: ['Classroom order', 'Student engagement', 'Homework turn-in', 'Parent communication'],
      },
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
      {
        question: 'How important and how urgent is this?',
        xLabel: 'Urgent',
        xMin: 'Not urgent',
        xMax: 'Very urgent',
        yLabel: 'Important',
        yMin: 'Not important',
        yMax: 'Very important',
      },
      (i) => ({ x: 0.15 + Math.abs(R(i, 1)) * 0.8, y: 0.2 + Math.abs(R(i, 2)) * 0.75 }),
    ],
    [
      'quiz',
      {
        question: 'What is the tallest mountain in Taiwan?',
        options: ['Yushan', 'Xueshan', 'Hehuanshan', 'Alishan'],
        correct: 0,
        explain: 'Yushan’s main peak is 3,952 m.',
      },
      (i) => ({ choice: i % 7 === 0 ? 1 : i % 7 === 1 ? 2 : 0 }),
    ],
  ];
  for (const [type, config, ans] of ACTS) {
    const title = type === 'board' ? config.frames[0].label : '';
    const a = await host.op({ t: 'host.add', type, title, config });
    await host.op({ t: 'host.status', aid: a.id, status: 'open' });
    await host.op({ t: 'host.current', aid: a.id });
    if (type === 'board') {
      const notes = [
        ['Learning community', '#fff176', 140, 160],
        ['Board games', '#ffab91', 340, 200],
        ['Flipped class', '#a5d6a7', 560, 150],
        ['PBL projects', '#90caf9', 800, 220],
        ['Peer teaching', '#f48fb1', 1020, 170],
        ['Group work', '#fff176', 260, 420],
        ['AI quiz writing', '#ce93d8', 520, 460],
        ['Outdoor learning', '#a5d6a7', 900, 440],
      ];
      await Promise.all(
        notes.map(([text, color, x, y], i) =>
          bots[i].op({
            t: 'board.op',
            aid: a.id,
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
          }),
        ),
      );
    } else
      await Promise.all(
        bots.map((b, i) => {
          const d = ans(i);
          return d
            ? b.op({ t: 'submit', aid: a.id, data: d }).catch((e) => console.error(type, e.message))
            : null;
        }),
      );
    if (type === 'quiz') await host.op({ t: 'host.status', aid: a.id, status: 'revealed' });
    await sleep(1600);
    await snap(st, 'act-' + type);
  }
  s.close();
}

/* ---------- 提問牆 ---------- */
if (SCENES.includes('wall')) {
  const s = await session('Teacher Workshop 2026', 'named', 20);
  const { host, bots } = s;
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { ...POLL, question: 'Pick a skill to learn' },
  });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });
  const qa = await host.op({
    t: 'host.add',
    type: 'qa',
    title: 'Question wall',
    config: { prompt: 'Anything you want to ask? Post it anytime', anonymous: true, moderate: false },
  });
  await host.op({ t: 'host.session', patch: { wall: qa.id } });
  const qs = [
    'What if someone in the group never speaks?',
    'How do I turn instant-feedback results into grades?',
    'How can students without phones take part?',
    'Could you demo how to lead a discussion?',
    'Will digital quizzes make students just guess?',
  ];
  const ids = [];
  for (let i = 0; i < qs.length; i++)
    ids.push((await bots[i].op({ t: 'submit', aid: qa.id, data: { text: qs[i] } })).id);
  const likes = [14, 9, 5, 3, 7];
  await Promise.all(
    likes.flatMap((n, k) =>
      bots.slice(0, n).map((b) => b.op({ t: 'react', aid: qa.id, id: ids[k], on: true })),
    ),
  );
  const sp = await student(s, ME);
  await sp
    .getByRole('button', { name: U(/Ask/, /提問/) })
    .first()
    .click();
  await sleep(900);
  await snap(sp, 'tool-wall-phone');
  const st = await stage(s);
  await host.op({ t: 'host.session', patch: { spot: { aid: qa.id, id: ids[1] } } });
  await sleep(1500);
  await snap(st, 'tool-wall-spot');
  s.close();
}

/* ---------- 分組 ---------- */
if (SCENES.includes('groups')) {
  const s = await session('Teacher Workshop 2026', 'named', 20);
  const { host, bots } = s;
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: {
      question: 'Which grade level do you teach?',
      options: ['Elementary', 'Middle school', 'High school'],
    },
  });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });
  await Promise.all(bots.map((b, i) => b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 3] } })));
  const sp = await student(s, ME);
  await sp.getByText(L('Middle school')).first().click();
  await sp
    .getByRole('button', { name: U(/Submit/, /送出/) })
    .first()
    .click();
  await sleep(500);
  await host.op({ t: 'host.groups', action: 'make', by: 'mix', n: 5, aid: poll.id, lang: 'en' });
  await sleep(1500);
  await snap(sp, 'tool-groups-phone');
  const st = await stage(s);
  await host.op({ t: 'host.session', patch: { showGroups: true } });
  await sleep(1300);
  await snap(st, 'tool-groups-stage');
  s.close();
}

/* ---------- 流程 ---------- */
if (SCENES.includes('flow')) {
  const s = await session('Teacher Workshop 2026', 'named', 20);
  const { host, bots } = s;
  const steps = [
    {
      type: 'segment',
      title: 'Welcome & check-in',
      common: { plan: 10 },
      config: { kind: 'talk', note: 'Scan the QR code to join' },
    },
    {
      type: 'poll',
      title: '',
      common: { plan: 5 },
      config: {
        question: 'Have you led group discussions before?',
        options: ['Often', 'Sometimes', 'Not yet'],
      },
    },
    {
      type: 'segment',
      title: 'Group discussion',
      common: { plan: 15 },
      config: {
        kind: 'discuss',
        note: 'In your group: when students stay silent, how would you guide them?',
      },
    },
    {
      type: 'segment',
      title: 'Break',
      common: { plan: 10 },
      config: { kind: 'break', note: 'Grab some water, back in ten minutes' },
    },
  ];
  for (const d of steps) await host.op({ t: 'host.add', ...d });
  const sp = await student(s, ME);
  const st = await stage(s);
  await host.op({ t: 'host.next', lang: 'en' });
  await host.op({ t: 'host.next', lang: 'en' });
  await Promise.all(
    bots.map((b, i) =>
      b.op({ t: 'submit', aid: host.state.session.current, data: { choices: [i % 3] } }).catch(() => {}),
    ),
  );
  await sleep(1500);
  await snap(sp, 'tool-flow-phone');
  await host.op({ t: 'host.next', lang: 'en' });
  await sleep(2500);
  await snap(st, 'tool-flow-stage');
  s.close();
}

/* ---------- 計時器：六種畫面、設定 ---------- */
if (SCENES.includes('timer')) {
  const s = await session('Teacher Workshop 2026', 'anonymous', 4);
  const { host } = s;
  const st = await stage(s);
  const lens = { ring: 480, hourglass: 270, blocks: 200, marble: 220, city: 270, flip: 55 };
  for (const style of ['ring', 'hourglass', 'blocks', 'marble', 'city', 'flip']) {
    await host.op({ t: 'host.timer', action: 'look', look: { style, full: true } });
    await host.op({ t: 'host.timer', action: 'start', secs: lens[style] + 6, label: 'Group discussion' });
    await host.op({ t: 'host.timer', action: 'big', big: true });
    await sleep(6500);
    await snap(st, 'timer-' + style);
    await host.op({ t: 'host.timer', action: 'hide' });
    await sleep(600);
  }
  await host.op({
    t: 'host.timer',
    action: 'look',
    look: { style: 'marble', full: false, corner: 'br', size: 'm' },
  });
  const hp = await hostPage(s, { viewport: { width: 1440, height: 1300 }, deviceScaleFactor: 1 });
  await hp
    .getByRole('button', { name: U(/^Timer/, /^計時/) })
    .first()
    .click();
  await sleep(900);
  await snap(hp, 'timer-dialog');
  s.close();
}

/* ---------- 研習證明 ---------- */
if (SCENES.includes('cert')) {
  const s = await session('Teacher Workshop 2026', 'named', 20);
  const { host, bots } = s;
  const sc = await host.op({
    t: 'host.add',
    type: 'scale',
    title: 'Feedback',
    config: {
      question: 'Today’s workshop',
      items: ['Useful content', 'Clear presenter', 'Would recommend to colleagues'],
      minLabel: 'Strongly disagree',
      maxLabel: 'Strongly agree',
    },
  });
  await host.op({ t: 'host.status', aid: sc.id, status: 'open' });
  await Promise.all(
    bots.slice(0, 18).map((b, i) =>
      b.op({
        t: 'submit',
        aid: sc.id,
        data: { ratings: [5 - (i % 3 === 0), 5 - (i % 4 === 0), 4 + (i % 2)] },
      }),
    ),
  );
  const cert = {
    on: true,
    org: 'Demo Middle School, Academic Affairs',
    hours: 3,
    date: 'November 28, 2026',
    signer: 'Mr. Chen',
    need: null,
  };
  await host.op({ t: 'host.session', patch: { cert } });
  await host.op({ t: 'host.current', aid: null });
  const sp = await student(s, ME);
  await sp
    .getByRole('button', { name: U(/certificate/i, /證明/) })
    .first()
    .click();
  await sleep(1200);
  await snap(sp, 'tool-cert-phone');
  const hp = await hostPage(s, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await hp
    .getByRole('button', { name: U(/^Certificate/, /^研習證明/) })
    .first()
    .click();
  await sleep(1500);
  const cv = hp.locator('dialog[open] canvas');
  await cv.scrollIntoViewIfNeeded();
  const bb = await cv.boundingBox();
  if (bb) await hp.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.41);
  await sleep(500);
  await hp.locator('dialog[open] input[type=range]').scrollIntoViewIfNeeded();
  await sleep(300);
  await snap(hp, 'tool-cert');
  s.close();
}

/* ---------- 課程資料、推播、課後複習 ---------- */
if (SCENES.includes('res')) {
  const s = await session('AI Lesson Design Workshop', 'named', 8);
  const { host, bots, joins } = s;
  const wc = await host.op({
    t: 'host.add',
    type: 'wordcloud',
    title: '',
    config: { question: 'One word you want to take away today?' },
  });
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: {
      question: 'Which AI tool do you want to try first?',
      options: ['ChatGPT', 'Claude', 'Gemini', 'NotebookLM'],
    },
  });
  for (const id of [wc.id, poll.id]) await host.op({ t: 'host.status', aid: id, status: 'open' });
  await host.op({ t: 'host.current', aid: wc.id });
  const WORDS = [
    'Prompts',
    'Lesson prep',
    'Prompts',
    'Feedback',
    'Differentiation',
    'Prompts',
    'Lesson prep',
    'Literacy',
  ];
  for (const [i, b] of bots.entries()) {
    await b.op({ t: 'submit', aid: wc.id, data: { word: WORDS[i] } });
    await b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 4] } });
  }
  const tmp = await browser.newPage();
  await tmp.setContent(
    `<h1 style="font-family:sans-serif">${L('AI Lesson Design Workshop')}</h1><p style="font-family:sans-serif">${L('Today’s slides (sample)')}</p>`,
  );
  const pdf = await tmp.pdf({ format: 'A4' });
  const png = await tmp.screenshot({ clip: { x: 0, y: 0, width: 200, height: 120 } });
  await tmp.close();
  const upload = async (name, buf) => {
    const r = await fetch(`${BASE}/api/sessions/${s.id}/resfile?name=${encodeURIComponent(L(name))}`, {
      method: 'POST',
      headers: { cookie, origin: BASE },
      body: buf,
    });
    return (await r.json()).id;
  };
  await host.op({
    t: 'host.res',
    action: 'add',
    kind: 'file',
    file: await upload('Todays-slides.pdf', pdf),
    title: 'Today’s slides',
    when: 'now',
  });
  await host.op({
    t: 'host.res',
    action: 'add',
    kind: 'link',
    url: 'www.naer.edu.tw/PageDoc/Detail?fid=1',
    title: 'Further reading: lesson design',
    note: 'Read it at your own pace after class',
    when: 'now',
  });
  await host.op({
    t: 'host.res',
    action: 'add',
    kind: 'file',
    file: await upload('Group-list.png', png),
    title: 'Group list (after class)',
    when: 'after',
  });
  await host.op({
    t: 'host.res',
    action: 'add',
    kind: 'link',
    url: 'https://forms.gle/AbCdEf123',
    title: 'Feedback form',
    when: 'after',
  });
  await sleep(300);
  const feedback = host.state.session.res.find((r) => r.title === L('Feedback form'));
  // 投影先開好（開頁時會點一下開聲音，推播的大 QR 要在那之後才出現）
  const st = await stage(s);
  await host.op({ t: 'host.res', action: 'push', id: feedback.id });
  // 學員手機：推播卡片
  const pc = await browser.newContext({ colorScheme: 'light', serviceWorkers: 'block', ...phone });
  if (WEB !== BASE) await asSite(pc, WEB, BASE);
  await pc.addInitScript(
    ([k, v, l]) => (localStorage.setItem('irs.lang', l), localStorage.setItem(k, v)),
    [
      `irs.tok.participant.${s.code}`,
      JSON.stringify({ token: joins[0].token, name: joins[0].name, sid: joins[0].sid }),
      LANG,
    ],
  );
  const pp = await pc.newPage();
  await pp.goto(`${WEB}/room/${s.code}`);
  await pp.getByRole('alertdialog').waitFor();
  await sleep(800);
  await snap(pp, 'tool-res-phone');
  await sleep(500);
  await snap(st, 'tool-res-stage');
  // 講師：課程資料視窗
  const hp = await hostPage(s, { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  await hp
    .getByRole('button', { name: U(/^Files/, /^課程資料/) })
    .first()
    .click();
  await sleep(700);
  await snap(hp, 'tool-res');
  const dlg = hp.locator('dialog[open] .body');
  await dlg.evaluate((el) => {
    const sec = el.querySelector('section');
    el.parentElement.scrollTop = sec.offsetTop - 40;
  });
  await hp
    .getByRole('button', { name: U('Edit', '修改'), exact: true })
    .nth(1)
    .click();
  await sleep(500);
  await snap(hp, 'tool-res-edit');
  // 結束研習 → 課後複習頁
  await host.op({ t: 'host.res', action: 'unpush' });
  await host.op({ t: 'host.session', patch: { review: { on: true, days: 30, acts: [wc.id] } } });
  await host.op({ t: 'host.current', aid: null });
  await api('PATCH', `/api/sessions/${s.id}`, { status: 'ended' });
  await sleep(400);
  const rp = await pc.newPage();
  await rp.goto(`${WEB}/r/${s.code}`);
  await sleep(1800);
  await snap(rp, 'tool-review-phone', { fullPage: true });
  s.close();
}

/* ---------- 作品牆 ---------- */
if (SCENES.includes('gallery')) {
  const DIR = opt('--img', 'reports/help-en-img');
  if (!existsSync(`${DIR}/full0.jpg`)) throw new Error('先跑 python3 tools/shots/gallery-img.py ' + DIR);
  const s = await session('Teacher Workshop 2026', 'named', 20);
  const { host, bots, joins } = s;
  const g = await host.op({
    t: 'host.add',
    type: 'gallery',
    title: 'Group posters',
    config: { prompt: 'Take a photo of your group’s poster', perPerson: 1, rate: true },
  });
  await host.op({ t: 'host.status', aid: g.id, status: 'open' });
  await host.op({ t: 'host.current', aid: g.id });
  const CAP = [
    'Our class rules',
    'Little Prince mind map',
    'Secret spots on campus',
    'Bean sprouts: week 1',
    'Adding fractions in 4 steps',
    '',
    'Stories of the old street',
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
  await bots[8]
    .op({
      t: 'submit',
      aid: g.id,
      data: { url: 'https://www.canva.com/design/demo', text: 'Group 3: exploring the campus' },
    })
    .catch((e) => console.error('link', e.message));
  const st = await stage(s);
  await sleep(1500);
  await snap(st, 'tool-gallery-stage');
  const sp = await student(s, ME);
  await sp.locator('input[type=file]').setInputFiles(`${DIR}/w7.jpg`);
  await sleep(800);
  await sp.getByRole('textbox').nth(1).fill(L('Teamwork, listening, sharing'));
  await sleep(300);
  await snap(sp, 'tool-gallery-phone');
  const sp2 = await student(s, 'Mr. Wu');
  await sp2.getByText(U('🔗 Link', '🔗 連結')).first().click();
  await sleep(400);
  const boxes = sp2.getByRole('textbox');
  await boxes.nth(0).fill('padlet.com/class5/reflection');
  await boxes.nth(1).fill(L('Group 8: our reflections'));
  await sleep(300);
  await snap(sp2, 'tool-gallery-link');
  s.close();
}

/* ---------- 我的場次 ---------- */
if (SCENES.includes('sessions')) {
  const titles = [
    'Social studies: issue-based teaching',
    '12/10 Parent day',
    'Special education workshop',
    'Final exam review',
    'Competency-based assessment design',
  ];
  for (const t of titles)
    await api('POST', '/api/sessions', { title: t, mode: 'anonymous', theme: 'coral', lang: 'en' });
  const dp = await page({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }, '/host', true);
  await sleep(800);
  // 「我的場次」捲到上面，打開第二場的「更多」選單
  await dp
    .getByRole('heading', { name: U(/My sessions/, /我的場次/) })
    .first()
    .evaluate((el) => el.scrollIntoView());
  await dp.mouse.wheel(0, -16);
  await dp
    .getByRole('button', { name: U('More actions', '更多動作') })
    .nth(1)
    .click();
  await sleep(500);
  await snap(dp, 'find-sessions-raw');
}

/* ---------- 體驗入口 ---------- */
if (SCENES.includes('demo')) {
  await api('POST', '/api/admin/demo', { enabled: true });
  const dp = await page({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }, '/demo');
  await dp.screenshot({ path: `${OUT}/demo-raw.png`, fullPage: true });
  await api('POST', '/api/admin/demo', { enabled: false, purge: true });
}

await browser.close();
if (errors.length) console.error('頁面錯誤：\n' + errors.join('\n'));
process.exit(0);
