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

<div class="flex flex-col gap-3 {big ? 'text-[length:var(--fs-stage-body)]' : ''}">
  <QuadPlane {cfg} {big}>
    {#each agg?.pts ?? [] as p, i (i)}
      <circle cx={p[0] * 100} cy={(1 - p[1]) * 100} r="2.2" fill="var(--c-primary)" opacity="0.55" />
    {/each}
    {#if mine}
      <circle
        cx={mine[0] * 100}
        cy={(1 - mine[1]) * 100}
        r="3"
        fill="none"
        stroke="var(--c-text)"
        stroke-width="1"
      />
    {/if}
    {#if agg?.mean}
      {@const m = agg.mean}
      <g transform="translate({m[0] * 100} {(1 - m[1]) * 100})">
        <circle r="4.5" fill="var(--c-series-2)" stroke="var(--c-surface)" stroke-width="1.2" />
        <path d="M-2 0h4M0 -2v4" stroke="var(--c-surface)" stroke-width="1" />
      </g>
    {/if}
  </QuadPlane>
  <p class="m-0 flex flex-wrap gap-x-4 text-muted">
    <span>{agg?.n ?? 0} {t.quadrant.n}</span>
    <span
      ><span class="inline-block h-[0.6em] w-[0.6em] rounded-full bg-[var(--c-series-2)]"></span>
      {t.quadrant.mean}</span
    >
    {#if mine}<span>◯ {t.quadrant.you}</span>{/if}
  </p>
</div>
