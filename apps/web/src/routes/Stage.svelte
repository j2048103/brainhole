<script lang="ts">
  /** 舞台畫面（投影端，唯讀）：等待頁顯示 QR code 與加入碼；活動中顯示即時結果。深色、超大字。 */
  import Icon from '../lib/ui/Icon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import Countdown from '../lib/ui/Countdown.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import { waiting as waitingArt } from '$brand';
  import Footer from '../lib/ui/Footer.svelte';
  import { loadToken, saveToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { qrSvg } from '../lib/qr';
  import { t, headline } from '../lib/strings';
  import Result from '../activities/Result.svelte';
  import EmoteLayer from '../lib/live/EmoteLayer.svelte';
  import PickOverlay from '../lib/live/PickOverlay.svelte';
  import SpotOverlay from '../lib/live/SpotOverlay.svelte';
  import GroupsOverlay from '../lib/live/GroupsOverlay.svelte';
  import TimerOverlay from '../lib/live/TimerOverlay.svelte';
  import TimerVisual from '../lib/live/timer/TimerVisual.svelte';
  import PushOverlay from '../lib/res/PushOverlay.svelte';

  let { sid: sidProp }: { sid: string } = $props();
  const sid = untrack(() => sidProp);
  const hashParams = new URLSearchParams(location.hash.slice(1));
  const fromHash = hashParams.get('t');
  /** 講師控制台裡的小預覽（p=1）：不響鈴 */
  const preview = hashParams.get('p') === '1';
  if (fromHash) {
    saveToken('stage', sid, { token: fromHash });
    history.replaceState(null, '', location.pathname);
  }
  const stored = loadToken('stage', sid);
  const room = stored ? new RoomClient(async () => stored.token) : null;
  const code = $derived(room?.session?.code ?? '');
  const joinUrl = $derived(code ? `${location.origin}/j/${code}` : '');
  const joinText = $derived(joinUrl.replace(/^https?:\/\//, ''));
  const qr = $derived(joinUrl ? qrSvg(joinUrl) : '');
  const act = $derived(room?.activity ?? null);

  // 大 QR：講師從控制台切換（會同步到舞台），也可以直接點舞台上的 QR code 開關
  let bigQr = $state(false);
  $effect(() => {
    bigQr = room?.session?.bigQr ?? false;
  });
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') bigQr = false;
    else if ((e.key === 'q' || e.key === 'Q') && !e.metaKey && !e.ctrlKey) bigQr = !bigQr;
  }

  $effect(() => {
    if (room?.session) prefs.useSession(room.session.theme);
  });

  /**
   * 投影時沒辦法捲動：結果比畫面高（選項多、卡片多、象限圖）就整體縮小到放得下，
   * 最小縮到 55%，再多才讓它捲動。白板自己會縮放，不套用。
   */
  function fitStage(inner: HTMLElement) {
    const outer = inner.parentElement!;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        inner.style.zoom = '1';
        const h = inner.scrollHeight;
        const avail = outer.clientHeight;
        const k = h > avail && avail > 0 ? Math.max(0.55, (avail / h) * 0.98) : 1;
        inner.style.zoom = String(k);
      });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(outer);
    const mo = new MutationObserver(fit);
    mo.observe(inner, { childList: true, subtree: true, characterData: true });
    fit();
    return {
      destroy() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        mo.disconnect();
      },
    };
  }
  /** 投影預設淺色（投影機上比較清楚）；講師在控制台明確選「深色」時，同一台電腦的投影視窗跟著變深色。 */
  const stageMode = () => {
    try {
      return JSON.parse(localStorage.getItem('irs.prefs') || '{}').mode === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  };
  onMount(() => {
    prefs.force(stageMode());
    const sync = () => prefs.force(stageMode());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  });
  onDestroy(() => {
    room?.close();
    prefs.force(null);
    prefs.useSession(null);
  });
</script>

<svelte:window {onkeydown} />

{#snippet segTimer()}
  {#if room?.session?.timer}
    {#if room.session.timer.label && room.session.timer.label !== act?.title}
      <div class="text-[length:var(--fs-stage-body)] font-semibold text-muted">
        {room.session.timer.label}
      </div>
    {/if}
    <div class="h-[44vh] w-[min(88vw,1400px)]">
      <TimerVisual timer={room.session.timer} style={room.session.timerLook.style} party={!preview} />
    </div>
  {/if}
{/snippet}

{#if room}
  <ConnectionBanner status={room.status} />
  <EmoteLayer {room} big />
  <TimerOverlay {room} chime={!preview} />
  <GroupsOverlay {room} />
  <SpotOverlay {room} />
  <PickOverlay {room} />
  <PushOverlay {room} />
  {#if !act}
    <main
      class="stage no-select grid min-h-dvh grid-cols-1 items-center gap-[4vw] p-[4vw] lg:grid-cols-[auto_1fr]"
    >
      <button
        type="button"
        class="qr mx-auto w-[min(88vw,52vh)] cursor-zoom-in rounded-3xl border-0 bg-white p-4 lg:w-[min(40vw,72vh)]"
        aria-label={t.stage.qrZoom}
        onclick={() => (bigQr = true)}>{@html qr}</button
      >
      <div class="flex flex-col gap-[2vh]">
        <Brand size={64} />
        <div class="text-[length:var(--fs-stage-body)] text-muted">{room.session?.title ?? ''}</div>
        <div class="font-display text-[length:var(--fs-stage-title)] leading-tight font-bold">
          {room.session && room.session.status !== 'live' ? t.endSession.thanks : t.waiting}
        </div>
        {#if room.session && room.session.status !== 'live' && room.session?.cert?.on}
          <div
            class="flex items-center gap-2 text-[length:var(--fs-stage-body)] font-semibold text-primary-ink"
          >
            <Icon name="award" />
            {t.endSession.certHint}
          </div>
        {/if}
        <!-- 網址長的時候縮小字，讓它留在同一行 -->
        <div class="break-all" style:font-size="min(var(--fs-stage-body), {84 / joinText.length}vw)">
          {joinText}
        </div>
        <div class="text-[length:var(--fs-stage-body)]">
          {t.joinCode} <b class="tracking-[0.2em] text-primary-ink">{code}</b>
        </div>
        <div class="text-[length:var(--fs-stage-body)]" aria-live="polite">
          ● {t.online} <b>{room.byRole.participant}</b>
          {t.people}
        </div>
        {#if room.session?.wall}
          <div
            class="flex items-center gap-2 text-[length:var(--fs-stage-body)] font-semibold text-primary-ink"
          >
            <Icon name="qa" />
            {t.wall.stageHint}
          </div>
        {/if}
        <div class="text-[length:var(--fs-small)] text-muted">
          {t.tagline}{#if t.taglineEn}
            · {t.taglineEn}{/if}
        </div>
        <img src={waitingArt} alt="" draggable="false" class="block h-[24vh] w-auto self-start" />
      </div>
      <div class="lg:col-span-2"><Footer compact /></div>
    </main>
  {:else}
    <main class="stage no-select flex h-dvh flex-col gap-[2vh] p-[3vw] pt-[2.5vh] pb-[1vh]">
      <header class="flex flex-wrap items-start justify-between gap-x-[2vw] gap-y-3">
        <div class="min-w-[min(100%,18rem)] flex-1">
          <div class="flex items-center gap-3 text-[length:var(--fs-small)] text-muted">
            <span class="chip tape" style="--tc: var(--c-type-{act.type})"
              ><Icon name={act.type} /> {t.type[act.type]}</span
            >
            {act.type === 'segment' ? '' : t.status[act.status]}
            {#if room.session?.wall && room.session.wall !== act.id}
              <span class="flex items-center gap-1 font-semibold text-primary-ink"
                ><Icon name="qa" /> {t.wall.stageHint}</span
              >
            {/if}
          </div>
          <h1 class="text-[length:var(--fs-stage-title)] leading-tight break-words">
            {headline(act)}
          </h1>
        </div>
        <div class="flex shrink-0 items-center gap-[1.5vw]">
          <Countdown until={act.closesAt} big />
          <div class="text-right text-[length:var(--fs-stage-body)] leading-tight">
            <div class="text-[length:var(--fs-small)] text-muted">
              {joinText.replace(/\/j\/.*/, '/j')}
            </div>
            <b class="tracking-[0.15em] text-primary-ink">{code}</b>
          </div>
          <button
            type="button"
            class="qr w-[clamp(112px,min(16vw,26vh),320px)] cursor-zoom-in rounded-xl border-0 bg-white p-2"
            aria-label={t.stage.qrZoom}
            onclick={() => (bigQr = true)}>{@html qr}</button
          >
        </div>
      </header>
      <section
        class="stage-body min-h-0 flex-1 overflow-hidden {act.type === 'board' ? '' : 'overflow-y-auto'}"
        aria-live="polite"
      >
        {#key act.id}
          {#if act.type === 'board'}
            <Result {act} {room} role="stage" big />
          {:else}
            <div use:fitStage><Result {act} {room} role="stage" big timer={segTimer} /></div>
          {/if}
        {/key}
      </section>
      <Footer compact />
    </main>
  {/if}
  {#if bigQr && qr}
    <button
      type="button"
      class="bigqr no-select fixed inset-0 z-50 flex cursor-zoom-out flex-col items-center justify-center gap-[2vh] border-0 bg-bg p-[3vh] text-text"
      aria-label={t.stage.qrClose}
      onclick={() => (bigQr = false)}
    >
      <span class="qr block w-[min(92vw,74vh)] rounded-3xl bg-white p-[2vh]">{@html qr}</span>
      <span class="text-[length:var(--fs-stage-body)] leading-tight">
        {joinText.replace(/\/j\/.*/, '/j')}
        <b class="ml-[1vw] tracking-[0.2em] text-primary-ink">{code}</b>
      </span>
      <span class="text-[length:var(--fs-small)] text-muted">{t.stage.qrClose}</span>
    </button>
  {/if}
{:else}
  <main class="grid min-h-dvh place-items-center p-8 text-center">
    <h1>{t.stage.invalid}</h1>
    <Footer compact />
  </main>
{/if}

<style>
  /* 結果可以用 cqh 填滿這一塊（象限矩陣） */
  .stage-body {
    container-type: size;
  }
  .qr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
