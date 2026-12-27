/**
 * 場次房間（規格第 4、6、7 節）：每個場次一個 Durable Object，是那場課唯一的裁判。
 * 所有 WebSocket 連到這裡，依序處理訊息、寫入自己的 SQLite、再每 100 毫秒合併廣播。
 * 所有權限判斷都在這裡，前端只是提示。使用 WebSocket Hibernation：沒有訊息時可以休眠。
 */
import { exportLabels, TYPE_EN } from './exportLabels';
import { DurableObject } from 'cloudflare:workers';
import {
  ACTIVITY_KIND,
  BoardConfig,
  GallerySubmit,
  type GalleryConfig,
  CommonSettings,
  MAX_IMAGE_BYTES,
  MAX_NOTES_PER_FRAME,
  MAX_OBJECTS_PER_PERSON_FRAME,
  MAX_STUDENT_IMAGES,
  NOTE_TEXT_MAX,
  OpenTextConfig,
  PollConfig,
  PollSubmit,
  QaConfig,
  QuadrantConfig,
  QuadrantSubmit,
  QuizConfig,
  QuizSubmit,
  RankingConfig,
  RankingSubmit,
  STICKERS,
  ScaleConfig,
  ScaleSubmit,
  TEXT_MAX,
  TextSubmit,
  WordcloudConfig,
  WordcloudSubmit,
  activityHeadline,
  defaultCommonFor,
  defaultConfig,
  normalizeWord,
  PULSE_TTL,
  parseClientMessage,
  parseConfig,
  toCsv,
  toXlsx,
  sheetNames,
  type XCell,
  type XRow,
  type XSheet,
  type ActivityStatus,
  type ActivityType,
  type ActivityView,
  type Agg,
  type AnyConfig,
  type BoardObj,
  type BoardOp,
  type CertResult,
  CertSettings,
  TimerLook,
  type ClientMessage,
  type ClientOpMessage,
  type Emote,
  type ErrCode,
  type Pulse,
  type IdentityMode,
  type Item,
  type Mine,
  type Role,
  type ServerMessage,
  type SessionState,
  type SessionStatus,
  type TextItem,
  type ThemeId,
  type Report,
  MAX_RESOURCES,
  MAX_RES_FILE_BYTES,
  ReviewSettings,
  type Resource,
  type ResPush,
  type ReviewInfo,
  type ReviewActivity,
} from '@irs/shared';
import type { Env } from './env';
import {
  arrange,
  canAdd,
  canTouch,
  checkPoll,
  checkRanking,
  checkScale,
  idFromOp,
  matchesIgnore,
  pollAgg,
  quadAgg,
  quizAgg,
  rankAgg,
  roundPt,
  scaleAgg,
  makeGroups,
  fillGroups,
  sniffImage,
  sniffDoc,
  safeFileName,
  reviewUntil,
  applyStatus,
  wordAgg,
  driveBackoff,
  driveFolderName,
  driveImageName,
  DRIVE_DELAY_MS,
  DRIVE_MIN_BYTES,
  roomLimits,
} from './logic';
import { createFolder, deleteFile, DriveError, folderAlive, uploadFile } from './drive';
import type { RoomUsage } from './directory';
import { RateLimiter } from './ratelimit';
import { randomId } from './token';

/** 合併廣播的間隔（規格：100–250 毫秒） */
const FLUSH_MS = 100;
/** 記住最近處理過的 op，重送時回同一個 ack */
const RECENT_ACKS = 3000;
/** 一個 SQL 查詢裡最多放幾個 id（Durable Object 的 SQLite 上限是 100 個參數，留 2 個給其他欄位） */
const MAX_SQL_IDS = 98;

interface Attachment {
  pid: string;
  role: Role;
  name: string;
  /** 講師正在看的活動；null = 跟著目前活動 */
  watch: string | null;
  /** 上次送出完整 view 的活動 */
  viewAid?: string | null;
  /** 上次送出完整現狀的提問牆 */
  wallAid?: string | null;
  /** 舞台憑證的金鑰版本 */
  k?: string;
}

export interface Meta {
  id: string;
  code: string;
  title: string;
  mode: IdentityMode;
  theme: ThemeId;
  status: SessionStatus;
  locked: boolean;
  current: string | null;
  ignoreWords: string[];
  ownerId: string;
  createdAt: number;
  stageKey: string;
  /** 脈動回饋與表情反應；舊場次沒有這個欄位 = 開放 */
  pulse?: boolean;
  bigQr?: boolean;
  /** 提問牆（QA 活動 id） */
  wall?: string | null;
  /** 舞台放大中的提問 */
  spot?: { aid: string; id: string; at: number } | null;
  /** 大計時器（毫秒）：endsAt = 進行中的結束時間；暫停時看 left */
  timer?: {
    total: number;
    endsAt: number | null;
    left: number;
    label: string;
    big: boolean;
    at: number;
    /** 時間到已經處理過（自動截止活動），避免重複 */
    done?: boolean;
  } | null;
  /** 大計時器的外觀與聲音（只存講師改過的欄位） */
  timerLook?: Partial<TimerLook>;
  /** 分組：組名、每個人的組別（0 起算）、舞台是否顯示名單 */
  groups?: { names: string[]; of: Record<string, number>; show: boolean; at: number } | null;
  /** 研習證明設定 */
  cert?: CertSettings | null;
  /** 課程資料（連結與檔案；檔案本身在 resfiles 表）；fid = 檔案 id */
  res?: (Resource & { fid?: string })[];
  /** 正在推播的課程資料 */
  push?: { id: string; at: number } | null;
  /** 課後複習頁設定（沒有 = 預設：開放 30 天、不公開活動結果） */
  review?: ReviewSettings;
  /** 最近一次結束研習的時間 */
  endedAt?: number | null;
  /** 這個場次在 Google 雲端硬碟的資料夾 */
  drive?: string;
}

interface ActRow {
  id: string;
  ord: number;
  type: ActivityType;
  title: string;
  status: ActivityStatus;
  common: CommonSettings;
  config: AnyConfig;
  closesAt: number | null;
}

type RespRow = {
  id: string;
  aid: string;
  pid: string;
  payload: string;
  word: string | null;
  hidden: number;
  pinned: number;
  answered: number;
  created_at: number;
};

type ObjRow = {
  id: string;
  aid: string;
  frame: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  data: string;
  pid: string;
  ver: number;
  locked: number;
  hidden: number;
  pinned: number;
};

type ObjMetaC = { aid: string; pid: string; locked: boolean; frame: string; kind: string };

class OpError extends Error {
  constructor(
    public code: ErrCode,
    msg?: string,
  ) {
    super(msg ?? code);
  }
}
const fail = (code: ErrCode, msg?: string): never => {
  throw new OpError(code, msg);
};

export class RoomDO extends DurableObject<Env> {
  private sql: SqlStorage;
  private meta: Meta | null = null;
  private acts = new Map<string, ActRow>();
  private names = new Map<string, { name: string; blocked: boolean }>();
  private seq = 0;

  /* 合併廣播用的「待送」清單 */
  private stateDirty = false;
  private presenceDirty = false;
  private aggDirty = new Set<string>();
  private viewDirty = new Set<string>();
  private itemsDirty = new Map<string, Set<string>>();
  private drags = new Map<string, Map<string, { x: number; y: number; from: WebSocket }>>();
  private editing = new Map<string, Map<string, { name: string; ws: WebSocket }>>();
  private editingDirty = new Set<string>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private closing = new Set<WebSocket>();

