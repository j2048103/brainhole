import { describe, expect, it } from 'vitest';
import { isJoinCode, normalizeJoinCode, parseClientMessage, randomJoinCode, JOIN_ALPHABET } from '../src';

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
    expect(parseClientMessage('{"t":"hello","v":1,"lastSeq":3}')).toEqual({ t: 'hello', v: 1, lastSeq: 3 });
    expect(parseClientMessage('{"t":"host.announce","op":"abcdef12","text":"大家好"}')?.t).toBe(
      'host.announce',
    );
  });
  it('rejects malformed, unknown and oversized messages', () => {
    expect(parseClientMessage('not json')).toBeNull();
    expect(parseClientMessage('{"t":"nope"}')).toBeNull();
    expect(parseClientMessage('{"t":"hello","v":99}')).toBeNull();
    expect(parseClientMessage('{"t":"host.announce","op":"abcdef12","text":""}')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'ping', pad: 'x'.repeat(20000) }))).toBeNull();
  });
});
