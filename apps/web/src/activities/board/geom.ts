/** 白板幾何：筆畫外框、命中判斷、路徑字串。座標都是 1600 × 900 的邏輯座標。 */
import type { BoardObj } from '@irs/shared';

export function bbox(abs: number[], pad: number) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < abs.length; i += 2) {
    minX = Math.min(minX, abs[i]!);
    maxX = Math.max(maxX, abs[i]!);
    minY = Math.min(minY, abs[i + 1]!);
    maxY = Math.max(maxY, abs[i + 1]!);
  }
  const x = Math.floor(minX - pad);
  const y = Math.floor(minY - pad);
  return { x, y, w: Math.ceil(maxX - minX + pad * 2), h: Math.ceil(maxY - minY + pad * 2) };
}

/** 把絕對座標的點轉成相對於 (x, y) */
export const relPoints = (abs: number[], x: number, y: number) =>
  abs.map((v, i) => Math.round(v - (i % 2 ? y : x)));

export function pathD(pts: number[]): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0]} ${pts[1]}l0.01 0`;
  let d = `M${pts[0]} ${pts[1]}`;
  // 用中點畫二次曲線，讓手寫平滑
  for (let i = 2; i + 3 < pts.length; i += 2) {
    const mx = (pts[i]! + pts[i + 2]!) / 2;
    const my = (pts[i + 1]! + pts[i + 3]!) / 2;
    d += `Q${pts[i]} ${pts[i + 1]} ${mx} ${my}`;
  }
  d += `L${pts[pts.length - 2]} ${pts[pts.length - 1]}`;
  return d;
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 橡皮擦：這個點有沒有碰到筆畫或圖形 */
export function hits(o: BoardObj, px: number, py: number, r = 10): boolean {
  if (px < o.x - r || py < o.y - r || px > o.x + o.w + r || py > o.y + o.h + r) return false;
  const lx = px - o.x;
  const ly = py - o.y;
  const tol = r + (o.sw ?? 4) / 2;
  if (o.points && o.points.length >= 2) {
    const p = o.points;
    if (p.length === 2) return Math.hypot(lx - p[0]!, ly - p[1]!) <= tol;
    for (let i = 0; i + 3 < p.length; i += 2)
      if (distSeg(lx, ly, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!) <= tol) return true;
    return false;
  }
  if (o.kind === 'shape') {
    if (o.shape === 'ellipse') {
      const rx = o.w / 2;
      const ry = o.h / 2;
      const d = Math.hypot((lx - rx) / (rx || 1), (ly - ry) / (ry || 1));
      return Math.abs(d - 1) * Math.min(rx, ry) <= tol;
    }
    const inside = lx >= -tol && ly >= -tol && lx <= o.w + tol && ly <= o.h + tol;
    const nearEdge = lx <= tol || ly <= tol || lx >= o.w - tol || ly >= o.h - tol;
    return inside && nearEdge;
  }
  return false;
}

/** 便利貼字級：字越多越小（邏輯座標的 px） */
export const noteFont = (text: string, w: number) => {
  const len = Math.max(1, text.length);
  const base = Math.min(30, Math.max(14, (w / 160) * (30 - len / 6)));
  return Math.round(base);
};
