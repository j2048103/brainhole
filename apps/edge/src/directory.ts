/**
 * 目錄（單一 Durable Object，SQLite）：講師帳號、白名單、場次清單與加入碼對照。
 * 規格第 5 節原本用 D1 放這些管理資料；這裡改用一個 DO 的 SQLite，
 * 功能相同但第一次部署不必另外建立資料庫，日後要搬到 D1 只要換這個檔案。
 * 場次內容仍以各自 RoomDO 的 SQLite 為準，這裡只存「有哪些場次」。
 */
import { DurableObject } from 'cloudflare:workers';
import {
  DEMO_TTL_HOURS,
  randomJoinCode,
  type ActivityType,
  type Cohost,
  type IdentityMode,
  type SessionRow,
  type SessionStatus,
  type StorageStatus,
  type TemplateRow,
} from '@irs/shared';
import { builtinTemplates } from '@irs/shared/en';
import {
  createFolder,
  deleteFile,
  driveFolder,
  DriveError,
  driveQuota,
  folderAlive,
  refreshToken,
  revokeToken,
} from './drive';
import { DEMO_OPS_PER_DAY, SITE_BYTES, storeAllowed } from './logic';
import { randomId } from './token';
import type { Env } from './env';
import { KEY_USER, keyMode } from './auth';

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

const toRow = (r: SessionDbRow, role: 'owner' | 'cohost' = 'owner', ownerName?: string): SessionRow => ({
  id: r.id,
  title: r.title,
  code: r.code,
  mode: r.mode as IdentityMode,
  status: r.status as SessionStatus,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  participants: r.participants,
  role,
  ...(ownerName ? { ownerName } : {}),
});

/** Google 雲端硬碟連接（存在 config 表）；refresh = null 表示已中斷，保留資料夾好讓同一帳號接回來 */
interface DriveConf {
  refresh: string | null;
  email: string;
  folder: string;
  on: boolean;
  error?: 'revoked' | 'full';
  errorAt?: number;
}
/** 一個場次用掉的空間：cf = Cloudflare 資料庫、drive = 硬碟、n = 硬碟檔案數 */
export interface RoomUsage {
  cf: number;
  drive: number;
  n: number;
}

const HOUR = 3600_000;
const SWEEP_EVERY = 24 * HOUR;
const SWEEP_BATCH = 30;
const TRASH_BATCH = 20;

