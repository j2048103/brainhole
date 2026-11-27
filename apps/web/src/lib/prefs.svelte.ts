/** 使用者在自己裝置上的外觀設定（主題、深淺色、字體大小）。 */
export const THEMES = [
  { id: 'blue', name: '靈藍', color: '#2f6fde' },
  { id: 'olive', name: '橄欖綠', color: '#4f7a28' },
  { id: 'coral', name: '珊瑚紅', color: '#d1453b' },
  { id: 'amber', name: '琥珀', color: '#b45f06' },
  { id: 'violet', name: '紫羅蘭', color: '#7448c9' },
  { id: 'teal', name: '海洋青', color: '#0f7c86' },
  { id: 'corn', name: '玉米黃', color: '#f2c230' },
  { id: 'graphite', name: '石墨灰', color: '#46505c' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];
export type Mode = 'system' | 'light' | 'dark';
export type Size = 'standard' | 'large' | 'xlarge';

const KEY = 'irs.prefs';

function read(): { theme: ThemeId; mode: Mode; size: Size } {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { theme: p.theme || 'blue', mode: p.mode || 'system', size: p.size || 'standard' };
  } catch {
    return { theme: 'blue', mode: 'system', size: 'standard' };
  }
}

class Prefs {
  theme = $state<ThemeId>('blue');
  mode = $state<Mode>('system');
  size = $state<Size>('standard');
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
  apply() {
    const d = document.documentElement;
    d.dataset.theme = this.theme;
    if (this.mode === 'system') delete d.dataset.mode;
    else d.dataset.mode = this.mode;
    d.dataset.size = this.size;
  }
}

export const prefs = new Prefs();
