/**
 * 活動規則的純函式（規格第 10 節：reduce 與聚合是純函式，可以直接寫單元測試）。
 * 房間（room.ts）負責讀寫 SQLite、權限與廣播，這裡只負責「這種活動的規則」。
 */
import {
  type SessionStatus,
  BOARD_H,
  BOARD_W,
  NOTE_COLORS,
  bgRegions,
  normalizeWord,
  type BoardMode,
  type PollAgg,
  type PollConfig,
  type QuadAgg,
  type QuizAgg,
  type QuizConfig,
  type RankAgg,
  type RankingConfig,
  type ScaleAgg,
  type ScaleConfig,
  type WordAgg,
} from '@irs/shared';

/* ---------- 投票 ---------- */

/** 驗證投票選擇；回傳排序去重後的選項，或錯誤原因 */
export function checkPoll(cfg: PollConfig, choices: number[]): number[] | 'invalid' {
  const uniq = [...new Set(choices)].sort((a, b) => a - b);
  if (!uniq.length || uniq.some((c) => c < 0 || c >= cfg.options.length)) return 'invalid';
  if (!cfg.multi && uniq.length !== 1) return 'invalid';
  if (cfg.multi && uniq.length > Math.min(cfg.maxChoices, cfg.options.length)) return 'invalid';
  return uniq;
}

export function pollAgg(cfg: PollConfig, votes: number[][]): PollAgg {
  const counts = cfg.options.map(() => 0);
  for (const v of votes) for (const c of v) if (c >= 0 && c < counts.length) counts[c]!++;
  return { counts, voters: votes.length };
}

/* ---------- 量表 ---------- */

export function checkScale(cfg: ScaleConfig, ratings: (number | null)[]): (number | null)[] | 'invalid' {
  if (ratings.length !== cfg.items.length) return 'invalid';
  if (ratings.some((r) => r != null && (r < 1 || r > cfg.max))) return 'invalid';
  if (ratings.every((r) => r == null)) return 'invalid';
  return ratings;
}

export function scaleAgg(cfg: ScaleConfig, all: (number | null)[][]): ScaleAgg {
  const items = cfg.items.map((_, i) => {
    const dist = Array.from({ length: cfg.max }, () => 0);
    let sum = 0;
    let n = 0;
    for (const r of all) {
      const v = r[i];
      if (v == null || v < 1 || v > cfg.max) continue;
      dist[v - 1]!++;
      sum += v;
      n++;
    }
    return { avg: n ? Math.round((sum / n) * 100) / 100 : null, n, dist };
  });
  return { n: all.length, items };
}

/* ---------- 排序 ---------- */

/** 順序必須剛好包含每個選項一次 */
export function checkRanking(cfg: RankingConfig, order: number[]): number[] | 'invalid' {
  const n = cfg.options.length;
  if (order.length !== n) return 'invalid';
  const seen = new Set(order);
  if (seen.size !== n || order.some((i) => i < 0 || i >= n)) return 'invalid';
  return order;
}

export function rankAgg(cfg: RankingConfig, all: number[][]): RankAgg {
  const n = cfg.options.length;
  const dist = cfg.options.map(() => Array.from({ length: n }, () => 0));
  const sum = cfg.options.map(() => 0);
  let people = 0;
  for (const order of all) {
    if (order.length !== n) continue; // 講師改了選項數，舊答案不算
    people++;
    order.forEach((opt, pos) => {
      if (opt < 0 || opt >= n) return;
      dist[opt]![pos]!++;
      sum[opt]! += pos + 1;
    });
  }
  return {
    n: people,
    avg: sum.map((s) => (people ? Math.round((s / people) * 100) / 100 : null)),
    dist,
  };
}

/* ---------- 象限矩陣 ---------- */

export const roundPt = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;

export function quadAgg(pts: [number, number][]): QuadAgg {
  const ok = pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const n = ok.length;
  const mean: [number, number] | null = n
    ? [roundPt(ok.reduce((a, p) => a + p[0], 0) / n), roundPt(ok.reduce((a, p) => a + p[1], 0) / n)]
    : null;
  // 上限 500 點，投影端畫得動
  return { n, pts: ok.slice(0, 500), mean };
}

/* ---------- 小測驗 ---------- */

/**
 * @param reveal 是否附上正確答案與答對人數（講師永遠可以；學員與舞台要等公布）
 */
