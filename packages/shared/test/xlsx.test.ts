import { describe, expect, it } from 'vitest';
import { crc32, sheetNames, toXlsx } from '../src/xlsx';

/** 從 store zip 讀出檔案（測試用） */
function unzip(b: Uint8Array): Map<string, string> {
  const out = new Map<string, string>();
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true);
    const nlen = dv.getUint16(p + 26, true);
    const name = new TextDecoder().decode(b.subarray(p + 30, p + 30 + nlen));
    const data = b.subarray(p + 30 + nlen, p + 30 + nlen + size);
    expect(dv.getUint32(p + 14, true)).toBe(crc32(data));
    out.set(name, new TextDecoder().decode(data));
    p += 30 + nlen + size;
  }
  return out;
}

describe('xlsx', () => {
  it('crc32 正確', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('工作表名稱：去掉不合法字元、最多 31 字、不重複', () => {
    const n = sheetNames(['1 投票 a/b?', '總覽', '總覽', 'x'.repeat(40)]);
    expect(n[0]).toBe('1 投票 a b');
    expect(n[2]).toBe('總覽 (2)');
    expect([...n[3]!].length).toBe(31);
  });

  it('產生的檔案含每個工作表、中文與跳脫', () => {
    const f = unzip(
      toXlsx([
        { name: '總覽', rows: [{ cells: ['標題 <&>'], style: 'title' }, { cells: ['人數', 18] }] },
        { name: '明細', rows: [{ cells: ['=1+1', null, 3.5], style: 'head' }] },
      ]),
    );
    expect([...f.keys()]).toContain('xl/worksheets/sheet2.xml');
    expect(f.get('xl/workbook.xml')).toContain('name="總覽"');
    const s1 = f.get('xl/worksheets/sheet1.xml')!;
    expect(s1).toContain('標題 &lt;&amp;&gt;');
    expect(s1).toContain('<c r="B2"><v>18</v></c>');
    // 字串不會被當成公式
    expect(f.get('xl/worksheets/sheet2.xml')).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1</t>');
  });
});
