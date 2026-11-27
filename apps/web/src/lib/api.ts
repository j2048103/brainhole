import {
  AllowEntry,
  JoinInfo,
  JoinRes,
  Me,
  SessionRow,
  normalizeJoinCode,
  type IdentityMode,
  type SessionStatus,
  type ThemeId,
} from '@irs/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'error');
  return data;
}

/* ---------- 講師 ---------- */
export const getMe = async () => Me.parse(await call('GET', '/api/me'));
export const authConfig = async () =>
  (await call('GET', '/api/auth/config')) as { google: boolean; dev: boolean };
export const devLogin = (email: string) => call('POST', '/api/auth/dev', { email });
export const logout = () => call('POST', '/api/auth/logout', {});
export const deleteAccount = () => call('DELETE', '/api/me');

export const listSessions = async () => SessionRow.array().parse(await call('GET', '/api/sessions'));
export const getSession = async (id: string) => SessionRow.parse(await call('GET', `/api/sessions/${id}`));
export const createSession = async (title: string, mode: IdentityMode, theme: ThemeId) =>
  (await call('POST', '/api/sessions', { title, mode, theme })) as { id: string; code: string };
export const updateSession = (id: string, patch: { title?: string; status?: SessionStatus }) =>
  call('PATCH', `/api/sessions/${id}`, patch);
export const deleteSession = (id: string, confirm: string) =>
  call('DELETE', `/api/sessions/${id}`, { confirm });
export const duplicateSession = async (id: string) =>
  (await call('POST', `/api/sessions/${id}/duplicate`, {})) as { id: string; code: string };
export const hostTicket = async (id: string) =>
  ((await call('POST', `/api/sessions/${id}/ticket`, {})) as { token: string }).token;
export const stageToken = async (id: string, reset = false) =>
  ((await call('POST', `/api/sessions/${id}/stage`, { reset })) as { token: string }).token;
export const newJoinCode = async (id: string) =>
  ((await call('POST', `/api/sessions/${id}/code`, {})) as { code: string }).code;
export const exportUrl = (id: string, aid?: string) =>
  aid ? `/api/sessions/${id}/export/${aid}.csv` : `/api/sessions/${id}/export.csv`;
export const exportJsonUrl = (id: string) => `/api/sessions/${id}/export.json`;

export const listAllow = async () => AllowEntry.array().parse(await call('GET', '/api/admin/allow'));
export const addAllow = async (email: string) =>
  AllowEntry.array().parse(await call('POST', '/api/admin/allow', { email }));
export const removeAllow = async (email: string) =>
  AllowEntry.array().parse(await call('DELETE', '/api/admin/allow', { email }));

/* ---------- 學員 ---------- */
export const joinInfo = async (code: string) =>
  JoinInfo.parse(await call('GET', `/api/join-info?code=${encodeURIComponent(normalizeJoinCode(code))}`));

export async function joinRoom(code: string, name?: string, token?: string) {
  return JoinRes.parse(await call('POST', '/api/join', { code: normalizeJoinCode(code), name, token }));
}

/* 參與者與舞台憑證存在裝置上，重新整理或斷線重連後身分不變（規格第 2 節） */
type Stored = { token: string; name?: string; sid?: string };
const k = (role: 'participant' | 'stage', key: string) => `irs.tok.${role}.${key}`;

export function saveToken(role: 'participant' | 'stage', key: string, s: Stored) {
  try {
    localStorage.setItem(k(role, key), JSON.stringify(s));
  } catch {}
}
export function loadToken(role: 'participant' | 'stage', key: string): Stored | null {
  try {
    const v = localStorage.getItem(k(role, key));
    return v ? (JSON.parse(v) as Stored) : null;
  } catch {
    return null;
  }
}
export function dropToken(role: 'participant' | 'stage', key: string) {
  try {
    localStorage.removeItem(k(role, key));
  } catch {}
}

/** 下載檔案（CSV、JSON）：用連結觸發，cookie 會一起帶上 */
export function download(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
