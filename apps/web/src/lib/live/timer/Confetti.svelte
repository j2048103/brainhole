<script lang="ts">
  /**
   * 時間到的慶祝：彩帶從中間炸開往下飄，再加幾圈光環。顏色取網站的設計色票。
   * 蓋滿整個畫面、不擋點擊。
   */
  import { onMount } from 'svelte';

  let { seconds = 4.5 }: { seconds?: number } = $props();
  let cv: HTMLCanvasElement;

  onMount(() => {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(cv);
    const pick = (v: string) => css.getPropertyValue(v).trim();
    const COLORS = [
      '--c-primary',
      '--c-highlight',
      '--c-series-2',
      '--c-series-3',
      '--c-series-5',
      '--c-series-6',
    ]
      .map(pick)
      .filter(Boolean);
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const fit = () => {
      const r = cv.getBoundingClientRect();
      w = r.width;
      h = r.height;
      cv.width = Math.max(1, w * dpr);
      cv.height = Math.max(1, h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);

    type P = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      vr: number;
      s: number;
      c: string;
      k: number;
    };
    const parts: P[] = [];
    const burst = (n: number, cx: number, cy: number, power: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.35 + Math.random()) * power;
        parts.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - power * 0.55,
          r: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.4,
          s: (7 + Math.random() * 9) * scale(),
          c: COLORS[i % COLORS.length]!,
          k: Math.random() < 0.3 ? 1 : 0,
        });
      }
    };
    const scale = () => Math.max(0.5, Math.min(2, Math.min(w, h) / 420));
    burst(150, w / 2, h * 0.45, 14 * scale());
    const t2 = setTimeout(() => {
      burst(80, w * 0.2, h * 0.6, 11 * scale());
      burst(80, w * 0.8, h * 0.6, 11 * scale());
    }, 380);

    const t0 = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const age = (t - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      // 光環
      if (age < 1.4) {
        for (let k = 0; k < 3; k++) {
          const a = age - k * 0.18;
          if (a <= 0) continue;
          const rad = a * Math.max(w, h) * 0.55;
          ctx.globalAlpha = Math.max(0, 0.5 - a * 0.42);
          ctx.strokeStyle = COLORS[k]!;
          ctx.lineWidth = 6 * scale();
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.45, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      const fade = Math.max(0, Math.min(1, seconds - age));
      for (const p of parts) {
        p.vy += 0.32 * scale();
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx + Math.sin(age * 3 + p.s) * 0.6;
        p.y += p.vy;
        p.r += p.vr;
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.c;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        if (p.k) {
          ctx.beginPath();
          ctx.arc(0, 0, p.s * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.s / 2, -p.s * 0.3, p.s, p.s * 0.6 * Math.abs(Math.cos(p.r * 2)) + 1);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (age < seconds) raf = requestAnimationFrame(loop);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t2);
      ro.disconnect();
    };
  });
</script>

<canvas bind:this={cv} aria-hidden="true"></canvas>

<style>
  canvas {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    pointer-events: none;
    z-index: 35;
  }
</style>
