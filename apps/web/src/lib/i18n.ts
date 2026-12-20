/**
 * 介面語言（規格第 10、12 節：英文版預留）。預設中文；網址加 ?lang=en 或在加入頁切換會記住。
 * 英文字串放在另一個檔，只有選英文才下載，中文使用者的載入量不變。
 */
import { t } from './strings';

export type Lang = 'zh' | 'en';
const KEY = 'irs.lang';

function detect(): Lang {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'zh') {
      localStorage.setItem(KEY, q);
      return q;
    }
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

export const lang: Lang = detect();
/** 日期時間的地區格式 */
export const locale = lang === 'en' ? 'en-US' : 'zh-TW';

export function assign(target: Record<string, unknown>, src: Record<string, unknown>) {
  for (const [k, v] of Object.entries(src)) {
    const cur = target[k];
    // 陣列整個換掉（例如題型範本），物件才逐項合併
    if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object')
      assign(cur as Record<string, unknown>, v as Record<string, unknown>);
    else if (v !== undefined) target[k] = v;
  }
}

/** 在畫面掛上之前呼叫：選了英文就把英文字串蓋上去 */
export async function applyLang() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';
  if (lang !== 'en') return;
  const { en } = await import('./strings.en');
  assign(t as unknown as Record<string, unknown>, en as Record<string, unknown>);
}

/** 講師端頁面載入前呼叫：補上講師、投影、報告用的字（中文一定載入；選英文再蓋上英文） */
let hostReady: Promise<void> | null = null;
export function applyHostLang(): Promise<void> {
  return (hostReady ??= (async () => {
    const T = t as unknown as Record<string, unknown>;
    const { tHost } = await import('../routes/strings.zh.host');
    assign(T, tHost as Record<string, unknown>);
    if (lang !== 'en') return;
    const [{ en }, { enHost }] = await Promise.all([
      import('./strings.en'),
      import('../routes/strings.en.host'),
    ]);
    assign(T, en as Record<string, unknown>);
    assign(T, enHost as Record<string, unknown>);
  })());
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  // 網址有 #（例如說明頁點過目錄 /help#bigqr）時，location.replace 同一個網址只會捲動、不會重新載入，
  // 按了像沒反應（Winnie 回報）。改成先換網址再 reload，一定會重新載入。
  history.replaceState(history.state, '', u);
  location.reload();
}
