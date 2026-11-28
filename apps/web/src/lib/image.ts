/** 上傳前在瀏覽器端壓縮圖片（最長邊 1600，WebP 或 JPEG），減少流量與儲存空間。 */
import { MAX_IMAGE_BYTES } from '@irs/shared';

export async function compressImage(file: File): Promise<Blob> {
  // 小的 GIF 直接上傳（保留動畫）
  if (file.type === 'image/gif' && file.size <= MAX_IMAGE_BYTES) return file;
  const bmp = await createImageBitmap(file);
  for (const max of [1600, 1200, 900]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.85));
      if (blob && blob.type === type && blob.size <= MAX_IMAGE_BYTES) return blob;
    }
  }
  throw new Error('too_large');
}

/** 圖片的原始長寬（決定白板上的大小） */
export function imageSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300 });
    img.onerror = () => resolve({ w: 400, h: 300 });
    img.src = url;
  });
}

/**
 * 作品照片：壓成原圖（最長邊 1600，約 300 KB 內）與縮圖（480），省流量也省免費額度。
 * 手機拍的照片常常 3–5 MB，這裡全部在手機上先處理好才上傳。
 */
export async function photoPair(file: File, full = 1600, thumb = 480): Promise<{ full: Blob; thumb: Blob }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const draw = (max: number) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  };
  const enc = async (c: HTMLCanvasElement, q: number) => {
    for (const type of ['image/webp', 'image/jpeg']) {
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, type, q));
      if (b && b.type === type) return b;
    }
    throw new Error('encode');
  };
  let big: Blob | null = null;
  for (const [max, q] of [
    [full, 0.78],
    [Math.round(full * 0.8), 0.72],
    [Math.round(full * 0.6), 0.7],
  ] as const) {
    big = await enc(draw(max), q);
    if (big.size <= 350_000) break;
  }
  if (!big || big.size > MAX_IMAGE_BYTES) throw new Error('too_large');
  return { full: big, thumb: await enc(draw(thumb), 0.7) };
}
