/**
 * 研習證明 PDF：每人一頁 A4 橫式，在瀏覽器端用 canvas 畫好再組成 PDF。
 * 學員自己下載一張；講師可以一次下載全班（每人一頁）。
 * 顏色一律讀 app.css 的設計變數，固定用淺色（暖紙）。
 */
import { DEFAULT_CERT_LAYOUT, type CertPart, type CertResult, type CertSettings } from '@irs/shared';
import { buildPdf, wrapText } from './pdf';
import { prefs } from './prefs.svelte';
import { saveFile } from './reportPdf';
import { t } from './strings';

/** A4 橫式，150 dpi */
export const CERT_W = 1754;
export const CERT_H = 1240;
const W = CERT_W;
const H = CERT_H;

export interface CertInfo {
  /** 場次 id（讀底圖用） */
  sid: string;
  title: string;
  cert: CertSettings;
}
/** 每一塊文字在畫布上的範圍（講師拖拉調整時用來判斷點到哪一塊） */
export type CertRects = Partial<Record<CertPart, { x: number; y: number; w: number; h: number }>>;

/** 讀講師上傳的底圖；讀不到就當作沒有 */
export async function loadCertBg(info: CertInfo): Promise<ImageBitmap | null> {
  if (!info.cert.bg) return null;
  try {
    const r = await fetch(`/f/${info.sid}/${info.cert.bg}`);
    if (!r.ok) return null;
    return await createImageBitmap(await r.blob());
  } catch {
    return null;
  }
}