export function quizAgg(cfg: QuizConfig, choices: number[], reveal: boolean): QuizAgg {
  const counts = cfg.options.map(() => 0);
  for (const c of choices) if (c >= 0 && c < counts.length) counts[c]!++;
  const valid = cfg.correct >= 0 && cfg.correct < counts.length;
  return {
    counts,
    voters: choices.length,
    answer: reveal && valid ? cfg.correct : null,
    right: reveal && valid ? counts[cfg.correct]! : null,
  };
}

/* ---------- 文字雲 ---------- */

/**
 * 詞頻：用正規化後的詞合併（大小寫、全半形、前後標點空白），顯示最多人用的寫法。
 * @param rows 每筆 { pid, w: 原始寫法, key: 正規化 }
 */
export function wordAgg(
  rows: { pid: string; w: string; key: string; hidden: boolean }[],
  hiddenWords: Set<string>,
  forHost: boolean,
): WordAgg {
  const map = new Map<string, { n: number; hidden: boolean; spell: Map<string, number> }>();
  const people = new Set<string>();
  for (const r of rows) {
    people.add(r.pid);
    const hidden = r.hidden || hiddenWords.has(r.key);
    const w = r.w.trim();
    const e = map.get(r.key);
    if (e) {
      e.n++;
      e.hidden &&= hidden;
      e.spell.set(w, (e.spell.get(w) ?? 0) + 1);
    } else map.set(r.key, { n: 1, hidden, spell: new Map([[w, 1]]) });
  }
  const best = (spell: Map<string, number>) => {
    let out = '';
    let max = 0;
    for (const [w, c] of spell) if (c > max) [out, max] = [w, c];
    return out;
  };
  const words = [...map.values()]
    .map((e) => ({ w: best(e.spell), n: e.n, hidden: e.hidden }))
    .filter((e) => forHost || !e.hidden)
    .sort((a, b) => b.n - a.n || (a.w < b.w ? -1 : 1))
    .slice(0, 150)
    .map((e) => (forHost && e.hidden ? { w: e.w, n: e.n, hidden: true } : { w: e.w, n: e.n }));
  return { people: people.size, words };
}

/* ---------- 內容安全：忽略詞 ---------- */

export function matchesIgnore(text: string, words: string[]): boolean {
  if (!words.length) return false;
  const t = normalizeWord(text).replace(/\s/g, '');
  return words.some((w) => {
    const k = normalizeWord(w).replace(/\s/g, '');
    return k.length > 0 && t.includes(k);
  });
}

/* ---------- 白板權限 ---------- */

export interface ObjMeta {
  pid: string;
  locked: boolean;
}

/** 學員能不能改、刪這個物件（講師永遠可以） */
export function canTouch(mode: BoardMode, obj: ObjMeta, pid: string): boolean {
  if (obj.locked) return false;
  if (mode === 'all') return true;
  if (mode === 'own') return obj.pid === pid;
  return false;
}

export const canAdd = (mode: BoardMode) => mode !== 'readonly';

/* ---------- 白板：自動排列 ---------- */

const NOTE = 160;
const GAP = 16;

/** 在一個區域內把便利貼排成格狀；回傳每張的新位置 */
function grid(ids: string[], area: { x: number; y: number; w: number; h: number }, top = 0) {
  const out = new Map<string, { x: number; y: number }>();
  const pad = 24;
  const cols = Math.max(1, Math.floor((area.w - pad * 2 + GAP) / (NOTE + GAP)));
  ids.forEach((id, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    out.set(id, {
      x: Math.round(area.x + pad + c * (NOTE + GAP)),
      y: Math.round(Math.min(area.y + pad + top + r * (NOTE + GAP), area.y + area.h - NOTE)),
    });
  });
  return out;
}

