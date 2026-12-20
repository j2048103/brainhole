<script lang="ts">
  /**
   * 舞台：大計時器。講師選「全螢幕」就放大在中間，否則縮在講師選的角落（大小也可選）。
   * 畫面樣式（圓環、沙漏、方塊消除、彈珠瀑布、夜光城市、翻牌）由講師在計時器設定裡挑。
   */
  import type { RoomClient } from '../room.svelte';
  import TimerVisual, { ASPECT } from './timer/TimerVisual.svelte';
  import TimerSound from './timer/TimerSound.svelte';

  let { room, chime = true }: { room: RoomClient; chime?: boolean } = $props();
  const timer = $derived(room.session?.timer ?? null);
  const look = $derived(room.session?.timerLook ?? null);
  const act = $derived(room.activity);
  // 流程說明頁自己會顯示倒數（舞台頁把視覺化倒數傳進去）
  const seg = $derived(act?.type === 'segment' && room.session?.current === act.id);
  const style = $derived(look?.style ?? 'ring');
  const WIDTH = { s: 'clamp(200px,17vw,360px)', m: 'clamp(260px,25vw,520px)', l: 'clamp(320px,36vw,760px)' };
  const POS = {
    br: 'right:2vw;bottom:7vh',
    bl: 'left:2vw;bottom:7vh',
    tr: 'right:2vw;top:3vh',
    tl: 'left:2vw;top:3vh',
  };
</script>

{#if chime}<TimerSound {room} />{/if}

{#if timer && !seg}
  {#if timer.big}
    <div class="no-select fixed inset-0 z-30 flex flex-col items-center bg-bg p-[3vw]">
      {#if timer.label}
        <div class="mb-[2vh] text-center text-[length:var(--fs-stage-body)] font-semibold text-muted">
          {timer.label}
        </div>
      {/if}
      <div class="min-h-0 w-full flex-1"><TimerVisual {timer} {style} party={chime} /></div>
    </div>
  {:else}
    <div
      class="no-select card fixed z-[45] flex flex-col gap-[0.6vh] rounded-[var(--radius-lg)] border-2 border-border bg-surface p-[1vw] shadow-xl"
      style="{POS[look?.corner ?? 'br']};width:{WIDTH[look?.size ?? 'm']}"
    >
      {#if timer.label}
        <div class="truncate text-center text-[length:var(--fs-body)] font-semibold text-muted">
          {timer.label}
        </div>
      {/if}
      <div class="w-full" style="aspect-ratio:{ASPECT[style]}">
        <TimerVisual {timer} {style} party={chime} />
      </div>
    </div>
  {/if}
{/if}