/** 畫一張證明到 c（W×H）。rects 有給就記下每塊文字的範圍。 */
export function drawCert(
  c: CanvasRenderingContext2D,
  info: CertInfo,
  r: CertResult,
  bg: ImageBitmap | null,
  rects?: CertRects,
) {
  const vars = getComputedStyle(document.documentElement);
  const v = (n: string) => vars.getPropertyValue(n).trim();
  const body = v('--font') || 'sans-serif';
  const display = v('--font-display') || body;
  const cert = info.cert;
  const L = { ...DEFAULT_CERT_LAYOUT, ...cert.layout };
  const light = cert.ink === 'light';
  const ink = light ? v('--c-surface') : v('--c-text');
  const muted = light ? v('--c-surface') : v('--c-text-muted');
  const font = (size: number, weight = 400, disp = false) =>
    (c.font = `${weight} ${size}px ${disp ? display : body}`);

  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  // 紙：有底圖就鋪滿（等比例裁切），沒有就用暖紙色
  c.fillStyle = v('--c-surface');
  c.fillRect(0, 0, W, H);
  if (bg) {
    const k = Math.max(W / bg.width, H / bg.height);
    const bw = bg.width * k;
    const bh = bg.height * k;
    c.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
  }
  if (cert.frame) {
    c.strokeStyle = v('--c-primary');
    c.lineWidth = 8;
    c.strokeRect(52, 52, W - 104, H - 104);
    c.strokeStyle = v('--c-border');
    c.lineWidth = 3;
    c.strokeRect(76, 76, W - 152, H - 152);
    c.fillStyle = v('--c-highlight');
    for (const [x, y] of [
      [76, 76],
      [W - 76, 76],
      [76, H - 76],
      [W - 76, H - 76],
    ] as const)
      c.fillRect(x - 14, y - 14, 28, 28);
  }
  c.textBaseline = 'middle';

  /** 在某塊的位置畫：(0,0) 是這塊的中心，大小乘上倍率 */
  const part = (k: CertPart, fn: () => { x0: number; x1: number; y0: number; y1: number }) => {
    const b = L[k];
    c.save();
    c.translate(b.x * W, b.y * H);
    c.scale(b.s, b.s);
    const e = fn();
    c.restore();
    if (rects)
      rects[k] = {
        x: b.x * W + e.x0 * b.s,
        y: b.y * H + e.y0 * b.s,
        w: (e.x1 - e.x0) * b.s,
        h: (e.y1 - e.y0) * b.s,
      };
  };
  const wid = (s: string) => c.measureText(s).width;

  part('title', () => {
    c.textAlign = 'center';
    c.fillStyle = ink;
    font(104, 700, true);
    c.fillText(t.cert.docTitle, 0, -20);
    const w1 = wid(t.cert.docTitle);
    font(26, 700);
    c.fillStyle = muted;
    c.fillText(t.cert.docTitleEn, 0, 52);
    const w = Math.max(w1, wid(t.cert.docTitleEn)) / 2 + 20;
    return { x0: -w, x1: w, y0: -85, y1: 75 };
  });

  part('name', () => {
    c.textAlign = 'center';
    font(40);
    c.fillStyle = ink;
    c.fillText(t.cert.hereby, 0, -80);
    font(96, 700, true);
    const nw = Math.min(wid(r.name), W - 400);
    c.fillStyle = v('--c-highlight');
    c.globalAlpha = 0.55;
    c.fillRect(-nw / 2 - 30, 28, nw + 60, 30);
    c.globalAlpha = 1;
    c.fillStyle = ink;
    c.fillText(r.name, 0, 10, W - 400);
    const w = Math.max(nw / 2 + 40, 160);
    return { x0: -w, x1: w, y0: -115, y1: 70 };
  });

  part('body', () => {
    c.textAlign = 'center';
    font(40);
    c.fillStyle = ink;
    const lines = wrapText(wid, t.cert.body(info.title, cert.hours), W - 460).slice(0, 3);
    const y0 = -((lines.length - 1) * 64) / 2;
    lines.forEach((l, i) => c.fillText(l, 0, y0 + i * 64));
    const w = Math.max(...lines.map(wid), 100) / 2 + 20;
    return { x0: -w, x1: w, y0: y0 - 40, y1: -y0 + 40 };
  });

  part('info', () => {
    // 主辦、日期、字號：靠左對齊，以這塊的中心排
    c.textAlign = 'left';
    const rows: [string, number, string][] = [];
    if (cert.org) rows.push([`${t.cert.docOrg}：${cert.org}`, 30, ink]);
    if (cert.date) rows.push([`${t.cert.docDate}：${cert.date}`, 30, ink]);
    rows.push([`${t.cert.no} ${r.no}`, 22, muted]);
    font(30);
    let w = 0;
    for (const [s, size] of rows) {
      font(size);
      w = Math.max(w, Math.min(wid(s), 760));
    }
    const x0 = -w / 2;
    const top = -((rows.length - 1) * 50) / 2;
    rows.forEach(([s, size, color], i) => {
      font(size);
      c.fillStyle = color;
      c.fillText(s, x0, top + i * 50, 760);
    });
    return { x0: x0 - 20, x1: -x0 + 20, y0: top - 30, y1: -top + 30 };
  });

  part('sign', () => {
    c.textAlign = 'center';
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-235, 0);
    c.lineTo(235, 0);
    c.stroke();
    if (cert.signer) {
      font(44, 700, true);
      c.fillStyle = ink;
      c.fillText(cert.signer, 0, -38, 460);
    }
    font(24);
    c.fillStyle = muted;
    c.fillText(t.cert.docSigner, 0, 36);
    return { x0: -250, x1: 250, y0: -80, y1: 60 };
  });

  // 頁尾兩行（固定在下方）
  c.textAlign = 'center';
  font(22, 700, true);
  c.fillStyle = ink;
  c.fillText(t.footerLab, W / 2, H - 128);
  font(17);
  c.fillStyle = muted;
  c.fillText(t.footerCopy, W / 2, H - 100);
  c.restore();
}

function draw(info: CertInfo, r: CertResult, bg: ImageBitmap | null): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  drawCert(cv.getContext('2d')!, info, r, bg);
  return cv;
}

/** 等字型（只有系統字時馬上就好） */
export async function certFonts(info: CertInfo, names: string[]) {
  const vars = getComputedStyle(document.documentElement);
  const body = vars.getPropertyValue('--font').trim() || 'sans-serif';
  const display = vars.getPropertyValue('--font-display').trim() || body;
  const chars = [
    ...new Set(
      [info.title, info.cert.org, info.cert.signer, info.cert.date, ...names].join('') +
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
}

/** 產生證明 PDF（一人一頁） */
export async function certPdf(info: CertInfo, list: CertResult[]): Promise<Uint8Array> {
  const prev = prefs.forceMode;
  prefs.force('light');
  try {
    await certFonts(
      info,
      list.map((r) => r.name),
    );
    const bg = await loadCertBg(info);
    const jpgs: Uint8Array[] = [];
    for (const r of list) {
      const blob = await new Promise<Blob | null>((res) => draw(info, r, bg).toBlob(res, 'image/jpeg', 0.88));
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
