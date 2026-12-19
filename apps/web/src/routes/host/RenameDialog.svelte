<script lang="ts">
  /** 修改課程（場次）名稱：控制台標題旁的鉛筆、我的場次的「⋯」選單都用這個。 */
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { t } from '../../lib/strings';

  let {
    open = $bindable(false),
    value,
    onsave,
  }: { open?: boolean; value: string; onsave: (title: string) => Promise<string | void> } = $props();
  let title = $state('');
  let err = $state('');
  let busy = $state(false);
  $effect(() => {
    if (open) {
      title = value;
      err = '';
    }
  });

  async function save(e: SubmitEvent) {
    e.preventDefault();
    const v = title.trim();
    if (!v) return;
    busy = true;
    const r = await onsave(v).catch(() => t.host.renameFailed);
    busy = false;
    if (r) err = r;
    else open = false;
  }
</script>

<Dialog bind:open title={t.host.renameTitle}>
  <form class="flex flex-col gap-4" onsubmit={save}>
    <Field label={t.host.sessionTitle} bind:value={title} maxlength={80} />
    <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.host.renameHint}</p>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert"><Icon name="warn" /> {err}</p>{/if}
    <div class="flex flex-wrap gap-2">
      <Button type="submit" disabled={busy || !title.trim() || title.trim() === value}>{t.save}</Button>
      <Button type="button" variant="ghost" onclick={() => (open = false)}>{t.cancel}</Button>
    </div>
  </form>
</Dialog>
