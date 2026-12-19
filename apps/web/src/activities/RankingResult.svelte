<script lang="ts">
  /** 排序結果：依平均名次由好到差排列（名次越小越前面）。 */
  import type { ActivityInfo, RankAgg, RankingConfig } from '@irs/shared';
  import { seriesColor } from '../lib/util';
  import { t } from '../lib/strings';

  let { act, agg, big = false }: { act: ActivityInfo; agg: RankAgg | null; big?: boolean } = $props();
  const cfg = $derived(act.config as RankingConfig);
  const n = $derived(cfg.options.length);
  const rows = $derived(
    cfg.options
      .map((o, i) => ({ o, i, avg: agg?.avg[i] ?? null, first: agg?.dist[i]?.[0] ?? 0 }))
      .sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99) || a.i - b.i),
  );
  // 長條長度：第 1 名（平均 1）滿格，最後一名（平均 n）最短
  const width = (avg: number | null) => (avg == null ? 0 : ((n - avg + 1) / n) * 100);
</script>

<div class="flex flex-col gap-3 {big ? 'text-[length:var(--fs-stage-body)]' : ''}">
  {#each rows as r, k (r.i)}
    <div class="grid grid-cols-[2.2em_minmax(0,1fr)] items-center gap-3">
      <span class="text-[1.3em] font-bold text-primary-ink tabular-nums">{k + 1}</span>
      <div>
        <div class="mb-1 flex items-baseline justify-between gap-3">
          <span class="font-semibold break-words">{r.o || t.misc.option(r.i + 1)}</span>
          <span class="shrink-0 text-muted tabular-nums"
            >{t.ranking.avg} <b class="text-text">{r.avg?.toFixed(2) ?? '—'}</b></span
          >
        </div>
        <div class="h-[1.2em] overflow-hidden rounded-full bg-surface-2">
          <div
            class="bar h-full rounded-full"
            style="width:{width(r.avg)}%;background:{seriesColor(r.i)}"
          ></div>
        </div>
      </div>
    </div>
  {/each}
  <p class="m-0 text-muted">{agg?.n ?? 0} {t.ranking.n}</p>
</div>

<style>
  .bar {
    transition: width 0.4s ease;
  }
</style>
