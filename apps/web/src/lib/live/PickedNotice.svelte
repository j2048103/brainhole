<script lang="ts">
  /** 學員：被抽到時跳出提示。 */
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';

  let { room }: { room: RoomClient } = $props();
  let open = $state(false);
  let seen = 0;
  $effect(() => {
    const p = room.picked;
    if (!p || p.at === seen) return;
    seen = p.at;
    if (p.pid === room.you?.pid) {
      open = true;
      try {
        navigator.vibrate?.(200);
      } catch {}
    }
  });
</script>

<Dialog bind:open title={t.pick.youTitle}>
  <p class="m-0 text-[length:var(--fs-h2)]">{t.pick.youHint}</p>
  <div class="mt-6 flex justify-end">
    <Button size="lg" onclick={() => (open = false)}>{t.pick.ok}</Button>
  </div>
</Dialog>
