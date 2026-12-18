/** 課程資料的小工具：檔案大小、完整網址（QR 碼用）、圖示。 */
import type { Resource } from '@irs/shared';
import type { IconName } from '../ui/Icon.svelte';

export function fmtSize(n?: number): string {
  if (!n) return '';
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** 完整網址：檔案是站內路徑，補上網域；連結轉成標準寫法（中文網址會編碼，QR 碼才掃得到） */
export function fullUrl(url: string): string {
  try {
    return new URL(url, location.origin).href;
  } catch {
    return url;
  }
}

/** 顯示用的網域（例如 forms.gle） */
export function hostOf(url: string): string {
  try {
    return new URL(url, location.origin).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function resIcon(r: Pick<Resource, 'kind' | 'mime'>): IconName {
  if (r.kind === 'link') return 'link';
  if (r.mime?.startsWith('image/')) return 'image';
  return 'file';
}

/** 副標：檔案顯示檔名與大小，連結顯示網域 */
export function resSub(r: Resource): string {
  if (r.kind === 'file') return [r.name, fmtSize(r.size)].filter(Boolean).join(' · ');
  return hostOf(r.url);
}
