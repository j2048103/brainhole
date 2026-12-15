/** 講師首頁「我的場次」的搜尋、篩選、排序（純函式，方便測試）。 */
import type { SessionRow } from '@irs/shared';

export type StatusFilter = 'all' | 'live' | 'ended' | 'archived';
export type SortKey = 'recent' | 'created' | 'title' | 'people';

export const PAGE_SIZE = 10;

/** 比對用：全形轉半形、去空白、不分大小寫 */
export function norm(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

/** 「全部」不含已封存（封存就是收起來的意思），要看封存請點「已封存」 */
export function matchStatus(s: SessionRow, f: StatusFilter): boolean {
  if (f === 'all') return s.status !== 'archived';
  return s.status === f;
}

/** 名稱或加入碼包含關鍵字；多個關鍵字用空白分開，全部都要符合 */
export function matchQuery(s: SessionRow, q: string): boolean {
  const words = q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm(s.title) + ' ' + norm(s.code);
  return words.every((w) => hay.includes(w));
}

const collator = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });

export function sortSessions(list: SessionRow[], key: SortKey): SessionRow[] {
  const out = [...list];
  // 進行中的永遠排前面（講師最常找的是正在上的課），同組內再依選的方式排
  const live = (s: SessionRow) => (s.status === 'live' ? 0 : 1);
  const cmp: Record<SortKey, (a: SessionRow, b: SessionRow) => number> = {
    recent: (a, b) => b.updatedAt - a.updatedAt,
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => collator.compare(a.title, b.title) || b.updatedAt - a.updatedAt,
    people: (a, b) => b.participants - a.participants || b.updatedAt - a.updatedAt,
  };
  out.sort((a, b) => live(a) - live(b) || cmp[key](a, b));
  return out;
}

export function countByStatus(list: SessionRow[]): Record<StatusFilter, number> {
  const c = { all: 0, live: 0, ended: 0, archived: 0 };
  for (const s of list) {
    if (s.status === 'archived') c.archived++;
    else {
      c.all++;
      if (s.status === 'live') c.live++;
      else c.ended++;
    }
  }
  return c;
}

export function filterSessions(list: SessionRow[], f: StatusFilter, q: string, key: SortKey): SessionRow[] {
  return sortSessions(
    list.filter((s) => matchStatus(s, f) && matchQuery(s, q)),
    key,
  );
}
