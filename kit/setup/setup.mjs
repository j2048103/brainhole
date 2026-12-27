// 安裝精靈：在自己的電腦開一個只有自己連得到的網頁，一步一步帶著做
//
//   node setup/setup.mjs           打開安裝精靈（預設）
//   node setup/setup.mjs status    看目前進度（給 AI 助理用）
//   node setup/setup.mjs render    只產生網站，不上傳（檢查用）
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import * as core from './core.mjs';

const { Stop, ROOT, settings } = core;
const file = (n) => readFileSync(join(ROOT, 'setup', n));

function open(url) {
  if (process.env.KIT_NO_OPEN) return;
  const [cmd, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

/** 頁面能做的事。每一件都可以重做，中途關掉再打開會接著做 */
const actions = {
  look: (b) => core.setLook(b),
  tools: () => core.tools(),
  login: async () => {
    await core.tools();
    const accounts = await core.login();
    return { accounts };
  },
  check: async () => {
    await core.tools();
    const me = await core.whoami();
    return me.loggedIn
      ? { loggedIn: true, accounts: core.useAccounts(me) }
      : { loggedIn: false, accounts: [] };
  },
  account: async (b) => {
    core.save({ accountId: String(b.id), picked: true });
    return { subdomain: await core.subdomain() };
  },
  logout: () => core.logout(),
  address: (b) => core.setAddress(b),
  deploy: async () => {
    await core.tools();
    const me = await core.whoami();
    if (!me.loggedIn) throw new Stop('Cloudflare 的登入過期了。請先重新登入，再試一次。');
    core.useAccounts(me);
    await core.deploy();
  },
  ready: async () => ({ ok: await core.ready() }),
  key: (b) => core.setKey(b.key),
  google: (b) => core.setGoogle(b),
  adopt: () => core.adoptOld(),
  mine: async () => ({ sites: await core.listMine() }),
  recover: (b) => core.recover(String(b.worker)),
  quit: () => void setTimeout(() => process.exit(0), 300),
};

function serve() {
  // 網址裡有一次性的密碼，而且只接受這台電腦自己的連線，其他網頁不能偷偷操作
  const pass = randomBytes(18).toString('hex');
  let busy = null;
  let line = '';
  core.watchLines((s) => (line = s));
  const server = createServer(async (req, res) => {
    const { port } = server.address();
    const host = `127.0.0.1:${port}`;
    const url = new URL(req.url, `http://${host}`);
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, {
        'content-type': type + '; charset=utf-8',
        'cache-control': 'no-store',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
        'content-security-policy':
          "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`))
      return send(403, { error: '不接受這個連線。' });
    if (req.method === 'GET') {
      if (url.pathname === '/') return send(200, file('page.html'), 'text/html');
      if (url.pathname === '/page.js') return send(200, file('page.js'), 'text/javascript');
      if (url.pathname === '/page.css') return send(200, file('page.css'), 'text/css');
      if (url.pathname === '/qrcode.js') return send(200, file('qrcode.js'), 'text/javascript');
      const icon = url.pathname.match(/^\/(icon-(?:192|512))\.png$/);
      if (icon) {
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
        return res.end(readFileSync(core.iconFile(icon[1])));
      }
    }
    if (req.headers['x-pass'] !== pass)
      return send(403, { error: '這個頁面已經失效。請關掉它，重新雙擊「開始安裝」。' });
    if (url.pathname === '/state')
      return send(200, { ...core.status(), themes: core.THEMES, busy, line, loginUrl: core.getLoginUrl() });
    const name = url.pathname.match(/^\/do\/(\w+)$/)?.[1];
    if (req.method !== 'POST' || !name || !Object.hasOwn(actions, name))
      return send(404, { error: '找不到' });
    if (busy) return send(409, { error: '上一個動作還在進行，請等它做完。' });
    busy = name;
    line = '';
    try {
      const parts = [];
      let size = 0;
      for await (const c of req) {
        if ((size += c.length) > 12_000_000) throw new Stop('圖片太大了，請換一張小一點的。');
        parts.push(c);
      }
      const out = await actions[name](parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {});
      send(200, { ...out, state: core.status() });
    } catch (e) {
      if (!(e instanceof Stop)) console.error(e);
      send(400, {
        error: e instanceof Stop ? e.message : '發生沒有預期的錯誤，請再試一次。',
        detail: e instanceof Stop ? e.detail : String(e.stack ?? e),
      });
    } finally {
      busy = null;
    }
  });
  server.listen(Number(process.env.KIT_PORT ?? 0), '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/#${pass}`;
    console.log('\n  腦洞安裝精靈已經在瀏覽器打開。\n');
    console.log('  沒有自動打開的話，請把下面這行複製到瀏覽器的網址列：');
    console.log('  ' + url + '\n');
    console.log('  安裝完成以前，請不要關掉這個視窗（可以縮到最小）。\n');
    open(url);
  });
}

const cmd = process.argv[2] ?? '';
if (cmd === 'status') console.log(JSON.stringify(core.status(), null, 2));
else if (cmd === 'render') console.log(core.render(settings, process.argv[3]));
else serve();
