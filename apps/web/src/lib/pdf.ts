/**
 * 最小的 PDF 產生器：每頁是一張 JPEG 圖（A4 直式），在瀏覽器端組成 PDF。
 * 字是瀏覽器自己畫的，所以中文、emoji 一定正確，不必把字型塞進 PDF。
 */

const A4_W = 595.28;
const A4_H = 841.89;

/** PDF 文字字串：UTF-16BE（含 BOM）的十六進位 */
function pdfText(s: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

/** JPEG 的寬高（讀 SOF 區段） */
export function jpegSize(b: Uint8Array): { w: number; h: number } {
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1]!;
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { h: (b[i + 5]! << 8) | b[i + 6]!, w: (b[i + 7]! << 8) | b[i + 8]! };
    i += 2 + len;
  }
  throw new Error('bad jpeg');
}

export function buildPdf(pages: Uint8Array[], title: string): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    chunks.push(b);
    pos += b.length;
  };
  // 物件編號：1 目錄、2 頁面樹、3 文件資訊，之後每頁 3 個（頁、內容、圖）
  const n = 3 + pages.length * 3;
  const obj = (id: number, body: string) => {
    offsets[id] = pos;
    put(`${id} 0 obj\n${body}\nendobj\n`);
  };
  put('%PDF-1.4\n');
  // 第二行放幾個高位元組，讓傳輸工具把檔案當二進位
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  obj(3, `<< /Title ${pdfText(title)} /Producer ${pdfText('Brainhole 腦洞')} >>`);
  pages.forEach((jpg, i) => {
    const p = 4 + i * 3;
    const { w, h } = jpegSize(jpg);
    // 橫的圖（例如研習證明）用 A4 橫式
    const [pw, ph] = w > h ? [A4_H, A4_W] : [A4_W, A4_H];
    obj(
      p,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`,
    );
    const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(p + 1, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    offsets[p + 2] = pos;
    put(
      `${p + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,
    );
    put(jpg);
    put('\nendstream\nendobj\n');
  });
  const xref = pos;
  let x = `xref\n0 ${n + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= n; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  put(x);
  put(`trailer\n<< /Size ${n + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(pos);
  let k = 0;
  for (const c of chunks) {
    out.set(c, k);
    k += c.length;
  }
  return out;
}

/** 斷行：中日韓字一個字一個字斷，英文以字為單位 */
export function wrapText(measure: (s: string) => number, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const tokens = para.match(/[A-Za-z0-9_@#%&.,:;'"!?()\-+/]+\s*|\s+|./gu) ?? [''];
    let line = '';
    for (const tok of tokens) {
      if (measure(line + tok) <= maxW || !line) {
        if (measure(tok) > maxW && !line) {
          // 單一個超長英文字：硬切
          for (const ch of tok) {
            if (measure(line + ch) > maxW && line) {
              out.push(line);
              line = ch;
            } else line += ch;
          }
        } else line += tok;
      } else {
        out.push(line.trimEnd());
        line = tok.trimStart();
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** 把產生好的檔案存到裝置（學員下載研習證明也用，所以放這裡，不必載入整份報告程式） */
export function saveFile(data: Uint8Array, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[\\/:*?"<>|\r\n]/g, '_');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
