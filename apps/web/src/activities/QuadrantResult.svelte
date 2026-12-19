<script lang="ts">
  /** 象限矩陣結果：散佈圖與平均位置。 */
  import type { ActivityInfo, QuadAgg, QuadrantConfig } from '@irs/shared';
  import { t } from '../lib/strings';
  import QuadPlane from './QuadPlane.svelte';

  let {
    act,
    agg,
    big = false,
    mine,
  }: { act: ActivityInfo; agg: QuadAgg | null; big?: boolean; mine?: [number, number] } = $props();
  const cfg = $derived(act.config as QuadrantConfig);
</script>

<!-- 投影：說明放在右邊，矩陣才能用滿整個高度 -->
<div
  class="flex gap-3 {big
    ? 'flex-row items-end justify-center gap-[2em] text-[length:var(--fs-stage-body)]'
    : 'flex-col'}"
>
  <QuadPlane {cfg} {big}>
    {#snippet children(W: number)}
      {#each agg?.pts ?? [] as p, i (i)}
        <circle cx={p[0] * W} cy={(1 - p[1]) * 100} r="2.2" style:fill="var(--c-primary)" opacity="0.55" />
      {/each}
      {#if mine}
        <circle
          cx={mine[0] * W}
          cy={(1 - mine[1]) * 100}
          r="3"
          fill="none"
          style:stroke="var(--c-text)"
          stroke-width="1"
        />
      {/if}
      {#if agg?.mean}
        {@const m = agg.mean}
        <g transform="translate({m[0] * W} {(1 - m[1]) * 100})">
          <circle r="4.5" style:fill="var(--c-series-2)" style:stroke="var(--c-surface)" stroke-width="1.2" />
          <path d="M-2 0h4M0 -2v4" style:stroke="var(--c-surface)" stroke-width="1" />
        </g>
      {/if}
    {/snippet}
  </QuadPlane>
  <p class="m-0 flex flex-wrap gap-x-4 text-muted {big ? 'shrink-0 flex-col pb-[1.5em]' : ''}">
    <span>{agg?.n ?? 0} {t.quadrant.n}</span>
    <span
      ><span class="inline-block h-[0.6em] w-[0.6em] rounded-full bg-[var(--c-series-2)]"></span>
      {t.quadrant.mean}</span
    >
    {#if mine}<span>◯ {t.quadrant.you}</span>{/if}
  </p>
</div>
