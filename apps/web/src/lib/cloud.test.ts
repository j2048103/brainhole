import { describe, expect, it } from 'vitest';
import { FS_FLAT, FS_MAX, FS_MIN, fontSize, layoutCloud } from './cloud';

const measure = (s: string, fs: number) => [...s].length * fs;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  Math.abs(a.x - b.x) * 2 < a.width + b.width - 0.01 && Math.abs(a.y - b.y) * 2 < a.height + b.height - 0.01;

describe('文字雲字級', () => {
  it('人數越多字越大，1 人最小', () => {
    expect(fontSize(1, 10)).toBe(FS_MIN);
    expect(fontSize(10, 10)).toBe(FS_MAX);
    expect(fontSize(5, 10)).toBeGreaterThan(fontSize(2, 10));
  });
  it('大家都只寫一次時字級一致', () => {
    expect(fontSize(1, 1)).toBe(FS_FLAT);
  });
});

describe('文字雲排版', () => {
  it('最多人的詞在正中央、所有詞不重疊（100 人規模）', () => {
    const words = Array.from({ length: 150 }, (_, i) => ({ w: `詞${i}號`, n: Math.max(1, 60 - i) }));
    const { items, box } = layoutCloud(words, measure, 1.8);
    expect(items).toHaveLength(150);
    expect(items[0]!.w).toBe('詞0號');
    expect(Math.hypot(items[0]!.x, items[0]!.y)).toBeLessThan(1);
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) expect(overlap(items[i]!, items[j]!)).toBe(false);
    expect(box.w / box.h).toBeCloseTo(1.8, 5);
  });
  it('新答案進來時，原本的詞盡量不動', () => {
    const a = layoutCloud(
      [
        { w: '好玩', n: 5 },
        { w: '有趣', n: 3 },
        { w: '累', n: 1 },
      ],
      measure,
    );
    const prev = new Map(a.items.map((i) => [i.w, { x: i.x, y: i.y }]));
    const b = layoutCloud(
      [...a.items.map(({ w, n }) => ({ w, n })), { w: '新的', n: 1 }],
      measure,
      1.6,
      prev,
    );
    for (const it of a.items) expect(b.items.find((x) => x.w === it.w)).toMatchObject({ x: it.x, y: it.y });
  });
});
