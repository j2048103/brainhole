import { describe, expect, it } from 'vitest';
import { HostRes, isHttpUrl, normalizeUrl, ReviewSettings } from '@irs/shared';
import { reviewUntil, safeFileName, sniffDoc } from '../src/logic';

const bytes = (s: string | number[]) =>
  typeof s === 'string'
    ? new TextEncoder().encode(s.padEnd(16, ' '))
    : new Uint8Array([...s, ...Array(16).fill(0)]);

describe('課程資料：網址', () => {
  it('只接受 http(s)', () => {
    expect(isHttpUrl('https://forms.gle/abc')).toBe(true);
    expect(isHttpUrl('http://example.com/a?b=1')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('data:text/html,hi')).toBe(false);
    expect(isHttpUrl('https://')).toBe(false);
  });
  it('沒打 https:// 自動補上', () => {
    expect(normalizeUrl(' forms.gle/abc ')).toBe('https://forms.gle/abc');
    expect(normalizeUrl('http://x.tw')).toBe('http://x.tw');
    expect(normalizeUrl('javascript:alert(1)')).toBe('javascript:alert(1)');
  });
  it('協定擋掉不安全的網址', () => {
    const ok = HostRes.safeParse({ t: 'host.res', op: 'op1234', action: 'add', url: 'forms.gle/x' });
    expect(ok.success && ok.data.url).toBe('https://forms.gle/x');
    expect(
      HostRes.safeParse({ t: 'host.res', op: 'op1234', action: 'add', url: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });
});

describe('課程資料：檔案', () => {
  it('看檔案開頭判斷種類', () => {
    expect(sniffDoc(bytes('%PDF-1.7'), 'a.pdf')).toBe('application/pdf');
    expect(sniffDoc(bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), 'x.png')).toBe('image/png');
    expect(sniffDoc(bytes([0x50, 0x4b, 3, 4]), '講義.pptx')).toContain('presentationml');
    expect(sniffDoc(bytes([0x50, 0x4b, 3, 4]), 'x.zip')).toBeNull();
    expect(sniffDoc(bytes('<html><script>'), 'a.pdf')).toBeNull();
  });
  it('檔名去掉路徑與危險字元，保留中文', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('C:\\x\\今日簡報.pdf')).toBe('今日簡報.pdf');
    expect(safeFileName('a"b\n.pdf')).toBe('a_b_.pdf');
    expect(safeFileName('')).toBe('file');
  });
});

describe('課後複習頁', () => {
  it('從結束那一刻起算天數', () => {
    expect(reviewUntil(null, 30)).toBeNull();
    expect(reviewUntil(1000, 1)).toBe(1000 + 86_400_000);
  });
  it('預設開放 30 天、不公開活動', () => {
    expect(ReviewSettings.parse({})).toEqual({ on: true, days: 30, acts: [] });
  });
});
