<script lang="ts" module>
  export type TimerState = {
    total: number;
    left: number;
    running: boolean;
    label: string;
    big: boolean;
    at: number;
  };
  export const fmtClock = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  };
</script>

<script lang="ts">
  /**
   * 大計時器的數字。房間送來「還剩幾毫秒」，這裡用自己的時鐘接著倒數（各裝置時鐘不準也沒關係）。
   * size：stage = 投影超大字、card = 卡片裡、chip = 手機上方小標籤。
   * 舞台的視覺化倒數與聲音在 timer/TimerVisual、timer/TimerSound。
   */
  import { t } from '../strings';

  let {
    timer,
    size = 'card',
    hideLabel = false,
  }: { timer: TimerState; size?: 'stage' | 'card' | 'chip'; hideLabel?: boolean } = $props();
  let now = $state(Date.now());
  let base = $state({ at: 0, left: 0, t: 0 });
  $effect(() => {
    // 每收到一次新狀態就重新對時
    base = { at: Date.now(), left: timer.left, t: timer.at };
  });
  $effect(() => {
    if (!timer.running) return;
    const id = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(id);
  });
  const left = $derived(timer.running ? Math.max(0, base.left - (now - base.at)) : timer.left);
  const up = $derived(left <= 0);
  const pct = $derived(timer.total > 0 ? Math.max(0, Math.min(1, left / timer.total)) : 0);
  const warn = $derived(!up && left <= 30_000 && timer.total >= 60_000);
  /** 最後 10 秒：數字每跳一下彈一下 */
  const last10 = $derived(timer.running && !up && left <= 10_000);
</script>

{#if size === 'chip'}
  <span
    class="chip tape inline-flex items-center gap-1.5 font-bold tabular-nums {up
      ? 'text-danger'
      : warn
        ? 'text-warn'
        : 'text-text'}"
    role="timer"
    aria-live="off"
    >⏱ {#if timer.label}<span class="max-w-[10em] truncate font-semibold">{timer.label}</span>{/if}
    {#key last10 ? Math.ceil(left / 1000) : -1}<span class:pop={last10}
        >{up ? t.timer.up : fmtClock(left)}</span
      >{/key}{#if !timer.running && !up}<span class="text-muted"> · {t.timer.paused}</span>{/if}</span
  >
{:else}
  <div class="flex w-full flex-col items-center gap-[1.5vh]" role="timer" aria-live="off">
    {#if timer.label && !hideLabel}
      <div
        class="font-semibold text-muted {size === 'stage'
          ? 'text-[length:var(--fs-stage-body)]'
          : 'text-[length:var(--fs-h2)]'}"
      >
        {timer.label}
      </div>
    {/if}
    <div
      class="digits font-display leading-none font-bold tabular-nums {up
        ? 'up text-danger'
        : warn
          ? 'text-warn'
          : 'text-text'} {size === 'stage'
        ? 'text-[clamp(96px,19vw,420px)]'
        : 'text-[clamp(56px,16vw,120px)]'}"
    >
      {up ? t.timer.up : fmtClock(left)}
    </div>
    <div
      class="h-[clamp(8px,1.2vh,16px)] w-[min(80%,900px)] overflow-hidden rounded-full bg-surface-2"
      aria-hidden="true"
    >
      <div
        class="h-full rounded-full {warn || up ? 'bg-warn' : 'bg-primary'}"
        style="width:{pct * 100}%; transition: width 0.25s linear"
      ></div>
    </div>
    {#if !timer.running && !up}<div class="font-semibold text-muted">{t.timer.paused}</div>{/if}
  </div>
{/if}

<style>
  .up {
    animation: blink 1s ease-in-out infinite;
  }
  .pop {
    display: inline-block;
    animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes pop {
    0% {
      transform: scale(1.35);
    }
    100% {
      transform: scale(1);
    }
  }
  @keyframes blink {
    50% {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .up,
    .pop {
      animation: none;
    }
  }
</style>
