<script lang="ts">
  /** 學員參與畫面（手機直向為起點）：等待區、目前活動的作答畫面、可選的即時結果。 */
  import { onDestroy, untrack } from 'svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import Countdown from '../lib/ui/Countdown.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import { dropToken, loadToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { router } from '../lib/router.svelte';
  import { prefs, type Size } from '../lib/prefs.svelte';
  import { t, statusIcon, statusTone } from '../lib/strings';
  import { ACTIVITY_KIND, activityHeadline } from '@irs/shared';
  import { participants } from '../activities/registry';
  import Result from '../activities/Result.svelte';
  import Board from '../activities/board/Board.svelte';
  import PulseButton from '../lib/live/PulseButton.svelte';
  import PickedNotice from '../lib/live/PickedNotice.svelte';

  let { code: codeProp }: { code: string } = $props();
  const code = untrack(() => codeProp);
  const stored = loadToken('participant', code);
  if (!stored) router.go(`/j/${code}`, true);
  const room = stored ? new RoomClient(async () => stored.token) : null;
  onDestroy(() => {
    room?.close();
    prefs.useSession(null);
  });

  $effect(() => {
    if (room?.session) prefs.useSession(room.session.theme);
  });

  const act = $derived(room?.activity ?? null);
  const Comp = $derived(act ? participants[act.type] : undefined);
  let showLive = $state(localStorage.getItem('irs.showLive') === '1');
  $effect(() => {
    try {
      localStorage.setItem('irs.showLive', showLive ? '1' : '0');
    } catch {}
  });
  const showResults = $derived(
    act && act.type !== 'board' && (act.status === 'revealed' || (showLive && act.status !== 'draft')),
  );
  const sizes: [Size, string][] = [
    ['standard', 'A'],
    ['large', 'A+'],
    ['xlarge', 'A++'],
  ];
  function rejoin() {
    dropToken('participant', code);
    router.go(`/j/${code}`, true);
  }
</script>

{#if room}
  <ConnectionBanner status={room.status} />
  <main
    class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-4 py-4 pb-[max(96px,calc(env(safe-area-inset-bottom)+80px))]"
  >
    <header class="flex items-center justify-between gap-3">
      <Brand size={32} />
      <span
        class="chip rounded-full bg-primary-soft px-3 py-1 text-[length:var(--fs-small)] font-semibold text-on-primary-soft"
        >● {t.online} {room.byRole.participant || room.online}</span
      >
      <span class="flex-1"></span>
      <LangSwitch />
    </header>
    <div class="flex flex-wrap items-center justify-between gap-2 text-[length:var(--fs-small)] text-muted">
      <span class="break-words"
        >{room.session?.title ?? ''} · {t.room.youAre}
        <b class="text-text">{room.you?.name ?? stored?.name}</b></span
      >
      <div class="no-select flex gap-1" role="radiogroup" aria-label={t.room.fontSize}>
        {#each sizes as [s, label] (s)}
          <button
            type="button"
            role="radio"
            aria-checked={prefs.size === s}
            aria-label="{t.room.fontSize} {label}"
            class="min-h-9 min-w-10 rounded-lg px-2 font-bold {prefs.size === s
              ? 'bg-primary text-on-primary'
              : 'bg-surface-2 text-text'}"
            onclick={() => prefs.set({ size: s })}>{label}</button
          >
        {/each}
      </div>
    </div>

    {#if room.status === 'unauthorized' || room.status === 'deleted' || room.status === 'blocked'}
      <Card class="py-10 text-center">
        <p class="m-0 text-[length:var(--fs-h2)] font-semibold">
          {room.status === 'deleted' ? t.deleted : room.status === 'blocked' ? t.blocked : t.unauthorized}
        </p>
        {#if room.status === 'unauthorized'}<div class="mt-4">
            <Button onclick={rejoin}>{t.join}</Button>
          </div>{/if}
      </Card>
    {:else if !act}
      <Card class="py-12 text-center">
        <div class="text-6xl" aria-hidden="true">🎩</div>
        <h1 class="mt-3 text-[length:var(--fs-h2)]">{t.waiting}</h1>
        <p class="mt-2 text-muted">{room.byRole.participant} {t.people}{t.online}</p>
        <p class="mt-4 text-[length:var(--fs-small)] text-muted">{t.tagline}<br />{t.taglineEn}</p>
      </Card>
    {:else}
      {#key act.id}
        <section class="flex flex-col gap-4" aria-labelledby="act-title">
          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-2 text-[length:var(--fs-small)]">
              <span class="chip rounded-full bg-surface-2 px-3 py-1 font-semibold"
                >{t.typeIcon[act.type]} {t.type[act.type]}</span
              >
              {#if act.status !== 'open'}
                <span class="chip rounded-full px-3 py-1 font-semibold {statusTone[act.status]}"
                  >{statusIcon[act.status]} {t.status[act.status]}</span
                >
              {/if}
              <Countdown until={act.closesAt} />
            </div>
            <h1 id="act-title" class="break-words">{activityHeadline(act) || t.type[act.type]}</h1>
            {#if act.title && activityHeadline({ ...act, title: '' })}
              <p class="m-0 text-[length:var(--fs-h2)] break-words">
                {activityHeadline({ ...act, title: '' })}
              </p>
            {/if}
          </div>
          {#if act.type === 'board'}
            <Board {act} {room} role="participant" />
          {:else}
            <Card>
              {#if Comp}<Comp {act} {room} />{/if}
              {#if act.status === 'closed'}<p class="m-0 mt-2 text-muted">{t.room.closed}</p>{/if}
            </Card>
            {#if ACTIVITY_KIND[act.type] === 'agg'}
              {#if act.status !== 'revealed'}
                <Toggle label={t.room.showResults} bind:checked={showLive} />
              {/if}
              {#if showResults}
                <Card><Result {act} {room} role="participant" /></Card>
              {/if}
            {/if}
          {/if}
        </section>
      {/key}
    {/if}
  </main>
  {#if room.status === 'open'}
    <PulseButton {room} />
    <PickedNotice {room} />
  {/if}
{/if}
