/** Winnie 正式站（irs.winnie.tw）的圖與內容。這個資料夾保留所有權利，見同資料夾的 LICENSE。 */
import webm from './art/logo-v2.webm';
import mp4 from './art/logo-v2.mp4';
import poster from './art/logo-v2.webp';
import type { BrandArt } from '../types';

export { default as mascot } from './art/mascot.webp';
export { default as waiting } from './art/waiting.webp';
export const logoVideo: BrandArt['logoVideo'] = { webm, mp4, poster };
/** 她的站有給擁有者看的「開發與操作說明」、做好的快速上手 PDF，講師只用 Google 登入 */
export const quickPdf: BrandArt['quickPdf'] = {
  zh: '/help/quickstart-v2.pdf',
  en: '/help/quickstart-en-v1.pdf',
};
/** 靜態網頁，在 public/motion/ */
export const motionGuide: BrandArt['motionGuide'] = '/motion/';
export const googleOnly = true;
