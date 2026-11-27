import { CreateRoomRes, JoinRes, normalizeJoinCode } from '@irs/shared';

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'error');
  return data;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export async function createRoom(title: string, adminKey: string) {
  return CreateRoomRes.parse(await post('/api/rooms', { title }, { authorization: `Bearer ${adminKey}` }));
}

export async function joinRoom(code: string, name?: string) {
  const data = await post('/api/join', { code: normalizeJoinCode(code), name });
  return { ...JoinRes.parse(data), title: String((data as { title?: string }).title ?? '') };
}

/* 憑證存在裝置上，重新整理或斷線重連後身分不變（規格第 2 節） */
type Stored = { token: string; role: 'host' | 'stage' | 'participant'; name?: string };
const k = (code: string, role: string) => `irs.tok.${role}.${code}`;

export function saveToken(code: string, s: Stored) {
  try {
    localStorage.setItem(k(code, s.role), JSON.stringify(s));
  } catch {}
}
export function loadToken(code: string, role: Stored['role']): Stored | null {
  try {
    const v = localStorage.getItem(k(code, role));
    return v ? (JSON.parse(v) as Stored) : null;
  } catch {
    return null;
  }
}
