import { describe, expect, it } from 'vitest';
import { buildPdf, jpegSize, wrapText } from './pdf';

// 最小的 JPEG 標頭：SOI + SOF0（高 2、寬 3）
const jpg = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x03, 0x03, 0xff, 0xd9,
]);

describe('pdf', () => {
  it('讀 JPEG 寬高', () => {
    expect(jpegSize(jpg)).toEqual({ w: 3, h: 2 });
  });
  it('每張圖一頁，xref 位置正確', () => {
    const pdf = buildPdf([jpg, jpg], '報告');
    const s = new TextDecoder('latin1').decode(pdf);
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s).toContain('/Count 2');
    const start = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(start, start + 4)).toBe('xref');
    const first = /xref\n0 \d+\n0000000000 65535 f \n(\d{10})/.exec(s)![1];
    expect(s.slice(Number(first), Number(first) + 7)).toBe('1 0 obj');
  });
  it('斷行：中文逐字、英文整個字', () => {
    const m = (s: string) => s.length;
    expect(wrapText(m, '一二三四五六', 4)).toEqual(['一二三四', '五六']);
    expect(wrapText(m, 'hello world', 7)).toEqual(['hello', 'world']);
  });
});
