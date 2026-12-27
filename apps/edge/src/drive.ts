/**
 * Google 雲端硬碟（選用）：把圖片與課程檔案搬到網站主人自己的硬碟，省下 Cloudflare 的免費空間。
 *
 * - 只有擁有者在管理頁連接一次；講師和學員不必授權，檔案一律經由網站讀取，硬碟裡的檔案不公開分享。
 * - 權限只要 drive.file：網站只看得到自己建立的檔案，看不到硬碟裡的其他東西。
 * - 沒設定 Google 或沒連接時，檔案照舊存在 Cloudflare。
 */
import type { Env } from './env';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
/** 硬碟上的資料夾名稱；分享版用安裝時取的網站名字 */
export const driveFolder = (env: Env) => `${env.KIT_NAME || '腦洞 Brainhole'} 上傳檔案`;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

/** Google 的網址；只有本機開發（DEV_LOGIN=1）可以換成測試用的假伺服器 */
const base = (env: Env) => {
  const mock = env.DEV_LOGIN === '1' ? env.GOOGLE_MOCK : undefined;
  return {
    consent: mock ? `${mock}/consent` : 'https://accounts.google.com/o/oauth2/v2/auth',
    oauth: mock ?? 'https://oauth2.googleapis.com',
    api: mock ?? 'https://www.googleapis.com',
  };
};

export type DriveErrorCode = 'revoked' | 'full' | 'gone' | 'auth' | 'disabled' | 'busy' | 'failed';
export class DriveError extends Error {
  constructor(public code: DriveErrorCode) {
    super('drive_' + code);
  }
}

/** 把 Google 的錯誤分成幾類：要重新連接、空間滿了、檔案不見了、稍後再試 */
export function classifyDriveError(status: number, body: string): DriveErrorCode {
  if (/invalid_grant/.test(body)) return 'revoked';
  if (/storageQuotaExceeded/.test(body)) return 'full';
  // 還沒在 Google 後台啟用 Drive API
  if (/accessNotConfigured|SERVICE_DISABLED/.test(body)) return 'disabled';
  if (status === 404) return 'gone';
  if (status === 401) return 'auth';
  if (status === 429 || status >= 500 || /rateLimitExceeded|userRateLimitExceeded/i.test(body)) return 'busy';
  return 'failed';
}

async function check(res: Response): Promise<Response> {
  if (res.ok) return res;
  const text = await res.text().catch(() => '');
  throw new DriveError(classifyDriveError(res.status, text));
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

/* ---------- 授權 ---------- */

export function consentUrl(env: Env, redirectUri: string, state: string, email: string): string {
  const u = new URL(base(env).consent);
  u.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: `openid email ${DRIVE_SCOPE}`,
    access_type: 'offline',
    prompt: 'consent',
    login_hint: email,
    state,
  }).toString();
  return u.toString();
}

async function tokenCall<T>(env: Env, params: Record<string, string>): Promise<T> {
  const res = await check(
    await fetch(`${base(env).oauth}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        ...params,
      }),
    }),
  );
  return res.json();
}

export const exchangeCode = (env: Env, code: string, redirectUri: string) =>
  tokenCall<{ access_token: string; refresh_token?: string; scope?: string; id_token?: string }>(env, {
    code,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

export const refreshToken = (env: Env, refresh: string) =>
  tokenCall<{ access_token: string; expires_in?: number }>(env, {
    refresh_token: refresh,
    grant_type: 'refresh_token',
  });

export async function revokeToken(env: Env, token: string): Promise<void> {
  await fetch(`${base(env).oauth}/revoke`, {
    method: 'POST',
    body: new URLSearchParams({ token }),
  }).catch(() => {});
}

/* ---------- 檔案 ---------- */

export async function createFolder(env: Env, token: string, name: string, parent?: string): Promise<string> {
  const res = await check(
    await fetch(`${base(env).api}/drive/v3/files?fields=id`, {
      method: 'POST',
      headers: { ...auth(token), 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}) }),
    }),
  );
  return ((await res.json()) as { id: string }).id;
}

/** 資料夾還在嗎（在垃圾桶裡也算不在） */
export async function folderAlive(env: Env, token: string, id: string): Promise<boolean> {
  try {
    const res = await check(
      await fetch(`${base(env).api}/drive/v3/files/${id}?fields=trashed`, { headers: auth(token) }),
    );
    return !((await res.json()) as { trashed?: boolean }).trashed;
  } catch (e) {
    if (e instanceof DriveError && e.code === 'gone') return false;
    throw e;
  }
}

export async function uploadFile(
  env: Env,
  token: string,
  f: { folder: string; name: string; mime: string; data: ArrayBuffer[] },
): Promise<string> {
  const mark = 'brainhole' + crypto.randomUUID().replaceAll('-', '');
  const meta = JSON.stringify({ name: f.name, parents: [f.folder] });
  const res = await check(
    await fetch(`${base(env).api}/upload/drive/v3/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { ...auth(token), 'content-type': `multipart/related; boundary=${mark}` },
      body: new Blob([
        `--${mark}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
        `--${mark}\r\ncontent-type: ${f.mime}\r\n\r\n`,
        ...f.data,
        `\r\n--${mark}--`,
      ]),
    }),
  );
  return ((await res.json()) as { id: string }).id;
}

export async function readFile(env: Env, token: string, id: string): Promise<Response> {
  return check(await fetch(`${base(env).api}/drive/v3/files/${id}?alt=media`, { headers: auth(token) }));
}

/** 永久刪除（資料夾會連同裡面的檔案）；早就不在了也算成功 */
export async function deleteFile(env: Env, token: string, id: string): Promise<void> {
  const res = await fetch(`${base(env).api}/drive/v3/files/${id}`, {
    method: 'DELETE',
    headers: auth(token),
  });
  if (res.status !== 404) await check(res);
}

export async function driveQuota(env: Env, token: string): Promise<{ limit: number; used: number } | null> {
  try {
    const res = await check(
      await fetch(`${base(env).api}/drive/v3/about?fields=storageQuota`, { headers: auth(token) }),
    );
    const q = ((await res.json()) as { storageQuota?: { limit?: string; usage?: string } }).storageQuota;
    return { limit: Number(q?.limit ?? 0), used: Number(q?.usage ?? 0) };
  } catch {
    return null;
  }
}
