<script lang="ts">
  /** 對話框：點背景空白處即可關閉，右上角 X 也保留（Winnie 的 PWA 固定設定）。 */
  import { t } from '../strings';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let {
    open = $bindable(false),
    title,
    wide = false,
    children,
  }: { open?: boolean; title: string; wide?: boolean; children: Snippet } = $props();
  let dlg: HTMLDialogElement;

  $effect(() => {
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  });

  function onclick(e: MouseEvent) {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) open = false;
  }
</script>

<dialog bind:this={dlg} class:wide {onclick} onclose={() => (open = false)} aria-labelledby="dlg-title">
  <div class="body">
    <div class="mb-4 flex items-center justify-between gap-4">
      <h2 id="dlg-title">{title}</h2>
      <button class="x" aria-label={t.close} onclick={() => (open = false)}><Icon name="x" /></button>
    </div>
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    /* Tailwind 的 reset 會把 margin 歸零，對話框就跑到左上角；這裡放回置中 */
    margin: auto;
    max-height: calc(100dvh - 32px);
    border: 0;
    padding: 0;
    border-radius: var(--radius-lg);
    background: var(--c-surface);
    color: var(--c-text);
    width: min(520px, calc(100vw - 32px));
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.3);
  }
  dialog.wide {
    width: min(880px, calc(100vw - 32px));
  }
  dialog::backdrop {
    background: var(--c-overlay);
  }
  .body {
    padding: 24px;
  }
  .x {
    width: var(--tap);
    height: var(--tap);
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: inherit;
    font-size: 22px;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .x:hover {
    background: var(--c-surface-2);
  }
</style>
