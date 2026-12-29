/**
 * 這個網站的名字、顏色、圖示和頁尾。
 * 寫在 index.html 的 <script id="site">：建置時由 brand/<BRAND>/site.json 填入；
 * 分享版（別人自架）由安裝精靈在上架前填入，所以改名字不必重新建置。
 */
export interface Site {
  name: string;
  en: string;
  theme: string;
  /** 圖示檔名的版本（icon-192-<icon>.png） */
  icon: string;
  /** 使用者自己的標誌圖網址；空字串 = 用品牌資料夾的圖 */
  logo: string;
  footer: { emoji: string; badge: string; link: string; copy: string } | null;
  /** 頁尾最下面的「使用開源專案腦洞製作」小字 */
  credit: boolean;
  /** 首頁「不知道選哪個？」按鈕要打開的比較網站；空字串 = 不顯示（分享版沒有） */
  compare: string;
}

const FALLBACK: Site = {
  name: '腦洞',
  en: 'Brainhole',
  theme: 'coral',
  icon: 'kit',
  logo: '',
  footer: null,
  credit: false,
  compare: '',
};

function read(): Site {
  try {
    return { ...FALLBACK, ...(JSON.parse(document.getElementById('site')!.textContent!) as Partial<Site>) };
  } catch {
    // 單元測試沒有網頁
    return FALLBACK;
  }
}

export const site = read();
/** 頁尾兩行（網頁、PDF 報告、研習證明共用） */
export const footerLab = site.footer ? `${site.footer.emoji} ${site.footer.badge}`.trim() : '';
export const footerCopy = site.footer?.copy ?? '';
export const SOURCE_URL = 'https://github.com/j2048103/brainhole';
