<script lang="ts">
  /** 小測驗結果：各選項人數；公布後標出正確答案與答對率（不做排行榜）。 */
  import type { ActivityInfo, QuizAgg, QuizConfig } from '@irs/shared';
  import { t } from '../lib/strings';

  let { act, agg, big = false }: { act: ActivityInfo; agg: QuizAgg | null; big?: boolean } = $props();
  const cfg = $derived(act.config as QuizConfig);
  const counts = $derived(agg?.counts ?? cfg.options.map(() => 0));
  const total = $derived(agg?.voters ?? 0);
  const maxC = $derived(Math.max(1, ...counts));
  const answer = $derived(agg?.answer ?? null);
  const rate = $derived(answer != null && total ? Math.round(((agg?.right ?? 0) / total) * 100) : null);
</script>

<div class="flex flex-col gap-3 {big ? 'text-[length:var(--fs-stage-body)]' : ''}">
  {#if answer != null}
    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <span class="text-[2em] leading-none font-bold text-ok tabular-nums">{rate ?? 0}%</span>
      <span class="font-semibold">{t.quiz.rate}</span>
      <span class="text-muted">({agg?.right ?? 0} / {total})</span>
    </div>
  {/if}
  {#each cfg.options as o, i (i)}
    {@const good = answer === i}
    <div>
      <div class="mb-1 flex items-baseline justify-between gap-3">
        <span class="font-semibold break-words {good ? 'text-ok' : ''}"
          >{good ? '✓ ' : ''}{String.fromCharCode(65 + i)}. {o || t.misc.option(i + 1)}</span
        >
        <b class="shrink-0 tabular-nums">{counts[i] ?? 0}</b>
      </div>
      <div class="h-[1.4em] overflow-hidden rounded-full bg-surface-2">
        <div
          class="bar h-full rounded-full {good ? 'bg-ok' : answer != null ? 'bg-border' : 'bg-primary'}"
          style="width:{((counts[i] ?? 0) / maxC) * 100}%"
        ></div>
      </div>
    </div>
  {/each}
  {#if answer != null && cfg.explain}<p class="m-0 break-words">💡 {cfg.explain}</p>{/if}
  <p class="m-0 text-muted">{total} {t.quiz.voters}</p>
</div>

<style>
  .bar {
    transition: width 0.4s ease;
  }
</style>
