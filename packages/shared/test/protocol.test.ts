import { describe, expect, it } from 'vitest';
import {
  BOARD_H,
  GallerySubmit,
  BOARD_W,
  JOIN_ALPHABET,
  NOTE_TEXT_MAX,
  PROTOCOL_VERSION,
  boardDigest,
  defaultConfig,
  freeSpot,
  isJoinCode,
  normalizeJoinCode,
  normalizeWord,
  parseClientMessage,
  parseServerMessage,
  parseConfig,
  randomJoinCode,
  simplifyPoints,
  toCsv,
  TimerLook,
  TimerLookPatch,
} from '../src';

describe('join code', () => {
  it('generates valid codes without confusing characters', () => {
    for (let i = 0; i < 500; i++) {
      const c = randomJoinCode();
      expect(isJoinCode(c)).toBe(true);
      expect(c).not.toMatch(/[01OIL]/);
    }
    expect(JOIN_ALPHABET).not.toMatch(/[01OIL]/);
  });
  it('normalizes user input', () => {
    expect(normalizeJoinCode(' abc-23x ')).toBe('ABC23X');
    expect(isJoinCode('ABC1OX')).toBe(false);
  });
});

describe('protocol', () => {
  it('accepts valid messages', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION }))).toEqual({
      t: 'hello',
      v: PROTOCOL_VERSION,
    });
    const add = parseClientMessage('{"t":"host.add","op":"abcdef12","type":"poll"}');
    expect(add?.t).toBe('host.add');
    const op = parseClientMessage(
      JSON.stringify({
        t: 'board.op',
        op: 'abcdef12',
        aid: 'a1',
        ops: [
          {
            k: 'add',
            obj: { id: 'n_123456', frame: 'f1', kind: 'note', x: 10, y: 10, w: 160, h: 160, text: '嗨' },
          },
        ],
      }),
    );
    expect(op?.t).toBe('board.op');
  });
  it('rejects malformed, unknown and oversized messages', () => {
    expect(parseClientMessage('not json')).toBeNull();
    expect(parseClientMessage('{"t":"nope"}')).toBeNull();
    expect(parseClientMessage('{"t":"hello","v":99}')).toBeNull();
    expect(parseClientMessage('{"t":"host.add","op":"abcdef12","type":"nope"}')).toBeNull();
    expect(parseClientMessage('{"t":"submit","op":"x","aid":"a1","data":{}}')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'ping', pad: 'x'.repeat(70_000) }))).toBeNull();
    // 便利貼太長
    expect(
      parseClientMessage(
        JSON.stringify({
          t: 'board.op',
          op: 'abcdef12',
          aid: 'a1',
          ops: [
            {
              k: 'add',
              obj: {
                id: 'n_123456',
                frame: 'f1',
                kind: 'note',
                x: 0,
                y: 0,
                w: 160,
                h: 160,
                text: 'x'.repeat(NOTE_TEXT_MAX + 1),
              },
            },
          ],
        }),
      ),
    ).toBeNull();
  });
});

describe('activity configs', () => {
  it('fills defaults and rejects bad configs', () => {
    expect(parseConfig('poll', { question: 'Q', options: ['a', 'b'] })).toMatchObject({
      multi: false,
      chart: 'bar',
    });
    expect(parseConfig('poll', { question: 'Q', options: ['a'] })).toBeNull();
    expect(parseConfig('scale', { question: '', items: ['x'], max: 7 })).toBeNull();
    for (const t of ['poll', 'wordcloud', 'opentext', 'scale', 'qa', 'board'] as const) {
      expect(defaultConfig(t)).toBeTruthy();
    }
  });
  it('normalizes words for the word cloud', () => {
    expect(normalizeWord('  ＡＩ！ ')).toBe('ai');
    expect(normalizeWord('Hello   World')).toBe('hello world');
  });
});

describe('csv', () => {
  it('adds a BOM, quotes and guards against formulas', () => {
    const s = toCsv([
      ['名字', '回答'],
      ['小明', '=1+1'],
      ['a,b', 'say "hi"'],
    ]);
    expect(s.charCodeAt(0)).toBe(0xfeff);
    expect(s).toContain("'=1+1");
    expect(s).toContain('"a,b","say ""hi"""');
  });
});

describe('board helpers', () => {
  it('simplifies strokes but keeps endpoints', () => {
    const pts: number[] = [];
    for (let i = 0; i <= 100; i++) pts.push(i, 0);
    const out = simplifyPoints(pts, 1);
    expect(out.slice(0, 2)).toEqual([0, 0]);
    expect(out.slice(-2)).toEqual([100, 0]);
    expect(out.length).toBeLessThan(pts.length);
  });
  it('digest ignores order', () => {
    const a = { id: 'a', x: 1, y: 2, v: 1 } as never;
    const b = { id: 'b', x: 3, y: 4, v: 2 } as never;
    expect(boardDigest([a, b])).toBe(boardDigest([b, a]));
  });
  it('finds a free spot for new notes', () => {
    const objs: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const p = freeSpot(objs, 720, 370);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + 160).toBeLessThanOrEqual(BOARD_W);
      expect(p.y + 160).toBeLessThanOrEqual(BOARD_H);
      for (const o of objs) expect(Math.abs(o.x - p.x) < 100 && Math.abs(o.y - p.y) < 100).toBe(false);
      objs.push({ ...p, w: 160, h: 160 });
    }
  });
});

