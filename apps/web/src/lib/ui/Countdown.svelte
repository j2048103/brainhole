<script lang="ts">
  /** 限時倒數（依伺服器給的截止時間）。 */
  import { onDestroy } from 'svelte';
  import { t } from '../strings';
  let { until, big = false }: { until: number | null; big?: boolean } = $props();
  let now = $state(Date.now());
  const iv = setInterval(() => (now = Date.now()), 250);
  onDestroy(() => clearInterval(iv));
  const left = $derived(until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0);
  const mm = $derived(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
</script>

{#if until && left > 0}
  <span
    class="chip inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold tabular-nums {left <= 10
      ? 'bg-danger-soft text-danger'
      : 'bg-warn-soft text-warn'} {big ? 'text-[length:var(--fs-stage-body)]' : ''}"
    aria-label="{t.room.timeLeft} {t.misc.seconds(left)}"
  >
    ⏱ {mm}
  </span>
{/if}
