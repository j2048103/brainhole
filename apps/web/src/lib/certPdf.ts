/**
 * 研習證明 PDF：每人一頁 A4 橫式，在瀏覽器端用 canvas 畫好再組成 PDF。
 * 學員自己下載一張；講師可以一次下載全班（每人一頁）。
 * 顏色一律讀 app.css 的設計變數，固定用淺色（暖紙）。
 */
import type { CertResult, CertSettings } from '@irs/shared';
import { buildPdf, wrapText } from './pdf';
import { prefs } from './prefs.svelte';
import { saveFile } from './reportPdf';
import { t } from './strings';

/** A4 橫式，150 dpi */
const W = 1754;
const H = 1240;

export interface CertInfo {
  title: string;
  cert: CertSettings;
}

function draw(info: CertInfo, r: CertResult): HTMLCanvasElement {
  const vars = getComputedStyle(document.documentElement);
  const v = (n: string) => vars.getPropertyValue(n).trim();
  const body = v('--font') || 'sans-serif';
  const display = v('--font-display') || body;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const font = (size: number, weight = 400, disp = false) =>
    (c.font = `${weight} ${size}px ${disp ? display : body}`);
  const center = (s: string, y: number) => c.fillText(s, W / 2, y);

  // 紙、雙框
  c.fillStyle = v('--c-surface');
  c.fillRect(0, 0, W, H);
  c.strokeStyle = v('--c-primary');
  c.lineWidth = 8;
  c.strokeRect(52, 52, W - 104, H - 104);
  c.strokeStyle = v('--c-border');
  c.lineWidth = 3;
  c.strokeRect(76, 76, W - 152, H - 152);
  // 四角的小方塊
  c.fillStyle = v('--c-highlight');
  for (const [x, y] of [
    [76, 76],
    [W - 76, 76],
    [76, H - 76],
    [W - 76, H - 76],
  ] as const)
    c.fillRect(x - 14, y - 14, 28, 28);

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = v('--c-text');
  font(104, 700, true);
  center(t.cert.docTitle, 250);
  font(26, 700);
  c.fillStyle = v('--c-text-muted');
  center(t.cert.docTitleEn, 302);

  font(40);
  c.fillStyle = v('--c-text');
  center(t.cert.hereby, 420);

  // 姓名＋螢光筆底線
  font(96, 700, true);
  const nw = Math.min(c.measureText(r.name).width, W - 400);
  c.fillStyle = v('--c-highlight');
  c.globalAlpha = 0.55;
  c.fillRect(W / 2 - nw / 2 - 30, 520, nw + 60, 30);
  c.globalAlpha = 1;
  c.fillStyle = v('--c-text');
  c.fillText(r.name, W / 2, 540, W - 400);

  font(40);
  const lines = wrapText((s) => c.measureText(s).width, t.cert.body(info.title, info.cert.hours), W - 460);
  lines.slice(0, 3).forEach((l, i) => center(l, 660 + i * 64));

  // 下方：主辦、日期、簽署
  const by = 960;
  c.textAlign = 'left';
  font(30);
  c.fillStyle = v('--c-text');
  if (info.cert.org) c.fillText(`${t.cert.docOrg}：${info.cert.org}`, 170, by - 50, 760);
  if (info.cert.date) c.fillText(`${t.cert.docDate}：${info.cert.date}`, 170, by, 760);
  font(22);
  c.fillStyle = v('--c-text-muted');
  c.fillText(`${t.cert.no} ${r.no}`, 170, by + 50);

  c.textAlign = 'center';
  c.strokeStyle = v('--c-text');
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(W - 640, by);
  c.lineTo(W - 170, by);
  c.stroke();
  if (info.cert.signer) {
    font(44, 700, true);
    c.fillStyle = v('--c-text');
    c.fillText(info.cert.signer, W - 405, by - 18, 460);
  }
  font(24);
  c.fillStyle = v('--c-text-muted');
  c.fillText(t.cert.docSigner, W - 405, by + 40);

  // 頁尾兩行
  font(22, 700, true);
  c.fillStyle = v('--c-text');
  center(t.footerLab, H - 128);
  font(17);
  c.fillStyle = v('--c-text-muted');
  center(t.footerCopy, H - 100);
  return cv;
}

/** 產生證明 PDF（一人一頁） */
export async function certPdf(info: CertInfo, list: CertResult[]): Promise<Uint8Array> {
  const prev = prefs.forceMode;
  prefs.force('light');
  try {
    const vars = getComputedStyle(document.documentElement);
    const body = vars.getPropertyValue('--font').trim() || 'sans-serif';
    const display = vars.getPropertyValue('--font-display').trim() || body;
    const chars = [
      ...new Set(
        [info.title, info.cert.org, info.cert.signer, info.cert.date, ...list.map((r) => r.name)].join('') +
          Object.values(t.cert)
            .filter((x) => typeof x === 'string')
            .join('') +
          t.cert.body('', 0) +
          t.footerLab +
          t.footerCopy,
      ),
    ].join('');
    try {
      await Promise.all([
        document.fonts.load(`700 40px ${display}`, chars),
        document.fonts.load(`400 40px ${body}`, chars),
        document.fonts.load(`700 40px ${body}`, chars),
      ]);
    } catch {
      /* 字型載入失敗就用系統字 */
    }
    const jpgs: Uint8Array[] = [];
    for (const r of list) {
      const blob = await new Promise<Blob | null>((res) => draw(info, r).toBlob(res, 'image/jpeg', 0.88));
      if (!blob) throw new Error('canvas');
      jpgs.push(new Uint8Array(await blob.arrayBuffer()));
    }
    return buildPdf(jpgs, `${info.title} · ${t.cert.docTitle}`);
  } finally {
    prefs.force(prev);
  }
}

export async function downloadCerts(info: CertInfo, list: CertResult[], filename: string) {
  saveFile(await certPdf(info, list), filename, 'application/pdf');
}
