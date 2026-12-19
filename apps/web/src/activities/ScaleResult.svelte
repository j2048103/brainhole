<script lang="ts">
  /** 量表結果：每個項目的平均分數與分布。 */
  import type { ActivityInfo, ScaleAgg, ScaleConfig } from '@irs/shared';
  import { t } from '../lib/strings';

  let { act, agg, big = false }: { act: ActivityInfo; agg: ScaleAgg | null; big?: boolean } = $props();
  const cfg = $derived(act.config as ScaleConfig);
</script>

<div class="flex flex-col gap-5 {big ? 'text-[length:var(--fs-stage-body)]' : ''}">
  {#each cfg.items as item, i (i)}
    {@const x = agg?.items[i]}
    {@const maxD = Math.max(1, ...(x?.dist ?? [0]))}
    <div class="grid items-center gap-4 sm:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)]">
      <div class="font-semibold break-words">{item}</div>
      <div class="text-right">
        <span class="text-[1.8em] leading-none font-bold text-primary-ink tabular-nums"
          >{x?.avg?.toFixed(1) ?? '—'}</span
        >
        <span class="text-muted"> / {cfg.max}</span>
      </div>
      <!-- 分布：每個分數一根長條，下方標分數（之前長條容器沒有高度，長條全部變成一條線） -->
      <div class="flex h-[3.6em] gap-[3px]" role="img" aria-label={t.misc.distribution(item)}>
        {#each x?.dist ?? Array(cfg.max).fill(0) as d, k (k)}
          <div class="flex h-full flex-1 flex-col items-center gap-0.5">
            <div class="relative w-full min-h-0 flex-1">
              <div
                class="absolute inset-x-0 bottom-0 rounded-t bg-primary"
                style="height:{(d / maxD) * 100}%;min-height:2px;opacity:{0.35 + (0.65 * (k + 1)) / cfg.max}"
              ></div>
            </div>
            <span class="text-[0.55em] leading-none text-muted tabular-nums">{k + 1}</span>
          </div>
        {/each}
      </div>
    </div>
  {/each}
  <p class="m-0 text-muted">{agg?.n ?? 0} {t.scale.n} · 1 {cfg.minLabel} → {cfg.max} {cfg.maxLabel}</p>
</div>
