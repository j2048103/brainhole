#!/usr/bin/env node
/**
 * 第 1 階段壓測：N 個機器人在同一個場次裡投票、貼便利貼、拖曳、按讚、斷線重連。
 *
 *   node tools/bots/bots.mjs --url http://127.0.0.1:8787 --n 50
 *   node tools/bots/bots.mjs --url https://irs.winnie.tw --n 50 --cookie "irs_s=…"   # 正式站：貼上講師登入後的 cookie
 *
 * 驗收（規格第 8、11 節）：
 *   - 同時加入：N 人 10 秒內全部連線並拿到現狀，p95 < 2 秒
 *   - 突發投票：N 人 1 秒內同時投票，票數剛好 N，無遺失、無重複；送出 → 投影端更新 p95 < 800 ms
 *   - 白板混戰：每人貼 5 張便利貼、拖曳、同時編輯同一張，結束後所有裝置摘要碼相同
 *   - 重連風暴：全部斷線 3 秒後重連，已 ack 的資料都在，3 秒內回到同步
 *   - QA 贊同：N 人同時按同一題，剛好 N 票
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

async function api(method, path, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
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
      ws.onclose = () => clearTimeout(timer);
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
        } else if (m.t === 'items') {
          if (m.aid !== this.aid) return;
          for (const i of m.up) this.items.set(i.id, i);
          for (const id of m.rm) this.items.delete(id);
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
  /** 送出帶 op 的訊息並等 ack */
  op(msg, op = 'op-' + rid(12)) {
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

  if (!cookie) await api('POST', '/api/auth/dev', { email: DEV_EMAIL });
  const s = await api('POST', '/api/sessions', { title: `壓測 ${N} 人`, mode: 'anonymous', theme: 'teal' });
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
    config: { frames: [{ id: 'f1', bg: 'grid' }], mode: 'all' },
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
                  frame: 'f1',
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

  bots.forEach((b) => b.close());
  host.close();
  stage.close();
  await api('DELETE', `/api/sessions/${s.id}`, { confirm: `壓測 ${N} 人` });

  report.finishedAt = new Date().toISOString();
  report.ok = report.checks.every((c) => c.ok);
  mkdirSync('reports', { recursive: true });
  const file = `reports/bots-${N}-${report.startedAt.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`\n${report.ok ? '全部通過 ✅' : '有項目未通過 ❌'}　報告：${file}`);
  process.exit(report.ok ? 0 : 1);
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
