<script lang="ts">
  /**
   * 彈珠瀑布：彩色彈珠一直從漏斗落下，撞到釘子會發光彈開，掉進底下的格子，真的一顆顆疊上去。
   * 每顆彈珠出發時就決定要去哪一格（照時間該疊到哪裡），落下時被輕輕導過去，落在那一格最上面。
   * 格子裝到虛線就是時間到。
   * still = 設定視窗的小縮圖，只畫一張固定畫面。
   */
  import { untrack } from 'svelte';
  import './roundRect';
  let {
    pct,
    total = 180_000,
    running,
    up,
    still = false,
  }: {
    pct: number;
    /** 這次倒數的總長（毫秒），用來算彈珠多久放一顆 */
    total?: number;
    running: boolean;
    up: boolean;
    still?: boolean;
  } = $props();

  /** bin = 要去的格子；land = 落點（那一格下一個空位） */
  type Ball = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    c: number;
    bin: number;
    trail: [number, number][];
  };
  type Ring = { x: number; y: number; t: number; c: number };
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
  const PR = 1.3;
  const BR = 1.25;
  const NB = 11;
  const BIN_TOP = 66;
  const BIN_BOT = 97;
  const BIN_W = (BW * 0.84) / NB;
  const BIN0 = BW * 0.08;
  /** 每格每排放幾顆、最多疊幾排；中間的格子最高，時間到剛好碰到虛線，兩邊矮一點（像鐘形） */
  const PER = Math.max(1, Math.floor(BIN_W / (BR * 2.1)));
  const ROW_H = BR * 1.85;
  const MAX_ROWS = Math.floor((BIN_BOT - BIN_TOP - BR) / ROW_H) + 1;
  /** 每格第 k 顆的位置 */
  const slot = (i: number, k: number) => {
    const col = k % PER;
    const row = Math.floor(k / PER);
    const x0 = BIN0 + i * BIN_W + (BIN_W - (PER - 1) * BR * 2.1) / 2;
    return { x: x0 + col * BR * 2.1, y: BIN_BOT - BR - row * ROW_H };
  };
  /** 虛線＝中間格子裝滿時最上面那顆的頂端 */
  const LINE_Y = BIN_BOT - BR - (MAX_ROWS - 1) * ROW_H - BR - 0.4;
  const binX = (i: number) => BIN0 + (i + 0.5) * BIN_W;
  const SHAPE = Array.from({ length: NB }, (_, i) => 0.25 + 0.75 * Math.exp(-((i - (NB - 1) / 2) ** 2) / 9));

  let canvas: HTMLCanvasElement | undefined = $state();
  let host: HTMLDivElement | undefined = $state();
  let balls: Ball[] = [];
  let bits: Bit[] = [];
  let rings: Ring[] = [];
  /** 每一格已經疊上去的彈珠顏色 */
  let piles: number[][] = Array.from({ length: NB }, () => []);
  /** 照時間，每一格現在應該有幾顆 */
  const goal = (i: number, done: number) =>
    Math.floor(PER * MAX_ROWS * SHAPE[i]! * Math.min(1, Math.max(0, done)));
  const hits = new Float32Array(PEGS.length);
  let spawnT = 0;
  /** 漏斗裡排隊的彈珠（一直在晃，等著下一顆出發） */
  let queue: number[] = Array.from({ length: 7 }, (_, i) => (i * 3) % 7);
  let clock = 0;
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

  /** 彈珠從漏斗到落地大約要多久（秒），提早出發才會準時疊上去 */
  const FLIGHT = 1.6;
  function step(dt: number) {
    const done = Math.min(1, Math.max(0, 1 - pct));
    const secs = Math.max(1, total / 1000);
    if (up) {
      if (!partyDone) {
        partyDone = true;
        // 時間到：每格補滿，再把彈珠往上噴一下
        for (let i = 0; i < NB; i++)
          while (piles[i]!.length < goal(i, 1)) piles[i]!.push((i * 3 + piles[i]!.length) % 7);
        balls = [];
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
      return;
    }
    partyDone = false;
    // 時間變多（加時、重新開始）：多出來的從上面拿掉
    for (let i = 0; i < NB; i++) {
      const g = goal(i, done);
      while (piles[i]!.length > g + 1) piles[i]!.pop();
    }
    if (!running) return;
    clock += dt;
    // 出發：哪一格最缺就往哪一格（算上已經在路上的）
    spawnT -= dt;
    if (spawnT <= 0) {
      const ahead = done + FLIGHT / secs;
      let best = -1;
      let need = 0;
      for (let i = 0; i < NB; i++) {
        const flying = balls.filter((b) => b.bin === i).length;
        const n = goal(i, ahead) - piles[i]!.length - flying;
        if (n > need) {
          need = n;
          best = i;
        }
      }
      if (best >= 0) {
        spawnT = 0.08;
        queue.push(Math.floor(Math.random() * 7));
        balls.push({
          x: BW / 2 + (Math.random() - 0.5) * 3,
          y: 10,
          vx: (Math.random() - 0.5) * 16,
          vy: 18,
          c: queue.shift()!,
          bin: best,
          trail: [],
        });
      } else spawnT = 0.05;
    }
    const landed: Ball[] = [];
    for (const b of balls) {
      const tx = binX(b.bin);
      const inBin = b.y > BIN_TOP - 3;
      b.vy += 160 * dt;
      if (inBin) {
        // 進了格子：貼著格子中間往下掉
        b.x += (tx - b.x) * Math.min(1, dt * 14);
        b.vx = 0;
      } else {
        // 一路上被輕輕推向要去的格子（釘子還是會讓它彈來彈去）
        b.vx += (tx - b.x) * 9 * dt * Math.min(1, (b.y - 10) / 40);
        b.x += b.vx * dt;
      }
      b.y += b.vy * dt;
      if (!inBin)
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
            b.vx = (b.vx + (Math.random() - 0.5) * 24) * 0.8;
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
      // 落地：碰到這一格最上面那顆的位置就停下來，變成堆裡的一顆
      const sp = slot(b.bin, piles[b.bin]!.length);
      if (inBin && b.y >= sp.y) landed.push(b);
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 6) b.trail.shift();
    }
    for (const b of landed) {
      const sp = slot(b.bin, piles[b.bin]!.length);
      if (sp.y > BIN_TOP - 1) piles[b.bin]!.push(b.c);
      rings.push({ x: sp.x, y: sp.y, t: 0, c: b.c });
    }
    balls = balls.filter((b) => !landed.includes(b));
    for (const r of rings) r.t += dt;
    rings = rings.filter((r) => r.t < 0.45);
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
    // 漏斗裡排隊的彈珠：輕輕晃、往出口擠
    const Q: [number, number][] = [
      [BW * 0.5, 8.6],
      [BW * 0.47, 6.2],
      [BW * 0.53, 6.2],
      [BW * 0.44, 3.9],
      [BW * 0.5, 3.9],
      [BW * 0.56, 3.9],
      [BW * 0.62, 3.9],
    ];
    queue.slice(0, Q.length).forEach((c, i) => {
      const [x, y] = Q[i]!;
      const w = still ? 0 : Math.sin(clock * 7 + i * 1.7) * 0.35;
      ball(ctx, x + w, y + Math.abs(w) * 0.3, colors[c]!);
    });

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

    // 格子裡疊好的彈珠；最上面剛落下的那顆有一圈光
    for (let i = 0; i < NB; i++)
      piles[i]!.forEach((c, k) => {
        const sp = slot(i, k);
        ball(ctx, sp.x, sp.y, colors[c]!);
      });
    for (const r of rings) {
      const k = r.t / 0.45;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = colors[r.c]!;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, BR * (1 + k * 1.6), 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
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
    ctx.moveTo(BIN0, LINE_Y);
    ctx.lineTo(BIN0 + NB * BIN_W, LINE_Y);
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
      const d = Math.min(1, Math.max(0, 1 - pct));
      piles = Array.from({ length: NB }, (_, i) =>
        Array.from({ length: goal(i, d) }, (_, k) => (i * 3 + k) % 7),
      );
      balls = [
        { x: 38, y: 24, vx: 0, vy: 0, c: 0, bin: 5, trail: [] },
        { x: 46, y: 36, vx: 0, vy: 0, c: 3, bin: 6, trail: [] },
        { x: 33, y: 48, vx: 0, vy: 0, c: 4, bin: 4, trail: [] },
      ];
      draw();
      const ro = new ResizeObserver(() => draw());
      if (host) ro.observe(host);
      return () => ro.disconnect();
    }
    // 一打開就照目前時間先疊好（中途打開投影也對得上）
    // （用 untrack：時間每一格都在變，不能讓整個動畫跟著重來）
    untrack(() => {
      const d = up ? 1 : Math.min(1, Math.max(0, 1 - pct));
      piles = Array.from({ length: NB }, (_, i) =>
        Array.from({ length: goal(i, d) }, (_, k) => (i * 3 + k) % 7),
      );
    });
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
