/**
 * Worker：API 與閘道（規格第 4、7 節）。
 *
 * 講師（Google 登入 + 白名單，session cookie）
 *   GET  /api/auth/login · /api/auth/callback · POST /api/auth/logout · POST /api/auth/dev（只在本機）
 *   POST /api/auth/key   通行碼登入（沒有設定 Google 的網站）
 *   POST /api/auth/loadtest（壓測專用，需 x-loadtest-key）
 *   POST /api/auth/demo   體驗入口：免登入的示範講師＋示範場次（擁有者可在管理頁關閉）
 *   GET  /api/me
 *   GET/POST/DELETE /api/admin/allow   白名單管理（擁有者）；DELETE 帶 purge 連同講師資料一起刪
 *   GET/POST /api/admin/demo           體驗入口開關與清除體驗資料（擁有者）
 *   GET/POST /api/admin/storage · GET /api/admin/drive/connect   儲存空間、連接 Google 雲端硬碟（擁有者）
 *   GET/POST /api/sessions · PATCH/DELETE /api/sessions/:id
 *   POST /api/sessions/:id/duplicate · /ticket · /stage · /code
 *   GET  /api/sessions/:id/export.csv · /export.xlsx · /export/:aid.csv · /export.json · /report.json
 *   POST /api/sessions/:id/files?aid=   上傳白板圖片 · POST /api/sessions/:id/resfile?name=  課程資料檔案
 *   POST /api/sessions/:id/template     把議程存成範本 · GET /api/templates · DELETE /api/templates/:id
 *   POST /api/sessions/:id/invite       共同講師邀請連結（擁有者）· GET/DELETE /api/sessions/:id/cohosts
 *   GET  /api/invite-info?token= · POST /api/invite/accept
 * 學員
 *   GET  /api/join-info?code=   POST /api/join   POST /api/upload?aid=（開放時上傳圖片）
 *   GET  /api/review?code=   課後複習頁（研習結束後，不必登入）
 * 檔案
 *   GET  /f/:sid/:fid   白板圖片（id 夠長、猜不到，學員與舞台不需登入）
 *   GET  /d/:sid/:fid   課程資料的檔案（學員看得到的才給）
 * 連線
 *   GET  /ws?token=   驗證憑證後把 WebSocket 轉給該場次的 Durable Object
 * 其餘路徑交給靜態資源（前端單頁應用）。
 */
import {
  AllowEntry,
  CreateSessionReq,
  DEMO_MAX_SESSIONS,
  DEMO_MAX_TEACHERS,
  DEMO_TTL_HOURS,
  DemoUpdateReq,
  DriveUpdateReq,
  DeleteSessionReq,
  JoinReq,
  RemoveAllowReq,
  MAX_IMAGE_BYTES,
  SaveTemplateReq,
  UpdateSessionReq,
  isJoinCode,
  normalizeAgenda,
  normalizeJoinCode,
  randomAlias,
  type InviteInfo,
  type JoinInfo,
  type Me,
  MAX_RES_FILE_BYTES,
  type IdentityMode,
  type ThemeId,
} from '@irs/shared';
import { defaultConfigFor, demoSession } from '@irs/shared/en';
import {
  clearSession,
  clearStateCookie,
  driveCallback,
  finishDrive,
  finishLogin,
  googleConfigured,
  KEY_USER,
  keyMode,
  keyPrint,
  maybeRefresh,
  readSession,
  sessionCookie,
  startDrive,
  startLogin,
  type TeacherSession,
} from './auth';
import { DriveError, readFile } from './drive';
import type { Env } from './env';
import { RateLimiter } from './ratelimit';
import { randomId, sign, signToken, verify, verifyToken } from './token';

export { RoomDO } from './room';
export { DirectoryDO } from './directory';

const DAY = 24 * 60 * 60 * 1000;
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const redirect = (to: string, headers: Record<string, string> = {}) =>
  new Response(null, { status: 302, headers: { location: to, ...headers } });

const dir = (env: Env) => env.DIRECTORY.get(env.DIRECTORY.idFromName('dir'));
const room = (env: Env, sid: string) => env.ROOM.get(env.ROOM.idFromName(sid));

/**
 * 猜加入碼限流：同一個 IP 每分鐘最多輸錯 20 次（只算錯的；整班共用學校網路也不受影響）。
 * 只在這個 Worker 實例的記憶體中，足以擋掉單純的暴力猜碼。
 */
const guessLimiter = new RateLimiter(20, 60_000);
const ip = (req: Request) => req.headers.get('cf-connecting-ip') ?? 'local';
/** 體驗入口：同一個 IP 每小時最多開 5 個示範帳號，全站每天最多 300 個（記在目錄，所有 Worker 共用） */
const DEMO_PER_IP_HOUR = 5;
const DEMO_PER_DAY = 300;
/** 通行碼：同一個 IP 每小時最多輸錯 20 次（整間學校可能共用一個 IP，不能太少） */
const KEY_MISSES_PER_HOUR = 20;
const DEMO_TTL = DEMO_TTL_HOURS * 60 * 60 * 1000;
const isDemo = (sub: string) => sub.startsWith('demo:');

