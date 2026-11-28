<script lang="ts">
  /**
   * 講師：提問牆。開啟後學員隨時都能提問（不管現在進行哪個活動）；
   * 這裡看所有問題、依票數排序、核准、標記已回答、投影單一題或整面牆。
   */
  import type { QaConfig } from '@irs/shared';
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import TextList from '../../activities/TextList.svelte';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  const wall = $derived(room.wall);
  const cfg = $derived(wall ? (wall.config as QaConfig) : null);
  const list = $derived(room.wallList);
  const pending = $derived(cfg?.moderate ? list.filter((x) => x.hidden).length : 0);
  const todo = $derived(list.filter((x) => !x.hidden && !x.answered).length);
  let err = $state('');
  let busy = $state(false);

  async function start() {
    busy = true;
    err = '';
    // 已經有 QA 活動就沿用最後一個，沒有就新增一個
    const qa = room.agenda.filter((a) => a.type === 'qa').at(-1);
    let id = qa?.id;
    if (!id) {
      const a = await room.send({
        t: 'host.add',
        type: 'qa',
        title: t.wall.defaultTitle,
        config: { prompt: t.wall.defaultPrompt, perPerson: 5, anonymous: true, moderate: false },
      });
      if (!a.ok) return ((busy = false), (err = ackMessage(a)));
      id = a.id;
    }
    const b = await room.send({ t: 'host.session', patch: { wall: id! } });
    busy = false;
    if (!b.ok) err = ackMessage(b);
  }
  const setCfg = (patch: Partial<QaConfig>) =>
    wall && room.send({ t: 'host.update', aid: wall.id, config: patch });
</script>

<Dialog bind:open title={t.wall.title} wide>
  {#if !wall}
    <div class="flex flex-col items-start gap-3">
      <p class="m-0">{t.wall.intro}</p>
      <Button size="lg" disabled={busy} onclick={start}><Icon name="qa" /> {t.wall.start}</Button>
      {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
    </div>
  {:else}
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2 text-[length:var(--fs-small)] font-semibold">
        <span class="chip rounded-full bg-surface-2 px-3 py-1">{t.wall.total(list.length)}</span>
        <span class="chip rounded-full bg-primary-soft px-3 py-1 text-on-primary-soft"
          >{t.wall.unanswered(todo)}</span
        >
        {#if pending}<span class="chip rounded-full bg-warn-soft px-3 py-1 text-warn"
            >{t.wall.pendingN(pending)}</span
          >{/if}
        <span class="flex-1"></span>
        {#if room.session?.current !== wall.id}
          <Button variant="secondary" onclick={() => room.send({ t: 'host.current', aid: wall.id })}
            ><Icon name="present" /> {t.wall.present}</Button
          >
        {/if}
        <Button variant="ghost" onclick={() => room.send({ t: 'host.session', patch: { wall: null } })}
          >{t.wall.stop}</Button
        >
      </div>
      <div class="flex flex-col">
        <Toggle
          label={t.qa.anonymous}
          checked={cfg?.anonymous === true}
          onchange={(v) => setCfg({ anonymous: v })}
        />
        <Toggle
          label={t.qa.moderate}
          checked={cfg?.moderate === true}
          onchange={(v) => setCfg({ moderate: v })}
        />
      </div>
      <TextList act={wall} {room} role="host" source={list} />
    </div>
  {/if}
</Dialog>
