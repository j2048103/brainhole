<script lang="ts">
  import { untrack } from 'svelte';
  /** 舞台畫面（投影端，唯讀）：等待頁顯示 QR code 與加入碼，深色、超大字。 */
  import { onDestroy, onMount } from 'svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import { loadToken, saveToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { qrSvg } from '../lib/qr';
  import { t } from '../lib/strings';

  let { code: codeProp }: { code: string } = $props();
  // 每次換房間都會重建元件（App 的 {#key}），所以只取初始值
  const code = untrack(() => codeProp);
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('t');
  if (fromHash) {
    saveToken(code, { token: fromHash, role: 'stage' });
    history.replaceState(null, '', location.pathname);
  }
  const stored = loadToken(code, 'stage');
  const room = stored ? new RoomClient(stored.token) : null;
  const joinUrl = `${location.origin}/j/${code}`;
  const qr = qrSvg(joinUrl);
  const last = $derived(room?.events.at(-1)?.ev);

  onMount(() => {
    const prev = document.documentElement.dataset.mode;
    document.documentElement.dataset.mode = 'dark';
    return () => {
      if (prev) document.documentElement.dataset.mode = prev;
      else delete document.documentElement.dataset.mode;
    };
  });
  onDestroy(() => room?.close());
</script>

{#if room}
  <ConnectionBanner status={room.status} />
  <main
    class="stage no-select grid min-h-dvh grid-cols-1 items-center gap-[4vw] p-[4vw] lg:grid-cols-[auto_1fr]"
  >
    <div class="mx-auto w-[min(36vw,60vh)] min-w-56 rounded-3xl bg-white p-4">{@html qr}</div>
    <div class="flex flex-col gap-[2vh]">
      <div class="text-[length:var(--fs-stage-body)] text-muted">{room.title}</div>
      {#if last?.k === 'announce'}
        <div class="text-[length:var(--fs-stage-title)] font-bold leading-tight">{last.text}</div>
      {:else}
        <div class="text-[length:var(--fs-stage-title)] font-bold leading-tight">{t.waiting}</div>
      {/if}
      <div class="text-[length:var(--fs-stage-body)]">
        {joinUrl.replace(/^https?:\/\//, '')}
      </div>
      <div class="text-[length:var(--fs-stage-body)]">
        {t.joinCode} <b class="tracking-[0.2em] text-primary">{code}</b>
      </div>
      <div class="text-[length:var(--fs-stage-body)]" aria-live="polite">
        ● {t.online} <b>{room.byRole.participant}</b> 人
      </div>
      <div class="text-[length:var(--fs-small)] text-muted">{t.tagline} · {t.taglineEn}</div>
    </div>
  </main>
{:else}
  <main class="grid min-h-dvh place-items-center p-8 text-center">
    <h1>舞台連結無效，請從講師控制台重新開啟</h1>
  </main>
{/if}

<style>
  .stage :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
