// 安裝精靈真正做事的部分：準備工具、產生網站、放上 Cloudflare、設定通行碼與 Google 登入
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillDir } from './fill.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => join(ROOT, ...a);
export const MINE = P('my-site');
const SETTINGS = join(MINE, 'settings.json');
const BUILT = join(MINE, 'site');
const POINTER = join(process.env.KIT_HOME ?? homedir(), '.brainhole-setup.json');
/** 工具放在使用者自己的程式資料夾：不需要管理員權限，也不會被雲端硬碟同步 */
export const TOOLS =
  process.env.KIT_TOOLS ??
  (process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'brainhole-setup')
    : process.platform === 'darwin'
      ? join(homedir(), 'Library', 'Application Support', 'brainhole-setup')
      : join(homedir(), '.brainhole-setup'));
const CF = process.env.KIT_CF_API ?? 'https://api.cloudflare.com/client/v4';
const GOOGLE_TOKEN = process.env.KIT_GOOGLE_TOKEN ?? 'https://oauth2.googleapis.com/token';

export const THEMES = JSON.parse(readFileSync(P('setup', 'themes.json'), 'utf8'));
/** 建置安裝包時產生（tools/kit/build.mjs）。直接用原始碼打開時沒有 */
const KIT = existsSync(P('setup', 'kit.json'))
  ? JSON.parse(readFileSync(P('setup', 'kit.json'), 'utf8'))
  : { built: '', wrangler: {} };

/** 可以直接給使用者看的錯誤；detail 是原始訊息，給 AI 助理判斷用 */
export class Stop extends Error {
  constructor(message, detail = '') {
    super(message);
    this.detail = detail;
  }
}

/* ---------- 設定 ---------- */

const loadJson = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const DEFAULTS = {
  name: '腦洞',
  en: 'Brainhole',
  theme: 'coral',
  icon: '',
  footer: { show: false, emoji: '', badge: '', link: '', copy: '' },
  /** 頁尾的「使用開源專案腦洞製作」 */
  credit: true,
  worker: '',
  accountId: '',
  /** 使用者選過要用哪個帳戶 */
  picked: false,
  subdomain: '',
  siteUrl: '',
  login: '',
  deployed: '',
  look: false,
  started: false,
};
export const settings = { ...DEFAULTS, ...loadJson(SETTINGS, {}) };
export function save(change = {}) {
  Object.assign(settings, change);
  mkdirSync(MINE, { recursive: true });
  writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
  if (settings.siteUrl) {
    try {
      writeFileSync(POINTER, JSON.stringify({ dir: ROOT }));
    } catch {
      // 記不了位置只影響下次更新時能不能自動找到
    }
  }
}
/** 之前裝在另一個資料夾的網站 */
export function findOld() {
  if (settings.siteUrl) return null;
  const { dir } = loadJson(POINTER, {});
  if (!dir || resolve(dir) === ROOT) return null;
  const s = loadJson(join(dir, 'my-site', 'settings.json'), null);
  return s?.siteUrl ? { dir, name: s.name, siteUrl: s.siteUrl } : null;
}
export function adoptOld() {
  const old = findOld();
  if (!old) throw new Stop('找不到之前安裝的資料夾。');
  const from = join(old.dir, 'my-site');
  mkdirSync(MINE, { recursive: true });
  if (existsSync(join(from, 'icons'))) cpSync(join(from, 'icons'), join(MINE, 'icons'), { recursive: true });
  save(loadJson(join(from, 'settings.json'), {}));
}

/* ---------- 名稱與樣子 ---------- */

const text = (v, max) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
const ICONS = {
  'favicon-32': 32,
  'apple-touch-icon': 180,
  'icon-192': 192,
  'icon-512': 512,
  'icon-maskable-512': 512,
};
export const iconFile = (kind) =>
  settings.icon ? join(MINE, 'icons', `${kind}-${settings.icon}.png`) : P('app', 'public', `${kind}-kit.png`);

