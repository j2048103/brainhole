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

function assign(target: Record<string, unknown>, src: Record<string, unknown>) {
  for (const [k, v] of Object.entries(src)) {
    const cur = target[k];
    if (v && typeof v === 'object' && cur && typeof cur === 'object')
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

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  location.replace(u.toString());
}
