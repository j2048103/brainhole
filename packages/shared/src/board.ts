/**
 * 協作白板物件（規格第 3 節「協作白板」第 1 期）。
 * 每個物件是一筆記錄，有版本號；房間伺服器是唯一裁判，以欄位為單位「後到者為準」。
 * 座標是固定 16:9 畫格裡的邏輯座標（1600 × 900），與螢幕大小無關。
 */
import { z } from 'zod';

export const BOARD_W = 1600;
export const BOARD_H = 900;
/** 每頁便利貼上限、每人每頁物件上限（規格第 3、8 節） */
export const MAX_NOTES_PER_FRAME = 300;
export const MAX_OBJECTS_PER_PERSON_FRAME = 50;
export const NOTE_TEXT_MAX = 140;
export const MAX_STROKE_POINTS = 1000;

/** 8 種便利貼顏色（色票是白板內容的一部分，不跟主題變） */
export const NOTE_COLORS = [
  '#fff176',
  '#ffcc80',
  '#f8bbd0',
  '#d1c4e9',
  '#b3e5fc',
  '#c5e1a5',
  '#b2dfdb',
  '#ffffff',
] as const;
/** 筆與圖形的顏色 */
export const INK_COLORS = ['#1d1d1d', '#e53935', '#1e63d6', '#2e7d32', '#f9a825', '#8e24aa'] as const;

/** 第 2 期加上：圖片、連線箭頭（便利貼對便利貼）、表情貼紙、分群框 */
export const ObjKind = z.enum(['note', 'text', 'stroke', 'shape', 'image', 'link', 'sticker', 'group']);
export type ObjKind = z.infer<typeof ObjKind>;
export const ShapeKind = z.enum(['rect', 'ellipse', 'line', 'arrow']);
export type ShapeKind = z.infer<typeof ShapeKind>;
export const PenTool = z.enum(['pen', 'hl']);

const coord = z
  .number()
  .finite()
  .min(-BOARD_W)
  .max(BOARD_W * 2);
const size = z
  .number()
  .finite()
  .min(0)
  .max(BOARD_W * 2);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const objId = z.string().regex(/^[A-Za-z0-9_-]{6,24}$/);

/** 表情貼紙 */
export const STICKERS = ['👍', '❤️', '⭐', '🎉', '💡', '❓', '❗', '😂', '😮', '🔥', '✅', '👀'] as const;
/** 一張圖片最大位元組（瀏覽器端先壓縮） */
export const MAX_IMAGE_BYTES = 1_500_000;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
/** 每位學員每個白板最多上傳幾張圖 */
export const MAX_STUDENT_IMAGES = 3;

/** 可以由使用者改的欄位 */
export const ObjFields = z.object({
  x: coord,
  y: coord,
  w: size,
  h: size,
  color: color.optional(),
  text: z.string().max(NOTE_TEXT_MAX).optional(),
  /** 筆畫：相對於 (x, y) 的點，攤平成 [x1, y1, x2, y2, …] */
  points: z
    .array(z.number().finite())
    .max(MAX_STROKE_POINTS * 2)
    .optional(),
  tool: PenTool.optional(),
  shape: ShapeKind.optional(),
  /** 筆畫粗細 */
  sw: z.number().min(1).max(60).optional(),
  /** 線與箭頭的方向：從左上到右下（false）或左下到右上（true） */
  flip: z.boolean().optional(),
  /** 圖片：房間裡的檔案 id */
  src: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,32}$/)
    .optional(),
  /** 連線箭頭：從哪個物件連到哪個物件 */
  from: objId.optional(),
  to: objId.optional(),
});
export type ObjFields = z.infer<typeof ObjFields>;

export const NewObj = ObjFields.extend({ id: objId, frame: z.string().min(1).max(16), kind: ObjKind });
export type NewObj = z.infer<typeof NewObj>;

export const BoardOp = z.discriminatedUnion('k', [
  z.object({ k: z.literal('add'), obj: NewObj }),
  z.object({
    k: z.literal('set'),
    id: objId,
    patch: ObjFields.partial().extend({ top: z.boolean().optional(), back: z.boolean().optional() }),
  }),
  z.object({ k: z.literal('del'), id: objId }),
]);
export type BoardOp = z.infer<typeof BoardOp>;