const MAX_TEMPLATES = 50;
const typesOf = (agenda: unknown[]) =>
  agenda.map((a) => (a as { type: ActivityType }).type).filter(Boolean) as ActivityType[];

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
    // 第 2 階段：議程範本、共同講師與邀請連結
    this.sql.exec(`CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, name TEXT NOT NULL, agenda TEXT NOT NULL,
      created_at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS templates_teacher ON templates (teacher_id, created_at)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS cohosts (
      sid TEXT NOT NULL, teacher_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL,
      added_at INTEGER NOT NULL, PRIMARY KEY (sid, teacher_id))`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS cohosts_teacher ON cohosts (teacher_id)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS invites (sid TEXT PRIMARY KEY, key TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    // 體驗入口開始次數（只存 IP 的雜湊），用來防止有人一直按佔用資源
    this.sql.exec(`CREATE TABLE IF NOT EXISTS demo_hits (ip TEXT NOT NULL, at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS demo_hits_at ON demo_hits (at)`);
    // 通行碼輸錯的紀錄（只存 IP 的雜湊），用來擋一直猜的人
    this.sql.exec(`CREATE TABLE IF NOT EXISTS key_misses (ip TEXT NOT NULL, at INTEGER NOT NULL)`);
    // 每個場次用掉的空間；已從清單刪除、房間還沒清乾淨的場次；等著從硬碟刪掉的檔案
    this.sql.exec(`CREATE TABLE IF NOT EXISTS usage (
      sid TEXT PRIMARY KEY, cf INTEGER NOT NULL, drive INTEGER NOT NULL, n INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS doomed (sid TEXT PRIMARY KEY)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS drive_trash (id TEXT PRIMARY KEY)`);
    // 定期整理（清過期體驗資料、更新用量）：不用另外設定 Cron
    void ctx.blockConcurrencyWhile(() => this.wake(10_000));
  }

  /** 沒有設定 TOKEN_SECRET 時用的簽章密鑰：第一次呼叫時產生 32 bytes 亂數，之後都用同一把 */
  async tokenSecret(): Promise<string> {
    const row = this.sql.exec<{ v: string }>(`SELECT v FROM config WHERE k = 'token_secret'`).toArray()[0];
    if (row) return row.v;
    const v = randomId(32);
    this.sql.exec(`INSERT INTO config (k, v) VALUES ('token_secret', ?)`, v);
    return v;
  }

  private conf<T>(k: string): T | null {
    const r = this.sql.exec<{ v: string }>(`SELECT v FROM config WHERE k = ?`, k).toArray()[0];
    return r ? (JSON.parse(r.v) as T) : null;
  }
  private setConf(k: string, v: unknown) {
    this.sql.exec(`INSERT OR REPLACE INTO config (k, v) VALUES (?, ?)`, k, JSON.stringify(v));
  }

  /* ---------- 儲存空間與定期整理 ---------- */

  private async wake(inMs: number): Promise<void> {
    const at = Date.now() + inMs;
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || cur > at) await this.ctx.storage.setAlarm(at);
  }

  /** 房間回報用量（沒變就不寫） */
  async setUsage(sid: string, u: RoomUsage): Promise<void> {
    this.sql.exec(
      `INSERT INTO usage (sid, cf, drive, n) VALUES (?, ?, ?, ?)
       ON CONFLICT(sid) DO UPDATE SET cf = excluded.cf, drive = excluded.drive, n = excluded.n
       WHERE cf <> excluded.cf OR drive <> excluded.drive OR n <> excluded.n`,
      sid,
      u.cf,
      u.drive,
      u.n,
    );
  }

  private usage(): { site: number; demo: number; drive: number; n: number } {
    const all = this.sql
      .exec<{
        cf: number;
        drive: number;
        n: number;
      }>(
        `SELECT COALESCE(SUM(cf), 0) AS cf, COALESCE(SUM(drive), 0) AS drive, COALESCE(SUM(n), 0) AS n FROM usage`,
      )
      .one();
    const demo = this.sql
      .exec<{ cf: number }>(
        `SELECT COALESCE(SUM(u.cf), 0) AS cf FROM usage u JOIN sessions s ON s.id = u.sid WHERE s.teacher_id LIKE 'demo:%'`,
      )
      .one().cf;
    return { site: all.cf + this.sql.databaseSize, demo, drive: all.drive, n: all.n };
  }

  /** 上傳前：回報用量並檢查全站空間；drive = 之後要不要搬到硬碟 */
  async canStore(
    sid: string,
    u: RoomUsage,
    demo: boolean,
    add: number,
  ): Promise<{ ok: boolean; drive: boolean }> {
    const ok = storeAllowed(this.usage(), demo, add);
    await this.setUsage(sid, ok ? { ...u, cf: u.cf + add } : u);
    const d = this.conf<DriveConf>('drive');
    return { ok, drive: !demo && !!d?.refresh && d.on && d.error !== 'revoked' };
  }

  /** 體驗帳號每天的總寫入次數；用完回傳 false（避免有人用體驗入口耗盡全站額度） */
  async demoSpend(n: number): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const cur = this.conf<{ day: string; n: number }>('demo_ops');
    const used = cur?.day === day ? cur.n : 0;
    if (used >= DEMO_OPS_PER_DAY) return false;
    this.setConf('demo_ops', { day, n: used + n });
    return true;
  }

  /** 房間已清空：移除用量，硬碟上的檔案排隊刪除 */
  async roomGone(sid: string, driveIds: string[]): Promise<void> {
    this.sql.exec(`DELETE FROM usage WHERE sid = ?`, sid);
    this.sql.exec(`DELETE FROM doomed WHERE sid = ?`, sid);
    for (const id of driveIds) this.sql.exec(`INSERT OR IGNORE INTO drive_trash (id) VALUES (?)`, id);
    if (driveIds.length) await this.wake(1000);
  }

  override async alarm(): Promise<void> {
    let more = false;
    try {
      await this.purgeDemo(DEMO_TTL_HOURS * HOUR);
      more = (await this.clearDoomed()) || more;
      more = (await this.emptyTrash()) || more;
      more = (await this.sweep()) || more;
    } catch (e) {
      console.error(e);
    }
    await this.wake(more ? 5000 : HOUR);
  }

  private room(sid: string) {
    return this.env.ROOM.get(this.env.ROOM.idFromName(sid));
  }

  private async clearDoomed(): Promise<boolean> {
    const rows = this.sql.exec<{ sid: string }>(`SELECT sid FROM doomed LIMIT ?`, SWEEP_BATCH).toArray();
    let done = 0;
    for (const { sid } of rows)
      try {
        await this.room(sid).destroy();
        this.sql.exec(`DELETE FROM doomed WHERE sid = ?`, sid);
        this.sql.exec(`DELETE FROM usage WHERE sid = ?`, sid);
        done++;
      } catch (e) {
        console.error(e);
      }
    return done === SWEEP_BATCH;
  }

  private async emptyTrash(): Promise<boolean> {
    const rows = this.sql.exec<{ id: string }>(`SELECT id FROM drive_trash LIMIT ?`, TRASH_BATCH).toArray();
    if (!rows.length) return false;
    const token = await this.driveToken();
    if (!token) return false;
    for (const { id } of rows) {
      try {
        await deleteFile(this.env, token, id);
      } catch {
        return false; // 一小時後再試
      }
      this.sql.exec(`DELETE FROM drive_trash WHERE id = ?`, id);
    }
    return rows.length === TRASH_BATCH;
  }

  /** 每天一輪：更新每個場次的用量，順便叫房間把還沒搬的檔案搬到硬碟（剛連接硬碟時馬上跑一輪） */
  private async sweep(): Promise<boolean> {
    const st = this.conf<{ at: number; after: string | null }>('sweep') ?? { at: 0, after: '' };
    if (st.after === null) {
      if (Date.now() - st.at < SWEEP_EVERY) return false;
      st.after = '';
    }
    const ids = this.sql
      .exec<{ id: string }>(`SELECT id FROM sessions WHERE id > ? ORDER BY id LIMIT ?`, st.after, SWEEP_BATCH)
      .toArray()
      .map((r) => r.id);
    for (const id of ids)
      try {
        const u = await this.room(id).sweep();
        // 等待時場次可能剛好被刪掉
        if (u && (await this.getSession(id))) await this.setUsage(id, u);
      } catch (e) {
        console.error(e);
      }
    const more = ids.length === SWEEP_BATCH;
    this.setConf('sweep', { at: Date.now(), after: more ? ids.at(-1) : null });
    return more;
  }

  private async sweepNow(): Promise<void> {
    this.setConf('sweep', { at: 0, after: '' });
    await this.wake(1000);
  }

  /* ---------- Google 雲端硬碟 ---------- */

  private driveKey: { token: string; exp: number } | null = null;
  private refreshing: Promise<string | null> | null = null;

  /** 硬碟的短效權杖（快過期才換）；bad = 剛剛被 Google 拒絕的那一把 */
  async driveToken(bad?: string): Promise<string | null> {
    if (bad && this.driveKey?.token === bad) this.driveKey = null;
    if (this.driveKey && this.driveKey.exp > Date.now() + 60_000) return this.driveKey.token;
    this.refreshing ??= this.renew().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async renew(): Promise<string | null> {
    const refresh = this.conf<DriveConf>('drive')?.refresh;
    if (!refresh || !this.env.GOOGLE_CLIENT_ID || !this.env.GOOGLE_CLIENT_SECRET) return null;
    try {
      const t = await refreshToken(this.env, refresh);
      // 等待時可能已經中斷或換了連接
      if (this.conf<DriveConf>('drive')?.refresh !== refresh) return null;
      this.driveKey = { token: t.access_token, exp: Date.now() + (t.expires_in ?? 3600) * 1000 };
      return t.access_token;
    } catch (e) {
      if (
        e instanceof DriveError &&
        e.code === 'revoked' &&
        this.conf<DriveConf>('drive')?.refresh === refresh
      )
        await this.driveResult('revoked');
      return null;
    }
  }

  /** 記下硬碟目前的狀況（管理頁會顯示）；null = 正常 */
  async driveResult(error: 'revoked' | 'full' | null): Promise<void> {
    const d = this.conf<DriveConf>('drive');
    if (!d || (d.error ?? null) === error) return;
    const { error: _e, errorAt: _a, ...rest } = d;
    this.setConf('drive', error ? { ...rest, error, errorAt: Date.now() } : rest);
  }

  /** 要搬檔案時用的權杖；null = 沒連接、暫停，或硬碟滿了（每小時再試一次） */
  async driveTarget(): Promise<string | null> {
    const d = this.conf<DriveConf>('drive');
    if (!d?.refresh || !d.on || d.error === 'revoked') return null;
    if (d.error === 'full' && Date.now() - (d.errorAt ?? 0) < HOUR) return null;
    return this.driveToken();
  }

  private rooting: Promise<string | null> | null = null;

  /** 確認總資料夾還在（被刪掉或丟進垃圾桶就重建一個），回傳目前的總資料夾 */
  async driveRoot(): Promise<string | null> {
    this.rooting ??= this.checkRoot().finally(() => (this.rooting = null));
    return this.rooting;
  }

  private async checkRoot(): Promise<string | null> {
    const token = await this.driveToken();
    const d = this.conf<DriveConf>('drive');
    if (!token || !d?.refresh) return null;
    if (await folderAlive(this.env, token, d.folder)) return d.folder;
    const folder = await createFolder(this.env, token, driveFolder(this.env));
    const now = this.conf<DriveConf>('drive');
    // 等待時可能已經中斷或換了帳號
    if (now?.refresh !== d.refresh) return null;
    this.setConf('drive', { ...now, folder });
    return folder;
  }

  /** 連接完成：同一帳號沿用原本的資料夾；硬碟上還有檔案時不能換成別的帳號 */
  async driveConnect(
    refresh: string,
    access: string,
    email: string,
  ): Promise<'ok' | 'other' | 'api' | 'failed'> {
    const old = this.conf<DriveConf>('drive');
    const same = old?.email === email;
    if (old && !same && this.usage().n > 0) return 'other';
    try {
      const folder =
        same && (await folderAlive(this.env, access, old.folder))
          ? old.folder
          : await createFolder(this.env, access, driveFolder(this.env));
      this.driveKey = null;
      this.setConf('drive', { refresh, email, folder, on: true } satisfies DriveConf);
    } catch (e) {
      return e instanceof DriveError && e.code === 'disabled' ? 'api' : 'failed';
    }
    await this.sweepNow();
    return 'ok';
  }

  async driveUpdate(p: { on?: boolean; disconnect?: boolean }): Promise<void> {
    const d = this.conf<DriveConf>('drive');
    if (!d) return;
    if (p.disconnect) {
      this.setConf('drive', {
        refresh: null,
        email: d.email,
        folder: d.folder,
        on: false,
      } satisfies DriveConf);
      this.driveKey = null;
      if (d.refresh) await revokeToken(this.env, d.refresh);
    } else if (p.on != null) {
      this.setConf('drive', { ...d, on: p.on });
      if (p.on) {
        // 清出硬碟空間後重新打開：馬上再試，不必等一小時
        if (d.error === 'full') await this.driveResult(null);
        await this.sweepNow();
      }
    }
  }

  async storageStatus(): Promise<StorageStatus> {
    const configured = Boolean(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET);
    const token = configured ? await this.driveToken() : null;
    const quota = token ? await driveQuota(this.env, token) : null;
    const d = this.conf<DriveConf>('drive');
    const u = this.usage();
    return {
      used: u.site,
      limit: SITE_BYTES,
      drive: {
        configured,
        connected: configured && !!d?.refresh,
        on: !!d?.on,
        email: d?.email ?? '',
        link: d?.folder ? `https://drive.google.com/drive/folders/${d.folder}` : '',
        error: d?.error ?? '',
        files: u.n,
        bytes: u.drive,
        quota,
      },
    };
  }

  /* ---------- 白名單 ---------- */

  private owners(): string[] {
    // 用通行碼登入的網站：通行碼帳號就是擁有者
    if (keyMode(this.env)) return [KEY_USER.email];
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

  /* ---------- 通行碼登入 ---------- */

  /** 同一個 IP 在一小時內輸錯的次數是不是到上限了 */
  async keyBlocked(ip: string, max: number): Promise<boolean> {
    this.sql.exec(`DELETE FROM key_misses WHERE at < ?`, Date.now() - 60 * 60 * 1000);
    return (
      this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM key_misses WHERE ip = ?`, ip).one().n >= max
    );
  }

  async keyMiss(ip: string): Promise<void> {
    this.sql.exec(`INSERT INTO key_misses (ip, at) VALUES (?, ?)`, ip, Date.now());
  }

  /** 改用 Google 登入後，擁有者第一次登入時接手通行碼帳號的場次與範本 */
  async adoptKeyData(teacherId: string): Promise<void> {
    this.sql.exec(`UPDATE sessions SET teacher_id = ? WHERE teacher_id = ?`, teacherId, KEY_USER.sub);
    this.sql.exec(`UPDATE templates SET teacher_id = ? WHERE teacher_id = ?`, teacherId, KEY_USER.sub);
  }

  /* ---------- 體驗入口 ---------- */

  /** 擁有者在管理頁開關；從沒設定過時預設開啟（分享版預設關閉） */
  async demoEnabled(): Promise<boolean> {
    const row = this.sql.exec<{ v: string }>(`SELECT v FROM config WHERE k = 'demo'`).toArray()[0];
    return row ? row.v === '1' : this.env.DEMO_DEFAULT !== 'off';
  }

  async setDemo(on: boolean): Promise<void> {
    this.sql.exec(`INSERT OR REPLACE INTO config (k, v) VALUES ('demo', ?)`, on ? '1' : '0');
  }

  /** 這位示範講師還能用嗎：入口開著、帳號還在、沒超過保留時間 */
  async demoAlive(id: string, ttlMs: number): Promise<boolean> {
    if (!id.startsWith('demo:') || !(await this.demoEnabled())) return false;
    const r = this.sql
      .exec<{ created_at: number }>(`SELECT created_at FROM teachers WHERE id = ?`, id)
      .toArray()[0];
    return !!r && Date.now() - r.created_at < ttlMs;
  }

  async demoStats(): Promise<{ enabled: boolean; teachers: number; sessions: number }> {
    const teachers = this.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM teachers WHERE id LIKE 'demo:%'`)
      .one().n;
    const sessions = this.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM sessions WHERE teacher_id LIKE 'demo:%'`)
      .one().n;
    return { enabled: await this.demoEnabled(), teachers, sessions };
  }

  /** 刪除過期（olderThanMs = 0 時全部）的示範講師與資料，回傳要清除的場次 id */
  async purgeDemo(olderThanMs: number): Promise<string[]> {
    const ids = this.sql
      .exec<{ id: string }>(
        `SELECT id FROM teachers WHERE id LIKE 'demo:%' AND created_at <= ?`,
        Date.now() - olderThanMs,
      )
      .toArray()
      .map((r) => r.id);
    const sids: string[] = [];
    for (const id of ids) sids.push(...(await this.deleteTeacher(id)));
    // 擁有者按「立即清除」時，次數限制也一起歸零
    if (olderThanMs === 0) this.sql.exec(`DELETE FROM demo_hits`);
    return sids;
  }

  /**
   * 記一次「開始體驗」並檢查上限（全站共用，不受 Worker 實例影響）：
   * 同一個 IP 每小時 perHour 次、全站每天 perDay 次。超過回傳 'ip' 或 'day'，沒超過回傳 null。
   */
  async demoHit(ip: string, perHour: number, perDay: number): Promise<'ip' | 'day' | null> {
    const now = Date.now();
    this.sql.exec(`DELETE FROM demo_hits WHERE at < ?`, now - 24 * 60 * 60 * 1000);
    const day = this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM demo_hits`).one().n;
    if (day >= perDay) return 'day';
    const hour = this.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM demo_hits WHERE ip = ? AND at >= ?`,
        ip,
        now - 60 * 60 * 1000,
      )
      .one().n;
    if (hour >= perHour) return 'ip';
    this.sql.exec(`INSERT INTO demo_hits (ip, at) VALUES (?, ?)`, ip, now);
    return null;
  }

  async countSessions(teacherId: string): Promise<number> {
    return this.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM sessions WHERE teacher_id = ?`, teacherId)
      .one().n;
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

  /** 依 Email 刪除講師（可能有多個 Google id）與所有資料，並移出白名單；回傳要清除的場次 id */
  async purgeTeacherByEmail(email: string): Promise<string[]> {
    const e = email.toLowerCase();
    const tids = this.sql
      .exec<{ id: string }>(`SELECT id FROM teachers WHERE email = ?`, e)
      .toArray()
      .map((r) => r.id);
    const sids: string[] = [];
    for (const tid of tids) sids.push(...(await this.deleteTeacher(tid)));
    this.sql.exec(`DELETE FROM cohosts WHERE email = ?`, e);
    await this.removeAllow(e);
    return sids;
  }

  async deleteTeacher(id: string): Promise<string[]> {
    const ids = this.sql
      .exec<{ id: string }>(`SELECT id FROM sessions WHERE teacher_id = ?`, id)
      .toArray()
      .map((r) => r.id);
    for (const sid of ids) {
      this.sql.exec(`DELETE FROM cohosts WHERE sid = ?`, sid);
      this.sql.exec(`DELETE FROM invites WHERE sid = ?`, sid);
      // 房間清乾淨後才會移除（roomGone）；中途失敗由定期整理補清
      this.sql.exec(`INSERT OR IGNORE INTO doomed (sid) VALUES (?)`, sid);
    }
    this.sql.exec(`DELETE FROM sessions WHERE teacher_id = ?`, id);
    this.sql.exec(`DELETE FROM cohosts WHERE teacher_id = ?`, id);
    this.sql.exec(`DELETE FROM templates WHERE teacher_id = ?`, id);
    this.sql.exec(`DELETE FROM teachers WHERE id = ?`, id);
    return ids;
  }

  async teacherName(id: string): Promise<string> {
    return (
      this.sql.exec<{ name: string }>(`SELECT name FROM teachers WHERE id = ?`, id).toArray()[0]?.name ?? ''
    );
  }

  /* ---------- 議程範本 ---------- */

  async listTemplates(teacherId: string, lang: 'zh' | 'en' = 'zh'): Promise<TemplateRow[]> {
    const own = this.sql
      .exec<{ id: string; name: string; agenda: string; created_at: number }>(
        `SELECT id, name, agenda, created_at FROM templates WHERE teacher_id = ? ORDER BY created_at DESC`,
        teacherId,
      )
      .toArray()
      .map((r) => {
        const agenda = JSON.parse(r.agenda) as unknown[];
        return {
          id: r.id,
          name: r.name,
          count: agenda.length,
          builtin: false,
          types: typesOf(agenda),
          createdAt: r.created_at,
        };
      });
    const builtin = builtinTemplates(lang).map((b) => ({
      id: b.id,
      name: b.name,
      count: b.agenda.length,
      builtin: true,
      types: typesOf(b.agenda),
      createdAt: 0,
    }));
    return [...own, ...builtin];
  }

  async templateAgenda(teacherId: string, id: string, lang: 'zh' | 'en' = 'zh'): Promise<unknown[] | null> {
    const b = builtinTemplates(lang).find((x) => x.id === id);
    if (b) return b.agenda;
    const r = this.sql
      .exec<{ agenda: string }>(`SELECT agenda FROM templates WHERE id = ? AND teacher_id = ?`, id, teacherId)
      .toArray()[0];
    return r ? (JSON.parse(r.agenda) as unknown[]) : null;
  }

  async saveTemplate(teacherId: string, name: string, agenda: unknown[]): Promise<string | null> {
    const n = this.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM templates WHERE teacher_id = ?`, teacherId)
      .one().n;
    if (n >= MAX_TEMPLATES) return null;
    const id = 't' + randomId(9).replace(/[-_]/g, 'x');
    this.sql.exec(
      `INSERT INTO templates (id, teacher_id, name, agenda, created_at) VALUES (?, ?, ?, ?, ?)`,
      id,
      teacherId,
      name,
      JSON.stringify(agenda),
      Date.now(),
    );
    return id;
  }

  async deleteTemplate(teacherId: string, id: string): Promise<void> {
    this.sql.exec(`DELETE FROM templates WHERE id = ? AND teacher_id = ?`, id, teacherId);
  }

  /* ---------- 共同講師 ---------- */

  /** 這位講師對這個場次的身分 */
  async access(sid: string, teacherId: string): Promise<'owner' | 'cohost' | null> {
    const r = this.sql
      .exec<{ teacher_id: string }>(`SELECT teacher_id FROM sessions WHERE id = ?`, sid)
      .toArray()[0];
    if (!r) return null;
    if (r.teacher_id === teacherId) return 'owner';
    const c = this.sql
      .exec(`SELECT 1 FROM cohosts WHERE sid = ? AND teacher_id = ?`, sid, teacherId)
      .toArray().length;
    return c ? 'cohost' : null;
  }

  async isCohostAnywhere(teacherId: string): Promise<boolean> {
    return (
      this.sql.exec(`SELECT 1 FROM cohosts WHERE teacher_id = ? LIMIT 1`, teacherId).toArray().length > 0
    );
  }

  async addCohost(sid: string, t: Teacher): Promise<void> {
    this.sql.exec(
      `INSERT INTO cohosts (sid, teacher_id, email, name, added_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(sid, teacher_id) DO UPDATE SET email = excluded.email, name = excluded.name`,
      sid,
      t.id,
      t.email.toLowerCase(),
      t.name,
      Date.now(),
    );
  }

  async removeCohost(sid: string, teacherId: string): Promise<void> {
    this.sql.exec(`DELETE FROM cohosts WHERE sid = ? AND teacher_id = ?`, sid, teacherId);
  }

  async listCohosts(sid: string): Promise<Cohost[]> {
    return this.sql
      .exec<{ teacher_id: string; email: string; name: string; added_at: number }>(
        `SELECT teacher_id, email, name, added_at FROM cohosts WHERE sid = ? ORDER BY added_at`,
        sid,
      )
      .toArray()
      .map((r) => ({ id: r.teacher_id, email: r.email, name: r.name, addedAt: r.added_at }));
  }

  /** 邀請連結的金鑰；reset = true 時換一把，舊連結立即失效 */
  async inviteKey(sid: string, reset = false): Promise<string> {
    const cur = this.sql.exec<{ key: string }>(`SELECT key FROM invites WHERE sid = ?`, sid).toArray()[0];
    if (cur && !reset) return cur.key;
    const key = randomId(9);
    this.sql.exec(`INSERT OR REPLACE INTO invites (sid, key) VALUES (?, ?)`, sid, key);
    return key;
  }

  async checkInviteKey(sid: string, key: string): Promise<boolean> {
    const cur = this.sql.exec<{ key: string }>(`SELECT key FROM invites WHERE sid = ?`, sid).toArray()[0];
    return !!cur && cur.key === key;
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
    const own = this.sql
      .exec<SessionDbRow>(`SELECT * FROM sessions WHERE teacher_id = ? ORDER BY updated_at DESC`, teacherId)
      .toArray()
      .map((r) => toRow(r));
    const shared = this.sql
      .exec<SessionDbRow & { owner_name: string | null }>(
        `SELECT s.*, t.name AS owner_name FROM cohosts c JOIN sessions s ON s.id = c.sid
         LEFT JOIN teachers t ON t.id = s.teacher_id WHERE c.teacher_id = ? ORDER BY s.updated_at DESC`,
        teacherId,
      )
      .toArray()
      .map((r) => toRow(r, 'cohost', r.owner_name ?? ''));
    return [...own, ...shared].sort((a, b) => b.updatedAt - a.updatedAt);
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
    this.sql.exec(`DELETE FROM cohosts WHERE sid = ?`, id);
    this.sql.exec(`DELETE FROM invites WHERE sid = ?`, id);
  }
}
