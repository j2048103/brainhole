<script lang="ts">
  /** 舞台：講師按「投影分組名單」時，全螢幕顯示每一組與組員。點一下先收起。 */
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room }: { room: RoomClient } = $props();
  const g = $derived(room.session?.groups ?? null);
  let dismissed = $state(0);
  const cols = $derived(g ? Math.min(5, Math.ceil(Math.sqrt(g.names.length * 1.6))) : 1);
  const COLORS = ['#fff1a8', '#ffd7c2', '#d4ecd0', '#cfe3f7', '#f6d3e4', '#e3d9f5'];
</script>

{#if g?.show && g.at !== dismissed}
  <button
    type="button"
    class="no-select fixed inset-0 z-40 flex flex-col gap-[2vh] border-0 bg-bg p-[3vw] text-left text-text"
    onclick={() => (dismissed = g.at)}
    aria-label={t.close}
  >
    <h1 class="m-0 font-display text-[length:var(--fs-stage-title)] leading-tight">{t.groups.stageTitle}</h1>
    <ol
      class="m-0 grid min-h-0 flex-1 list-none gap-[1.6vw] p-0"
      style="grid-template-columns: repeat({cols}, minmax(0, 1fr)); grid-auto-rows: 1fr"
    >
      {#each g.names as name, i (i)}
        <li
          class="note flex min-h-0 flex-col overflow-hidden p-[1.4vw]"
          style="background:{COLORS[i % COLORS.length]}; --r:{(i % 3) - 1}deg"
        >
          <div class="flex items-baseline justify-between gap-2">
            <b class="font-display text-[clamp(22px,2.6vw,56px)] leading-tight">{name}</b>
            <span class="text-[clamp(14px,1.3vw,28px)] opacity-70">{t.groups.people(g.sizes[i] ?? 0)}</span>
          </div>
          <p class="m-0 mt-[1vh] text-[clamp(16px,1.6vw,34px)] leading-snug break-words">
            {(g.members?.[i] ?? []).join(t.misc.listSep)}
          </p>
        </li>
      {/each}
    </ol>
  </button>
{/if}

<style>
  /* 便利貼色票是 Winnie 允許寫死的顏色；文字固定深色才看得清楚 */
  .note {
    color: #2b2b2b;
    border-radius: 6px;
    box-shadow: 0 6px 14px rgb(0 0 0 / 0.12);
    transform: rotate(var(--r));
  }
</style>
