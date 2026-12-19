<script lang="ts">
  /** 議程：活動列表、切換投影、調整順序、新增活動。 */
  import Icon from '../../lib/ui/Icon.svelte';
  import { activityHeadline, type ActivityType } from '@irs/shared';
  // 英文預設內容另外一個檔：學員手機的程式不會帶到
  import { defaultConfigFor } from '@irs/shared/en';
  import { lang } from '../../lib/i18n';
  import type { RoomClient } from '../../lib/room.svelte';
  import { t, statusTone } from '../../lib/strings';
  import Button from '../../lib/ui/Button.svelte';
  import ActivityPicker from './ActivityPicker.svelte';
  import TypeBadge from '../../lib/ui/TypeBadge.svelte';

  let { room, sel, onselect }: { room: RoomClient; sel: string | null; onselect: (aid: string) => void } =
    $props();
  let adding = $state(false);

  async function add(type: ActivityType) {
    const a = await room.send({
      t: 'host.add',
      type,
      title: '',
      // 英文介面：預設題庫與標籤用英文
      config: lang === 'en' ? defaultConfigFor(type, 'en') : undefined,
      after: sel ?? undefined,
    });
    if (a.ok && a.id) onselect(a.id);
  }
  const move = (aid: string, to: number) => room.send({ t: 'host.move', aid, to });
  const planned = $derived(room.agenda.reduce((s, a) => s + (a.common.plan ?? 0), 0));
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
  {#if planned}<p class="m-0 text-[length:var(--fs-small)] text-muted">⏱ {t.flow.total(planned)}</p>{/if}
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
              <TypeBadge type={a.type} size={28} />
              <span class="min-w-0 flex-1 truncate font-semibold"
                >{activityHeadline(a) || t.type[a.type]}</span
              >
            </span>
            <span class="flex flex-wrap gap-1.5 text-[length:var(--fs-small)]">
              {#if a.type !== 'segment'}
                <span class="chip rounded-full px-2 font-semibold {statusTone[a.status]}"
                  ><Icon name={a.status} /> {t.status[a.status]}</span
                >
              {/if}
              {#if cur}<span class="chip rounded-full bg-primary px-2 font-semibold text-on-primary"
                  ><Icon name="present" /> {t.host.presenting}</span
                >{/if}
              {#if a.type !== 'segment'}<span class="text-muted">{a.count}</span>{/if}
              {#if a.common.plan}<span class="text-muted">⏱ {t.flow.min(a.common.plan)}</span>{/if}
            </span>
          </button>
          <div class="flex flex-col justify-center">
            <button
              type="button"
              class="arrow"
              aria-label={t.host.moveUp}
              disabled={i === 0}
              onclick={() => move(a.id, i - 1)}><Icon name="up" /></button
            >
            <button
              type="button"
              class="arrow"
              aria-label={t.host.moveDown}
              disabled={i === room.agenda.length - 1}
              onclick={() => move(a.id, i + 1)}><Icon name="down" /></button
            >
          </div>
        </div>
      </li>
    {/each}
  </ol>
  <Button variant="primary" block onclick={() => (adding = true)}
    ><Icon name="plus" /> {t.host.addActivity}</Button
  >
  <ActivityPicker bind:open={adding} onpick={add} />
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