export function arrange(
  notes: { id: string; x: number; y: number; w: number; h: number; color?: string }[],
  by: 'color' | 'region',
  bg: string,
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  if (by === 'region') {
    const regions = bgRegions(bg);
    const groups = regions.map(() => [] as string[]);
    for (const n of notes) {
      const cx = n.x + n.w / 2;
      const cy = n.y + n.h / 2;
      let idx = regions.findIndex((r) => cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h);
      if (idx < 0) idx = 0;
      groups[idx]!.push(n.id);
    }
    regions.forEach((r, i) => {
      for (const [id, p] of grid(groups[i]!, r, r.label ? 40 : 0)) out.set(id, p);
    });
    return out;
  }
  // 依顏色：每種顏色一欄
  const order = new Map<string, number>(NOTE_COLORS.map((c, i) => [c, i]));
  const byColor = new Map<string, string[]>();
  for (const n of [...notes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const c = (n.color ?? NOTE_COLORS[0]).toLowerCase();
    if (!byColor.has(c)) byColor.set(c, []);
    byColor.get(c)!.push(n.id);
  }
  const colors = [...byColor.keys()].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  const colW = BOARD_W / Math.max(1, colors.length);
  colors.forEach((c, i) => {
    const ids = byColor.get(c)!;
    for (const [id, p] of grid(ids, { x: colW * i, y: 0, w: colW, h: BOARD_H })) out.set(id, p);
  });
  return out;
}

/* ---------- 其他 ---------- */

/** 由 op 產生穩定的短 id，讓重送不會產生兩筆 */
export function idFromOp(prefix: string, op: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x12345678;
  for (let i = 0; i < op.length; i++) {
    const c = op.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822507);
  }
  return prefix + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

/** 依檔頭判斷圖片格式（不相信瀏覽器給的類型，避免把 HTML、SVG 當圖片送出） */
export function sniffImage(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  const riff = String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!);
  const webp = String.fromCharCode(b[8]!, b[9]!, b[10]!, b[11]!);
  if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp';
  return null;
}

/* ---------- 分組 ---------- */

export type GroupBy = 'random' | 'mix' | 'answer';

/** 洗牌（可以傳入亂數，方便測試） */
export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * 分組：回傳每個人的組別（0 起算）與組數。
 * - random：隨機、平均分成 n 組
 * - mix（異質分組）：依答案排好再輪流發牌，同答案的人會被打散到各組
 * - answer（同質分組）：同答案同一組（n = 有人選的答案數）；沒作答的補進人最少的組
 */
export function makeGroups(
  pids: string[],
  n: number,
  by: GroupBy,
  answers: Map<string, number> = new Map(),
  rand: () => number = Math.random,
): { of: Map<string, number>; n: number; keys: number[] } {
  const of = new Map<string, number>();
  if (!pids.length) return { of, n: 0, keys: [] };
  if (by === 'answer') {
    const keys = [...new Set(pids.map((p) => answers.get(p)).filter((v): v is number => v != null))].sort(
      (a, b) => a - b,
    );
    if (!keys.length) return makeGroups(pids, n, 'random', answers, rand);
    const size = keys.map(() => 0);
    const rest: string[] = [];
    for (const p of shuffle(pids, rand)) {
      const v = answers.get(p);
      if (v == null) rest.push(p);
      else {
        const g = keys.indexOf(v);
        of.set(p, g);
        size[g]!++;
      }
    }
    for (const p of rest) {
      const g = size.indexOf(Math.min(...size));
      of.set(p, g);
      size[g]!++;
    }
    return { of, n: keys.length, keys };
  }
  const k = Math.max(1, Math.min(n, pids.length));
  let order = shuffle(pids, rand);
  if (by === 'mix') {
    // 依答案排序（沒作答的放最後），同答案內已經洗過牌
    const key = (p: string) => answers.get(p) ?? Number.MAX_SAFE_INTEGER;
    order = order
      .map((p, i) => ({ p, i }))
      .sort((a, b) => key(a.p) - key(b.p) || a.i - b.i)
      .map((x) => x.p);
  }
  order.forEach((p, i) => of.set(p, i % k));
  return { of, n: k, keys: [] };
}

/** 把還沒分組的人補進人最少的組 */
export function fillGroups(of: Map<string, number>, n: number, pids: string[]): string[] {
  const size = Array.from({ length: n }, () => 0);
  for (const g of of.values()) if (g < n) size[g]!++;
  const added: string[] = [];
  for (const p of pids) {
    if (of.has(p)) continue;
    const g = size.indexOf(Math.min(...size));
    of.set(p, g);
    size[g]!++;
    added.push(p);
  }
  return added;
}

/* ---------- 課程資料檔案 ---------- */

const OFFICE: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/**
 * 課程資料可以上傳的檔案：PDF、圖片、Word／PowerPoint／Excel。
 * 看檔案開頭判斷，不相信副檔名（Office 檔是 zip，才用副檔名分辨是哪一種）。
 */
