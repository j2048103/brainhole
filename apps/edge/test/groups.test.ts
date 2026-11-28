import { describe, expect, it } from 'vitest';
import { fillGroups, makeGroups } from '../src/logic';

const pids = Array.from({ length: 23 }, (_, i) => 'p' + i);
const sizes = (of: Map<string, number>, n: number) => {
  const s = Array.from({ length: n }, () => 0);
  for (const g of of.values()) s[g]!++;
  return s;
};

describe('groups', () => {
  it('splits randomly and evenly', () => {
    const r = makeGroups(pids, 5, 'random');
    expect(r.n).toBe(5);
    expect(r.of.size).toBe(23);
    const s = sizes(r.of, 5);
    expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
  });
  it('never makes more groups than people', () => {
    expect(makeGroups(['a', 'b'], 6, 'random').n).toBe(2);
    expect(makeGroups([], 4, 'random').n).toBe(0);
  });
  it('mix spreads each answer across groups', () => {
    const ans = new Map(pids.map((p, i) => [p, i % 3]));
    const r = makeGroups(pids, 4, 'mix', ans);
    // 每一組裡至少有 2 種答案
    for (let g = 0; g < 4; g++) {
      const kinds = new Set(pids.filter((p) => r.of.get(p) === g).map((p) => ans.get(p)));
      expect(kinds.size).toBeGreaterThanOrEqual(2);
    }
  });
  it('answer puts same answers together, others fill the smallest', () => {
    const ans = new Map<string, number>();
    pids.slice(0, 20).forEach((p, i) => ans.set(p, i < 12 ? 0 : 2));
    const r = makeGroups(pids, 9, 'answer', ans);
    expect(r.n).toBe(2);
    expect(r.keys).toEqual([0, 2]);
    for (const p of pids.slice(0, 12)) expect(r.of.get(p)).toBe(0);
    for (const p of pids.slice(12, 20)) expect(r.of.get(p)).toBe(1);
    expect(sizes(r.of, 2)).toEqual([12, 11]);
  });
  it('fills newcomers into the smallest groups', () => {
    const of = new Map([
      ['a', 0],
      ['b', 0],
      ['c', 1],
    ]);
    const added = fillGroups(of, 3, ['a', 'b', 'c', 'd', 'e']);
    expect(added).toEqual(['d', 'e']);
    expect(of.get('d')).toBe(2);
    expect(of.get('e')).toBe(1);
  });
});
