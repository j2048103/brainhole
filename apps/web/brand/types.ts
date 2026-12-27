/** 每個品牌資料夾（brand/<名稱>/index.ts）要提供的東西 */
export interface BrandArt {
  /** 標誌圖（報告封面也用這張） */
  mascot: string;
  /** 等待畫面插圖 */
  waiting: string;
  /** 會動的標誌；null = 用靜態圖 */
  logoVideo: { webm: string; mp4: string; poster: string } | null;
  /** 做好的快速上手 PDF；null = 只提供列印 */
  quickPdf: { zh: string; en: string } | null;
  /** 動態使用說明的網址；null = 這個外觀沒有這一頁，使用說明不顯示入口 */
  motionGuide: string | null;
  /** 只用 Google 登入（說明文字用） */
  googleOnly: boolean;
}
