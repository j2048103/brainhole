/**
 * 目錄（單一 Durable Object，SQLite）：講師帳號、白名單、場次清單與加入碼對照。
 * 規格第 5 節原本用 D1 放這些管理資料；這裡改用一個 DO 的 SQLite，
 * 功能相同但第一次部署不必另外建立資料庫，日後要搬到 D1 只要換這個檔案。
 * 場次內容仍以各自 RoomDO 的 SQLite 為準，這裡只存「有哪些場次」。
 */
import { DurableObject } from 'cloudflare:workers';
import { randomJoinCode, type IdentityMode, type SessionRow, type SessionStatus } from '@irs/shared';
import type { Env } from './env';

export interface Teacher {
  id: string;
  email: string;
  name: string;
}

type SessionDbRow = {
  id: string;
  teacher_id: string;
  title: string;
  code: string;
  mode: string;
  status: string;
  created_at: number;
  updated_at: number;
  participants: number;
};

const toRow = (r: SessionDbRow): SessionRow => ({
  id: r.id,
  title: r.title,
  code: r.code,
  mode: r.mode as IdentityMode,
  status: r.status as SessionStatus,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  participants: r.participants,
});

export class DirectoryDO extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
      created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS allow (
      email TEXT PRIMARY KEY, added_by TEXT, added_at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, title TEXT NOT NULL, code TEXT NOT NULL UNIQUE,
      mode TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      participants INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS sessions_teacher ON sessions (teacher_id, updated_at)`);
  }

  /* ---------- 白名單 ---------- */

  private owners(): string[] {
    return (this.env.OWNER_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }

  async isAdmin(email: string): Promise<boolean> {
    return this.owners().includes(email.toLowerCase());
  }

  async isAllowed(email: string): Promise<boolean> {
    const e = email.toLowerCase();
    if (this.owners().includes(e)) return true;
    return this.sql.exec(`SELECT 1 FROM allow WHERE email = ?`, e).toArray().length > 0;
  }

  async listAllow(): Promise<{ email: string; addedAt: number; owner: boolean }[]> {
    const owners = this.owners();
    const rows = this.sql
      .exec<{ email: string; added_at: number }>(`SELECT email, added_at FROM allow ORDER BY added_at`)
      .toArray()
      .filter((r) => !owners.includes(r.email))
      .map((r) => ({ email: r.email, addedAt: r.added_at, owner: false }));
    return [...owners.map((email) => ({ email, addedAt: 0, owner: true })), ...rows];
  }

  async addAllow(email: string, by: string): Promise<void> {
    this.sql.exec(
      `INSERT OR IGNORE INTO allow (email, added_by, added_at) VALUES (?, ?, ?)`,
      email.toLowerCase(),
      by,
      Date.now(),
    );
  }

  async removeAllow(email: string): Promise<void> {
    this.sql.exec(`DELETE FROM allow WHERE email = ?`, email.toLowerCase());
  }

  /* ---------- 講師 ---------- */

  async upsertTeacher(t: Teacher): Promise<void> {
    const now = Date.now();
    this.sql.exec(
      `INSERT INTO teachers (id, email, name, created_at, last_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, last_at = excluded.last_at`,
      t.id,
      t.email.toLowerCase(),
      t.name,
      now,
      now,
    );
  }

  async deleteTeacher(id: string): Promise<string[]> {
    const ids = this.sql
      .exec<{ id: string }>(`SELECT id FROM sessions WHERE teacher_id = ?`, id)
      .toArray()
      .map((r) => r.id);
    this.sql.exec(`DELETE FROM sessions WHERE teacher_id = ?`, id);
    this.sql.exec(`DELETE FROM teachers WHERE id = ?`, id);
    return ids;
  }

  /* ---------- 場次 ---------- */

  /** 建立場次索引，回傳不重複的加入碼 */
  async createSession(s: {
    id: string;
    teacherId: string;
    title: string;
    mode: IdentityMode;
  }): Promise<string> {
    const now = Date.now();
    for (let i = 0; i < 20; i++) {
      const code = randomJoinCode();
      if (this.sql.exec(`SELECT 1 FROM sessions WHERE code = ?`, code).toArray().length) continue;
      this.sql.exec(
        `INSERT INTO sessions (id, teacher_id, title, code, mode, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'live', ?, ?)`,
        s.id,
        s.teacherId,
        s.title,
        code,
        s.mode,
        now,
        now,
      );
      return code;
    }
    throw new Error('no_code');
  }

  async newCode(id: string): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const code = randomJoinCode();
      if (this.sql.exec(`SELECT 1 FROM sessions WHERE code = ?`, code).toArray().length) continue;
      this.sql.exec(`UPDATE sessions SET code = ?, updated_at = ? WHERE id = ?`, code, Date.now(), id);
      return code;
    }
    throw new Error('no_code');
  }

  async listSessions(teacherId: string): Promise<SessionRow[]> {
    return this.sql
      .exec<SessionDbRow>(`SELECT * FROM sessions WHERE teacher_id = ? ORDER BY updated_at DESC`, teacherId)
      .toArray()
      .map(toRow);
  }

  async getSession(id: string): Promise<(SessionRow & { teacherId: string }) | null> {
    const r = this.sql.exec<SessionDbRow>(`SELECT * FROM sessions WHERE id = ?`, id).toArray()[0];
    return r ? { ...toRow(r), teacherId: r.teacher_id } : null;
  }

  async byCode(code: string): Promise<{ id: string; status: SessionStatus } | null> {
    const r = this.sql
      .exec<{ id: string; status: string }>(`SELECT id, status FROM sessions WHERE code = ?`, code)
      .toArray()[0];
    return r ? { id: r.id, status: r.status as SessionStatus } : null;
  }

  async updateSession(
    id: string,
    patch: { title?: string; status?: SessionStatus; participants?: number },
  ): Promise<void> {
    const sets: string[] = ['updated_at = ?'];
    const args: (string | number)[] = [Date.now()];
    if (patch.title != null) (sets.push('title = ?'), args.push(patch.title));
    if (patch.status != null) (sets.push('status = ?'), args.push(patch.status));
    if (patch.participants != null) (sets.push('participants = ?'), args.push(patch.participants));
    this.sql.exec(`UPDATE sessions SET ${sets.join(', ')} WHERE id = ?`, ...args, id);
  }

  async deleteSession(id: string): Promise<void> {
    this.sql.exec(`DELETE FROM sessions WHERE id = ?`, id);
  }
}
