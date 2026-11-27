import { describe, expect, it } from 'vitest';
import { QuizConfig, RankingConfig } from '@irs/shared';
import { checkRanking, quadAgg, quizAgg, rankAgg, roundPt, sniffImage } from '../src/logic';

const rank = RankingConfig.parse({ question: 'Q', options: ['a', 'b', 'c'] });
const quiz = QuizConfig.parse({ question: 'Q', options: ['a', 'b', 'c', 'd'], correct: 2 });

describe('ranking', () => {
  it('requires a full permutation', () => {
    expect(checkRanking(rank, [2, 0, 1])).toEqual([2, 0, 1]);
    expect(checkRanking(rank, [0, 0, 1])).toBe('invalid');
    expect(checkRanking(rank, [0, 1])).toBe('invalid');
    expect(checkRanking(rank, [0, 1, 3])).toBe('invalid');
  });
  it('averages positions', () => {
    const agg = rankAgg(rank, [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [0, 1], // 舊答案（選項數不同）不算
    ]);
    expect(agg.n).toBe(3);
    expect(agg.avg[0]).toBeCloseTo(4 / 3, 2);
    expect(agg.avg[1]).toBeCloseTo(2, 2);
    expect(agg.avg[2]).toBeCloseTo(8 / 3, 2);
    expect(agg.dist[0]).toEqual([2, 1, 0]);
    expect(agg.dist.flat().reduce((a, b) => a + b, 0)).toBe(9);
  });
  it('handles no answers', () => {
    expect(rankAgg(rank, []).avg).toEqual([null, null, null]);
  });
});

describe('quadrant', () => {
  it('rounds and clamps points', () => {
    expect(roundPt(0.123456)).toBe(0.123);
    expect(roundPt(2)).toBe(1);
    expect(roundPt(-1)).toBe(0);
  });
  it('computes mean', () => {
    const a = quadAgg([
      [0, 0],
      [1, 1],
      [0.5, 0.2],
    ]);
    expect(a.n).toBe(3);
    expect(a.mean).toEqual([0.5, 0.4]);
    expect(quadAgg([]).mean).toBeNull();
  });
});

describe('quiz', () => {
  it('hides the answer until revealed', () => {
    const hidden = quizAgg(quiz, [2, 2, 1, 0], false);
    expect(hidden.counts).toEqual([1, 1, 2, 0]);
    expect(hidden.answer).toBeNull();
    expect(hidden.right).toBeNull();
    const shown = quizAgg(quiz, [2, 2, 1, 0], true);
    expect(shown.answer).toBe(2);
    expect(shown.right).toBe(2);
    expect(shown.voters).toBe(4);
  });
  it('ignores an invalid answer key', () => {
    const bad = quizAgg({ ...quiz, correct: -1 }, [0], true);
    expect(bad.answer).toBeNull();
  });
});

describe('image sniffing', () => {
  const pad = (b: number[]) => new Uint8Array([...b, ...Array(16).fill(0)]);
  it('recognizes real image headers only', () => {
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImage(pad([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffImage(pad([0x47, 0x49, 0x46, 0x38]))).toBe('image/gif');
    const webp = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');
    expect(sniffImage(webp)).toBe('image/webp');
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('<html><script>'))).toBeNull();
  });
});
