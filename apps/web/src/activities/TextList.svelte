<script lang="ts">
  /**
   * 開放問答卡的卡片牆、QA 的問題列表（學員、講師、舞台共用）。
   * 學員：按讚／贊同、改刪自己的；講師：隱藏、置頂、標記已回答、刪除。
   */
  import type { ActivityInfo, TextItem } from '@irs/shared';
  import { TEXT_MAX } from '@irs/shared';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Button from '../lib/ui/Button.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import TextArea from '../lib/ui/TextArea.svelte';

  let {
    act,
    room,
    role,
    big = false,
    limit = 0,
    source,
  }: {
    act: ActivityInfo;
    room: RoomClient;
    role: 'host' | 'stage' | 'participant';
    big?: boolean;
    limit?: number;
    /** 提問牆：用另外收到的問題（不是目前活動） */
    source?: TextItem[];
  } = $props();

  const qa = $derived(act.type === 'qa');
  /** 先審後上：藏起來的新問題是「待審核」 */
  const moderated = $derived(qa && (act.config as { moderate?: boolean }).moderate === true);
  const spot = $derived(room.session?.spot ?? null);
  let sort = $state<'top' | 'new'>('top');
  const list = $derived.by(() => {
    const all = (source ?? room.textItems).slice();
    all.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (qa && a.answered !== b.answered) return a.answered ? 1 : -1;
      if (qa && sort === 'top' && a.likes !== b.likes) return b.likes - a.likes;
      return qa ? b.at - a.at : a.at - b.at;
    });
    return limit ? all.filter((x) => !x.answered || !qa).slice(0, limit) : all;
  });
  const canReact = $derived(
    role !== 'stage' && act.status !== 'closed' && (act.status === 'open' || act.status === 'revealed'),
  );
  let editing = $state<string | null>(null);
  let editText = $state('');
  let note = $state('');

  async function react(it: TextItem) {
    const a = await room.send({ t: 'react', aid: act.id, id: it.id, on: !it.liked });
    note = a.ok ? '' : ackMessage(a);
  }
  async function saveEdit(it: TextItem) {
    const a = await room.send({ t: 'edit', aid: act.id, id: it.id, text: editText });
    if (a.ok) editing = null;
    else note = ackMessage(a);
  }
  async function remove(it: TextItem) {
    const a = await room.send({ t: 'remove', aid: act.id, id: it.id });
    note = a.ok ? '' : ackMessage(a);
  }
  const mod = (
    it: TextItem,
    patch: { hidden?: boolean; pinned?: boolean; answered?: boolean; remove?: boolean },
  ) => room.send({ t: 'host.moderate', aid: act.id, id: it.id, ...patch });
</script>

