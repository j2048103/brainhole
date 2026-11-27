import { describe, expect, it } from 'vitest';
import { PollConfig, ScaleConfig } from '@irs/shared';
import {
  arrange,
  canAdd,
  canTouch,
  checkPoll,
  checkScale,
  idFromOp,
  matchesIgnore,
  pollAgg,
  scaleAgg,
  wordAgg,
} from '../src/logic';

const single = PollConfig.parse({ question: 'Q', options: ['a', 'b', 'c'] });
const multi = PollConfig.parse({ question: 'Q', options: ['a', 'b', 'c'], multi: true, maxChoices: 2 });

describe('poll', () => {
  it('validates choices', () => {
    expect(checkPoll(single, [1])).toEqual([1]);
    expect(checkPoll(single, [0, 1])).toBe('invalid');
    expect(checkPoll(single, [3])).toBe('invalid');
    expect(checkPoll(multi, [2, 0, 2])).toEqual([0, 2]);
    expect(checkPoll(multi, [0, 1, 2])).toBe('invalid');
  });
  it('aggregates', () => {
    expect(pollAgg(multi, [[0], [0, 2], [1]])).toEqual({ counts: [2, 1, 1], voters: 3 });
  });
});

describe('scale', () => {
  const cfg = ScaleConfig.parse({ question: '', items: ['x', 'y'] });
  it('validates ratings', () => {
    expect(checkScale(cfg, [3, null])).toEqual([3, null]);
    expect(checkScale(cfg, [null, null])).toBe('invalid');
    expect(checkScale(cfg, [6, 1])).toBe('invalid');
    expect(checkScale(cfg, [1])).toBe('invalid');
  });
  it('aggregates averages and distribution', () => {
    const a = scaleAgg(cfg, [
      [5, null],
      [3, 2],
    ]);
    expect(a.n).toBe(2);
    expect(a.items[0]).toEqual({ avg: 4, n: 2, dist: [0, 0, 1, 0, 1] });
    expect(a.items[1]!.avg).toBe(2);
  });
});

describe('word cloud', () => {
  const rows = [
    { pid: 'p1', w: 'AI', key: 'ai', hidden: false },
    { pid: 'p2', w: 'ai', key: 'ai', hidden: false },
    { pid: 'p2', w: '壞話', key: '壞話', hidden: true },
  ];
  it('merges by normalized key and hides from participants', () => {
    expect(wordAgg(rows, new Set(), false)).toEqual({ people: 2, words: [{ w: 'AI', n: 2 }] });
    const host = wordAgg(rows, new Set(['ai']), true);
    expect(host.words).toContainEqual({ w: 'AI', n: 2, hidden: true });
  });
  it('shows the most common spelling', () => {
    const r = [
      { pid: 'p1', w: '活潑！', key: '活潑', hidden: false },
      { pid: 'p2', w: '活潑', key: '活潑', hidden: false },
      { pid: 'p3', w: '活潑', key: '活潑', hidden: false },
    ];
    expect(wordAgg(r, new Set(), false).words).toEqual([{ w: '活潑', n: 3 }]);
  });
  it('matches ignore words loosely', () => {
    expect(matchesIgnore('這 是 壞 話', ['壞話'])).toBe(true);
    expect(matchesIgnore('好話', ['壞話'])).toBe(false);
    expect(matchesIgnore('任何', [])).toBe(false);
  });
});

describe('board permissions', () => {
  const mine = { pid: 'me', locked: false };
  const theirs = { pid: 'you', locked: false };
  it('follows the mode', () => {
    expect(canTouch('own', mine, 'me')).toBe(true);
    expect(canTouch('own', theirs, 'me')).toBe(false);
    expect(canTouch('all', theirs, 'me')).toBe(true);
    expect(canTouch('add', mine, 'me')).toBe(false);
    expect(canTouch('all', { ...theirs, locked: true }, 'me')).toBe(false);
    expect(canAdd('readonly')).toBe(false);
    expect(canAdd('add')).toBe(true);
  });
  it('arranges notes into their region', () => {
    const notes = [
      { id: 'a', x: 1300, y: 400, w: 160, h: 160 },
      { id: 'b', x: 100, y: 400, w: 160, h: 160 },
    ];
    const out = arrange(notes, 'region', 'cols2');
    expect(out.get('a')!.x).toBeGreaterThanOrEqual(800);
    expect(out.get('b')!.x).toBeLessThan(800);
  });
});

describe('idFromOp', () => {
  it('is stable and distinct', () => {
    expect(idFromOp('a', 'op-123456')).toBe(idFromOp('a', 'op-123456'));
    expect(idFromOp('a', 'op-123456')).not.toBe(idFromOp('a', 'op-123457'));
  });
});
