<script lang="ts">
  /** 作品牆：縮圖格子＋說明＋星星。學員互評、講師隱藏／刪除／放大投影，舞台放大顯示。 */
  import type { ActivityInfo, GalleryConfig, TextItem } from '@irs/shared';
  import Dialog from '../lib/ui/Dialog.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';

  let {
    act,
    room,
    role,
    big = false,
  }: {
    act: ActivityInfo;
    room: RoomClient;
    role: 'host' | 'participant' | 'stage';
    big?: boolean;
  } = $props();
  const cfg = $derived(act.config as GalleryConfig);
  let sort = $state<'new' | 'top'>('new');
  const items = $derived(
    [...room.textItems].sort((a, b) =>
      sort === 'top' && !big ? (b.stars ?? 0) - (a.stars ?? 0) || b.at - a.at : b.at - a.at,
    ),
  );
  const spotId = $derived(room.session?.spot?.aid === act.id ? room.session.spot.id : null);
  const canRate = $derived(role === 'participant' && cfg.rate && act.status === 'open');
  let view = $state<TextItem | null>(null);
  let viewing = $state(false);
  let note = $state('');

  async function run(p: ReturnType<RoomClient['send']>) {
    note = '';
    const a = await p;
    if (!a.ok) note = ackMessage(a);
  }
  const rate = (it: TextItem, v: number) => run(room.send({ t: 'rate', aid: act.id, id: it.id, v }));
  const show = (it: TextItem) => ((view = it), (viewing = true));
</script>

{#if !big && items.length > 1}
  <div class="mb-1 flex gap-2" role="radiogroup" aria-label="排序">
    {#each [['new', t.gallery.sortNew], ['top', t.gallery.sortTop]] as const as [k, label] (k)}
      <button
        type="button"
        role="radio"
        aria-checked={sort === k}
        class="chip min-h-10 rounded-full px-4 font-semibold {sort === k
          ? 'bg-primary text-on-primary'
          : 'bg-surface-2 text-text'}"
        onclick={() => (sort = k)}>{label}</button
      >
    {/each}
  </div>
{/if}
{#if note}<p class="m-0 mb-2 text-[length:var(--fs-small)] text-danger" role="alert">⚠ {note}</p>{/if}

{#if !items.length}
  <p class="py-8 text-center text-muted">{t.gallery.empty}</p>
{:else}
  <ul
    class="m-0 grid list-none gap-3 p-0 {big
      ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-5'
      : role === 'host'
        ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))]'
        : 'grid-cols-2'}"
  >
    {#each items as it (it.id)}
      <li
        class="photo flex flex-col overflow-hidden rounded-xl border bg-surface {it.id === spotId
          ? 'border-primary ring-4 ring-primary/30'
          : 'border-border'} {it.hidden ? 'opacity-50' : ''}"
      >
        <button
          type="button"
          class="block aspect-[4/3] w-full overflow-hidden bg-surface-2 p-0"
          disabled={role === 'stage'}
          aria-label={it.text || t.type.gallery}
          onclick={() => show(it)}
        >
          <img
            src={it.thumb}
            alt={it.text}
            loading="lazy"
            decoding="async"
            draggable="false"
            class="block h-full w-full object-cover"
          />
        </button>
        <div class="flex flex-1 flex-col gap-1 p-2.5 {big ? 'text-[length:var(--fs-h3)]' : ''}">
          {#if it.text}<p class="m-0 leading-snug font-semibold break-words">{it.text}</p>{/if}
          <p class="m-0 flex flex-wrap items-center gap-x-2 text-[length:var(--fs-small)] text-muted">
            {#if it.own}<span class="font-bold text-primary-ink">{t.gallery.yours}</span>{/if}
            {#if it.name}<span>{it.name}</span>{/if}
            {#if cfg.rate}<span class="font-semibold text-text tabular-nums"
                >{t.gallery.stars(it.stars ?? 0, it.votes ?? 0)}</span
              >{/if}
            {#if it.hidden}<span class="text-warn">{t.gallery.hidden}</span>{/if}
          </p>
          {#if canRate && !it.own}
            <div class="stars grid max-w-56 grid-cols-5" role="group" aria-label={t.gallery.rate}>
              {#each [1, 2, 3, 4, 5] as v (v)}
                <button
                  type="button"
                  class="grid h-10 min-w-0 place-items-center text-[24px] leading-none {(it.mystar ?? 0) >= v
                    ? 'text-highlight'
                    : 'text-border'}"
                  aria-label={t.gallery.rateIt(v)}
                  aria-pressed={it.mystar === v}
                  onclick={() => rate(it, v)}>★</button
                >
              {/each}
            </div>
          {/if}
          {#if role === 'participant' && it.own && act.status === 'open' && act.common.allowEdit}
            <button
              type="button"
              class="self-start text-[length:var(--fs-small)] font-semibold text-danger underline"
              onclick={() => run(room.send({ t: 'remove', aid: act.id, id: it.id }))}
              >{t.gallery.remove}</button
            >
          {/if}
          {#if role === 'host'}
            <div class="mt-1 flex flex-wrap gap-1.5 text-[length:var(--fs-small)]">
              <button
                type="button"
                class="chip min-h-9 rounded-full px-3 font-semibold {it.id === spotId
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-2 text-text'}"
                onclick={() =>
                  run(
                    room.send({
                      t: 'host.session',
                      patch: { spot: it.id === spotId ? null : { aid: act.id, id: it.id } },
                    }),
                  )}><Icon name="present" /> {it.id === spotId ? t.gallery.unspot : t.gallery.spot}</button
              >
              <button
                type="button"
                class="chip min-h-9 rounded-full bg-surface-2 px-3 font-semibold text-text"
                onclick={() =>
                  run(room.send({ t: 'host.moderate', aid: act.id, id: it.id, hidden: !it.hidden }))}
                ><Icon name="eyeoff" /> {it.hidden ? t.gallery.show : t.gallery.hide}</button
              >
              <button
                type="button"
                class="chip min-h-9 rounded-full bg-surface-2 px-3 font-semibold text-danger"
                onclick={() => run(room.send({ t: 'host.moderate', aid: act.id, id: it.id, remove: true }))}
                ><Icon name="x" /> {t.gallery.remove}</button
              >
            </div>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

{#if role !== 'stage'}
  <Dialog bind:open={viewing} title={view?.text || t.type.gallery} wide>
    {#if view}
      <img
        src={view.img}
        alt={view.text}
        draggable="false"
        class="mx-auto block max-h-[70dvh] w-auto max-w-full rounded-lg object-contain"
      />
      {#if view.name}<p class="mt-2 mb-0 text-center text-muted">{view.name}</p>{/if}
    {/if}
  </Dialog>
{/if}

<style>
  .photo img {
    -webkit-touch-callout: none;
  }
</style>
