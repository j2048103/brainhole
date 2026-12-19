<script lang="ts">
  /** 投票結果：長條圖或圓環圖（講師可切換）。 */
  import type { ActivityInfo, PollAgg, PollConfig } from '@irs/shared';
  import { seriesColor } from '../lib/util';
  import { t } from '../lib/strings';

  let { act, agg, big = false }: { act: ActivityInfo; agg: PollAgg | null; big?: boolean } = $props();
  const cfg = $derived(act.config as PollConfig);
  const counts = $derived(agg?.counts ?? cfg.options.map(() => 0));
  const total = $derived(counts.reduce((a, b) => a + b, 0));
  const maxC = $derived(Math.max(1, ...counts));
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  // 圓環圖
  const arcs = $derived.by(() => {
    let acc = 0;
    return counts.map((c, i) => {
      const start = acc / (total || 1);
      acc += c;
      const end = acc / (total || 1);
      return { i, start, end, c };
    });
  });
  function arc(s: number, e: number) {
    if (e - s >= 0.9999) return 'M 50 5 A 45 45 0 1 1 49.99 5 Z';
    const a0 = s * 2 * Math.PI - Math.PI / 2;
    const a1 = e * 2 * Math.PI - Math.PI / 2;
    const large = e - s > 0.5 ? 1 : 0;
    const p = (a: number, r: number) => `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
    return `M ${p(a0, 45)} A 45 45 0 ${large} 1 ${p(a1, 45)} L ${p(a1, 27)} A 27 27 0 ${large} 0 ${p(a0, 27)} Z`;
  }
</script>

<div class="flex flex-col gap-3 {big ? 'text-[length:var(--fs-stage-body)]' : ''}">
  {#if cfg.chart === 'donut'}
    <div class="grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <svg
        viewBox="0 0 100 100"
        class="mx-auto w-full max-w-[min(60vh,420px)]"
        role="img"
        aria-label={cfg.question}
      >
        {#if total === 0}
          <circle cx="50" cy="50" r="36" fill="none" style:stroke="var(--c-surface-2)" stroke-width="18" />
        {/if}
        {#each arcs as a (a.i)}
          {#if a.c > 0}<path d={arc(a.start, a.end)} style:fill={seriesColor(a.i)} />{/if}
        {/each}
        <text x="50" y="54" text-anchor="middle" font-size="12" font-weight="700" style:fill="var(--c-text)"
          >{agg?.voters ?? 0}</text
        >
      </svg>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        {#each cfg.options as o, i (i)}
          <li class="flex items-center gap-3">
            <span class="h-5 w-5 shrink-0 rounded" style="background:{seriesColor(i)}"></span>
            <span class="flex-1 break-words">{o}</span>
            <b class="tabular-nums">{counts[i]}</b><span
              class="min-w-[3.2em] text-right text-muted tabular-nums">{pct(counts[i] ?? 0)}%</span
            >
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    {#each cfg.options as o, i (i)}
      <div>
        <div class="mb-1 flex items-baseline justify-between gap-3">
          <span class="font-semibold break-words">{o}</span>
          <span class="shrink-0 tabular-nums"
            ><b>{counts[i]}</b> <span class="text-muted">· {pct(counts[i] ?? 0)}%</span></span
          >
        </div>
        <div class="h-[1.4em] overflow-hidden rounded-full bg-surface-2">
          <div
            class="bar h-full rounded-full"
            style="width:{((counts[i] ?? 0) / maxC) * 100}%;background:{seriesColor(i)}"
          ></div>
        </div>
      </div>
    {/each}
  {/if}
  <p class="m-0 text-muted">{agg?.voters ?? 0} {t.poll.voters}</p>
</div>

<style>
  .bar {
    transition: width 0.4s ease;
  }
</style>
