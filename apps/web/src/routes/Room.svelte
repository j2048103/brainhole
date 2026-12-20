<script lang="ts">
  /** 學員參與畫面（手機直向為起點）：等待區、目前活動的作答畫面、可選的即時結果。 */
  import Icon from '../lib/ui/Icon.svelte';
  import { onDestroy, untrack } from 'svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import waitingArt from '../assets/art/waiting.webp';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import Countdown from '../lib/ui/Countdown.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import { dropToken, loadToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { link, router } from '../lib/router.svelte';
  import { prefs, type Size } from '../lib/prefs.svelte';
  import { t, statusTone, headline } from '../lib/strings';
  import { ACTIVITY_KIND, activityHeadline } from '@irs/shared';
  import { participants } from '../activities/registry';
  import Result from '../activities/Result.svelte';
  import Board from '../activities/board/Board.svelte';
  import PulseButton from '../lib/live/PulseButton.svelte';
  import PickedNotice from '../lib/live/PickedNotice.svelte';
  import WallButton from '../lib/live/WallButton.svelte';
  import GroupNotice from '../lib/live/GroupNotice.svelte';
  import CertButton from '../lib/live/CertButton.svelte';
  import BigTimer from '../lib/live/BigTimer.svelte';
  import ResButton from '../lib/res/ResButton.svelte';
  import ResList from '../lib/res/ResList.svelte';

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
    class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-3 px-4 py-3 pb-[max(96px,calc(env(safe-area-inset-bottom)+80px))]"
  >
    <header class="flex items-center gap-1.5 min-[360px]:gap-2">
      <span class="room-brand min-w-0"><Brand size={30} phone={30} /></span>
      <span class="flex-1"></span>
      <span
        class="chip flex shrink-0 items-center gap-1 px-1 text-[length:var(--fs-small)] font-semibold text-muted"
        ><Icon name="users" />
        <span class="sr-only">{t.online}</span>{room.byRole.participant || room.online}</span
      >
      <button
        type="button"
        class="aa min-h-10 min-w-11 rounded-full border-2 border-border bg-surface px-2 font-bold text-text"
        aria-label="{t.room.fontSize}{t.misc.colon}{sizes.find(([s]) => s === prefs.size)?.[1] ?? 'A'}"
        onclick={() => {
          const i = sizes.findIndex(([s]) => s === prefs.size);
          prefs.set({ size: sizes[(i + 1) % sizes.length]![0] });
        }}>A<small>a</small></button
      >
      <ModeSwitch />
      <LangSwitch />
    </header>
    <p class="m-0 text-[length:var(--fs-small)] break-words text-muted">
      {room.session?.title ?? ''} · {t.room.youAre}
      <b class="text-text">{room.you?.name ?? stored?.name}</b>
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <!-- 研習結束後分組已經沒有意義，不再顯示「你在第幾組」 -->
      {#if room.session?.status === 'live'}<GroupNotice {room} />{/if}
      {#if act}<CertButton {room} />{/if}
      {#if room.status === 'open' && room.session?.status === 'live'}<ResButton {room} />{/if}
      {#if room.session?.timer && act?.type !== 'segment'}<BigTimer
          timer={room.session.timer}
          size="chip"
        />{/if}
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
        <img src={waitingArt} alt="" draggable="false" class="mx-auto block h-auto w-[min(70%,260px)]" />
        {#if room.session && room.session.status !== 'live'}
          <h1 class="mt-3 text-[length:var(--fs-h2)]">{t.endSession.thanks}</h1>
          {#if room.session?.cert?.on}<p class="mt-2 text-muted">{t.endSession.certHint}</p>{/if}
        {:else}
          <h1 class="mt-3 text-[length:var(--fs-h2)]">{t.waiting}</h1>
          <p class="mt-2 text-muted">{room.byRole.participant} {t.people}{t.online}</p>
        {/if}
        {#if room.session?.cert?.on}<div class="mt-4"><CertButton {room} big /></div>{/if}
        {#if room.session && room.session.status !== 'live'}
          {#if room.session.res.length}
            <div class="mt-6 text-left">
              <h2 class="mb-2 text-[length:var(--fs-body)]">{t.review.files}</h2>
              <ResList list={room.session.res} />
            </div>
          {/if}
          {#if room.session.review.on && room.session.review.until && room.session.review.until > Date.now()}
            <a
              class="mt-4 flex min-h-[var(--tap)] flex-col items-center justify-center rounded-[var(--radius-lg)] border-2 border-primary px-4 py-2 text-primary-ink no-underline"
              href="/r/{code}"
              use:link
              ><b class="flex items-center gap-2"><Icon name="archive" /> {t.review.open}</b><span
                class="text-[length:var(--fs-small)] text-muted">{t.review.openHint}</span
              ></a
            >
          {/if}
        {/if}
        <p class="mt-4 text-[length:var(--fs-small)] text-muted">{t.tagline}<br />{t.taglineEn}</p>
      </Card>
    {:else}
      {#key act.id}
        <section class="flex flex-col gap-3" aria-labelledby="act-title">
          <div class="flex flex-col gap-1.5">
            <div class="flex flex-wrap items-center gap-2 text-[length:var(--fs-small)]">
              <span class="chip tape" style="--tc: var(--c-type-{act.type})"
                ><Icon name={act.type} /> {t.type[act.type]}</span
              >
              {#if act.status !== 'open' && act.type !== 'segment'}
                <span class="chip rounded-full px-3 py-1 font-semibold {statusTone[act.status]}"
                  ><Icon name={act.status} /> {t.status[act.status]}</span
                >
              {/if}
              <Countdown until={act.closesAt} />
            </div>
            <h1 id="act-title" class="act-title break-words">{headline(act)}</h1>
            {#if act.title && activityHeadline({ ...act, title: '' })}
              <p class="m-0 break-words">
                {activityHeadline({ ...act, title: '' })}
              </p>
            {/if}
          </div>
          {#if act.type === 'board'}
            <Board {act} {room} role="participant" />
          {:else}
            <Card class="max-sm:p-4">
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
    <WallButton {room} />
  {/if}
{/if}

<style>
  /* 學員畫面：題目小一點，把空間留給作答區（Winnie 實測回饋） */
  .act-title {
    font-size: calc(var(--fs-body) * 1.3);
    line-height: 1.35;
  }
  /* 窄手機：頁首按鈕多，英文字標先收起來，免得把語言按鈕擠出畫面 */
  @media (max-width: 420px) {
    .room-brand :global(.en) {
      display: none;
    }
  }
  .aa small {
    font-size: 0.75em;
  }
</style>
