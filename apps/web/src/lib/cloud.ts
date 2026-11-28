/**
 * 文字雲排版：越多人寫的詞字越大，大的放中間，其餘由內往外貼著擺（不重疊、橫向拉長成投影比例）。
 * 純函式，量字寬由呼叫端提供，方便測試。
 */

export interface CloudWord {
  w: string;
  n: number;
  hidden?: boolean;
}

export interface Placed extends CloudWord {
  /** 中心點（排版座標） */
  x: number;
  y: number;
  fs: number;
  width: number;
  height: number;
}

export interface CloudLayout {
  items: Placed[];
  /** viewBox：已補成目標長寬比 */
  box: { x: number; y: number; w: number; h: number };
}

/** 回傳字寬（單位與 fs 相同）。 */
export type Measure = (text: string, fs: number) => number;

export const FS_MIN = 20;
export const FS_MAX = 110;
/** 大家都只寫一次時的字級 */
export const FS_FLAT = 34;

/**
 * 字級：只有 1 人寫的詞最小，最多人寫的詞最大；中間用平方根，避免差距太誇張。
 */
export function fontSize(n: number, maxN: number): number {
  if (maxN <= 1) return FS_FLAT;
  const t = Math.sqrt((Math.max(1, n) - 1) / (maxN - 1));
  return Math.round(FS_MIN + t * (FS_MAX - FS_MIN));
}

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

const hit = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/**
 * @param aspect 目標寬高比（舞台約 16:9，手機約 4:3）
 * @param prev 上一次的位置；能原地放下就不動，畫面比較穩
 */
export function layoutCloud(
  words: CloudWord[],
  measure: Measure,
  aspect = 1.6,
  prev?: Map<string, { x: number; y: number }>,
): CloudLayout {
  const maxN = Math.max(1, ...words.map((w) => w.n));
  const order = [...words].sort((a, b) => b.n - a.n || (a.w < b.w ? -1 : 1));
  const rects: Rect[] = [];
  const items: Placed[] = [];
  const sx = Math.sqrt(aspect);
  const free = (r: Rect) => !rects.some((o) => hit(r, o));
  const sized = order.map((word) => {
    const fs = fontSize(word.n, maxN);
    // 間距很小，排得密一點（中文字框幾乎就是字高）
    const pad = fs * 0.05 + 1;
    return { word, fs, width: measure(word.w, fs) + pad * 2, height: fs * 1.02 + pad };
  });
  const rectAt = (s: { width: number; height: number }, x: number, y: number): Rect => ({
    l: x - s.width / 2,
    t: y - s.height / 2,
    r: x + s.width / 2,
    b: y + s.height / 2,
  });
  const put = (s: (typeof sized)[number], x: number, y: number) => {
    rects.push(rectAt(s, x, y));
    items.push({ ...s.word, x, y, fs: s.fs, width: s.width, height: s.height });
  };

  // 第一輪：上次就有的詞，原地放得下就不動
  const rest: typeof sized = [];
  for (const s of sized) {
    const p = prev?.get(s.word.w);
    if (p && free(rectAt(s, p.x, p.y))) put(s, p.x, p.y);
    else rest.push(s);
  }
  // 第二輪：其餘的詞貼著已放好的詞找空位，挑離中心（橢圓距離）最近的
  for (const s of rest) {
    if (!rects.length) {
      put(s, 0, 0);
      continue;
    }
    const hw = s.width / 2;
    const hh = s.height / 2;
    let best: { x: number; y: number; d: number } | null = null;
    for (const o of rects) {
      const cx = (o.l + o.r) / 2;
      const cy = (o.t + o.b) / 2;
      // 沿著四邊多試幾個位置，小詞才填得進縫隙
      const ys: number[] = [];
      const xs: number[] = [];
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        ys.push(o.t - hh + f * (o.b - o.t + 2 * hh));
        xs.push(o.l - hw + f * (o.r - o.l + 2 * hw));
      }
      ys.push(cy);
      xs.push(cx);
      const cands: [number, number][] = [
        ...ys.map((y): [number, number] => [o.r + hw, y]),
        ...ys.map((y): [number, number] => [o.l - hw, y]),
        ...xs.map((x): [number, number] => [x, o.t - hh]),
        ...xs.map((x): [number, number] => [x, o.b + hh]),
      ];
      for (const [x, y] of cands) {
        const d = (x / sx) ** 2 + (y * sx) ** 2;
        if (best && d >= best.d) continue;
        if (free(rectAt(s, x, y))) best = { x, y, d };
      }
    }
    if (best) put(s, best.x, best.y);
  }

  // 保留舊位置若讓最多人的詞跑離中心，就整個重排（動畫會平滑移過去）
  const top = items.find((i) => i.w === order[0]?.w);
  if (prev?.size && top && Math.hypot(top.x * 2, top.y * 4) > top.width) {
    return layoutCloud(words, measure, aspect);
  }

  let l = 0,
    t = 0,
    r = 0,
    b = 0;
  for (const o of rects) {
    l = Math.min(l, o.l);
    t = Math.min(t, o.t);
    r = Math.max(r, o.r);
    b = Math.max(b, o.b);
  }
  // 詞很少時別放到巨大：最小畫布
  let w = Math.max(r - l, 420) + 12;
  let h = Math.max(b - t, 160) + 12;
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  const cx = (l + r) / 2;
  const cy = (t + b) / 2;
  return { items, box: { x: cx - w / 2, y: cy - h / 2, w, h } };
}

/** 依詞給固定顏色，詞變大變小顏色都不跳。 */
export function hashIndex(s: string, mod: number): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h % mod;
}