export function sniffDoc(b: Uint8Array, name: string): string | null {
  if (b.length >= 5 && String.fromCharCode(...b.slice(0, 5)) === '%PDF-') return 'application/pdf';
  const img = sniffImage(b);
  if (img) return img;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 && OFFICE[ext])
    return OFFICE[ext];
  return null;
}

/** 下載用的安全檔名：拿掉路徑與控制字元，保留中文 */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const s = base
    .replace(/[\u0000-\u001f\u007f:*?"<>|]/g, '_')
    .trim()
    .slice(0, 120);
  return s || 'file';
}

/* ---------- 使用量上限（保護免費額度） ---------- */

const MB = 1024 * 1024;
/** 本站在 Cloudflare 最多用多少：免費方案整個帳號共 5 GB，留一些給文字作答與同帳號的其他網站 */
export const SITE_BYTES = 4 * 1024 * MB;
/** 每個場次的人數上限、資料庫上限；體驗場次另外算 */
export const roomLimits = (demo: boolean) =>
  demo ? { people: 30, bytes: 12 * MB } : { people: 500, bytes: 600 * MB };
/** 所有體驗場次合計最多用多少空間、每天最多寫入幾次 */
export const DEMO_BYTES = 300 * MB;
export const DEMO_OPS_PER_DAY = 12_000;

/** 還能不能再存 add bytes 的檔案 */
export function storeAllowed(u: { site: number; demo: number }, demo: boolean, add: number): boolean {
  return u.site + add <= SITE_BYTES && (!demo || u.demo + add <= DEMO_BYTES);
}

/* ---------- 搬到 Google 雲端硬碟 ---------- */

/** 小檔（縮圖等）留在 Cloudflare：讀得快，也不佔 Google 的請求次數 */
export const DRIVE_MIN_BYTES = 64 * 1024;
/** 上傳後先留在 Cloudflare 一會兒，等全班都看過（邊緣快取好了）再搬 */
export const DRIVE_DELAY_MS = 2 * 60 * 1000;
/** Google 忙碌或連不上時，隔多久再試（1 分鐘起、每次加倍、最多 6 小時） */
export const driveBackoff = (fails: number) => Math.min(60_000 * 2 ** Math.max(0, fails - 1), 6 * 3600_000);

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};
/** 圖片在硬碟上的檔名：活動標題＋短代號（不放學員姓名） */
export const driveImageName = (title: string, id: string, mime: string) =>
  `${safeFileName((title || '圖片').replace(/[\\/]/g, '_')).slice(0, 60)}-${id.slice(0, 6)}.${EXT[mime] ?? 'bin'}`;
/** 每個場次一個資料夾：日期（台灣時間）＋名稱＋加入碼 */
export const driveFolderName = (m: { title: string; code: string; createdAt: number }) =>
  `${new Date(m.createdAt + 8 * 3600_000).toISOString().slice(0, 10)} ${safeFileName(m.title.replace(/[\\/]/g, '_'))}（${m.code}）`;

/** 課後複習頁開放到什麼時候；還沒結束或沒開放 = null */
export function reviewUntil(endedAt: number | null | undefined, days: number): number | null {
  return endedAt ? endedAt + days * 86_400_000 : null;
}

/** 場次狀態會動到的欄位（room.ts 的 Meta 的一部分） */
export interface StatusMeta {
  status: SessionStatus;
  current: string | null;
  spot?: unknown;
  push?: unknown;
  timer?: unknown;
  groups?: { show: boolean } | null;
  endedAt?: number | null;
}

/**
 * 改場次狀態。結束或封存（不管從主控台還是「我的場次」按）時，投影與學員都要回到結束畫面：
 * 收掉目前活動、聚焦的提問、推播、計時器（含背景音樂）與分組名單。
 * 課後複習從離開「進行中」那一刻起算；取消封存不重算。提問牆設定保留，只是學員看不到（room.ts）。
 */
export function applyStatus(m: StatusMeta, status: SessionStatus, now: number): void {
  if (status !== 'live' && m.status === 'live') {
    m.endedAt = now;
    m.current = null;
    m.spot = null;
    m.push = null;
    m.timer = null;
    if (m.groups) m.groups.show = false;
  }
  m.status = status;
}
