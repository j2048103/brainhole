<script lang="ts">
  /**
   * 舞台：大計時器的聲音（只有投影畫面出聲，學員手機和講師控制台不響）。
   * 最後 10 秒滴答、時間到音效、倒數時的背景音樂（最後 10 秒自動轉小聲）。
   * 瀏覽器要點過頁面才能出聲：需要時右下角出現「點一下開啟聲音」。
   */
  import { onDestroy } from 'svelte';
  import type { RoomClient } from '../../room.svelte';
  import { t } from '../../strings';
  import { useClock, type TimerState } from './clock.svelte';
  import * as sound from './sound';

  let { room }: { room: RoomClient } = $props();
  const timer = $derived(room.session?.timer ?? null);
  const look = $derived(room.session?.timerLook);
  const IDLE: TimerState = { total: 0, left: 0, running: false, label: '', big: false, at: 0 };
  const c = useClock(() => timer ?? IDLE);

  let locked = $state(sound.needsTap());
  const wantsSound = $derived(
    !!timer && !!look && (look.tick || look.end !== 'none' || look.music !== 'none'),
  );

  function unlock() {
    sound.unlock();
    setTimeout(() => (locked = sound.needsTap()), 300);
  }

  // 滴答：數字每跳一次響一聲
  let lastSec = -1;
  $effect(() => {
    const s = c.sec;
    if (!timer?.running || !look?.tick || s > 10 || s <= 0 || s === lastSec) return;
    lastSec = s;
    sound.tick(s);
  });

  // 時間到：這台裝置親眼看著數到 0 才響（重新整理時已經是 0 的不響）
  let rang = 0;
  $effect(() => {
    if (!timer || !c.up || rang === timer.at || !look) return;
    rang = timer.at;
    if (!c.sawEnd) return;
    sound.end(look.end);
  });

  // 背景音樂：倒數進行中才放，最後 10 秒轉小聲
  $effect(() => {
    const on = !!timer?.running && !c.up && !!look && look.music !== 'none';
    if (on) sound.music(look!.music);
    else sound.stopMusic();
  });
  $effect(() => {
    sound.duck(c.sec <= 10);
  });

  onDestroy(() => sound.stopMusic());
</script>

<svelte:window onpointerdown={unlock} onkeydown={unlock} />

{#if locked && wantsSound}
  <button type="button" class="no-select tap chip" onclick={unlock}>🔊 {t.timer.tapSound}</button>
{/if}

<style>
  .tap {
    position: fixed;
    left: 2vw;
    bottom: 7vh;
    z-index: 45;
    border: 2px solid var(--c-border);
    background: var(--c-surface);
    color: var(--c-text);
    border-radius: 999px;
    padding: 0.5em 1em;
    font-weight: 700;
    font-size: var(--fs-small);
    box-shadow: var(--shadow);
    cursor: pointer;
  }
</style>
