/**
 * 講師登入（規格第 4、7 節）：Google 登入後由 Worker 驗證，再發放自己的 session cookie。
 *
 * 用「授權碼流程」：瀏覽器導向 Google → Google 帶 code 回到 /api/auth/callback →
 * Worker 用 client secret 直接向 Google 換 ID token（伺服器對伺服器，不經過瀏覽器），
 * 所以頁面不必載入 Google 的程式，內容安全政策維持只允許自己的網域。
 */
import type { Env } from './env';
import { DRIVE_SCOPE, consentUrl, exchangeCode } from './drive';
import { randomId, sign, verify } from './token';

export const SESSION_COOKIE = 'irs_s';
const STATE_COOKIE = 'irs_oauth';
const DAY = 24 * 60 * 60 * 1000;
/** 講師 session 7 天，可滑動延長 */
export const SESSION_TTL = 7 * DAY;

export interface TeacherSession {
  /** Google 的不變代碼 sub */
  sub: string;
  email: string;
  name: string;
  exp: number;
  /** 通行碼登入才有：通行碼的指紋，換了通行碼舊的登入就失效 */
  k?: string;
}

/** 通行碼登入的共用講師帳號 */
export const KEY_USER = { sub: 'key:owner', email: 'owner@passcode.invalid', name: '講師' };

export function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function cookie(name: string, value: string, maxAgeSec: number, secure: boolean): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : '',
    `Max-Age=${maxAgeSec}`,
  ]
    .filter(Boolean)
    .join('; ');
}

const isSecure = (req: Request) => new URL(req.url).protocol === 'https:';

export async function readSession(req: Request, env: Env): Promise<TeacherSession | null> {
  const v = getCookie(req, SESSION_COOKIE);
  const s = v ? await verify<TeacherSession>(v, env.TOKEN_SECRET) : null;
  if (s?.sub === KEY_USER.sub && (!keyMode(env) || s.k !== (await keyPrint(env)))) return null;
  return s;
}

/** 用通行碼登入的網站：有通行碼、沒有設定 Google */
export const keyMode = (env: Env) => Boolean(env.TEACHER_KEY) && !googleConfigured(env);

/** 通行碼的指紋（單向，看不出原本的通行碼） */
export async function keyPrint(env: Env): Promise<string> {
  const h = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`passcode:${env.TOKEN_SECRET}:${env.TEACHER_KEY}`),
  );
  return [...new Uint8Array(h).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sessionCookie(req: Request, env: Env, t: Omit<TeacherSession, 'exp'>): Promise<string> {
  const value = await sign({ ...t, exp: Date.now() + SESSION_TTL }, env.TOKEN_SECRET);
  return cookie(SESSION_COOKIE, value, SESSION_TTL / 1000, isSecure(req));
}

/** 滑動延長：剩不到一半時效時換一張新的 */
export async function maybeRefresh(req: Request, env: Env, s: TeacherSession): Promise<string | null> {
  if (s.exp - Date.now() > SESSION_TTL / 2) return null;
  return sessionCookie(req, env, {
    sub: s.sub,
    email: s.email,
    name: s.name,
    ...(s.k ? { k: s.k } : {}),
  });
}

export function clearSession(req: Request): string {
  return cookie(SESSION_COOKIE, '', 0, isSecure(req));
}

export const googleConfigured = (env: Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const redirectUri = (req: Request) => `${new URL(req.url).origin}/api/auth/callback`;

/** 第一步：導向 Google */
export async function startLogin(req: Request, env: Env, invite?: string): Promise<Response> {
  const state = randomId(16);
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID!);
  u.searchParams.set('redirect_uri', redirectUri(req));
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'openid email profile');
  u.searchParams.set('state', state);
  u.searchParams.set('prompt', 'select_account');
  // 共同講師邀請連結：登入完成後自動接受
  const inv = invite && invite.length < 1024 ? invite : undefined;
  const signed = await sign({ s: state, inv, exp: Date.now() + 10 * 60 * 1000 }, env.TOKEN_SECRET);
  return new Response(null, {
    status: 302,
    headers: { location: u.toString(), 'set-cookie': cookie(STATE_COOKIE, signed, 600, isSecure(req)) },
  });
}