export function setLook(b) {
  const name = text(b.name, 20);
  if (!name) throw new Stop('請先幫網站取一個名字。');
  if (!THEMES.some((t) => t.id === b.theme)) throw new Stop('請選一個顏色。');
  const f = b.footer ?? {};
  const link = text(f.link, 300);
  if (f.show && link && !/^https?:\/\/[^\s"<>]+$/.test(link))
    throw new Stop('頁尾的網址要以 https:// 開頭，不需要的話請留空。');
  if (f.show && !text(f.badge, 40)) throw new Stop('要放頁尾的話，請填標籤文字。');
  let icon = settings.icon;
  if (b.icons === null) icon = '';
  else if (b.icons) {
    const files = Object.keys(ICONS).map((k) => {
      const buf = Buffer.from(String(b.icons[k] ?? '').replace(/^data:image\/png;base64,/, ''), 'base64');
      if (buf.length > 3_000_000 || buf.subarray(1, 4).toString() !== 'PNG')
        throw new Stop('這張圖片讀不出來，請換一張 PNG 或 JPG。');
      return [k, buf];
    });
    // 每次換圖都用新檔名，手機才會更新
    icon = createHash('sha256').update(files.find(([k]) => k === 'icon-512')[1]).digest('hex').slice(0, 10);
    mkdirSync(join(MINE, 'icons'), { recursive: true });
    for (const [k, buf] of files) writeFileSync(join(MINE, 'icons', `${k}-${icon}.png`), buf);
  }
  save({
    name,
    credit: b.credit !== false,
    en: text(b.en, 24),
    theme: b.theme,
    icon,
    footer: {
      show: !!f.show,
      emoji: text(f.emoji, 8),
      badge: text(f.badge, 40),
      link,
      copy: text(f.copy, 60),
    },
    look: true,
  });
}

/* ---------- 產生網站 ---------- */

/** 把 PNG 包成 .ico（舊瀏覽器和書籤會找這個檔） */
function ico(png) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head[6] = png.readUInt32BE(16) % 256;
  head[7] = png.readUInt32BE(20) % 256;
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

/** 把 app/ 裡的範本填上名稱、顏色、圖示和頁尾，放進 my-site/site。每次都從範本重做，改幾次都不會壞 */
export function render(s = settings, out = BUILT) {
  const app = P('app');
  if (!existsSync(join(app, 'worker', 'index.js')))
    throw new Stop('安裝包的檔案不完整。請重新下載，解壓縮後再執行一次。');
  rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  mkdirSync(out, { recursive: true });
  cpSync(app, out, { recursive: true });
  const pub = join(out, 'public');
  const icon = s.icon || 'kit';
  if (s.icon)
    for (const k of Object.keys(ICONS)) {
      cpSync(join(MINE, 'icons', `${k}-${icon}.png`), join(pub, `${k}-${icon}.png`));
      rmSync(join(pub, `${k}-kit.png`));
    }
  if (s.icon) {
    writeFileSync(
      join(pub, `favicon-${icon}.ico`),
      ico(readFileSync(join(MINE, 'icons', `icon-192-${icon}.png`))),
    );
    rmSync(join(pub, 'favicon-kit.ico'));
  }
  const t = THEMES.find((x) => x.id === s.theme) ?? THEMES[0];
  const f = s.footer?.show ? s.footer : null;
  const site = {
    name: s.name,
    en: s.en,
    theme: t.id,
    icon,
    logo: s.icon ? `/icon-192-${icon}.png` : '',
    footer: f && { emoji: f.emoji, badge: f.badge, link: f.link, copy: f.copy },
    credit: s.credit,
  };
  // 版本每次都不同，手機才會跳出「有新版本」
  fillDir(pub, site, '-' + Date.now());
  writeFileSync(
    join(out, 'wrangler.json'),
    JSON.stringify({ ...KIT.wrangler, name: s.worker || 'my-class', vars: { KIT: 'brainhole', KIT_NAME: s.name, DEMO_DEFAULT: 'off' } }, null, 2),
  );
  return out;
}

/* ---------- 執行工具 ---------- */

let onLine = () => {};
export const watchLines = (f) => (onLine = f);
const clean = (s) => s.replace(/\u001b\[[0-9;]*m/g, '');
function run(cmd, args, { input, cwd = ROOT, env = {}, onOut, timeout = 600_000 } = {}) {
  return new Promise((ok) => {
    const p = spawn(cmd, args, {
      cwd,
      windowsHide: true,
      env: { ...process.env, ...env },
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    let out = '';
    const timer = setTimeout(() => p.kill(), timeout);
    const add = (d) => {
      out += clean(d.toString());
      onOut?.(out);
      const line = out.trim().split('\n').at(-1);
      if (line) onLine(line.slice(0, 200));
    };
    p.stdout.on('data', add);
    p.stderr.on('data', add);
    if (input !== undefined) p.stdin.end(input);
    const end = (code) => (clearTimeout(timer), ok({ code, out }));
    p.on('error', (e) => ((out += e.message), end(1)));
    p.on('close', end);
  });
}
const tail = (s) => s.trim().split(/\r?\n/).slice(-30).join('\n');
const WRANGLER =
  process.env.KIT_WRANGLER ?? join(TOOLS, 'cli', 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const wrangler = (args, o = {}) =>
  run(process.execPath, [WRANGLER, ...args], {
    ...o,
    cwd: o.cwd ?? TOOLS,
    env: {
      WRANGLER_HIDE_BANNER: 'true',
      WRANGLER_SEND_METRICS: 'false',
      ...(settings.accountId ? { CLOUDFLARE_ACCOUNT_ID: settings.accountId } : {}),
      ...o.env,
    },
  });
const jsonOf = (s) => {
  try {
    return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
};

/** 下載 Cloudflare 的上架工具（約 250 MB，只要一次） */
export async function tools() {
  if (process.env.KIT_WRANGLER) return;
  const dir = join(TOOLS, 'cli');
  const lock = readFileSync(P('setup', 'tools', 'package-lock.json'), 'utf8');
  const done = join(dir, 'done.txt');
  const mark = createHash('sha256').update(lock).digest('hex');
  if (existsSync(WRANGLER) && existsSync(done) && readFileSync(done, 'utf8') === mark) return;
  mkdirSync(dir, { recursive: true });
  for (const f of ['package.json', 'package-lock.json'])
    writeFileSync(join(dir, f), readFileSync(P('setup', 'tools', f)));
  const base = dirname(process.execPath);
  const npm = [
    join(base, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(base, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].find(existsSync);
  if (!npm) throw new Stop('找不到安裝工具。請關掉這個頁面，重新雙擊「開始安裝」。');
  const r = await run(process.execPath, [npm, 'ci', '--no-audit', '--no-fund', '--loglevel=error'], {
    cwd: dir,
    // 套件的安裝程式也要找得到這一份 Node.js
    env: { PATH: base + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH ?? process.env.Path) },
  });
  if (r.code) {
    if (/ENOSPC/.test(r.out)) throw new Stop('電腦的硬碟空間不夠，請清出 1 GB 再試一次。', tail(r.out));
    throw new Stop('下載工具沒有成功。請確認網路連線，再按一次「再試一次」。', tail(r.out));
  }
  writeFileSync(done, mark);
}

/* ---------- Cloudflare ---------- */

export const whoami = async () => jsonOf((await wrangler(['whoami', '--json'])).out) ?? {};
let loginUrl = '';
export const getLoginUrl = () => loginUrl;
export async function login() {
  let me = await whoami();
  if (!me.loggedIn) {
    loginUrl = '';
    const r = await wrangler(['login'], {
      onOut: (out) =>
        (loginUrl ||= out.match(/https:\/\/dash\.cloudflare\.com\/oauth2\/auth\S+(?=\s)/)?.[0] ?? ''),
    });
    loginUrl = '';
    token = '';
    me = await whoami();
    if (!me.loggedIn)
      throw new Stop(
        '還沒有收到 Cloudflare 的同意。請再按一次，在打開的網頁登入後按「Allow」或「允許」。',
        tail(r.out),
      );
  }
  return useAccounts(me);
}
/** 記住要用哪個帳戶。剛登入，或這台電腦本來就登入過，都要經過這裡 */
export function useAccounts(me) {
  const accounts = (me.accounts ?? []).map(({ id, name }) => ({ id, name }));
  if (!accounts.length) throw new Stop('讀不到你的 Cloudflare 帳戶，請再試一次。');
  if (!accounts.some((a) => a.id === settings.accountId)) {
    // 已經架好的網站不能換帳戶，不然會在別的帳戶多出一個空的網站
    if (settings.siteUrl && settings.accountId)
      throw new Stop('你的網站在另一個 Cloudflare 帳號裡。請換成當初安裝時用的帳號登入。');
    save({ accountId: accounts[0].id, picked: false });
  }
  return accounts;
}
export async function logout() {
  await wrangler(['logout']);
  token = '';
  if (!settings.siteUrl) save({ accountId: '', picked: false, subdomain: '' });
}

let token = '';
async function cf(path, init = {}) {
  token ||= jsonOf((await wrangler(['auth', 'token', '--json'])).out)?.token ?? '';
  if (!token) throw new Stop('Cloudflare 的登入過期了，請重新登入。');
  const res = await fetch(`${CF}/accounts/${settings.accountId}${path}`, {
    ...init,
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
  }).catch((e) => {
    throw new Stop('連不到 Cloudflare。請確認網路，再試一次。', e.message);
  });
  if (res.status === 401) token = '';
  return await res.json().catch(() => ({ success: false, errors: [{ code: res.status }] }));
}
const failedWith = (j, code) => (j.errors ?? []).some((e) => e.code === code);

/** 帳號的免費網址名字；還沒取過就回空的 */
export async function subdomain() {
  const j = await cf('/workers/subdomain');
  const name = j.success ? (j.result?.subdomain ?? '') : '';
  if (!name && !failedWith(j, 10007)) throw mailOr(j, '讀不到你的 Cloudflare 帳號資料，請再試一次。');
  if (name !== settings.subdomain) save({ subdomain: name });
  return name;
}
const mailOr = (j, other) => {
  const s = typeof j === 'string' ? j : JSON.stringify(j.errors ?? j);
  return /10034|verif(y|ied)[^.]{0,40}email|email[^.]{0,40}verif/i.test(s)
    ? new Stop(
        '你的 Cloudflare 帳號還沒有驗證 Email。請到信箱打開 Cloudflare 寄來的信，按裡面的連結，再回來試一次。',
        s,
      )
    : new Stop(other, s);
};
const NAME = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;
export async function setAddress({ worker, sub }) {
  worker = text(worker, 60).toLowerCase();
  if (!NAME.test(worker)) throw new Stop('網站代號只能用小寫英文、數字和減號，開頭和結尾不能是減號。');
  // 避免蓋掉帳號裡原本的其他網站
  if (worker !== settings.worker || !settings.siteUrl) {
    const j = await cf('/workers/scripts');
    if (!j.success) throw mailOr(j, '讀不到你的 Cloudflare 帳號資料，請再試一次。');
    if (j.result.some((x) => x.id === worker) && !(worker === settings.worker && settings.started))
      throw new Stop(`你的帳號裡已經有一個叫「${worker}」的網站。為了不蓋掉它，請換一個代號。`);
  }
  if (!(await subdomain())) {
    sub = text(sub, 80).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(sub))
      throw new Stop('帳號名字只能用小寫英文、數字和減號，開頭和結尾不能是減號。');
    if (failedWith(await cf('/workers/subdomains/' + sub), 10031))
      throw new Stop(`「${sub}」已經有人用了，請換一個。`);
    const put = await cf('/workers/subdomain', { method: 'PUT', body: JSON.stringify({ subdomain: sub }) });
    if (!put.success) throw mailOr(put, `「${sub}」不能使用，請換一個。`);
    save({ subdomain: put.result?.subdomain ?? sub });
  }
  save({ worker });
}

export async function deploy() {
  if (!settings.worker) throw new Stop('還沒有決定網站的網址。');
  render();
  save({ started: true });
  const r = await wrangler(['deploy'], { cwd: BUILT });
  if (r.code) throw mailOr(r.out, '上傳沒有成功，網站沒有改變。請再試一次。');
  const siteUrl =
    process.env.KIT_SITE_URL ??
    r.out.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/)?.[0] ??
    `https://${settings.worker}.${settings.subdomain}.workers.dev`;
  save({ siteUrl, deployed: KIT.built });
  note();
}
/** 新的免費網址第一次要等一兩分鐘才打得開 */
export async function ready(tries = 60) {
  for (let i = 0; i < tries; i++) {
    const ok = await fetch(settings.siteUrl + '/api/health', { cache: 'no-store' })
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

/** 機密都從標準輸入交給 wrangler，不出現在指令、畫面或檔案裡；值是 null 就刪掉 */
async function secrets(values) {
  const r = await wrangler(['secret', 'bulk', '--name', settings.worker], { input: JSON.stringify(values) });
  if (r.code) throw mailOr(r.out, 'Cloudflare 沒有接受這項設定，網站照舊。請再試一次。');
}
/** 等網站換到想要的登入方式 */
async function until(test) {
  for (let i = 0; i < 20; i++) {
    const s = await fetch(settings.siteUrl + '/api/auth/config', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
    if (s && (await test(s))) return;
    await new Promise((r) => setTimeout(r, 4000));
  }
  throw new Stop('設定已經送出，但網站還沒換過來。請等一兩分鐘，再按一次。');
}
export async function setKey(key) {
  key = String(key ?? '');
  if (key.length < 8 || key.length > 64 || key !== key.trim())
    throw new Stop('通行碼要 8 到 64 個字，前後不能有空格。');
  await secrets({ TEACHER_KEY: key, ...(settings.login === 'google' ? { GOOGLE_CLIENT_ID: null } : {}) });
  // 真的拿通行碼登入一次，確定可以用
  await until(async (s) => {
    if (s.google) return false;
    const r = await fetch(settings.siteUrl + '/api/auth/key', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    return r.ok;
  });
  save({ login: 'key' });
  note();
}

/* ---------- Google 登入 ---------- */

export const backUrls = () => ['auth', 'drive'].map((k) => `${settings.siteUrl}/api/${k}/callback`);
export async function setGoogle({ file, email }) {
  let web;
  try {
    ({ web } = JSON.parse(file));
  } catch {
    throw new Stop('這個檔案讀不出來。請選剛才從 Google 下載、檔名開頭是 client_secret 的檔案。');
  }
  if (!web?.client_id || !web.client_secret)
    throw new Stop('這個用戶端的類型不是「網頁應用程式」。請回到上一步重新建立一個。');
  const missing = backUrls().filter((u) => !web.redirect_uris?.includes(u));
  if (missing.length)
    throw new Stop(
      `Google 那邊的「已授權的重新導向 URI」少了：${missing.join(' 和 ')}。請補上、儲存，再重新下載一次檔案。`,
    );
  email = text(email, 200).toLowerCase();
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) throw new Stop('Gmail 的格式不對，請再看一次。');
  // 用假的授權碼問一次：密鑰正確會回 invalid_grant，不正確會回 invalid_client
  const { error } = await fetch(GOOGLE_TOKEN, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: 'check',
      redirect_uri: backUrls()[0],
      client_id: web.client_id,
      client_secret: web.client_secret,
    }),
  })
    .then((r) => r.json())
    .catch(() => ({ error: '連不到 Google' }));
  if (error !== 'invalid_grant')
    throw new Stop('Google 還沒接受這組設定。剛建立的話要等幾分鐘，請稍後再按一次。', String(error));
  await secrets({
    GOOGLE_CLIENT_ID: web.client_id,
    GOOGLE_CLIENT_SECRET: web.client_secret,
    OWNER_EMAILS: email,
  });
  await until((s) => s.google);
  save({ login: 'google' });
  note();
}

/* ---------- 換電腦：從 Cloudflare 找回以前裝的網站 ---------- */

export async function listMine() {
  const j = await cf('/workers/scripts');
  if (!j.success) throw mailOr(j, '讀不到你的 Cloudflare 帳號資料，請再試一次。');
  const all = await Promise.all(
    j.result.slice(0, 100).map(async ({ id }) => {
      const s = await cf(`/workers/scripts/${id}/settings`);
      const b = s.result?.bindings ?? [];
      // 只認用這個安裝包架的網站
      const v = (k) => b.find((x) => x.name === k)?.text;
      return v('KIT') === 'brainhole' ? { worker: id, name: v('KIT_NAME') || id } : null;
    }),
  );
  return all.filter(Boolean);
}
export async function recover(worker) {
  const it = (await listMine()).find((x) => x.worker === worker);
  if (!it) throw new Stop('找不到這個網站。');
  const siteUrl = process.env.KIT_SITE_URL ?? `https://${worker}.${(await subdomain()) || '?'}.workers.dev`;
  const page = await fetch(siteUrl)
    .then((r) => r.text())
    .catch(() => '');
  const site = loadJsonText(page.match(/<script[^>]*id="site"[^>]*>([\s\S]*?)<\/script>/)?.[1]);
  if (!site) throw new Stop('網站現在打不開，請稍後再試一次。');
  const id = /^[a-f0-9]{10}$/.test(site.icon) ? site.icon : '';
  if (id) {
    mkdirSync(join(MINE, 'icons'), { recursive: true });
    for (const k of Object.keys(ICONS)) {
      const r = await fetch(`${siteUrl}/${k}-${id}.png`);
      if (!r.ok) throw new Stop('網站現在打不開，請稍後再試一次。');
      writeFileSync(join(MINE, 'icons', `${k}-${id}.png`), Buffer.from(await r.arrayBuffer()));
    }
  }
  const me = await fetch(siteUrl + '/api/auth/config')
    .then((r) => r.json())
    .catch(() => ({}));
  save({
    name: site.name,
    en: site.en,
    theme: site.theme,
    icon: id,
    footer: { ...DEFAULTS.footer, ...site.footer, show: !!site.footer },
    credit: site.credit !== false,
    worker,
    siteUrl,
    login: me.google ? 'google' : 'key',
    look: true,
    started: true,
    deployed: 'old',
  });
}
const loadJsonText = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

/* ---------- 給使用者留的資料 ---------- */

function note() {
  writeFileSync(
    P('我的網站資訊.txt'),
    [
      `網站名稱：${settings.name}`,
      `學員用的網址：${settings.siteUrl}`,
      `講師登入：${settings.siteUrl}/host`,
      `使用說明：${settings.siteUrl}/help`,
      `登入方式：${settings.login === 'google' ? 'Google 帳號' : settings.login ? '通行碼（這裡不會記，請自己收好）' : '還沒設定'}`,
      `Cloudflare 上的名稱：${settings.worker}`,
      '',
      '要改名字、顏色、通行碼，或更新到新版：再雙擊一次「開始安裝」。',
      '',
    ].join('\r\n'),
  );
}
export const status = () => ({
  settings,
  built: KIT.built,
  update: !!settings.siteUrl && settings.deployed !== KIT.built,
  old: findOld(),
  back: settings.siteUrl ? backUrls() : [],
  folder: ROOT,
});
