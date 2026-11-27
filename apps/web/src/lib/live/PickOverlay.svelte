<script lang="ts">
  /** 舞台：抽籤結果先轉一下再放大顯示名字，8 秒後自動收起（點一下也會收起）。 */
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room }: { room: RoomClient } = $props();
  let show = $state<{ name: string; at: number } | null>(null);
  let rolling = $state(false);
  let seen = 0;

  $effect(() => {
    const p = room.picked;
    if (!p || p.at === seen) return;
    seen = p.at;
    // 只播放剛發生的（重新整理後不要再跳一次）
    if (Date.now() - p.at > 15_000) return;
    show = { name: p.name, at: p.at };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    rolling = !reduce;
    const t1 = setTimeout(() => (rolling = false), reduce ? 0 : 1200);
    const t2 = setTimeout(() => (show = null), 9000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  });
</script>

{#if show}
  <button
    type="button"
    class="fixed inset-0 z-50 grid place-items-center border-0 bg-[var(--c-overlay)] p-[4vw] text-center"
    onclick={() => (show = null)}
    aria-label={t.close}
  >
    <div
      class="rounded-[var(--radius-lg)] bg-surface px-[6vw] py-[5vh] shadow-2xl"
      role="status"
      aria-live="assertive"
    >
      {#if rolling}
        <div class="spin text-[clamp(64px,10vw,200px)]" aria-hidden="true">🎲</div>
        <div class="mt-[2vh] text-[length:var(--fs-stage-body)] text-muted">{t.pick.rolling}</div>
      {:else}
        <div class="text-[length:var(--fs-stage-body)] text-muted">🎯 {t.pick.stage}</div>
        <div
          class="pop mt-[2vh] text-[clamp(56px,9vw,200px)] leading-tight font-bold break-words text-primary-ink"
        >
          {show.name}
        </div>
      {/if}
    </div>
  </button>
{/if}

<style>
  .spin {
    animation: spin 0.4s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .pop {
    animation: pop 0.35s ease-out;
  }
  @keyframes pop {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
  }
</style>
