<script lang="ts">
  import { untrack } from 'svelte';
  /** 講師控制台（第 0 階段：在線人數、廣播、開啟舞台）。 */
  import { onDestroy } from 'svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import { loadToken } from '../lib/api';
  import { RoomClient } from '../lib/room.svelte';

  let { code: codeProp }: { code: string } = $props();
  // 每次換房間都會重建元件（App 的 {#key}），所以只取初始值
  const code = untrack(() => codeProp);
  const host = loadToken(code, 'host');
  const stage = loadToken(code, 'stage');
  const room = host ? new RoomClient(host.token) : null;
  onDestroy(() => room?.close());

  let text = $state('');
  let sending = $state(false);
  let note = $state('');
  const joinUrl = `${location.origin}/j/${code}`;
  const stageUrl = stage ? `${location.origin}/stage/${code}#t=${encodeURIComponent(stage.token)}` : '';

  async function send(e: SubmitEvent) {
    e.preventDefault();
    if (!room || !text.trim()) return;
    sending = true;
    const ok = await room.announce(text.trim());
    sending = false;
    if (ok) {
      text = '';
      note = '已送出';
    } else note = '沒有送出，內容保留，請再試一次';
  }

  async function copyInvite() {
    const msg = `請加入「${room?.title ?? ''}」\n${joinUrl}\n加入碼：${code}`;
    try {
      await navigator.clipboard.writeText(msg);
      note = '邀請文字已複製';
    } catch {
      note = joinUrl;
    }
  }
</script>

{#if !room}
  <main class="mx-auto max-w-md px-4 py-10">
    <Card
      ><h2>沒有這個場次的講師權限</h2>
      <p class="text-muted">請在建立場次的同一台裝置上開啟。</p></Card
    >
  </main>
{:else}
  <ConnectionBanner status={room.status} />
  <main class="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
    <header class="toolbar flex flex-wrap items-center justify-between gap-3">
      <Brand size={36} />
      <div class="flex gap-2">
        <Button variant="secondary" onclick={copyInvite}>複製邀請</Button>
        {#if stageUrl}<Button onclick={() => open(stageUrl, '_blank')}>開啟舞台</Button>{/if}
      </div>
    </header>
    <div class="grid gap-5 md:grid-cols-3">
      <Card>
        <div class="text-muted">場次</div>
        <h2>{room.title}</h2>
        <div class="mt-3 text-muted">加入碼</div>
        <div class="text-[length:var(--fs-h1)] font-bold tracking-[0.2em]">{code}</div>
      </Card>
      <Card>
        <div class="text-muted">在線</div>
        <div class="text-6xl font-bold" aria-live="polite">{room.byRole.participant}</div>
        <div class="text-[length:var(--fs-small)] text-muted">
          學員 · 舞台 {room.byRole.stage} · 講師 {room.byRole.host}
        </div>
      </Card>
      <Card>
        <form class="flex h-full flex-col gap-3" onsubmit={send}>
          <label for="ann" class="font-semibold">廣播給所有人</label>
          <textarea
            id="ann"
            bind:value={text}
            maxlength="280"
            rows="3"
            class="rounded-[var(--radius)] border-2 border-border bg-surface p-3 text-text outline-none focus:border-primary"
          ></textarea>
          <Button type="submit" disabled={sending || !text.trim()}>{sending ? '送出中…' : '送出'}</Button>
          <p class="m-0 min-h-6 text-[length:var(--fs-small)] text-muted" aria-live="polite">{note}</p>
        </form>
      </Card>
    </div>
    <Card>
      <h2 class="mb-3">廣播紀錄</h2>
      {#if room.events.length === 0}<p class="text-muted">還沒有廣播。</p>{/if}
      <ol class="m-0 flex list-none flex-col gap-2 p-0">
        {#each [...room.events].reverse() as e (e.seq)}
          <li class="rounded-xl bg-surface-2 px-4 py-2">
            <span class="text-muted">#{e.seq}</span>
            {e.ev.text}
          </li>
        {/each}
      </ol>
    </Card>
  </main>
{/if}
