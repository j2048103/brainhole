<script lang="ts">
  /** 流程說明頁（講解、討論、休息）：沒有作答，舞台放大說明與大計時器，學員手機顯示同樣的說明。 */
  import type { ActivityInfo, SegmentConfig } from '@irs/shared';
  import { t } from '../lib/strings';
  import BigTimer from '../lib/live/BigTimer.svelte';
  import type { RoomClient } from '../lib/room.svelte';
  import type { Snippet } from 'svelte';

  let {
    act,
    room,
    big = false,
    timer,
  }: { act: ActivityInfo; room: RoomClient; big?: boolean; timer?: Snippet } = $props();
  const cfg = $derived(act.config as SegmentConfig);
</script>

<div class="flex flex-col items-center gap-[3vh] py-[2vh] text-center">
  <div class={big ? 'text-[clamp(64px,9vw,180px)]' : 'text-6xl'} aria-hidden="true">
    {t.segment.icon[cfg.kind]}
  </div>
  {#if cfg.note && act.title}
    <p
      class="m-0 max-w-[36ch] break-words whitespace-pre-wrap {big
        ? 'text-[clamp(28px,3.4vw,72px)] leading-snug font-semibold'
        : 'text-[length:var(--fs-h2)]'}"
    >
      {cfg.note}
    </p>
  {/if}
  {#if room.session?.timer && room.session.current === act.id && big && timer}
    {@render timer()}
  {:else if room.session?.timer && room.session.current === act.id}
    <BigTimer timer={room.session.timer} size="card" hideLabel={room.session.timer.label === act.title} />
  {:else if !big}
    <p class="m-0 text-muted">
      {room.you?.role === 'host' && act.common?.plan ? t.segment.planHint(act.common.plan) : t.segment.hint}
    </p>
  {/if}
</div>
