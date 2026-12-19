<script lang="ts">
  /**
   * 講師：分組。隨機、異質（依答案打散）、同答案同一組；可以補進新加入的人、投影名單、
   * 一鍵建立「每組一頁」的分組白板。分組的規則都在伺服器（RoomDO）。
   */
  import type { GroupBy, PollConfig } from '@irs/shared';
  import { activityHeadline } from '@irs/shared';
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Seg from '../ui/Seg.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import { lang } from '../i18n';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  const g = $derived(room.session?.groups ?? null);
  let n = $state(4);
  let by = $state<GroupBy>('random');
  // 可以依答案分組的題目：單選投票、小測驗（有人作答的）
  const questions = $derived(
    room.agenda.filter(
      (a) => a.count > 0 && (a.type === 'quiz' || (a.type === 'poll' && !(a.config as PollConfig).multi)),
    ),
  );
  let aid = $state<string>('');
  $effect(() => {
    if (!questions.some((q) => q.id === aid)) aid = questions.at(-1)?.id ?? '';
  });
  let err = $state('');
  let note = $state('');
  let busy = $state(false);
  const onlinePids = $derived(new Set(room.people.filter((p) => p.online && !p.blocked).map((p) => p.pid)));
  const assigned = $derived(g ? g.sizes.reduce((a, b) => a + b, 0) : 0);
  const unassigned = $derived(g ? Math.max(0, onlinePids.size - assigned) : 0);

  async function run(msg: Parameters<RoomClient['send']>[0]) {
    busy = true;
    err = '';
    note = '';
    const a = await room.send(msg);
    busy = false;
    if (!a.ok) err = ackMessage(a);
  }
  const make = () =>
    run({
      t: 'host.groups',
      action: 'make',
      by,
      n,
      aid: by === 'random' ? undefined : aid || undefined,
      lang,
    });
  async function makeBoard() {
    if (!g) return;
    await run({
      t: 'host.add',
      type: 'board',
      title: t.groups.boardTitle,
      config: {
        frames: g.names.map((name, i) => ({ id: 'g' + (i + 1), bg: 'grid', label: name })),
        groups: true,
        follow: false,
        mode: 'own',
      },
    });
    if (!err) note = t.groups.boardMade;
  }
</script>

<Dialog bind:open title={t.groups.title} wide>
  <div class="flex flex-col gap-4">
    <p class="m-0 text-muted">{t.groups.intro}</p>
    <div class="grid gap-4 md:grid-cols-[1fr_auto]">
      <div class="flex flex-col gap-2">
        <span class="font-semibold">{t.groups.by}</span>
        <Seg
          label={t.groups.by}
          bind:value={by}
          options={[
            { value: 'random', label: t.groups.random },
            { value: 'mix', label: t.groups.mix },
            { value: 'answer', label: t.groups.answer },
          ]}
        />
        {#if by !== 'random'}
          {#if questions.length}
            <label class="flex flex-col gap-1">
              <span class="font-semibold">{t.groups.from}</span>
              <select
                class="min-h-11 rounded-lg border-2 border-border bg-surface px-2 text-text"
                bind:value={aid}
              >
                {#each questions as q (q.id)}<option value={q.id}
                    >{activityHeadline(q) || t.type[q.type]}（{q.count}）</option
                  >{/each}
              </select>
            </label>
          {:else}
            <p class="m-0 text-warn">{t.groups.noQuestion}</p>
          {/if}
        {/if}
      </div>
      {#if by !== 'answer'}
        <div class="w-48"><NumberField label={t.groups.count} min={2} max={20} bind:value={n} /></div>
      {/if}
    </div>
    <div class="flex flex-wrap gap-2">
      <Button size="lg" disabled={busy || (by !== 'random' && !aid)} onclick={make}
        ><Icon name="users" /> {g ? t.groups.remake : t.groups.make}</Button
      >
      {#if g}
        <Button
          variant={g.show ? 'primary' : 'secondary'}
          size="lg"
          onclick={() => run({ t: 'host.session', patch: { showGroups: !g.show } })}
          ><Icon name="present" /> {g.show ? t.groups.hide : t.groups.show}</Button
        >
        <Button variant="secondary" size="lg" disabled={busy} onclick={makeBoard}
          ><Icon name="board" /> {t.groups.board}</Button
        >
      {/if}
    </div>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
    {#if note}<p class="m-0 font-semibold text-ok" role="status">{note}</p>{/if}
    {#if g}
      {#if unassigned}
        <div class="flex flex-wrap items-center gap-2 rounded-xl bg-warn-soft p-3 text-warn">
          <span class="font-semibold">{t.groups.unassigned(unassigned)}</span>
          <Button
            variant="secondary"
            onclick={() => run({ t: 'host.groups', action: 'fill', by: 'random', n: 4 })}
            >{t.groups.fill}</Button
          >
        </div>
      {/if}
      <ol class="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {#each g.names as name, i (i)}
          <li class="card rounded-[var(--radius)] border-2 border-border bg-surface p-3">
            <div class="flex items-baseline justify-between gap-2">
              <b class="font-display text-[length:var(--fs-h2)]">{name}</b>
              <span class="text-[length:var(--fs-small)] text-muted">{t.groups.people(g.sizes[i] ?? 0)}</span>
            </div>
            <p class="m-0 mt-1 text-[length:var(--fs-small)] break-words">
              {(g.members?.[i] ?? []).join(t.misc.listSep)}
            </p>
          </li>
        {/each}
      </ol>
      <div>
        <Button variant="ghost" onclick={() => run({ t: 'host.groups', action: 'clear', by: 'random', n: 4 })}
          >{t.groups.clear}</Button
        >
      </div>
    {/if}
  </div>
</Dialog>
