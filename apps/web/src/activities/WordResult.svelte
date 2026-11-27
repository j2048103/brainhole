<script lang="ts">
  /** 文字雲：詞頻越高字越大；講師點詞可一鍵隱藏。 */
  import type { ActivityInfo, WordAgg } from '@irs/shared';
  import type { RoomClient } from '../lib/room.svelte';
  import { seriesColor } from '../lib/util';
  import { t } from '../lib/strings';

  let {
    act,
    agg,
    room,
    host = false,
    big = false,
  }: { act: ActivityInfo; agg: WordAgg | null; room?: RoomClient; host?: boolean; big?: boolean } = $props();

  const words = $derived(agg?.words ?? []);
  const maxN = $derived(Math.max(1, ...words.map((w) => w.n)));
  // 最大的放中間，其餘左右交錯
  const ordered = $derived.by(() => {
    const out: (typeof words)[number][] = [];
    words.forEach((w, i) => (i % 2 ? out.push(w) : out.unshift(w)));
    return out;
  });
  const size = (n: number) => {
    const r = Math.sqrt(n / maxN);
    return big ? `calc(var(--fs-stage-body) * ${0.8 + r * 2.6})` : `calc(1rem * ${0.9 + r * 2.1})`;
  };
  function toggle(w: { w: string; hidden?: boolean }) {
    if (!host || !room) return;
    void room.send({ t: 'host.word', aid: act.id, word: w.w, hidden: !w.hidden });
  }
</script>

{#if !words.length}
  <p class="py-8 text-center text-muted">{t.wordcloud.empty}</p>
{:else}
  <div
    class="flex flex-wrap items-center justify-center gap-x-[0.6em] gap-y-1 py-4 leading-tight"
    aria-live="polite"
  >
    {#each ordered as w, i (w.w)}
      {#if host}
        <button
          type="button"
          class="cloud-word cursor-pointer rounded-lg border-0 bg-transparent px-1 font-bold {w.hidden
            ? 'line-through opacity-35'
            : ''}"
          style="font-size:{size(w.n)};color:{seriesColor(i)}"
          title="{w.n} · {w.hidden ? t.host.unhide : t.host.hide}"
          aria-pressed={!!w.hidden}
          onclick={() => toggle(w)}>{w.w}</button
        >
      {:else}
        <span class="cloud-word font-bold" style="font-size:{size(w.n)};color:{seriesColor(i)}">{w.w}</span>
      {/if}
    {/each}
  </div>
  <p class="m-0 text-center text-muted">
    {agg?.people ?? 0}
    {t.stage.responses}{host ? ` · ${t.wordcloud.hideWord}` : ''}
  </p>
{/if}

<style>
  .cloud-word {
    animation: pop 0.35s ease-out;
  }
  @keyframes pop {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
  }
</style>
