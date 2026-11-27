/** 加入碼：6 碼，排除容易混淆的字元（0 O 1 I L）。 */
export const JOIN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const JOIN_CODE_LENGTH = 6;
const JOIN_RE = new RegExp(`^[${JOIN_ALPHABET}]{${JOIN_CODE_LENGTH}}$`);

export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '').slice(0, 12);
}

export function isJoinCode(code: string): boolean {
  return JOIN_RE.test(code);
}

export function randomJoinCode(rand: (n: number) => number = cryptoRandInt): string {
  let s = '';
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) s += JOIN_ALPHABET[rand(JOIN_ALPHABET.length)];
  return s;
}

function cryptoRandInt(n: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limit);
  return buf[0]! % n;
}
