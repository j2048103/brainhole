<script lang="ts">
  /**
   * 講師：常駐在上方的節奏提示。只算在線學員、10 分鐘內的回饋；
   * 覺得太快或跟不上的人達兩成（且至少 2 人）就變成警示色。
   */
  import { PULSE, PULSE_TTL, type Pulse } from '@irs/shared';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room }: { room: RoomClient } = $props();
  let now = $state(Date.now());
  let note = $state('');
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 15_000);
    return () => clearInterval(id);
  });
  const counts = $derived.by(() => {
    const c: Record<Pulse, number> = { ok: 0, fast: 0, lost: 0 };
    for (const v of room.pulseVotes) if (now - v.at < PULSE_TTL) c[v.v]++;
    return c;
  });
  const total = $derived(counts.ok + counts.fast + counts.lost);
  const bad = $derived(counts.fast + counts.lost);
  const warn = $derived(bad >= 2 && bad / Math.max(1, room.pulseOnline) >= 0.2);
  async function reset() {
    const a = await room.send({ t: 'host.pulseReset' });
    if (a.ok) {
      note = t.pulse.resetDone;
      setTimeout(() => (note = ''), 2000);
    }
  }
</script>

{#if room.session?.pulse}
  <div
    class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-1.5 text-[length:var(--fs-small)] {warn
      ? 'bg-warn-soft text-warn'
      : 'bg-surface-2 text-text'}"
    role="status"
    aria-live="polite"
    aria-label={t.pulse.meter}
  >
    <b>{warn ? '⚠️ ' + t.pulse.warn(bad) : t.pulse.meter}</b>
    {#if total}
      {#each PULSE as v (v)}
        <span class="whitespace-nowrap"
          ><span aria-hidden="true">{t.pulse.icon[v]}</span> {t.pulse[v]} <b>{counts[v]}</b></span
        >
      {/each}
      <span class="text-muted">· {t.pulse.of(total, room.pulseOnline)}</span>
    {:else}
      <span class="text-muted">{t.pulse.none}</span>
    {/if}
    <span class="flex-1"></span>
    {#if note}<span class="font-semibold text-ok">{note}</span>{/if}
    {#if total}
      <button
        type="button"
        class="min-h-9 rounded-lg border border-border bg-surface px-3 font-semibold text-text"
        onclick={reset}>{t.pulse.reset}</button
      >
    {/if}
  </div>
{/if}
