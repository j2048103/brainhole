#!/usr/bin/env node
/**
 * Google 雲端硬碟測試（只在本機）：開一個假的 Google 伺服器，走一遍
 * 連接 → 上傳 → 搬到硬碟 → 讀回來 → 刪除 → 斷線／重連，以及各種 Google 出錯的情況。
 * 由 run-local.mjs 啟動；也可以對已啟動的本機站執行：node tools/bots/drive.mjs --url http://127.0.0.1:8787
 */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FOLDER = 'application/vnd.google-apps.folder';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

/** 假的 Google：檔案放記憶體；fail 可指定下一段時間要回的錯誤 */
export function mockGoogle(port) {
  // 檔案代號每次都不同（真的 Google 也是），才不會讀到上次測試留下的快取
  const run = Math.random().toString(36).slice(2, 10);
  const g = {
    files: new Map(),
    fail: '',
    scope: SCOPE,
    email: 'dev@example.com',
    refresh: 'r1',
    reads: 0,
    n: 0,
  };
  const drop = (id) => {
    g.files.delete(id);
    for (const [k, f] of g.files) if (f.parent === id) drop(k);
  };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const u = new URL(req.url, 'http://x');
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(data === undefined ? '' : JSON.stringify(data));
    };
    const err = (status, reason) => send(status, { error: { errors: [{ reason }] } });
    if (u.pathname === '/token') {
      const p = new URLSearchParams(body.toString());
      if (g.fail === 'revoked') return send(400, { error: 'invalid_grant' });
      if (p.get('grant_type') === 'refresh_token' && p.get('refresh_token') !== g.refresh)
        return send(400, { error: 'invalid_grant' });
      const id = Buffer.from(JSON.stringify({ email: g.email })).toString('base64url');
      return send(200, {
        access_token: 'a' + ++g.n,
        refresh_token: g.refresh,
        expires_in: 3600,
        scope: `openid ${g.scope}`,
        id_token: `x.${id}.x`,
      });
    }
    if (u.pathname === '/revoke') return send(200, {});
    if (!/^Bearer a\d+$/.test(req.headers.authorization ?? '')) return err(401, 'authError');
    if (g.fail === 'api') return err(403, 'accessNotConfigured');
    if (u.pathname === '/drive/v3/about')
      return send(200, { storageQuota: { limit: String(15 * 1024 ** 3), usage: String(3.2 * 1024 ** 3) } });
    if (u.pathname === '/upload/drive/v3/files') {
      if (g.fail === 'full') return err(403, 'storageQuotaExceeded');
      if (g.fail === 'busy') return err(429, 'rateLimitExceeded');
      const mark = Buffer.from('--' + req.headers['content-type'].split('boundary=')[1]);
      const sep = Buffer.from('\r\n\r\n');
      const metaAt = body.indexOf(sep) + 4;
      const second = body.indexOf(mark, metaAt);
      const meta = JSON.parse(body.subarray(metaAt, second).toString());
      const dataAt = body.indexOf(sep, second) + 4;
      const data = body.subarray(dataAt, body.lastIndexOf(mark) - 2);
      if (!g.files.has(meta.parents[0])) return err(404, 'notFound');
      const id = `f${++g.n}-${run}`;
      g.files.set(id, { name: meta.name, parent: meta.parents[0], data });
      return send(200, { id });
    }
    if (u.pathname === '/drive/v3/files' && req.method === 'POST') {
      const m = JSON.parse(body.toString());
      const parent = m.parents?.[0];
      if (parent && !g.files.has(parent)) return err(404, 'notFound');
      const id = `d${++g.n}-${run}`;
      g.files.set(id, { name: m.name, parent, folder: m.mimeType === FOLDER });
      return send(200, { id });
    }
    const id = u.pathname.split('/').pop();
    const f = g.files.get(id);
    if (!f) return err(404, 'notFound');
    if (req.method === 'DELETE') {
      drop(id);
      return send(204);
    }
    if (u.searchParams.get('alt') === 'media') {
      g.reads++;
      res.writeHead(200);
      return res.end(f.data);
    }
    const trashed = (x) => !!x && (!!x.trashed || trashed(g.files.get(x.parent)));
    return send(200, { trashed: trashed(f) });
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ ...{ server }, g })));
}

