<script lang="ts">
  /**
   * 彈珠瀑布：彩色彈珠一直從漏斗落下，撞到釘子會發光彈開，掉進底下的格子。
   * 格子裡的彈珠數＝已經過的時間，裝到虛線就是時間到；越接近 0 彈珠掉得越密。
   * still = 設定視窗的小縮圖，只畫一張固定畫面。
   */
  import './roundRect';
  let {
    pct,
    running,
    up,
    still = false,
  }: { pct: number; running: boolean; up: boolean; still?: boolean } = $props();

  type Ball = { x: number; y: number; vx: number; vy: number; c: number; trail: [number, number][] };
  type Bit = { x: number; y: number; vx: number; vy: number; c: number; life: number };

  /** 畫布用自己的座標：寬 82、高 100 */
  const BW = 82;
  const BH = 100;
  const ROWS = 9;
  const PEGS: { x: number; y: number }[] = [];
  for (let r = 0; r < ROWS; r++) {
    const n = r + 3;
    for (let i = 0; i < n; i++) PEGS.push({ x: BW / 2 + (i - (n - 1) / 2) * BW * 0.085, y: 16 + r * 5.2 });
  }
  const PR = 1.4;
  const BR = 1.55;
  const NB = 11;
  const BIN_TOP = 66;
  const BIN_BOT = 97;
  const BIN_W = (BW * 0.84) / NB;
  const BIN0 = BW * 0.08;
  /** 每格最多疊幾排；中間的格子最高，時間到剛好碰到虛線，兩邊矮一點（像鐘形） */
  const PER = Math.max(1, Math.floor(BIN_W / (BR * 2.1)));
  const MAX_ROWS = Math.floor((BIN_BOT - BIN_TOP - BR) / (BR * 1.85)) + 1;
  const SHAPE = Array.from({ length: NB }, (_, i) => 0.25 + 0.75 * Math.exp(-((i - (NB - 1) / 2) ** 2) / 9));

  let canvas: HTMLCanvasElement | undefined = $state();
  let host: HTMLDivElement | undefined = $state();
  let balls: Ball[] = [];
  let bits: Bit[] = [];
  const hits = new Float32Array(PEGS.length);
  let spawnT = 0;
  let partyDone = false;
  let colors: string[] = ['#3d7fd6', '#e0a526', '#8b5cc7', '#e9733a', '#1ea2b8', '#3f9a4a', '#d94a5a'];

  function readColors() {
    if (!host) return;
    const cs = getComputedStyle(host);
    const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
    colors = [
      v('--c-series-2', '#3d7fd6'),
      v('--c-highlight', '#e0a526'),
      v('--c-series-4', '#8b5cc7'),
      v('--c-series-5', '#e9733a'),
      v('--c-series-3', '#1ea2b8'),
      v('--c-ok', '#3f9a4a'),
      v('--c-danger', '#d94a5a'),
    ];
  }

  function step(dt: number) {
    const done = Math.min(1, Math.max(0, 1 - pct));
    if (up) {
      if (!partyDone) {
        partyDone = true;
        // 時間到：格子裡的彈珠全部往上噴
        for (let i = 0; i < 120; i++)
          bits.push({
            x: BIN0 + Math.random() * NB * BIN_W,
            y: BIN_BOT - Math.random() * 28,
            vx: (Math.random() - 0.5) * 50,
            vy: -40 - Math.random() * 60,
            c: i % 7,
            life: 1.6 + Math.random(),
          });
      }
    } else partyDone = false;
    if (running && !up) {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 0.3 - 0.2 * done;
        balls.push({
          x: BW / 2 + (Math.random() - 0.5) * 3,
          y: 10,
          vx: (Math.random() - 0.5) * 20,
          vy: 20,
          c: Math.floor(Math.random() * 7),
          trail: [],
        });
      }
    }
    if (!running && !up) return;
    for (const b of balls) {
      b.vy += 160 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      PEGS.forEach((pg, k) => {
        const dx = b.x - pg.x;
        const dy = b.y - pg.y;
        const d = Math.hypot(dx, dy);
        const m = PR + BR;
        if (d < m && d > 0) {
          const nx = dx / d;
          const ny = dy / d;
          b.x = pg.x + nx * m;
          b.y = pg.y + ny * m;
          const dot = b.vx * nx + b.vy * ny;
          b.vx -= 1.55 * dot * nx;
          b.vy -= 1.55 * dot * ny;
          b.vx = (b.vx + (Math.random() - 0.5) * 30) * 0.8;
          b.vy *= 0.6;
          hits[k] = 1;
        }
      });
      if (b.x < BR + 1) {
        b.x = BR + 1;
        b.vx = Math.abs(b.vx);
      }
      if (b.x > BW - BR - 1) {
        b.x = BW - BR - 1;
        b.vx = -Math.abs(b.vx);
      }
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 6) b.trail.shift();
    }
    balls = balls.filter((b) => b.y < BIN_TOP + 4);
    for (let k = 0; k < hits.length; k++) hits[k] = Math.max(0, hits[k]! - dt * 3);
  }

  function ball(ctx: CanvasRenderingContext2D, x: number, y: number, c: string, glow = 0) {
    ctx.fillStyle = c;
    if (glow) {
      ctx.shadowColor = c;
      ctx.shadowBlur = glow;
    }
    ctx.beginPath();
    ctx.arc(x, y, BR, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(x - BR * 0.35, y - BR * 0.35, BR * 0.32, 0, 7);
    ctx.fill();
  }

  function draw() {
    if (!canvas || !host) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.max(0.5, Math.min(host.clientWidth / BW, host.clientHeight / BH));
    const cw = Math.round(BW * s * dpr);
    const ch = Math.round(BH * s * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      canvas.style.width = `${BW * s}px`;
      canvas.style.height = `${BH * s}px`;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    ctx.clearRect(0, 0, BW, BH);
    const done = up ? 1 : Math.min(1, Math.max(0, 1 - pct));

    // 背板
    const g = ctx.createLinearGradient(0, 0, 0, BH);
    g.addColorStop(0, '#2a2350');
    g.addColorStop(1, '#151233');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(0, 0, BW, BH, 5);
    ctx.fill();
    // 漏斗
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.moveTo(BW * 0.3, 3);
    ctx.lineTo(BW * 0.7, 3);
    ctx.lineTo(BW * 0.54, 11);
    ctx.lineTo(BW * 0.46, 11);
    ctx.closePath();
    ctx.fill();

    // 釘子：被撞到會亮
    PEGS.forEach((pg, k) => {
      const h = hits[k]!;
      ctx.fillStyle = h > 0 ? '#fff6c8' : 'rgba(220,215,255,0.6)';
      ctx.shadowColor = '#ffe27a';
      ctx.shadowBlur = h > 0 ? 6 * h * s : 0;
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, PR * (1 + h * 0.25), 0, 7);
      ctx.fill();
    });
    ctx.shadowBlur = 0;

    // 格子裡的彈珠：數量＝已經過的時間
    for (let i = 0; i < NB; i++) {
      const n = Math.floor(PER * MAX_ROWS * SHAPE[i]! * done);
      for (let k = 0; k < n; k++) {
        const col = k % PER;
        const row = Math.floor(k / PER);
        const y = BIN_BOT - BR - row * BR * 1.85;
        ball(
          ctx,
          BIN0 + i * BIN_W + BR * 1.1 + col * BR * 2.1 + (row % 2) * BR * 0.4,
          y,
          colors[(i * 3 + k) % 7]!,
        );
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 0.35;
    for (let i = 0; i <= NB; i++) {
      ctx.beginPath();
      ctx.moveTo(BIN0 + i * BIN_W, BIN_TOP - 2);
      ctx.lineTo(BIN0 + i * BIN_W, BIN_BOT);
      ctx.stroke();
    }
    // 目標虛線：裝到這裡就是時間到
    ctx.setLineDash([1.6, 1.2]);
    ctx.strokeStyle = 'rgba(255,230,140,0.7)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(BIN0, BIN_TOP);
    ctx.lineTo(BIN0 + NB * BIN_W, BIN_TOP);
    ctx.stroke();
    ctx.setLineDash([]);

    // 掉落中的彈珠（拖著尾巴）
    for (const b of balls) {
      b.trail.forEach(([x, y], i) => {
        ctx.globalAlpha = (i / b.trail.length) * 0.35;
        ctx.fillStyle = colors[b.c]!;
        ctx.beginPath();
        ctx.arc(x, y, BR * (0.4 + i / 12), 0, 7);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ball(ctx, b.x, b.y, colors[b.c]!, 3 * s);
    }
    for (const p of bits) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ball(ctx, p.x, p.y, colors[p.c]!);
    }
    ctx.globalAlpha = 1;
  }

  $effect(() => {
    readColors();
    if (still) {
      balls = [
        { x: 38, y: 24, vx: 0, vy: 0, c: 0, trail: [] },
        { x: 46, y: 36, vx: 0, vy: 0, c: 3, trail: [] },
        { x: 33, y: 48, vx: 0, vy: 0, c: 4, trail: [] },
      ];
      draw();
      const ro = new ResizeObserver(() => draw());
      if (host) ro.observe(host);
      return () => ro.disconnect();
    }
    let raf = 0;
    let last = performance.now();
    let colorT = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      for (const p of bits) {
        p.vy += 120 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      colorT += dt;
      if (colorT > 2) {
        colorT = 0;
        readColors();
      }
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
    filter: drop-shadow(0 0.6cqh 1.4cqh rgb(0 0 0 / 0.25));
  }
</style>
