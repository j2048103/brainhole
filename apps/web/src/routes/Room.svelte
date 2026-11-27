<script lang="ts">
  import { untrack } from 'svelte';
  /** 學員參與畫面（第 0 階段：等待區 + 講師廣播）。 */
  import { onDestroy } from 'svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Card from '../lib/ui/Card.svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import { loadToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';

  let { code: codeProp }: { code: string } = $props();
  // 每次換房間都會重建元件（App 的 {#key}），所以只取初始值
  const code = untrack(() => codeProp);
  const stored = loadToken(code, 'participant');
  if (!stored) router.go(`/j/${code}`, true);
  const room = stored ? new RoomClient(stored.token) : null;
  onDestroy(() => room?.close());
  const last = $derived(room?.events.at(-1)?.ev);
</script>

{#if room}
  <ConnectionBanner status={room.status} />
  <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-6">
    <header class="flex items-center justify-between gap-3">
      <Brand size={36} />
      <span
        class="chip rounded-full bg-primary-soft px-3 py-1 text-[length:var(--fs-small)] font-semibold text-on-primary-soft"
        >● {t.online} {room.byRole.participant || room.online}</span
      >
    </header>
    <p class="text-muted">{room.title} · 你是 <b class="text-text">{room.you?.name ?? stored?.name}</b></p>
    {#if last?.k === 'announce'}
      <Card class="border-primary">
        <div class="mb-1 text-[length:var(--fs-small)] text-muted">講師說</div>
        <p class="m-0 text-[length:var(--fs-h2)] font-semibold" aria-live="polite">{last.text}</p>
      </Card>
    {:else}
      <Card class="py-12 text-center">
        <div class="text-5xl" aria-hidden="true">🎩</div>
        <h2 class="mt-3">{t.waiting}</h2>
        <p class="mt-2 text-muted">{t.tagline}</p>
      </Card>
    {/if}
  </main>
{/if}
