<script lang="ts">
  /**
   * 學員：右下角的「回饋」按鈕。點開後一鍵回報節奏（跟得上 / 有點快 / 跟不上）或送表情。
   * 不是對話框，點外側或按 Esc 關閉。
   */
  import Icon from '../ui/Icon.svelte';
  import { EMOTES, PULSE, PULSE_TTL, type Emote, type Pulse } from '@irs/shared';
  import type { RoomClient } from '../room.svelte';
  import { ackMessage } from '../room.svelte';
  import { t } from '../strings';

  let { room }: { room: RoomClient } = $props();
  let open = $state(false);
  let note = $state('');
  let panel = $state<HTMLDivElement>();
  let btn = $state<HTMLButtonElement>();
  let now = $state(Date.now());
  let floats = $state<{ id: number; e: string; x: number }[]>([]);
  let fid = 0;
  let lastEmote = 0;

  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(id);
  });
  // 太久沒更新的回饋講師那邊已經不算，這裡也不要亮
  const mine = $derived(room.myPulse && now - room.myPulse.at < PULSE_TTL ? room.myPulse.v : null);

  $effect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!panel?.contains(el) && !btn?.contains(el)) open = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        open = false;
        btn?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  });

  function flash(msg: string) {
    note = msg;
    setTimeout(() => (note = ''), 1800);
  }
  async function setPulse(v: Pulse) {
    const a = await room.pulse(mine === v ? null : v);
    flash(a.ok ? t.pulse.sent : ackMessage(a));
  }
  function emote(e: Emote) {
    // 房間每 2 秒只收 3 個，前端先擋一下避免白按
    const ts = Date.now();
    if (ts - lastEmote < 500) return;
    lastEmote = ts;
    room.transient({ t: 'emote', e });
    const id = ++fid;
    floats = [...floats, { id, e, x: Math.random() * 60 - 30 }];
    setTimeout(() => (floats = floats.filter((f) => f.id !== id)), 1400);
  }
</script>

{#if room.session?.pulse && room.session.status === 'live'}
  <aside
    aria-label={t.pulse.title}
    class="no-select fixed right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2"
  >
    {#if open}
      <div
        bind:this={panel}
        id="pulse-panel"
        class="w-[min(340px,calc(100vw-32px))] rounded-[var(--radius-lg)] border border-border bg-surface p-4 shadow-xl"
        role="group"
        aria-label={t.pulse.title}
      >
        <h2 class="m-0 text-[length:var(--fs-body)]">{t.pulse.title}</h2>
        <p class="m-0 mt-1 text-[length:var(--fs-small)] text-muted">{t.pulse.hint}</p>
        <div class="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.pulse.title}>
          {#each PULSE as v (v)}
            <button
              type="button"
              role="radio"
              aria-checked={mine === v}
              class="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 font-semibold {mine ===
              v
                ? 'border-primary bg-primary-soft text-on-primary-soft'
                : 'border-border bg-surface-2 text-text'}"
              onclick={() => setPulse(v)}
              ><span class="text-2xl" aria-hidden="true">{t.pulse.icon[v]}</span>{t.pulse[v]}</button
            >
          {/each}
        </div>
        <div class="mt-3 text-[length:var(--fs-small)] text-muted">{t.pulse.emotes}</div>
        <div class="mt-1 grid grid-cols-6 gap-1">
          {#each EMOTES as e (e)}
            <button
              type="button"
              class="min-h-12 rounded-xl border-0 bg-surface-2 text-2xl"
              aria-label="{t.pulse.emotes} {e}"
              onclick={() => emote(e)}>{e}</button
            >
          {/each}
        </div>
        <p class="m-0 mt-2 min-h-5 text-[length:var(--fs-small)] font-semibold text-ok" role="status">
          {note}
        </p>
      </div>
    {/if}
    <div class="relative">
      {#each floats as f (f.id)}
        <span
          class="float pointer-events-none absolute bottom-full left-1/2 text-3xl"
          style="--dx:{f.x}px"
          aria-hidden="true">{f.e}</span
        >
      {/each}
      <button
        bind:this={btn}
        type="button"
        class="flex min-h-14 min-w-14 items-center justify-center gap-2 rounded-full border-0 bg-primary px-4 text-[length:var(--fs-button)] font-bold text-on-primary shadow-lg sm:px-5"
        aria-expanded={open}
        aria-controls="pulse-panel"
        onclick={() => (open = !open)}
        ><span aria-hidden="true"
          >{#if mine}{t.pulse.icon[mine]}{:else}<Icon name="heart" />{/if}</span
        ><!-- 手機上只留圖示，免得蓋住送出按鈕與內容 --><span class="max-sm:sr-only">{t.pulse.open}</span
        ></button
      >
    </div>
  </aside>
{/if}

<style>
  .float {
    animation: up 1.4s ease-out forwards;
  }
  @keyframes up {
    from {
      transform: translate(calc(-50% + var(--dx)), 0) scale(0.8);
      opacity: 1;
    }
    to {
      transform: translate(calc(-50% + var(--dx)), -120px) scale(1.3);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .float {
      animation-duration: 0.6s;
    }
  }
</style>
