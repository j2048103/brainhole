import { locale } from './i18n';
/** 小工具。 */
export const uid = (n = 12) => {
  const a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const x of b) s += a[x % a.length];
  return s;
};

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * 把圖片複製到剪貼簿（轉成 PNG，大多數瀏覽器只收 PNG）。
 * ClipboardItem 要在點擊當下同步建立、內容用 Promise 給，iPhone Safari 才肯寫入。
 */
export async function copyImage(url: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    const png = (async () => {
      const b = await (await fetch(url)).blob();
      if (b.type === 'image/png') return b;
      const bmp = await createImageBitmap(b);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext('2d')!.drawImage(bmp, 0, 0);
      return new Promise<Blob>((res, rej) =>
        c.toBlob((x) => (x ? res(x) : rej(new Error('png'))), 'image/png'),
      );
    })();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

/** 網址只顯示網域（去掉 www.） */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const fmtTime = (t: number) =>
  new Date(t).toLocaleString(locale, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** 圖表配色：用主題色與中性色的漸層（顏色只用設計變數） */
export const seriesColor = (i: number) =>
  [
    'var(--c-primary)',
    'var(--c-series-2)',
    'var(--c-series-3)',
    'var(--c-series-4)',
    'var(--c-series-5)',
    'var(--c-series-6)',
  ][i % 6]!;