{#if qa && role !== 'stage' && list.length > 1}
  <div class="mb-2 flex gap-2" role="radiogroup" aria-label={t.misc.sort}>
    {#each [['top', t.qa.sortTop], ['new', t.qa.sortNew]] as [k, label] (k)}
      <button
        type="button"
        role="radio"
        aria-checked={sort === k}
        class="chip min-h-10 rounded-full px-4 font-semibold {sort === k
          ? 'bg-primary text-on-primary'
          : 'bg-surface-2 text-text'}"
        onclick={() => (sort = k as 'top' | 'new')}>{label}</button
      >
    {/each}
  </div>
{/if}
{#if note}<p class="m-0 mb-2 text-[length:var(--fs-small)] text-danger" role="alert">⚠ {note}</p>{/if}

{#if !list.length}
  <p class="py-8 text-center text-muted">{qa ? t.qa.empty : t.opentext.empty}</p>
{:else}
  <ul
    class="m-0 list-none p-0 {qa ? 'flex flex-col gap-3' : big ? 'wall-big' : 'wall'} {big
      ? 'text-[length:var(--fs-stage-body)]'
      : ''}"
    aria-live="polite"
  >
    {#each list as it (it.id)}
      <li
        class="card relative mb-3 break-inside-avoid rounded-[var(--radius-lg)] border-2 p-4 shadow-[var(--shadow)] {it.pinned
          ? 'border-primary'
          : 'border-border'} {it.hidden ? 'opacity-50' : ''} {it.answered ? 'opacity-60' : ''} bg-surface"
      >
        {#if it.pinned || it.answered || it.hidden || spot?.id === it.id}
          <div class="mb-1 flex flex-wrap gap-2 text-[length:var(--fs-small)] font-semibold">
            {#if it.pinned}<span class="text-primary-ink">📌 {t.host.pin}</span>{/if}
            {#if it.answered}<span class="text-ok">✓ {t.host.answered}</span>{/if}
            {#if it.hidden}<span class="text-warn"
                >{moderated ? `⏳ ${t.qa.pending}` : `🙈 ${t.host.hidden}`}</span
              >{/if}
            {#if spot?.id === it.id}<span class="text-primary-ink">📣 {t.qa.spotOn}</span>{/if}
          </div>
        {/if}
        {#if editing === it.id}
          <TextArea label={t.edit} srLabel bind:value={editText} maxlength={TEXT_MAX} />
          <div class="mt-2 flex gap-2">
            <Button onclick={() => saveEdit(it)} disabled={!editText.trim()}>{t.save}</Button>
            <Button variant="ghost" onclick={() => (editing = null)}>{t.cancel}</Button>
          </div>
        {:else}
          <p class="m-0 font-semibold break-words whitespace-pre-wrap {big ? 'leading-snug' : ''}">
            {it.text}
          </p>
        {/if}
        <div class="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--fs-small)] text-muted">
          {#if it.name}<span>— {it.name}</span>{/if}
          {#if it.own}<span class="chip rounded-full bg-primary-soft px-2 text-on-primary-soft">{t.you}</span
            >{/if}
          <span class="flex-1"></span>
          {#if canReact}
            <button
              type="button"
              class="chip flex min-h-10 items-center gap-1 rounded-full border-2 px-3 font-semibold {it.liked
                ? 'border-primary bg-primary-soft text-on-primary-soft'
                : 'border-border bg-surface text-text'}"
              aria-pressed={it.liked}
              aria-label="{qa ? t.qa.upvote : t.opentext.like} {it.likes}"
              onclick={() => react(it)}>{qa ? '▲' : '♥'} {it.likes}</button
            >
          {:else if it.likes}
            <span class="font-semibold {big ? 'text-[length:var(--fs-stage-body)]' : ''}"
              >{qa ? '▲' : '♥'} {it.likes}</span
            >
          {/if}
        </div>
        {#if role === 'participant' && it.own && act.status === 'open' && act.common.allowEdit && editing !== it.id}
          <div class="mt-2 flex gap-2">
            <Button variant="ghost" onclick={() => ((editing = it.id), (editText = it.text))}>{t.edit}</Button
            >
            <Button variant="ghost" onclick={() => remove(it)}>{t.delete}</Button>
          </div>
        {/if}
        {#if role === 'host'}
          <div class="mt-2 flex flex-wrap gap-1">
            {#if moderated && it.hidden}
              <Button variant="primary" onclick={() => mod(it, { hidden: false })}>{t.qa.approve}</Button>
            {/if}
            {#if !it.hidden}
              <Button
                variant={spot?.id === it.id ? 'primary' : 'secondary'}
                onclick={() =>
                  room.send({
                    t: 'host.session',
                    patch: { spot: spot?.id === it.id ? null : { aid: act.id, id: it.id } },
                  })}><Icon name="present" /> {spot?.id === it.id ? t.qa.spotOff : t.qa.spot}</Button
              >
            {/if}
            <Button variant="ghost" onclick={() => mod(it, { pinned: !it.pinned })}
              >{it.pinned ? t.host.unpin : t.host.pin}</Button
            >
            {#if qa}
              <Button variant="ghost" onclick={() => mod(it, { answered: !it.answered })}
                >{it.answered ? '↺' : t.host.markAnswered}</Button
              >
            {/if}
            {#if !(moderated && it.hidden)}
              <Button variant="ghost" onclick={() => mod(it, { hidden: !it.hidden })}
                >{it.hidden ? t.host.unhide : t.host.hide}</Button
              >
            {/if}
            <Button variant="ghost" onclick={() => mod(it, { remove: true })}>{t.delete}</Button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .wall {
    columns: 1;
    column-gap: 12px;
  }
  @media (min-width: 640px) {
    .wall {
      columns: 2;
    }
  }
  .wall-big {
    columns: 3 320px;
    column-gap: 20px;
  }
</style>
