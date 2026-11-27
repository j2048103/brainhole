/** 輸入中的草稿存在裝置本機：重新整理不會掉（規格第 9 節）。 */
const key = (k: string) => `irs.draft.${k}`;
export function loadDraft(k: string): string {
  try {
    return localStorage.getItem(key(k)) ?? '';
  } catch {
    return '';
  }
}
export function saveDraft(k: string, v: string) {
  try {
    if (v) localStorage.setItem(key(k), v);
    else localStorage.removeItem(key(k));
  } catch {}
}
