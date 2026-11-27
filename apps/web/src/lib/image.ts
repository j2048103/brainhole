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