describe('stage 2', () => {
  it('keeps quiz fields when parsing an agg message', async () => {
    const { parseServerMessage } = await import('../src');
    const m = parseServerMessage(
      JSON.stringify({ t: 'agg', seq: 1, aid: 'a', agg: { counts: [1, 2], voters: 3, answer: 1, right: 2 } }),
    );
    expect(m && m.t === 'agg' && m.agg).toEqual({ counts: [1, 2], voters: 3, answer: 1, right: 2 });
    const r = parseServerMessage(
      JSON.stringify({ t: 'agg', seq: 1, aid: 'a', agg: { n: 1, avg: [1, 2], dist: [[1], [0]] } }),
    );
    expect(r && r.t === 'agg' && 'avg' in (r.agg ?? {})).toBe(true);
    const p = parseServerMessage(
      JSON.stringify({ t: 'agg', seq: 1, aid: 'a', agg: { counts: [1], voters: 1 } }),
    );
    expect(p && p.t === 'agg' && p.agg).toEqual({ counts: [1], voters: 1 });
  });
  it('has defaults for the new activities', () => {
    for (const ty of ['ranking', 'quadrant', 'quiz'] as const)
      expect(parseConfig(ty, defaultConfig(ty))).not.toBeNull();
  });
  it('normalizes built-in templates', async () => {
    const { BUILTIN_TEMPLATES, normalizeAgenda } = await import('../src');
    for (const tp of BUILTIN_TEMPLATES) expect(normalizeAgenda(tp.agenda).length).toBe(tp.agenda.length);
  });
  it('accepts new board objects', () => {
    const m = parseClientMessage(
      JSON.stringify({
        t: 'board.op',
        op: 'op-123456',
        aid: 'a1',
        ops: [
          {
            k: 'add',
            obj: {
              id: 'abcdef',
              frame: 'f1',
              kind: 'link',
              x: 0,
              y: 0,
              w: 0,
              h: 0,
              from: 'aaaaaa',
              to: 'bbbbbb',
            },
          },
          { k: 'set', id: 'abcdef', patch: { back: true } },
        ],
      }),
    );
    expect(m?.t).toBe('board.op');
  });
});

describe('stage 3', () => {
  const p = (o: unknown) => parseClientMessage(JSON.stringify(o));
  it('accepts pulse, emote and pick messages', () => {
    expect(p({ t: 'pulse', op: 'op-123456', v: 'fast' })?.t).toBe('pulse');
    expect(p({ t: 'pulse', op: 'op-123456', v: null })?.t).toBe('pulse');
    expect(p({ t: 'emote', e: '👏' })?.t).toBe('emote');
    expect(p({ t: 'host.pick', op: 'op-123456' })).toMatchObject({ fresh: true });
    expect(p({ t: 'host.pulseReset', op: 'op-123456' })?.t).toBe('host.pulseReset');
  });
  it('rejects unknown pulse values and emotes', () => {
    expect(p({ t: 'pulse', op: 'op-123456', v: 'bored' })).toBeNull();
    expect(p({ t: 'emote', e: '💩' })).toBeNull();
  });
  it('defaults pulse on for old sessions', () => {
    const m = parseServerMessage(
      JSON.stringify({
        t: 'state',
        seq: 1,
        session: {
          id: 's1',
          code: 'ABC234',
          title: 'x',
          mode: 'anonymous',
          theme: 'teal',
          status: 'live',
          locked: false,
          current: null,
          createdAt: 1,
        },
        agenda: [],
        you: { pid: 'p', role: 'participant', name: 'n' },
      }),
    );
    expect(m?.t === 'state' && m.session.pulse).toBe(true);
  });
});

describe('計時器樣式', () => {
  it('舊的青蛙樣式讀進來變成彈珠瀑布', () => {
    expect(TimerLook.parse({ style: 'frog' }).style).toBe('marble');
    expect(TimerLookPatch.parse({ style: 'frog' }).style).toBe('marble');
  });
  it('新樣式照常讀取、沒給就是圓環', () => {
    expect(TimerLook.parse({ style: 'city' }).style).toBe('city');
    expect(TimerLook.parse({}).style).toBe('ring');
    expect(TimerLookPatch.parse({}).style).toBeUndefined();
  });
});

describe('作品牆送出（照片或連結）', () => {
  const id = 'abcdefghijklmnop';
  it('照片、連結、照片配連結都可以', () => {
    expect(GallerySubmit.safeParse({ img: id, thumb: id }).success).toBe(true);
    const l = GallerySubmit.safeParse({ url: 'padlet.com/x', text: '作品' });
    expect(l.success && l.data.url).toBe('https://padlet.com/x');
    expect(GallerySubmit.safeParse({ img: id, thumb: id, url: 'https://canva.com/a' }).success).toBe(true);
  });
  it('什麼都沒有、只有一半照片、壞網址都不行', () => {
    expect(GallerySubmit.safeParse({ text: '空的' }).success).toBe(false);
    expect(GallerySubmit.safeParse({ img: id, url: 'https://a.tw' }).success).toBe(false);
    expect(GallerySubmit.safeParse({ url: 'javascript:alert(1)' }).success).toBe(false);
  });
});
