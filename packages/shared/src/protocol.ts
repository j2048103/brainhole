/**
 * 即時協定（規格第 6 節）。前端與房間之間只用一條 WebSocket，
 * 每則訊息都是帶 `t`（type）的 JSON，進出都經 Zod 驗證。
 * 第 0 階段只實作連線、在線狀態與講師廣播；活動訊息在第 1 階段加入。
 */
import { z } from 'zod';

export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 16 * 1024;

export const Role = z.enum(['host', 'stage', 'participant']);
export type Role = z.infer<typeof Role>;

const opId = z.string().min(6).max(64);

/* ---------- 客戶端 → 房間 ---------- */
export const ClientHello = z.object({
  t: z.literal('hello'),
  v: z.literal(PROTOCOL_VERSION),
  /** 上次收到的序號，重連時用來補送 */
  lastSeq: z.number().int().nonnegative().optional(),
});
export const ClientPresence = z.object({
  t: z.literal('presence'),
  page: z.number().int().min(0).max(99).optional(),
  editing: z.boolean().optional(),
});
export const ClientResync = z.object({ t: z.literal('resync'), fromSeq: z.number().int().nonnegative() });
export const HostAnnounce = z.object({
  t: z.literal('host.announce'),
  op: opId,
  text: z.string().trim().min(1).max(280),
});
export const ClientPing = z.object({ t: z.literal('ping') });

export const ClientMessage = z.discriminatedUnion('t', [
  ClientHello,
  ClientPresence,
  ClientResync,
  HostAnnounce,
  ClientPing,
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

/* ---------- 房間 → 客戶端 ---------- */
export const RoomEvent = z.discriminatedUnion('k', [
  z.object({ k: z.literal('announce'), id: z.string(), text: z.string(), at: z.number() }),
]);
export type RoomEvent = z.infer<typeof RoomEvent>;

export const ServerSnapshot = z.object({
  t: z.literal('snapshot'),
  seq: z.number().int(),
  room: z.object({ code: z.string(), title: z.string(), createdAt: z.number() }),
  you: z.object({ pid: z.string(), role: Role, name: z.string() }),
  online: z.number().int(),
  /** 最近的公開事件（第 0 階段：講師廣播） */
  recent: z.array(z.object({ seq: z.number().int(), ev: RoomEvent })),
});
export const ServerPatch = z.object({
  t: z.literal('patch'),
  /** 這包最後一筆事件的序號；事件序號連續遞增 */
  seq: z.number().int(),
  events: z.array(z.object({ seq: z.number().int(), ev: RoomEvent })),
});
export const ServerPresence = z.object({
  t: z.literal('presence'),
  online: z.number().int(),
  byRole: z.object({ host: z.number().int(), stage: z.number().int(), participant: z.number().int() }),
});
export const ServerAck = z.object({ t: z.literal('ack'), op: z.string(), seq: z.number().int().optional() });
export const ServerErr = z.object({
  t: z.literal('err'),
  op: z.string().optional(),
  code: z.enum(['bad_message', 'forbidden', 'rate_limited', 'too_large', 'gap']),
  msg: z.string().optional(),
});
export const ServerPong = z.object({ t: z.literal('pong') });

export const ServerMessage = z.discriminatedUnion('t', [
  ServerSnapshot,
  ServerPatch,
  ServerPresence,
  ServerAck,
  ServerErr,
  ServerPong,
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
export type ServerSnapshot = z.infer<typeof ServerSnapshot>;
export type ServerPatch = z.infer<typeof ServerPatch>;

/** 解析並驗證一則客戶端訊息；失敗回傳 null。 */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
  if (text.length > MAX_MESSAGE_BYTES) return null;
  try {
    const r = ClientMessage.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** 解析房間送來的訊息（前端與機器人用）。 */
export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const r = ServerMessage.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/* ---------- HTTP API ---------- */
export const CreateRoomRes = z.object({ code: z.string(), hostToken: z.string(), stageToken: z.string() });
export const JoinReq = z.object({ code: z.string(), name: z.string().trim().max(30).optional() });
export const JoinRes = z.object({ token: z.string(), pid: z.string(), name: z.string() });