  private writeLimiter = new RateLimiter(10, 1000);
  private joinLimiter = new RateLimiter(1, 60_000);
  /** 體驗場次：還沒回報的寫入次數；今天的總次數用完時記下日期 */
  private demoOps = 0;
  private demoStop = '';
  private driveFails = 0;
  private dragLimiter = new RateLimiter(40, 1000);
  private emoteLimiter = new RateLimiter(3, 2000);
  private pulseDirty = false;
  private emotes = new Map<Emote, number>();
  private acks = new Map<string, ServerMessage>();
  private maxZ = new Map<string, number>();
  private objCache = new Map<string, ObjMetaC>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // 保活不喚醒 DO、不算請求
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    ctx.blockConcurrencyWhile(async () => this.load());
  }

  private load() {
    const s = this.sql;
    s.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS participants (
      pid TEXT PRIMARY KEY, name TEXT NOT NULL, blocked INTEGER NOT NULL DEFAULT 0,
      first_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`);
    // 研習證明上的姓名（匿名場次由學員自己填）；舊場次補欄位
    try {
      s.exec(`ALTER TABLE participants ADD COLUMN cert_name TEXT`);
    } catch {
      /* 已經有了 */
    }
    s.exec(`CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY, ord REAL NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL,
      common TEXT NOT NULL, config TEXT NOT NULL, closes_at INTEGER, created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL)`);
    // single = 1：每人每活動一筆（投票、量表），用唯一索引強制，不靠前端判斷
    s.exec(`CREATE TABLE IF NOT EXISTS responses (
      id TEXT PRIMARY KEY, aid TEXT NOT NULL, pid TEXT NOT NULL, single INTEGER NOT NULL DEFAULT 0,
      payload TEXT NOT NULL, word TEXT, hidden INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0,
      answered INTEGER NOT NULL DEFAULT 0, ver INTEGER NOT NULL DEFAULT 1, schema INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    s.exec(`CREATE INDEX IF NOT EXISTS responses_aid ON responses (aid, pid)`);
    s.exec(`CREATE UNIQUE INDEX IF NOT EXISTS responses_one ON responses (aid, pid) WHERE single = 1`);
    s.exec(`CREATE TABLE IF NOT EXISTS reactions (
      aid TEXT NOT NULL, target TEXT NOT NULL, pid TEXT NOT NULL, PRIMARY KEY (aid, target, pid))`);
    s.exec(
      `CREATE TABLE IF NOT EXISTS hidden_words (aid TEXT NOT NULL, word TEXT NOT NULL, PRIMARY KEY (aid, word))`,
    );
    s.exec(`CREATE TABLE IF NOT EXISTS board_objects (
      id TEXT PRIMARY KEY, aid TEXT NOT NULL, frame TEXT NOT NULL, kind TEXT NOT NULL,
      x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL, z INTEGER NOT NULL,
      data TEXT NOT NULL, pid TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 1,
      locked INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0,
      schema INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    s.exec(`CREATE INDEX IF NOT EXISTS board_aid ON board_objects (aid, frame)`);
    // 作品牆的星星：每人對每件作品一筆，可以改
    s.exec(`CREATE TABLE IF NOT EXISTS ratings (
      aid TEXT NOT NULL, target TEXT NOT NULL, pid TEXT NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (aid, target, pid))`);
    // 講師（或開放時的學員）上傳的圖片；規格原本放 R2，這裡先放房間的 SQLite（不必另外開通 R2）
    s.exec(`CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY, aid TEXT NOT NULL, pid TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
      data BLOB NOT NULL, created_at INTEGER NOT NULL)`);
    // 課程資料的檔案（PDF、Office、圖片，最大 10 MB）：SQLite 一格放不下，切成 1 MB 一段
    s.exec(`CREATE TABLE IF NOT EXISTS resfiles (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS resparts (
      id TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, part))`);
    // 搬到 Google 雲端硬碟的檔案：drive_id 有值，內容清空；刪除時先排進 drive_trash
    for (const t of ['files', 'resfiles'])
      try {
        s.exec(`ALTER TABLE ${t} ADD COLUMN drive_id TEXT`);
      } catch {
        /* 已經有了 */
      }
    s.exec(`CREATE TABLE IF NOT EXISTS drive_trash (id TEXT PRIMARY KEY)`);
    // 脈動回饋：每人一筆，蓋掉舊的
    s.exec(`CREATE TABLE IF NOT EXISTS pulse (pid TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)`);
    // 抽籤紀錄
    s.exec(`CREATE TABLE IF NOT EXISTS picks (pid TEXT NOT NULL, at INTEGER NOT NULL)`);
    s.exec(
      `CREATE TABLE IF NOT EXISTS audit_log (at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT)`,
    );

    const m = s.exec<{ v: string }>(`SELECT v FROM meta WHERE k = 'meta'`).toArray()[0];
    this.meta = m ? (JSON.parse(m.v) as Meta) : null;
    for (const r of s.exec<{
      id: string;
      ord: number;
      type: string;
      title: string;
      status: string;
      common: string;
      config: string;
      closes_at: number | null;
    }>(`SELECT * FROM activities ORDER BY ord`)) {
      this.acts.set(r.id, {
        id: r.id,
        ord: r.ord,
        type: r.type as ActivityType,
        title: r.title,
        status: r.status as ActivityStatus,
        common: JSON.parse(r.common),
        config: JSON.parse(r.config),
        closesAt: r.closes_at,
      });
    }
    for (const r of s.exec<{ pid: string; name: string; blocked: number }>(
      `SELECT pid, name, blocked FROM participants`,
    ))
      this.names.set(r.pid, { name: r.name, blocked: !!r.blocked });
  }

  private saveMeta() {
    this.sql.exec(`INSERT OR REPLACE INTO meta (k, v) VALUES ('meta', ?)`, JSON.stringify(this.meta));
  }

  /* ================= 由 Worker 呼叫的 RPC ================= */

  async init(
    m: Omit<Meta, 'status' | 'locked' | 'current' | 'ignoreWords' | 'createdAt' | 'stageKey'>,
  ): Promise<Meta> {
    if (this.meta) return this.meta;
    this.meta = {
      ...m,
      status: 'live',
      locked: false,
      current: null,
      ignoreWords: [],
      createdAt: Date.now(),
      stageKey: randomId(9),
    };
    this.saveMeta();
    this.sql.exec(`INSERT OR REPLACE INTO meta (k, v) VALUES ('schema', '1')`);
    return this.meta;
  }

  async info(): Promise<Meta | null> {
    return this.meta;
  }

  /** 學員加入時登記（實名存姓名，匿名存隨機代號）；被封鎖回傳 false */
  async register(pid: string, name: string): Promise<{ ok: boolean; count: number; full?: boolean }> {
    const ex = this.names.get(pid);
    if (ex?.blocked) return { ok: false, count: this.names.size };
    if (!ex && this.names.size >= roomLimits(this.isDemo).people)
      return { ok: false, count: this.names.size, full: true };
    // 同一台裝置一分鐘內重複進來：不用再寫一次
    if (!this.joinLimiter.allow(pid) && ex) return { ok: true, count: this.names.size };
    const now = Date.now();
    this.sql.exec(
      `INSERT INTO participants (pid, name, first_at, last_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(pid) DO UPDATE SET last_at = excluded.last_at`,
      pid,
      name,
      now,
      now,
    );
    if (!ex) this.names.set(pid, { name, blocked: false });
    this.presenceDirty = true;
    this.scheduleFlush();
    return { ok: true, count: this.names.size };
  }

  async setStatus(status: SessionStatus): Promise<void> {
    if (!this.meta) return;
    applyStatus(this.meta, status, Date.now());
    this.saveMeta();
    this.markState();
  }

  async setCode(code: string): Promise<void> {
    if (!this.meta) return;
    this.meta.code = code;
    this.saveMeta();
    this.markState();
  }

  async setTitle(title: string): Promise<void> {
    if (!this.meta) return;
    this.meta.title = title;
    this.saveMeta();
    this.markState();
  }

  /** 重新產生舞台金鑰，舊的舞台連結立即失效 */
  async resetStage(): Promise<string> {
    if (!this.meta) throw new Error('no room');
    this.meta.stageKey = randomId(9);
    this.saveMeta();
    for (const ws of this.ctx.getWebSockets('stage')) {
      this.send(ws, { t: 'bye', reason: 'stage_reset' });
      try {
        ws.close(4001, 'stage reset');
      } catch {}
    }
    return this.meta.stageKey;
  }

  /** 共同講師被移除：已開著的主控台連線立即切斷（之後拿不到新票券，不會再連回來） */
  async kickHost(pid: string): Promise<void> {
    for (const ws of this.ctx.getWebSockets('host')) {
      if ((ws.deserializeAttachment() as Attachment).pid !== pid) continue;
      try {
        ws.close(4001, 'removed');
      } catch {}
    }
  }

  /** 議程（複製場次用，不帶學員資料） */
  async agendaDefs(): Promise<
    { type: ActivityType; title: string; common: CommonSettings; config: AnyConfig }[]
  > {
    return this.sortedActs().map((a) => {
      let config = a.config;
      if (a.type === 'board') {
        const b = config as BoardConfig;
        // 圖片存在原本的房間，不帶過去
        config = { ...b, revealed: false, page: 0, frames: b.frames.map(({ img: _i, ...f }) => f) };
      }
      return { type: a.type, title: a.title, common: a.common, config };
    });
  }

  async importAgenda(
    defs: { type: ActivityType; title: string; common: CommonSettings; config: AnyConfig }[],
  ) {
    let ord = 1;
    for (const d of defs) {
      const cfg = parseConfig(d.type, d.config);
      if (!cfg) continue;
      this.insertActivity(randomId(6), ord++, d.type, d.title, CommonSettings.parse(d.common ?? {}), cfg);
    }
    this.markState();
  }

  /** 刪除整場：關閉所有連線並清除這個房間的全部資料 */
  async destroy(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { t: 'bye', reason: 'deleted' });
      try {
        ws.close(4004, 'deleted');
      } catch {}
    }
    if (this.meta) {
      // 刪掉資料夾就會連同裡面的檔案；早先從別的資料夾搬來的另外列
      const ids = [
        ...(this.meta.drive ? [this.meta.drive] : []),
        ...this.sql
          .exec<{ id: string }>(
            `SELECT drive_id AS id FROM files WHERE drive_id IS NOT NULL
             UNION SELECT drive_id FROM resfiles WHERE drive_id IS NOT NULL UNION SELECT id FROM drive_trash`,
          )
          .toArray()
          .map((r) => r.id),
      ];
      await this.dir.roomGone(this.meta.id, ids);
    }
    this.meta = null;
    this.acts.clear();
    this.names.clear();
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  /* ---------- 匯出 ---------- */

  /** 這次匯出的語言（講師介面選英文時，Excel／CSV 的標題用英文） */
  private xlang: 'zh' | 'en' = 'zh';
  private get L() {
    return exportLabels(this.xlang);
  }

  private displayName(pid: string): string {
    if (pid.startsWith('host')) return this.L('講師');
    return this.names.get(pid)?.name ?? '';
  }

  /** 一個活動的明細表（CSV 與 Excel 共用） */
  private activityRows(a: ActRow): XRow[] {
    const rows: XRow[] = [];
    if (a.type === 'segment') return rows;
    const row = (...cells: XCell[]) => rows.push({ cells });
    const head = (...cells: XCell[]) => rows.push({ cells, style: 'head' });
    const fmt = (t: number) => new Date(t + 8 * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
    if (a.type === 'board') {
      const cfg = a.config as BoardConfig;
      head(
        this.L('頁'),
        this.L('類型'),
        this.L('文字'),
        this.L('顏色'),
        this.L('作者'),
        this.L('隱藏'),
        this.L('時間'),
      );
      const objs = this.sql
        .exec<ObjRow & { created_at: number }>(
          `SELECT * FROM board_objects WHERE aid = ? AND kind IN ('note', 'text') ORDER BY frame, created_at`,
          a.id,
        )
        .toArray();
      for (const o of objs) {
        const d = JSON.parse(o.data) as { text?: string; color?: string };
        const page = cfg.frames.findIndex((f) => f.id === o.frame) + 1;
        row(
          page,
          o.kind === 'note' ? this.L('便利貼') : this.L('文字'),
          d.text ?? '',
          d.color ?? '',
          this.displayName(o.pid),
          o.hidden ? this.L('是') : '',
          fmt(o.created_at),
        );
      }
      return rows;
    }
    const resp = this.sql
      .exec<RespRow>(`SELECT * FROM responses WHERE aid = ? ORDER BY created_at`, a.id)
      .toArray();
    if (a.type === 'ranking') {
      const cfg = a.config as RankingConfig;
      const all = resp.map((r) => (JSON.parse(r.payload) as { order: number[] }).order);
      const agg = rankAgg(cfg, all);
      head(this.L('選項'), this.L('平均名次'), ...cfg.options.map((_, i) => this.L.rankCount(i + 1)));
      cfg.options.forEach((o, i) => row(o, agg.avg[i] ?? null, ...agg.dist[i]!));
      row(this.L('作答人數'), agg.n);
      row();
      head(this.L('時間'), this.L('參與者'), ...cfg.options.map((_, i) => this.L.rank(i + 1)));
      resp.forEach((r, i) =>
        row(fmt(r.created_at), this.displayName(r.pid), ...all[i]!.map((o) => cfg.options[o] ?? '')),
      );
    } else if (a.type === 'quadrant') {
      const cfg = a.config as QuadrantConfig;
      const pts = resp.map((r) => (JSON.parse(r.payload) as { pt: [number, number] }).pt);
      if (pts.length) {
        const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        head('', this.L.axis(cfg.xLabel), this.L.axis(cfg.yLabel));
        row(this.L('平均位置'), Math.round(mx * 100), Math.round(my * 100));
        row(this.L('作答人數'), pts.length);
        row();
      }
      head(this.L('時間'), this.L('參與者'), this.L.axis(cfg.xLabel), this.L.axis(cfg.yLabel));
      resp.forEach((r, i) =>
        row(
          fmt(r.created_at),
          this.displayName(r.pid),
          Math.round(pts[i]![0] * 100),
          Math.round(pts[i]![1] * 100),
        ),
      );
    } else if (a.type === 'quiz') {
      const cfg = a.config as QuizConfig;
      const ch = resp.map((r) => (JSON.parse(r.payload) as { choice: number }).choice);
      const agg = quizAgg(cfg, ch, true);
      head(this.L('選項'), this.L('人數'), this.L('正確答案'));
      cfg.options.forEach((o, i) => row(o, agg.counts[i] ?? 0, i === cfg.correct ? '✓' : ''));
      row(this.L('作答人數'), agg.voters);
      row(this.L('答對人數'), agg.right ?? 0);
      row(this.L('答對率'), agg.voters ? `${Math.round(((agg.right ?? 0) / agg.voters) * 100)}%` : '—');
      row();
      head(this.L('時間'), this.L('參與者'), this.L('選擇'), this.L('答對'));
      resp.forEach((r, i) =>
        row(
          fmt(r.created_at),
          this.displayName(r.pid),
          cfg.options[ch[i]!] ?? '',
          ch[i] === cfg.correct ? this.L('是') : '',
        ),
      );
    } else if (a.type === 'poll') {
      const cfg = a.config as PollConfig;
      const agg = pollAgg(
        cfg,
        resp.map((r) => (JSON.parse(r.payload) as { choices: number[] }).choices),
      );
      head(this.L('選項'), this.L('票數'), this.L('比例'));
      cfg.options.forEach((o, i) =>
        row(
          o,
          agg.counts[i] ?? 0,
          agg.voters ? `${Math.round(((agg.counts[i] ?? 0) / agg.voters) * 100)}%` : '—',
        ),
      );
      row(this.L('投票人數'), agg.voters);
      row();
      head(this.L('時間'), this.L('參與者'), this.L('選擇'));
      for (const r of resp) {
        const ch = (JSON.parse(r.payload) as { choices: number[] }).choices
          .map((c) => cfg.options[c])
          .join(this.L('、'));
        row(fmt(r.created_at), this.displayName(r.pid), ch);
      }
    } else if (a.type === 'gallery') {
      const rt = this.ratingsOf(a.id);
      head(
        this.L('時間'),
        this.L('參與者'),
        this.L('說明'),
        this.L('平均星數'),
        this.L('評分人數'),
        this.L('圖片'),
        this.L('連結'),
        this.L('隱藏'),
      );
      for (const r of resp) {
        const g = JSON.parse(r.payload) as { text: string; img?: string; url?: string };
        const m = [...(rt.get(r.id)?.values() ?? [])];
        row(
          fmt(r.created_at),
          this.displayName(r.pid),
          g.text,
          m.length ? Math.round((m.reduce((x, y) => x + y, 0) / m.length) * 10) / 10 : '',
          m.length,
          g.img ? `/f/${this.meta!.id}/${g.img}` : '',
          g.url ?? '',
          r.hidden ? this.L('是') : '',
        );
      }
    } else if (a.type === 'scale') {
      const cfg = a.config as ScaleConfig;
      const all = resp.map((r) => (JSON.parse(r.payload) as { ratings: (number | null)[] }).ratings);
      const agg = scaleAgg(cfg, all);
      head(
        this.L('項目'),
        this.L('平均'),
        this.L('人數'),
        ...Array.from({ length: cfg.max }, (_, i) => this.L.points(i + 1)),
      );
      cfg.items.forEach((it, i) => {
        const x = agg.items[i]!;
        row(it, x.avg, x.n, ...x.dist);
      });
      row();
      head(this.L('時間'), this.L('參與者'), ...cfg.items);
      resp.forEach((r, i) => row(fmt(r.created_at), this.displayName(r.pid), ...all[i]!));
    } else {
      const likes = new Map<string, number>();
      for (const r of this.sql.exec<{ target: string; n: number }>(
        `SELECT target, COUNT(*) AS n FROM reactions WHERE aid = ? GROUP BY target`,
        a.id,
      ))
        likes.set(r.target, r.n);
      if (a.type === 'wordcloud') {
        // 先給每個詞的人數，再給明細
        const hidden = new Set(
          this.sql
            .exec<{ word: string }>(`SELECT word FROM hidden_words WHERE aid = ?`, a.id)
            .toArray()
            .map((r) => r.word),
        );
        const tally = new Map<string, { w: string; n: number }>();
        for (const r of resp) {
          const key = r.word ?? '';
          const p = JSON.parse(r.payload) as { w?: string };
          const cur = tally.get(key) ?? { w: p.w ?? key, n: 0 };
          cur.n++;
          tally.set(key, cur);
        }
        head(this.L('詞'), this.L('人數'), this.L('隱藏'));
        [...tally.entries()]
          .sort((x, y) => y[1].n - x[1].n)
          .forEach(([k, v]) => row(v.w, v.n, hidden.has(k) ? this.L('是') : ''));
        row();
      }
      head(
        ...(a.type === 'wordcloud'
          ? [this.L('時間'), this.L('參與者'), this.L('詞'), this.L('隱藏')]
          : a.type === 'qa'
            ? [
                this.L('時間'),
                this.L('參與者'),
                this.L('問題'),
                this.L('贊同'),
                this.L('已回答'),
                this.L('置頂'),
                this.L('隱藏'),
              ]
            : [
                this.L('時間'),
                this.L('參與者'),
                this.L('題目'),
                this.L('回覆'),
                this.L('讚'),
                this.L('隱藏'),
              ]),
      );
      for (const r of resp) {
        const p = JSON.parse(r.payload) as { text?: string; w?: string; prompt?: string };
        const hid = r.hidden ? this.L('是') : '';
        if (a.type === 'wordcloud') row(fmt(r.created_at), this.displayName(r.pid), p.w ?? '', hid);
        else if (a.type === 'qa')
          row(
            fmt(r.created_at),
            // 匿名提問：匯出也不留名字
            (a.config as QaConfig).anonymous === true ? '' : this.displayName(r.pid),
            p.text ?? '',
            likes.get(r.id) ?? 0,
            r.answered ? this.L('是') : '',
            r.pinned ? this.L('是') : '',
            hid,
          );
        else
          row(
            fmt(r.created_at),
            this.displayName(r.pid),
            p.prompt ?? '',
            p.text ?? '',
            likes.get(r.id) ?? 0,
            hid,
          );
      }
    }
    return rows;
  }

  /** 每個活動一份 CSV；沒指定活動就整場合併成一份 */
  async exportCsv(aid?: string, lang: 'zh' | 'en' = 'zh'): Promise<{ filename: string; csv: string } | null> {
    if (!this.meta) return null;
    this.xlang = lang;
    const list = aid ? [this.acts.get(aid)].filter((a): a is ActRow => !!a) : this.sortedActs();
    if (aid && !list.length) return null;
    const rows: XCell[][] = [];
    list.forEach((a, i) => {
      if (i) rows.push([]);
      rows.push([`#${i + 1} ${typeLabel(a.type, this.xlang)}`, headOf(a, this.xlang)]);
      for (const r of this.activityRows(a)) rows.push(r.cells);
    });
    const base = aid ? `${this.meta.title}-${idx(list[0]!, this.sortedActs())}` : this.meta.title;
    return { filename: `${base}.csv`, csv: toCsv(rows) };
  }

  /** 整場 Excel：第一頁總覽、第二頁參與者，之後每個活動一頁 */
  async exportXlsx(lang: 'zh' | 'en' = 'zh'): Promise<{ filename: string; data: Uint8Array } | null> {
    if (!this.meta) return null;
    this.xlang = lang;
    const fmt = (t: number) => new Date(t + 8 * 3600_000).toISOString().replace('T', ' ').slice(0, 16);
    const acts = this.sortedActs();
    const counts = this.counts();
    const status: Record<string, string> = {
      draft: this.L('草稿'),
      open: this.L('開放作答'),
      closed: this.L('已截止'),
      revealed: this.L('已公布'),
    };
    const overview: XRow[] = [
      { cells: [this.meta.title], style: 'title' },
      { cells: [this.L('建立時間'), fmt(this.meta.createdAt)] },
      { cells: [this.L('匯出時間'), fmt(Date.now())] },
      { cells: [this.L('參與人數'), this.names.size] },
      { cells: [this.L('身分'), this.meta.mode === 'named' ? this.L('實名') : this.L('匿名')] },
      { cells: [] },
      {
        cells: [
          '#',
          this.L('類型'),
          this.L('題目'),
          this.L('狀態'),
          this.L('參與／物件數'),
          this.L('工作表'),
        ],
        style: 'head',
      },
    ];
    const sheetTitle = (a: ActRow, i: number) =>
      `${i + 1} ${typeLabel(a.type, this.xlang)} ${headOf(a, this.xlang)}`;
    const names = sheetNames([this.L('總覽'), this.L.people, ...acts.map(sheetTitle)]);
    acts.forEach((a, i) =>
      overview.push({
        cells: [
          i + 1,
          typeLabel(a.type, this.xlang),
          headOf(a, this.xlang),
          status[a.status] ?? a.status,
          counts.get(a.id) ?? 0,
          names[i + 2],
        ],
      }),
    );
    const per = new Map<string, number>();
    for (const r of this.sql.exec<{ pid: string; n: number }>(
      `SELECT pid, COUNT(*) AS n FROM responses GROUP BY pid`,
    ))
      per.set(r.pid, r.n);
    for (const r of this.sql.exec<{ pid: string; n: number }>(
      `SELECT pid, COUNT(*) AS n FROM board_objects GROUP BY pid`,
    ))
      per.set(r.pid, (per.get(r.pid) ?? 0) + r.n);
    const people: XRow[] = [
      { cells: [this.L.people], style: 'title' },
      {
        cells: [
          this.L('名稱'),
          this.L('加入時間'),
          this.L('最後活動'),
          this.L('作答與貼文數'),
          this.L('已封鎖'),
        ],
        style: 'head',
      },
      ...this.sql
        .exec<{ pid: string; name: string; blocked: number; first_at: number; last_at: number }>(
          `SELECT * FROM participants ORDER BY first_at`,
        )
        .toArray()
        .map((p) => ({
          cells: [
            p.name,
            fmt(p.first_at),
            fmt(p.last_at),
            per.get(p.pid) ?? 0,
            p.blocked ? this.L('是') : '',
          ],
        })),
    ];
    const sheets: XSheet[] = [
      { name: names[0]!, rows: overview },
      { name: names[1]!, rows: people },
      ...acts.map((a, i) => ({
        name: names[i + 2]!,
        rows: [
          {
            cells: [
              `#${i + 1} ${typeLabel(a.type, this.xlang)}${headOf(a, this.xlang) ? this.L.colon + headOf(a, this.xlang) : ''}`,
            ],
            style: 'title' as const,
          },
          { cells: [] },
          ...this.activityRows(a),
        ],
      })),
    ];
    return { filename: `${this.meta.title}.xlsx`, data: toXlsx(sheets) };
  }

  /** 整場完整備份（JSON） */
  async exportJson(): Promise<unknown> {
    if (!this.meta) return null;
    const all = (q: string) => this.sql.exec(q).toArray();
    const { stageKey: _k, drive: _d, ...meta } = this.meta;
    const anon = new Set(
      this.sortedActs()
        .filter((a) => a.type === 'qa' && (a.config as QaConfig).anonymous === true)
        .map((a) => a.id),
    );
    return {
      format: 'brainhole-session',
      version: 1,
      exportedAt: Date.now(),
      meta,
      activities: this.sortedActs(),
      participants: all(`SELECT * FROM participants`),
      // 匿名提問：備份也不留是誰問、誰按的
      responses: all(`SELECT * FROM responses`).map((r) => (anon.has(String(r.aid)) ? { ...r, pid: '' } : r)),
      reactions: all(`SELECT * FROM reactions`).map((r) => (anon.has(String(r.aid)) ? { ...r, pid: '' } : r)),
      hiddenWords: all(`SELECT * FROM hidden_words`),
      boardObjects: all(`SELECT * FROM board_objects`),
      files: all(`SELECT id, aid, pid, mime, size, created_at FROM files`),
      audit: all(`SELECT * FROM audit_log`),
    };
  }

  /* ---------- 儲存空間與 Google 雲端硬碟 ---------- */

  private get dir() {
    return this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName('dir'));
  }
  private get isDemo(): boolean {
    return !!this.meta?.ownerId.startsWith('demo:');
  }

  /** 本機測試用假的 Google 時不必等 */
  private get moveDelay() {
    return this.env.DEV_LOGIN === '1' && this.env.GOOGLE_MOCK ? 500 : DRIVE_DELAY_MS;
  }

  private usage(): RoomUsage {
    const r = this.sql
      .exec<{ drive: number; n: number }>(
        `SELECT COALESCE(SUM(size), 0) AS drive, COUNT(*) AS n FROM (
           SELECT size FROM files WHERE drive_id IS NOT NULL
           UNION ALL SELECT size FROM resfiles WHERE drive_id IS NOT NULL)`,
      )
      .one();
    return { cf: this.sql.databaseSize, drive: r.drive, n: r.n };
  }

  /** 上傳前檢查場次與全站空間；回傳 null 表示不能存 */
  private async roomFor(bytes: number): Promise<{ drive: boolean } | null> {
    const u = this.usage();
    if (u.cf + bytes > roomLimits(this.isDemo).bytes) return null;
    const r = await this.dir.canStore(this.meta!.id, u, this.isDemo, bytes);
    return r.ok ? { drive: r.drive } : null;
  }

  /** 每天一次由目錄呼叫：回報用量，有還沒搬的檔案就開始搬 */
  async sweep(): Promise<RoomUsage | null> {
    if (!this.meta) return null;
    if (!this.isDemo && (this.nextMove() || this.hasTrash())) await this.scheduleAlarm(Date.now() + 1000);
    return this.usage();
  }

  private hasTrash(): boolean {
    return this.sql.exec(`SELECT 1 FROM drive_trash LIMIT 1`).toArray().length > 0;
  }

  /** 刪除圖片（where 接在 DELETE 後面）；已搬到硬碟的排隊從硬碟刪掉 */
  private dropFiles(where: string, ...args: string[]) {
    this.sql.exec(
      `INSERT OR IGNORE INTO drive_trash (id) SELECT drive_id FROM files WHERE drive_id IS NOT NULL AND (${where})`,
      ...args,
    );
    this.sql.exec(`DELETE FROM files WHERE ${where}`, ...args);
    if (this.hasTrash()) void this.scheduleAlarm(Date.now() + 1000);
  }

  /** 下一個該搬到硬碟的檔案（最早上傳的先搬） */
  private nextMove(): {
    table: 'files' | 'resfiles';
    id: string;
    name: string;
    mime: string;
    at: number;
  } | null {
    const f = this.sql
      .exec<{ id: string; aid: string; mime: string; created_at: number }>(
        `SELECT id, aid, mime, created_at FROM files WHERE drive_id IS NULL AND size >= ? ORDER BY created_at LIMIT 1`,
        DRIVE_MIN_BYTES,
      )
      .toArray()[0];
    // 課程資料：只搬已經加進清單的（沒加的一天後會清掉）
    const used = new Set((this.meta!.res ?? []).map((r) => r.fid).filter(Boolean));
    const r = this.sql
      .exec<{ id: string; name: string; mime: string; created_at: number }>(
        `SELECT id, name, mime, created_at FROM resfiles WHERE drive_id IS NULL AND size >= ? ORDER BY created_at`,
        DRIVE_MIN_BYTES,
      )
      .toArray()
      .find((x) => used.has(x.id));
    if (r && (!f || r.created_at < f.created_at))
      return { table: 'resfiles', id: r.id, name: r.name, mime: r.mime, at: r.created_at };
    if (!f) return null;
    const a = this.acts.get(f.aid);
    const title = f.aid === 'cert' ? '研習證明底圖' : a ? activityHeadline(a) : '';
    return {
      table: 'files',
      id: f.id,
      name: driveImageName(title, f.id, f.mime),
      mime: f.mime,
      at: f.created_at,
    };
  }

  /**
   * 在背景把檔案搬到硬碟、清掉硬碟上已刪除的檔案。一次只做幾個，busyAt 之前要留時間給計時器。
   * 搬成功才清掉 Cloudflare 上的內容；任何一步失敗，檔案都還在原處，之後再試。
   */
  private async driveWork(busyAt: number): Promise<void> {
    if (!this.meta || this.isDemo) return;
    if (!this.nextMove() && !this.hasTrash()) return;
    if (busyAt - Date.now() < 30_000) return this.scheduleAlarm(busyAt + 1000);
    const token = await this.dir.driveTarget();
    // 沒連接或暫停：等擁有者連接後（或每天一次）目錄會再叫
    if (!token) return;
    let moved = 0;
    try {
      for (const { id } of this.sql.exec<{ id: string }>(`SELECT id FROM drive_trash LIMIT 10`).toArray()) {
        await deleteFile(this.env, token, id);
        if (!this.meta) return;
        this.sql.exec(`DELETE FROM drive_trash WHERE id = ?`, id);
      }
      let folder: string | null = null;
      for (; moved < 4; moved++) {
        const f = this.meta && this.nextMove();
        if (!f || f.at + this.moveDelay > Date.now()) break;
        folder ??= await this.driveFolder(token);
        if (!folder) break;
        await this.moveFile(f, token, folder);
      }
      this.driveFails = 0;
    } catch (e) {
      const code = e instanceof DriveError ? e.code : 'failed';
      if (code === 'full') await this.dir.driveResult('full');
      if (code === 'auth') await this.dir.driveToken(token);
      console.warn('drive', code);
      if (this.meta) await this.scheduleAlarm(Date.now() + driveBackoff(++this.driveFails));
      return;
    }
    if (!this.meta) return;
    if (moved) await this.dir.driveResult(null);
    await this.dir.setUsage(this.meta.id, this.usage());
    if (!this.meta) return;
    const next = this.nextMove();
    if (this.hasTrash()) await this.scheduleAlarm(Date.now() + 1000);
    else if (next) await this.scheduleAlarm(Math.max(Date.now() + 1000, next.at + this.moveDelay));
  }

  /**
   * 這個場次在硬碟的資料夾；沒有就建立。每次搬之前都確認還在：
   * 丟進垃圾桶的資料夾仍然可以寫入，但 30 天後會連同新檔案一起消失。
   */
  private async driveFolder(token: string): Promise<string | null> {
    const cur = this.meta!.drive;
    if (cur && (await folderAlive(this.env, token, cur))) return this.meta ? cur : null;
    const root = await this.dir.driveRoot();
    if (!root || !this.meta) return null;
    const id = await createFolder(this.env, token, driveFolderName(this.meta), root);
    if (!this.meta) {
      await this.dir.roomGone('', [id]);
      return null;
    }
    this.meta.drive = id;
    this.saveMeta();
    return id;
  }

  private async moveFile(
    f: { table: 'files' | 'resfiles'; id: string; name: string; mime: string },
    token: string,
    folder: string,
  ): Promise<void> {
    const data = this.sql
      .exec<{ data: ArrayBuffer }>(
        f.table === 'files'
          ? `SELECT data FROM files WHERE id = ?`
          : `SELECT data FROM resparts WHERE id = ? ORDER BY part`,
        f.id,
      )
      .toArray()
      .map((r) => r.data);
    // 等資料夾時檔案剛好被刪掉
    if (!data.length) return;
    const drive = await uploadFile(this.env, token, {
      folder,
      name: f.name,
      mime: f.mime,
      data,
    });
    // 上傳時整場被刪掉：硬碟上那份也要刪
    if (!this.meta) return this.dir.roomGone('', [drive]);
    const still = this.sql.exec(`SELECT 1 FROM ${f.table} WHERE id = ?`, f.id).toArray().length;
    if (!still) {
      this.sql.exec(`INSERT OR IGNORE INTO drive_trash (id) VALUES (?)`, drive);
      return;
    }
    this.ctx.storage.transactionSync(() => {
      if (f.table === 'files')
        this.sql.exec(`UPDATE files SET drive_id = ?, data = x'' WHERE id = ?`, drive, f.id);
      else {
        this.sql.exec(`UPDATE resfiles SET drive_id = ? WHERE id = ?`, drive, f.id);
        this.sql.exec(`DELETE FROM resparts WHERE id = ?`, f.id);
      }
    });
  }

  /* ---------- 圖片 ---------- */

  /**
   * 上傳一張圖片到白板活動。講師隨時可以；學員要講師開放「學員可上傳圖片」、活動開放中，
   * 而且每人每個白板最多 MAX_STUDENT_IMAGES 張。
   */
  async putFile(
    aid: string,
    pid: string,
    role: Role,
    bytes: ArrayBuffer,
  ): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    if (!this.meta) return { ok: false, error: 'not_found' };
    const space =
      bytes.byteLength <= MAX_IMAGE_BYTES ? await this.roomFor(bytes.byteLength) : { drive: false };
    if (!space) return { ok: false, error: 'limit' };
    if (!this.meta) return { ok: false, error: 'not_found' };
    // 研習證明底圖：只有講師能傳
    const certBg = aid === 'cert';
    if (certBg && role !== 'host') return { ok: false, error: 'forbidden' };
    const a = certBg ? null : this.acts.get(aid);
    if (!certBg && (!a || (a.type !== 'board' && a.type !== 'gallery')))
      return { ok: false, error: 'not_found' };
    if (bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: 'too_large' };
    const mime = sniffImage(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
    if (!mime) return { ok: false, error: 'bad_type' };
    if (role === 'stage') return { ok: false, error: 'forbidden' };
    if (role === 'participant') {
      if (this.names.get(pid)?.blocked) return { ok: false, error: 'forbidden' };
      if (this.meta.status !== 'live' || a!.status !== 'open') return { ok: false, error: 'closed' };
      const n = this.sql
        .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM files WHERE aid = ? AND pid = ?`, aid, pid)
        .one().n;
      if (a!.type === 'gallery') {
        // 每件作品兩個檔（原圖＋縮圖），多留一點給重新上傳
        if (n >= (a!.config as GalleryConfig).perPerson * 2 + 4) return { ok: false, error: 'limit' };
      } else {
        const cfg = a!.config as BoardConfig;
        if (!cfg.studentImages || cfg.mode === 'readonly') return { ok: false, error: 'forbidden' };
        if (n >= MAX_STUDENT_IMAGES) return { ok: false, error: 'limit' };
      }
    }
    // 每個場次的圖片總量上限 200 MB
    const total = this.sql.exec<{ n: number | null }>(`SELECT SUM(size) AS n FROM files`).one().n ?? 0;
    if (total + bytes.byteLength > 200 * 1024 * 1024) return { ok: false, error: 'limit' };
    const id = randomId(15);
    this.sql.exec(
      `INSERT INTO files (id, aid, pid, mime, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      aid,
      pid,
      mime,
      bytes.byteLength,
      bytes,
      Date.now(),
    );
    if (space.drive && bytes.byteLength >= DRIVE_MIN_BYTES)
      await this.scheduleAlarm(Date.now() + this.moveDelay);
    return { ok: true, id };
  }

  async getFile(
    id: string,
  ): Promise<({ mime: string } & ({ data: ArrayBuffer } | { drive: string })) | null> {
    if (!this.meta) return null;
    const r = this.sql
      .exec<{ mime: string; data: ArrayBuffer; drive_id: string | null }>(
        `SELECT mime, data, drive_id FROM files WHERE id = ?`,
        id,
      )
      .toArray()[0];
    if (!r) return null;
    return r.drive_id ? { mime: r.mime, drive: r.drive_id } : { mime: r.mime, data: r.data };
  }

  /* ---------- 課程資料的檔案 ---------- */

  /** 講師上傳課程資料的檔案；之後用 host.res add 把它加到清單 */
  async putResFile(
    name: string,
    bytes: ArrayBuffer,
  ): Promise<{ ok: true; id: string; mime: string; size: number } | { ok: false; error: string }> {
    if (!this.meta) return { ok: false, error: 'not_found' };
    if (bytes.byteLength > MAX_RES_FILE_BYTES) return { ok: false, error: 'too_large' };
    const space = await this.roomFor(bytes.byteLength);
    if (!space) return { ok: false, error: 'limit' };
    if (!this.meta) return { ok: false, error: 'not_found' };
    const fname = safeFileName(name);
    const mime = sniffDoc(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)), fname);
    if (!mime) return { ok: false, error: 'bad_type' };
    // 上傳了但沒加進清單的檔案：放超過一天就清掉
    const used = new Set((this.meta.res ?? []).map((r) => r.fid).filter(Boolean));
    for (const r of this.sql
      .exec<{ id: string }>(`SELECT id FROM resfiles WHERE created_at < ?`, Date.now() - 86_400_000)
      .toArray())
      if (!used.has(r.id)) this.dropResFile(r.id);
    const total = this.sql.exec<{ n: number | null }>(`SELECT SUM(size) AS n FROM resfiles`).one().n ?? 0;
    if (total + bytes.byteLength > 200 * 1024 * 1024) return { ok: false, error: 'limit' };
    const id = randomId(15);
    const PART = 1024 * 1024;
    for (let i = 0, n = 0; i < bytes.byteLength; i += PART, n++)
      this.sql.exec(
        `INSERT INTO resparts (id, part, data) VALUES (?, ?, ?)`,
        id,
        n,
        bytes.slice(i, Math.min(i + PART, bytes.byteLength)),
      );
    this.sql.exec(
      `INSERT INTO resfiles (id, name, mime, size, created_at) VALUES (?, ?, ?, ?, ?)`,
      id,
      fname,
      mime,
      bytes.byteLength,
      Date.now(),
    );
    if (space.drive && bytes.byteLength >= DRIVE_MIN_BYTES)
      await this.scheduleAlarm(Date.now() + this.moveDelay);
    return { ok: true, id, mime, size: bytes.byteLength };
  }

  /** 下載課程資料的檔案：只給清單裡、學員看得到的（課後才給的要等研習結束） */
  async getResFile(
    id: string,
  ): Promise<({ name: string; mime: string } & ({ data: Uint8Array } | { drive: string })) | null> {
    if (!this.meta) return null;
    const r = (this.meta.res ?? []).find((x) => x.fid === id);
    if (!r || !this.resVisible(r, 'participant')) return null;
    const f = this.sql
      .exec<{ name: string; mime: string; size: number; drive_id: string | null }>(
        `SELECT name, mime, size, drive_id FROM resfiles WHERE id = ?`,
        id,
      )
      .toArray()[0];
    if (!f) return null;
    if (f.drive_id) return { name: f.name, mime: f.mime, drive: f.drive_id };
    const out = new Uint8Array(f.size);
    let at = 0;
    for (const p of this.sql.exec<{ data: ArrayBuffer }>(
      `SELECT data FROM resparts WHERE id = ? ORDER BY part`,
      id,
    )) {
      out.set(new Uint8Array(p.data), at);
      at += p.data.byteLength;
    }
    return { name: f.name, mime: f.mime, data: out };
  }

  private dropResFile(id: string) {
    this.sql.exec(
      `INSERT OR IGNORE INTO drive_trash (id) SELECT drive_id FROM resfiles WHERE id = ? AND drive_id IS NOT NULL`,
      id,
    );
    this.sql.exec(`DELETE FROM resparts WHERE id = ?`, id);
    this.sql.exec(`DELETE FROM resfiles WHERE id = ?`, id);
    if (this.hasTrash()) void this.scheduleAlarm(Date.now() + 1000);
  }

  /** 學員看不看得到：現在給的馬上看得到；課後才給的等研習結束 */
  private resVisible(r: Resource, role: Role): boolean {
    if (role === 'host') return true;
    if (role === 'stage') return false;
    return r.when === 'now' || this.meta!.status !== 'live';
  }

  private resList(role: Role): Resource[] {
    return (this.meta!.res ?? []).filter((r) => this.resVisible(r, role)).map(({ fid: _f, ...r }) => r);
  }

  private pushInfo(): ResPush | null {
    const p = this.meta!.push;
    const r = p && (this.meta!.res ?? []).find((x) => x.id === p.id);
    return p && r ? { id: r.id, title: r.title, kind: r.kind, url: r.url, at: p.at } : null;
  }

  private reviewSettings(): ReviewSettings {
    const r = ReviewSettings.parse(this.meta!.review ?? {});
    return { ...r, acts: r.acts.filter((a) => this.acts.has(a)) };
  }

  /** 課後複習頁：研習結束且開放中才有；pid = 帶了學員憑證（附上自己的作答） */
  async review(pid: string | null): Promise<ReviewInfo | 'closed' | null> {
    const m = this.meta;
    if (!m) return null;
    const rv = this.reviewSettings();
    const until = reviewUntil(m.endedAt, rv.days);
    if (m.status === 'live' || !rv.on || !until || until < Date.now()) return 'closed';
    const you = pid ? this.names.get(pid) : undefined;
    const me = you && !you.blocked ? pid! : null;
    const att: Attachment = { pid: me ?? 'review', role: 'participant', name: '', watch: null };
    const counts = this.counts();
    const pub = new Set(rv.acts);
    const acts: ReviewActivity[] = [];
    for (const a of this.sortedActs()) {
      if (a.status === 'draft' || a.type === 'segment') continue;
      const isPub = pub.has(a.id);
      if (!isPub && !me) continue;
      const view = this.buildView(a.id, att);
      if (!isPub) {
        // 不公開的活動：只留下自己的作答
        const own = (view.items ?? []).filter((x) => (x as { own?: boolean }).own);
        if (!view.mine && !own.length) continue;
        if (view.mine && !Object.keys(view.mine).length && !own.length) continue;
        view.agg = undefined;
        view.items = view.items ? own : undefined;
      }
      // 講師公開的結果：隱藏結果、小測驗答案一律照公布後的樣子給（被隱藏的詞前端會拿掉）
      if (isPub && ACTIVITY_KIND[a.type] === 'agg') {
        const agg = this.aggFor(a, { ...att, role: 'host' });
        view.agg =
          agg && a.type === 'wordcloud'
            ? ({
                ...(agg as { people: number; words: { w: string; n: number; hidden?: boolean }[] }),
                words: (agg as { words: { w: string; n: number; hidden?: boolean }[] }).words.filter(
                  (w) => !w.hidden,
                ),
              } as Agg)
            : agg;
      }
      // 公開的小測驗照公布後的樣子（含正確答案）；其他照學員平常看到的設定
      const src = isPub && a.type === 'quiz' ? a : this.publicAct(a);
      acts.push({ info: this.infoOf(src, counts) as ReviewActivity['info'], view, pub: isPub });
    }
    return {
      sid: m.id,
      title: m.title,
      theme: m.theme,
      mode: m.mode,
      until,
      res: this.resList('participant'),
      acts,
      you: me ? { name: this.displayName(me), cert: !!this.certSettings()?.on } : null,
    };
  }

  private fileIn(aid: string, id: string): boolean {
    return this.sql.exec(`SELECT 1 FROM files WHERE id = ? AND aid = ?`, id, aid).toArray().length > 0;
  }

  /* ---------- 報告（列印、存成 PDF） ---------- */

  async report(): Promise<Report | null> {
    if (!this.meta) return null;
    const att: Attachment = { pid: 'host-report', role: 'host', name: '講師', watch: null };
    const counts = this.counts();
    return {
      title: this.meta.title,
      mode: this.meta.mode,
      createdAt: this.meta.createdAt,
      participants: this.names.size,
      activities: this.sortedActs().map((a) => ({
        info: { ...this.infoOf(a, counts), config: a.config },
        view: this.buildView(a.id, att),
      })),
      cert: this.certSettings(),
      certs: this.meta.cert ? [...this.names.keys()].map((pid) => this.certFor(pid)) : undefined,
    };
  }

  /* ---------- 研習證明 ---------- */

  /** 目前的證明設定（要先完成的活動被刪掉就當作不需要） */
  private certSettings(): CertSettings | null {
    const c = this.meta?.cert;
    if (!c) return null;
    // 舊場次存的設定沒有底圖、版面等欄位：補上預設值
    const full = CertSettings.parse(c);
    return { ...full, need: full.need && this.acts.has(full.need) ? full.need : null };
  }

  /** 某位學員能不能取證明；給了 name 就記下來（證明上的姓名） */
  private certFor(pid: string, name?: string): CertResult {
    const c = this.certSettings();
    const p =
      this.sql
        .exec<{ name: string; cert_name: string | null; first_at: number }>(
          `SELECT name, cert_name, first_at FROM participants WHERE pid = ?`,
          pid,
        )
        .toArray()[0] ?? fail('not_found');
    if (name) {
      this.sql.exec(`UPDATE participants SET cert_name = ? WHERE pid = ?`, name, pid);
      p.cert_name = name;
    }
    const n = this.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM participants WHERE first_at < ? OR (first_at = ? AND pid <= ?)`,
        p.first_at,
        p.first_at,
        pid,
      )
      .one().n;
    const no = `${this.meta!.code}-${String(n).padStart(3, '0')}`;
    const shown = p.cert_name || (this.meta!.mode === 'named' ? p.name : '');
    const out: CertResult = { ok: false, name: shown, no };
    if (!c?.on) return { ...out, why: '講師還沒開放研習證明' };
    if (c.need) {
      const a = this.acts.get(c.need)!;
      const done =
        this.sql.exec(`SELECT 1 FROM responses WHERE aid = ? AND pid = ? LIMIT 1`, a.id, pid).toArray()
          .length > 0 ||
        this.sql.exec(`SELECT 1 FROM board_objects WHERE aid = ? AND pid = ? LIMIT 1`, a.id, pid).toArray()
          .length > 0;
      if (!done) return { ...out, why: `請先完成「${activityHeadline(a) || a.title || '課後回饋'}」` };
    }
    return { ...out, ok: true };
  }

  /* ================= WebSocket ================= */

  override async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('expected websocket', { status: 426 });
    if (!this.meta) return new Response('room not found', { status: 404 });
    const att: Attachment = {
      pid: req.headers.get('X-IRS-Pid') ?? '',
      role: (req.headers.get('X-IRS-Role') as Role) ?? 'participant',
      name: decodeURIComponent(req.headers.get('X-IRS-Name') ?? ''),
      watch: null,
      k: req.headers.get('X-IRS-Key') ?? undefined,
    };
    // 舊舞台連結、被封鎖的學員：先接起來再用關閉碼說明原因。直接回 403 的話瀏覽器只看到 1006，
    // 會以為是網路斷線而一直顯示「正在重新連線」。
    if (att.role === 'stage' && att.k !== this.meta.stageKey)
      return refuseSocket({ t: 'bye', reason: 'stage_reset' }, 4001, 'stage reset');
    if (att.role === 'participant' && this.names.get(att.pid)?.blocked)
      return refuseSocket({ t: 'bye', reason: 'blocked' }, 4003, 'blocked');
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [att.role]);
    server.serializeAttachment(att);
    this.presenceDirty = true;
    this.scheduleFlush();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const msg = parseClientMessage(raw);
    if (!msg) {
      const size = typeof raw === 'string' ? raw.length : raw.byteLength;
      let op: string | undefined;
      try {
        op = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw))?.op;
      } catch {}
      return this.send(ws, {
        t: 'err',
        op: typeof op === 'string' ? op : undefined,
        code: size > 64 * 1024 ? 'too_large' : 'bad_message',
      });
    }
    if (!this.meta) return;
    const att = ws.deserializeAttachment() as Attachment;
    try {
      this.handle(ws, att, msg);
    } catch (e) {
      const op = 'op' in msg ? msg.op : undefined;
      if (e instanceof OpError) this.send(ws, { t: 'err', op, code: e.code, msg: e.message });
      else {
        console.error(e);
        this.send(ws, { t: 'err', op, code: 'invalid' });
      }
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {}
    this.onGone(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.onGone(ws);
  }

  private onGone(ws: WebSocket) {
    this.closing.add(ws);
    for (const [aid, m] of this.editing)
      for (const [id, e] of m)
        if (e.ws === ws) {
          m.delete(id);
          this.editingDirty.add(aid);
        }
    this.presenceDirty = true;
    this.scheduleFlush();
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    let next = Infinity;
    for (const a of this.acts.values()) {
      if (a.status !== 'open' || a.closesAt == null) continue;
      if (a.closesAt <= now + 200) this.setActStatus(a, 'closed', 'timer');
      else next = Math.min(next, a.closesAt);
    }
    const due = this.timerDue(now);
    if (due != null) next = Math.min(next, due);
    if (next < Infinity) await this.scheduleAlarm(next);
    await this.driveWork(next);
  }

  /* ================= 訊息處理 ================= */

  private handle(ws: WebSocket, att: Attachment, msg: ClientMessage) {
    switch (msg.t) {
      case 'ping':
        return this.send(ws, { t: 'pong' });
      case 'hello':
        att.viewAid = undefined;
        ws.serializeAttachment(att);
        this.sendState(ws, att);
        this.sendView(ws, att);
        return this.sendWall(ws, att);
      case 'presence':
        return;
      case 'watch': {
        if (att.role !== 'host') return;
        att.watch = msg.aid && this.acts.has(msg.aid) ? msg.aid : null;
        ws.serializeAttachment(att);
        return this.sendView(ws, att);
      }
      case 'board.drag':
        return this.onDrag(ws, att, msg.aid, msg.id, msg.x, msg.y);
      case 'board.editing':
        return this.onEditing(ws, att, msg.aid, msg.id);
      case 'emote':
        return this.onEmote(att, msg.e);
    }

    // 以下都是寫入：帶 op、需要 ack
    const m = msg as ClientOpMessage;
    const seen = this.acks.get(att.pid + ':' + m.op);
    if (seen) return this.send(ws, seen);
    if (att.role === 'stage') fail('forbidden');
    if (m.t.startsWith('host.') && att.role !== 'host') fail('forbidden', '只有講師可以這樣做');
    if (att.role === 'participant') {
      if (this.names.get(att.pid)?.blocked) fail('forbidden');
      // 場次結束後仍可下載研習證明
      if (this.meta!.status !== 'live' && m.t !== 'cert.get') fail('closed', '場次已結束');
    }
    // 研習結束後，講師不能再把活動推回投影或開始新的互動（要先「重新開放」）；看結果、公布、改設定都可以
    if (att.role === 'host' && this.meta!.status !== 'live' && reopensLive(m))
      fail('closed', '研習已結束，要繼續請先按「重新開放」');
    if (!this.writeLimiter.allow(att.pid)) fail('rate_limited', '太快了，請稍等一下');

    this.checkBudget(m);
    const res = this.handleOp(att, m);
    const ack: ServerMessage = res && res.t === 'ack' ? { ...res, op: m.op } : { t: 'ack', op: m.op };
    this.remember(att.pid + ':' + m.op, ack);
    this.send(ws, ack);
  }

  /** 會增加資料的操作：場次資料庫滿了就擋下（刪除與控制照常）；體驗場次另外算每天的總次數 */
  private checkBudget(m: ClientOpMessage) {
    const adds = m.t === 'submit' || m.t === 'board.op' || m.t === 'host.add';
    if (adds && this.sql.databaseSize > roomLimits(this.isDemo).bytes) fail('limit', '這個場次的空間已滿');
    if (!this.isDemo) return;
    const day = new Date().toISOString().slice(0, 10);
    if (this.demoStop === day) fail('limit', '今天體驗的次數已滿，請明天再試');
    this.demoOps += m.t === 'board.op' ? m.ops.length : 1;
    if (this.demoOps < 20) return;
    const n = this.demoOps;
    this.demoOps = 0;
    this.ctx.waitUntil(
      this.dir.demoSpend(n).then(
        (ok) => void (ok || (this.demoStop = day)),
        () => {},
      ),
    );
  }

  private remember(key: string, ack: ServerMessage) {
    this.acks.set(key, ack);
    if (this.acks.size > RECENT_ACKS) {
      const first = this.acks.keys().next().value;
      if (first) this.acks.delete(first);
    }
  }

  private handleOp(att: Attachment, m: ClientOpMessage): ServerMessage | void {
    const host = att.role === 'host';
    switch (m.t) {
      case 'submit':
        return this.onSubmit(att, m.op, this.writable(m.aid, host), m.data);
      case 'edit':
        return this.onEdit(att, this.writable(m.aid, host), m.id, m.text);
      case 'remove':
        return this.onRemove(att, this.writable(m.aid, host), m.id);
      case 'react':
        return this.onReact(att, this.writable(m.aid, host, true), m.id, m.on);
      case 'rate':
        return this.onRate(att, this.writable(m.aid, host), m.id, m.v);
      case 'board.op':
        return this.onBoardOps(att, this.writable(m.aid, host), m.ops);

      case 'host.session': {
        const meta = this.meta!;
        const p = m.patch;
        if (p.title != null) meta.title = p.title;
        if (p.theme != null) meta.theme = p.theme;
        if (p.locked != null) meta.locked = p.locked;
        if (p.ignoreWords != null) meta.ignoreWords = p.ignoreWords;
        if (p.bigQr != null) meta.bigQr = p.bigQr;
        if (p.showGroups != null) {
          if (!meta.groups && p.showGroups) fail('invalid', '還沒有分組');
          if (meta.groups) meta.groups.show = p.showGroups;
        }
        if (p.wall !== undefined) {
          if (p.wall) {
            const w = this.act(p.wall);
            if (w.type !== 'qa') fail('invalid', '提問牆要用 QA 提問活動');
            // 提問牆要能隨時提問：草稿或已截止就直接開放
            if (w.status === 'draft' || w.status === 'closed') this.setActStatus(w, 'open', att.pid);
          }
          meta.wall = p.wall;
          this.audit(att, 'wall', p.wall ?? '');
        }
        if (p.spot !== undefined) {
          if (p.spot) {
            const a = this.act(p.spot.aid);
            if (a.type !== 'qa' && a.type !== 'opentext' && a.type !== 'gallery') fail('invalid');
            this.sql.exec(`SELECT 1 FROM responses WHERE id = ? AND aid = ?`, p.spot.id, a.id).toArray()
              .length || fail('not_found');
          }
          meta.spot = p.spot ? { ...p.spot, at: Date.now() } : null;
        }
        if (p.cert) {
          if (p.cert.need) this.act(p.cert.need);
          if (p.cert.bg && !this.fileIn('cert', p.cert.bg)) fail('not_found', '找不到證明底圖');
          // 換底圖或拿掉底圖：舊的圖檔刪掉
          const old = meta.cert?.bg;
          if (old && old !== p.cert.bg) this.dropFiles(`aid = 'cert' AND id = ?`, old);
          meta.cert = p.cert;
          this.audit(att, 'cert', p.cert.on ? 'on' : 'off');
        }
        if (p.review) {
          meta.review = { ...p.review, acts: p.review.acts.filter((a) => this.acts.has(a)) };
          this.audit(att, 'review', p.review.on ? `on:${p.review.days}` : 'off');
        }
        if (p.pulse != null) {
          meta.pulse = p.pulse;
          this.pulseDirty = true;
        }
        this.saveMeta();
        if (p.title != null)
          void this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName('dir')).updateSession(meta.id, {
            title: p.title,
          });
        return this.markState();
      }
      case 'host.add': {
        const cfg = m.config == null ? defaultConfig(m.type) : parseConfig(m.type, m.config);
        if (!cfg) fail('invalid', '設定格式不正確');
        if (this.acts.size >= 100) fail('limit', '一個場次最多 100 個活動');
        const list = this.sortedActs();
        let ord = (list.at(-1)?.ord ?? 0) + 1;
        if (m.after) {
          const i = list.findIndex((a) => a.id === m.after);
          if (i >= 0) ord = list[i + 1] ? (list[i]!.ord + list[i + 1]!.ord) / 2 : list[i]!.ord + 1;
        }
        const id = idFromOp('a', m.op).slice(0, 12);
        if (this.acts.has(id)) return { t: 'ack', op: m.op, id };
        this.insertActivity(
          id,
          ord,
          m.type,
          m.title,
          CommonSettings.parse({ ...defaultCommonFor(m.type), ...m.common }),
          cfg!,
        );
        this.audit(att, 'add', id);
        this.markState();
        return { t: 'ack', op: m.op, id };
      }
      case 'host.update': {
        const a = this.act(m.aid);
        if (m.config) {
          const merged = parseConfig(a.type, { ...(a.config as object), ...m.config });
          if (!merged) fail('invalid', '設定格式不正確');
          if (a.type === 'board') this.onBoardConfig(a, a.config as BoardConfig, merged as BoardConfig);
          if (ACTIVITY_KIND[a.type] === 'agg') this.aggDirty.add(a.id);
          // 小測驗改了正確答案：學員端的設定也要更新（公布後才看得到）
          if (a.type === 'quiz') this.viewDirty.add(a.id);
          a.config = merged!;
        }
        if (m.common) {
          const before = a.common;
          a.common = CommonSettings.parse({ ...a.common, ...m.common });
          if (before.showNames !== a.common.showNames || before.hideResults !== a.common.hideResults)
            this.viewDirty.add(a.id);
        }
        if (m.title != null) a.title = m.title;
        this.saveAct(a);
        return this.markState();
      }
      case 'host.remove': {
        const a = this.act(m.aid);
        this.acts.delete(a.id);
        this.sql.exec(`DELETE FROM activities WHERE id = ?`, a.id);
        this.sql.exec(`DELETE FROM responses WHERE aid = ?`, a.id);
        this.sql.exec(`DELETE FROM reactions WHERE aid = ?`, a.id);
        this.sql.exec(`DELETE FROM hidden_words WHERE aid = ?`, a.id);
        this.sql.exec(`DELETE FROM board_objects WHERE aid = ?`, a.id);
        this.dropFiles(`aid = ?`, a.id);
        this.sql.exec(`DELETE FROM ratings WHERE aid = ?`, a.id);
        if (this.meta!.current === a.id) this.meta!.current = null;
        if (this.meta!.wall === a.id) this.meta!.wall = null;
        if (this.meta!.spot?.aid === a.id) this.meta!.spot = null;
        this.saveMeta();
        this.audit(att, 'remove', a.id);
        return this.markState();
      }
      case 'host.move': {
        const a = this.act(m.aid);
        const list = this.sortedActs().filter((x) => x.id !== a.id);
        const to = Math.min(m.to, list.length);
        list.splice(to, 0, a);
        list.forEach((x, i) => {
          if (x.ord !== i + 1) {
            x.ord = i + 1;
            this.saveAct(x);
          }
        });
        return this.markState();
      }
      case 'host.status': {
        this.setActStatus(this.act(m.aid), m.status, att.pid);
        return;
      }
      case 'host.countdown': {
        const a = this.act(m.aid);
        a.closesAt = null;
        this.saveAct(a);
        this.audit(att, 'countdown.stop', a.id);
        this.viewDirty.add(a.id);
        return this.markState();
      }
      case 'host.current': {
        if (m.aid) this.act(m.aid);
        this.meta!.current = m.aid;
        this.saveMeta();
        return this.markState();
      }
      case 'host.moderate':
        return this.onModerate(att, this.act(m.aid), m);
      case 'host.word': {
        const a = this.act(m.aid);
        const key = normalizeWord(m.word);
        if (m.hidden)
          this.sql.exec(`INSERT OR IGNORE INTO hidden_words (aid, word) VALUES (?, ?)`, a.id, key);
        else {
          this.sql.exec(`DELETE FROM hidden_words WHERE aid = ? AND word = ?`, a.id, key);
          this.sql.exec(`UPDATE responses SET hidden = 0 WHERE aid = ? AND word = ?`, a.id, key);
        }
        this.audit(att, m.hidden ? 'hide-word' : 'show-word', `${a.id}:${key}`);
        this.aggDirty.add(a.id);
        return this.scheduleFlush();
      }
      case 'host.clear': {
        const a = this.act(m.aid);
        if (a.type === 'board') {
          if (m.frame) {
            this.sql.exec(
              `DELETE FROM reactions WHERE aid = ? AND target IN (SELECT id FROM board_objects WHERE aid = ? AND frame = ?)`,
              a.id,
              a.id,
              m.frame,
            );
            this.sql.exec(`DELETE FROM board_objects WHERE aid = ? AND frame = ?`, a.id, m.frame);
          } else {
            this.sql.exec(`DELETE FROM reactions WHERE aid = ?`, a.id);
            this.sql.exec(`DELETE FROM board_objects WHERE aid = ?`, a.id);
          }
          for (const [id, o] of this.objCache)
            if (o.aid === a.id && (!m.frame || o.frame === m.frame)) this.objCache.delete(id);
        } else {
          this.sql.exec(`DELETE FROM responses WHERE aid = ?`, a.id);
          this.sql.exec(`DELETE FROM reactions WHERE aid = ?`, a.id);
          if (a.type === 'gallery') {
            this.sql.exec(`DELETE FROM ratings WHERE aid = ?`, a.id);
            this.dropFiles(`aid = ?`, a.id);
          }
          this.sql.exec(`DELETE FROM hidden_words WHERE aid = ?`, a.id);
          this.dropSpot(a.id);
        }
        this.audit(att, 'clear', m.frame ? `${a.id}:${m.frame}` : a.id);
        this.viewDirty.add(a.id);
        return this.markState();
      }
      case 'host.draw': {
        const a = this.act(m.aid);
        if (a.type !== 'opentext') fail('invalid');
        const cfg = a.config as OpenTextConfig;
        const pool = cfg.bank.filter((q) => q && q !== cfg.prompt);
        if (!pool.length) fail('invalid', '題庫是空的');
        cfg.prompt = pool[Math.floor(Math.random() * pool.length)]!;
        this.saveAct(a);
        return this.markState();
      }
      case 'host.arrange': {
        const a = this.act(m.aid);
        if (a.type !== 'board') fail('invalid');
        const cfg = a.config as BoardConfig;
        const frame = cfg.frames.find((f) => f.id === m.frame) ?? fail('not_found');
        const notes = this.sql
          .exec<ObjRow>(
            `SELECT * FROM board_objects WHERE aid = ? AND frame = ? AND kind = 'note' AND hidden = 0`,
            a.id,
            frame.id,
          )
          .toArray();
        const pos = arrange(
          notes.map((n) => ({ ...n, color: (JSON.parse(n.data) as { color?: string }).color })),
          m.by,
          frame.bg,
        );
        const now = Date.now();
        for (const [id, p] of pos) {
          this.sql.exec(
            `UPDATE board_objects SET x = ?, y = ?, ver = ver + 1, updated_at = ? WHERE id = ?`,
            p.x,
            p.y,
            now,
            id,
          );
          this.dirtyItem(a.id, id);
        }
        this.audit(att, 'arrange', `${a.id}:${frame.id}`);
        return;
      }
      case 'pulse':
        return this.onPulse(att, m.v);
      case 'host.pulseReset':
        this.sql.exec(`DELETE FROM pulse`);
        this.pulseDirty = true;
        this.audit(att, 'pulse.reset', '');
        // 學員自己的選擇也要清掉
        return this.markState();
      case 'host.pick':
        return this.onPick(att, m.op, m.fresh);
      case 'host.groups':
        return this.onGroups(att, m);
      case 'host.timer':
        return this.onTimer(m);
      case 'host.next':
        return this.onNext(att, m.op, m.lang);
      case 'cert.get':
        if (att.role !== 'participant') fail('forbidden');
        return { t: 'ack', op: m.op, cert: this.certFor(att.pid, m.name) };
      case 'host.res':
        return this.onRes(att, m);
      case 'host.pickReset':
        this.sql.exec(`DELETE FROM picks`);
        return this.markState();
      case 'host.block': {
        const p = this.names.get(m.pid) ?? fail('not_found');
        p.blocked = m.blocked;
        this.sql.exec(`UPDATE participants SET blocked = ? WHERE pid = ?`, m.blocked ? 1 : 0, m.pid);
        if (m.blocked)
          for (const ws of this.ctx.getWebSockets('participant'))
            if ((ws.deserializeAttachment() as Attachment).pid === m.pid) {
              this.send(ws, { t: 'bye', reason: 'blocked' });
              try {
                ws.close(4003, 'blocked');
              } catch {}
            }
        this.audit(att, m.blocked ? 'block' : 'unblock', m.pid);
        this.presenceDirty = true;
        return this.scheduleFlush();
      }
    }
  }

  /** 取得可以寫入的活動：學員只能寫「開放」中的活動 */
  private writable(aid: string, host: boolean, allowClosedReact = false): ActRow {
    const a = this.act(aid);
    if (host) return a;
    if (a.status === 'draft') fail('not_found');
    if (a.status !== 'open' && !(allowClosedReact && a.status !== 'closed')) fail('closed', '這個活動已截止');
    return a;
  }

  private act(aid: string): ActRow {
    return this.acts.get(aid) ?? fail('not_found', '找不到這個活動');
  }

  private setActStatus(a: ActRow, status: ActivityStatus, actor: string) {
    const before = a.status;
    a.status = status;
    if (status === 'open') {
      a.closesAt = a.common.timeLimit > 0 ? Date.now() + a.common.timeLimit * 1000 : null;
      if (a.closesAt) void this.scheduleAlarm(a.closesAt);
    } else a.closesAt = null;
    this.saveAct(a);
    if (before !== status)
      this.sql.exec(
        `INSERT INTO audit_log (at, actor, action, target) VALUES (?, ?, ?, ?)`,
        Date.now(),
        actor,
        'status:' + status,
        a.id,
      );
    this.viewDirty.add(a.id);
    this.markState();
  }

  private async scheduleAlarm(at: number) {
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || cur > at) await this.ctx.storage.setAlarm(at);
  }

  private onRes(att: Attachment, m: Extract<ClientOpMessage, { t: 'host.res' }>): ServerMessage | void {
    const meta = this.meta!;
    const list = (meta.res ??= []);
    const find = () => list.find((r) => r.id === m.id) ?? fail('not_found', '找不到這則資料');
    switch (m.action) {
      case 'add': {
        if (list.length >= MAX_RESOURCES) fail('limit', `課程資料最多 ${MAX_RESOURCES} 則`);
        const id = idFromOp('r', m.op).slice(0, 12);
        const base = { id, note: m.note ?? '', when: m.when ?? 'now', at: Date.now() } as const;
        if (m.kind === 'file') {
          if (!m.file) fail('invalid', '請先選檔案');
          const f =
            this.sql
              .exec<{ name: string; mime: string; size: number }>(
                `SELECT name, mime, size FROM resfiles WHERE id = ?`,
                m.file,
              )
              .toArray()[0] ?? fail('not_found', '檔案上傳失敗，請重新選一次');
          list.push({
            ...base,
            kind: 'file',
            title: m.title || f.name,
            url: `/d/${meta.id}/${m.file}`,
            name: f.name,
            size: f.size,
            mime: f.mime,
            fid: m.file,
          });
        } else {
          if (!m.url) fail('invalid', '請貼上網址');
          let title = m.title ?? '';
          if (!title) title = new URL(m.url!).hostname.replace(/^www\./, '');
          list.push({ ...base, kind: 'link', title, url: m.url! });
        }
        this.audit(att, 'res.add', id);
        break;
      }
      case 'update': {
        const r = find();
        if (m.title != null) r.title = m.title || r.name || r.title;
        if (m.note != null) r.note = m.note;
        if (m.when) r.when = m.when;
        if (m.url && r.kind === 'link') r.url = m.url;
        break;
      }
      case 'remove': {
        const r = find();
        meta.res = list.filter((x) => x !== r);
        if (r.fid) this.dropResFile(r.fid);
        if (meta.push?.id === r.id) meta.push = null;
        this.audit(att, 'res.remove', r.id);
        break;
      }
      case 'move': {
        const r = find();
        const rest = list.filter((x) => x !== r);
        rest.splice(Math.min(m.to ?? rest.length, rest.length), 0, r);
        meta.res = rest;
        break;
      }
      case 'push': {
        const r = find();
        // 推播就是要給學員：課後才給的改成現在給
        r.when = 'now';
        meta.push = { id: r.id, at: Date.now() };
        this.audit(att, 'res.push', r.id);
        break;
      }
      case 'unpush':
        meta.push = null;
        break;
    }
    this.saveMeta();
    return this.markState();
  }

  private audit(att: Attachment, action: string, target: string) {
    this.sql.exec(
      `INSERT INTO audit_log (at, actor, action, target) VALUES (?, ?, ?, ?)`,
      Date.now(),
      att.pid,
      action,
      target,
    );
  }

  private insertActivity(
    id: string,
    ord: number,
    type: ActivityType,
    title: string,
    common: CommonSettings,
    config: AnyConfig,
  ) {
    const a: ActRow = { id, ord, type, title, status: 'draft', common, config, closesAt: null };
    this.acts.set(id, a);
    const now = Date.now();
    this.sql.exec(
      `INSERT INTO activities (id, ord, type, title, status, common, config, closes_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      id,
      ord,
      type,
      title,
      a.status,
      JSON.stringify(common),
      JSON.stringify(config),
      now,
      now,
    );
  }

  private saveAct(a: ActRow) {
    this.sql.exec(
      `UPDATE activities SET ord = ?, title = ?, status = ?, common = ?, config = ?, closes_at = ?, updated_at = ? WHERE id = ?`,
      a.ord,
      a.title,
      a.status,
      JSON.stringify(a.common),
      JSON.stringify(a.config),
      a.closesAt,
      Date.now(),
      a.id,
    );
  }

  private sortedActs(): ActRow[] {
    return [...this.acts.values()].sort((a, b) => a.ord - b.ord);
  }

  /* ---------- 作答 ---------- */

  private countOwn(aid: string, pid: string): number {
    return this.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM responses WHERE aid = ? AND pid = ?`, aid, pid)
      .one().n;
  }

  private onSubmit(att: Attachment, op: string, a: ActRow, data: unknown): ServerMessage {
    const now = Date.now();
    const ignore = this.meta!.ignoreWords;
    const ack = (extra: Partial<Extract<ServerMessage, { t: 'ack' }>> = {}): ServerMessage => ({
      t: 'ack',
      op,
      ...extra,
    });
    switch (a.type) {
      case 'poll': {
        const d = PollSubmit.safeParse(data);
        if (!d.success) fail('invalid');
        const choices = checkPoll(a.config as PollConfig, d.data!.choices);
        if (choices === 'invalid') fail('invalid', '選項不正確');
        this.upsertSingle(a, att.pid, JSON.stringify({ choices }), now);
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { choices: choices as number[] } });
      }
      case 'scale': {
        const d = ScaleSubmit.safeParse(data);
        if (!d.success) fail('invalid');
        const ratings = checkScale(a.config as ScaleConfig, d.data!.ratings);
        if (ratings === 'invalid') fail('invalid', '分數不正確');
        this.upsertSingle(a, att.pid, JSON.stringify({ ratings }), now);
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { ratings: ratings as (number | null)[] } });
      }
      case 'wordcloud': {
        const d = WordcloudSubmit.safeParse(data);
        if (!d.success) fail('invalid', '請輸入 1–20 個字');
        const w = d.data!.word;
        const key = normalizeWord(w);
        if (!key) fail('invalid', '請輸入文字');
        const cfg = a.config as WordcloudConfig;
        const mine = this.myWords(a.id, att.pid);
        if (mine.some((x) => normalizeWord(x.w) === key)) return ack({ mine: { words: mine } });
        if (mine.length >= cfg.perPerson && att.role !== 'host')
          fail('limit', `每人最多 ${cfg.perPerson} 個詞`);
        const hidden = matchesIgnore(w, ignore) ? 1 : 0;
        this.sql.exec(
          `INSERT OR IGNORE INTO responses (id, aid, pid, payload, word, hidden, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          op,
          a.id,
          att.pid,
          JSON.stringify({ w }),
          key,
          hidden,
          now,
          now,
        );
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { words: this.myWords(a.id, att.pid) }, id: op });
      }
      case 'opentext':
      case 'qa': {
        const d = TextSubmit.safeParse(data);
        if (!d.success) fail('invalid', `請輸入 1–${TEXT_MAX} 個字`);
        const cfg = a.config as OpenTextConfig | QaConfig;
        if (att.role !== 'host' && this.countOwn(a.id, att.pid) >= cfg.perPerson)
          fail('limit', `每人最多 ${cfg.perPerson} 則`);
        const payload: { text: string; prompt?: string } = { text: d.data!.text };
        if (a.type === 'opentext') payload.prompt = (cfg as OpenTextConfig).prompt;
        // 先審後上：學員的新問題先藏起來
        const pending = a.type === 'qa' && (cfg as QaConfig).moderate === true && att.role !== 'host';
        this.sql.exec(
          `INSERT OR IGNORE INTO responses (id, aid, pid, payload, hidden, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          op,
          a.id,
          att.pid,
          JSON.stringify(payload),
          pending || matchesIgnore(payload.text, ignore) ? 1 : 0,
          now,
          now,
        );
        this.dirtyItem(a.id, op);
        this.markState();
        return ack({ id: op });
      }
      case 'gallery': {
        const d = GallerySubmit.safeParse(data);
        if (!d.success)
          fail(
            'invalid',
            d.error!.issues.some((x) => x.message === 'url') ? '網址看起來不對' : '請放照片或連結',
          );
        const cfg = a.config as GalleryConfig;
        if (att.role !== 'host' && this.countOwn(a.id, att.pid) >= cfg.perPerson)
          fail('limit', `每人最多 ${cfg.perPerson} 件作品`);
        // 圖片要是自己剛剛傳到這個活動的
        for (const f of [d.data!.img, d.data!.thumb].filter((x): x is string => !!x))
          if (
            !this.sql
              .exec(`SELECT 1 FROM files WHERE id = ? AND aid = ? AND pid = ?`, f, a.id, att.pid)
              .toArray().length
          )
            fail('not_found', '找不到上傳的圖片，請再傳一次');
        this.sql.exec(
          `INSERT OR IGNORE INTO responses (id, aid, pid, payload, hidden, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          op,
          a.id,
          att.pid,
          JSON.stringify(d.data),
          matchesIgnore(d.data!.text, ignore) ? 1 : 0,
          now,
          now,
        );
        this.dirtyItem(a.id, op);
        this.markState();
        return ack({ id: op });
      }
      case 'ranking': {
        const d = RankingSubmit.safeParse(data);
        if (!d.success) fail('invalid');
        const order = checkRanking(a.config as RankingConfig, d.data!.order);
        if (order === 'invalid') fail('invalid', '排序不完整');
        this.upsertSingle(a, att.pid, JSON.stringify({ order }), now);
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { order: order as number[] } });
      }
      case 'quadrant': {
        const d = QuadrantSubmit.safeParse(data);
        if (!d.success) fail('invalid', '位置不正確');
        const pt: [number, number] = [roundPt(d.data!.x), roundPt(d.data!.y)];
        this.upsertSingle(a, att.pid, JSON.stringify({ pt }), now);
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { pt } });
      }
      case 'quiz': {
        const d = QuizSubmit.safeParse(data);
        if (!d.success) fail('invalid');
        const cfg = a.config as QuizConfig;
        if (d.data!.choice >= cfg.options.length) fail('invalid', '選項不正確');
        this.upsertSingle(a, att.pid, JSON.stringify({ choice: d.data!.choice }), now);
        this.aggDirty.add(a.id);
        this.scheduleFlush();
        return ack({ mine: { choice: d.data!.choice } });
      }
      case 'board':
        fail('invalid');
    }
    return ack();
  }

  private upsertSingle(a: ActRow, pid: string, payload: string, now: number) {
    const ex = this.sql
      .exec<{ id: string }>(`SELECT id FROM responses WHERE aid = ? AND pid = ? AND single = 1`, a.id, pid)
      .toArray()[0];
    if (ex) {
      if (!a.common.allowEdit && !pid.startsWith('host')) fail('forbidden', '這題不能改答案');
      this.sql.exec(
        `UPDATE responses SET payload = ?, ver = ver + 1, updated_at = ? WHERE id = ?`,
        payload,
        now,
        ex.id,
      );
    } else {
      this.sql.exec(
        `INSERT INTO responses (id, aid, pid, single, payload, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)`,
        randomId(9),
        a.id,
        pid,
        payload,
        now,
        now,
      );
      this.markState();
    }
  }

  private myWords(aid: string, pid: string): { id: string; w: string }[] {
    return this.sql
      .exec<{ id: string; payload: string }>(
        `SELECT id, payload FROM responses WHERE aid = ? AND pid = ? ORDER BY created_at`,
        aid,
        pid,
      )
      .toArray()
      .map((r) => ({ id: r.id, w: (JSON.parse(r.payload) as { w: string }).w }));
  }

  private ownResponse(a: ActRow, att: Attachment, id: string): RespRow {
    const r =
      this.sql.exec<RespRow>(`SELECT * FROM responses WHERE id = ? AND aid = ?`, id, a.id).toArray()[0] ??
      fail('not_found');
    if (att.role !== 'host') {
      if (r!.pid !== att.pid) fail('forbidden', '只能改自己的內容');
      if (!a.common.allowEdit) fail('forbidden', '這個活動不能修改');
    }
    return r!;
  }

  private onEdit(att: Attachment, a: ActRow, id: string, text: string): ServerMessage | void {
    if (a.type !== 'opentext' && a.type !== 'qa') fail('invalid');
    const r = this.ownResponse(a, att, id);
    const t = text.trim();
    if (!t || t.length > TEXT_MAX) fail('invalid', `請輸入 1–${TEXT_MAX} 個字`);
    const payload = { ...(JSON.parse(r.payload) as object), text: t };
    const hidden = r.hidden || (matchesIgnore(t, this.meta!.ignoreWords) ? 1 : 0);
    this.sql.exec(
      `UPDATE responses SET payload = ?, hidden = ?, ver = ver + 1, updated_at = ? WHERE id = ?`,
      JSON.stringify(payload),
      hidden,
      Date.now(),
      id,
    );
    this.dirtyItem(a.id, id);
  }

  private onRemove(att: Attachment, a: ActRow, id: string): ServerMessage | void {
    const r = this.ownResponse(a, att, id);
    this.dropSpot(a.id, r.id);
    this.sql.exec(`DELETE FROM responses WHERE id = ?`, r.id);
    this.sql.exec(`DELETE FROM reactions WHERE aid = ? AND target = ?`, a.id, r.id);
    this.dropGallery(a, r);
    if (a.type === 'wordcloud') {
      this.aggDirty.add(a.id);
      this.scheduleFlush();
      return { t: 'ack', op: '', mine: { words: this.myWords(a.id, att.pid) } };
    }
    this.dirtyItem(a.id, id);
    this.markState();
  }

  private onReact(att: Attachment, a: ActRow, id: string, on: boolean) {
    if (a.type === 'board') return this.onDot(att, a, id, on);
    if (a.type !== 'opentext' && a.type !== 'qa') fail('invalid');
    const exists = this.sql
      .exec(`SELECT 1 FROM responses WHERE id = ? AND aid = ? AND hidden = 0`, id, a.id)
      .toArray().length;
    if (!exists && on) fail('not_found');
    // 複合主鍵防重複：每人對每則只能讚一次
    if (on)
      this.sql.exec(`INSERT OR IGNORE INTO reactions (aid, target, pid) VALUES (?, ?, ?)`, a.id, id, att.pid);
    else this.sql.exec(`DELETE FROM reactions WHERE aid = ? AND target = ? AND pid = ?`, a.id, id, att.pid);
    this.dirtyItem(a.id, id);
    // 舞台放大中的那題：票數也要更新
    if (this.meta!.spot?.id === id) this.markState();
  }

  /** 刪掉作品時，圖片與星星一起刪（省空間） */
  private dropGallery(a: ActRow, r: RespRow) {
    if (a.type !== 'gallery') return;
    const g = JSON.parse(r.payload) as { img?: string; thumb?: string };
    if (g.img && g.thumb) this.dropFiles(`aid = ? AND id IN (?, ?)`, a.id, g.img, g.thumb);
    this.sql.exec(`DELETE FROM ratings WHERE aid = ? AND target = ?`, a.id, r.id);
  }

  private onRate(att: Attachment, a: ActRow, id: string, v: number) {
    if (a.type !== 'gallery' || !(a.config as GalleryConfig).rate) fail('invalid');
    const r = this.sql
      .exec<{ pid: string }>(`SELECT pid FROM responses WHERE id = ? AND aid = ? AND hidden = 0`, id, a.id)
      .toArray()[0];
    if (!r) fail('not_found');
    if (r!.pid === att.pid) fail('invalid', '不能評自己的作品');
    this.sql.exec(
      `INSERT INTO ratings (aid, target, pid, v) VALUES (?, ?, ?, ?)
       ON CONFLICT (aid, target, pid) DO UPDATE SET v = excluded.v`,
      a.id,
      id,
      att.pid,
      v,
    );
    this.dirtyItem(a.id, id);
  }

  /** 作品牆的星星：作品 → (學員 → 星數) */
  private ratingsOf(aid: string, ids?: string[]): Map<string, Map<string, number>> {
    const out = new Map<string, Map<string, number>>();
    const add = (rows: Iterable<{ target: string; pid: string; v: number }>) => {
      for (const r of rows) {
        let m = out.get(r.target);
        if (!m) out.set(r.target, (m = new Map()));
        m.set(r.pid, r.v);
      }
    };
    if (!ids)
      add(
        this.sql.exec<{ target: string; pid: string; v: number }>(
          `SELECT target, pid, v FROM ratings WHERE aid = ?`,
          aid,
        ),
      );
    else
      for (let i = 0; i < ids.length; i += MAX_SQL_IDS) {
        const part = ids.slice(i, i + MAX_SQL_IDS);
        add(
          this.sql.exec<{ target: string; pid: string; v: number }>(
            `SELECT target, pid, v FROM ratings WHERE aid = ? AND target IN (${part.map(() => '?').join(',')})`,
            aid,
            ...part,
          ),
        );
      }
    return out;
  }

  /** 放大中的提問被刪除或隱藏：舞台收起來 */
  private dropSpot(aid: string, id?: string) {
    const sp = this.meta!.spot;
    if (!sp || sp.aid !== aid || (id && sp.id !== id)) return;
    this.meta!.spot = null;
    this.saveMeta();
    this.markState();
  }

  private onModerate(att: Attachment, a: ActRow, m: Extract<ClientMessage, { t: 'host.moderate' }>) {
    if (a.type === 'board') {
      const o =
        this.sql
          .exec<ObjRow>(`SELECT * FROM board_objects WHERE id = ? AND aid = ?`, m.id, a.id)
          .toArray()[0] ?? fail('not_found');
      if (m.remove) {
        this.deleteObj(a.id, o!.id);
        this.audit(att, 'delete', `${a.id}:${m.id}`);
        return;
      } else {
        const sets: string[] = [];
        const args: (number | string)[] = [];
        if (m.hidden != null) (sets.push('hidden = ?'), args.push(m.hidden ? 1 : 0));
        if (m.locked != null) (sets.push('locked = ?'), args.push(m.locked ? 1 : 0));
        if (m.pinned != null) {
          (sets.push('pinned = ?'), args.push(m.pinned ? 1 : 0));
          if (m.pinned) (sets.push('z = ?'), args.push(this.nextZ(a.id)));
        }
        if (!sets.length) return;
        this.sql.exec(
          `UPDATE board_objects SET ${sets.join(', ')}, ver = ver + 1, updated_at = ? WHERE id = ?`,
          ...args,
          Date.now(),
          o!.id,
        );
        const c = this.objCache.get(o!.id);
        if (c && m.locked != null) c.locked = m.locked;
      }
      this.audit(att, m.remove ? 'delete' : 'moderate', `${a.id}:${m.id}`);
      return this.dirtyItem(a.id, m.id);
    }
    const r =
      this.sql.exec<RespRow>(`SELECT * FROM responses WHERE id = ? AND aid = ?`, m.id, a.id).toArray()[0] ??
      fail('not_found');
    if (m.remove || m.hidden || m.answered) this.dropSpot(a.id, r!.id);
    if (m.remove) {
      this.sql.exec(`DELETE FROM responses WHERE id = ?`, r!.id);
      this.sql.exec(`DELETE FROM reactions WHERE aid = ? AND target = ?`, a.id, r!.id);
      this.dropGallery(a, r!);
    } else {
      const sets: string[] = [];
      const args: number[] = [];
      if (m.hidden != null) (sets.push('hidden = ?'), args.push(m.hidden ? 1 : 0));
      if (m.pinned != null) (sets.push('pinned = ?'), args.push(m.pinned ? 1 : 0));
      if (m.answered != null) (sets.push('answered = ?'), args.push(m.answered ? 1 : 0));
      if (!sets.length) return;
      this.sql.exec(
        `UPDATE responses SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`,
        ...args,
        Date.now(),
        r!.id,
      );
    }
    this.audit(att, m.remove ? 'delete' : 'moderate', `${a.id}:${m.id}`);
    if (ACTIVITY_KIND[a.type] === 'agg') this.aggDirty.add(a.id);
    else this.dirtyItem(a.id, m.id);
    this.markState();
  }

  /* ---------- 白板 ---------- */

  /** 點點投票：每位學員最多 cfg.dots 顆點，每張便利貼一人一顆（複合主鍵防重複） */
  private onDot(att: Attachment, a: ActRow, id: string, on: boolean) {
    const cfg = a.config as BoardConfig;
    if (att.role !== 'host' && a.status !== 'open') fail('closed', '這個活動已截止');
    if (!cfg.dots) fail('closed', '點點投票沒有開放');
    if (on) {
      const o =
        this.sql
          .exec<ObjRow>(`SELECT * FROM board_objects WHERE id = ? AND aid = ?`, id, a.id)
          .toArray()[0] ?? fail('not_found', '這張便利貼已被刪除');
      if (o!.kind !== 'note') fail('invalid', '只能投給便利貼');
      if (!this.boardItem(a, o!, att)) fail('not_found', '這張便利貼已被刪除');
      const mine = this.sql
        .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM reactions WHERE aid = ? AND pid = ?`, a.id, att.pid)
        .one().n;
      const already = this.sql
        .exec(`SELECT 1 FROM reactions WHERE aid = ? AND target = ? AND pid = ?`, a.id, id, att.pid)
        .toArray().length;
      if (!already && mine >= cfg.dots) fail('limit', `每人最多 ${cfg.dots} 顆點，可以先收回一顆`);
      this.sql.exec(`INSERT OR IGNORE INTO reactions (aid, target, pid) VALUES (?, ?, ?)`, a.id, id, att.pid);
    } else this.sql.exec(`DELETE FROM reactions WHERE aid = ? AND target = ? AND pid = ?`, a.id, id, att.pid);
    this.dirtyItem(a.id, id);
  }

  /** 刪除白板物件，連同連到它的箭頭與點點 */
  private deleteObj(aid: string, id: string) {
    const links = this.sql
      .exec<{ id: string }>(
        `SELECT id FROM board_objects WHERE aid = ? AND kind = 'link'
         AND (json_extract(data, '$.from') = ? OR json_extract(data, '$.to') = ?)`,
        aid,
        id,
        id,
      )
      .toArray()
      .map((r) => r.id);
    for (const x of [id, ...links]) {
      this.sql.exec(`DELETE FROM board_objects WHERE id = ?`, x);
      this.sql.exec(`DELETE FROM reactions WHERE aid = ? AND target = ?`, aid, x);
      this.objCache.delete(x);
      this.dirtyItem(aid, x);
    }
  }

  /** 新物件的內容檢查（依類型） */
  private checkNew(a: ActRow, o: BoardOp & { k: 'add' }, host: boolean) {
    const { obj } = o;
    const cfg = a.config as BoardConfig;
    switch (obj.kind) {
      case 'link': {
        if (!obj.from || !obj.to || obj.from === obj.to) fail('invalid', '連線要接兩個物件');
        for (const end of [obj.from!, obj.to!]) {
          const m = this.objMeta(end);
          if (!m || m.aid !== a.id || m.frame !== obj.frame) fail('not_found', '連線的物件已被刪除');
          if (m!.kind === 'link') fail('invalid');
        }
        break;
      }
      case 'image':
        if (!obj.src || !this.fileIn(a.id, obj.src)) fail('not_found', '找不到這張圖片');
        if (!host && !cfg.studentImages) fail('forbidden', '講師沒有開放上傳圖片');
        break;
      case 'sticker':
        if (!obj.text || !(STICKERS as readonly string[]).includes(obj.text)) fail('invalid');
        break;
    }
  }

  /** 放到最底下（分群框、設為背景的圖片） */
  private minZ(aid: string): number {
    const z =
      this.sql.exec<{ z: number | null }>(`SELECT MIN(z) AS z FROM board_objects WHERE aid = ?`, aid).one()
        .z ?? 0;
    return z - 1;
  }

  private nextZ(aid: string): number {
    let z = this.maxZ.get(aid);
    if (z == null)
      z =
        this.sql.exec<{ z: number | null }>(`SELECT MAX(z) AS z FROM board_objects WHERE aid = ?`, aid).one()
          .z ?? 0;
    this.maxZ.set(aid, ++z);
    return z;
  }

  private objMeta(id: string): ObjMetaC | null {
    let c = this.objCache.get(id);
    if (!c) {
      const r = this.sql
        .exec<{ aid: string; pid: string; locked: number; frame: string; kind: string }>(
          `SELECT aid, pid, locked, frame, kind FROM board_objects WHERE id = ?`,
          id,
        )
        .toArray()[0];
      if (!r) return null;
      c = { aid: r.aid, pid: r.pid, locked: !!r.locked, frame: r.frame, kind: r.kind };
      this.objCache.set(id, c);
      if (this.objCache.size > 20000) this.objCache.clear();
    }
    return c;
  }

  private onBoardOps(att: Attachment, a: ActRow, ops: BoardOp[]) {
    if (a.type !== 'board') fail('invalid');
    const cfg = a.config as BoardConfig;
    const host = att.role === 'host';
    const now = Date.now();
    // 分組白板：學員只能在自己組的那一頁寫
    let myFrame: string | null = null;
    if (cfg.groups && !host) {
      const g = this.meta!.groups?.of[att.pid];
      myFrame = (g != null && cfg.frames[g]?.id) || '';
    }
    const ownFrame = (f: string) => {
      if (myFrame !== null && f !== myFrame)
        fail('forbidden', myFrame ? '只能在自己組的那一頁寫' : '你還沒有分組，請等講師分組');
    };
    for (const op of ops) {
      if (op.k === 'add') {
        const o = op.obj;
        if (!host && !canAdd(cfg.mode)) fail('forbidden', '白板目前不能新增');
        if (!cfg.frames.some((f) => f.id === o.frame)) fail('not_found', '找不到這一頁');
        ownFrame(o.frame);
        if (this.objMeta(o.id)) continue; // 重送：已經有了
        this.checkNew(a, op, host);
        if (o.kind === 'note') {
          const n = this.sql
            .exec<{ n: number }>(
              `SELECT COUNT(*) AS n FROM board_objects WHERE aid = ? AND frame = ? AND kind = 'note'`,
              a.id,
              o.frame,
            )
            .one().n;
          if (n >= MAX_NOTES_PER_FRAME)
            fail('limit', `每頁最多 ${MAX_NOTES_PER_FRAME} 張便利貼，請講師開新的一頁`);
        }
        if (!host) {
          const mine = this.sql
            .exec<{ n: number }>(
              `SELECT COUNT(*) AS n FROM board_objects WHERE aid = ? AND frame = ? AND pid = ?`,
              a.id,
              o.frame,
              att.pid,
            )
            .one().n;
          if (mine >= MAX_OBJECTS_PER_PERSON_FRAME)
            fail('limit', `每人每頁最多 ${MAX_OBJECTS_PER_PERSON_FRAME} 個物件`);
        }
        const { id, frame, kind, x, y, w, h, ...rest } = o;
        if (rest.text && rest.text.length > NOTE_TEXT_MAX) fail('invalid');
        const hidden = rest.text && matchesIgnore(rest.text, this.meta!.ignoreWords) ? 1 : 0;
        this.sql.exec(
          `INSERT INTO board_objects (id, aid, frame, kind, x, y, w, h, z, data, pid, hidden, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          a.id,
          frame,
          kind,
          x,
          y,
          w,
          h,
          kind === 'group' ? this.minZ(a.id) : this.nextZ(a.id),
          JSON.stringify(rest),
          att.pid,
          hidden,
          now,
          now,
        );
        this.objCache.set(id, { aid: a.id, pid: att.pid, locked: false, frame, kind });
        this.dirtyItem(a.id, id);
        continue;
      }
      const meta = this.objMeta(op.id);
      if (!meta || meta.aid !== a.id) {
        if (op.k === 'del') continue; // 已經刪掉了
        fail('not_found', '這個物件已被刪除');
      }
      ownFrame(meta!.frame);
      if (!host && !canTouch(cfg.mode, meta!, att.pid))
        fail('forbidden', meta!.locked ? '這個物件被講師鎖定了' : '只能移動自己的物件');
      if (op.k === 'del') {
        this.deleteObj(a.id, op.id);
        continue;
      }
      // 以欄位為單位「後到者為準」：一人改文字、一人改位置，兩者都保留
      const row = this.sql.exec<ObjRow>(`SELECT * FROM board_objects WHERE id = ?`, op.id).one();
      const { top, back, x, y, w, h, ...rest } = op.patch;
      // 連線的兩端、圖片來源不能改（要改就刪掉重拉）
      delete rest.from;
      delete rest.to;
      delete rest.src;
      if (row.kind === 'sticker' && rest.text != null && !(STICKERS as readonly string[]).includes(rest.text))
        fail('invalid');
      const data = { ...(JSON.parse(row.data) as object), ...rest };
      const text = (data as { text?: string }).text;
      const hidden =
        row.hidden || (rest.text != null && matchesIgnore(rest.text, this.meta!.ignoreWords) ? 1 : 0);
      this.sql.exec(
        `UPDATE board_objects SET x = ?, y = ?, w = ?, h = ?, z = ?, data = ?, hidden = ?, ver = ver + 1, updated_at = ? WHERE id = ?`,
        x ?? row.x,
        y ?? row.y,
        w ?? row.w,
        h ?? row.h,
        back ? this.minZ(a.id) : top && row.kind !== 'group' ? this.nextZ(a.id) : row.z,
        JSON.stringify(data),
        hidden,
        now,
        op.id,
      );
      void text;
      this.drags.get(a.id)?.delete(op.id);
      this.dirtyItem(a.id, op.id);
    }
    this.markState();
  }

  /** 白板設定變了：刪掉被移除的頁、揭曉或權限改變時重送現狀 */
  private onBoardConfig(a: ActRow, before: BoardConfig, after: BoardConfig) {
    const keep = new Set(after.frames.map((f) => f.id));
    // 背景圖必須是這個白板上傳過的檔案
    for (const f of after.frames) if (f.img && !this.fileIn(a.id, f.img)) delete f.img;
    for (const f of before.frames)
      if (!keep.has(f.id)) {
        this.sql.exec(
          `DELETE FROM reactions WHERE aid = ? AND target IN (SELECT id FROM board_objects WHERE aid = ? AND frame = ?)`,
          a.id,
          a.id,
          f.id,
        );
        this.sql.exec(`DELETE FROM board_objects WHERE aid = ? AND frame = ?`, a.id, f.id);
        for (const [id, o] of this.objCache) if (o.aid === a.id && o.frame === f.id) this.objCache.delete(id);
      }
    if (after.page >= after.frames.length) after.page = after.frames.length - 1;
    if (
      before.blind !== after.blind ||
      before.revealed !== after.revealed ||
      before.frames.length !== after.frames.length ||
      before.dots !== after.dots
    )
      this.viewDirty.add(a.id);
  }

  private onDrag(ws: WebSocket, att: Attachment, aid: string, id: string, x: number, y: number) {
    if (att.role === 'stage' || !this.dragLimiter.allow(att.pid)) return;
    const a = this.acts.get(aid);
    if (!a || a.type !== 'board') return;
    if (att.role !== 'host') {
      if (a.status !== 'open') return;
      const meta = this.objMeta(id);
      if (!meta || meta.aid !== aid || !canTouch((a.config as BoardConfig).mode, meta, att.pid)) return;
    }
    let m = this.drags.get(aid);
    if (!m) this.drags.set(aid, (m = new Map()));
    m.set(id, { x, y, from: ws });
    this.scheduleFlush();
  }

  private onEditing(ws: WebSocket, att: Attachment, aid: string, id: string | null) {
    if (att.role === 'stage') return;
    let m = this.editing.get(aid);
    if (!m) this.editing.set(aid, (m = new Map()));
    for (const [k, e] of m) if (e.ws === ws) m.delete(k);
    if (id)
      m.set(id, {
        name: att.role === 'host' ? att.name || '講師' : (this.names.get(att.pid)?.name ?? att.name),
        ws,
      });
    this.editingDirty.add(aid);
    this.scheduleFlush();
  }

  /* ================= 檢視（依角色過濾） ================= */

  /* ---------- 脈動回饋、表情、抽籤（第 3 階段） ---------- */

  private pulseOn(): boolean {
    return this.meta?.pulse !== false;
  }

  private onPulse(att: Attachment, v: Pulse | null): ServerMessage | void {
    if (att.role !== 'participant') fail('forbidden');
    if (!this.pulseOn()) fail('closed', '講師沒有開放節奏回饋');
    if (v)
      this.sql.exec(`INSERT OR REPLACE INTO pulse (pid, v, at) VALUES (?, ?, ?)`, att.pid, v, Date.now());
    else this.sql.exec(`DELETE FROM pulse WHERE pid = ?`, att.pid);
    this.pulseDirty = true;
    this.scheduleFlush();
  }

  private onEmote(att: Attachment, e: Emote) {
    // 表情不需要確認：不合規定就安靜丟掉
    if (att.role !== 'participant' || !this.pulseOn() || this.meta!.status !== 'live') return;
    if (this.names.get(att.pid)?.blocked || !this.emoteLimiter.allow(att.pid)) return;
    this.emotes.set(e, (this.emotes.get(e) ?? 0) + 1);
    this.scheduleFlush();
  }

  /** 在線、沒被封鎖的學員 */
  private onlineParticipants(sockets = this.openSockets()): Set<string> {
    const out = new Set<string>();
    for (const w of sockets) {
      const a = w.deserializeAttachment() as Attachment;
      if (a.role === 'participant' && !this.names.get(a.pid)?.blocked) out.add(a.pid);
    }
    return out;
  }

  private pickedPids(): Set<string> {
    return new Set(
      this.sql
        .exec<{ pid: string }>(`SELECT DISTINCT pid FROM picks`)
        .toArray()
        .map((r) => r.pid),
    );
  }

  private onPick(att: Attachment, op: string, fresh: boolean): ServerMessage {
    const online = this.onlineParticipants();
    const done = fresh ? this.pickedPids() : new Set<string>();
    const pool = [...online].filter((pid) => !done.has(pid));
    if (!pool.length) fail('not_found', online.size ? '在線學員都抽過了' : '目前沒有在線學員');
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const pid = pool[buf[0]! % pool.length]!;
    const at = Date.now();
    this.sql.exec(`INSERT INTO picks (pid, at) VALUES (?, ?)`, pid, at);
    this.audit(att, 'pick', pid);
    const msg: ServerMessage = {
      t: 'picked',
      pid,
      name: this.names.get(pid)?.name ?? '',
      at,
      left: pool.length - 1 + (fresh ? 0 : 1),
    };
    const json = JSON.stringify(msg);
    for (const w of this.openSockets()) this.rawSend(w, json);
    return { t: 'ack', op, id: pid };
  }

  private startTimer(secs: number, label: string) {
    const now = Date.now();
    this.meta!.timer = {
      total: secs * 1000,
      endsAt: now + secs * 1000,
      left: secs * 1000,
      label,
      big: this.timerLook().full,
      at: now,
    };
    void this.scheduleAlarm(now + secs * 1000);
  }

  private timerLook(): TimerLook {
    return TimerLook.parse(this.meta?.timerLook ?? {});
  }

  /** 大計時器數到 0：外觀設定有「時間到自動截止」就截止目前開放中的活動（流程說明、提問牆除外） */
  private timerDue(now: number): number | null {
    const t = this.meta?.timer;
    if (!t || t.endsAt == null || t.done) return null;
    if (t.endsAt > now + 200) return t.endsAt;
    t.done = true;
    if (this.timerLook().lock) {
      const cur = this.meta!.current ? this.acts.get(this.meta!.current) : undefined;
      if (cur && cur.status === 'open' && cur.type !== 'segment' && cur.id !== this.meta!.wall)
        this.setActStatus(cur, 'closed', 'timer');
    }
    this.saveMeta();
    return null;
  }

  private onTimer(m: Extract<ClientMessage, { t: 'host.timer' }>) {
    const meta = this.meta!;
    const now = Date.now();
    const tm = meta.timer;
    if (m.action === 'start') {
      if (!m.secs || m.secs <= 0) fail('invalid', '請設定時間');
      this.startTimer(m.secs!, m.label ?? '');
    } else if (m.action === 'hide') meta.timer = null;
    else if (m.action === 'look') {
      meta.timerLook = { ...(meta.timerLook ?? {}), ...(m.look ?? {}) };
      if (tm && m.look?.full != null) {
        tm.big = m.look.full;
        tm.at = now;
      }
    } else {
      if (!tm) fail('invalid', '計時器還沒開始');
      const t = tm!;
      if (m.action === 'pause' && t.endsAt != null) {
        t.left = Math.max(0, t.endsAt - now);
        t.endsAt = null;
      } else if (m.action === 'resume' && t.endsAt == null && t.left > 0) t.endsAt = now + t.left;
      else if (m.action === 'add') {
        const d = (m.secs ?? 60) * 1000;
        if (t.endsAt != null) t.endsAt = Math.max(now, t.endsAt + d);
        else t.left = Math.max(0, t.left + d);
        const left = t.endsAt != null ? t.endsAt - now : t.left;
        t.total = Math.max(t.total, left);
      } else if (m.action === 'reset') {
        t.endsAt = null;
        t.left = t.total;
      } else if (m.action === 'big') {
        t.big = m.big ?? !t.big;
        meta.timerLook = { ...(meta.timerLook ?? {}), full: t.big };
      }
      if (m.label != null) t.label = m.label;
      t.at = now;
      if (t.endsAt != null && m.action !== 'big') {
        t.done = false;
        void this.scheduleAlarm(t.endsAt);
      }
    }
    this.saveMeta();
    return this.markState();
  }

  private timerInfo(): SessionState['timer'] {
    const t = this.meta?.timer;
    if (!t) return null;
    const left = t.endsAt != null ? Math.max(0, t.endsAt - Date.now()) : t.left;
    return {
      total: t.total,
      left,
      running: t.endsAt != null && left > 0,
      label: t.label,
      big: t.big,
      at: t.at,
    };
  }

  /** 下一步：截止目前活動，開放並投影下一個；有預計時間就開始大計時器 */
  private onNext(att: Attachment, op: string, lang?: 'zh' | 'en'): ServerMessage {
    const meta = this.meta!;
    const list = this.sortedActs();
    const i = meta.current ? list.findIndex((a) => a.id === meta.current) : -1;
    const cur = i >= 0 ? list[i]! : null;
    if (cur?.status === 'open' && cur.type !== 'segment' && cur.id !== meta.wall)
      this.setActStatus(cur, 'closed', att.pid);
    // 提問牆整場都開著，不算在流程裡
    const next = list.slice(i + 1).find((a) => a.id !== meta.wall) ?? null;
    if (!next) {
      meta.current = null;
      this.saveMeta();
      this.markState();
      return { t: 'ack', op };
    }
    if (next.status === 'draft') this.setActStatus(next, 'open', att.pid);
    meta.current = next.id;
    if (next.common.plan > 0)
      this.startTimer(next.common.plan * 60, headOf(next, lang) || typeLabel(next.type, lang));
    this.saveMeta();
    this.audit(att, 'next', next.id);
    this.markState();
    return { t: 'ack', op, id: next.id };
  }

  private onGroups(att: Attachment, m: Extract<ClientMessage, { t: 'host.groups' }>) {
    const meta = this.meta!;
    const online = [...this.onlineParticipants()];
    if (m.action === 'clear') meta.groups = null;
    else if (m.action === 'rename') {
      const g = meta.groups ?? fail('invalid', '還沒有分組');
      g!.names = g!.names.map((n, i) => m.names?.[i] || n);
    } else if (m.action === 'fill') {
      const g = meta.groups ?? fail('invalid', '還沒有分組');
      const of = new Map(Object.entries(g!.of));
      fillGroups(of, g!.names.length, online);
      g!.of = Object.fromEntries(of);
    } else {
      if (!online.length) fail('not_found', '目前沒有在線學員');
      const answers = new Map<string, number>();
      let options: string[] = [];
      if (m.by !== 'random') {
        const a = this.act(m.aid ?? fail('invalid', '請選一個投票或小測驗'));
        if (a.type === 'poll' && !(a.config as PollConfig).multi) options = (a.config as PollConfig).options;
        else if (a.type === 'quiz') options = (a.config as QuizConfig).options;
        else fail('invalid', '依答案分組要用單選投票或小測驗');
        for (const r of this.sql.exec<{ pid: string; payload: string }>(
          `SELECT pid, payload FROM responses WHERE aid = ? AND single = 1`,
          a.id,
        )) {
          const p = JSON.parse(r.payload) as { choices?: number[]; choice?: number };
          const v = p.choice ?? p.choices?.[0];
          if (v != null) answers.set(r.pid, v);
        }
      }
      const r = makeGroups(online, m.n, m.by, answers);
      const names =
        m.by === 'answer' && r.keys.length
          ? r.keys.map((k) => (options[k] ?? '').slice(0, 20) || groupLabel(k, m.lang))
          : Array.from({ length: r.n }, (_, i) => groupLabel(i, m.lang));
      meta.groups = { names, of: Object.fromEntries(r.of), show: meta.groups?.show ?? false, at: Date.now() };
    }
    if (meta.groups) meta.groups.at = Date.now();
    this.saveMeta();
    this.audit(att, 'groups.' + m.action, m.by);
    return this.markState();
  }

  /** 分組資訊（給所有人；講師與舞台多拿每組名單） */
  private groupsInfo(att: Attachment): SessionState['groups'] {
    const g = this.meta?.groups;
    if (!g) return null;
    const members: string[][] = g.names.map(() => []);
    for (const [pid, i] of Object.entries(g.of)) members[i]?.push(this.names.get(pid)?.name ?? '');
    for (const m of members) m.sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    return {
      names: g.names,
      sizes: members.map((m) => m.length),
      members: att.role === 'participant' ? undefined : members,
      show: g.show,
      at: g.at,
    };
  }

  private myGroup(pid: string) {
    const g = this.meta?.groups;
    const i = g?.of[pid];
    if (!g || i == null) return null;
    const mates = Object.entries(g.of)
      .filter(([p, k]) => k === i && p !== pid)
      .map(([p]) => this.names.get(p)?.name ?? '')
      .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    return { i, name: g.names[i] ?? '', mates };
  }

  private picksList() {
    return this.sql
      .exec<{ pid: string; at: number }>(`SELECT pid, at FROM picks ORDER BY at DESC LIMIT 100`)
      .toArray()
      .map((r) => ({ pid: r.pid, name: this.names.get(r.pid)?.name ?? '', at: r.at }));
  }

  private myPulse(pid: string): { v: Pulse; age: number } | null {
    const r = this.sql
      .exec<{ v: string; at: number }>(`SELECT v, at FROM pulse WHERE pid = ?`, pid)
      .toArray()[0];
    const age = r ? Date.now() - r.at : Infinity;
    return r && age < PULSE_TTL ? { v: r.v as Pulse, age } : null;
  }

  private targetAid(att: Attachment): string | null {
    const cur = this.meta?.current ?? null;
    const aid = att.role === 'host' ? (att.watch ?? cur) : cur;
    if (!aid) return null;
    const a = this.acts.get(aid);
    if (!a) return null;
    if (att.role !== 'host' && a.status === 'draft') return null;
    return aid;
  }

  private sessionState(att: Attachment): SessionState {
    const m = this.meta!;
    return {
      id: m.id,
      code: m.code,
      title: m.title,
      mode: m.mode,
      theme: m.theme,
      status: m.status,
      locked: m.locked,
      current: m.current,
      ignoreWords: att.role === 'host' ? m.ignoreWords : undefined,
      pulse: m.pulse !== false,
      bigQr: m.bigQr === true,
      // 研習結束後，學員與投影不再看到提問牆與聚焦的提問（講師端保留，重新開放就回來）
      wall: m.wall && this.acts.has(m.wall) && (att.role === 'host' || m.status === 'live') ? m.wall : null,
      spot: att.role === 'host' || m.status === 'live' ? this.spotInfo() : null,
      groups: this.groupsInfo(att),
      timer: this.timerInfo(),
      timerLook: this.timerLook(),
      cert: this.certSettings(),
      picks: att.role === 'host' ? this.picksList() : undefined,
      res: this.resList(att.role),
      push: this.pushInfo(),
      review: (() => {
        const rv = this.reviewSettings();
        return { ...rv, until: reviewUntil(m.endedAt, rv.days) };
      })(),
      createdAt: m.createdAt,
    };
  }

  private spotInfo(): SessionState['spot'] {
    const sp = this.meta?.spot;
    if (!sp) return null;
    const r = this.sql
      .exec<{ payload: string; pid: string }>(
        `SELECT payload, pid FROM responses WHERE id = ? AND aid = ?`,
        sp.id,
        sp.aid,
      )
      .toArray()[0];
    const a = this.acts.get(sp.aid);
    if (!r || !a) return null;
    const p = JSON.parse(r.payload) as { text: string; img?: string; url?: string };
    const gallery = a.type === 'gallery';
    const likes = this.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM ${gallery ? 'ratings' : 'reactions'} WHERE aid = ? AND target = ?`,
        sp.aid,
        sp.id,
      )
      .one().n;
    return {
      aid: sp.aid,
      id: sp.id,
      text: p.text,
      likes,
      at: sp.at,
      img: gallery && p.img ? `/f/${this.meta!.id}/${p.img}` : undefined,
      url: gallery ? p.url : undefined,
      name:
        gallery && this.showName(a, { pid: '', role: 'stage', name: '', watch: null })
          ? this.displayName(r.pid)
          : undefined,
    };
  }

  /** 目前的提問牆活動（學員看得到的狀態才算） */
  private wallAct(): ActRow | null {
    const w = this.meta?.wall;
    const a = w ? this.acts.get(w) : undefined;
    return a && a.type === 'qa' && a.status !== 'draft' ? a : null;
  }

  /** 這條連線看得到的提問牆：投影不需要；研習結束後學員也看不到（講師照舊） */
  private wallFor(att: Attachment): ActRow | null {
    if (att.role === 'stage') return null;
    if (att.role !== 'host' && this.meta?.status !== 'live') return null;
    return this.wallAct();
  }

  private counts(): Map<string, number> {
    const out = new Map<string, number>();
    for (const r of this.sql.exec<{ aid: string; n: number }>(
      `SELECT aid, COUNT(DISTINCT pid) AS n FROM responses GROUP BY aid`,
    ))
      out.set(r.aid, r.n);
    for (const r of this.sql.exec<{ aid: string; n: number }>(
      `SELECT aid, COUNT(*) AS n FROM board_objects GROUP BY aid`,
    ))
      out.set(r.aid, r.n);
    return out;
  }

  private infoOf(a: ActRow, counts: Map<string, number>) {
    return {
      id: a.id,
      type: a.type,
      title: a.title,
      status: a.status,
      common: a.common,
      config: a.config as unknown,
      closesAt: a.closesAt,
      count: counts.get(a.id) ?? 0,
    };
  }

  private stateMsg(att: Attachment, counts: Map<string, number>): ServerMessage {
    const info = (a: ActRow) => this.infoOf(a, counts);
    let agenda: ReturnType<typeof info>[];
    if (att.role === 'host') agenda = this.sortedActs().map(info);
    else {
      const aid = this.targetAid(att);
      const a = aid ? this.acts.get(aid) : null;
      agenda = a ? [info(this.publicAct(a))] : [];
    }
    const wall = att.role === 'participant' ? this.wallFor(att) : null;
    return {
      t: 'state',
      seq: ++this.seq,
      session: this.sessionState(att),
      agenda,
      wall: wall ? info(wall) : att.role === 'participant' ? null : undefined,
      you: {
        pid: att.pid,
        role: att.role,
        name: att.role === 'participant' ? (this.names.get(att.pid)?.name ?? att.name) : att.name,
        pulse: att.role === 'participant' ? this.myPulse(att.pid) : undefined,
        group: att.role === 'participant' ? this.myGroup(att.pid) : undefined,
      },
    };
  }

  /** 給學員與舞台的活動設定：拿掉只有講師需要的欄位 */
  private publicAct(a: ActRow): ActRow {
    if (a.type === 'opentext') return { ...a, config: { ...(a.config as OpenTextConfig), bank: [] } };
    // 小測驗：公布前不讓學員與舞台知道正確答案
    if (a.type === 'quiz' && a.status !== 'revealed')
      return { ...a, config: { ...(a.config as QuizConfig), correct: -1, explain: '' } };
    return a;
  }

  private sendState(ws: WebSocket, att: Attachment) {
    this.send(ws, this.stateMsg(att, this.counts()));
  }

  private resultsHidden(a: ActRow, att: Attachment): boolean {
    return att.role !== 'host' && a.common.hideResults && a.status === 'open';
  }

  private aggFor(a: ActRow, att: Attachment): Agg | null {
    if (this.resultsHidden(a, att)) return null;
    const rows = this.sql.exec<RespRow>(`SELECT * FROM responses WHERE aid = ?`, a.id).toArray();
    if (a.type === 'ranking')
      return rankAgg(
        a.config as RankingConfig,
        rows.map((r) => (JSON.parse(r.payload) as { order: number[] }).order),
      );
    if (a.type === 'quadrant')
      return quadAgg(rows.map((r) => (JSON.parse(r.payload) as { pt: [number, number] }).pt));
    if (a.type === 'quiz')
      return quizAgg(
        a.config as QuizConfig,
        rows.map((r) => (JSON.parse(r.payload) as { choice: number }).choice),
        att.role === 'host' || a.status === 'revealed',
      );
    if (a.type === 'poll')
      return pollAgg(
        a.config as PollConfig,
        rows.map((r) => (JSON.parse(r.payload) as { choices: number[] }).choices),
      );
    if (a.type === 'scale')
      return scaleAgg(
        a.config as ScaleConfig,
        rows.map((r) => (JSON.parse(r.payload) as { ratings: (number | null)[] }).ratings),
      );
    const hiddenWords = new Set(
      this.sql
        .exec<{ word: string }>(`SELECT word FROM hidden_words WHERE aid = ?`, a.id)
        .toArray()
        .map((r) => r.word),
    );
    return wordAgg(
      rows.map((r) => ({
        pid: r.pid,
        w: (JSON.parse(r.payload) as { w: string }).w,
        key: r.word ?? '',
        hidden: !!r.hidden,
      })),
      hiddenWords,
      att.role === 'host',
    );
  }

  private mineFor(a: ActRow, pid: string): Mine | undefined {
    if (a.type === 'wordcloud') return { words: this.myWords(a.id, pid) };
    if (ACTIVITY_KIND[a.type] !== 'agg') return undefined;
    const r = this.sql
      .exec<{ payload: string }>(
        `SELECT payload FROM responses WHERE aid = ? AND pid = ? AND single = 1`,
        a.id,
        pid,
      )
      .toArray()[0];
    return r ? (JSON.parse(r.payload) as Mine) : {};
  }

  private showName(a: ActRow, att: Attachment): boolean {
    // 匿名提問：連講師都看不到
    if (a.type === 'qa' && (a.config as QaConfig).anonymous === true) return false;
    return att.role === 'host' || (this.meta!.mode === 'named' && a.common.showNames);
  }

  /** 一筆文字項目（開放問答卡、QA）給某個人看的樣子；看不到回傳 null */
  private textItem(
    a: ActRow,
    r: RespRow,
    att: Attachment,
    likes: number,
    liked: boolean,
    rt?: Map<string, Map<string, number>>,
  ): TextItem | null {
    const own = r.pid === att.pid;
    if (att.role !== 'host') {
      if (r.hidden && !own) return null;
      if (this.resultsHidden(a, att) && !own) return null;
    }
    const p = JSON.parse(r.payload) as { text: string; prompt?: string };
    return {
      id: r.id,
      text: p.text,
      prompt: p.prompt,
      name: this.showName(a, att) ? this.displayName(r.pid) : undefined,
      own,
      likes,
      liked,
      hidden: !!r.hidden,
      pinned: !!r.pinned,
      answered: !!r.answered,
      at: r.created_at,
      ...(a.type === 'gallery'
        ? this.galleryBits(r, p as unknown as { img?: string; thumb?: string; url?: string }, att, rt)
        : {}),
    };
  }

  private galleryBits(
    r: RespRow,
    g: { img?: string; thumb?: string; url?: string },
    att: Attachment,
    rt?: Map<string, Map<string, number>>,
  ): Partial<TextItem> {
    const m = rt?.get(r.id);
    let sum = 0;
    for (const v of m?.values() ?? []) sum += v;
    const n = m?.size ?? 0;
    return {
      img: g.img ? `/f/${this.meta!.id}/${g.img}` : undefined,
      thumb: g.thumb ? `/f/${this.meta!.id}/${g.thumb}` : undefined,
      url: g.url,
      stars: n ? Math.round((sum / n) * 10) / 10 : 0,
      votes: n,
      mystar: m?.get(att.pid),
    };
  }

  private boardItem(
    a: ActRow,
    o: ObjRow,
    att: Attachment,
    lk?: { likes: Map<string, number>; liked: Set<string> },
  ): BoardObj | null {
    const own = o.pid === att.pid;
    const cfg = a.config as BoardConfig;
    if (att.role !== 'host') {
      if (o.hidden && !own) return null;
      if (cfg.blind && !cfg.revealed && !own) return null;
    }
    return {
      ...(JSON.parse(o.data) as object),
      id: o.id,
      frame: o.frame,
      kind: o.kind as BoardObj['kind'],
      x: o.x,
      y: o.y,
      w: o.w,
      h: o.h,
      z: o.z,
      ver: o.ver,
      name: this.showName(a, att) ? this.displayName(o.pid) : undefined,
      own,
      locked: !!o.locked,
      hidden: !!o.hidden,
      pinned: !!o.pinned,
      ...(o.kind === 'note' && lk && (cfg.dots || lk.likes.get(o.id))
        ? { dots: lk.likes.get(o.id) ?? 0, dotted: lk.liked.has(o.id) }
        : {}),
    };
  }

  private likesFor(aid: string, pid: string, ids?: string[]) {
    return this.likesOf(this.reactionsOf(aid, ids), pid);
  }

  /** 讀一次讚／點點（每個目標：誰按的），廣播時所有連線共用 */
  private reactionsOf(aid: string, ids?: string[]): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    // SQLite 每個查詢最多 100 個參數：太多就整個活動一起讀
    if (ids && ids.length > MAX_SQL_IDS) ids = undefined;
    if (ids && !ids.length) return out;
    const filter = ids ? ` AND target IN (${ids.map(() => '?').join(',')})` : '';
    for (const r of this.sql.exec<{ target: string; pid: string }>(
      `SELECT target, pid FROM reactions WHERE aid = ?${filter}`,
      aid,
      ...(ids ?? []),
    )) {
      let set = out.get(r.target);
      if (!set) out.set(r.target, (set = new Set()));
      set.add(r.pid);
    }
    return out;
  }

  private likesOf(rx: Map<string, Set<string>>, pid: string) {
    const likes = new Map<string, number>();
    const liked = new Set<string>();
    for (const [target, set] of rx) {
      likes.set(target, set.size);
      if (set.has(pid)) liked.add(target);
    }
    return { likes, liked };
  }

  private buildView(aid: string, att: Attachment): ActivityView {
    const a = this.acts.get(aid)!;
    const view: ActivityView = { aid };
    if (ACTIVITY_KIND[a.type] === 'agg') {
      view.agg = this.aggFor(a, att);
      view.mine = this.mineFor(a, att.pid);
    } else if (a.type === 'board') {
      const lk = this.likesFor(aid, att.pid);
      view.items = this.sql
        .exec<ObjRow>(`SELECT * FROM board_objects WHERE aid = ? ORDER BY z`, aid)
        .toArray()
        .map((o) => this.boardItem(a, o, att, lk))
        .filter((x): x is BoardObj => !!x);
    } else {
      const { likes, liked } = this.likesFor(aid, att.pid);
      const rt = a.type === 'gallery' ? this.ratingsOf(aid) : undefined;
      view.items = this.sql
        .exec<RespRow>(`SELECT * FROM responses WHERE aid = ? ORDER BY created_at`, aid)
        .toArray()
        .map((r) => this.textItem(a, r, att, likes.get(r.id) ?? 0, liked.has(r.id), rt))
        .filter((x): x is TextItem => !!x);
    }
    return view;
  }

  /** 提問牆的完整現狀（舞台不需要） */
  private sendWall(ws: WebSocket, att: Attachment) {
    const w = this.wallFor(att);
    att.wallAid = w?.id ?? null;
    ws.serializeAttachment(att);
    if (w) this.send(ws, { t: 'wall', seq: ++this.seq, view: this.buildView(w.id, att) });
  }

  private sendView(ws: WebSocket, att: Attachment) {
    const aid = this.targetAid(att);
    att.viewAid = aid;
    ws.serializeAttachment(att);
    if (!aid) return;
    this.send(ws, { t: 'view', seq: ++this.seq, view: this.buildView(aid, att) });
    const ed = this.editing.get(aid);
    if (ed?.size)
      this.send(ws, { t: 'editing', aid, by: Object.fromEntries([...ed].map(([k, v]) => [k, v.name])) });
  }

  /* ================= 合併廣播 ================= */

  private markState() {
    this.stateDirty = true;
    this.scheduleFlush();
  }

  private dirtyItem(aid: string, id: string) {
    let s = this.itemsDirty.get(aid);
    if (!s) this.itemsDirty.set(aid, (s = new Set()));
    s.add(id);
    this.scheduleFlush();
  }

  private scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => this.flush(), FLUSH_MS);
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((w) => !this.closing.has(w) && w.readyState === WebSocket.OPEN);
  }

  private flush() {
    this.flushTimer = null;
    if (!this.meta) return;
    const sockets = this.openSockets();
    this.closing.clear();
    const stateDirty = this.stateDirty;
    const aggDirty = this.aggDirty;
    const viewDirty = this.viewDirty;
    const itemsDirty = this.itemsDirty;
    const drags = this.drags;
    const editingDirty = this.editingDirty;
    this.stateDirty = false;
    this.aggDirty = new Set();
    this.viewDirty = new Set();
    this.itemsDirty = new Map();
    this.drags = new Map();
    this.editingDirty = new Set();

    const counts = stateDirty ? this.counts() : new Map<string, number>();
    // 同一種角色看到的聚合結果相同，只算一次
    const aggCache = new Map<string, string>();
    // 變動的原始資料只讀一次
    const rawItems = new Map<
      string,
      {
        rows: Map<string, RespRow | ObjRow>;
        gone: string[];
        rx: Map<string, Set<string>>;
        rt?: Map<string, Map<string, number>>;
      }
    >();
    const loadRaw = (aid: string) => {
      let r = rawItems.get(aid);
      if (r) return r;
      const a = this.acts.get(aid);
      const ids = [...(itemsDirty.get(aid) ?? [])];
      const rows = new Map<string, RespRow | ObjRow>();
      if (a && ids.length) {
        const table = a.type === 'board' ? 'board_objects' : 'responses';
        // SQLite 每個查詢最多 100 個參數：分批讀（100 人同時貼便利貼時一批會超過）
        for (let i = 0; i < ids.length; i += MAX_SQL_IDS) {
          const part = ids.slice(i, i + MAX_SQL_IDS);
          for (const row of this.sql.exec<RespRow | ObjRow>(
            `SELECT * FROM ${table} WHERE id IN (${part.map(() => '?').join(',')})`,
            ...part,
          ))
            rows.set(row.id, row);
        }
      }
      r = {
        rows,
        gone: ids.filter((id) => !rows.has(id)),
        rx: this.reactionsOf(aid, [...rows.keys()]),
        rt: a?.type === 'gallery' ? this.ratingsOf(aid, [...rows.keys()]) : undefined,
      };
      rawItems.set(aid, r);
      return r;
    };
    const itemsMsg = (a: ActRow, att: Attachment): ServerMessage => {
      const { rows, gone, rx, rt } = loadRaw(a.id);
      const up: Item[] = [];
      const rm = [...gone];
      const isBoard = a.type === 'board';
      const lk = this.likesOf(rx, att.pid);
      for (const [id, row] of rows) {
        const it = isBoard
          ? this.boardItem(a, row as ObjRow, att, lk)
          : this.textItem(a, row as RespRow, att, lk.likes.get(id) ?? 0, lk.liked.has(id), rt);
        if (it) up.push(it);
        else rm.push(id);
      }
      return { t: 'items', seq: ++this.seq, aid: a.id, up, rm };
    };
    const wallNow = this.wallAct();

    for (const ws of sockets) {
      // 一條連線出錯不要拖累其他人（變動已經從待送清單拿出來了）
      try {
        const att = ws.deserializeAttachment() as Attachment;
        if (stateDirty) this.send(ws, this.stateMsg(att, counts));
        // 提問牆：不是目前活動時另外送（學員隨時可以打開來看、提問、按讚）
        if (att.role !== 'stage') {
          const wid = this.wallFor(att)?.id ?? null;
          if (wid !== (att.wallAid ?? null) || (wid && viewDirty.has(wid))) this.sendWall(ws, att);
          else if (wid && itemsDirty.has(wid) && wid !== this.targetAid(att))
            this.send(ws, itemsMsg(wallNow!, att));
        }
        const aid = this.targetAid(att);
        if (aid !== att.viewAid || (aid && viewDirty.has(aid))) {
          this.sendView(ws, att);
          continue;
        }
        if (!aid) continue;
        const a = this.acts.get(aid)!;
        if (aggDirty.has(aid)) {
          const key = `${aid}:${att.role}:${this.resultsHidden(a, att)}`;
          let json = aggCache.get(key);
          if (!json) {
            json = JSON.stringify({
              t: 'agg',
              seq: 0,
              aid,
              agg: this.aggFor(a, att),
            } satisfies ServerMessage);
            aggCache.set(key, json);
          }
          this.rawSend(ws, json);
        }
        if (itemsDirty.has(aid)) this.send(ws, itemsMsg(a, att));
        const d = drags.get(aid);
        if (d?.size) {
          const moves = [...d].filter(([, v]) => v.from !== ws).map(([id, v]) => ({ id, x: v.x, y: v.y }));
          if (moves.length) this.send(ws, { t: 'drag', aid, moves });
        }
        if (editingDirty.has(aid)) {
          const ed = this.editing.get(aid) ?? new Map();
          this.send(ws, {
            t: 'editing',
            aid,
            by: Object.fromEntries([...ed].filter(([, v]) => v.ws !== ws).map(([k, v]) => [k, v.name])),
          });
        }
      } catch (e) {
        console.error('flush', e);
      }
    }

    // 表情：舞台與講師
    if (this.emotes.size) {
      const json = JSON.stringify({
        t: 'emotes',
        counts: Object.fromEntries(this.emotes),
      } satisfies ServerMessage);
      this.emotes = new Map();
      for (const w of sockets) {
        const r = (w.deserializeAttachment() as Attachment).role;
        if (r !== 'participant') this.rawSend(w, json);
      }
    }
    // 脈動回饋：只給講師（有人進出也要重算，因為只算在線的人）
    if (this.pulseDirty || this.presenceDirty) {
      this.pulseDirty = false;
      const hosts = sockets.filter((w) => (w.deserializeAttachment() as Attachment).role === 'host');
      if (hosts.length) {
        const online = this.onlineParticipants(sockets);
        const now = Date.now();
        const votes: [Pulse, number][] = [];
        if (this.pulseOn())
          for (const r of this.sql.exec<{ pid: string; v: string; at: number }>(
            `SELECT pid, v, at FROM pulse WHERE at > ?`,
            now - PULSE_TTL,
          ))
            if (online.has(r.pid)) votes.push([r.v as Pulse, now - r.at]);
        const json = JSON.stringify({ t: 'pulse', online: online.size, votes } satisfies ServerMessage);
        for (const w of hosts) this.rawSend(w, json);
      }
    }

    if (this.presenceDirty) {
      this.presenceDirty = false;
      const byRole = { host: 0, stage: 0, participant: 0 };
      const onlinePids = new Set<string>();
      for (const w of sockets) {
        const att = w.deserializeAttachment() as Attachment;
        byRole[att.role]++;
        if (att.role === 'participant') onlinePids.add(att.pid);
      }
      const base = { t: 'presence', online: sockets.length, byRole } as const;
      const pub = JSON.stringify(base);
      let hostMsg: string | null = null;
      for (const w of sockets) {
        const att = w.deserializeAttachment() as Attachment;
        if (att.role === 'host') {
          hostMsg ??= JSON.stringify({
            ...base,
            people: [...this.names].map(([pid, p]) => ({
              pid,
              name: p.name,
              online: onlinePids.has(pid),
              blocked: p.blocked,
            })),
          } satisfies ServerMessage);
          this.rawSend(w, hostMsg);
        } else this.rawSend(w, pub);
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    this.rawSend(ws, JSON.stringify(msg));
  }
  private rawSend(ws: WebSocket, data: string) {
    try {
      ws.send(data);
    } catch {
      /* 連線已關閉，下次 presence 會更新 */
    }
  }
}

/** 研習結束後不能做的講師操作：會讓投影離開「研習結束」畫面，或開始學員已無法參與的互動 */
function reopensLive(m: ClientOpMessage): boolean {
  switch (m.t) {
    case 'host.next':
    case 'host.pick':
      return true;
    case 'host.current':
      return m.aid != null;
    case 'host.status':
      return m.status === 'open';
    case 'host.groups':
      return m.action === 'make' || m.action === 'fill';
    case 'host.timer':
      return m.action === 'start' || m.action === 'resume' || m.action === 'add' || m.action === 'reset';
    default:
      return false;
  }
}

/** 分組預設名稱 */
function groupLabel(i: number, lang?: 'zh' | 'en'): string {
  return lang === 'en' ? `Group ${i + 1}` : `第 ${i + 1} 組`;
}
/** 活動標題；流程說明沒填標題時用所選類型（講解、小組討論、休息） */
function headOf(a: { title: string; type: ActivityType; config: unknown }, lang: 'zh' | 'en' = 'zh'): string {
  const h = activityHeadline(a);
  if (h || a.type !== 'segment') return h;
  const k = (a.config as { kind?: string } | null)?.kind ?? '';
  const kinds: Record<string, [string, string]> = {
    talk: ['講解', 'Talk'],
    discuss: ['小組討論', 'Group discussion'],
    break: ['休息', 'Break'],
  };
  return kinds[k]?.[lang === 'en' ? 1 : 0] ?? '';
}
function typeLabel(t: ActivityType, lang: 'zh' | 'en' = 'zh'): string {
  if (lang === 'en') return TYPE_EN[t];
  return {
    poll: '投票',
    wordcloud: '文字雲',
    opentext: '開放問答卡',
    scale: '量表',
    qa: 'QA 提問',
    board: '便利貼白板',
    ranking: '排序',
    quadrant: '象限矩陣',
    quiz: '小測驗',
    segment: '流程說明',
    gallery: '作品牆',
  }[t];
}
function idx(a: ActRow, list: ActRow[]): number {
  return list.findIndex((x) => x.id === a.id) + 1;
}

/** 不收這條連線：接起來、送出原因、用指定關閉碼關掉，讓客戶端停止重連 */
function refuseSocket(bye: ServerMessage, code: number, reason: string): Response {
  const pair = new WebSocketPair();
  const server = pair[1];
  server.accept();
  server.send(JSON.stringify(bye));
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: pair[0] });
}
