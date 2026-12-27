#!/usr/bin/env node
/**
 * 用真的瀏覽器把安裝精靈從頭走到尾：取名字 → Cloudflare → 網址 → 上線 → 通行碼 → 改樣子 → 換 Google 登入 → 更新 → 換電腦找回。
 * Cloudflare 的帳號 API 用假的，但網站是真的：安裝包產生的檔案直接在本機的 wrangler dev 跑起來。
 * 先跑 node tools/kit/build.mjs。用法：node tools/kit/test.mjs [截圖資料夾]
 */
import { execSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const req = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = req('playwright');
const ROOT = resolve(import.meta.dirname, '../..');
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), 'kit-'));
const KIT = join(TMP, '腦洞安裝包');
cpSync(join(ROOT, 'out', '腦洞安裝包'), KIT, { recursive: true });
mkdirSync(join(TMP, 'tools'));
const SITE_PORT = 8799;
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, more = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : ' ' + more}`);
  if (!ok) failed++;
};

/* ---------- 假的 Cloudflare：帳號 API、wrangler 指令；網站本身是真的 ---------- */
const cloud = { loggedIn: false, subdomain: '', secrets: {}, scripts: {}, dev: null };
async function stopDev() {
  if (!cloud.dev) return;
  const p = cloud.dev;
  cloud.dev = null;
  await new Promise((r) => {
    p.on('exit', r);
    try {
      process.kill(-p.pid, 'SIGTERM');
    } catch {
      r();
    }
  });
}
async function startDev(cwd) {
  await stopDev();
  const vars = Object.entries(cloud.secrets).map(([k, v]) => `${k}=${JSON.stringify(v)}`);
  writeFileSync(join(cwd, '.dev.vars'), vars.join('\n') + '\n');
  cloud.cwd = cwd;
  cloud.dev = spawn(
    process.execPath,
    [
      join(ROOT, 'apps/edge/node_modules/wrangler/bin/wrangler.js'),
      ...['dev', '--port', String(SITE_PORT), '--ip', '127.0.0.1', '--persist-to', join(TMP, 'data')],
    ],
    { cwd, detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } },
  );
  let log = '';
  cloud.dev.stdout.on('data', (d) => (log += d));
  cloud.dev.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) {
    if (
      await fetch(SITE + '/api/health').then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await sleep(250);
  }
  throw new Error('網站沒有跑起來\n' + log.slice(-3000));
}
const api = createServer(async (rq, rs) => {
  let body = '';
  for await (const c of rq) body += c;
  const send = (x, status = 200) => {
    rs.writeHead(status, { 'content-type': 'application/json' });
    rs.end(JSON.stringify(x));
  };
  const path = rq.url.replace('/accounts/acc1', '');
  try {
    if (path === '/google') return send({ error: 'invalid_grant' }, 400);
    if (path === '/wrangler') {
      const { args, cwd, input } = JSON.parse(body);
      if (args[0] === 'login') cloud.loggedIn = true;
      if (args[0] === 'logout') cloud.loggedIn = false;
      if (args[0] === 'whoami')
        return send({
          out: JSON.stringify({
            loggedIn: cloud.loggedIn,
            accounts: cloud.loggedIn ? [{ id: 'acc1', name: 'Test' }] : [],
          }),
        });
      if (args[0] === 'auth') return send({ out: JSON.stringify({ token: 't' }) });
      if (args[0] === 'deploy') {
        const c = JSON.parse(readFileSync(join(cwd, 'wrangler.json'), 'utf8'));
        cloud.scripts[c.name] = c;
        await startDev(cwd);
        return send({ out: 'Deployed ' + SITE });
      }
      if (args[0] === 'secret') {
        for (const [k, v] of Object.entries(JSON.parse(input))) {
          if (v === null) delete cloud.secrets[k];
          else cloud.secrets[k] = v;
        }
        await startDev(cloud.cwd);
      }
      return send({ out: 'ok' });
    }
    if (path === '/workers/scripts')
      return send({
        success: true,
        result: ['other-site', ...Object.keys(cloud.scripts)].map((id) => ({ id })),
      });
    const s = path.match(/^\/workers\/scripts\/(.+)\/settings$/);
    if (s) {
      const v = cloud.scripts[s[1]]?.vars ?? {};
      return send({
        success: true,
        result: { bindings: Object.entries(v).map(([name, text]) => ({ type: 'plain_text', name, text })) },
      });
    }
    if (path === '/workers/subdomain' && rq.method === 'PUT') {
      cloud.subdomain = JSON.parse(body).subdomain;
      return send({ success: true, result: { subdomain: cloud.subdomain } });
    }
    if (path === '/workers/subdomain')
      return cloud.subdomain
        ? send({ success: true, result: { subdomain: cloud.subdomain } })
        : send({ success: false, errors: [{ code: 10007 }] });
    if (path === '/workers/subdomains/taken') return send({ success: false, errors: [{ code: 10031 }] });
    send({ success: true, result: {} });
  } catch (e) {
    console.error(e);
    send({ out: String(e), code: 1 }, 500);
  }
});
await new Promise((r) => api.listen(0, '127.0.0.1', r));
const API = `http://127.0.0.1:${api.address().port}`;
const fake = join(TMP, 'wrangler.mjs');
writeFileSync(
  fake,
  `let input='';const args=process.argv.slice(2);if(args[0]==='secret')for await(const c of process.stdin)input+=c;
const r=await fetch('${API}/wrangler',{method:'POST',body:JSON.stringify({args,cwd:process.cwd(),input})}).then(r=>r.json());console.log(r.out);process.exit(r.code??0)`,
);