async function readJson(req: Request): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 64 * 1024) return null;
  return req.json().catch(() => null);
}

/** 同源檢查：會改資料的請求必須來自自己的網站（防跨站請求偽造） */
function sameOrigin(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const origin = req.headers.get('origin');
  return !origin || origin === new URL(req.url).origin;
}

/** 共同講師邀請：簽章過的 { 場次, 金鑰 }，擁有者換金鑰後舊連結失效 */
interface InviteClaims {
  kind: 'invite';
  r: string;
  k: string;
  exp: number;
}
async function readInvite(env: Env, token: string | undefined | null): Promise<InviteClaims | null> {
  if (!token) return null;
  const c = await verify<InviteClaims>(token, env.TOKEN_SECRET);
  if (!c || c.kind !== 'invite' || typeof c.r !== 'string') return null;
  return (await dir(env).checkInviteKey(c.r, c.k)) ? c : null;
}

/** 讀上傳的圖片（限制大小） */
async function readImage(req: Request): Promise<ArrayBuffer | null> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_IMAGE_BYTES) return null;
  const buf = await req.arrayBuffer().catch(() => null);
  return buf && buf.byteLength <= MAX_IMAGE_BYTES && buf.byteLength > 0 ? buf : null;
}

/**
 * 檔案內容：在 Cloudflare 的直接用；搬到硬碟的由這裡代讀（硬碟檔案不公開）。
 * 讀過的放進邊緣快取，全班一起打開時不會每個人都去問 Google。
 */
async function fileBody(
  env: Env,
  url: URL,
  f: { data: BodyInit } | { drive: string },
  ctx?: ExecutionContext,
): Promise<BodyInit | null> {
  if ('data' in f) return f.data;
  const edge = typeof caches !== 'undefined' ? caches.default : null;
  const key = `${url.origin}/d/drive/${f.drive}`;
  const hit = await edge?.match(key).catch(() => undefined);
  if (hit) return hit.body;
  let bad: string | undefined;
  for (let i = 0; i < 2; i++) {
    const token = await dir(env).driveToken(bad);
    if (!token) return null;
    try {
      const res = new Response((await readFile(env, token, f.drive)).body, {
        headers: { 'cache-control': 'public, max-age=86400' },
      });
      if (edge) ctx?.waitUntil(edge.put(key, res.clone()).catch(() => {}));
      return res.body;
    } catch (e) {
      if (!(e instanceof DriveError) || e.code !== 'auth') return null;
      bad = token;
    }
  }
  return null;
}
const fileUnavailable = () =>
  new Response('暫時讀不到這個檔案，請稍後再試', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });

const uploadError = (e: string) =>
  json({ error: e }, e === 'forbidden' ? 403 : e === 'not_found' ? 404 : e === 'too_large' ? 413 : 400);

