/**
 * 房間連線（規格第 6 節）：一條 WebSocket、序號補送、指數退避加隨機延遲重連。
 */
import { parseServerMessage, PROTOCOL_VERSION, type RoomEvent, type ServerMessage } from '@irs/shared';

export type ConnStatus = 'connecting' | 'open' | 'reconnecting' | 'closed' | 'unauthorized';

export class RoomClient {
  status = $state<ConnStatus>('connecting');
  online = $state(0);
  byRole = $state({ host: 0, stage: 0, participant: 0 });
  title = $state('');
  code = $state('');
  you = $state<{ pid: string; role: string; name: string } | null>(null);
  events = $state<{ seq: number; ev: RoomEvent }[]>([]);

  private ws: WebSocket | null = null;
  private seq = 0;
  private attempt = 0;
  private stopped = false;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingOps = new Map<string, (ok: boolean) => void>();

  constructor(private token: string) {
    this.connect();
    addEventListener('online', this.onOnline);
  }

  private onOnline = () => {
    if (this.status !== 'open') this.reconnectNow();
  };

  private connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws?token=${encodeURIComponent(this.token)}`);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, lastSeq: this.seq || undefined }));
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => ws.readyState === 1 && ws.send('{"t":"ping"}'), 25_000);
    };
    ws.onmessage = (e) => {
      const m = parseServerMessage(String(e.data));
      if (m) this.onMessage(m);
    };
    ws.onclose = (e) => {
      clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.stopped) return void (this.status = 'closed');
      // 1006 且從未連上過，通常是憑證無效（Worker 回 401）
      if (this.status === 'connecting' && this.attempt >= 2 && e.code === 1006) {
        this.status = 'unauthorized';
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (this.status !== 'unauthorized') this.status = 'reconnecting';
    // 指數退避 + 隨機延遲，避免 50 台同時重連
    const base = Math.min(15_000, 500 * 2 ** this.attempt++);
    const delay = base * (0.5 + Math.random());
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private reconnectNow() {
    clearTimeout(this.retryTimer);
    this.attempt = 0;
    this.ws?.close();
    if (!this.ws) this.connect();
  }

  private onMessage(m: ServerMessage) {
    switch (m.t) {
      case 'snapshot':
        this.status = 'open';
        this.title = m.room.title;
        this.code = m.room.code;
        this.you = m.you;
        this.online = m.online;
        this.events = m.recent;
        this.seq = m.seq;
        break;
      case 'patch': {
        const first = m.events[0]?.seq ?? m.seq + 1;
        if (first > this.seq + 1) {
          // 序號不連續：請房間補送
          this.ws?.send(JSON.stringify({ t: 'resync', fromSeq: this.seq }));
          return;
        }
        const fresh = m.events.filter((e) => e.seq > this.seq);
        if (fresh.length) this.events = [...this.events, ...fresh].slice(-200);
        this.seq = Math.max(this.seq, m.seq);
        break;
      }
      case 'presence':
        this.online = m.online;
        this.byRole = m.byRole;
        break;
      case 'ack':
        this.pendingOps.get(m.op)?.(true);
        this.pendingOps.delete(m.op);
        break;
      case 'err':
        if (m.code === 'gap') this.ws?.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION }));
        if (m.op) {
          this.pendingOps.get(m.op)?.(false);
          this.pendingOps.delete(m.op);
        }
        break;
    }
  }

  /** 講師廣播。帶 op 讓重送不會重複。 */
  announce(text: string): Promise<boolean> {
    const op = crypto.randomUUID();
    return new Promise((resolve) => {
      this.pendingOps.set(op, resolve);
      const send = () =>
        this.ws?.readyState === 1 && this.ws.send(JSON.stringify({ t: 'host.announce', op, text }));
      if (!send()) {
        // 尚未連上：等連線後重送同一個 op
        const iv = setInterval(() => {
          if (!this.pendingOps.has(op)) return clearInterval(iv);
          if (send()) clearInterval(iv);
        }, 500);
      }
      setTimeout(() => {
        if (this.pendingOps.has(op)) {
          this.pendingOps.delete(op);
          resolve(false);
        }
      }, 10_000);
    });
  }

  close() {
    this.stopped = true;
    removeEventListener('online', this.onOnline);
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    this.ws?.close();
  }
}
