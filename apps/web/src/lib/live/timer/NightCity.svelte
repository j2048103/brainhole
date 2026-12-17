<script lang="ts">
  /**
   * 夜光城市：天空從傍晚慢慢變成深夜，大樓窗戶一格一格亮起來（亮的窗戶數＝已經過的時間），
   * 全部亮完就是時間到。整段一直有煙火、車燈在跑；越接近 0 煙火越密，時間到放一大波。
   * 倒數數字由外層疊在天空上。still = 設定視窗的小縮圖，只畫一張固定畫面。
   */
  import './roundRect';
  let {
    pct,
    running,
    up,
    still = false,
  }: { pct: number; running: boolean; up: boolean; still?: boolean } = $props();

  type Win = { x: number; y: number; o: number; c: number };
  type Bld = { x: number; w: number; h: number; win: Win[]; shade: string };
  type Spark = { x: number; y: number; vx: number; vy: number; l: number };
  type Rocket = { x: number; y: number; ty: number; c: number; st: 0 | 1; parts: Spark[] };

  /** 畫面座標：寬 190、高 100 */
  const VW = 190;
  const VH = 100;
  const GROUND = 86;
  const WIN_COLORS = ['#ffd46b', '#ffe9a8', '#9fe3ff'];
  const FW_COLORS = ['#ff6b8a', '#ffd166', '#7bdff2', '#b388ff', '#8ef0a3', '#ff9f5a'];

  // 固定的城市（每次一樣，看起來不會亂跳）
  const BLDS: Bld[] = [];
  {
    let x = 0;
    let i = 0;
    while (x < VW) {
      const w = 9 + ((i * 37) % 7) * 1.6;
      const h = 22 + ((i * 53) % 9) * 5;
      const win: Win[] = [];
      for (let yy = GROUND - h + 2.6; yy < GROUND - 2.6; yy += 3.2)
        for (let xx = x + 1.6; xx < x + w - 2.2; xx += 2.5)
          win.push({
            x: xx,
            y: yy,
            o: (((xx * 7.13 + yy * 3.71) % 1) + 1) % 1,
            c: (i + Math.floor(yy)) % 5 === 0 ? 2 : (i + Math.floor(xx)) % 2,
          });
      BLDS.push({ x, w, h, win, shade: i % 2 ? '#2b2a4a' : '#24223f' });
      x += w + 0.6;
      i++;
    }
  }
  const ORDER = BLDS.flatMap((b) => b.win).sort((a, b) => a.o - b.o);
  const RANK = new Map(ORDER.map((w, i) => [w, i]));

  let canvas: HTMLCanvasElement | undefined = $state();
  let host: HTMLDivElement | undefined = $state();
  let rockets: Rocket[] = [];
  let fwT = 0;
  let clock = 0;
  let partyDone = false;

  function launch(x = 15 + Math.random() * (VW - 30), ty = 10 + Math.random() * 28) {
    rockets.push({ x, y: GROUND, ty, c: Math.floor(Math.random() * FW_COLORS.length), st: 0, parts: [] });
  }

  function step(dt: number) {
    const done = Math.min(1, Math.max(0, 1 - pct));
    if (up && !partyDone) {
      partyDone = true;
      for (let i = 0; i < 9; i++) launch(10 + (i / 8) * (VW - 20), 8 + Math.random() * 25);
    }
    if (!up) partyDone = false;
    if (!running && !up) return;
    clock += dt;
    fwT -= dt;
    if (fwT <= 0 && !up) {
      fwT = 1.2 - done * 0.8;
      launch();
    }
    for (const f of rockets) {
      if (f.st === 0) {
        f.y -= 80 * dt;
        if (f.y <= f.ty) {
          f.st = 1;
          const n = up ? 80 : 56;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const sp = 14 + Math.random() * 9;
            f.parts.push({ x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, l: 1.5 });
          }
        }
      } else
        for (const q of f.parts) {
          q.vy += 12 * dt;
          q.vx *= 0.985;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.l -= dt;
        }
    }
    rockets = rockets.filter((f) => f.st === 0 || f.parts.some((q) => q.l > 0));
  }

  const mix = (a: number[], b: number[], k: number) =>
    a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(',');

  function draw() {
    if (!canvas || !host) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.max(0.5, Math.min(host.clientWidth / VW, host.clientHeight / VH));
    const cw = Math.round(VW * s * dpr);
    const ch = Math.round(VH * s * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      canvas.style.width = `${VW * s}px`;
      canvas.style.height = `${VH * s}px`;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    const done = up ? 1 : Math.min(1, Math.max(0, 1 - pct));
    const t = still ? 0 : clock;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, VW, VH, 5);
    ctx.clip();
    // 天空：傍晚 → 深夜
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, `rgb(${mix([118, 160, 222], [14, 14, 48], done)})`);
    sky.addColorStop(1, `rgb(${mix([252, 196, 140], [70, 40, 112], done)})`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VW, VH);
    // 星星：天越黑越多
    for (let i = 0; i < 40; i++) {
      const a = Math.min(1, Math.max(0, done * 1.6 - (i % 10) / 10));
      if (a <= 0) continue;
      const x = (i * 47.3) % VW;
      const y = (i * 23.7) % 50;
      ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(t * 2 + i));
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, 0.5, 0.5);
    }
    ctx.globalAlpha = 1;
    // 月亮沿弧線慢慢升起
    const ma = Math.PI * (0.95 - done * 0.75);
    const mx = VW * 0.5 + Math.cos(ma) * VW * 0.42;
    const my = 62 - Math.sin(ma) * 50;
    ctx.fillStyle = '#fff3c4';
    ctx.shadowColor = '#fff3c4';
    ctx.shadowBlur = 14 * s;
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 煙火（在大樓後面）
    for (const f of rockets) {
      const col = FW_COLORS[f.c]!;
      if (f.st === 0) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 0.6, 0, 7);
        ctx.fill();
        ctx.globalAlpha = 0.4;
        ctx.fillRect(f.x - 0.2, f.y, 0.4, 5);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 4 * s;
        for (const q of f.parts) {
          if (q.l <= 0) continue;
          ctx.globalAlpha = Math.min(1, q.l / 1.2);
          ctx.beginPath();
          ctx.arc(q.x, q.y, 0.75, 0, 7);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
    }

    // 大樓與窗戶
    const lit = Math.floor(ORDER.length * done);
    for (const b of BLDS) {
      ctx.fillStyle = b.shade;
      ctx.fillRect(b.x, GROUND - b.h, b.w, b.h);
      for (const w of b.win) {
        const on = RANK.get(w)! < lit;
        if (on) {
          const c = WIN_COLORS[w.c]!;
          ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 3 + w.o * 40);
          ctx.fillStyle = c;
          ctx.shadowColor = c;
          ctx.shadowBlur = 3 * s;
        } else {
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#3a3860';
          ctx.shadowBlur = 0;
        }
        ctx.fillRect(w.x, w.y, 1.4, 1.8);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    // 最新亮起的那扇窗閃一下
    if (!still && lit > 0 && lit < ORDER.length) {
      const w = ORDER[lit - 1]!;
      const k = t % 1;
      const glow = ctx.createRadialGradient(w.x + 0.7, w.y + 0.9, 0, w.x + 0.7, w.y + 0.9, 3 + k * 3);
      glow.addColorStop(0, `rgba(255,236,170,${0.85 * (1 - k)})`);
      glow.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(w.x - 6, w.y - 6, 14, 14);
      ctx.globalAlpha = 1;
    }

    // 馬路與車燈
    ctx.fillStyle = '#1b1a30';
    ctx.fillRect(0, GROUND, VW, VH - GROUND);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 0.6;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    ctx.moveTo(0, 93);
    ctx.lineTo(VW, 93);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 ? -1 : 1;
      const sp = 0.07 + (i % 3) * 0.03;
      let x = ((t * sp + i * 0.17) % 1) * (VW + 30) - 15;
      if (dir < 0) x = VW - x;
      const y = dir > 0 ? 90 : 96;
      const c = dir > 0 ? '#fff6c0' : '#ff6a6a';
      ctx.fillStyle = c;
      ctx.shadowColor = c;
      ctx.shadowBlur = 4 * s;
      ctx.beginPath();
      ctx.arc(x, y, 0.8, 0, 7);
      ctx.arc(x - dir * 2.6, y, 0.8, 0, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  $effect(() => {
    if (still) {
      void pct;
      draw();
      const ro = new ResizeObserver(() => draw());
      if (host) ro.observe(host);
      return () => ro.disconnect();
    }
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="cv-host" bind:this={host}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</div>

<style>
  /* 畫布用絕對定位，才不會把外框撐大（外框變小時畫布才跟得上） */
  .cv-host {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  canvas {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    display: block;
    border-radius: 2cqmin;
    box-shadow: 0 0.6cqh 1.8cqh rgb(0 0 0 / 0.22);
  }
</style>
