#!/usr/bin/env node
/**
 * 壓測：N 個機器人在同一個場次裡投票、貼便利貼、拖曳、按讚、斷線重連。
 *
 *   node tools/bots/bots.mjs --url http://127.0.0.1:8787 --n 50
 *   LOADTEST_KEY=… node tools/bots/bots.mjs --url https://irs.winnie.tw --n 100   # 正式站：用壓測帳號（見 .github/workflows/loadtest.yml）
 *
 * 驗收（規格第 8、11 節）：
 *   - 同時加入：N 人 10 秒內全部連線並拿到現狀，p95 < 2 秒
 *   - 突發投票：N 人 1 秒內同時投票，票數剛好 N，無遺失、無重複；送出 → 投影端更新 p95 < 800 ms
 *   - 白板混戰：每人貼 5 張便利貼、拖曳、同時編輯同一張，結束後所有裝置摘要碼相同
 *   - 重連風暴：全部斷線 3 秒後重連，已 ack 的資料都在，3 秒內回到同步
 *   - QA 贊同：N 人同時按同一題，剛好 N 票
 * 第 2 階段：
 *   - 排序、象限矩陣：每人一份，改答案不會多算
 *   - 小測驗：公布前學員與舞台拿不到正確答案，公布後答對率正確
 *   - 點點投票：N 人同時投同一張剛好 N 顆，超過每人上限被拒絕
 *   - 連線箭頭隨便利貼刪除、圖片上傳（假圖片與未開放的學員被拒絕）
 *   - 議程範本、共同講師（不能刪場次）、活動報告
 * 第 3 階段：
 *   - 脈動回饋：N 人同時回報，講師看到的人數剛好；改選不會多算；歸零後清空
 *   - 表情反應：舞台收到、學員收不到、每人限流
 *   - 抽籤：排除已抽過時 N 次抽到 N 個不同的人，第 N+1 次被拒絕；被抽到的人收到通知；學員不能抽
 *   - 100 人壓測：CI 另外用 --n 100 跑一次
 * 研習工具：
 *   - 提問牆：目前活動不是提問牆時，N 人同時提問、按「我也想問」，每台都收到全部；匿名時講師看不到名字；
 *     投影單題到舞台；先審後上時別人看不到、核准後才看到；學員不能開關提問牆
 *   - 分組：隨機平均、異質（同答案打散）、同答案同組；每人收到自己的組別與組員；新加入的人補進去；
 *     分組白板只能寫自己組那一頁；學員不能分組
 *   - 大計時器與流程：下一步依序開放並投影、截止上一個、有預計時間就自動計時；暫停／繼續／加時同步到每台；
 *     學員不能操作
 * 總檢（2026-12-20）：
 *   - 研習結束後講師不能按下一步／投影活動／開放／抽籤／分組／計時（投影不會離開結束畫面），公布與收回投影可以；重新開放後照常
 *   - 作品牆連結欄打中文或沒有點的字會被擋下，真的網址可以
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--'))
      acc.push([a.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] == null ? 'true' : arr[i + 1]]);
    return acc;
  }, []),
);
const BASE = (args.url || process.env.IRS_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const N = Number(args.n || 50);
const NOTES = Number(args.notes || 5);
const DEV_EMAIL = args.email || 'dev@example.com';
const WS_BASE = BASE.replace(/^http/, 'ws');
const V = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (arr, p) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};
const fmt = (n) => (Number.isFinite(n) ? `${Math.round(n)} ms` : '—');
const rid = (n = 10) =>
  Math.random()
    .toString(36)
    .slice(2, 2 + n)
    .padEnd(n, '0');
let cookie = args.cookie || '';
const LOADTEST_KEY = process.env.LOADTEST_KEY || '';
/** 執行中建立的場次，出錯時也要刪掉，不留垃圾資料 */
let created = null;
/** 被伺服器限流後重送的次數（見 Bot.op） */
let rateRetries = 0;

