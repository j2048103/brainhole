<script lang="ts">
  /** 象限矩陣的平面（學員作答與結果共用）：四象限、軸名與兩端標籤。座標 0–1，左下是 (0, 0)。 */
  import type { QuadrantConfig } from '@irs/shared';
  import type { Snippet } from 'svelte';

  let {
    cfg,
    big = false,
    onpick,
    children,
  }: {
    cfg: QuadrantConfig;
    big?: boolean;
    onpick?: (x: number, y: number) => void;
    children?: Snippet<[number]>;
  } = $props();
  /** 平面寬度（viewBox 單位，高固定 100）：投影時做成寬的，才填得滿 16:9 */
  const W = $derived(big ? 170 : 100);
  let svg: SVGSVGElement;
  function pick(e: PointerEvent) {
    if (!onpick) return;
    const r = svg.getBoundingClientRect();
    // 平面在 viewBox 的 (10, 6)–(10 + W, 106)
    const x = ((e.clientX - r.left) / r.width) * (W + 20) - 10;
    const y = ((e.clientY - r.top) / r.height) * 120 - 6;
    onpick(Math.max(0, Math.min(1, x / W)), Math.max(0, Math.min(1, 1 - y / 100)));
  }
</script>

<svg
  bind:this={svg}
  viewBox="0 0 {W + 20} 120"
  class="plane mx-auto block w-full {big ? 'big' : 'max-w-[460px]'} {onpick ? 'cursor-crosshair' : ''}"
  role={onpick ? 'button' : 'img'}
  aria-label="{cfg.yLabel} × {cfg.xLabel}"
  onpointerdown={pick}
>
  <rect x="10" y="6" width={W} height="100" rx="2" style:fill="var(--c-surface-2)" />
  <rect x={10 + W / 2} y="6" width={W / 2} height="50" style:fill="var(--c-primary-soft)" opacity="0.6" />
  <line x1={10 + W / 2} y1="6" x2={10 + W / 2} y2="106" style:stroke="var(--c-border)" stroke-width="0.5" />
  <line x1="10" y1="56" x2={10 + W} y2="56" style:stroke="var(--c-border)" stroke-width="0.5" />
  <g font-size={big ? 5.4 : 4.6} style:fill="var(--c-text-muted)">
    <text x="12" y={big ? 12 : 11}>{cfg.yMax}</text>
    <text x="12" y="104">{cfg.yMin}</text>
    <text x={10 + W} y={big ? 112.5 : 112} text-anchor="end">{cfg.xMax}</text>
    <text x="10" y={big ? 112.5 : 112}>{cfg.xMin}</text>
    <text
      x={10 + W / 2}
      y={big ? 118.5 : 117}
      text-anchor="middle"
      font-weight="700"
      style:fill="var(--c-text)">{cfg.xLabel} →</text
    >
    <text
      x="5"
      y="56"
      text-anchor="middle"
      font-weight="700"
      style:fill="var(--c-text)"
      transform="rotate(-90 5 56)">{cfg.yLabel} →</text
    >
  </g>
  <g transform="translate(10 6)">{@render children?.(W)}</g>
</svg>

<style>
  .plane {
    touch-action: manipulation;
  }
  /* 投影：盡量填滿舞台下方的空間（人數說明放右邊） */
  .plane.big {
    max-width: min(calc(100cqw - 9em), calc(100cqh * 190 / 120));
    margin: 0;
  }
</style>
