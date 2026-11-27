import { describe, expect, it } from 'vitest';
import { signToken, verifyToken } from '../src/token';
import { RateLimiter } from '../src/ratelimit';

describe('token', () => {
  const claims = {
    r: 'ABC234',
    p: 'p-1',
    role: 'participant' as const,
    n: '藍色狐狸',
    exp: Date.now() + 60_000,
  };
  it('round-trips', async () => {
    const t = await signToken(claims, 's3cret');
    expect(await verifyToken(t, 's3cret')).toEqual(claims);
  });
  it('rejects tampering, wrong secret and expiry', async () => {
    const t = await signToken(claims, 's3cret');
    const forged =
      (await signToken({ ...claims, role: 'host' as never }, 'other')).split('.')[0] + '.' + t.split('.')[1];
    expect(await verifyToken(forged, 's3cret')).toBeNull();
    expect(await verifyToken(t, 'nope')).toBeNull();
    expect(await verifyToken(t, 's3cret', claims.exp + 1)).toBeNull();
    expect(await verifyToken('garbage', 's3cret')).toBeNull();
  });
});

describe('rate limiter', () => {
  it('allows N per window', () => {
    const r = new RateLimiter(3, 1000);
    expect([r.allow('a', 0), r.allow('a', 1), r.allow('a', 2), r.allow('a', 3)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(r.allow('b', 3)).toBe(true);
    expect(r.allow('a', 1000)).toBe(true);
  });
});
