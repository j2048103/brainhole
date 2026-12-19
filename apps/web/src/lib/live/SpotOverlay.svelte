<script lang="ts">
  /** 舞台：講師按「投影這題」時，把那則提問放大蓋在畫面上；講師收起或點一下就消失。 */
  import Icon from '../ui/Icon.svelte';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import { hostOf } from '../util';

  let { room }: { room: RoomClient } = $props();
  const spot = $derived(room.session?.spot ?? null);
  let dismissed = $state(0);
  // 作品牆只有連結的作品：放大成 QR 碼讓學員掃（QR 產生器用到才載入）
  let qr = $state<((s: string) => string) | null>(null);
  $effect(() => {
    if (spot?.url && !qr) void import('../qr').then((m) => (qr = m.qrSvg));
  });
</script>

{#if spot && spot.at !== dismissed}
  <button
    type="button"
    class="no-select fixed inset-0 z-40 grid place-items-center border-0 bg-[var(--c-overlay)] p-[4vw] text-left"
    onclick={() => (dismissed = spot.at)}
    aria-label={t.close}
  >
    <div
      class="spot card relative w-[min(92vw,1400px)] rounded-[var(--radius-lg)] border-2 border-border bg-surface {spot.img ||
      spot.url
        ? 'px-[2vw] py-[3vh]'
        : 'px-[5vw] py-[6vh]'} shadow-2xl"
      role="status"
      aria-live="polite"
    >
      <span class="tape" aria-hidden="true"></span>
      {#if spot.img}
        <img
          src={spot.img}
          alt={spot.text}
          draggable="false"
          class="mx-auto block max-h-[62vh] w-auto max-w-full rounded-lg object-contain"
        />
        {#if spot.text || spot.name}
          <p class="m-0 mt-[2vh] text-center text-[clamp(24px,2.6vw,56px)] leading-snug font-bold text-text">
            {spot.text}{#if spot.name}<span class="ml-3 font-normal text-muted">— {spot.name}</span>{/if}
          </p>
        {/if}
        {#if spot.url}
          <p class="m-0 mt-[1vh] text-center text-[clamp(18px,1.8vw,36px)] font-semibold text-primary-ink">
            🔗 {hostOf(spot.url)}
          </p>
        {/if}
      {:else if spot.url}
        <div class="flex flex-col items-center gap-[2vh]">
          {#if qr}<div class="bigqr bg-white">{@html qr(spot.url)}</div>{/if}
          <p class="m-0 text-[clamp(22px,2.2vw,44px)] font-semibold text-primary-ink">
            🔗 {hostOf(spot.url)}・{t.gallery.scan}
          </p>
          {#if spot.text || spot.name}
            <p class="m-0 text-center text-[clamp(28px,3vw,64px)] leading-snug font-bold text-text">
              {spot.text}{#if spot.name}<span class="ml-3 font-normal text-muted">— {spot.name}</span>{/if}
            </p>
          {/if}
        </div>
      {:else}
        <div class="flex items-center gap-3 text-[length:var(--fs-stage-body)] font-semibold text-muted">
          <Icon name="qa" />
          {t.wall.stageLabel}
        </div>
        <p
          class="m-0 mt-[2vh] font-display text-[clamp(36px,5.2vw,112px)] leading-snug font-bold break-words whitespace-pre-wrap text-text"
        >
          {spot.text}
        </p>
        {#if spot.likes}
          <div class="mt-[3vh] text-[length:var(--fs-stage-body)] font-bold text-primary-ink">
            ▲ {spot.likes}
            {t.qa.upvote}
          </div>
        {/if}
      {/if}
    </div>
  </button>
{/if}

<style>
  .bigqr {
    width: min(48vh, 520px);
    padding: 10px;
    border-radius: var(--radius);
  }
  .bigqr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  .spot {
    animation: rise 0.35s ease-out;
  }
  .tape {
    position: absolute;
    top: -14px;
    left: 50%;
    width: 160px;
    height: 34px;
    transform: translateX(-50%) rotate(-2deg);
    background: color-mix(in oklab, var(--c-primary) 30%, transparent);
  }
  @keyframes rise {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spot {
      animation: none;
    }
  }
</style>
