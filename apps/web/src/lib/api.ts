import { lang } from './i18n';
import {
  AllowEntry,
  Cohost,
  DemoStatus,
  StorageStatus,
  InviteInfo,
  InviteRes,
  Report,
  TemplateRow,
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
  (await call('GET', '/api/auth/config')) as {
    google: boolean;
    /** 用通行碼登入的網站 */
    key?: boolean;
    dev: boolean;
    trial?: boolean;
    signedIn?: string;
  };
/** 體驗入口：免登入的示範講師，回傳要前往的頁面 */
export const demoLogin = async (force = false) =>
  (await call('POST', '/api/auth/demo', { lang, force })) as { ok: boolean; to: string };
export const devLogin = async (email: string, invite?: string) =>
  (await call('POST', '/api/auth/dev', { email, invite })) as { ok: boolean; to?: string };
export const keyLogin = (key: string) => call('POST', '/api/auth/key', { key });
export const logout = () => call('POST', '/api/auth/logout', {});

/** 講師介面語言：英文時，內建範本、匯出檔標題、複製場次名稱用英文 */
const LQ = lang === 'en' ? '?lang=en' : '';

export const listSessions = async () => SessionRow.array().parse(await call('GET', '/api/sessions'));
export const getSession = async (id: string) => SessionRow.parse(await call('GET', `/api/sessions/${id}`));
export const createSession = async (title: string, mode: IdentityMode, theme: ThemeId, template?: string) =>
  (await call('POST', '/api/sessions', { title, mode, theme, template, lang })) as {
    id: string;
    code: string;
  };
export const updateSession = (id: string, patch: { title?: string; status?: SessionStatus }) =>
  call('PATCH', `/api/sessions/${id}`, patch);
export const deleteSession = (id: string, confirm: string) =>
  call('DELETE', `/api/sessions/${id}`, { confirm });
export const duplicateSession = async (id: string) =>
  (await call('POST', `/api/sessions/${id}/duplicate${LQ}`, {})) as { id: string; code: string };
export const hostTicket = async (id: string) =>
  ((await call('POST', `/api/sessions/${id}/ticket${LQ}`, {})) as { token: string }).token;
export const stageToken = async (id: string, reset = false) =>
  ((await call('POST', `/api/sessions/${id}/stage`, { reset })) as { token: string }).token;
export const newJoinCode = async (id: string) =>
  ((await call('POST', `/api/sessions/${id}/code`, {})) as { code: string }).code;
export const exportUrl = (id: string, aid?: string) =>
  (aid ? `/api/sessions/${id}/export/${aid}.csv` : `/api/sessions/${id}/export.csv`) + LQ;
export const exportJsonUrl = (id: string) => `/api/sessions/${id}/export.json`;
export const exportXlsxUrl = (id: string) => `/api/sessions/${id}/export.xlsx${LQ}`;

/* ---------- 體驗入口開關（擁有者） ---------- */
export const getDemo = async () => DemoStatus.parse(await call('GET', '/api/admin/demo'));
export const setDemo = async (patch: { enabled?: boolean; purge?: boolean }) =>
  DemoStatus.parse(await call('POST', '/api/admin/demo', patch));

/* ---------- 儲存空間與 Google 雲端硬碟（擁有者） ---------- */
export const getStorage = async () => StorageStatus.parse(await call('GET', '/api/admin/storage'));
export const setStorage = async (patch: { on?: boolean; disconnect?: boolean }) =>
  StorageStatus.parse(await call('POST', '/api/admin/storage', patch));

/* ---------- 第 2 階段：議程範本、共同講師、報告 ---------- */
export const listTemplates = async () => TemplateRow.array().parse(await call('GET', `/api/templates${LQ}`));
export const saveTemplate = async (sid: string, name: string) =>
  (await call('POST', `/api/sessions/${sid}/template`, { name })) as { id: string };
export const deleteTemplate = async (id: string) =>
  TemplateRow.array().parse(await call('DELETE', `/api/templates/${id}${LQ}`));
export const getReport = async (sid: string) =>
  Report.parse(await call('GET', `/api/sessions/${sid}/report.json`));
export const listCohosts = async (sid: string) =>
  Cohost.array().parse(await call('GET', `/api/sessions/${sid}/cohosts`));
export const removeCohost = async (sid: string, id: string) =>
  Cohost.array().parse(await call('DELETE', `/api/sessions/${sid}/cohosts`, { id }));
export const createInvite = async (sid: string, reset = false) =>
  InviteRes.parse(await call('POST', `/api/sessions/${sid}/invite`, { reset }));
export const inviteInfo = async (token: string) =>
  InviteInfo.parse(await call('GET', `/api/invite-info?token=${encodeURIComponent(token)}`));
export const acceptInvite = async (token: string) =>
  (await call('POST', '/api/invite/accept', { token })) as { to: string };

export const listAllow = async () => AllowEntry.array().parse(await call('GET', '/api/admin/allow'));
export const addAllow = async (email: string) =>
  AllowEntry.array().parse(await call('POST', '/api/admin/allow', { email }));
export const removeAllow = async (email: string, purge = false) =>
  AllowEntry.array().parse(await call('DELETE', '/api/admin/allow', { email, purge }));

/* ---------- 學員 ---------- */
export const joinInfo = async (code: string) =>
  JoinInfo.parse(await call('GET', `/api/join-info?code=${encodeURIComponent(normalizeJoinCode(code))}`));

export async function joinRoom(code: string, name?: string, token?: string) {
  return JoinRes.parse(await call('POST', '/api/join', { code: normalizeJoinCode(code), name, token, lang }));
}

/** 講師上傳課程資料的檔案（PDF、Office、圖片，10 MB 內） */
export async function uploadResFile(sid: string, file: File): Promise<{ id: string }> {
  let res: Response;
  try {
    res = await fetch(`/api/sessions/${sid}/resfile?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      body: file,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'error');
  return data as { id: string };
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
/** 這台裝置用場次碼加入過 */
export function joinedBefore(): boolean {
  try {
    return Object.keys(localStorage).some((x) => x.startsWith(k('participant', '')));
  } catch {
    return false;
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
