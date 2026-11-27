/**
 * Worker：API 與閘道（規格第 4、7 節）。
 *
 * 講師（Google 登入 + 白名單，session cookie）
 *   GET  /api/auth/login · /api/auth/callback · POST /api/auth/logout · POST /api/auth/dev（只在本機）
 *   GET  /api/me · DELETE /api/me（刪除我的帳號與所有資料）
 *   GET/POST/DELETE /api/admin/allow   白名單管理（擁有者）
 *   GET/POST /api/sessions · PATCH/DELETE /api/sessions/:id
 *   POST /api/sessions/:id/duplicate · /ticket · /stage · /code
 *   GET  /api/sessions/:id/export.csv · /export/:aid.csv · /export.json
 * 學員
 *   GET  /api/join-info?code=   POST /api/join
 * 連線
 *   GET  /ws?token=   驗證憑證後把 WebSocket 轉給該場次的 Durable Object
 * 其餘路徑交給靜態資源（前端單頁應用）。
 */
import {
  AllowEntry,
  CreateSessionReq,
  DeleteSessionReq,
  JoinReq,
  UpdateSessionReq,
  isJoinCode,
  normalizeJoinCode,
  randomAlias,
  type JoinInfo,
  type Me,
} from '@irs/shared';
import {
  clearSession,
  clearStateCookie,
  finishLogin,
  googleConfigured,
  maybeRefresh,
  readSession,
  sessionCookie,
  startLogin,
  type TeacherSession,
} from './auth';
import type { Env } from './env';
import { RateLimiter } from './ratelimit';
import { randomId, signToken, verifyToken } from './token';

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

function contentDisposition(filename: string) {
  const safe = filename.replace(/[\\/:*?"<>|\r\n]/g, '_');
  return `attachment; filename="export.csv"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === '/api/health') return json({ ok: true, service: 'brainhole', time: Date.now() });
      if (path.startsWith('/api/') && !sameOrigin(req)) return json({ error: 'bad_origin' }, 403);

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
        } satisfies JoinInfo);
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
        if (meta.mode === 'anonymous' && !reuse) name = randomAlias();
        const pid = reuse ? prev.p : 'p-' + randomId(9);
        const reg = await r.register(pid, name);
        if (!reg.ok) return json({ error: 'blocked' }, 403);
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
        if (!claims) return json({ error: 'unauthorized' }, 401);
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
        return startLogin(req, env);
      }
      if (path === '/api/auth/callback') {
        if (!googleConfigured(env)) return redirect('/host?error=not_configured');
        const r = await finishLogin(req, env);
        const clear = clearStateCookie(req);
        if (!r.ok) return redirect('/host?error=login_failed', { 'set-cookie': clear });
        if (!(await dir(env).isAllowed(r.user.email)))
          return redirect('/host?error=not_allowed&email=' + encodeURIComponent(r.user.email), {
            'set-cookie': clear,
          });
        await dir(env).upsertTeacher({ id: r.user.sub, email: r.user.email, name: r.user.name });
        const res = redirect('/host');
        res.headers.append('set-cookie', clear);
        res.headers.append('set-cookie', await sessionCookie(req, env, r.user));
        return res;
      }
      if (path === '/api/auth/dev' && req.method === 'POST') {
        if (env.DEV_LOGIN !== '1') return json({ error: 'not_found' }, 404);
        const body = (await readJson(req)) as { email?: string } | null;
        const email = String(body?.email ?? '')
          .trim()
          .toLowerCase();
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) return json({ error: 'bad_request' }, 400);
        if (!(await dir(env).isAllowed(email))) return json({ error: 'not_allowed' }, 403);
        const user = { sub: 'dev:' + email, email, name: email.split('@')[0]! };
        await dir(env).upsertTeacher({ id: user.sub, email, name: user.name });
        return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(req, env, user) });
      }
      if (path === '/api/auth/logout' && req.method === 'POST')
        return json({ ok: true }, 200, { 'set-cookie': clearSession(req) });
      if (path === '/api/auth/config')
        return json({ google: googleConfigured(env), dev: env.DEV_LOGIN === '1' });

      if (path.startsWith('/api/')) {
        const s = await readSession(req, env);
        if (!s) return json({ error: 'unauthorized' }, 401);
        // 白名單被移除後立即失效
        if (!(await dir(env).isAllowed(s.email)))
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

/* ================= 講師 API（已登入、在白名單內） ================= */

async function teacherApi(req: Request, env: Env, url: URL, s: TeacherSession): Promise<Response> {
  const path = url.pathname;
  const m = req.method;
  const d = dir(env);

  if (path === '/api/me') {
    if (m === 'GET')
      return json({ id: s.sub, email: s.email, name: s.name, admin: await d.isAdmin(s.email) } satisfies Me);
    if (m === 'DELETE') {
      // 刪除我的帳號與所有資料：所有場次的房間一併清除
      const ids = await d.deleteTeacher(s.sub);
      await Promise.all(ids.map((id) => room(env, id).destroy()));
      return json({ ok: true, deleted: ids.length }, 200, { 'set-cookie': clearSession(req) });
    }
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
    else if (m === 'DELETE') await d.removeAllow(email);
    else return json({ error: 'method' }, 405);
    return json(await d.listAllow());
  }

  if (path === '/api/sessions') {
    if (m === 'GET') return json(await d.listSessions(s.sub));
    if (m === 'POST') {
      const p = CreateSessionReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      const id = 's' + randomId(9).replace(/[-_]/g, 'x');
      const code = await d.createSession({ id, teacherId: s.sub, title: p.data.title, mode: p.data.mode });
      await room(env, id).init({
        id,
        code,
        title: p.data.title,
        mode: p.data.mode,
        theme: p.data.theme,
        ownerId: s.sub,
      });
      return json({ id, code });
    }
  }

  const sm = path.match(/^\/api\/sessions\/(s[A-Za-z0-9]{8,20})(\/.*)?$/);
  if (!sm) return json({ error: 'not_found' }, 404);
  const sid = sm[1]!;
  const rest = sm[2] ?? '';
  const row = await d.getSession(sid);
  if (!row || row.teacherId !== s.sub) return json({ error: 'not_found' }, 404);
  const r = room(env, sid);

  if (rest === '') {
    if (m === 'GET') return json(row);
    if (m === 'PATCH') {
      const p = UpdateSessionReq.safeParse(await readJson(req));
      if (!p.success) return json({ error: 'bad_request' }, 400);
      await d.updateSession(sid, p.data);
      if (p.data.status) await r.setStatus(p.data.status);
      if (p.data.title) await r.setTitle(p.data.title);
      return json(await d.getSession(sid));
    }
    if (m === 'DELETE') {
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
      { r: sid, p: 'host-' + s.sub.slice(0, 20), role: 'host', n: '講師', exp: Date.now() + 2 * 60 * 1000 },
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
    const defs = await r.agendaDefs();
    const meta = await r.info();
    const id = 's' + randomId(9).replace(/[-_]/g, 'x');
    const title = (row.title + '（複製）').slice(0, 80);
    const code = await d.createSession({ id, teacherId: s.sub, title, mode: row.mode });
    const nr = room(env, id);
    await nr.init({ id, code, title, mode: row.mode, theme: meta?.theme ?? 'blue', ownerId: s.sub });
    await nr.importAgenda(defs);
    return json({ id, code });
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
  const em = rest.match(/^\/export(?:\/([A-Za-z0-9_-]{1,24}))?\.csv$/);
  if (em && m === 'GET') {
    const out = await r.exportCsv(em[1]);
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
