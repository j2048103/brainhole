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

export const fmtTime = (t: number) =>
  new Date(t).toLocaleString('zh-TW', {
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
