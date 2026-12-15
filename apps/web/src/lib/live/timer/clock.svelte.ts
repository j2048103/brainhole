/**
 * 大計時器的「現在還剩多少」：房間送來剩幾毫秒，各裝置用自己的時鐘接著倒數（時鐘不準也沒關係）。
 * 在元件初始化時呼叫：const c = useClock(() => timer)。
 */
import type { SessionState } from '@irs/shared';

export type TimerState = NonNullable<SessionState['timer']>;

export function useClock(get: () => TimerState) {
  let now = $state(Date.now());
  let base = $state({ at: 0, left: 0 });
  $effect(() => {
    // 每收到一次新狀態就重新對時
    const tm = get();
    base = { at: Date.now(), left: tm.left };
  });
  $effect(() => {
    if (!get().running) return;
    // 每一格畫面更新一次，動畫才會連續滑順（分頁在背景時瀏覽器會自動暫停）
    let raf = 0;
    const step = () => {
      now = Date.now();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });
  const left = $derived(get().running ? Math.max(0, base.left - (now - base.at)) : get().left);
  return {
    get left() {
      return left;
    },
    /** 剩幾秒（無條件進位，畫面上看到的數字） */
    get sec() {
      return Math.ceil(left / 1000);
    },
    get pct() {
      const tot = get().total;
      return tot > 0 ? Math.max(0, Math.min(1, left / tot)) : 0;
    },
    get up() {
      return left <= 0;
    },
    /** 這台裝置是不是親眼看著它數到 0（重新整理時已經是 0 的不算） */
    get sawEnd() {
      return base.left > 0;
    },
  };
}

/** 綠 → 黃 → 紅：剩一半以上綠色、剩兩成以上黃色、再少（或最後 10 秒）紅色 */
export function phase(pct: number, sec: number, up: boolean): 'ok' | 'mid' | 'low' {
  if (up || sec <= 10 || pct <= 0.2) return 'low';
  return pct <= 0.5 ? 'mid' : 'ok';
}