export async function driveTest(BASE, g) {
  let bad = 0;
  const check = (name, ok, detail = '') => {
    if (!ok) bad++;
    console.log(`${ok ? '✅' : '❌'} 硬碟：${name}${detail ? ' — ' + detail : ''}`);
  };
  /** 一個有自己 cookie 的瀏覽器 */
  const client = () => {
    const jar = new Map();
    return async (method, path, body) => {
      const raw = body instanceof Uint8Array;
      const r = await fetch(BASE + path, {
        method,
        redirect: 'manual',
        headers: {
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
          ...(raw || body == null ? {} : { 'content-type': 'application/json' }),
        },
        body: body == null ? undefined : raw ? body : JSON.stringify(body),
      });
      for (const c of r.headers.getSetCookie()) {
        const [k, v] = c.split(';')[0].split('=');
        jar.set(k, v);
      }
      const buf = Buffer.from(await r.arrayBuffer());
      let data = null;
      try {
        data = JSON.parse(buf.toString());
      } catch {}
      return { status: r.status, data, buf, to: r.headers.get('location') ?? '' };
    };
  };
  const until = async (fn, ms = 20_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await fn()) return true;
    return false;
  };
  const files = () => [...g.files.values()].filter((f) => !f.folder);
  const connect = async (c, extra = 'code=x') => {
    const r = await c('GET', '/api/admin/drive/connect');
    const state = new URL(r.to, BASE).searchParams.get('state');
    return (await c('GET', `/api/auth/callback?state=${state}&${extra}`)).to;
  };
  const host = client();
  await host('POST', '/api/auth/dev', { email: 'dev@example.com' });
  const status = async () => (await host('GET', '/api/admin/storage')).data;
  const png = (n, fill) => {
    const b = new Uint8Array(n).fill(fill);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return b;
  };
  const newRoom = async (title) =>
    (await host('POST', '/api/sessions', { title, mode: 'anonymous', theme: 'blue' })).data;
  const op = async (sid, msg) => {
    const { token } = (await host('POST', `/api/sessions/${sid}/ticket`, {})).data;
    const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?token=${encodeURIComponent(token)}`);
    const out = await new Promise((resolve) => {
      ws.onopen = () =>
        ws.send(JSON.stringify({ ...msg, op: 'op' + Math.random().toString(36).slice(2, 12) }));
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === 'ack' || m.t === 'err') resolve(m);
      };
    });
    ws.close();
    return out;
  };

  // 沒連接：照舊存在網站
  const s0 = await status();
  check(
    '一開始沒連接',
    s0.drive.configured && !s0.drive.connected && s0.used > 0,
    `網站已用 ${s0.used} bytes`,
  );
  const a = await newRoom('硬碟測試 A');
  const pic = png(200_000, 7);
  const up = await host('POST', `/api/sessions/${a.id}/files?aid=cert`, pic);
  const local = await host('GET', up.data.url);
  await sleep(1500);
  check('沒連接時上傳與讀取', local.status === 200 && local.buf.equals(Buffer.from(pic)) && !files().length);

  // 權限
  const stranger = client();
  await stranger('POST', '/api/auth/demo', { lang: 'zh', force: true });
  const no = [
    (await stranger('GET', '/api/admin/storage')).status,
    (await stranger('POST', '/api/admin/storage', { disconnect: true })).status,
    (await stranger('GET', '/api/admin/drive/connect')).status,
    (await client()('GET', '/api/admin/drive/connect')).status,
  ];
  check('不是擁有者不能碰', no.join() === '403,403,403,401', no.join('、'));

  // 取消、沒勾權限、沒啟用 API、state 不對
  const cancel = await connect(host, 'error=access_denied');
  g.scope = 'email';
  const scope = await connect(host);
  g.scope = SCOPE;
  g.fail = 'api';
  const apiOff = await connect(host);
  g.fail = '';
  await host('GET', '/api/admin/drive/connect');
  const forged = (await host('GET', '/api/auth/callback?state=forged&code=x')).to;
  check(
    '連接失敗時說明原因',
    /drive=cancel$/.test(cancel) &&
      /drive=scope$/.test(scope) &&
      /drive=api$/.test(apiOff) &&
      /login_failed/.test(forged),
    [cancel, scope, apiOff, forged].join('、'),
  );

  // 連接後：原有的檔案自動搬過去，讀回來一模一樣
  const ok = await connect(host);
  const moved = await until(() => files().length === 1);
  const st1 = await status();
  check(
    '連接並搬走原有檔案',
    /drive=ok$/.test(ok) && moved && files()[0].data.equals(Buffer.from(pic)),
    files()
      .map((f) => f.name)
      .join('、'),
  );
  check(
    '用量',
    (await until(async () => (await status()).drive.files === s0.drive.files + 1)) &&
      st1.drive.connected &&
      st1.drive.quota.limit > 0,
    JSON.stringify((await status()).drive),
  );

  // 課程資料檔案（分段存的大檔）
  const pdf = new Uint8Array(2_600_000).map((_, i) => (i * 31) % 251);
  pdf.set(new TextEncoder().encode('%PDF-1.7'));
  const rf = await host('POST', `/api/sessions/${a.id}/resfile?name=${encodeURIComponent('講義.pdf')}`, pdf);
  await op(a.id, {
    t: 'host.res',
    action: 'add',
    kind: 'file',
    file: rf.data.id,
    title: '',
    note: '',
    when: 'now',
  });
  const small = await host('POST', `/api/sessions/${a.id}/files?aid=cert`, png(20_000, 3));
  await until(() => files().length === 2);
  await sleep(1000);
  const pdfBack = await host('GET', `/d/${a.id}/${rf.data.id}`);
  const again = await host('GET', `/d/${a.id}/${rf.data.id}`);
  check(
    '課程檔案搬走後讀回來相同',
    files().some((f) => f.name === '講義.pdf') &&
      pdfBack.buf.equals(Buffer.from(pdf)) &&
      again.buf.equals(pdfBack.buf),
    `${pdfBack.status}，向 Google 讀 ${g.reads} 次`,
  );
  check('小檔留在網站', files().length === 2 && (await host('GET', small.data.url)).status === 200);

  // 體驗場次的檔案不進擁有者的硬碟
  const demoSid = (await stranger('GET', '/api/sessions')).data[0].id;
  const demoUp = await stranger('POST', `/api/sessions/${demoSid}/files?aid=cert`, png(100_000, 9));
  await sleep(1500);
  check('體驗場次不進硬碟', demoUp.status === 200 && files().length === 2);

  // 在腦洞刪檔案，硬碟也刪
  const resId = (await host('GET', `/api/sessions/${a.id}/export.json`)).data.meta.res[0].id;
  await op(a.id, { t: 'host.res', action: 'remove', id: resId });
  check('刪除檔案會一起從硬碟刪掉', await until(() => files().length === 1));

  // 硬碟資料夾被丟進垃圾桶：重建新的
  for (const f of g.files.values()) if (f.folder && f.name.includes('硬碟測試 A')) f.trashed = true;
  await host('POST', `/api/sessions/${a.id}/files?aid=cert`, png(150_000, 5));
  check(
    '資料夾被丟進垃圾桶時重建',
    await until(() => files().some((f) => f.data.length === 150_000 && !g.files.get(f.parent).trashed)),
  );

  // 硬碟滿了：檔案留在網站，照常讀取
  g.fail = 'full';
  const b = await newRoom('硬碟測試 B');
  const fullUp = await host('POST', `/api/sessions/${b.id}/files?aid=cert`, png(120_000, 4));
  const sawFull = await until(async () => (await status()).drive.error === 'full');
  check('硬碟滿了照常使用', sawFull && (await host('GET', fullUp.data.url)).status === 200);
  g.fail = '';

  // 暫停：不搬新的，舊的照常讀
  await host('POST', '/api/admin/storage', { on: false });
  const n = files().length;
  const c = await newRoom('硬碟測試 C');
  await host('POST', `/api/sessions/${c.id}/files?aid=cert`, png(110_000, 6));
  await sleep(1500);
  check('暫停時不搬', files().length === n);

  // 中斷：已搬走的讀不到但不會當成「不存在」；換帳號被拒絕；同帳號接回來
  const f1 = await op(a.id, { t: 'host.add', type: 'gallery', title: '作品', config: null });
  await host('POST', '/api/admin/storage', { on: true });
  const pic2 = png(180_000, 8);
  const up2 = await host('POST', `/api/sessions/${a.id}/files?aid=${f1.id}`, pic2);
  await until(() => files().some((f) => f.data.length === 180_000));
  await sleep(500);
  await host('POST', '/api/admin/storage', { disconnect: true });
  const off = await host('GET', up2.data.url);
  g.email = 'other@example.com';
  const other = await connect(host);
  g.email = 'dev@example.com';
  const back = await connect(host);
  const on = await host('GET', up2.data.url);
  check(
    '中斷與重新連接',
    off.status === 503 &&
      /drive=other$/.test(other) &&
      /drive=ok$/.test(back) &&
      on.buf.equals(Buffer.from(pic2)),
    `中斷時 ${off.status}；換帳號 ${other}；接回來 ${on.status}`,
  );

  // 刪掉整場：硬碟上的資料夾一起刪；用量歸零
  for (const [s, title] of [
    [a, '硬碟測試 A'],
    [b, '硬碟測試 B'],
    [c, '硬碟測試 C'],
  ])
    await host('DELETE', `/api/sessions/${s.id}`, { confirm: title });
  const gone = await until(() => files().length === 0);
  const end = await status();
  check('刪除整場會清掉硬碟上的檔案', gone && end.drive.files === s0.drive.files, `剩 ${files().length} 個`);
  await host('POST', '/api/admin/storage', { disconnect: true });
  await host('POST', '/api/admin/demo', { purge: true });
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--url');
  const { server, g } = await mockGoogle(8799);
  const bad = await driveTest(i > 0 ? process.argv[i + 1] : 'http://127.0.0.1:8787', g);
  server.close();
  process.exit(bad ? 1 : 0);
}
