<script lang="ts">
  /**
   * 學員：「資料」按鈕（講師放了資料才出現）＋推播卡片。
   * 講師按推播時，手機下方跳出卡片「打開」；看過的推播記在這台裝置，不會一直跳。
   */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import ResList from './ResList.svelte';
  import { resIcon } from './res';

  let { room, big = false }: { room: RoomClient; big?: boolean } = $props();
  let open = $state(false);
  const list = $derived(room.session?.res ?? []);
  const push = $derived(room.session?.push ?? null);
  const pushed = $derived(push ? (list.find((r) => r.id === push.id) ?? null) : null);

  const seenKey = $derived(`irs.push.${room.session?.id ?? ''}`);
  let seenAt = $state(0);
  $effect(() => {
    try {
      seenAt = Number(localStorage.getItem(seenKey) ?? 0);
    } catch {}
  });
  const showPush = $derived(!!push && !!pushed && push.at > seenAt);
  function dismiss() {
    if (!push) return;
    seenAt = push.at;
    try {
      localStorage.setItem(seenKey, String(push.at));
    } catch {}
  }
</script>

{#if list.length}
  <button
    type="button"
    class="resbtn no-select flex items-center gap-1.5 rounded-full border-2 border-primary bg-surface font-bold text-primary-ink {big
      ? 'min-h-14 px-5 text-[length:var(--fs-button)]'
      : 'min-h-10 px-3 text-[length:var(--fs-small)]'}"
    aria-haspopup="dialog"
    onclick={() => (open = true)}
    ><Icon name="clip" /><span>{t.res.button}</span><span
      class="rounded-full bg-primary px-2 text-[length:var(--fs-small)] text-on-primary">{list.length}</span
    ></button
  >
  <Dialog bind:open title={t.res.sheet}>
    <ResList {list} />
  </Dialog>
{/if}

{#if showPush && pushed}
  <div
    class="push fixed inset-x-3 bottom-[max(84px,calc(env(safe-area-inset-bottom)+76px))] z-50 mx-auto max-w-md rounded-[var(--radius-lg)] border-[3px] border-primary bg-surface p-4"
    role="alertdialog"
    aria-labelledby="push-title"
  >
    <p class="m-0 text-[length:var(--fs-small)] font-bold text-primary-ink">{t.res.from}</p>
    <p
      id="push-title"
      class="m-0 mt-1 mb-3 flex items-center gap-2 text-[length:var(--fs-h2)] font-bold break-words"
    >
      <Icon name={resIcon(pushed)} />
      {pushed.title}
    </p>
    <a
      class="openbtn flex min-h-[var(--tap)] items-center justify-center gap-2 rounded-full bg-primary px-4 font-bold text-on-primary no-underline"
      href={pushed.url}
      target="_blank"
      rel="noopener noreferrer"
      onclick={dismiss}
      >{pushed.kind === 'file' ? t.res.download : t.res.openLink}
      <Icon name={pushed.kind === 'file' ? 'download' : 'arrow'} /></a
    >
    <div class="mt-2 flex items-center justify-between gap-2">
      <span class="text-[length:var(--fs-small)] text-muted">{t.res.later}</span>
      <Button variant="ghost" onclick={dismiss}>{t.res.close}</Button>
    </div>
  </div>
{/if}

<style>
  .push {
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.2);
    animation: rise 0.3s ease-out;
  }
  @keyframes rise {
    from {
      transform: translateY(20px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .push {
      animation: none;
    }
  }
</style>
