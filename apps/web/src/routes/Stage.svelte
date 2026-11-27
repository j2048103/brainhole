<script lang="ts">
  /** 舞台畫面（投影端，唯讀）：等待頁顯示 QR code 與加入碼；活動中顯示即時結果。深色、超大字。 */
  import Icon from '../lib/ui/Icon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { activityHeadline } from '@irs/shared';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import Countdown from '../lib/ui/Countdown.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import { loadToken, saveToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { qrSvg } from '../lib/qr';
  import { t } from '../lib/strings';
  import Result from '../activities/Result.svelte';
  import EmoteLayer from '../lib/live/EmoteLayer.svelte';
  import PickOverlay from '../lib/live/PickOverlay.svelte';

  let { sid: sidProp }: { sid: string } = $props();
  const sid = untrack(() => sidProp);
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('t');
  if (fromHash) {
    saveToken('stage', sid, { token: fromHash });
    history.replaceState(null, '', location.pathname);
  }
  const stored = loadToken('stage', sid);
  const room = stored ? new RoomClient(async () => stored.token) : null;
  const code = $derived(room?.session?.code ?? '');
  const joinUrl = $derived(code ? `${location.origin}/j/${code}` : '');
  const qr = $derived(joinUrl ? qrSvg(joinUrl) : '');
  const act = $derived(room?.activity ?? null);

  $effect(() => {
    if (room?.session) prefs.useSession(room.session.theme);
  });
  onMount(() => prefs.force('light'));
  onDestroy(() => {
    room?.close();
    prefs.force(null);
    prefs.useSession(null);
  });
</script>

{#if room}
  <ConnectionBanner status={room.status} />
  <EmoteLayer {room} big />
  <PickOverlay {room} />
  {#if !act}
    <main
      class="stage no-select grid min-h-dvh grid-cols-1 items-center gap-[4vw] p-[4vw] lg:grid-cols-[auto_1fr]"
    >
      <div class="mx-auto w-[min(36vw,60vh)] min-w-56 rounded-3xl bg-white p-4">{@html qr}</div>
      <div class="flex flex-col gap-[2vh]">
        <Brand size={56} />
        <div class="text-[length:var(--fs-stage-body)] text-muted">{room.session?.title ?? ''}</div>
        <div class="font-display text-[length:var(--fs-stage-title)] leading-tight font-bold">
          {t.waiting}
        </div>
        <div class="text-[length:var(--fs-stage-body)]">{joinUrl.replace(/^https?:\/\//, '')}</div>
        <div class="text-[length:var(--fs-stage-body)]">
          {t.joinCode} <b class="tracking-[0.2em] text-primary-ink">{code}</b>
        </div>
        <div class="text-[length:var(--fs-stage-body)]" aria-live="polite">
          ● {t.online} <b>{room.byRole.participant}</b>
          {t.people}
        </div>
        <div class="text-[length:var(--fs-small)] text-muted">{t.tagline} · {t.taglineEn}</div>
      </div>
    </main>
  {:else}
    <main class="stage no-select flex h-dvh flex-col gap-[2vh] p-[3vw] pt-[2.5vh]">
      <header class="flex items-start justify-between gap-[2vw]">
        <div class="min-w-0">
          <div class="flex items-center gap-3 text-[length:var(--fs-small)] text-muted">
            <span class="chip tape" style="--tc: var(--c-type-{act.type})"
              ><Icon name={act.type} /> {t.type[act.type]}</span
            >
            {t.status[act.status]}
          </div>
          <h1 class="text-[length:var(--fs-stage-title)] leading-tight break-words">
            {activityHeadline(act) || t.type[act.type]}
          </h1>
        </div>
        <div class="flex shrink-0 items-center gap-[1.5vw]">
          <Countdown until={act.closesAt} big />
          <div class="text-right text-[length:var(--fs-stage-body)] leading-tight">
            <div class="text-[length:var(--fs-small)] text-muted">
              {joinUrl.replace(/^https?:\/\//, '').replace(/\/j\/.*/, '/j')}
            </div>
            <b class="tracking-[0.15em] text-primary-ink">{code}</b>
          </div>
          <div class="w-[min(9vw,15vh)] rounded-xl bg-white p-1.5">{@html qr}</div>
        </div>
      </header>
      <section
        class="min-h-0 flex-1 overflow-hidden {act.type === 'board' ? '' : 'overflow-y-auto'}"
        aria-live="polite"
      >
        {#key act.id}<Result {act} {room} role="stage" big />{/key}
      </section>
    </main>
  {/if}
{:else}
  <main class="grid min-h-dvh place-items-center p-8 text-center">
    <h1>{t.stage.invalid}</h1>
  </main>
{/if}

<style>
  .stage :global(.rounded-3xl svg),
  .stage :global(.rounded-xl svg) {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
