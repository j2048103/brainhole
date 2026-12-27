/** 分享版（別人自架）預設的中性圖。使用者自己的圖示由安裝精靈放進網站，見 src/lib/site.ts 的 logo。 */
import type { BrandArt } from '../types';

export { default as mascot } from './art/logo.webp';
export { default as waiting } from './art/waiting.webp';
export const logoVideo: BrandArt['logoVideo'] = null;
export const quickPdf: BrandArt['quickPdf'] = null;
export const motionGuide: BrandArt['motionGuide'] = null;
export const googleOnly = false;
