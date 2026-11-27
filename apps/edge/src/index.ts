/**
 * Worker：API 與閘道（規格第 4 節）。
 * - POST /api/rooms   建立房間（第 0 階段用 ADMIN_KEY；第 1 階段改 Google 登入）
 * - POST /api/join    用加入碼換參與者憑證
 * - GET  /ws?token=   驗證憑證後把 WebSocket 轉給該場次的 Durable Object
 * 其餘路徑交給靜態資源（前端單頁應用）。
 */
import {
  CreateRoomRes,
  JoinReq,
  isJoinCode,
  normalizeJoinCode,
  randomAlias,
  randomJoinCode,
} from '@irs/shared';
import type { Env } from './env';
import { randomId, signToken, verifyToken } from './token';

export { RoomDO } from './room';

const DAY = 24 * 60 * 60 * 1000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const room = (env: Env, code: string) => env.ROOM.get(env.ROOM.idFromName(code));

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/api/health') return json({ ok: true, service: 'brainhole', time: Date.now() });

      if (url.pathname === '/api/rooms' && req.method === 'POST') {
        const auth = req.headers.get('authorization') ?? '';
        if (!env.ADMIN_KEY || auth !== `Bearer ${env.ADMIN_KEY}`) return json({ error: 'unauthorized' }, 401);
        const body = (await req.json().catch(() => ({}))) as { title?: string };
        const title =
          String(body.title ?? '')
            .trim()
            .slice(0, 80) || '未命名場次';
        // 找一個沒被用過的加入碼
        let code = '';
        for (let i = 0; i < 5; i++) {
          const c = randomJoinCode();
          if (!(await room(env, c).getMeta())) {
            code = c;
            break;
          }
        }
        if (!code) return json({ error: 'try_again' }, 503);
        await room(env, code).init(code, title);
        const exp = Date.now() + 30 * DAY;
        const hostToken = await signToken(
          { r: code, p: 'host-' + randomId(6), role: 'host', n: '講師', exp },
          env.TOKEN_SECRET,
        );
        const stageToken = await signToken(
          { r: code, p: 'stage-' + randomId(6), role: 'stage', n: '舞台', exp },
          env.TOKEN_SECRET,
        );
        return json(CreateRoomRes.parse({ code, hostToken, stageToken }));
      }

      if (url.pathname === '/api/join' && req.method === 'POST') {
        const parsed = JoinReq.safeParse(await req.json().catch(() => null));
        if (!parsed.success) return json({ error: 'bad_request' }, 400);
        const code = normalizeJoinCode(parsed.data.code);
        if (!isJoinCode(code)) return json({ error: 'not_found' }, 404);
        const meta = await room(env, code).getMeta();
        if (!meta) return json({ error: 'not_found' }, 404);
        const pid = 'p-' + randomId(9);
        const name = parsed.data.name || randomAlias();
        const token = await signToken(
          { r: code, p: pid, role: 'participant', n: name, exp: Date.now() + 7 * DAY },
          env.TOKEN_SECRET,
        );
        return json({ token, pid, name, title: meta.title });
      }

      if (url.pathname === '/ws') {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected_websocket' }, 426);
        const claims = await verifyToken(url.searchParams.get('token') ?? '', env.TOKEN_SECRET);
        if (!claims) return json({ error: 'unauthorized' }, 401);
        const headers = new Headers(req.headers);
        headers.set('X-IRS-Pid', claims.p);
        headers.set('X-IRS-Role', claims.role);
        headers.set('X-IRS-Name', encodeURIComponent(claims.n));
        return room(env, claims.r).fetch(new Request(req.url, { headers }));
      }

      if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
      return env.ASSETS.fetch(req);
    } catch (err) {
      console.error(err);
      return json({ error: 'internal' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
