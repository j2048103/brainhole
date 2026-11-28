/**
 * 房間連線（規格第 6 節）：一條 WebSocket；連線或重連時拿完整現狀，之後套用合併廣播。
 * 指數退避加隨機延遲重連；已送出但未確認的寫入排隊，重連後用同一個 op 重送（不會重複計算）。
 */
import {
  parseServerMessage,
  PROTOCOL_VERSION,
  type ActivityInfo,
  type Agg,
  type CertResult,
  type BoardObj,
  type ClientMessage,
  type ErrCode,
  type Item,
  type Mine,
  type Person,
  type Pulse,
  type ServerPicked,
  type Role,
  type SessionState,
  type TextItem,
} from '@irs/shared';

export type ConnStatus =
  'connecting' | 'open' | 'reconnecting' | 'closed' | 'unauthorized' | 'deleted' | 'blocked';

type OpMsg = Extract<ClientMessage, { op: string }>;
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type OpInput = DistOmit<OpMsg, 'op'>;
export type Ack =
  | { ok: true; mine?: Mine; id?: string; cert?: CertResult }
  | { ok: false; code: ErrCode | 'timeout'; msg?: string };

interface Pending {
  msg: OpMsg;
  resolve: (a: Ack) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class RoomClient {
  status = $state<ConnStatus>('connecting');
  online = $state(0);
  byRole = $state({ host: 0, stage: 0, participant: 0 });
  people = $state<Person[]>([]);
  session = $state<SessionState | null>(null);
  agenda = $state<ActivityInfo[]>([]);
  you = $state<{
    pid: string;
    role: Role;
    name: string;
    group?: { i: number; name: string; mates: string[] } | null;
  } | null>(null);
  /** 學員：自己目前的脈動回饋與按下的時間（本機時鐘） */
  myPulse = $state<{ v: Pulse; at: number } | null>(null);
  /** 講師：在線學員的脈動回饋（v, 本機時間） */
  pulseVotes = $state<{ v: Pulse; at: number }[]>([]);
  pulseOnline = $state(0);
  /** 最近一次抽籤結果 */
  picked = $state<ServerPicked | null>(null);
  /** 舞台與講師：表情反應（元件註冊後收到每一批） */
  onEmotes: ((counts: Record<string, number>) => void) | null = null;

  /* 目前畫面上這個活動的現狀 */
  aid = $state<string | null>(null);
  agg = $state<Agg | null>(null);
  mine = $state<Mine>({});
  items = $state<Record<string, Item>>({});
  /** 別人拖曳中的暫時位置 */
  drag = $state<Record<string, { x: number; y: number }>>({});
  /** 物件 id → 正在編輯的人 */
  editing = $state<Record<string, string>>({});
  /** 收到現狀的次數（重連後元件可以據此重設） */
  viewVersion = $state(0);
  /** 提問牆（學員隨時可以提問）：活動資訊與問題 */
  wallInfo = $state<ActivityInfo | null>(null);
  wallItems = $state<Record<string, TextItem>>({});

  private ws: WebSocket | null = null;
  private attempt = 0;
  private stopped = false;
  private everOpen = false;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pending = new Map<string, Pending>();
  private watching: string | null = null;

  constructor(private getToken: () => Promise<string>) {
    void this.connect();
    addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  /** 提問牆的活動（學員從 state.wall 拿；講師從議程找） */
  get wall(): ActivityInfo | null {
    const id = this.session?.wall;
    if (!id) return null;
    if (this.wallInfo?.id === id) return this.wallInfo;
    return this.agenda.find((a) => a.id === id) ?? null;
  }
  get wallList(): TextItem[] {
    return Object.values(this.wallItems);
  }

  /** 目前活動（學員與舞台）；講師是正在看的活動 */
  get activity(): ActivityInfo | null {
    const id = this.aid;
    return (id && this.agenda.find((a) => a.id === id)) || null;
  }

  private onOnline = () => {
    if (this.status !== 'open') this.reconnectNow();
  };
  private onVisible = () => {
    // 手機從背景回來時，連線可能已經斷了
    if (!document.hidden && this.status !== 'open' && !this.stopped) this.reconnectNow();
  };

  private async connect() {
    if (this.stopped) return;
    let token: string;
    try {
      token = await this.getToken();
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401 || status === 403 || status === 404) {
        this.status = 'unauthorized';
        this.stopped = true;
        return;
      }
      return this.scheduleReconnect();
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws?token=${encodeURIComponent(token)}`);
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION }));
      if (this.watching) ws.send(JSON.stringify({ t: 'watch', aid: this.watching }));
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
      if (this.stopped) return;
      if (e.code === 4004) return this.stop('deleted');
      if (e.code === 4003) return this.stop('blocked');
      if (e.code === 4001) return this.stop('unauthorized');
      // 從未連上過且一直失敗：多半是憑證無效
      if (!this.everOpen && this.attempt >= 3) return this.stop('unauthorized');
      this.scheduleReconnect();
    };
  }

  private stop(s: ConnStatus) {
    this.stopped = true;
    this.status = s;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.resolve({ ok: false, code: 'closed' });
    }
    this.pending.clear();
  }

  private scheduleReconnect() {
    this.status = 'reconnecting';
    // 指數退避 + 隨機延遲，避免 50 台同時重連
    const base = Math.min(15_000, 500 * 2 ** this.attempt++);
    const delay = base * (0.5 + Math.random());
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.connect(), delay);
  }

  private reconnectNow() {
    clearTimeout(this.retryTimer);
    this.attempt = 0;
    if (this.ws) this.ws.close();
    else void this.connect();
  }

  private onMessage(m: NonNullable<ReturnType<typeof parseServerMessage>>) {
    switch (m.t) {
      case 'state': {
        const first = this.status !== 'open';
        this.session = m.session;
        this.agenda = m.agenda as ActivityInfo[];
        this.you = m.you;
        if (m.wall !== undefined) this.wallInfo = (m.wall as ActivityInfo | null) ?? null;
        if (!m.session.wall) this.wallItems = {};
        if (m.you.pulse !== undefined)
          this.myPulse = m.you.pulse ? { v: m.you.pulse.v, at: Date.now() - m.you.pulse.age } : null;
        if (first) {
          this.status = 'open';
          this.everOpen = true;
          this.attempt = 0;
          // 重連後重送尚未確認的寫入（同一個 op，房間不會重複計算）
          for (const p of this.pending.values()) this.ws?.send(JSON.stringify(p.msg));
        }
        // 目前活動回到等待畫面
        if (this.you.role !== 'host' && !m.agenda.length) this.clearView(null);
        break;
      }
      case 'view': {
        this.aid = m.view.aid;
        this.agg = m.view.agg ?? null;
        this.mine = m.view.mine ?? {};
        const items: Record<string, Item> = {};
        for (const it of m.view.items ?? []) items[it.id] = it;
        this.items = items;
        if (m.view.aid === this.session?.wall) this.wallItems = { ...items } as Record<string, TextItem>;
        this.drag = {};
        this.editing = {};
        this.viewVersion++;
        break;
      }
      case 'wall': {
        const items: Record<string, TextItem> = {};
        for (const it of m.view.items ?? []) items[it.id] = it as TextItem;
        this.wallItems = items;
        break;
      }
      case 'agg':
        if (m.aid === this.aid) this.agg = m.agg;
        break;
      case 'items':
        if (m.aid === this.session?.wall) {
          for (const it of m.up) this.wallItems[it.id] = it as TextItem;
          for (const id of m.rm) delete this.wallItems[id];
        }
        if (m.aid !== this.aid) return;
        for (const it of m.up) {
          this.items[it.id] = it;
          if (this.drag[it.id]) delete this.drag[it.id];
        }
        for (const id of m.rm) delete this.items[id];
        break;
      case 'drag':
        if (m.aid !== this.aid) return;
        for (const mv of m.moves) this.drag[mv.id] = { x: mv.x, y: mv.y };
        break;
      case 'editing':
        if (m.aid === this.aid) this.editing = m.by;
        break;
      case 'presence':
        this.online = m.online;
        this.byRole = m.byRole;
        if (m.people) this.people = m.people;
        break;
      case 'pulse': {
        const now = Date.now();
        this.pulseOnline = m.online;
        this.pulseVotes = m.votes.map(([v, age]) => ({ v, at: now - age }));
        break;
      }
      case 'emotes':
        this.onEmotes?.(m.counts);
        break;
      case 'picked':
        this.picked = m;
        if (this.session?.picks)
          this.session.picks = [{ pid: m.pid, name: m.name, at: m.at }, ...this.session.picks];
        break;
      case 'ack': {
        const p = this.pending.get(m.op);
        if (!p) return;
        clearTimeout(p.timer);
        this.pending.delete(m.op);
        if (m.mine) this.mine = { ...this.mine, ...m.mine };
        p.resolve({ ok: true, mine: m.mine, id: m.id, cert: m.cert });
        break;
      }
      case 'err': {
        if (!m.op) return;
        const p = this.pending.get(m.op);
        if (!p) return;
        clearTimeout(p.timer);
        this.pending.delete(m.op);
        p.resolve({ ok: false, code: m.code, msg: m.msg });
        break;
      }
      case 'bye':
        this.stop(m.reason === 'deleted' ? 'deleted' : m.reason === 'blocked' ? 'blocked' : 'unauthorized');
        this.ws?.close();
        break;
    }
  }

  private clearView(aid: string | null) {
    this.aid = aid;
    this.agg = null;
    this.mine = {};
    this.items = {};
  }

  /** 送出寫入，回傳確認或拒絕原因。連線中斷時排隊，重連後重送。 */
  send(msg: OpInput, op: string = crypto.randomUUID()): Promise<Ack> {
    const full = { ...msg, op } as OpMsg;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(op);
        resolve({ ok: false, code: 'timeout' });
      }, 20_000);
      this.pending.set(op, { msg: full, resolve, timer });
      if (this.ws?.readyState === 1 && this.status === 'open') this.ws.send(JSON.stringify(full));
    });
  }

  /** 不需要確認的暫時訊息（拖曳、正在編輯） */
  transient(msg: ClientMessage) {
    if (this.ws?.readyState === 1 && this.status === 'open') this.ws.send(JSON.stringify(msg));
  }

  /** 學員：回報節奏（null = 取消） */
  async pulse(v: Pulse | null): Promise<Ack> {
    const prev = this.myPulse;
    this.myPulse = v ? { v, at: Date.now() } : null;
    const a = await this.send({ t: 'pulse', v });
    if (!a.ok) this.myPulse = prev;
    return a;
  }

  /** 重新拿完整現狀（樂觀更新被拒絕時用） */
  resync() {
    this.transient({ t: 'hello', v: PROTOCOL_VERSION });
  }

  /** 上傳白板圖片（講師或講師開放時的學員），回傳檔案 id */
  async upload(aid: string, blob: Blob): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    try {
      const token = await this.getToken();
      const r = await fetch(`/api/upload?aid=${encodeURIComponent(aid)}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': blob.type || 'application/octet-stream',
        },
        body: blob,
      });
      const d = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
      return r.ok && d.id ? { ok: true, id: d.id } : { ok: false, error: d.error ?? 'error' };
    } catch {
      return { ok: false, error: 'network' };
    }
  }

  /** 講師：預覽某個活動（null = 跟著目前活動） */
  watch(aid: string | null) {
    this.watching = aid;
    this.transient({ t: 'watch', aid });
  }

  get textItems(): TextItem[] {
    return Object.values(this.items) as TextItem[];
  }
  get boardItems(): BoardObj[] {
    return Object.values(this.items) as BoardObj[];
  }

  close() {
    this.stopped = true;
    removeEventListener('online', this.onOnline);
    document.removeEventListener('visibilitychange', this.onVisible);
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    this.ws?.close();
  }
}

/** 給使用者看的錯誤文字 */
export function ackMessage(a: Ack): string {
  if (a.ok) return '';
  if (a.msg && a.code !== 'invalid') return a.msg;
  return (
    (
      {
        timeout: '網路不穩，還沒送出，內容已保留',
        closed: '這個活動已截止',
        rate_limited: '太快了，請稍等一下',
        forbidden: '沒有權限',
        limit: '已達上限',
        not_found: '找不到內容',
        invalid: a.msg || '格式不正確',
        too_large: '內容太長',
        bad_message: '格式不正確',
      } as Record<string, string>
    )[a.code] ?? '送出失敗，請再試一次'
  );
}
