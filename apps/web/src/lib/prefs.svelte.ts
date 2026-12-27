import { site } from './site';

/** 使用者在自己裝置上的外觀設定（主題、深淺色、字體大小）。場次主題色由講師設定，進房間時覆蓋。 */
export const THEMES = [
  { id: 'coral', name: '番茄紅', color: '#bd432c' },
  { id: 'blue', name: '墨水藍', color: '#2f63a3' },
  { id: 'olive', name: '苔蘚綠', color: '#4d7a3a' },
  { id: 'amber', name: '焦糖', color: '#a85a12' },
  { id: 'violet', name: '葡萄紫', color: '#74509e' },
  { id: 'teal', name: '湖水青', color: '#1f7372' },
  { id: 'corn', name: '向日葵', color: '#f0b429' },
  { id: 'graphite', name: '鉛筆灰', color: '#4a4f57' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];
export type Mode = 'system' | 'light' | 'dark';
export type Size = 'standard' | 'large' | 'xlarge';

const KEY = 'irs.prefs';
/** 這個網站的預設主題（安裝時選的） */
export const DEFAULT_THEME: ThemeId = THEMES.find((x) => x.id === site.theme)?.id ?? 'coral';

function read(): { theme: ThemeId; mode: Mode; size: Size } {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { theme: p.theme || DEFAULT_THEME, mode: p.mode || 'system', size: p.size || 'standard' };
  } catch {
    return { theme: DEFAULT_THEME, mode: 'system', size: 'standard' };
  }
}

class Prefs {
  theme = $state<ThemeId>(DEFAULT_THEME);
  mode = $state<Mode>('system');
  size = $state<Size>('standard');
  /** 場次主題色（講師設定，學員與舞台一起套用） */
  sessionTheme = $state<ThemeId | null>(null);
  /** 舞台強制深色 */
  forceMode = $state<Mode | null>(null);
  constructor() {
    Object.assign(this, read());
    this.apply();
  }
  set(p: Partial<{ theme: ThemeId; mode: Mode; size: Size }>) {
    Object.assign(this, p);
    try {
      localStorage.setItem(KEY, JSON.stringify({ theme: this.theme, mode: this.mode, size: this.size }));
    } catch {}
    this.apply();
  }
  useSession(theme: ThemeId | null) {
    this.sessionTheme = theme;
    this.apply();
  }
  force(mode: Mode | null) {
    this.forceMode = mode;
    this.apply();
  }
  apply() {
    const d = document.documentElement;
    d.dataset.theme = this.sessionTheme ?? this.theme;
    const mode = this.forceMode ?? this.mode;
    if (mode === 'system') delete d.dataset.mode;
    else d.dataset.mode = mode;
    d.dataset.size = this.size;
    const meta = document.querySelector('meta[name="theme-color"]');
    const th = THEMES.find((x) => x.id === (this.sessionTheme ?? this.theme));
    if (meta && th) meta.setAttribute('content', th.color);
  }
}

export const prefs = new Prefs();
