<script lang="ts">
  /** 舞台：大計時器。講師選「全螢幕」或還沒開始活動時放大在中間，否則縮在右下角。 */
  import type { RoomClient } from '../room.svelte';
  import BigTimer from './BigTimer.svelte';

  let { room, chime = true }: { room: RoomClient; chime?: boolean } = $props();
  const timer = $derived(room.session?.timer ?? null);
  const act = $derived(room.activity);
  // 流程說明頁自己會顯示計時器
  const hide = $derived(act?.type === 'segment');
</script>

{#if timer && !hide}
  {#if timer.big}
    <div class="no-select fixed inset-0 z-30 grid place-items-center bg-bg p-[4vw]">
      <BigTimer {timer} size="stage" {chime} />
    </div>
  {:else}
    <div
      class="no-select card fixed right-[2vw] bottom-[7vh] z-30 w-[clamp(260px,24vw,520px)] rounded-[var(--radius-lg)] border-2 border-border bg-surface p-[1.2vw] shadow-xl"
    >
      <div class="mini"><BigTimer {timer} size="card" {chime} /></div>
    </div>
  {/if}
{/if}

<style>
  .mini :global(.digits) {
    font-size: clamp(48px, 6vw, 128px) !important;
  }
</style>