/* ---------- 精靈 ---------- */
let wizard;
async function openWizard(dir) {
  wizard?.kill();
  wizard = spawn(process.execPath, ['setup/setup.mjs'], {
    cwd: dir,
    env: {
      ...process.env,
      KIT_NO_OPEN: '1',
      KIT_HOME: TMP,
      KIT_TOOLS: join(TMP, 'tools'),
      KIT_WRANGLER: fake,
      KIT_CF_API: API,
      KIT_GOOGLE_TOKEN: API + '/google',
      KIT_SITE_URL: SITE,
    },
  });
  let out = '';
  wizard.stderr.on('data', (d) => process.stderr.write(d));
  return new Promise((ok) =>
    wizard.stdout.on('data', (d) => {
      out += d;
      const m = out.match(/http:\/\/127\.0\.0\.1:\d+\/#\w+/);
      if (m) ok(m[0]);
    }),
  );
}
const browser = await chromium.launch();
const errors = [];
async function newPage(o = {}) {
  const p = await (
    await browser.newContext({ viewport: { width: 1200, height: 800 }, colorScheme: 'light', ...o })
  ).newPage();
  p.setDefaultTimeout(15_000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
const p = await newPage();
p.setDefaultTimeout(15_000);
const shot = async (name, pg = p) => SHOTS && pg.screenshot({ path: join(SHOTS, name + '.png') });
/** 新手教學用的截圖：測試用的怪名字和本機網址先換成一般的樣子，拍完換回來 */
const guide = async (name) => {
  if (!SHOTS) return;
  await p.evaluate(() => {
    const nice = 'https://wang-lab.wang-teacher.workers.dev';
    const fix = (t) => t.replace('<b>', '').replace(/http:\/\/127\.0\.0\.1:\d+/, nice);
    const undo = (window.undo = []);
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const old = n.data;
      if (fix(old) === old) continue;
      n.data = fix(old);
      undo.push(() => (n.data = old));
    }
    for (const i of document.querySelectorAll('input')) {
      const old = i.value;
      if (i.type === 'file' || fix(old) === old) continue;
      i.value = fix(old);
      undo.push(() => (i.value = old));
    }
    for (const e of document.querySelectorAll('.err')) {
      e.style.display = 'none';
      undo.push(() => (e.style.display = ''));
    }
    const qr = document.querySelector('.qr');
    if (qr) {
      const q = window.qrcode(0, 'M');
      q.addData(nice);
      q.make();
      qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    }
    document.activeElement?.blur();
  });
  await shot(name);
  await p.evaluate(() => window.undo.forEach((f) => f()));
};
const click = (name, pg = p) => pg.getByRole('button', { name }).first().click();
const h1 = (t, timeout = 15_000) => p.locator('h1', { hasText: t }).waitFor({ timeout });
/** 用通行碼登入，回傳場次數 */
async function site(path, init = {}) {
  return fetch(SITE + path, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
}
const login = async (key) => {
  const r = await site('/api/auth/key', { method: 'POST', body: JSON.stringify({ key }) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
};

try {
  await p.goto(await openWizard(KIT));
  await h1('架一個你自己的腦洞');
  await guide('start');
  await click('開始');
  await p.getByLabel('網站的名字').fill('王老師的研習<b>');
  await p.getByLabel('英文名字').fill('Wang Lab');
  await click('墨水藍');
  await guide('look');
  await p.getByText('網頁最下面放自己的標籤').click();
  await p.getByLabel('要放').check();
  await p.getByLabel('標籤文字').fill('王老師的教學實驗室');
  await click('下一步');
  await h1('準備放網站的地方');
  await click('我已經有帳號');
  await click('打開 Cloudflare 授權頁');
  await h1('決定網址');
  await p.getByLabel('網站代號').fill('other-site');
  await p.getByLabel('你的英文名字或學校簡稱').fill('taken');
  await click('用這個網址');
  await p.locator('.err', { hasText: '為了不蓋掉它' }).waitFor();
  check('不會蓋掉帳號裡原本的網站', true);
  await p.getByLabel('網站代號').fill('wang-lab');
  await click('用這個網址');
  await p.locator('.err', { hasText: '已經有人用了' }).waitFor();
  check('網址被用走時請使用者換一個', true);
  await p.getByLabel('你的英文名字或學校簡稱').fill('wang-teacher');
  await guide('address');
  await click('用這個網址');
  await h1('設定講師通行碼', 60_000);
  const c = cloud.scripts['wang-lab'];
  check('上架設定沒有帶到 irs.winnie.tw', !JSON.stringify(c).includes('winnie') && !c.routes);
  await p.locator('input.key').fill('test-pass-1234');
  await click('抄好了，用這組');
  await h1('完成，可以開場了', 60_000);
  await guide('done');

  // 網站本身
  const home = await newPage();
  await home.goto(SITE);
  await home.getByText('王老師的教學實驗室').waitFor();
  check(
    '網站用自己的名字（特殊符號不會壞掉）',
    (await home.title()) === '王老師的研習<b> Wang Lab',
    await home.title(),
  );
  check(
    '預設顏色是選的墨水藍',
    (await home.evaluate(() => document.documentElement.dataset.theme)) === 'blue',
  );
  check('頁尾有「使用開源專案」', await home.getByText('使用開源專案「腦洞」製作').isVisible());
  const cfg = await (await site('/api/auth/config')).json();
  check('體驗入口預設關閉', cfg.trial === false && cfg.key === true && !cfg.google, JSON.stringify(cfg));
  await shot('site-home', home);
  await home.goto(SITE + '/host');
  await home.getByLabel('通行碼').fill('wrong-pass');
  await home.getByRole('button', { name: '登入', exact: true }).click();
  await home.getByText('通行碼不對').waitFor();
  check('通行碼錯誤會擋下來', true);
  await shot('site-login', home);
  await home.getByLabel('通行碼').fill('test-pass-1234');
  await home.getByRole('button', { name: '登入', exact: true }).click();
  await home.getByPlaceholder('例如：11/28').fill('第一場研習');
  await home.getByRole('button', { name: '建立', exact: true }).click();
  await home.waitForURL(/\/host\/s/);
  await sleep(1500);
  await shot('site-host', home);
  check('通行碼登入後可以建立場次', true);
  const a = await login('test-pass-1234');
  const list = await (await site('/api/sessions', { headers: { cookie: a.cookie } })).json();
  check('共用同一份場次', list.length === 1 && list[0].title === '第一場研習', JSON.stringify(list));
  const j = await site('/api/join', { method: 'POST', body: JSON.stringify({ code: list[0].code }) });
  check('學員用加入碼可以加入', j.ok);
  const inv = await site(`/api/sessions/${list[0].id}/invite`, {
    method: 'POST',
    body: '{}',
    headers: { cookie: a.cookie },
  });
  check('通行碼網站不能產生邀請連結', inv.status === 403);
  await home.goto(SITE + '/admin');
  await home.getByText('這個網站用通行碼登入').waitFor();
  await shot('site-admin', home);

  // 換通行碼：舊登入失效
  await click('其他設定');
  await click('換通行碼');
  await p.locator('input.key').fill('new-pass-5678');
  await click('抄好了，用這組');
  await h1('通行碼換好了', 60_000);
  check('換通行碼後舊的登入失效', (await site('/api/me', { headers: { cookie: a.cookie } })).status === 401);
  check('舊通行碼不能用', (await login('test-pass-1234')).status === 403);
  const b = await login('new-pass-5678');
  check(
    '場次還在',
    (await (await site('/api/sessions', { headers: { cookie: b.cookie } })).json()).length === 1,
  );
  let last = 0;
  for (let i = 0; i < 25; i++) last = (await login('guess-' + i)).status;
  check('一直猜會被擋', last === 429, String(last));

  // 改樣子：自己的圖示
  await click('其他設定');
  await click('改名字、顏色、圖示、頁尾');
  await click('用一兩個字');
  await p.getByLabel('放哪一兩個字').fill('研');
  await p.getByLabel('顯示一行小字').uncheck();
  await click('存好並更新網站');
  await h1('網站更新好了', 60_000);
  await home.goto(SITE);
  await home.getByText('王老師的教學實驗室').waitFor();
  const icons = await home.evaluate(async () => {
    const out = [];
    for (const l of document.querySelectorAll('link[rel*=icon]'))
      out.push((await fetch(l.href)).headers.get('content-type'));
    const m = await (await fetch('/manifest.webmanifest')).json();
    for (const i of m.icons) out.push((await fetch(i.src)).headers.get('content-type'));
    return out;
  });
  check(
    '換過的圖示每一張都抓得到',
    icons.length >= 7 && icons.every((x) => /^image\//.test(x)),
    icons.join(),
  );
  check('「使用開源專案」可以關掉', !(await home.getByText('使用開源專案').isVisible()));
  await shot('site-custom', home);

  // 換 Google 登入
  await click('其他設定');
  await click('改用 Google 帳號登入');
  for (let i = 0; i < 2; i++) await click('做好了，下一頁');
  await h1('填網站網址，然後發布');
  await p.getByText(`${SITE}/privacy`, { exact: true }).waitFor();
  await shot('google-publish');
  await home.goto(`${SITE}/privacy`);
  await home.getByRole('heading', { name: '隱私權說明' }).waitFor();
  check('給 Google 的隱私權網址打得開', true);
  await shot('site-privacy', home);
  for (let i = 0; i < 2; i++) await click('做好了，下一頁');
  const uris = [`${SITE}/api/auth/callback`];
  const json = (redirect_uris) => ({
    name: 'client_secret.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        web: { client_id: '1-a.apps.googleusercontent.com', client_secret: 'x', redirect_uris },
      }),
    ),
  });
  await p.locator('input[type=file]').setInputFiles(json(['https://example.com/x']));
  await p.getByLabel('你的 Gmail').fill('wang@example.com');
  await click('改用 Google 登入');
  await p.locator('.err', { hasText: '少了' }).waitFor();
  check('Google 那邊少填網址會說清楚', true);
  await p.locator('input[type=file]').setInputFiles(json(uris));
  await click('改用 Google 登入');
  await h1('Google 登入設定好了', 60_000);
  const g = await (await site('/api/auth/config')).json();
  check('換成 Google 登入', g.google && !g.key, JSON.stringify(g));
  check(
    'Google 登入後通行碼失效',
    (await login('new-pass-5678')).status === 404 &&
      (await site('/api/me', { headers: { cookie: b.cookie } })).status === 401,
  );
  const go = await fetch(SITE + '/api/auth/login', { redirect: 'manual' });
  check(
    'Google 登入網址用自己的網址',
    new URL(go.headers.get('location')).searchParams.get('redirect_uri') === uris[0],
  );

  // Google 本身在測試裡連不到，改用開發用登入走同一段接手程式
  cloud.secrets.DEV_LOGIN = '1';
  await startDev(cloud.cwd);
  const d = await site('/api/auth/dev', {
    method: 'POST',
    body: JSON.stringify({ email: 'wang@example.com' }),
  });
  const mine = await (
    await site('/api/sessions', { headers: { cookie: d.headers.get('set-cookie').split(';')[0] } })
  ).json();
  check(
    '通行碼時期的場次歸到擁有者的 Google 帳號',
    mine.length === 1 && mine[0].role === 'owner',
    JSON.stringify(mine),
  );
  delete cloud.secrets.DEV_LOGIN;

  // 更新：另一個資料夾的新版會找到舊網站
  const KIT2 = join(TMP, '新版');
  cpSync(join(ROOT, 'out', '腦洞安裝包'), KIT2, { recursive: true });
  const kj = join(KIT2, 'setup', 'kit.json');
  writeFileSync(kj, readFileSync(kj, 'utf8').replace(/"built": "[^"]+"/, '"built": "2099-01-01 00:00"'));
  await p.goto(await openWizard(KIT2));
  await h1('找到你之前裝的「王老師的研習<b>」');
  await click('更新它');
  await h1('有新版，要更新網站嗎？');
  await click('現在更新');
  await h1('網站更新好了', 60_000);
  await home.goto(SITE);
  check(
    '更新後名字和圖示都保留',
    (await home.title()).startsWith('王老師的研習') && /icon-192-[0-9a-f]{10}/.test(await home.content()),
  );

  // 換電腦：從 Cloudflare 找回
  const KIT3 = join(TMP, '換電腦');
  cpSync(join(ROOT, 'out', '腦洞安裝包'), KIT3, { recursive: true });
  writeFileSync(join(TMP, '.brainhole-setup.json'), '{}');
  await p.goto(await openWizard(KIT3));
  await click('我以前裝過');
  await h1('是哪一個網站？');
  const n = await p.locator('.menu button').count();
  check('只列出腦洞網站', n === 1, String(n));
  await p.locator('.menu button').first().click();
  await h1('有新版，要更新網站嗎？');
  const s = JSON.parse(readFileSync(join(KIT3, 'my-site', 'settings.json'), 'utf8'));
  check(
    '讀回名字、顏色、圖示、頁尾',
    s.theme === 'blue' &&
      s.icon.length === 10 &&
      s.footer.badge === '王老師的教學實驗室' &&
      s.credit === false &&
      s.login === 'google',
    JSON.stringify(s),
  );
  check(
    '電腦上沒有存密碼',
    !existsSync(join(KIT, 'my-site', '.dev.vars')) &&
      !/test-pass|new-pass/.test(
        readFileSync(join(KIT, 'my-site', 'settings.json'), 'utf8') +
          readFileSync(join(KIT, '我的網站資訊.txt'), 'utf8'),
      ),
  );
  check('網頁沒有程式錯誤', !errors.length, errors.join('\n'));
} catch (e) {
  failed++;
  console.error(
    '❌',
    e.message.slice(0, 1500),
    '\n畫面：',
    (
      await p
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(0, 800),
  );
  await shot('failed');
} finally {
  wizard?.kill();
  await browser.close();
  await stopDev();
  api.close();
}
console.log(failed ? `${failed} 項沒過` : '全部通過');
process.exit(failed ? 1 : 0);
