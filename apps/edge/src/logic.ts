/**
 * 活動規則的純函式（規格第 10 節：reduce 與聚合是純函式，可以直接寫單元測試）。
 * 房間（room.ts）負責讀寫 SQLite、權限與廣播，這裡只負責「這種活動的規則」。
 */
import {
  BOARD_H,
  BOARD_W,
  NOTE_COLORS,
  bgRegions,
  normalizeWord,
  type BoardMode,
  type PollAgg,
  type PollConfig,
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

/* ---------- 文字雲 ---------- */

/**
 * 詞頻：用正規化後的詞合併，顯示第一個出現的寫法。
 * @param rows 每筆 { pid, w: 原始寫法, key: 正規化 }
 */
export function wordAgg(
  rows: { pid: string; w: string; key: string; hidden: boolean }[],
  hiddenWords: Set<string>,
  forHost: boolean,
): WordAgg {
  const map = new Map<string, { w: string; n: number; hidden: boolean }>();
  const people = new Set<string>();
  for (const r of rows) {
    people.add(r.pid);
    const hidden = r.hidden || hiddenWords.has(r.key);
    const e = map.get(r.key);
    if (e) {
      e.n++;
      e.hidden &&= hidden;
    } else map.set(r.key, { w: r.w, n: 1, hidden });
  }
  const words = [...map.values()]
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
