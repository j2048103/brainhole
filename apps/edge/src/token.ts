/**
 * 簽章憑證：base64url(JSON).base64url(HMAC-SHA256)。
 * 第 0 階段用於參與者、舞台與講師；第 1 階段講師改用 Google 登入後的 session cookie。
 */
import type { Role } from '@irs/shared';

export interface TokenClaims {
  /** 加入碼（房間） */
  r: string;
  /** 參與者 id */
  p: string;
  role: Role;
  /** 顯示名稱 */
  n: string;
  /** 到期時間（毫秒） */
  exp: number;
}

const enc = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function key(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ]);
    keyCache.set(secret, k);
  }
  return k;
}

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function signToken(claims: TokenClaims, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifyToken(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<TokenClaims | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig || token.length > 2048) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(secret), unb64url(sig), enc.encode(body));
    if (!ok) return null;
    const c = JSON.parse(new TextDecoder().decode(unb64url(body))) as TokenClaims;
    if (typeof c.exp !== 'number' || c.exp < now) return null;
    return c;
  } catch {
    return null;
  }
}

export function randomId(bytes = 9): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
