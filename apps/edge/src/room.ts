/**
 * 場次房間（規格第 4、6 節）：每個場次一個 Durable Object，是那場課唯一的裁判。
 * 所有 WebSocket 連到這裡，依序處理訊息、寫入自己的 SQLite、再合併廣播。
 * 使用 WebSocket Hibernation：沒有訊息時可以休眠，連線不中斷。
 */
import { DurableObject } from 'cloudflare:workers';
import {
  parseClientMessage,
  type ClientMessage,
  type Role,
  type RoomEvent,
  type ServerMessage,
} from '@irs/shared';
import type { Env } from './env';
import { RateLimiter } from './ratelimit';

/** 合併廣播的間隔（規格：100–250 毫秒） */
const FLUSH_MS = 100;
/** snapshot 附帶的最近事件數 */
const RECENT_EVENTS = 50;
/** 補送上限，超過就請客戶端重拿 snapshot */
const MAX_RESEND = 500;

interface Attachment {
  pid: string;
  role: Role;
  name: string;
  joinedAt: number;
  page?: number;
}

interface Meta {
  code: string;
  title: string;
  createdAt: number;
}

export class RoomDO extends DurableObject<Env> {
  private sql: SqlStorage;
  private meta: Meta | null = null;
  private seq = 0;
  private pending: { seq: number; ev: RoomEvent }[] = [];
  private presenceDirty = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private limiter = new RateLimiter(10, 1000);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // 保活不喚醒 DO、不算請求
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
      this.sql.exec(
        `CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, json TEXT NOT NULL, at INTEGER NOT NULL)`,
      );
      this.sql.exec(`CREATE TABLE IF NOT EXISTS ops (op TEXT PRIMARY KEY, seq INTEGER, at INTEGER NOT NULL)`);
      const m = this.sql.exec<{ v: string }>(`SELECT v FROM meta WHERE k = 'meta'`).toArray()[0];
      this.meta = m ? (JSON.parse(m.v) as Meta) : null;
      const s = this.sql.exec<{ s: number | null }>(`SELECT MAX(seq) AS s FROM events`).one();
      this.seq = s.s ?? 0;
    });
  }

  /* ---------- 由 Worker 呼叫的 RPC ---------- */

  async init(code: string, title: string): Promise<Meta> {
    if (this.meta) return this.meta;
    this.meta = { code, title, createdAt: Date.now() };
    this.sql.exec(`INSERT OR REPLACE INTO meta (k, v) VALUES ('meta', ?)`, JSON.stringify(this.meta));
    this.sql.exec(`INSERT OR REPLACE INTO meta (k, v) VALUES ('schema', '1')`);
    return this.meta;
  }

  async getMeta(): Promise<Meta | null> {
    return this.meta;
  }

  /* ---------- WebSocket ---------- */

  override async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('expected websocket', { status: 426 });
    if (!this.meta) return new Response('room not found', { status: 404 });
    const att: Attachment = {
      pid: req.headers.get('X-IRS-Pid') ?? '',
      role: (req.headers.get('X-IRS-Role') as Role) ?? 'participant',
      name: decodeURIComponent(req.headers.get('X-IRS-Name') ?? ''),
      joinedAt: Date.now(),
    };
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [att.role]);
    server.serializeAttachment(att);
    this.markPresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const msg = parseClientMessage(raw);
    if (!msg) return this.send(ws, { t: 'err', code: 'bad_message' });
    const att = ws.deserializeAttachment() as Attachment;
    this.handle(ws, att, msg);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {}
    this.markPresence(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.markPresence(ws);
  }

  private handle(ws: WebSocket, att: Attachment, msg: ClientMessage) {
    switch (msg.t) {
      case 'ping':
        return this.send(ws, { t: 'pong' });
      case 'hello':
        return this.sendSnapshot(ws, att);
      case 'resync': {
        if (this.seq - msg.fromSeq > MAX_RESEND) return this.send(ws, { t: 'err', code: 'gap' });
        const events = this.eventsAfter(msg.fromSeq, MAX_RESEND);
        return this.send(ws, { t: 'patch', seq: this.seq, events });
      }
      case 'presence': {
        att.page = msg.page;
        ws.serializeAttachment(att);
        return;
      }
      case 'host.announce': {
        if (att.role !== 'host') return this.send(ws, { t: 'err', op: msg.op, code: 'forbidden' });
        if (!this.limiter.allow(att.pid))
          return this.send(ws, { t: 'err', op: msg.op, code: 'rate_limited' });
        // 冪等：同一個 op 重送時回同一個 ack
        const seen = this.sql.exec<{ seq: number }>(`SELECT seq FROM ops WHERE op = ?`, msg.op).toArray()[0];
        if (seen) return this.send(ws, { t: 'ack', op: msg.op, seq: seen.seq });
        const seq = this.append({ k: 'announce', id: msg.op, text: msg.text, at: Date.now() });
        this.sql.exec(`INSERT INTO ops (op, seq, at) VALUES (?, ?, ?)`, msg.op, seq, Date.now());
        return this.send(ws, { t: 'ack', op: msg.op, seq });
      }
    }
  }

  /* ---------- 事件與廣播 ---------- */

  private append(ev: RoomEvent): number {
    const seq = ++this.seq;
    this.sql.exec(`INSERT INTO events (seq, json, at) VALUES (?, ?, ?)`, seq, JSON.stringify(ev), Date.now());
    this.pending.push({ seq, ev });
    this.scheduleFlush();
    return seq;
  }

  private eventsAfter(fromSeq: number, limit: number) {
    return this.sql
      .exec<{ seq: number; json: string }>(
        `SELECT seq, json FROM events WHERE seq > ? ORDER BY seq LIMIT ?`,
        fromSeq,
        limit,
      )
      .toArray()
      .map((r) => ({ seq: r.seq, ev: JSON.parse(r.json) as RoomEvent }));
  }

  private sendSnapshot(ws: WebSocket, att: Attachment) {
    const recent = this.sql
      .exec<{ seq: number; json: string }>(
        `SELECT seq, json FROM events ORDER BY seq DESC LIMIT ?`,
        RECENT_EVENTS,
      )
      .toArray()
      .reverse()
      .map((r) => ({ seq: r.seq, ev: JSON.parse(r.json) as RoomEvent }));
    this.send(ws, {
      t: 'snapshot',
      seq: this.seq,
      room: this.meta!,
      you: { pid: att.pid, role: att.role, name: att.name },
      online: this.openSockets().length,
      recent,
    });
  }

  private markPresence(closing?: WebSocket) {
    this.presenceDirty = true;
    this.scheduleFlush(closing);
  }

  private closing = new Set<WebSocket>();
  private scheduleFlush(closing?: WebSocket) {
    if (closing) this.closing.add(closing);
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => this.flush(), FLUSH_MS);
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((w) => !this.closing.has(w) && w.readyState === WebSocket.OPEN);
  }

  private flush() {
    this.flushTimer = null;
    const sockets = this.openSockets();
    this.closing.clear();
    const msgs: string[] = [];
    if (this.pending.length) {
      const events = this.pending;
      this.pending = [];
      msgs.push(
        JSON.stringify({ t: 'patch', seq: events[events.length - 1]!.seq, events } satisfies ServerMessage),
      );
    }
    if (this.presenceDirty) {
      this.presenceDirty = false;
      const byRole = { host: 0, stage: 0, participant: 0 };
      for (const w of sockets) byRole[(w.deserializeAttachment() as Attachment).role]++;
      msgs.push(JSON.stringify({ t: 'presence', online: sockets.length, byRole } satisfies ServerMessage));
    }
    for (const w of sockets) for (const m of msgs) this.rawSend(w, m);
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
