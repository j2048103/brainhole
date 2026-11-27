#!/usr/bin/env node
/**
 * 第 0 階段過關測試：N 個機器人連進同一個房間並收到廣播。
 *
 *   node tools/bots/bots.mjs --url http://127.0.0.1:8787 --n 50 --admin dev
 *
 * 驗收（規格第 8 節）：
 *   - N 人 10 秒內全部連線並拿到 snapshot，連線延遲 p95 < 2 秒
 *   - 講師廣播 → 每個機器人都收到，序號連續無遺漏無重複，延遲 p95 < 800 ms
 *   - 斷線重連後補送錯過的廣播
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
const ANNOUNCES = Number(args.announces || 5);
const ADMIN = args.admin || process.env.IRS_ADMIN_KEY || 'dev';
const WS_BASE = BASE.replace(/^http/, 'ws');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (arr, p) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};
const fmt = (n) => (Number.isFinite(n) ? `${Math.round(n)} ms` : '—');

async function post(path, body, headers = {}) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path} → ${r.status} ${await r.text()}`);
  return r.json();
}

class Bot {
  constructor(i, token) {
    this.i = i;
    this.token = token;
    this.seq = 0;
    this.got = new Map(); // seq → 收到時間
    this.dupes = 0;
    this.gaps = 0;
    this.snapshots = 0;
    this.online = 0;
  }
  connect() {
    return new Promise((resolve, reject) => {
      const t0 = performance.now();
      const ws = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(this.token)}`);
      this.ws = ws;
      const timer = setTimeout(() => reject(new Error(`bot ${this.i} snapshot timeout`)), 15000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, lastSeq: this.seq || undefined }));
      ws.onerror = () => {};
      ws.onclose = () => clearTimeout(timer);
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        const now = performance.now();
        if (m.t === 'snapshot') {
          this.snapshots++;
          // 重連時 snapshot 帶最近事件，補上錯過的
          for (const r of m.recent) if (r.seq > this.seq) this.record(r.seq, now);
          this.seq = Math.max(this.seq, m.seq);
          clearTimeout(timer);
          resolve(now - t0);
        } else if (m.t === 'patch') {
          const first = m.events[0]?.seq;
          if (first != null && first > this.seq + 1) {
            this.gaps++;
            ws.send(JSON.stringify({ t: 'resync', fromSeq: this.seq }));
            return;
          }
          for (const r of m.events) {
            if (r.seq <= this.seq) {
              this.dupes++;
              continue;
            }
            this.record(r.seq, now);
            this.seq = r.seq;
          }
        } else if (m.t === 'presence') {
          this.online = m.online;
        }
      };
    });
  }
  record(seq, now) {
    if (this.got.has(seq)) this.dupes++;
    else this.got.set(seq, now);
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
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

  const room = await post('/api/rooms', { title: `壓測 ${N} 人` }, { authorization: `Bearer ${ADMIN}` });
  console.log(`房間 ${room.code}`);
  const host = new Bot('host', room.hostToken);
  await host.connect();

  // 1. 同時加入
  const tJoin = performance.now();
  const joins = await Promise.all(
    Array.from({ length: N }, (_, i) => post('/api/join', { code: room.code })),
  );
  const bots = joins.map((j, i) => new Bot(i, j.token));
  const connectMs = await Promise.all(bots.map((b) => b.connect()));
  const allJoined = performance.now() - tJoin;
  check('同時加入', allJoined < 10000, `${N} 人全部拿到 snapshot 共 ${fmt(allJoined)}（上限 10 秒）`);
  check(
    '連線延遲 p95',
    pct(connectMs, 95) < 2000,
    `p50 ${fmt(pct(connectMs, 50))}、p95 ${fmt(pct(connectMs, 95))}（上限 2000 ms）`,
  );

  // 等在線人數同步
  const tPres = performance.now();
  while (performance.now() - tPres < 5000 && !bots.every((b) => b.online === N + 1)) await sleep(50);
  const presOk = bots.every((b) => b.online === N + 1);
  check(
    '在線人數同步',
    presOk,
    `每個機器人看到在線 ${N + 1}（${N} 學員 + 講師）：${bots.filter((b) => b.online === N + 1).length}/${N}`,
  );

  // 2. 講師廣播
  const sentAt = new Map();
  const ack = (op) =>
    new Promise((resolve) => {
      const prev = host.ws.onmessage;
      host.ws.addEventListener('message', function h(e) {
        const m = JSON.parse(e.data);
        if (m.t === 'ack' && m.op === op) {
          host.ws.removeEventListener('message', h);
          resolve(m.seq);
        }
      });
      void prev;
    });
  for (let k = 0; k < ANNOUNCES; k++) {
    const op = `bot-op-${k}-${Math.random().toString(36).slice(2, 8)}`;
    const t = performance.now();
    const p = ack(op);
    host.ws.send(JSON.stringify({ t: 'host.announce', op, text: `測試廣播 ${k + 1}` }));
    const seq = await p;
    sentAt.set(seq, t);
    await sleep(150);
  }
  // 冪等：重送同一個 op 不會多一筆
  const dupOp = 'bot-dup-op-123456';
  const p1 = ack(dupOp);
  host.ws.send(JSON.stringify({ t: 'host.announce', op: dupOp, text: '重送測試' }));
  const s1 = await p1;
  sentAt.set(s1, performance.now());
  const p2 = ack(dupOp);
  host.ws.send(JSON.stringify({ t: 'host.announce', op: dupOp, text: '重送測試' }));
  const s2 = await p2;
  check('重送冪等', s1 === s2, `同一個 op 送兩次，得到同一個序號 #${s1}`);

  await sleep(1500);
  const seqs = [...sentAt.keys()];
  const lat = [];
  let missing = 0;
  for (const b of bots)
    for (const s of seqs) {
      const at = b.got.get(s);
      if (at == null) missing++;
      else lat.push(at - sentAt.get(s));
    }
  const dupes = bots.reduce((a, b) => a + b.dupes, 0);
  check('廣播全部收到', missing === 0, `${seqs.length} 則 × ${N} 人，遺漏 ${missing}`);
  check('沒有重複', dupes === 0, `重複 ${dupes}`);
  check(
    '廣播延遲 p95',
    pct(lat, 95) < 800,
    `p50 ${fmt(pct(lat, 50))}、p95 ${fmt(pct(lat, 95))}、p99 ${fmt(pct(lat, 99))}（上限 800 ms）`,
  );

  // 3. 斷線重連：一半機器人斷線，期間講師廣播，重連後要補到
  const half = bots.slice(0, Math.floor(N / 2));
  half.forEach((b) => b.close());
  await sleep(300);
  const op = 'bot-while-offline-' + Math.random().toString(36).slice(2, 8);
  const p = ack(op);
  host.ws.send(JSON.stringify({ t: 'host.announce', op, text: '你們斷線時的廣播' }));
  const missedSeq = await p;
  await sleep(200);
  const tRe = performance.now();
  await Promise.all(
    half.map(async (b) => {
      await sleep(Math.random() * 1000);
      return b.connect();
    }),
  );
  const reMs = performance.now() - tRe;
  const recovered = half.filter((b) => b.got.has(missedSeq)).length;
  check(
    '斷線重連補送',
    recovered === half.length,
    `${half.length} 人重連（${fmt(reMs)}），補到斷線期間廣播：${recovered}/${half.length}`,
  );

  bots.forEach((b) => b.close());
  host.close();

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