/** 房間送給客戶端的白板物件 */
export const BoardObj = NewObj.extend({
  z: z.number(),
  ver: z.number().int(),
  /** 作者名稱（講師看得到；學員依設定） */
  name: z.string().optional(),
  /** 是不是看的人自己的物件 */
  own: z.boolean(),
  locked: z.boolean(),
  hidden: z.boolean(),
  pinned: z.boolean(),
  /** 點點投票：這張便利貼有幾顆點、看的人自己有沒有貼 */
  dots: z.number().int().optional(),
  dotted: z.boolean().optional(),
});
export type BoardObj = z.infer<typeof BoardObj>;

/** 背景範本的分欄（邏輯座標），給前端畫背景與「依欄位排列」用 */
export interface BgRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}
/** 背景範本的區塊；lang = 'en' 時標籤用英文 */
export function bgRegions(bg: string, lang: 'zh' | 'en' = 'zh'): BgRegion[] {
  const en = lang === 'en';
  const W = BOARD_W;
  const H = BOARD_H;
  const cols = (labels: string[]) =>
    labels.map((label, i) => ({ x: (W / labels.length) * i, y: 0, w: W / labels.length, h: H, label }));
  switch (bg) {
    case 'cols2':
      return cols(['', '']);
    case 'cols3':
      return cols(['', '', '']);
    case 'kwl':
      return cols(
        en
          ? ['K  What I know', 'W  What I want to know', 'L  What I learned']
          : ['K 已經知道', 'W 想要知道', 'L 學到了'],
      );
    case 'proscons':
      return cols(en ? ['Pros', 'Cons'] : ['優點', '缺點']);
    case 'quad':
      return [
        { x: 0, y: 0, w: W / 2, h: H / 2, label: en ? 'Important & urgent' : '重要且緊急' },
        { x: W / 2, y: 0, w: W / 2, h: H / 2, label: en ? 'Important, not urgent' : '重要不緊急' },
        { x: 0, y: H / 2, w: W / 2, h: H / 2, label: en ? 'Urgent, not important' : '緊急不重要' },
        { x: W / 2, y: H / 2, w: W / 2, h: H / 2, label: en ? 'Neither' : '不重要不緊急' },
      ];
    default:
      return [{ x: 0, y: 0, w: W, h: H }];
  }
}

/** 把筆畫點簡化（Ramer–Douglas–Peucker），並四捨五入到整數 */
export function simplifyPoints(flat: number[], epsilon = 1.5): number[] {
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) pts.push([flat[i]!, flat[i + 1]!]);
  if (pts.length <= 2) return pts.flat().map(Math.round);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a]!;
    const [bx, by] = pts[b]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let best = -1;
    let bestD = epsilon;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]!;
      const d = Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  const out: number[] = [];
  pts.forEach((p, i) => keep[i] && out.push(Math.round(p[0]), Math.round(p[1])));
  return out.slice(0, MAX_STROKE_POINTS * 2);
}

/** 白板狀態摘要碼：所有裝置算出來一樣，代表同步一致（壓測用） */
export function boardDigest(objs: Pick<BoardObj, 'id' | 'x' | 'y' | 'ver' | 'text'>[]): string {
  const s = [...objs]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((o) => `${o.id}:${Math.round(o.x)},${Math.round(o.y)}:${o.ver}:${o.text ?? ''}`)
    .join('|');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16) + ':' + objs.length;
}

/** 新便利貼找一個不跟別人疊在一起的位置：從 (cx, cy) 往外繞圈找，找不到就回到原點。 */
export function freeSpot(
  objs: readonly { x: number; y: number; w: number; h: number }[],
  cx: number,
  cy: number,
  w = 160,
  h = 160,
): { x: number; y: number } {
  const clamp = (x: number, y: number) => ({
    x: Math.round(Math.max(0, Math.min(BOARD_W - w, x))),
    y: Math.round(Math.max(0, Math.min(BOARD_H - h, y))),
  });
  const free = (p: { x: number; y: number }) =>
    objs.every((o) => {
      const ox = Math.max(0, Math.min(p.x + w, o.x + o.w) - Math.max(p.x, o.x));
      const oy = Math.max(0, Math.min(p.y + h, o.y + o.h) - Math.max(p.y, o.y));
      return ox * oy < w * h * 0.15;
    });
  const start = clamp(cx, cy);
  if (free(start)) return start;
  const step = 30;
  for (let r = 1; r <= 40; r++) {
    const n = Math.max(8, r * 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = clamp(cx + Math.cos(a) * r * step * 1.6, cy + Math.sin(a) * r * step);
      if (free(p)) return p;
    }
  }
  return start;
}
