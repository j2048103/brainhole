<script lang="ts">
  /**
   * 會動的數字：每一位數換數字時，舊的往上飛走、新的從下面彈上來（帶一點模糊）。
   * last10 = 最後 10 秒：整組數字每秒放大彈一下並發光。
   */
  import { cubicOut, backOut } from 'svelte/easing';

  let { text, last10 = false, still = false }: { text: string; last10?: boolean; still?: boolean } = $props();
  const chars = $derived(text.split(''));

  function rollIn(_: Element) {
    if (still) return { duration: 0 };
    return {
      duration: 420,
      easing: backOut,
      css: (t: number) =>
        `transform: translateY(${(1 - t) * 62}%) scale(${0.7 + 0.3 * t}); opacity:${Math.min(1, t * 1.6)}; filter: blur(${(1 - t) * 5}px)`,
    };
  }
  function rollOut(_: Element) {
    if (still) return { duration: 0 };
    return {
      duration: 320,
      easing: cubicOut,
      css: (t: number) =>
        `transform: translateY(${-(1 - t) * 58}%) scale(${0.75 + 0.25 * t}); opacity:${t}; filter: blur(${(1 - t) * 4}px)`,
    };
  }
</script>

<span class="num" class:last10 class:still>
  {#each chars as ch, i (i)}
    {#if ch === ':'}
      <span class="colon">:</span>
    {:else}
      <span class="slot">
        {#key ch}<span class="ch" in:rollIn out:rollOut>{ch}</span>{/key}
      </span>
    {/if}
  {/each}
</span>

<style>
  .num {
    display: inline-flex;
    align-items: baseline;
  }
  /* 每一位固定一個「0」的寬：換數字（或新舊數字重疊的那一下）都不會讓整組變寬變窄，旁邊的圖就不會左右晃 */
  .slot {
    display: inline-grid;
    width: 1ch;
    justify-items: center;
    overflow: visible;
  }
  .ch {
    grid-area: 1 / 1;
    display: inline-block;
  }
  .colon {
    display: inline-block;
    padding: 0 0.02em;
    animation: tickColon 1s steps(1) infinite;
  }
  .still .colon {
    animation: none;
  }
  @keyframes tickColon {
    50% {
      opacity: 0.35;
    }
  }
  .last10 {
    text-shadow:
      0 0 0.18em color-mix(in srgb, currentColor 55%, transparent),
      0 0 0.5em color-mix(in srgb, currentColor 30%, transparent);
  }
</style>