async function api(method, path, body, extra = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...extra },
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${await r.text()}`);
  const sc = r.headers.getSetCookie?.() ?? [];
  for (const c of sc) if (c.startsWith('irs_s=')) cookie = c.split(';')[0];
  return r.json();
}

/** 白板摘要碼（與 packages/shared 的 boardDigest 相同演算法） */
function digest(objs) {
  const s = [...objs]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((o) => `${o.id}:${Math.round(o.x)},${Math.round(o.y)}:${o.ver}:${o.text ?? ''}`)
    .join('|');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16) + ':' + objs.length;
}

class Bot {
  constructor(name, getToken) {
    this.name = name;
    this.getToken = getToken;
    this.items = new Map();
    this.aid = null;
    this.agg = null;
    this.acks = new Map();
    this.listeners = new Set();
    this.errors = [];
    this.lastViewAt = 0;
  }
  async connect() {
    const token = await this.getToken();
    return new Promise((resolve, reject) => {
      const t0 = performance.now();
      const ws = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(token)}`);
      this.ws = ws;
      let gotState = false;
      const timer = setTimeout(() => reject(new Error(`${this.name} timeout`)), 15000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: V }));
      ws.onerror = () => {};
      ws.onclose = (e) => {
        clearTimeout(timer);
        this.closeCode = e.code;
      };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        const now = performance.now();
        if (m.t === 'state') {
          this.state = m;
          if (!gotState) {
            gotState = true;
            clearTimeout(timer);
            resolve(now - t0);
          }
        } else if (m.t === 'view') {
          this.aid = m.view.aid;
          this.agg = m.view.agg ?? null;
          this.items = new Map((m.view.items ?? []).map((i) => [i.id, i]));
          this.lastViewAt = now;
        } else if (m.t === 'agg') {
          if (m.aid === this.aid) this.agg = m.agg;
        } else if (m.t === 'wall') {
          this.wall = new Map((m.view.items ?? []).map((i) => [i.id, i]));
        } else if (m.t === 'items') {
          if (m.aid === this.state?.session?.wall) {
            this.wall ??= new Map();
            for (const i of m.up) this.wall.set(i.id, i);
            for (const id of m.rm) this.wall.delete(id);
          }
          if (m.aid !== this.aid) return;
          for (const i of m.up) this.items.set(i.id, i);
          for (const id of m.rm) this.items.delete(id);
        } else if (m.t === 'pulse') {
          this.pulse = m;
        } else if (m.t === 'emotes') {
          this.emoteN = (this.emoteN ?? 0) + Object.values(m.counts).reduce((a, b) => a + b, 0);
        } else if (m.t === 'picked') {
          this.picks = [...(this.picks ?? []), m];
        } else if (m.t === 'ack') {
          this.acks.get(m.op)?.resolve(m);
          this.acks.delete(m.op);
        } else if (m.t === 'err') {
          this.errors.push(m);
          if (m.op) {
            this.acks.get(m.op)?.reject(new Error(`${m.code} ${m.msg ?? ''}`));
            this.acks.delete(m.op);
          }
        }
        for (const l of this.listeners) l(m, now);
      };
    });
  }
  send(msg) {
    this.ws.send(JSON.stringify(msg));
  }
  /**
   * 送出帶 op 的訊息並等 ack。
   * 伺服器每人每秒最多 10 筆寫入；被限流（rate_limited）時像正常前端一樣等一秒再送同一個 op，
   * 最多 3 次。次數記在 rateRetries，報告會印出來，不會藏起來。
   */
  async op(msg, op = 'op-' + rid(12)) {
    for (let tries = 0; ; tries++) {
      try {
        return await this.opOnce(msg, op);
      } catch (e) {
        if (!/^rate_limited/.test(e.message) || tries >= 3) throw e;
        rateRetries++;
        await sleep(1100);
      }
    }
  }
  opOnce(msg, op) {
    return new Promise((resolve, reject) => {
      this.acks.set(op, { resolve, reject });
      this.send({ ...msg, op });
      setTimeout(() => {
        if (this.acks.has(op)) {
          this.acks.delete(op);
          reject(new Error(`${this.name} ack timeout ${msg.t}`));
        }
      }, 10000);
    });
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitFor(fn, ms = 5000) {
  const t = performance.now();
  while (performance.now() - t < ms) {
    if (fn()) return performance.now() - t;
    await sleep(25);
  }
  return fn() ? performance.now() - t : -1;
}

async function main() {
  const report = { url: BASE, n: N, startedAt: new Date().toISOString(), checks: [] };
  const check = (name, ok, detail) => {
    report.checks.push({ name, ok, detail });
    console.log(`${ok ? '✅' : '❌'} ${name} — ${detail}`);
  };
  console.log(`腦洞壓測：${N} 個機器人 → ${BASE}`);
  const health = await fetch(BASE + '/api/health').then((r) => r.json());
  if (!health.ok) throw new Error('health check failed');

  if (!cookie && LOADTEST_KEY)
    await api('POST', '/api/auth/loadtest', {}, { 'x-loadtest-key': LOADTEST_KEY });
  else if (!cookie) await api('POST', '/api/auth/dev', { email: DEV_EMAIL });
  const s = await api('POST', '/api/sessions', { title: `壓測 ${N} 人`, mode: 'anonymous', theme: 'teal' });
  created = s.id;
  console.log(`場次 ${s.id}，加入碼 ${s.code}`);

  const host = new Bot('host', async () => (await api('POST', `/api/sessions/${s.id}/ticket`)).token);
  await host.connect();
  const stageToken = (await api('POST', `/api/sessions/${s.id}/stage`, {})).token;
  const stage = new Bot('stage', async () => stageToken);
  await stage.connect();

  // 投票活動
  const poll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '午餐吃什麼？', options: ['便當', '麵', '沙拉', '不吃'], multi: false },
  });
  await host.op({ t: 'host.status', aid: poll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: poll.id });

  // 1. 同時加入
  const tJoin = performance.now();
  const joins = await Promise.all(
    Array.from({ length: N }, () => api('POST', '/api/join', { code: s.code })),
  );
  const bots = joins.map((j, i) => new Bot(`bot${i}`, async () => j.token));
  const connectMs = await Promise.all(bots.map((b) => b.connect()));
  await waitFor(() => bots.every((b) => b.aid === poll.id));
  const allJoined = performance.now() - tJoin;
  check('同時加入', allJoined < 10000, `${N} 人全部拿到現狀共 ${fmt(allJoined)}（上限 10 秒）`);
  check(
    '連線延遲 p95',
    pct(connectMs, 95) < 2000,
    `p50 ${fmt(pct(connectMs, 50))}、p95 ${fmt(pct(connectMs, 95))}（上限 2000 ms）`,
  );

  // 2. 突發投票：1 秒內全部送出
  const aggLog = [];
  stage.listeners.add(
    (m, now) => m.t === 'agg' && m.aid === poll.id && aggLog.push({ now, voters: m.agg?.voters ?? 0 }),
  );
  const voteOps = [];
  const voteRes = await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 1000);
      const op = 'vote-' + i + '-' + rid(8);
      voteOps.push([b, op, i]);
      const t0 = performance.now();
      await b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 4] } }, op);
      return { t0, ackAt: performance.now() };
    }),
  );
  await waitFor(() => stage.agg?.voters === N && host.agg?.voters === N, 3000);
  // 送出 → 投影端：第一個在 ack 之後抵達投影端的聚合結果
  const lat = voteRes.map((r) => {
    const a = aggLog.find((x) => x.now >= r.ackAt);
    return a ? a.now - r.t0 : NaN;
  });
  const sum = (host.agg?.counts ?? []).reduce((a, b) => a + b, 0);
  check(
    '突發投票：票數',
    host.agg?.voters === N && sum === N,
    `投票人數 ${host.agg?.voters}，總票數 ${sum}（應為 ${N}）`,
  );
  check(
    '送出 → 投影端 p95',
    pct(lat, 95) < 800,
    `p50 ${fmt(pct(lat, 50))}、p95 ${fmt(pct(lat, 95))}、p99 ${fmt(pct(lat, 99))}（上限 800 ms）`,
  );
  // 重送同一個 op 不會多算
  await Promise.all(
    voteOps
      .slice(0, 10)
      .map(([b, op, i]) => b.op({ t: 'submit', aid: poll.id, data: { choices: [i % 4] } }, op)),
  );
  await sleep(400);
  check('重送冪等', host.agg?.voters === N, `10 人重送同一筆後投票人數仍為 ${host.agg?.voters}`);

  // 3. 白板混戰
  const board = await host.op({
    t: 'host.add',
    type: 'board',
    title: '白板壓測',
    // 每頁最多 300 張，所以每 50 人一頁（100 人壓測時兩頁）
    config: {
      frames: Array.from({ length: Math.ceil(N / 50) }, (_, k) => ({ id: 'f' + (k + 1), bg: 'grid' })),
      mode: 'all',
    },
  });
  await host.op({ t: 'host.status', aid: board.id, status: 'open' });
  await host.op({ t: 'host.current', aid: board.id });
  await waitFor(() => bots.every((b) => b.aid === board.id) && host.aid === board.id);
  const shared = 'hostnote' + rid(6);
  await host.op({
    t: 'board.op',
    aid: board.id,
    ops: [
      {
        k: 'add',
        obj: {
          id: shared,
          frame: 'f1',
          kind: 'note',
          x: 700,
          y: 380,
          w: 160,
          h: 160,
          color: '#fff176',
          text: '大家一起改',
        },
      },
    ],
  });
  await waitFor(() => bots.every((b) => b.items.has(shared)));
  let boardErrors = 0;
  await Promise.all(
    bots.map(async (b, i) => {
      const mine = [];
      for (let k = 0; k < NOTES; k++) {
        const id = `n${i}x${k}${rid(6)}`;
        mine.push(id);
        await b
          .op({
            t: 'board.op',
            aid: board.id,
            ops: [
              {
                k: 'add',
                obj: {
                  id,
                  frame: 'f' + (1 + Math.floor(i / 50)),
                  kind: 'note',
                  x: Math.random() * 1400,
                  y: Math.random() * 700,
                  w: 160,
                  h: 160,
                  color: '#ffcc80',
                  text: `${b.name}-${k}`,
                },
              },
            ],
          })
          .catch(() => boardErrors++);
        await sleep(Math.random() * 200);
      }
      // 拖曳：暫時位置 5 次，放手寫入
      const id = mine[0];
      let x = 100;
      for (let k = 0; k < 5; k++) {
        x += 20;
        b.send({ t: 'board.drag', aid: board.id, id, x, y: 200 });
        await sleep(100);
      }
      await b
        .op({ t: 'board.op', aid: board.id, ops: [{ k: 'set', id, patch: { x, y: 200, top: true } }] })
        .catch(() => boardErrors++);
      // 同時編輯同一張
      await b
        .op({
          t: 'board.op',
          aid: board.id,
          ops: [{ k: 'set', id: shared, patch: { text: `${b.name} 改的` } }],
        })
        .catch(() => boardErrors++);
    }),
  );
  const expect = N * NOTES + 1;
  const hostDigest = () => digest([...host.items.values()]);
  const syncMs = await waitFor(
    () => host.items.size === expect && bots.every((b) => digest([...b.items.values()]) === hostDigest()),
    5000,
  );
  const same = bots.filter((b) => digest([...b.items.values()]) === hostDigest()).length;
  check(
    '白板混戰：物件數',
    host.items.size === expect && boardErrors === 0,
    `講師端 ${host.items.size} 個物件（應為 ${expect}），錯誤 ${boardErrors}`,
  );
  check(
    '白板混戰：摘要碼一致',
    same === N && digest([...stage.items.values()]) === hostDigest(),
    `${same}/${N} 個機器人與講師端摘要碼相同（${hostDigest()}），收斂 ${fmt(syncMs)}`,
  );

  // 4. 重連風暴：全部斷線 3 秒後重連
  bots.forEach((b) => b.close());
  await sleep(3000);
  const tRe = performance.now();
  await Promise.all(
    bots.map(async (b) => {
      await sleep(Math.random() * 1000);
      return b.connect();
    }),
  );
  const reSync = await waitFor(
    () => bots.every((b) => b.aid === board.id && digest([...b.items.values()]) === hostDigest()),
    5000,
  );
  const reMs = performance.now() - tRe;
  check(
    '重連風暴：回到同步',
    reSync >= 0 && reMs < 4000,
    `${N} 人重連並回到同步共 ${fmt(reMs)}（含 0–1 秒隨機延遲，上限 3 秒 + 延遲）`,
  );
  host.send({ t: 'watch', aid: poll.id });
  await waitFor(() => host.aid === poll.id);
  check('重連風暴：票都在', host.agg?.voters === N, `重連後投票人數 ${host.agg?.voters}（應為 ${N}）`);
  host.send({ t: 'watch', aid: null });

  // 5. QA 贊同
  const qa = await host.op({ t: 'host.add', type: 'qa', title: '', config: { prompt: '有問題嗎？' } });
  await host.op({ t: 'host.status', aid: qa.id, status: 'open' });
  await host.op({ t: 'host.current', aid: qa.id });
  await waitFor(() => bots.every((b) => b.aid === qa.id) && host.aid === qa.id);
  const q = await bots[0].op({ t: 'submit', aid: qa.id, data: { text: '可以再講一次嗎？' } });
  await waitFor(() => bots.every((b) => b.items.has(q.id)));
  await Promise.all(
    bots.map(async (b) => {
      await sleep(Math.random() * 1000);
      const op = 'like-' + rid(10);
      await b.op({ t: 'react', aid: qa.id, id: q.id, on: true }, op);
      await b.op({ t: 'react', aid: qa.id, id: q.id, on: true }, op); // 重送
    }),
  );
  await waitFor(() => host.items.get(q.id)?.likes === N, 3000);
  check(
    'QA 贊同',
    host.items.get(q.id)?.likes === N,
    `同一題 ${host.items.get(q.id)?.likes} 票（應為 ${N}）`,
  );

  // 6. 權限：學員不能用講師指令
  const forbidden = await bots[1].op({ t: 'host.current', aid: null }).then(
    () => false,
    (e) => /forbidden/.test(e.message),
  );
  check('權限在伺服器端', forbidden, '學員送講師指令被拒絕');

  // 7. CSV 匯出
  const buf = new Uint8Array(
    await fetch(`${BASE}/api/sessions/${s.id}/export/${poll.id}.csv`, { headers: { cookie } }).then((r) =>
      r.arrayBuffer(),
    ),
  );
  const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf);
  const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  check(
    'CSV 匯出',
    bom && csv.includes('便當'),
    `${csv.split('\r\n').length} 行，含 UTF-8 BOM：${bom ? '是' : '否'}`,
  );

  /* ================= 第 2 階段 ================= */
  const goTo = async (aid) => {
    await host.op({ t: 'host.status', aid, status: 'open' });
    await host.op({ t: 'host.current', aid });
    await waitFor(() => bots.every((b) => b.aid === aid) && host.aid === aid && stage.aid === aid);
  };

  // 8. 排序：每人送一個完整順序
  const rank = await host.op({
    t: 'host.add',
    type: 'ranking',
    title: '',
    config: { question: '優先順序', options: ['甲', '乙', '丙'] },
  });
  await goTo(rank.id);
  const perms = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 800);
      await b.op({ t: 'submit', aid: rank.id, data: { order: perms[i % 6] } });
    }),
  );
  const badRank = await bots[0].op({ t: 'submit', aid: rank.id, data: { order: [0, 0, 1] } }).then(
    () => false,
    () => true,
  );
  await waitFor(() => host.agg?.n === N && stage.agg?.n === N, 3000);
  const avgSum = (host.agg?.avg ?? []).reduce((a, b) => a + (b ?? 0), 0);
  const distOk = (host.agg?.dist ?? []).every((d) => d.reduce((a, b) => a + b, 0) === N);
  check(
    '排序：每人一份',
    host.agg?.n === N && distOk && Math.abs(avgSum - 6) < 0.05 && badRank,
    `${host.agg?.n} 人作答（應為 ${N}），平均名次總和 ${avgSum.toFixed(2)}（應為 6），不完整的順序被拒絕：${badRank ? '是' : '否'}`,
  );

  // 9. 象限矩陣：每人點一個位置，改位置不會多一點
  const quad = await host.op({
    t: 'host.add',
    type: 'quadrant',
    title: '',
    config: { question: '重要 × 緊急' },
  });
  await goTo(quad.id);
  await Promise.all(
    bots.map(async (b) => {
      await sleep(Math.random() * 800);
      await b.op({ t: 'submit', aid: quad.id, data: { x: Math.random(), y: Math.random() } });
      await b.op({ t: 'submit', aid: quad.id, data: { x: 0.5, y: 0.5 } });
    }),
  );
  await waitFor(
    () => host.agg?.n === N && stage.agg?.pts?.length === N && stage.agg?.mean?.[0] === 0.5,
    3000,
  );
  check(
    '象限矩陣：散佈圖',
    host.agg?.n === N && stage.agg?.pts?.length === N && stage.agg?.mean?.[0] === 0.5,
    `${stage.agg?.pts?.length} 個點（應為 ${N}），平均位置 ${JSON.stringify(stage.agg?.mean)}`,
  );

  // 10. 小測驗：公布前學員與舞台拿不到答案
  const quiz = await host.op({
    t: 'host.add',
    type: 'quiz',
    title: '',
    config: { question: '1 + 1 = ?', options: ['1', '2', '3', '4'], correct: 1 },
  });
  await goTo(quiz.id);
  await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 800);
      await b.op({ t: 'submit', aid: quiz.id, data: { choice: i % 4 } });
    }),
  );
  const changed = await bots[0].op({ t: 'submit', aid: quiz.id, data: { choice: 3 } }).then(
    () => true,
    () => false,
  );
  const rightN = bots.filter((_, i) => i % 4 === 1).length;
  await waitFor(() => host.agg?.voters === N, 3000);
  const leaked =
    stage.agg !== null ||
    bots.some((b) => b.state?.agenda?.[0]?.config?.correct !== -1) ||
    stage.state?.agenda?.[0]?.config?.correct !== -1;
  check(
    '小測驗：公布前不洩漏答案',
    !leaked && host.agg?.answer === 1 && host.agg?.right === rightN && !changed,
    `舞台結果 ${stage.agg === null ? '隱藏' : '可見'}、學員端正確答案 ${bots[0].state?.agenda?.[0]?.config?.correct}、講師看到答對 ${host.agg?.right}（應為 ${rightN}）、預設不能改答案：${changed ? '可以改' : '是'}`,
  );
  await host.op({ t: 'host.status', aid: quiz.id, status: 'revealed' });
  await waitFor(
    () => stage.agg?.answer === 1 && bots.every((b) => b.state?.agenda?.[0]?.config?.correct === 1),
    3000,
  );
  check(
    '小測驗：公布答案與答對率',
    stage.agg?.answer === 1 && stage.agg?.right === rightN,
    `舞台看到答案 ${stage.agg?.answer}、答對 ${stage.agg?.right} / ${stage.agg?.voters}`,
  );

  // 11. 點點投票：每人 2 顆點，同時投同一張
  const dots = await host.op({
    t: 'host.add',
    type: 'board',
    title: '點點投票',
    config: { frames: [{ id: 'f1', bg: 'blank' }], mode: 'readonly', dots: 2 },
  });
  await goTo(dots.id);
  const noteIds = ['dotA' + rid(4), 'dotB' + rid(4), 'dotC' + rid(4)];
  await host.op({
    t: 'board.op',
    aid: dots.id,
    ops: noteIds.map((id, k) => ({
      k: 'add',
      obj: { id, frame: 'f1', kind: 'note', x: 100 + k * 300, y: 300, w: 160, h: 160, text: `點子 ${k + 1}` },
    })),
  });
  await waitFor(() => bots.every((b) => noteIds.every((id) => b.items.has(id))));
  let limitErr = 0;
  await Promise.all(
    bots.map(async (b) => {
      await sleep(Math.random() * 1000);
      const op = 'dot-' + rid(10);
      await b.op({ t: 'react', aid: dots.id, id: noteIds[0], on: true }, op);
      await b.op({ t: 'react', aid: dots.id, id: noteIds[0], on: true }, op); // 重送
      await b.op({ t: 'react', aid: dots.id, id: noteIds[1], on: true });
      await b.op({ t: 'react', aid: dots.id, id: noteIds[2], on: true }).catch((e) => {
        if (/limit/.test(e.message)) limitErr++;
      });
    }),
  );
  // 講師和每個機器人收到最後一次廣播的時間不一樣，要等到大家都收到
  await waitFor(
    () =>
      host.items.get(noteIds[0])?.dots === N &&
      host.items.get(noteIds[1])?.dots === N &&
      bots.every((b) => b.items.get(noteIds[0])?.dotted === true && b.items.get(noteIds[0])?.dots === N),
    3000,
  );
  const notDotted = bots.filter((b) => b.items.get(noteIds[0])?.dotted !== true).length;
  check(
    '點點投票：不重複、不超量',
    host.items.get(noteIds[0])?.dots === N &&
      host.items.get(noteIds[1])?.dots === N &&
      (host.items.get(noteIds[2])?.dots ?? 0) === 0 &&
      limitErr === N &&
      bots.every((b) => b.items.get(noteIds[0])?.dotted === true),
    `A ${host.items.get(noteIds[0])?.dots}、B ${host.items.get(noteIds[1])?.dots}、C ${host.items.get(noteIds[2])?.dots ?? 0}（應為 ${N}、${N}、0），第 3 顆被拒絕 ${limitErr} 次，沒看到自己點過的 ${notDotted} 人`,
  );

  // 12. 連線箭頭與圖片
  const link = 'link' + rid(6);
  await host.op({
    t: 'board.op',
    aid: dots.id,
    ops: [
      {
        k: 'add',
        obj: {
          id: link,
          frame: 'f1',
          kind: 'link',
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          from: noteIds[0],
          to: noteIds[1],
        },
      },
    ],
  });
  await waitFor(() => bots.every((b) => b.items.has(link)));
  await host.op({ t: 'board.op', aid: dots.id, ops: [{ k: 'del', id: noteIds[0] }] });
  const linkGone = await waitFor(
    () => bots.every((b) => !b.items.has(link) && !b.items.has(noteIds[0])),
    3000,
  );
  const png = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
    (c) => c.charCodeAt(0),
  );
  const ticket = (await api('POST', `/api/sessions/${s.id}/ticket`)).token;
  const up = await fetch(`${BASE}/api/upload?aid=${dots.id}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ticket}`, 'content-type': 'image/png' },
    body: png,
  }).then((r) => r.json());
  const served = up.id ? await fetch(BASE + up.url) : null;
  const studentUp = await fetch(`${BASE}/api/upload?aid=${dots.id}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${joins[0].token}`, 'content-type': 'image/png' },
    body: png,
  });
  const htmlUp = await fetch(`${BASE}/api/upload?aid=${dots.id}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ticket}`, 'content-type': 'image/png' },
    body: new TextEncoder().encode('<html><script>alert(1)</script></html>'),
  });
  const img = 'img' + rid(6);
  await host.op({
    t: 'board.op',
    aid: dots.id,
    ops: [
      { k: 'add', obj: { id: img, frame: 'f1', kind: 'image', x: 10, y: 10, w: 100, h: 100, src: up.id } },
    ],
  });
  await waitFor(() => bots.every((b) => b.items.has(img)));
  check(
    '白板：連線與圖片',
    linkGone >= 0 &&
      served?.status === 200 &&
      served.headers.get('content-type') === 'image/png' &&
      studentUp.status === 403 &&
      htmlUp.status === 400 &&
      bots.every((b) => b.items.get(img)?.src === up.id),
    `刪掉便利貼後箭頭一起消失：${linkGone >= 0 ? '是' : '否'}；圖片 ${served?.status}；學員未開放上傳 ${studentUp.status}；假圖片 ${htmlUp.status}`,
  );

  // 13. 議程範本：存成範本，用範本開新場次
  const tpl = await api('POST', `/api/sessions/${s.id}/template`, { name: '壓測範本' });
  const tpls = await api('GET', '/api/templates');
  const fromTpl = await api('POST', '/api/sessions', {
    title: '範本建立',
    mode: 'anonymous',
    theme: 'blue',
    template: tpl.id,
  });
  const builtin = await api('POST', '/api/sessions', {
    title: '內建範本',
    mode: 'anonymous',
    theme: 'blue',
    template: 'b:workshop',
  });
  const h2 = new Bot('host2', async () => (await api('POST', `/api/sessions/${fromTpl.id}/ticket`)).token);
  await h2.connect();
  const h3 = new Bot('host3', async () => (await api('POST', `/api/sessions/${builtin.id}/ticket`)).token);
  await h3.connect();
  const srcCount = host.state.agenda.length;
  check(
    '議程範本',
    tpls.some((x) => x.id === tpl.id && x.count === srcCount) &&
      h2.state.agenda.length === srcCount &&
      h2.state.agenda.every((a) => a.status === 'draft') &&
      h3.state.agenda.length === 4,
    `範本 ${srcCount} 個活動 → 新場次 ${h2.state.agenda.length} 個（全部草稿）；內建「工作坊」${h3.state.agenda.length} 個`,
  );
  h2.close();
  h3.close();
  await api('DELETE', `/api/sessions/${fromTpl.id}`, { confirm: '範本建立' });
  await api('DELETE', `/api/sessions/${builtin.id}`, { confirm: '內建範本' });
  await api('DELETE', `/api/templates/${tpl.id}`);

  // 14. 共同講師：用邀請連結登入，可以主持但不能刪除場次（要用本機開發登入，正式站略過）
  if (LOADTEST_KEY) console.log('⏭️  共同講師 — 正式站沒有開發登入，略過');
  else {
    const inv = await api('POST', `/api/sessions/${s.id}/invite`, {});
    let coCookie = '';
    const coApi = async (method, path, body) => {
      const r = await fetch(BASE + path, {
        method,
        headers: { 'content-type': 'application/json', ...(coCookie ? { cookie: coCookie } : {}) },
        body: body == null ? undefined : JSON.stringify(body),
      });
      for (const c of r.headers.getSetCookie?.() ?? [])
        if (c.startsWith('irs_s=')) coCookie = c.split(';')[0];
      return { status: r.status, data: await r.json().catch(() => null) };
    };
    const noInvite = await coApi('POST', '/api/auth/dev', { email: 'cohost@example.com' });
    const login = await coApi('POST', '/api/auth/dev', { email: 'cohost@example.com', invite: inv.token });
    const coList = await coApi('GET', '/api/sessions');
    const coTicket = await coApi('POST', `/api/sessions/${s.id}/ticket`);
    const coHost = new Bot('cohost', async () => coTicket.data.token);
    await coHost.connect();
    const coCan = await coHost.op({ t: 'host.status', aid: quiz.id, status: 'closed' }).then(
      () => true,
      () => false,
    );
    const coDel = await coApi('DELETE', `/api/sessions/${s.id}`, { confirm: `壓測 ${N} 人` });
    const coCreate = await coApi('POST', '/api/sessions', { title: 'x', mode: 'anonymous', theme: 'blue' });
    const cohosts = await api('GET', `/api/sessions/${s.id}/cohosts`);
    check(
      '共同講師',
      noInvite.status === 403 &&
        login.status === 200 &&
        coList.data?.some((x) => x.id === s.id && x.role === 'cohost') &&
        coCan &&
        coDel.status === 403 &&
        coCreate.status === 403 &&
        cohosts.length === 1,
      `沒邀請不能登入 ${noInvite.status}；用邀請登入 ${login.status}；可以操作活動：${coCan ? '是' : '否'}；刪除場次 ${coDel.status}；自己開場次 ${coCreate.status}`,
    );
    await api('DELETE', `/api/sessions/${s.id}/cohosts`, { id: cohosts[0]?.id });
    const afterRemove = await coApi('GET', '/api/sessions');
    // 已開著的主控台也要立刻斷線，不能繼續操作
    await waitFor(() => coHost.closeCode != null, 3000);
    const coKicked = coHost.closeCode;
    coHost.close();
    check(
      '移除共同講師',
      afterRemove.status === 403 && coKicked === 4001,
      `移除後再呼叫 API：${afterRemove.status}；已開著的主控台連線關閉碼：${coKicked ?? '沒斷線'}`,
    );

    // 14b. 擁有者在白名單頁刪除講師與所有資料（講師自己不能刪帳號）
    const PURGE = 'purge-' + rid(6).toLowerCase() + '@example.com';
    await api('POST', '/api/admin/allow', { email: PURGE });
    coCookie = '';
    await coApi('POST', '/api/auth/dev', { email: PURGE });
    const ps = await coApi('POST', '/api/sessions', { title: '要被刪除', mode: 'anonymous', theme: 'blue' });
    const selfDel = await coApi('DELETE', '/api/me');
    const ownerPurge = await api('DELETE', '/api/admin/allow', { email: DEV_EMAIL, purge: true }).then(
      () => 200,
      (e) => String(e.message),
    );
    const left = await api('DELETE', '/api/admin/allow', { email: PURGE, purge: true });
    const after = await coApi('GET', '/api/sessions');
    const joinGone = await fetch(`${BASE}/api/join-info?code=${ps.data?.code}`).then((r) => r.status);
    check(
      '擁有者刪除講師與資料',
      ps.status === 200 &&
        selfDel.status !== 200 &&
        /403/.test(ownerPurge) &&
        !left.some((a) => a.email === PURGE) &&
        after.status === 403 &&
        joinGone === 404,
      `講師建場次 ${ps.status}；講師自刪帳號 ${selfDel.status}（應不能）；刪擁有者：${ownerPurge}；刪除後還在名單：${left.some((a) => a.email === PURGE) ? '是' : '否'}；該講師再呼叫 API ${after.status}；場次加入碼 ${joinGone}`,
    );
  }

  // 14c. 體驗入口：免登入的示範講師，資料隔離、有上限；擁有者可關閉與清除
  if (!LOADTEST_KEY) {
    let dc = '';
    const dApi = async (method, path, body) => {
      const r = await fetch(BASE + path, {
        method,
        headers: { 'content-type': 'application/json', ...(dc ? { cookie: dc } : {}) },
        body: body == null ? undefined : JSON.stringify(body),
      });
      for (const c of r.headers.getSetCookie?.() ?? []) if (c.startsWith('irs_s=')) dc = c.split(';')[0];
      return { status: r.status, data: await r.json().catch(() => null) };
    };
    await api('POST', '/api/admin/demo', { enabled: true, purge: true });
    // 正式講師已登入時，體驗入口不能默默換掉帳號
    const asReal = await fetch(BASE + '/api/auth/demo', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ lang: 'zh' }),
    });
    const realMe = await api('GET', '/api/me');
    check(
      '體驗入口不換掉已登入的講師',
      asReal.status === 409 &&
        !asReal.headers.get('set-cookie') &&
        realMe.email === DEV_EMAIL &&
        !realMe.demo,
      `已登入講師按開始體驗 ${asReal.status}；之後仍是 ${realMe.email}`,
    );
    const cfg = await dApi('GET', '/api/auth/config');
    const dl = await dApi('POST', '/api/auth/demo', { lang: 'zh' });
    const again = await dApi('POST', '/api/auth/demo', { lang: 'zh' });
    const me = await dApi('GET', '/api/me');
    const list = await dApi('GET', '/api/sessions');
    const dsid = list.data?.[0]?.id;
    const dInfo = await dApi('GET', `/api/sessions/${dsid}`);
    const djoin = await fetch(`${BASE}/api/join-info?code=${dInfo.data?.code}`).then((r) => r.status);
    const dRep = await dApi('GET', `/api/sessions/${dsid}/report.json`);
    const mk = () => dApi('POST', '/api/sessions', { title: '體驗', mode: 'anonymous', theme: 'blue' });
    const c2 = await mk();
    const c3 = await mk();
    const c4 = await mk();
    const dInvite = await dApi('POST', `/api/sessions/${dsid}/invite`, {});
    const dAdmin = await dApi('GET', '/api/admin/demo');
    const dAllow = await dApi('GET', '/api/admin/allow');
    const peek = await dApi('GET', `/api/sessions/${s.id}`);
    check(
      '體驗入口',
      cfg.data?.trial === true &&
        dl.status === 200 &&
        /^\/host\/s/.test(dl.data?.to ?? '') &&
        again.data?.to === dl.data?.to &&
        me.data?.demo === true &&
        me.data?.admin === false &&
        list.data?.length === 1 &&
        djoin === 200 &&
        dRep.data?.activities?.length >= 6 &&
        c2.status === 200 &&
        c3.status === 200 &&
        c4.status === 403 &&
        c4.data?.error === 'demo_limit' &&
        dInvite.status === 403 &&
        dAdmin.status === 403 &&
        dAllow.status === 403 &&
        peek.status === 404,
      `入口 ${cfg.data?.trial}；開始 ${dl.status}（再按一次回同一場：${again.data?.to === dl.data?.to}）；示範場次 ${dRep.data?.activities?.length} 個活動；第 4 場 ${c4.status} ${c4.data?.error}；邀請 ${dInvite.status}；管理 ${dAdmin.status}/${dAllow.status}；看別人的場次 ${peek.status}`,
    );
    const st = await api('GET', '/api/admin/demo');
    const off = await api('POST', '/api/admin/demo', { enabled: false });
    const cfgOff = await dApi('GET', '/api/auth/config');
    const afterOff = await dApi('GET', '/api/sessions');
    dc = '';
    const loginOff = await dApi('POST', '/api/auth/demo', {});
    const on = await api('POST', '/api/admin/demo', { enabled: true, purge: true });
    const goneJoin = await fetch(`${BASE}/api/join-info?code=${dInfo.data?.code}`).then((r) => r.status);
    check(
      '體驗入口開關與清除',
      st.teachers === 1 &&
        st.sessions === 3 &&
        off.enabled === false &&
        cfgOff.data?.trial === false &&
        afterOff.status === 403 &&
        loginOff.status === 404 &&
        on.enabled === true &&
        on.teachers === 0 &&
        goneJoin === 404,
      `清除前 ${st.teachers} 位 ${st.sessions} 場；關閉後入口 ${cfgOff.data?.trial}、示範講師 API ${afterOff.status}、再開始 ${loginOff.status}；清除後 ${on.teachers} 位、加入碼 ${goneJoin}`,
    );
    // 一直按「開始體驗」：同一個 IP 每小時 5 次，第 6 次被擋
    const tries = [];
    for (let i = 0; i < 6; i++) {
      dc = '';
      tries.push((await dApi('POST', '/api/auth/demo', {})).status);
    }
    const after6 = await api('POST', '/api/admin/demo', { purge: true });
    check(
      '體驗入口防連按',
      tries.slice(0, 5).every((x) => x === 200) && tries[5] === 429 && after6.teachers === 0,
      `連按 6 次：${tries.join('、')}；清除後 ${after6.teachers} 位`,
    );
  }

  // 15. 報告（列印／PDF 用的資料）
  const rep = await api('GET', `/api/sessions/${s.id}/report.json`);
  const rq = rep.activities.find((a) => a.info.id === quiz.id);
  check(
    '活動報告',
    rep.activities.length === host.state.agenda.length && rq?.view?.agg?.answer === 1,
    `${rep.activities.length} 個活動，小測驗答對 ${rq?.view?.agg?.right} 人`,
  );

  // 16. 脈動回饋：每人回報一次、一半的人改選，講師看到的人數剛好
  const want = { ok: 0, fast: 0, lost: 0 };
  const PV = ['ok', 'fast', 'lost'];
  await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 800);
      await b.op({ t: 'pulse', v: PV[i % 3] });
      if (i % 2) await b.op({ t: 'pulse', v: 'lost' });
    }),
  );
  bots.forEach((_, i) => want[i % 2 ? 'lost' : PV[i % 3]]++);
  const pulseCount = (v) => (host.pulse?.votes ?? []).filter(([x]) => x === v).length;
  await waitFor(() => (host.pulse?.votes ?? []).length === N && pulseCount('lost') === want.lost, 3000);
  const hostPulse = await host.op({ t: 'pulse', v: 'ok' }).then(
    () => 'accepted',
    (e) => e.message,
  );
  check(
    '脈動回饋：人數剛好',
    PV.every((v) => pulseCount(v) === want[v]) && host.pulse?.online === N && /forbidden/.test(hostPulse),
    `跟得上 ${pulseCount('ok')}、有點快 ${pulseCount('fast')}、跟不上 ${pulseCount('lost')}（應為 ${want.ok}、${want.fast}、${want.lost}），在線 ${host.pulse?.online}，講師送出被拒絕：${/forbidden/.test(hostPulse) ? '是' : hostPulse}`,
  );
  await host.op({ t: 'host.pulseReset' });
  await waitFor(
    () => (host.pulse?.votes ?? []).length === 0 && bots.every((b) => b.state?.you?.pulse === null),
    3000,
  );
  await host.op({ t: 'host.session', patch: { pulse: false } });
  const offErr = await bots[0].op({ t: 'pulse', v: 'ok' }).then(
    () => 'accepted',
    (e) => e.message,
  );
  check(
    '脈動回饋：歸零與關閉',
    (host.pulse?.votes ?? []).length === 0 &&
      bots.every((b) => b.state?.you?.pulse === null) &&
      /closed/.test(offErr),
    `歸零後 ${(host.pulse?.votes ?? []).length} 筆，學員端也清空：${bots.every((b) => b.state?.you?.pulse === null) ? '是' : '否'}，關閉後送出：${offErr}`,
  );
  await host.op({ t: 'host.session', patch: { pulse: true } });

  // 17. 表情：舞台收到，學員收不到；每人 2 秒最多 3 個
  stage.emoteN = 0;
  bots.forEach((b) => (b.emoteN = 0));
  await waitFor(() => stage.state?.session?.pulse === true, 2000);
  for (const b of bots) for (let k = 0; k < 5; k++) b.send({ t: 'emote', e: '👏' });
  await waitFor(() => stage.emoteN >= N * 3, 3000);
  await sleep(300);
  check(
    '表情反應',
    stage.emoteN === N * 3 && bots.every((b) => !b.emoteN),
    `舞台收到 ${stage.emoteN} 個（每人送 5 個、限流後應為 ${N * 3}），學員收到 ${bots.reduce((a, b) => a + (b.emoteN ?? 0), 0)} 個`,
  );

  // 18. 抽籤：排除已抽過的，N 次抽到 N 個不同的人
  const stuPick = await bots[0].op({ t: 'host.pick', fresh: true }).then(
    () => 'accepted',
    (e) => e.message,
  );
  const picked = [];
  for (let k = 0; k < N; k++) {
    picked.push((await host.op({ t: 'host.pick', fresh: true })).id);
    await sleep(125); // 每人每秒最多 10 筆寫入，留餘裕
  }
  await sleep(1100); // 連抽完先讓講師的限流額度回滿，後面還有 3 筆講師寫入
  const extra = await host.op({ t: 'host.pick', fresh: true }).then(
    () => 'accepted',
    (e) => e.message,
  );
  await waitFor(() => bots.every((b) => (b.picks ?? []).length === N), 3000);
  const myPid = (b) => b.state?.you?.pid;
  const notified = bots.filter((b) => (b.picks ?? []).some((p) => p.pid === myPid(b))).length;
  const again = await host.op({ t: 'host.pick', fresh: false }).then(
    (a) => !!a.id,
    () => false,
  );
  check(
    '抽籤：不重複',
    new Set(picked).size === N &&
      /not_found/.test(extra) &&
      /forbidden/.test(stuPick) &&
      notified === N &&
      again,
    `${N} 次抽到 ${new Set(picked).size} 個不同的人；第 ${N + 1} 次：${/not_found/.test(extra) ? '被拒絕（都抽過了）' : extra}；每個人都看到自己被抽到：${notified}/${N}；不排除時可以重複抽：${again ? '是' : '否'}；學員抽籤：${/forbidden/.test(stuPick) ? '被拒絕' : stuPick}`,
  );
  await host.op({ t: 'host.pickReset' });
  await waitFor(() => host.state?.session?.picks?.length === 0, 2000);

  // 19. 大 QR：講師切換後舞台同步，學員不能切換（先等講師的限流額度回滿，前面連抽了 N 次）
  await sleep(2000);
  const stuQr = await bots[0].op({ t: 'host.session', patch: { bigQr: true } }).then(
    () => 'ok',
    (e) => String(e),
  );
  await host.op({ t: 'host.session', patch: { bigQr: true } });
  const qrOn = await waitFor(() => stage.state?.session?.bigQr === true, 2000);
  await host.op({ t: 'host.session', patch: { bigQr: false } });
  const qrOff = await waitFor(() => stage.state?.session?.bigQr === false, 2000);
  check(
    '大 QR 同步到舞台',
    qrOn >= 0 && qrOff >= 0 && /forbidden/.test(stuQr),
    `打開：${qrOn >= 0 ? '舞台有收到' : '沒收到'}；關閉：${qrOff >= 0 ? '舞台有收到' : '沒收到'}；學員切換：${/forbidden/.test(stuQr) ? '被拒絕' : stuQr}`,
  );

  // 20. 提問牆（目前活動是別的，學員隨時可以提問）
  await sleep(1100);
  const wallQa = await host.op({
    t: 'host.add',
    type: 'qa',
    title: '提問牆',
    config: { prompt: '隨時提問', perPerson: 3, anonymous: true, moderate: false },
  });
  const stuWall = await bots[0].op({ t: 'host.session', patch: { wall: wallQa.id } }).then(
    () => 'ok',
    (e) => String(e),
  );
  await host.op({ t: 'host.session', patch: { wall: wallQa.id } });
  const gotWall = await waitFor(
    () => bots.every((b) => b.state?.wall?.id === wallQa.id && b.wall) && host.wall,
    5000,
  );
  check(
    '提問牆：開啟後學員都收到',
    gotWall >= 0 && host.state.session.current !== wallQa.id && /forbidden/.test(stuWall),
    `${bots.filter((b) => b.state?.wall?.id === wallQa.id).length}/${N} 人收到提問牆（目前活動是別的）；學員開關提問牆：${/forbidden/.test(stuWall) ? '被拒絕' : stuWall}`,
  );
  const qIds = await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 1000);
      return (await b.op({ t: 'submit', aid: wallQa.id, data: { text: `第 ${i} 個問題` } })).id;
    }),
  );
  await waitFor(() => host.wall.size === N && bots.every((b) => b.wall?.size === N), 5000);
  check(
    '提問牆：同時提問',
    host.wall.size === N &&
      bots.every((b) => b.wall?.size === N) &&
      [...host.wall.values()].every((q) => !q.name),
    `講師看到 ${host.wall.size} 題、每台學員都看到 ${N} 題：${bots.every((b) => b.wall?.size === N) ? '是' : '否'}；匿名（講師看不到名字）：${[...host.wall.values()].every((q) => !q.name) ? '是' : '否'}`,
  );
  const top = qIds[0];
  await Promise.all(
    bots.map(async (b) => {
      await sleep(Math.random() * 800);
      await b.op({ t: 'react', aid: wallQa.id, id: top, on: true });
    }),
  );
  await waitFor(
    () => host.wall.get(top)?.likes === N && bots.every((b) => b.wall.get(top)?.likes === N),
    4000,
  );
  await host.op({ t: 'host.session', patch: { spot: { aid: wallQa.id, id: top } } });
  await waitFor(() => stage.state?.session?.spot?.id === top, 2000);
  check(
    '提問牆：我也想問＋投影',
    host.wall.get(top)?.likes === N &&
      bots.every((b) => b.wall.get(top)?.likes === N) &&
      stage.state?.session?.spot?.likes === N &&
      stage.state?.session?.spot?.text === '第 0 個問題',
    `票數 ${host.wall.get(top)?.likes}（應為 ${N}）；舞台放大：「${stage.state?.session?.spot?.text}」▲${stage.state?.session?.spot?.likes}`,
  );
  await host.op({ t: 'host.moderate', aid: wallQa.id, id: top, answered: true });
  const spotGone = await waitFor(() => stage.state?.session?.spot === null, 2000);
  await host.op({ t: 'host.update', aid: wallQa.id, config: { moderate: true } });
  await sleep(300);
  const pend = (await bots[1].op({ t: 'submit', aid: wallQa.id, data: { text: '要先審核的問題' } })).id;
  await waitFor(() => host.wall.get(pend) && bots[1].wall.get(pend), 2000);
  await sleep(400);
  const seenBefore = bots.filter((b, i) => i !== 1 && b.wall.has(pend)).length;
  await host.op({ t: 'host.moderate', aid: wallQa.id, id: pend, hidden: false });
  await waitFor(() => bots.every((b) => b.wall.has(pend)), 3000);
  check(
    '提問牆：已回答收起、先審後上',
    spotGone >= 0 &&
      host.wall.get(pend)?.hidden === false &&
      seenBefore === 0 &&
      bots.every((b) => b.wall.has(pend)),
    `標記已回答後舞台收起：${spotGone >= 0 ? '是' : '否'}；審核前其他人看到 ${seenBefore} 人（應為 0）；核准後全部看到：${bots.every((b) => b.wall.has(pend)) ? '是' : '否'}`,
  );

  // 21. 分組
  await sleep(1100);
  const gPoll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '學習階段', options: ['國小', '國中', '高中'] },
  });
  await host.op({ t: 'host.status', aid: gPoll.id, status: 'open' });
  await Promise.all(
    bots.map(async (b, i) => {
      await sleep(Math.random() * 500);
      await b.op({ t: 'submit', aid: gPoll.id, data: { choices: [i % 3] } });
    }),
  );
  const stuGroup = await bots[0].op({ t: 'host.groups', action: 'make', by: 'random', n: 4 }).then(
    () => 'ok',
    (e) => String(e),
  );
  const myG = (b) => b.state?.you?.group;
  const sizesOf = () => host.state?.session?.groups?.sizes ?? [];
  await host.op({ t: 'host.groups', action: 'make', by: 'random', n: 5 });
  await waitFor(() => bots.every((b) => myG(b)) && sizesOf().length === 5, 4000);
  const sz = sizesOf();
  const matesOk = bots.every((b) => myG(b) && myG(b).mates.length === sz[myG(b).i] - 1);
  check(
    '分組：隨機平均',
    sz.reduce((a, b) => a + b, 0) === N &&
      Math.max(...sz) - Math.min(...sz) <= 1 &&
      matesOk &&
      /forbidden/.test(stuGroup),
    `5 組人數 ${sz.join('/')}（共 ${N}）；每人都收到自己的組別與組員：${matesOk ? '是' : '否'}；學員分組：${/forbidden/.test(stuGroup) ? '被拒絕' : stuGroup}`,
  );
  await host.op({ t: 'host.groups', action: 'make', by: 'mix', n: 3, aid: gPoll.id });
  await waitFor(() => host.state.session.groups.names.length === 3, 2000);
  await sleep(300);
  const ansOf = new Map(bots.map((b, i) => [b, i % 3]));
  const mixOk = [0, 1, 2].every((g) => {
    const kinds = new Set(bots.filter((b) => myG(b)?.i === g).map((b) => ansOf.get(b)));
    return kinds.size === 3;
  });
  await host.op({ t: 'host.groups', action: 'make', by: 'answer', n: 2, aid: gPoll.id });
  await waitFor(() => host.state.session.groups.names[0] === '國小', 2000);
  await sleep(300);
  const sameOk = bots.every(
    (b) => myG(b)?.i === ansOf.get(b) && myG(b)?.name === ['國小', '國中', '高中'][ansOf.get(b)],
  );
  check(
    '分組：異質與同質',
    mixOk && sameOk,
    `異質：每組都有三種答案：${mixOk ? '是' : '否'}；同答案同組且組名是選項：${sameOk ? '是' : '否'}`,
  );
  // 新加入的人補進人最少的組
  const late = await api('POST', '/api/join', { code: s.code });
  const lateBot = new Bot('late', async () => late.token);
  await lateBot.connect();
  await waitFor(() => host.state.session.groups && true, 500);
  await sleep(300);
  const before = myG(lateBot);
  await host.op({ t: 'host.groups', action: 'fill' });
  await waitFor(() => myG(lateBot), 2000);
  // 分組白板：只能寫自己組那一頁
  const gNames = host.state.session.groups.names;
  const gBoard = await host.op({
    t: 'host.add',
    type: 'board',
    title: '分組白板',
    config: {
      frames: gNames.map((name, i) => ({ id: 'g' + i, bg: 'grid', label: name })),
      groups: true,
      mode: 'own',
    },
  });
  await host.op({ t: 'host.status', aid: gBoard.id, status: 'open' });
  const res = await Promise.all(
    bots.slice(0, 30).map(async (b, i) => {
      const g = myG(b).i;
      const mk = (f) => ({
        t: 'board.op',
        aid: gBoard.id,
        ops: [
          {
            k: 'add',
            obj: {
              id: `gb${i}${f}${rid(5)}`,
              frame: 'g' + f,
              kind: 'note',
              x: 100,
              y: 100,
              w: 150,
              h: 150,
              color: '#fff176',
              text: 'x',
            },
          },
        ],
      });
      const own = await b.op(mk(g)).then(
        () => 'ok',
        (e) => e.message,
      );
      const other = await b.op(mk((g + 1) % gNames.length)).then(
        () => 'ok',
        (e) => e.message,
      );
      return own === 'ok' && /forbidden/.test(other);
    }),
  );
  check(
    '分組：補人與分組白板',
    before == null && myG(lateBot) != null && res.every(Boolean),
    `新加入的人一開始沒有組：${before == null ? '是' : '否'}，補進去後在「${myG(lateBot)?.name}」；30 人寫自己組那頁成功、寫別組被拒絕：${res.filter(Boolean).length}/30`,
  );
  lateBot.close();

  // 22. 大計時器與流程（下一步）
  await sleep(1100);
  await host.op({ t: 'host.current', aid: null });
  const fA = await host.op({
    t: 'host.add',
    type: 'segment',
    title: '開場',
    common: { plan: 1 },
    config: { kind: 'talk' },
  });
  const fB = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '流程投票', options: ['a', 'b'] },
  });
  const fC = await host.op({
    t: 'host.add',
    type: 'segment',
    title: '休息',
    common: { plan: 2 },
    config: { kind: 'break' },
  });
  // 從 fA 前一個開始：先投影 fA 前面的活動，再按下一步
  await waitFor(() => host.state.agenda.some((a) => a.id === fC.id), 2000);
  const ag = host.state.agenda.map((a) => a.id);
  await host.op({ t: 'host.current', aid: ag[ag.indexOf(fA.id) - 1] });
  await sleep(1100);
  const stuTimer = await bots[0].op({ t: 'host.timer', action: 'start', secs: 60 }).then(
    () => 'ok',
    (e) => String(e),
  );
  const stuNext = await bots[0].op({ t: 'host.next' }).then(
    () => 'ok',
    (e) => String(e),
  );
  const n1 = await host.op({ t: 'host.next' });
  const tm = (b) => b.state?.session?.timer;
  await waitFor(() => bots.every((b) => b.aid === fA.id && tm(b)?.running), 3000);
  const lefts = bots.map((b) => tm(b)?.left ?? 0);
  check(
    '流程：下一步自動計時',
    n1.id === fA.id &&
      bots.every((b) => b.aid === fA.id) &&
      Math.min(...lefts) > 50_000 &&
      Math.max(...lefts) <= 60_000 &&
      /forbidden/.test(stuTimer) &&
      /forbidden/.test(stuNext),
    `跳到「開場」：${n1.id === fA.id ? '是' : '否'}，${bots.filter((b) => b.aid === fA.id).length}/${N} 人跟上；每台剩 ${Math.round(Math.min(...lefts) / 1000)}–${Math.round(Math.max(...lefts) / 1000)} 秒（應接近 60）；學員操作計時器／下一步：${/forbidden/.test(stuTimer) && /forbidden/.test(stuNext) ? '被拒絕' : stuTimer + stuNext}`,
  );
  await host.op({ t: 'host.timer', action: 'pause' });
  await waitFor(() => bots.every((b) => tm(b) && !tm(b).running), 2000);
  const p1 = tm(bots[5]).left;
  await sleep(1200);
  const p2 = tm(bots[5]).left;
  await host.op({ t: 'host.timer', action: 'add', secs: 60 });
  await waitFor(() => bots.every((b) => tm(b)?.left > 100_000), 2000);
  await host.op({ t: 'host.timer', action: 'resume' });
  await waitFor(() => bots.every((b) => tm(b)?.running), 2000);
  check(
    '計時器：暫停、加時、繼續',
    p1 === p2 && bots.every((b) => tm(b)?.running && tm(b).left > 100_000),
    `暫停後時間不動：${p1 === p2 ? '是' : '否'}；加 1 分後每台都超過 100 秒並繼續倒數：${bots.every((b) => tm(b)?.running && tm(b).left > 100_000) ? '是' : '否'}`,
  );
  const n2 = await host.op({ t: 'host.next' });
  await sleep(150);
  const n3 = await host.op({ t: 'host.next' });
  await waitFor(() => bots.every((b) => b.aid === fC.id), 3000);
  const st2 = Object.fromEntries(host.state.agenda.map((a) => [a.id, a.status]));
  const tl = tm(host)?.left ?? 0;
  await sleep(150);
  const end = await host.op({ t: 'host.next' });
  await waitFor(() => host.state.session.current === null, 2000);
  check(
    '流程：依序前進到結束',
    n2.id === fB.id &&
      n3.id === fC.id &&
      st2[fB.id] === 'closed' &&
      st2[fA.id] === 'open' &&
      tl > 100_000 &&
      !end.id &&
      host.state.session.current === null,
    `下一步依序：${n2.id === fB.id && n3.id === fC.id ? '是' : '否'}；離開的投票被截止：${st2[fB.id]}，說明頁保持：${st2[fA.id]}；休息自動計時 ${Math.round(tl / 1000)} 秒；最後一步之後回到等待畫面：${host.state.session.current === null ? '是' : '否'}`,
  );
  await host.op({ t: 'host.timer', action: 'hide' });
  await waitFor(() => bots.every((b) => tm(b) == null), 2000);
  // 計時器外觀同步給大家；打開「時間到自動截止」，數到 0 時目前的投票被截止
  await host.op({ t: 'host.timer', action: 'look', look: { style: 'city', lock: true, music: 'calm' } });
  const lk = (b) => b.state?.session?.timerLook;
  await waitFor(() => bots.every((b) => lk(b)?.style === 'city'), 2000);
  const lockPoll = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    config: { question: '時間到會截止嗎？', options: ['會', '不會'] },
  });
  await host.op({ t: 'host.status', aid: lockPoll.id, status: 'open' });
  await host.op({ t: 'host.current', aid: lockPoll.id });
  await host.op({ t: 'host.timer', action: 'start', secs: 2 });
  const lockSt = () => host.state.agenda.find((a) => a.id === lockPoll.id)?.status;
  await waitFor(() => lockSt() === 'closed', 5000);
  check(
    '計時器：外觀同步、時間到自動截止',
    bots.every((b) => lk(b)?.style === 'city' && lk(b)?.lock === true) && lockSt() === 'closed',
    `每台都換成夜光城市樣式：${bots.every((b) => lk(b)?.style === 'city') ? '是' : '否'}；數到 0 後投票：${lockSt()}`,
  );
  await host.op({ t: 'host.timer', action: 'look', look: { style: 'ring', lock: false, music: 'none' } });
  await host.op({ t: 'host.timer', action: 'hide' });
  await host.op({ t: 'host.current', aid: null });
  await waitFor(() => bots.every((b) => tm(b) == null), 2000);
  // 活動限時：講師按「停止倒數」→ 活動繼續開放，不會自動截止
  const cd = await host.op({
    t: 'host.add',
    type: 'poll',
    title: '',
    common: { timeLimit: 4 },
    config: { question: '限時投票', options: ['a', 'b'] },
  });
  await host.op({ t: 'host.status', aid: cd.id, status: 'open' });
  await host.op({ t: 'host.current', aid: cd.id });
  const cdOf = (b) => b.state?.agenda?.find((a) => a.id === cd.id);
  await waitFor(() => bots.every((b) => cdOf(b)?.closesAt), 1500);
  const hadCd = bots.filter((b) => cdOf(b)?.closesAt).length;
  const stuStop = await bots[0].op({ t: 'host.countdown', aid: cd.id, action: 'stop' }).then(
    () => 'ok',
    (e) => String(e),
  );
  await host.op({ t: 'host.countdown', aid: cd.id, action: 'stop' });
  await sleep(4200);
  check(
    '計時器結束、活動停止倒數',
    bots.every((b) => tm(b) == null) &&
      hadCd === N &&
      bots.every((b) => cdOf(b)?.closesAt == null && cdOf(b)?.status === 'open') &&
      /forbidden/.test(stuStop),
    `結束計時後每台都收起：${bots.every((b) => tm(b) == null) ? '是' : '否'}；看到倒數 ${hadCd}/${N}；停止倒數後過了限時仍開放：${bots.filter((b) => cdOf(b)?.status === 'open').length}/${N}；學員停止倒數：${/forbidden/.test(stuStop) ? '被拒絕' : stuStop}`,
  );
  await host.op({ t: 'host.status', aid: cd.id, status: 'closed' });
  await host.op({ t: 'host.current', aid: null });

  // 23. 作品牆：全班同時上傳照片（原圖＋縮圖）、每人限 1 件、互評星星、不能評自己、刪除連圖片一起刪
  await sleep(1100);
  const gal = await host.op({
    t: 'host.add',
    type: 'gallery',
    title: '作品牆',
    config: { prompt: '拍下你的學習單', perPerson: 1, rate: true },
  });
  await host.op({ t: 'host.status', aid: gal.id, status: 'open' });
  await host.op({ t: 'host.current', aid: gal.id });
  await waitFor(() => bots.every((b) => b.aid === gal.id), 3000);
  const upOne = (tok) =>
    fetch(`${BASE}/api/upload?aid=${gal.id}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${tok}`, 'content-type': 'image/png' },
      body: png,
    }).then((r) => r.json());
  const g0 = Date.now();
  const files = await Promise.all(joins.map(async (j) => [await upOne(j.token), await upOne(j.token)]));
  const subs = await Promise.all(
    bots.map((b, i) =>
      b.op({
        t: 'submit',
        aid: gal.id,
        data: { img: files[i][0].id, thumb: files[i][1].id, text: `作品 ${i + 1}` },
      }),
    ),
  );
  const galMs = Date.now() - g0;
  await waitFor(() => bots.every((b) => [...b.items.values()].filter((x) => x.thumb).length === N), 5000);
  const seeAll = bots.filter((b) => [...b.items.values()].filter((x) => x.thumb).length === N).length;
  const extraG = await bots[0]
    .op({ t: 'submit', aid: gal.id, data: { img: files[0][0].id, thumb: files[0][1].id, text: '' } })
    .then(
      () => 'ok',
      (e) => String(e),
    );
  // 講師沒有件數限制，用來測「拿學員的圖片」
  const steal = await host
    .op({ t: 'submit', aid: gal.id, data: { img: files[2][0].id, thumb: files[2][1].id, text: '' } })
    .then(
      () => 'ok',
      (e) => String(e),
    );
  check(
    '作品牆：全班同時上傳',
    subs.every((a) => a.id) && seeAll === N && /limit/.test(extraG) && /not_found/.test(steal),
    `${N} 人各傳原圖＋縮圖並送出，共 ${(galMs / 1000).toFixed(1)} 秒；每台都看到 ${N} 件：${seeAll}/${N}；第 2 件被拒絕：${/limit/.test(extraG) ? '是' : extraG}；拿別人的圖片被拒絕：${/not_found/.test(steal) ? '是' : steal}`,
  );
  const target = subs[0].id;
  await Promise.all(
    bots.slice(1).map((b, i) => b.op({ t: 'rate', aid: gal.id, id: target, v: i % 2 ? 4 : 5 })),
  );
  await bots[1].op({ t: 'rate', aid: gal.id, id: target, v: 1 });
  const selfRate = await bots[0].op({ t: 'rate', aid: gal.id, id: target, v: 5 }).then(
    () => 'ok',
    (e) => String(e),
  );
  const it0 = () => bots[0].items.get(target);
  const expectG = (bots.slice(1).reduce((n, _, i) => n + (i % 2 ? 4 : 5), 0) - 5 + 1) / (N - 1);
  // 改分的回覆可能比最後一票晚到：等改分的人自己也看到新分數
  await waitFor(() => it0()?.votes === N - 1 && bots[1].items.get(target)?.mystar === 1, 3000);
  const mineStar = bots[1].items.get(target)?.mystar;
  check(
    '作品牆：互評星星',
    it0()?.votes === N - 1 &&
      Math.abs((it0()?.stars ?? 0) - expectG) < 0.06 &&
      mineStar === 1 &&
      /invalid/.test(selfRate),
    `評分 ${it0()?.votes} 人（應為 ${N - 1}）；平均 ${it0()?.stars}（應約 ${expectG.toFixed(2)}）；改分後自己看到 ${mineStar} 顆；評自己：${/invalid/.test(selfRate) ? '被拒絕' : selfRate}`,
  );
  await host.op({ t: 'host.session', patch: { spot: { aid: gal.id, id: target } } });
  const spotImg = (await waitFor(() => !!stage.state?.session?.spot?.img, 2000)) >= 0;
  const victim = subs[N - 1].id;
  await host.op({ t: 'host.moderate', aid: gal.id, id: victim, remove: true });
  const gone = (await waitFor(() => bots.every((b) => !b.items.has(victim)), 3000)) >= 0;
  const fileGone = (await fetch(`${BASE}/f/${s.id}/${files[N - 1][0].id}`)).status;
  check(
    '作品牆：投影與刪除',
    spotImg && gone && fileGone === 404,
    `舞台放大作品有圖：${spotImg ? '是' : '否'}；刪除後每台都消失：${gone ? '是' : '否'}；圖片檔一起刪掉：${fileGone}`,
  );
  await host.op({ t: 'host.session', patch: { spot: null } });

  // 24. 研習證明：要先完成課後回饋，伺服器判斷誰能取；字號不重複；講師批次拿到名單
  await sleep(1100);
  const fb = await host.op({
    t: 'host.add',
    type: 'scale',
    title: '課後回饋',
    config: { question: '今天的研習', items: ['內容實用'] },
  });
  await host.op({ t: 'host.status', aid: fb.id, status: 'open' });
  const certCfg = {
    on: false,
    org: '壓測主辦單位',
    hours: 3,
    date: '2026 年 11 月 28 日',
    signer: '講師',
    need: fb.id,
  };
  await host.op({ t: 'host.session', patch: { cert: certCfg } });
  const early = await bots[0].op({ t: 'cert.get', name: '王小明' });
  await host.op({ t: 'host.session', patch: { cert: { ...certCfg, on: true } } });
  await waitFor(() => bots.every((b) => b.state?.session?.cert?.on), 3000);
  const half = bots.slice(0, Math.floor(N / 2));
  await Promise.all(half.map((b) => b.op({ t: 'submit', aid: fb.id, data: { ratings: [5] } })));
  const got = await Promise.all(bots.map((b, i) => b.op({ t: 'cert.get', name: `學員${i + 1}` })));
  const okN = got.filter((a) => a.cert?.ok).length;
  const nos = new Set(got.map((a) => a.cert?.no));
  const hostCert = await host.op({ t: 'cert.get' }).then(
    () => 'ok',
    (e) => String(e),
  );
  await api('PATCH', `/api/sessions/${s.id}`, { status: 'ended' });
  await sleep(500);
  const afterEnd = await bots[0].op({ t: 'cert.get' }).then(
    (a) => (a.cert?.ok ? 'ok' : a.cert?.why),
    (e) => String(e),
  );
  // 證明底圖：講師上傳後所有學員收到設定；學員不能傳；換掉後舊圖刪除
  const certTicket = (await api('POST', `/api/sessions/${s.id}/ticket`)).token;
  const upCert = (body, token) =>
    fetch(`${BASE}/api/upload?aid=cert`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/png' },
      body,
    });
  const bg1 = await upCert(png, certTicket).then((r) => r.json());
  const stuBg = (await upCert(png, joins[0].token)).status;
  const layout = {
    title: { x: 0.5, y: 0.2, s: 1 },
    name: { x: 0.6, y: 0.45, s: 1.4 },
    body: { x: 0.5, y: 0.56, s: 1 },
    info: { x: 0.25, y: 0.76, s: 1 },
    sign: { x: 0.77, y: 0.76, s: 1 },
  };
  await host.op({
    t: 'host.session',
    patch: { cert: { ...certCfg, on: true, bg: bg1.id, ink: 'light', frame: false, layout } },
  });
  const sawBg = (await waitFor(() => bots.every((b) => b.state?.session?.cert?.bg === bg1.id), 3000)) >= 0;
  // （圖片有邊緣快取：舊圖先不要讀，才看得出房間裡真的刪掉了）
  const bg2 = await upCert(png, certTicket).then((r) => r.json());
  await host.op({ t: 'host.session', patch: { cert: { ...certCfg, on: true, bg: bg2.id, layout } } });
  const bgServed = (await fetch(`${BASE}/f/${s.id}/${bg2.id}`)).status;
  const oldGone = (await fetch(`${BASE}/f/${s.id}/${bg1.id}`)).status;
  const fakeBg = await host
    .op({ t: 'host.session', patch: { cert: { ...certCfg, on: true, bg: 'notarealfileid12345' } } })
    .then(
      () => 'ok',
      (e) => String(e),
    );
  check(
    '研習證明：底圖與版面',
    !!bg1.id &&
      sawBg &&
      bgServed === 200 &&
      stuBg === 403 &&
      oldGone === 404 &&
      /not_found/.test(fakeBg) &&
      bots[0].state.session.cert.layout.name.s === 1.4,
    `講師上傳底圖：${bg1.id ? '成功' : '失敗'}；${N} 人都收到底圖與版面：${sawBg ? '是' : '否'}；圖片 ${bgServed}；學員上傳底圖 ${stuBg}；換底圖後舊圖 ${oldGone}；不存在的底圖：${/not_found/.test(fakeBg) ? '被拒絕' : fakeBg}`,
  );
  const rep2 = await api('GET', `/api/sessions/${s.id}/report.json`);
  const repOk = rep2.certs?.filter((c) => c.ok && /^學員\d+$/.test(c.name)).length ?? 0;
  check(
    '研習證明：完成回饋才能取',
    early.cert?.ok === false &&
      okN === half.length &&
      got.slice(half.length).every((a) => /請先完成/.test(a.cert?.why ?? '')) &&
      nos.size === N &&
      got.every((a) => new RegExp(`^${s.code}-\\d{3}$`).test(a.cert?.no ?? '')) &&
      /forbidden/.test(hostCert) &&
      repOk === half.length &&
      rep2.cert?.org === '壓測主辦單位' &&
      afterEnd === 'ok',
    `未開放時：${early.cert?.why}；完成回饋 ${half.length} 人 → 可取 ${okN} 人；字號不重複 ${nos.size}/${N}；講師報告名單可取 ${repOk} 人；講師自己取：${/forbidden/.test(hostCert) ? '被拒絕' : hostCert}；場次結束後學員仍可取：${afterEnd}`,
  );

  // 研習結束後：講師不能再按「下一步」、把活動推上投影、開放活動、抽籤、分組、開計時器（投影會離開「研習結束」畫面）；
  // 公布結果、改設定、收回投影都還可以。重新開放後一切照常。
  const tryOp = (m) =>
    host.op(m).then(
      () => 'ok',
      (e) => (/closed/.test(String(e)) ? '擋下' : String(e)),
    );
  const endedOps = {
    下一步: await tryOp({ t: 'host.next', lang: 'zh' }),
    投影活動: await tryOp({ t: 'host.current', aid: fb.id }),
    開放活動: await tryOp({ t: 'host.status', aid: fb.id, status: 'open' }),
    抽籤: await tryOp({ t: 'host.pick', fresh: true }),
    分組: await tryOp({ t: 'host.groups', action: 'make', by: 'random', n: 2, lang: 'zh' }),
    計時: await tryOp({ t: 'host.timer', action: 'start', secs: 60 }),
  };
  const endedOk = {
    公布: await tryOp({ t: 'host.status', aid: fb.id, status: 'revealed' }),
    收回投影: await tryOp({ t: 'host.current', aid: null }),
  };
  const curAfter = host.state?.session?.current ?? null;
  await api('PATCH', `/api/sessions/${s.id}`, { status: 'live' });
  await waitFor(() => host.state?.session?.status === 'live', 3000);
  const reopenNext = await tryOp({ t: 'host.current', aid: fb.id });
  check(
    '研習結束後不會被推回活動',
    Object.values(endedOps).every((v) => v === '擋下') &&
      Object.values(endedOk).every((v) => v === 'ok') &&
      curAfter == null &&
      reopenNext === 'ok',
    `結束後 ${Object.entries(endedOps)
      .map(([k, v]) => `${k}：${v}`)
      .join('、')}；${Object.entries(endedOk)
      .map(([k, v]) => `${k}：${v}`)
      .join('、')}；投影停在${curAfter ? '活動（錯）' : '結束畫面'}；重新開放後投影活動：${reopenNext}`,
  );

  // 作品牆連結欄：打中文或沒有點的字（學員把說明打錯欄）不能被當成網址
  const gw = await host.op({ t: 'host.add', type: 'gallery', title: '', config: { prompt: '連結測試' } });
  await host.op({ t: 'host.status', aid: gw.id, status: 'open' });
  const sendUrl = (b, url) =>
    b.op({ t: 'submit', aid: gw.id, data: { url, text: '' } }).then(
      () => 'ok',
      (e) => (/invalid/.test(String(e)) ? '擋下' : String(e)),
    );
  const urlRes = {
    我的作品: await sendUrl(bots[0], '我的作品'),
    mywork: await sendUrl(bots[1], 'mywork'),
    'canva.com/design/abc': await sendUrl(bots[2], 'canva.com/design/abc'),
  };
  check(
    '作品牆連結要像網址',
    urlRes['我的作品'] === '擋下' && urlRes.mywork === '擋下' && urlRes['canva.com/design/abc'] === 'ok',
    Object.entries(urlRes)
      .map(([k, v]) => `「${k}」${v}`)
      .join('、'),
  );

  // 封鎖：學員立刻被踢出；重新整理（拿原本的憑證重連）也收到「已封鎖」而不是一直重連
  const blockee = bots[N - 1];
  const blockeePid = blockee.state?.you?.pid;
  await host.op({ t: 'host.block', pid: blockeePid, blocked: true }).catch(() => {});
  await waitFor(() => blockee.closeCode != null, 3000);
  const rejoin = await new Promise((resolve) => {
    const ws = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(joins[N - 1].token)}`);
    let bye = '';
    ws.onmessage = (e) => (bye = JSON.parse(e.data).reason ?? bye);
    ws.onclose = (e) => resolve(`${e.code}${bye ? ' ' + bye : ''}`);
    setTimeout(() => resolve('timeout'), 5000);
  });
  check(
    '封鎖學員',
    blockee.closeCode === 4003 && rejoin === '4003 blocked',
    `封鎖時連線關閉碼 ${blockee.closeCode ?? '沒斷線'}；重新整理後 ${rejoin}`,
  );

  bots.forEach((b) => b.close());
  host.close();
  stage.close();
  await api('DELETE', `/api/sessions/${s.id}`, { confirm: `壓測 ${N} 人` });
  created = null;

  report.rateRetries = rateRetries;
  if (rateRetries) console.log(`（有 ${rateRetries} 筆寫入被限流後重送成功）`);
  report.finishedAt = new Date().toISOString();
  report.ok = report.checks.every((c) => c.ok);
  mkdirSync('reports', { recursive: true });
  const file = `reports/bots-${N}-${report.startedAt.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`\n${report.ok ? '全部通過 ✅' : '有項目未通過 ❌'}　報告：${file}`);
  process.exit(report.ok ? 0 : 1);
}

main().catch(async (e) => {
  console.error('❌', e.message);
  if (created)
    await api('DELETE', `/api/sessions/${created}`, { confirm: `壓測 ${N} 人` }).then(
      () => console.error(`已刪除壓測場次 ${created}`),
      (err) => console.error(`刪除壓測場次失敗：${err.message}`),
    );
  process.exit(1);
});
