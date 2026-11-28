<script lang="ts">
  /**
   * 講師控制台的「投影」（Winnie 實測：操作一頁、投影另一頁很不直覺）：
   * - 控制台上直接看到大螢幕現在顯示什麼（小預覽）
   * - 一台電腦接投影機（同步畫面）：按「投影」→ 這個分頁全螢幕顯示投影畫面，下面有「下一步」「回控制台」
   * - 有第二個螢幕：按「開新視窗」把投影畫面拖到第二個螢幕
   */
  import { onDestroy, untrack } from 'svelte';
  import Icon from '../ui/Icon.svelte';
  import Button from '../ui/Button.svelte';
  import * as api from '../api';
  import { t } from '../strings';

  let {
    sid,
    show = $bindable(false),
    onnext,
    nextLabel = '',
  }: { sid: string; show?: boolean; onnext?: () => void; nextLabel?: string } = $props();

  let token = $state('');
  let err = $state('');
  void api
    .stageToken(
      untrack(() => sid),
      false,
    )
    .then(
      (tk) => (token = tk),
      () => (err = t.present.failed),
    );
  const src = (preview: boolean) => `/stage/${sid}#t=${encodeURIComponent(token)}${preview ? '&p=1' : ''}`;

  /* ---------- 小預覽：把 1600×900 的投影畫面縮小放進去 ---------- */
  let boxW = $state(0);
  const k = $derived(boxW / 1600);

  /* ---------- 全螢幕投影 ---------- */
  let overlay: HTMLDivElement | undefined = $state();
  let idle = $state(false);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  function poke() {
    idle = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => (idle = true), 2500);
  }
  $effect(() => {
    if (!show || !overlay) return;
    poke();
    overlay.requestFullscreen?.().catch(() => {});
    const onfs = () => {
      if (!document.fullscreenElement) show = false;
    };
    document.addEventListener('fullscreenchange', onfs);
    return () => {
      document.removeEventListener('fullscreenchange', onfs);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  });
  onDestroy(() => clearTimeout(idleTimer));

  function window2() {
    if (token) open(src(false), `stage-${sid}`);
  }
</script>

<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
  <button
    type="button"
    class="thumb relative block aspect-video w-[min(100%,260px)] shrink-0 overflow-hidden rounded-[var(--radius)] border-2 border-border bg-surface-2 p-0"
    bind:clientWidth={boxW}
    aria-label={t.present.go}
    onclick={() => (show = true)}
    disabled={!token}
  >
    {#if token && boxW}
      <iframe
        title={t.present.now}
        src={src(true)}
        tabindex="-1"
        style="width:1600px;height:900px;transform:scale({k});transform-origin:0 0"
      ></iframe>
    {/if}
  </button>
  <div class="flex min-w-[14rem] flex-1 flex-col gap-2">
    <div class="font-bold">{t.present.now}</div>
    <div class="flex flex-wrap gap-2 max-lg:hidden">
      <Button onclick={() => (show = true)} disabled={!token}><Icon name="present" /> {t.present.go}</Button>
      <Button variant="secondary" onclick={window2} disabled={!token} title={t.present.windowHint}
        >{t.present.window}</Button
      >
    </div>
    <p class="m-0 text-[length:var(--fs-small)] text-muted max-lg:hidden">{t.present.hint}</p>
    {#if err}<p class="m-0 text-[length:var(--fs-small)] font-semibold text-danger" role="alert">
        {err}
      </p>{/if}
  </div>
</div>

{#if show && token}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    bind:this={overlay}
    class="fixed inset-0 z-[100] bg-bg"
    onpointermove={poke}
    onkeydown={(e) => e.key === 'Escape' && (show = false)}
  >
    <iframe title={t.present.now} src={src(false)} class="block h-full w-full border-0"></iframe>
    <!-- 滑鼠一動就出現；不動 2.5 秒就藏起來，免得投影上一直看到按鈕 -->
    <div
      class="bar fixed bottom-4 left-1/2 flex -translate-x-1/2 gap-2 rounded-full bg-surface p-2 shadow-[var(--shadow)] {idle
        ? 'idle'
        : ''}"
      onpointerenter={poke}
    >
      <Button variant="secondary" onclick={() => (show = false)}>◀ {t.present.back}</Button>
      {#if onnext}<Button onclick={onnext} title={nextLabel}>{t.flow.next} ▶</Button>{/if}
    </div>
  </div>
{/if}

<style>
  .thumb iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    pointer-events: none;
  }
  .thumb:not(:disabled) {
    cursor: zoom-in;
  }
  .bar {
    transition: opacity 0.3s;
  }
  .bar.idle {
    opacity: 0;
  }
</style>
