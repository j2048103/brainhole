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
    children?: Snippet;
  } = $props();
  let svg: SVGSVGElement;
  function pick(e: PointerEvent) {
    if (!onpick) return;
    const r = svg.getBoundingClientRect();
    // 平面在 viewBox 的 (10, 6)–(110, 106)
    const x = ((e.clientX - r.left) / r.width) * 120 - 10;
    const y = ((e.clientY - r.top) / r.height) * 120 - 6;
    onpick(Math.max(0, Math.min(1, x / 100)), Math.max(0, Math.min(1, 1 - y / 100)));
  }
</script>

<svg
  bind:this={svg}
  viewBox="0 0 120 120"
  class="plane mx-auto block w-full {big ? 'max-w-[min(70vh,900px)]' : 'max-w-[460px]'} {onpick
    ? 'cursor-crosshair'
    : ''}"
  role={onpick ? 'button' : 'img'}
  aria-label="{cfg.yLabel} × {cfg.xLabel}"
  onpointerdown={pick}
>
  <rect x="10" y="6" width="100" height="100" rx="2" fill="var(--c-surface-2)" />
  <rect x="60" y="6" width="50" height="50" fill="var(--c-primary-soft)" opacity="0.6" />
  <line x1="60" y1="6" x2="60" y2="106" stroke="var(--c-border)" stroke-width="0.5" />
  <line x1="10" y1="56" x2="110" y2="56" stroke="var(--c-border)" stroke-width="0.5" />
  <g font-size="4.6" fill="var(--c-text-muted)">
    <text x="12" y="11">{cfg.yMax}</text>
    <text x="12" y="104">{cfg.yMin}</text>
    <text x="110" y="112" text-anchor="end">{cfg.xMax}</text>
    <text x="10" y="112">{cfg.xMin}</text>
    <text x="60" y="117" text-anchor="middle" font-weight="700" fill="var(--c-text)">{cfg.xLabel} →</text>
    <text
      x="5"
      y="56"
      text-anchor="middle"
      font-weight="700"
      fill="var(--c-text)"
      transform="rotate(-90 5 56)">{cfg.yLabel} →</text
    >
  </g>
  <g transform="translate(10 6)">{@render children?.()}</g>
</svg>

<style>
  .plane {
    touch-action: manipulation;
  }
</style>