/** 第二步：Google 帶 code 回來，換 ID token 並取得身分 */
export async function finishLogin(
  req: Request,
  env: Env,
): Promise<{ ok: true; user: Omit<TeacherSession, 'exp'>; invite?: string } | { ok: false; reason: string }> {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const stateCookie = getCookie(req, STATE_COOKIE);
  const st = stateCookie
    ? await verify<{ s: string; inv?: string; exp: number }>(stateCookie, env.TOKEN_SECRET)
    : null;
  if (!code || !state || !st || st.s !== state) return { ok: false, reason: 'state' };

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(req),
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) return { ok: false, reason: 'exchange' };
  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) return { ok: false, reason: 'exchange' };
  // ID token 直接從 Google 的 token 端點以 TLS 取得，依 OpenID 規範可不再驗簽，只檢查內容
  const claims = decodeJwtPayload(data.id_token);
  if (
    !claims ||
    claims.aud !== env.GOOGLE_CLIENT_ID ||
    !['https://accounts.google.com', 'accounts.google.com'].includes(String(claims.iss)) ||
    typeof claims.exp !== 'number' ||
    claims.exp * 1000 < Date.now() ||
    claims.email_verified !== true ||
    typeof claims.sub !== 'string' ||
    typeof claims.email !== 'string'
  )
    return { ok: false, reason: 'claims' };
  return {
    ok: true,
    invite: st.inv,
    user: {
      sub: 'g:' + claims.sub,
      email: claims.email.toLowerCase(),
      name: String(claims.name ?? claims.email).slice(0, 60),
    },
  };
}

/**
 * 擁有者連接 Google 雲端硬碟：和登入共用同一個回呼網址（/api/auth/callback），
 * 所以 Google 後台不必再多填一個網址；用簽章過的 state cookie 分辨是哪一種。
 */
export async function startDrive(req: Request, env: Env, email: string): Promise<Response> {
  const state = randomId(16);
  const signed = await sign({ s: state, drive: email, exp: Date.now() + 10 * 60 * 1000 }, env.TOKEN_SECRET);
  return new Response(null, {
    status: 302,
    headers: {
      location: consentUrl(env, redirectUri(req), state, email),
      'set-cookie': cookie(STATE_COOKIE, signed, 600, isSecure(req)),
    },
  });
}

/** 這次回呼是連接硬碟嗎？是的話回傳發起的擁有者 Email */
export async function driveCallback(req: Request, env: Env): Promise<string | null> {
  const c = getCookie(req, STATE_COOKIE);
  const st = c ? await verify<{ s: string; drive?: string; exp: number }>(c, env.TOKEN_SECRET) : null;
  return st?.drive && st.s === new URL(req.url).searchParams.get('state') ? st.drive : null;
}

export async function finishDrive(
  req: Request,
  env: Env,
): Promise<{ ok: true; refresh: string; access: string; email: string } | { ok: false; reason: string }> {
  const code = new URL(req.url).searchParams.get('code');
  if (!code) return { ok: false, reason: 'cancel' };
  const t = await exchangeCode(env, code, redirectUri(req)).catch(() => null);
  if (!t) return { ok: false, reason: 'failed' };
  // Google 的同意畫面可以只勾一部分：沒勾硬碟就不能用
  if (!(t.scope ?? '').split(' ').includes(DRIVE_SCOPE)) return { ok: false, reason: 'scope' };
  const email = t.id_token ? decodeJwtPayload(t.id_token)?.email : null;
  if (!t.refresh_token || typeof email !== 'string') return { ok: false, reason: 'failed' };
  return { ok: true, refresh: t.refresh_token, access: t.access_token, email: email.toLowerCase() };
}

export function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const part = jwt.split('.')[1];
  if (!part) return null;
  try {
    const bin = atob(part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const clearStateCookie = (req: Request) => cookie(STATE_COOKIE, '', 0, isSecure(req));
