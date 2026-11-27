<script lang="ts">
  /** 確認對話框；requireText 時要輸入指定文字才能確認（例如刪除場次要輸入名稱）。點外側即可關閉。 */
  import Dialog from './Dialog.svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { t } from '../strings';

  let {
    open = $bindable(false),
    title,
    message,
    confirmLabel = t.delete,
    requireText = '',
    danger = true,
    onconfirm,
  }: {
    open?: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    requireText?: string;
    danger?: boolean;
    onconfirm: () => void | Promise<void>;
  } = $props();
  let typed = $state('');
  let busy = $state(false);
  $effect(() => {
    if (open) typed = '';
  });
  const ok = $derived(!requireText || typed.trim() === requireText.trim());
  async function go(e: SubmitEvent) {
    e.preventDefault();
    if (!ok) return;
    busy = true;
    try {
      await onconfirm();
      open = false;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open {title}>
  <form class="flex flex-col gap-4" onsubmit={go}>
    <p class="m-0">{message}</p>
    {#if requireText}
      <Field label={requireText} bind:value={typed} autocomplete="off" />
    {/if}
    <div class="flex justify-end gap-2">
      <Button variant="secondary" onclick={() => (open = false)}>{t.cancel}</Button>
      <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={!ok || busy}
        >{confirmLabel}</Button
      >
    </div>
  </form>
</Dialog>
