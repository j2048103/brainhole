<script lang="ts">
  /** 學員：分組後跳出「你在第幾組」與組員名單；畫面上方也一直顯示組別。 */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room }: { room: RoomClient } = $props();
  const g = $derived(room.you?.group ?? null);
  const at = $derived(room.session?.groups?.at ?? 0);
  let open = $state(false);
  let seenKey = '';
  $effect(() => {
    const key = g ? `${g.i}:${g.name}` : '';
    if (key && key !== seenKey) {
      // 第一次拿到現狀時不跳（重新整理不要再跳一次），之後換組才跳
      if (seenKey !== '' || Date.now() - at < 15_000) open = true;
      try {
        if (open) navigator.vibrate?.(150);
      } catch {}
    }
    seenKey = key || seenKey;
  });
</script>

{#if g}
  <button
    type="button"
    class="chip tape flex min-h-10 items-center gap-1.5 self-start font-bold text-text"
    onclick={() => (open = true)}><Icon name="users" /> {t.groups.yours(g.name)}</button
  >
  <Dialog bind:open title={t.groups.youTitle}>
    <p class="m-0 font-display text-[length:var(--fs-h1)] font-bold text-primary-ink">
      {t.groups.yours(g.name)}
    </p>
    <h3 class="mt-4 mb-1 text-[length:var(--fs-body)]">{t.groups.mates}</h3>
    <p class="m-0 text-[length:var(--fs-h2)] break-words">
      {g.mates.length ? g.mates.join(t.misc.listSep) : t.groups.alone}
    </p>
    <div class="mt-6 flex justify-end">
      <Button size="lg" onclick={() => (open = false)}>{t.pick.ok}</Button>
    </div>
  </Dialog>
{/if}
