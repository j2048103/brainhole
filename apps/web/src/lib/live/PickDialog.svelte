<script lang="ts">
  /** 講師：抽籤。從在線學員隨機抽一位，可排除已抽過的；結果同步到舞台與被抽到的學員。 */
  import { locale } from '../i18n';
  import type { RoomClient } from '../room.svelte';
  import { ackMessage } from '../room.svelte';
  import { t } from '../strings';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Toggle from '../ui/Toggle.svelte';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  let fresh = $state(true);
  let busy = $state(false);
  let err = $state('');
  let last = $state<{ name: string; left: number } | null>(null);
  const history = $derived(room.session?.picks ?? []);
  const time = (at: number) =>
    new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  async function pick() {
    busy = true;
    err = '';
    const a = await room.send({ t: 'host.pick', fresh });
    busy = false;
    if (!a.ok) return (err = ackMessage(a));
    const p = room.picked;
    if (p && p.pid === a.id) last = { name: p.name, left: p.left };
  }
</script>

<Dialog bind:open title={t.pick.title}>
  <div class="flex flex-col gap-3">
    {#if last}
      <div class="rounded-xl bg-primary-soft p-4 text-center" role="status" aria-live="polite">
        <div class="text-[length:var(--fs-small)] text-on-primary-soft">🎯 {t.pick.stage}</div>
        <div class="text-[length:var(--fs-h1)] font-bold break-words text-on-primary-soft">{last.name}</div>
        {#if fresh}<div class="text-[length:var(--fs-small)] text-on-primary-soft">
            {t.pick.left(last.left)}
          </div>{/if}
      </div>
    {/if}
    <Toggle label={t.pick.fresh} bind:checked={fresh} />
    <Button size="lg" block disabled={busy} onclick={pick}>{last ? t.pick.again : t.pick.go}</Button>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
    <div class="flex items-center justify-between gap-2">
      <h3 class="m-0 text-[length:var(--fs-body)]">{t.pick.history} ({history.length})</h3>
      {#if history.length}
        <Button variant="ghost" onclick={() => room.send({ t: 'host.pickReset' })}>{t.pick.reset}</Button>
      {/if}
    </div>
    {#if history.length}
      <ol class="m-0 flex max-h-56 list-none flex-col overflow-y-auto p-0">
        {#each history as h, i (h.at + h.pid)}
          <li class="flex min-h-10 items-center gap-2 border-b border-border last:border-0">
            <span class="w-8 text-muted">{history.length - i}.</span>
            <span class="flex-1 break-all">{h.name}</span>
            <span class="text-[length:var(--fs-small)] text-muted">{time(h.at)}</span>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="m-0 text-muted">{t.pick.noHistory}</p>
    {/if}
  </div>
</Dialog>