function contentDisposition(filename: string) {
  const safe = filename.replace(/[\\/:*?"<>|\r\n]/g, '_');
  return `attachment; filename="export.csv"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

/**
 * 簽章用的密鑰：有設定 TOKEN_SECRET 就用它；沒設定就由目錄自動產生一把並永久保存，
 * 講師不必自己想一串亂碼。
 */
let cachedSecret: string | null = null;
async function withSecret(env: Env): Promise<Env> {
  if (env.TOKEN_SECRET) return env;
  cachedSecret ??= await env.DIRECTORY.get(env.DIRECTORY.idFromName('dir')).tokenSecret();
  return { ...env, TOKEN_SECRET: cachedSecret };
}

export default {
  async fetch(req: Request, rawEnv: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === '/api/health') return json({ ok: true, service: 'brainhole', time: Date.now() });
      const env = await withSecret(rawEnv);
      if (path.startsWith('/api/') && !sameOrigin(req)) return json({ error: 'bad_origin' }, 403);

      /* ---------- 白板圖片 ---------- */
      const fm = path.match(/^\/f\/(s[A-Za-z0-9]{8,20})\/([A-Za-z0-9_-]{16,32})$/);
      if (fm && req.method === 'GET') {
        // 圖片不會變：先看 Cloudflare 邊緣快取，省下房間讀取（作品牆一張圖會被全班看）
        const edge = typeof caches !== 'undefined' ? caches.default : null;
        const hit = await edge?.match(req).catch(() => undefined);
        if (hit) return hit;
        const f = await room(env, fm[1]!).getFile(fm[2]!);
        if (!f) return new Response('not found', { status: 404 });
        const body = await fileBody(env, url, f, ctx);
        if (!body) return fileUnavailable();
        const res = new Response(body, {
          headers: {
            'content-type': f.mime,
            'cache-control': 'public, max-age=31536000, immutable',
            'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'",
          },
        });
        if (edge) ctx?.waitUntil(edge.put(req, res.clone()).catch(() => {}));
        return res;
      }

      /* ---------- 課程資料的檔案（學員看得到的才給；id 夠長、猜不到） ---------- */
      const dm = path.match(/^\/d\/(s[A-Za-z0-9]{8,20})\/([A-Za-z0-9_-]{16,32})$/);
      if (dm && req.method === 'GET') {
        const f = await room(env, dm[1]!).getResFile(dm[2]!);
        if (!f) return new Response('not found', { status: 404 });
        // PDF 與圖片直接在瀏覽器打開；Office 檔下載
        const inline = f.mime === 'application/pdf' || f.mime.startsWith('image/');
        const headers: Record<string, string> = {
          'content-type': f.mime,
          'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="file"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
          'cache-control': 'private, max-age=300',
          'x-content-type-options': 'nosniff',
        };
        // 圖片鎖死；PDF 不加（瀏覽器內建的 PDF 檢視器會被擋）
        if (f.mime.startsWith('image/')) headers['content-security-policy'] = "default-src 'none'";
        const body = await fileBody(env, url, f, ctx);
        return body ? new Response(body, { headers }) : fileUnavailable();
      }

      /* ---------- 上傳白板圖片（講師；學員要講師開放） ---------- */
      if (path === '/api/upload' && req.method === 'POST') {
        const auth = req.headers.get('authorization') ?? '';
        const claims = await verifyToken(auth.replace(/^Bearer\s+/i, ''), env.TOKEN_SECRET);
        // 講師用連線票券、學員用參與者憑證
        if (!claims || (claims.role !== 'participant' && claims.role !== 'host'))
          return json({ error: 'unauthorized' }, 401);
        const aid = url.searchParams.get('aid') ?? '';
        const buf = await readImage(req);
        if (!buf) return json({ error: 'too_large' }, 413);
        const r = await room(env, claims.r).putFile(aid, claims.p, claims.role, buf);
        if (!r.ok) return uploadError(r.error);
        return json({ id: r.id, url: `/f/${claims.r}/${r.id}` });
      }

      /* ---------- 共同講師邀請（登入前也能看到是哪個場次） ---------- */
      if (path === '/api/invite-info' && req.method === 'GET') {
        const inv = await readInvite(env, url.searchParams.get('token'));
        if (!inv) return json({ error: 'invalid' }, 404);
        const row = await dir(env).getSession(inv.r);
        if (!row) return json({ error: 'invalid' }, 404);
        return json({
          sid: row.id,
          title: row.title,
          owner: await dir(env).teacherName(row.teacherId),
        } satisfies InviteInfo);
      }

      /* ---------- 學員加入 ---------- */
      if (path === '/api/join-info' && req.method === 'GET') {
        const code = normalizeJoinCode(url.searchParams.get('code') ?? '');
        if (guessLimiter.blocked(ip(req))) return json({ error: 'rate_limited' }, 429);
        const found = isJoinCode(code) ? await dir(env).byCode(code) : null;
        const meta = found ? await room(env, found.id).info() : null;
        if (!found || !meta) {
          guessLimiter.allow(ip(req));
          return json({ error: 'not_found' }, 404);
        }
        return json({
          title: meta.title,
          mode: meta.mode,
          theme: meta.theme,
          open: meta.status === 'live' && !meta.locked,
          review: meta.status !== 'live' && (await room(env, found.id).review(null)) !== 'closed',
        } satisfies JoinInfo);
      }

      /* ---------- 課後複習頁（不必登入；帶學員憑證會附上自己的作答） ---------- */
      if (path === '/api/review' && req.method === 'GET') {
        const code = normalizeJoinCode(url.searchParams.get('code') ?? '');
        if (guessLimiter.blocked(ip(req))) return json({ error: 'rate_limited' }, 429);
        const found = isJoinCode(code) ? await dir(env).byCode(code) : null;
        if (!found) {
          guessLimiter.allow(ip(req));
          return json({ error: 'not_found' }, 404);
        }
        const auth = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
        const claims = auth ? await verifyToken(auth, env.TOKEN_SECRET) : null;
        const pid = claims && claims.r === found.id && claims.role === 'participant' ? claims.p : null;
        const out = await room(env, found.id).review(pid);
        if (!out) return json({ error: 'not_found' }, 404);
        if (out === 'closed') return json({ error: 'closed' }, 410);
        return new Response(JSON.stringify(out), {
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }

      if (path === '/api/join' && req.method === 'POST') {
        if (guessLimiter.blocked(ip(req))) return json({ error: 'rate_limited' }, 429);
        const parsed = JoinReq.safeParse(await readJson(req));
        if (!parsed.success) return json({ error: 'bad_request' }, 400);
        const code = normalizeJoinCode(parsed.data.code);
        const found = isJoinCode(code) ? await dir(env).byCode(code) : null;
        if (!found) {
          guessLimiter.allow(ip(req));
          return json({ error: 'not_found' }, 404);
        }
        const r = room(env, found.id);
        const meta = await r.info();
        if (!meta) return json({ error: 'not_found' }, 404);
        // 同一台裝置再加入：沿用原本的身分，不會重複計票
        const prev = parsed.data.token ? await verifyToken(parsed.data.token, env.TOKEN_SECRET) : null;
        const reuse = prev && prev.r === meta.id && prev.role === 'participant';
        if (!reuse) {
          if (meta.status !== 'live') return json({ error: 'ended' }, 410);
          if (meta.locked) return json({ error: 'locked' }, 423);
        }
        let name = reuse ? prev.n : (parsed.data.name ?? '').replace(/\s+/g, ' ').trim();
        if (!reuse && meta.mode === 'named' && !name) return json({ error: 'name_required' }, 400);
        if (meta.mode === 'anonymous' && !reuse) name = randomAlias(undefined, parsed.data.lang);
        const pid = reuse ? prev.p : 'p-' + randomId(9);
        const reg = await r.register(pid, name);
        if (!reg.ok) return json({ error: reg.full ? 'full' : 'blocked' }, 403);
        if (!reuse) void dir(env).updateSession(meta.id, { participants: reg.count });
        const token = await signToken(
          { r: meta.id, p: pid, role: 'participant', n: name, exp: Date.now() + 37 * DAY },
          env.TOKEN_SECRET,
        );
        return json({ token, pid, name, sid: meta.id });
      }

      /* ---------- WebSocket ---------- */
      if (path === '/ws') {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected_websocket' }, 426);
        const claims = await verifyToken(url.searchParams.get('token') ?? '', env.TOKEN_SECRET);
        if (!claims || !['host', 'stage', 'participant'].includes(claims.role))
          return json({ error: 'unauthorized' }, 401);
        const headers = new Headers(req.headers);
        headers.set('X-IRS-Pid', claims.p);
        headers.set('X-IRS-Role', claims.role);
        headers.set('X-IRS-Name', encodeURIComponent(claims.n));
        if (claims.k) headers.set('X-IRS-Key', claims.k);
        return room(env, claims.r).fetch(new Request(req.url, { headers }));
      }

      /* ---------- 講師登入 ---------- */
      if (path === '/api/auth/login') {
        if (!googleConfigured(env)) return redirect('/host?error=not_configured');
        return startLogin(req, env, url.searchParams.get('invite') ?? undefined);
      }
      if (path === '/api/auth/callback') {
        if (!googleConfigured(env)) return redirect('/host?error=not_configured');
        const clear = clearStateCookie(req);
        const owner = await driveCallback(req, env);
        if (owner) {
          // 連接硬碟：回來的人必須仍是登入中的同一位擁有者
          const s = await readSession(req, env);
          let result = 'failed';
          if (s && s.email === owner && (await dir(env).isAdmin(owner))) {
            const t = await finishDrive(req, env);
            result = t.ok ? await dir(env).driveConnect(t.refresh, t.access, t.email) : t.reason;
          }
          return redirect('/admin?drive=' + result, { 'set-cookie': clear });
        }
        const r = await finishLogin(req, env);
        if (!r.ok) return redirect('/host?error=login_failed', { 'set-cookie': clear });
        const inv = await readInvite(env, r.invite);
        if (!inv && !(await canLogin(env, r.user.email, r.user.sub)))
          return redirect('/host?error=not_allowed&email=' + encodeURIComponent(r.user.email), {
            'set-cookie': clear,
          });
        await dir(env).upsertTeacher({ id: r.user.sub, email: r.user.email, name: r.user.name });
        if (await dir(env).isAdmin(r.user.email)) await dir(env).adoptKeyData(r.user.sub);
        const to = inv ? await acceptInvite(env, inv, r.user) : '/host';
        const res = redirect(to);
        res.headers.append('set-cookie', clear);
        res.headers.append('set-cookie', await sessionCookie(req, env, r.user));
        return res;
      }
      if (path === '/api/auth/key' && req.method === 'POST') {
        // 通行碼登入：沒有設定 Google 的網站才有
        if (!keyMode(env)) return json({ error: 'not_found' }, 404);
        const who = await sha256Hex('key:' + ip(req));
        if (await dir(env).keyBlocked(who, KEY_MISSES_PER_HOUR)) return json({ error: 'rate_limited' }, 429);
        const body = (await readJson(req)) as { key?: unknown } | null;
        if (!(await sameSecret(String(body?.key ?? ''), env.TEACHER_KEY!))) {
          await dir(env).keyMiss(who);
          return json({ error: 'bad_key' }, 403);
        }
        await dir(env).upsertTeacher({ id: KEY_USER.sub, email: KEY_USER.email, name: KEY_USER.name });
        return json({ ok: true }, 200, {
          'set-cookie': await sessionCookie(req, env, { ...KEY_USER, k: await keyPrint(env) }),
        });
      }
      if (path === '/api/auth/dev' && req.method === 'POST') {
        if (env.DEV_LOGIN !== '1') return json({ error: 'not_found' }, 404);
        const body = (await readJson(req)) as { email?: string; invite?: string } | null;
        const email = String(body?.email ?? '')
          .trim()
          .toLowerCase();
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) return json({ error: 'bad_request' }, 400);
        const user = { sub: 'dev:' + email, email, name: email.split('@')[0]! };
        const inv = await readInvite(env, body?.invite);
        if (!inv && !(await canLogin(env, email, user.sub))) return json({ error: 'not_allowed' }, 403);
        await dir(env).upsertTeacher({ id: user.sub, email, name: user.name });
        if (await dir(env).isAdmin(email)) await dir(env).adoptKeyData(user.sub);
        const to = inv ? await acceptInvite(env, inv, user) : '/host';
        return json({ ok: true, to }, 200, { 'set-cookie': await sessionCookie(req, env, user) });
      }
      if (path === '/api/auth/loadtest' && req.method === 'POST') {
        // 壓測專用：只有帶著正確金鑰（由部署流程從 Cloudflare 金鑰推導）才能登入固定的壓測帳號
        if (
          !env.LOADTEST_KEY ||
          !(await sameSecret(req.headers.get('x-loadtest-key') ?? '', env.LOADTEST_KEY))
        )
          return json({ error: 'not_found' }, 404);
        await dir(env).upsertTeacher({
          id: LOADTEST_USER.sub,
          email: LOADTEST_USER.email,
          name: LOADTEST_USER.name,
        });
        return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(req, env, LOADTEST_USER) });
      }
      if (path === '/api/auth/demo' && req.method === 'POST') return demoLogin(req, env);
      if (path === '/api/auth/logout' && req.method === 'POST')
        return json({ ok: true }, 200, { 'set-cookie': clearSession(req) });
      if (path === '/api/auth/config') {
        // signedIn：已登入的正式講師名字（體驗入口頁用來先提醒，不用另外呼叫 /api/me 而在主控台留下 401）
        const cur = await readSession(req, env);
        return json({
          google: googleConfigured(env),
          key: keyMode(env),
          dev: env.DEV_LOGIN === '1',
          trial: await dir(env).demoEnabled(),
          ...(cur && !isDemo(cur.sub) ? { signedIn: cur.name || cur.email } : {}),
        });
      }

      if (path.startsWith('/api/')) {
        const s = await readSession(req, env);
        if (!s) return json({ error: 'unauthorized' }, 401);
        // 白名單被移除（且不是任何場次的共同講師）後立即失效
        if (!(await canLogin(env, s.email, s.sub)))
          return json({ error: 'not_allowed' }, 403, { 'set-cookie': clearSession(req) });
        const res = await teacherApi(req, env, url, s);
        const refreshed = await maybeRefresh(req, env, s);
        if (refreshed) res.headers.append('set-cookie', refreshed);
        return res;
      }

      return env.ASSETS.fetch(req);
    } catch (err) {
      console.error(err);
      return json({ error: 'internal' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

/** 白名單內，或已是某個場次的共同講師 */
/** 壓測帳號：不在白名單，只在設定了 LOADTEST_KEY 時有效 */
const LOADTEST_USER = { sub: 'loadtest', email: 'loadtest@irs.invalid', name: '壓測機器人' };

/** SHA-256 十六進位（只存 IP 的雜湊，不存 IP 本身） */
async function sha256Hex(v: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  return [...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 固定時間比對兩個字串（先各自雜湊，長度不同也不會提早結束） */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const h = async (v: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = a.length === 0 ? 1 : 0;
  for (let i = 0; i < x.length; i++) d |= x[i]! ^ y[i]!;
  return d === 0;
}

/** 能不能開新場次：白名單內的講師，或（有設定金鑰時的）壓測帳號；示範講師有場次上限 */
async function canCreate(env: Env, s: TeacherSession): Promise<boolean> {
  if (s.sub === LOADTEST_USER.sub) return Boolean(env.LOADTEST_KEY);
  if (isDemo(s.sub)) return (await dir(env).countSessions(s.sub)) < DEMO_MAX_SESSIONS;
  return dir(env).isAllowed(s.email);
}

async function canLogin(env: Env, email: string, sub: string): Promise<boolean> {
  if (sub === LOADTEST_USER.sub) return Boolean(env.LOADTEST_KEY);
  if (isDemo(sub)) return dir(env).demoAlive(sub, DEMO_TTL);
  const d = dir(env);
  return (await d.isAllowed(email)) || (await d.isCohostAnywhere(sub));
}

/** 建立場次：索引、房間與（可選的）議程 */
async function newSession(
  env: Env,
  teacherId: string,
  o: { title: string; mode: IdentityMode; theme: ThemeId; agenda?: unknown[] | null; lang: 'zh' | 'en' },
): Promise<{ id: string; code: string }> {
  const id = 's' + randomId(9).replace(/[-_]/g, 'x');
  const code = await dir(env).createSession({ id, teacherId, title: o.title, mode: o.mode });
  const nr = room(env, id);
  await nr.init({ id, code, title: o.title, mode: o.mode, theme: o.theme, ownerId: teacherId });
  if (o.agenda) await nr.importAgenda(normalizeAgenda(o.agenda, (ty) => defaultConfigFor(ty, o.lang)));
  return { id, code };
}

/** 刪除過期（或全部）體驗資料，連同房間 */
async function purgeDemo(env: Env, all = false) {
  const ids = await dir(env).purgeDemo(all ? 0 : DEMO_TTL);
  await Promise.all(ids.map((id) => room(env, id).destroy()));
}

/**
 * 體驗入口：免登入，給一個獨立的示範講師帳號＋準備好的示範場次。
 * 每位訪客各自一個帳號（看不到別人的場次），24 小時後連同資料自動刪除；
 * 不能邀請共同講師、最多 3 場；同一 IP 每小時最多 5 個、全站每天 300 個、同時最多 200 位。
 */
async function demoLogin(req: Request, env: Env): Promise<Response> {
  const d = dir(env);
  if (!(await d.demoEnabled())) return json({ error: 'demo_off' }, 404);
  const body = (await readJson(req)) as { lang?: string; force?: boolean } | null;
  const lang = body?.lang === 'en' ? 'en' : 'zh';
  // 已經在體驗中：回到自己最近的場次
  const cur = await readSession(req, env);
  if (cur && isDemo(cur.sub) && (await d.demoAlive(cur.sub, DEMO_TTL))) {
    const list = await d.listSessions(cur.sub);
    return json({ ok: true, to: list[0] ? `/host/${list[0].id}` : '/host' });
  }
  // 正式講師已登入：不要默默換成示範帳號，要對方確認（force）才登出改用體驗
  if (cur && !isDemo(cur.sub) && !body?.force && (await canLogin(env, cur.email, cur.sub)))
    return json({ error: 'logged_in', name: cur.name }, 409);
  await purgeDemo(env);
  if ((await d.demoStats()).teachers >= DEMO_MAX_TEACHERS) return json({ error: 'busy' }, 503);
  const ipHash = await sha256Hex('demo:' + ip(req));
  const over = await d.demoHit(ipHash, DEMO_PER_IP_HOUR, DEMO_PER_DAY);
  if (over === 'ip') return json({ error: 'rate_limited' }, 429);
  if (over === 'day') return json({ error: 'busy' }, 503);
  if (!(await d.demoSpend(20))) return json({ error: 'busy' }, 503);
  const sub = 'demo:' + randomId(9);
  const user = {
    sub,
    email: `${sub
      .slice(5)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, 'x')}@demo.invalid`,
    name: lang === 'en' ? 'Demo host' : '體驗講師',
  };
  await d.upsertTeacher({ id: user.sub, email: user.email, name: user.name });
  const demo = demoSession(lang);
  const { id } = await newSession(env, sub, {
    title: demo.title,
    mode: 'anonymous',
    theme: 'coral',
    agenda: demo.agenda,
    lang,
  });
  return json({ ok: true, to: `/host/${id}` }, 200, { 'set-cookie': await sessionCookie(req, env, user) });
}

/** 接受共同講師邀請，回傳要導向的頁面 */
async function acceptInvite(
  env: Env,
  inv: InviteClaims,
  user: { sub: string; email: string; name: string },
): Promise<string> {
  const d = dir(env);
  const role = await d.access(inv.r, user.sub);
  if (!role) await d.addCohost(inv.r, { id: user.sub, email: user.email, name: user.name });
  return `/host/${inv.r}`;
}

/* ================= 講師 API（已登入、在白名單內或是共同講師） ================= */

async function teacherApi(req: Request, env: Env, url: URL, s: TeacherSession): Promise<Response> {
  /** 講師介面語言（?lang=en）：內建範本、Excel 標題、複製場次的名稱 */
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh';
  const path = url.pathname;
  const m = req.method;
  const d = dir(env);
  // 體驗帳號改資料：算進每天的總寫入次數（連線票券不寫入，不算）
  if (isDemo(s.sub) && m !== 'GET' && !path.endsWith('/ticket')) {
    const cost = path === '/api/sessions' || path.endsWith('/duplicate') ? 20 : 3;
    if (!(await d.demoSpend(cost))) return json({ error: 'busy' }, 503);
  }

  if (path === '/api/me') {
    if (m === 'GET')
      return json({
        id: s.sub,
        email: s.email,
        name: s.name,
        admin: await d.isAdmin(s.email),
        canCreate: isDemo(s.sub) || (await canCreate(env, s)),
        demo: isDemo(s.sub),
        key: s.sub === KEY_USER.sub,
      } satisfies Me);
  }

  if (path === '/api/admin/demo') {
    if (!(await d.isAdmin(s.email))) return json({ error: 'forbidden' }, 403);
    if (m === 'POST') {
      const p = DemoUpdateReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      if (p.data.enabled != null) await d.setDemo(p.data.enabled);
      if (p.data.purge) await purgeDemo(env, true);
    } else if (m === 'GET') await purgeDemo(env);
    else return json({ error: 'method' }, 405);
    return json(await d.demoStats());
  }

  if (path === '/api/admin/storage' || path === '/api/admin/drive/connect') {
    if (!(await d.isAdmin(s.email))) return json({ error: 'forbidden' }, 403);
    if (path.endsWith('/connect')) {
      if (m !== 'GET') return json({ error: 'method' }, 405);
      return googleConfigured(env) ? startDrive(req, env, s.email) : redirect('/admin?drive=failed');
    }
    if (m === 'POST') {
      const p = DriveUpdateReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      await d.driveUpdate(p.data);
    } else if (m !== 'GET') return json({ error: 'method' }, 405);
    return json(await d.storageStatus());
  }

  if (path === '/api/admin/allow') {
    if (!(await d.isAdmin(s.email))) return json({ error: 'forbidden' }, 403);
    if (m === 'GET') return json(AllowEntry.array().parse(await d.listAllow()));
    const body = (await readJson(req)) as { email?: string } | null;
    const email = String(body?.email ?? '')
      .trim()
      .toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120)
      return json({ error: 'bad_email' }, 400);
    if (m === 'POST') await d.addAllow(email, s.email);
    else if (m === 'DELETE') {
      if (RemoveAllowReq.safeParse(body).data?.purge) {
        // 刪除講師與所有資料：擁有者不能刪；所有場次的房間一併清除
        if (await d.isAdmin(email)) return json({ error: 'forbidden' }, 403);
        const ids = await d.purgeTeacherByEmail(email);
        await Promise.all(ids.map((id) => room(env, id).destroy()));
      } else await d.removeAllow(email);
    } else return json({ error: 'method' }, 405);
    return json(await d.listAllow());
  }

  if (path === '/api/sessions') {
    if (m === 'GET') return json(await d.listSessions(s.sub));
    if (m === 'POST') {
      if (!(await canCreate(env, s)))
        return json({ error: isDemo(s.sub) ? 'demo_limit' : 'not_allowed' }, 403);
      const p = CreateSessionReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      const tlang = p.data.lang ?? lang;
      const agenda = p.data.template ? await d.templateAgenda(s.sub, p.data.template, tlang) : null;
      if (p.data.template && !agenda) return json({ error: 'not_found' }, 404);
      return json(
        await newSession(env, s.sub, {
          title: p.data.title,
          mode: p.data.mode,
          theme: p.data.theme,
          agenda,
          lang: tlang,
        }),
      );
    }
  }

  if (path === '/api/templates' && m === 'GET') return json(await d.listTemplates(s.sub, lang));
  const tm = path.match(/^\/api\/templates\/(t[A-Za-z0-9]{8,20})$/);
  if (tm && m === 'DELETE') {
    await d.deleteTemplate(s.sub, tm[1]!);
    return json(await d.listTemplates(s.sub, lang));
  }

  if (path === '/api/invite/accept' && m === 'POST') {
    // 示範講師和正式場次隔開
    if (isDemo(s.sub)) return json({ error: 'forbidden' }, 403);
    const body = (await readJson(req)) as { token?: string } | null;
    const inv = await readInvite(env, body?.token);
    if (!inv) return json({ error: 'invalid' }, 404);
    return json({ to: await acceptInvite(env, inv, s) });
  }

  const sm = path.match(/^\/api\/sessions\/(s[A-Za-z0-9]{8,20})(\/.*)?$/);
  if (!sm) return json({ error: 'not_found' }, 404);
  const sid = sm[1]!;
  const rest = sm[2] ?? '';
  const row = await d.getSession(sid);
  const access = row ? await d.access(sid, s.sub) : null;
  if (!row || !access) return json({ error: 'not_found' }, 404);
  const owner = access === 'owner';
  const r = room(env, sid);

  if (rest === '') {
    if (m === 'GET') {
      const { teacherId, ...pub } = row;
      return json({
        ...pub,
        role: access,
        ...(owner ? {} : { ownerName: await d.teacherName(teacherId) }),
      });
    }
    if (m === 'PATCH') {
      const p = UpdateSessionReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      await d.updateSession(sid, p.data);
      if (p.data.status) await r.setStatus(p.data.status);
      if (p.data.title) await r.setTitle(p.data.title);
      return json(await d.getSession(sid));
    }
    if (m === 'DELETE') {
      // 共同講師不能刪除場次
      if (!owner) return json({ error: 'forbidden' }, 403);
      // 刪除整場需輸入場次名稱確認，並同步清除房間與索引
      const p = DeleteSessionReq.safeParse(await readJson(req));
      if (!p.success || p.data.confirm.trim() !== row.title.trim())
        return json({ error: 'confirm_mismatch' }, 400);
      await r.destroy();
      await d.deleteSession(sid);
      return json({ ok: true });
    }
  }
  if (rest === '/ticket' && m === 'POST') {
    // 講師連線票券：短效，每次連線前重新拿，cookie 失效就連不上
    const token = await signToken(
      {
        r: sid,
        p: 'host-' + s.sub.slice(0, 20),
        role: 'host',
        n: lang === 'en' ? 'Host' : '講師',
        exp: Date.now() + 2 * 60 * 1000,
      },
      env.TOKEN_SECRET,
    );
    return json({ token });
  }
  if (rest === '/stage' && m === 'POST') {
    // 舞台唯讀憑證；reset = true 時重新產生，舊連結立即失效
    const body = (await readJson(req)) as { reset?: boolean } | null;
    const meta = await r.info();
    if (!meta) return json({ error: 'not_found' }, 404);
    const key = body?.reset ? await r.resetStage() : meta.stageKey;
    const token = await signToken(
      {
        r: sid,
        p: 'stage-' + key.slice(0, 6),
        role: 'stage',
        n: '舞台',
        k: key,
        exp: Date.now() + 400 * DAY,
      },
      env.TOKEN_SECRET,
    );
    return json({ token });
  }
  if (rest === '/code' && m === 'POST') {
    const code = await d.newCode(sid);
    await r.setCode(code);
    return json({ code });
  }
  if (rest === '/duplicate' && m === 'POST') {
    if (!(await canCreate(env, s))) return json({ error: isDemo(s.sub) ? 'demo_limit' : 'not_allowed' }, 403);
    const defs = await r.agendaDefs();
    const meta = await r.info();
    const id = 's' + randomId(9).replace(/[-_]/g, 'x');
    const title = (row.title + (lang === 'en' ? ' (copy)' : '（複製）')).slice(0, 80);
    const code = await d.createSession({ id, teacherId: s.sub, title, mode: row.mode });
    const nr = room(env, id);
    await nr.init({ id, code, title, mode: row.mode, theme: meta?.theme ?? 'blue', ownerId: s.sub });
    await nr.importAgenda(defs);
    return json({ id, code });
  }
  if (rest === '/template' && m === 'POST') {
    const p = SaveTemplateReq.safeParse(await readJson(req));
    if (!p.success) return json({ error: 'bad_request' }, 400);
    const defs = await r.agendaDefs();
    if (!defs.length) return json({ error: 'empty' }, 400);
    const id = await d.saveTemplate(s.sub, p.data.name, defs);
    if (!id) return json({ error: 'limit' }, 400);
    return json({ id });
  }
  if (rest === '/report.json' && m === 'GET') {
    const rep = await r.report();
    return rep ? json(rep) : json({ error: 'not_found' }, 404);
  }
  if (rest === '/files' && m === 'POST') {
    const buf = await readImage(req);
    if (!buf) return json({ error: 'too_large' }, 413);
    const out = await r.putFile(url.searchParams.get('aid') ?? '', 'host-' + s.sub.slice(0, 20), 'host', buf);
    if (!out.ok) return uploadError(out.error);
    return json({ id: out.id, url: `/f/${sid}/${out.id}` });
  }
  if (rest === '/resfile' && m === 'POST') {
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > MAX_RES_FILE_BYTES) return json({ error: 'too_large' }, 413);
    const buf = await req.arrayBuffer().catch(() => null);
    if (!buf || !buf.byteLength) return json({ error: 'bad_request' }, 400);
    const out = await r.putResFile(url.searchParams.get('name') ?? 'file', buf);
    if (!out.ok) return uploadError(out.error);
    return json({ id: out.id, mime: out.mime, size: out.size });
  }
  if (rest === '/cohosts') {
    if (m === 'GET') return json(await d.listCohosts(sid));
    if (m === 'DELETE') {
      if (!owner) return json({ error: 'forbidden' }, 403);
      const body = (await readJson(req)) as { id?: string } | null;
      if (body?.id) {
        const id = String(body.id);
        await d.removeCohost(sid, id);
        // 主控台的連線 pid 與 /ticket 一致
        await r.kickHost('host-' + id.slice(0, 20));
      }
      return json(await d.listCohosts(sid));
    }
  }
  if (rest === '/invite' && m === 'POST') {
    // 示範講師不能邀請共同講師（否則任何 Google 帳號都能藉此登入講師端）
    // 用通行碼登入的網站沒有個別帳號，也不能邀請
    if (!owner || isDemo(s.sub) || keyMode(env)) return json({ error: 'forbidden' }, 403);
    const body = (await readJson(req)) as { reset?: boolean } | null;
    const key = await d.inviteKey(sid, !!body?.reset);
    const token = await sign(
      { kind: 'invite', r: sid, k: key, exp: Date.now() + 14 * DAY } satisfies InviteClaims,
      env.TOKEN_SECRET,
    );
    return json({ token, url: `${url.origin}/invite/${token}` });
  }
  if (rest === '/export.json' && m === 'GET') {
    const data = await r.exportJson();
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': contentDisposition(row.title + '.json').replace('export.csv', 'export.json'),
        'cache-control': 'no-store',
      },
    });
  }
  if (rest === '/export.xlsx' && m === 'GET') {
    const out = await r.exportXlsx(lang);
    if (!out) return json({ error: 'not_found' }, 404);
    return new Response(out.data, {
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': contentDisposition(out.filename).replace('export.csv', 'export.xlsx'),
        'cache-control': 'no-store',
      },
    });
  }
  const em = rest.match(/^\/export(?:\/([A-Za-z0-9_-]{1,24}))?\.csv$/);
  if (em && m === 'GET') {
    const out = await r.exportCsv(em[1], lang);
    if (!out) return json({ error: 'not_found' }, 404);
    return new Response(out.csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': contentDisposition(out.filename),
        'cache-control': 'no-store',
      },
    });
  }
  return json({ error: 'not_found' }, 404);
}
