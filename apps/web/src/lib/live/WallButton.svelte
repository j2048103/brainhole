<script lang="ts">
  /**
   * 學員：左下角的「提問」按鈕（提問牆開著、而且現在不是在進行提問牆本身時才出現）。
   * 點開是對話框：寫問題、看大家的問題、按「我也想問」。點外側或 X 關閉。
   */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import TextParticipant from '../../activities/TextParticipant.svelte';

  let { room }: { room: RoomClient } = $props();
  let open = $state(false);
  const wall = $derived(room.wall);
  const show = $derived(
    !!wall && wall.status !== 'draft' && room.activity?.id !== wall.id && room.session?.status === 'live',
  );
  const n = $derived(room.wallList.filter((x) => !x.hidden || x.own).length);
  $effect(() => {
    if (!show) open = false;
  });
</script>

{#if show && wall}
  <button
    type="button"
    class="no-select fixed bottom-[max(16px,env(safe-area-inset-bottom))] left-4 z-40 flex min-h-14 min-w-14 items-center justify-center gap-2 rounded-full border-2 border-primary bg-surface px-4 text-[length:var(--fs-button)] font-bold text-primary-ink shadow-lg sm:px-5"
    aria-haspopup="dialog"
    onclick={() => (open = true)}
    ><Icon name="qa" /><span>{t.wall.open}</span>{#if n}<span
        class="rounded-full bg-primary px-2 text-[length:var(--fs-small)] text-on-primary">{n}</span
      >{/if}</button
  >
  <Dialog bind:open title={wall.title || t.wall.title}>
    {#if (wall.config as { prompt?: string }).prompt}
      <p class="m-0 mb-3 font-semibold break-words">{(wall.config as { prompt: string }).prompt}</p>
    {/if}
    {#if wall.status === 'closed'}<p class="m-0 mb-3 text-muted">{t.wall.closedHint}</p>{/if}
    <TextParticipant act={wall} {room} source={room.wallList} />
  </Dialog>
{/if}
