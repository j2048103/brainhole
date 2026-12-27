import { describe, expect, it } from 'vitest';
import { classifyDriveError } from '../src/drive';
import {
  DEMO_BYTES,
  driveBackoff,
  driveFolderName,
  driveImageName,
  roomLimits,
  SITE_BYTES,
  storeAllowed,
} from '../src/logic';

describe('儲存空間上限', () => {
  it('全站快滿時不再收檔案', () => {
    expect(storeAllowed({ site: SITE_BYTES - 10, demo: 0 }, false, 10)).toBe(true);
    expect(storeAllowed({ site: SITE_BYTES - 10, demo: 0 }, false, 11)).toBe(false);
  });
  it('體驗場次滿了不影響正式場次', () => {
    const u = { site: DEMO_BYTES, demo: DEMO_BYTES };
    expect(storeAllowed(u, true, 1)).toBe(false);
    expect(storeAllowed(u, false, 1)).toBe(true);
  });
  it('體驗場次的上限比正式場次小', () => {
    expect(roomLimits(true).people).toBeLessThan(roomLimits(false).people);
    expect(roomLimits(true).bytes).toBeLessThan(roomLimits(false).bytes);
  });
});

describe('Google 雲端硬碟', () => {
  it('把錯誤分類', () => {
    expect(classifyDriveError(400, '{"error":"invalid_grant"}')).toBe('revoked');
    expect(classifyDriveError(403, 'storageQuotaExceeded')).toBe('full');
    expect(classifyDriveError(403, 'accessNotConfigured')).toBe('disabled');
    expect(classifyDriveError(403, 'userRateLimitExceeded')).toBe('busy');
    expect(classifyDriveError(404, '')).toBe('gone');
    expect(classifyDriveError(401, '')).toBe('auth');
    expect(classifyDriveError(503, '')).toBe('busy');
    expect(classifyDriveError(403, 'x')).toBe('failed');
  });
  it('重試間隔加倍，最多 6 小時', () => {
    expect([1, 2, 3].map(driveBackoff)).toEqual([60_000, 120_000, 240_000]);
    expect(driveBackoff(50)).toBe(6 * 3600_000);
  });
  it('檔名與資料夾名', () => {
    expect(driveImageName('作品/牆', 'abcdefghij', 'image/png')).toBe('作品_牆-abcdef.png');
    expect(driveImageName('', 'abcdefghij', 'image/webp')).toBe('圖片-abcdef.webp');
    // 台灣時間已經是隔天
    expect(driveFolderName({ title: 'AI 研習', code: 'ABC123', createdAt: Date.UTC(2026, 11, 27, 17) })).toBe(
      '2026-12-28 AI 研習（ABC123）',
    );
  });
});
