<script lang="ts">
  /** 議程：活動列表、切換投影、調整順序、新增活動。 */
  import { ACTIVITY_TYPES, activityHeadline, type ActivityType } from '@irs/shared';
  import type { RoomClient } from '../../lib/room.svelte';
  import { t, statusIcon, statusTone } from '../../lib/strings';
  import Button from '../../lib/ui/Button.svelte';

  let { room, sel, onselect }: { room: RoomClient; sel: string | null; onselect: (aid: string) => void } =
    $props();
  let adding = $state(false);

  async function add(type: ActivityType) {
    adding = false;
    const a = await room.send({ t: 'host.add', type, title: '', after: sel ?? undefined });
    if (a.ok && a.id) onselect(a.id);
  }
  const move = (aid: string, to: number) => room.send({ t: 'host.move', aid, to });
</script>

<div class="flex flex-col gap-2">
  <div class="flex items-center justify-between gap-2">
    <h2>{t.host.agenda}</h2>
    {#if room.session?.current}
      <Button variant="ghost" onclick={() => room.send({ t: 'host.current', aid: null })}
        >{t.host.toWaiting}</Button
      >
    {/if}
  </div>
  {#if !room.agenda.length}<p class="m-0 text-muted">{t.host.noActivities}</p>{/if}
  <ol class="m-0 flex list-none flex-col gap-1.5 p-0">
    {#each room.agenda as a, i (a.id)}
      {@const cur = room.session?.current === a.id}
      <li>
        <div
          class="card flex items-stretch gap-1 rounded-[var(--radius)] border-2 {sel === a.id
            ? 'border-primary bg-primary-soft'
            : 'border-border bg-surface'}"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 flex-col items-start gap-0.5 p-2 text-left text-text"
            onclick={() => onselect(a.id)}
          >
            <span class="flex w-full items-center gap-2">
              <span aria-hidden="true">{t.typeIcon[a.type]}</span>
              <span class="min-w-0 flex-1 truncate font-semibold"
                >{activityHeadline(a) || t.type[a.type]}</span
              >
            </span>
            <span class="flex flex-wrap gap-1.5 text-[length:var(--fs-small)]">
              <span class="chip rounded-full px-2 font-semibold {statusTone[a.status]}"
                >{statusIcon[a.status]} {t.status[a.status]}</span
              >
              {#if cur}<span class="chip rounded-full bg-primary px-2 font-semibold text-on-primary"
                  >📽 {t.host.presenting}</span
                >{/if}
              <span class="text-muted">{a.count}</span>
            </span>
          </button>
          <div class="flex flex-col justify-center">
            <button
              type="button"
              class="arrow"
              aria-label={t.host.moveUp}
              disabled={i === 0}
              onclick={() => move(a.id, i - 1)}>▲</button
            >
            <button
              type="button"
              class="arrow"
              aria-label={t.host.moveDown}
              disabled={i === room.agenda.length - 1}
              onclick={() => move(a.id, i + 1)}>▼</button
            >
          </div>
        </div>
      </li>
    {/each}
  </ol>
  {#if adding}
    <div class="grid grid-cols-2 gap-1.5">
      {#each ACTIVITY_TYPES as ty (ty)}
        <button
          type="button"
          class="card flex flex-col items-start rounded-[var(--radius)] border-2 border-border bg-surface p-2 text-left text-text hover:border-primary"
          onclick={() => add(ty)}
        >
          <span class="font-semibold">{t.typeIcon[ty]} {t.type[ty]}</span>
          <span class="text-[length:var(--fs-small)] text-muted">{t.typeHint[ty]}</span>
        </button>
      {/each}
    </div>
    <Button variant="ghost" onclick={() => (adding = false)}>{t.cancel}</Button>
  {:else}
    <Button variant="secondary" block onclick={() => (adding = true)}>＋ {t.host.addActivity}</Button>
  {/if}
</div>

<style>
  .arrow {
    width: 36px;
    height: 30px;
    border: 0;
    background: transparent;
    color: var(--c-text-muted);
    cursor: pointer;
  }
  .arrow:disabled {
    opacity: 0.25;
  }
</style>
