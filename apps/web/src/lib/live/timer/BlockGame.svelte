<script lang="ts">
  /**
   * 方塊消除：自動玩的落下方塊遊戲畫面（照 Winnie 自己做過的方塊倒數改寫）。
   * 10 × 20 棋盤，電腦自己找落點、移動、旋轉、落下、消行；越接近 0 掉得越快、偶爾失誤。
   * 堆太高就整盤清掉重來（倒數不受影響）。右邊一條是剩餘時間，下一塊、消了幾行也在右邊。
   * still = 設定視窗的小縮圖，只畫一張固定畫面。
   */
  import './roundRect';
  import { t } from '../../strings';

  let {
    pct,
    running,
    up,
    still = false,
  }: {
    /** 還剩幾成時間（1 → 0） */
    pct: number;
    running: boolean;
    up: boolean;
    still?: boolean;
  } = $props();

  const W = 10;
  const H = 20;
  /** 畫布的邏輯格數：棋盤 10 格 + 間隔 0.7 + 右欄 4.3 */
  const GW = 15;
  const SHAPES: number[][][] = [
    [[1, 1, 1, 1]],
    [
      [1, 1],
      [1, 1],
    ],
    [
      [0, 1, 0],
      [1, 1, 1],
    ],
    [
      [1, 0, 0],
      [1, 1, 1],
    ],
    [
      [0, 0, 1],
      [1, 1, 1],
    ],
    [
      [0, 1, 1],
      [1, 1, 0],
    ],
    [
      [1, 1, 0],
      [0, 1, 1],
    ],
  ];
  const rot = (m: number[][]) => m[0]!.map((_, c) => m.map((r) => r[c]!).reverse());
  /** 每種形狀的各個方向（去掉重複） */
  const ROTS = SHAPES.map((s) => {
    const out: number[][][] = [s];
    for (let i = 0; i < 3; i++) {
      const n = rot(out[out.length - 1]!);
      if (!out.some((o) => JSON.stringify(o) === JSON.stringify(n))) out.push(n);
    }
    return out;
  });

  type Piece = { k: number; r: number; x: number; y: number; tx: number; tr: number };
  type Bit = { x: number; y: number; vx: number; vy: number; c: number; life: number; s: number };

  let canvas: HTMLCanvasElement | undefined = $state();
  let host: HTMLDivElement | undefined = $state();

  // ---- 遊戲狀態（不需要 Svelte 追蹤，畫布自己畫） ----
  let board = new Int8Array(W * H);
  let cur: Piece | null = null;
  let next = 0;
  let lines = 0;
  let fallT = 0;
  let moveT = 0;
  let clearing: { rows: number[]; t: number } | null = null;
  let wiping = -1;
  let bits: Bit[] = [];
  let shake = 0;
  let bag: number[] = [];
  let partyDone = false;

  const rnd = () => {
    if (!bag.length) bag = [0, 1, 2, 3, 4, 5, 6].sort(() => Math.random() - 0.5);
    return bag.pop()!;
  };
  const shapeOf = (p: { k: number; r: number }) => ROTS[p.k]![p.r % ROTS[p.k]!.length]!;
  function fits(b: Int8Array, m: number[][], x: number, y: number) {
    for (let r = 0; r < m.length; r++)
      for (let c = 0; c < m[0]!.length; c++) {
        if (!m[r]![c]) continue;
        const X = x + c;
        const Y = y + r;
        if (X < 0 || X >= W || Y >= H) return false;
        if (Y >= 0 && b[Y * W + X]) return false;
      }
    return true;
  }
  function place(b: Int8Array, m: number[][], x: number, y: number, v: number) {
    for (let r = 0; r < m.length; r++)
      for (let c = 0; c < m[0]!.length; c++) if (m[r]![c] && y + r >= 0) b[(y + r) * W + x + c] = v;
  }
  const fullRows = (b: Int8Array) => {
    const out: number[] = [];
    for (let y = 0; y < H; y++) {
      let f = true;
      for (let x = 0; x < W; x++) if (!b[y * W + x]) f = false;
      if (f) out.push(y);
    }
    return out;
  };
  function removeRows(b: Int8Array, rows: number[]) {
    const keep: number[] = [];
    for (let y = 0; y < H; y++) if (!rows.includes(y)) keep.push(y);
    const nb = new Int8Array(W * H);
    let ny = H - 1;
    for (let i = keep.length - 1; i >= 0; i--, ny--)
      for (let x = 0; x < W; x++) nb[ny * W + x] = b[keep[i]! * W + x]!;
    return nb;
  }
  /** 盤面評分：消行加分，高度、洞、凹凸扣分 */
  function score(b: Int8Array, cleared: number) {
    let agg = 0;
    let holes = 0;
    let bump = 0;
    let prev = -1;
    for (let x = 0; x < W; x++) {
      let h = 0;
      let seen = false;
      for (let y = 0; y < H; y++) {
        if (b[y * W + x]) {
          if (!seen) h = H - y;
          seen = true;
        } else if (seen) holes++;
      }
      agg += h;
      if (prev >= 0) bump += Math.abs(h - prev);
      prev = h;
    }
    return -0.51 * agg + 0.76 * cleared * 1.6 - 0.36 * holes * 2 - 0.18 * bump;
  }
  /** 電腦找落點；壓力大時偶爾挑次佳的 */
  function plan(k: number, pressure: number) {
    const opts: { r: number; x: number; s: number }[] = [];
    ROTS[k]!.forEach((m, r) => {
      for (let x = -2; x < W; x++) {
        if (!fits(board, m, x, 0)) continue;
        let y = 0;
        while (fits(board, m, x, y + 1)) y++;
        const b = board.slice();
        place(b, m, x, y, 1);
        const full = fullRows(b);
        opts.push({ r, x, s: score(full.length ? removeRows(b, full) : b, full.length) });
      }
    });
    opts.sort((a, b) => b.s - a.s);
    const slip =
      Math.random() < pressure * 0.35 ? Math.min(opts.length - 1, 1 + Math.floor(Math.random() * 3)) : 0;
    return opts[slip] ?? { r: 0, x: 3 };
  }
  function spawn(pressure: number) {
    const k = next;
    next = rnd();
    const p = plan(k, pressure);
    const m = ROTS[k]![0]!;
    const x = Math.floor((W - m[0]!.length) / 2);
    if (!fits(board, m, x, 0)) {
      wiping = 0;
      cur = null;
      return;
    }
    cur = { k, r: 0, x, y: -1, tx: p.x, tr: p.r };
  }
  function burst(x: number, y: number, c: number, n: number, power = 1) {
    for (let i = 0; i < n; i++)
      bits.push({
        x: x + Math.random(),
        y: y + Math.random(),
        vx: (Math.random() - 0.5) * 14 * power,
        vy: (-Math.random() * 12 - 3) * power,
        c,
        life: 0.9 + Math.random() * 0.6,
        s: 0.18 + Math.random() * 0.3,
      });
  }
  function reset() {
    board = new Int8Array(W * H);
    // 開場先放幾排，畫面一開始就像玩到一半
    for (let y = H - 4; y < H; y++)
      for (let x = 0; x < W; x++) if (Math.random() < 0.62) board[y * W + x] = 1 + ((x + y * 3) % 7);
    for (let y = H - 4; y < H; y++) board[y * W + ((y * 7) % W)] = 0;
    cur = null;
    next = rnd();
  }

  /** 每一步（dt 秒） */
  function step(dt: number) {
    const pressure = Math.min(1, Math.max(0, 1 - pct));
    if (up) {
      if (!partyDone) {
        partyDone = true;
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) if (board[y * W + x]) burst(x, y, board[y * W + x]!, 2, 1.4);
        board = new Int8Array(W * H);
        cur = null;
        shake = 0.5;
      }
      return;
    }
    partyDone = false;
    if (!running) return;
    if (wiping >= 0) {
      // 整盤由上往下炸掉，再開新局
      wiping += dt * 40;
      const row = Math.min(H, Math.floor(wiping));
      for (let y = 0; y < row; y++)
        for (let x = 0; x < W; x++)
          if (board[y * W + x]) {
            burst(x, y, board[y * W + x]!, 1);
            board[y * W + x] = 0;
          }
      if (wiping >= H + 6) {
        wiping = -1;
        reset();
      }
      return;
    }
    if (clearing) {
      clearing.t += dt;
      if (clearing.t > 0.32) {
        for (const y of clearing.rows) for (let x = 0; x < W; x++) burst(x, y, board[y * W + x]!, 2);
        board = removeRows(board, clearing.rows);
        lines += clearing.rows.length;
        shake = 0.18 + clearing.rows.length * 0.06;
        clearing = null;
      }
      return;
    }
    if (!cur) {
      spawn(pressure);
      fallT = 0;
      return;
    }
    // 速度：一開始每格約 0.24 秒，最後 0.06 秒
    const gap = 0.24 - 0.18 * Math.pow(pressure, 1.4);
    const moveGap = Math.max(0.05, gap * 0.45);
    moveT += dt;
    if (moveT >= moveGap && cur.y >= 0) {
      moveT = 0;
      const m = shapeOf(cur);
      if (cur.r !== cur.tr && cur.y >= 1) {
        const nr = (cur.r + 1) % ROTS[cur.k]!.length;
        const nm = shapeOf({ k: cur.k, r: nr });
        if (fits(board, nm, cur.x, cur.y)) cur.r = nr;
        else if (fits(board, nm, cur.x - 1, cur.y)) {
          cur.r = nr;
          cur.x--;
        } else cur.tr = cur.r;
      } else if (cur.x !== cur.tx) {
        const nx = cur.x + Math.sign(cur.tx - cur.x);
        if (fits(board, m, nx, cur.y)) cur.x = nx;
        else cur.tx = cur.x;
      }
    }
    fallT += dt;
    // 對準了就加速往下
    const aligned = cur.x === cur.tx && cur.r === cur.tr;
    const g = aligned ? gap * 0.55 : gap;
    while (fallT >= g) {
      fallT -= g;
      const m = shapeOf(cur);
      if (fits(board, m, cur.x, cur.y + 1)) cur.y++;
      else {
        place(board, m, cur.x, cur.y, cur.k + 1);
        if (cur.y < 1) {
          wiping = 0;
          cur = null;
          return;
        }
        shake = 0.08;
        const full = fullRows(board);
        if (full.length) clearing = { rows: full, t: 0 };
        // 堆太高就清盤
        let top = H;
        for (let i = 0; i < W * H; i++)
          if (board[i]) {
            top = Math.floor(i / W);
            break;
          }
        if (!full.length && top < 3) wiping = 0;
        cur = null;
        return;
      }
    }
  }

  // ---- 畫 ----
  let colors: string[] = [];
  let ink = '#222';
  let bar = { ok: '#3a3', mid: '#ca3', low: '#c33', text: '#fff' };
  function readColors() {
    if (!host) return;
    const cs = getComputedStyle(host);
    const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
    colors = [
      '',
      v('--c-series-2', '#3b82f6'),
      v('--c-highlight', '#eab308'),
      v('--c-series-4', '#a855f7'),
      v('--c-series-5', '#f97316'),
      v('--c-series-3', '#0ea5e9'),
      v('--c-ok', '#22c55e'),
      v('--c-danger', '#ef4444'),
    ];
    ink = v('--c-ink', '#1f2937');
    bar = {
      ok: v('--c-ok', '#3a3'),
      mid: v('--c-highlight', '#ca3'),
      low: v('--c-danger', '#c33'),
      text: '#fff',
    };
  }
  function cellRect(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, a = 1) {
    const p = s * 0.06;
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(x + p, y + p, s - 2 * p, s - 2 * p, s * 0.16);
    ctx.fill();
    // 上亮下暗，像糖果一樣
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.roundRect(x + s * 0.16, y + s * 0.14, s * 0.68, s * 0.2, s * 0.1);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + p, y + s * 0.78, s - 2 * p, s * 0.16);
    ctx.globalAlpha = 1;
  }
  function draw(time: number) {
    if (!canvas || !host) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = host.clientWidth;
    const bh = host.clientHeight;
    const s = Math.max(2, Math.min(bw / GW, bh / H));
    const cw = Math.round(s * GW * dpr);
    const ch = Math.round(s * H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      canvas.style.width = `${s * GW}px`;
      canvas.style.height = `${s * H}px`;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s * GW, s * H);
    const sh = shake > 0 ? (Math.random() - 0.5) * s * shake * 1.2 : 0;
    ctx.save();
    ctx.translate(sh, sh * 0.6);

    // 棋盤底：深色遊戲機螢幕，掃描光一直往下走
    const bwid = s * W;
    const grd = ctx.createLinearGradient(0, 0, 0, s * H);
    grd.addColorStop(0, '#1b1f3a');
    grd.addColorStop(1, '#0d1024');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.roundRect(0, 0, bwid, s * H, s * 0.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,160,255,0.08)';
    ctx.lineWidth = 1;
    for (let x = 1; x < W; x++) {
      ctx.beginPath();
      ctx.moveTo(x * s, 0);
      ctx.lineTo(x * s, s * H);
      ctx.stroke();
    }
    for (let y = 1; y < H; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * s);
      ctx.lineTo(bwid, y * s);
      ctx.stroke();
    }
    if (!still) {
      const sy = ((time / 2600) % 1) * s * H;
      const sg = ctx.createLinearGradient(0, sy - s * 3, 0, sy);
      sg.addColorStop(0, 'rgba(120,160,255,0)');
      sg.addColorStop(1, 'rgba(120,160,255,0.10)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, sy - s * 3, bwid, s * 3);
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, bwid, s * H, s * 0.5);
    ctx.clip();
    // 已落地的方塊
    const flash = clearing ? Math.floor(clearing.t * 16) % 2 === 0 : false;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = board[y * W + x]!;
        if (!v) continue;
        if (clearing?.rows.includes(y)) {
          cellRect(ctx, x * s, y * s, s, flash ? '#ffffff' : colors[v]!, 1);
        } else cellRect(ctx, x * s, y * s, s, colors[v]!);
      }
    if (clearing) {
      for (const y of clearing.rows) {
        ctx.fillStyle = `rgba(255,255,255,${0.5 - clearing.t})`;
        ctx.fillRect(0, y * s - s * 0.2, bwid, s * 1.4);
      }
    }
    // 掉落中的方塊：落點影子＋平滑下滑
    if (cur) {
      const m = shapeOf(cur);
      let gy = cur.y;
      while (fits(board, m, cur.x, gy + 1)) gy++;
      const gap = 0.24 - 0.18 * Math.pow(Math.min(1, 1 - pct), 1.4);
      const smooth = fits(board, m, cur.x, cur.y + 1) ? Math.min(1, fallT / gap) : 0;
      for (let r = 0; r < m.length; r++)
        for (let c = 0; c < m[0]!.length; c++) {
          if (!m[r]![c]) continue;
          ctx.strokeStyle = colors[cur.k + 1]!;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = Math.max(1, s * 0.07);
          ctx.beginPath();
          ctx.roundRect((cur.x + c) * s + s * 0.12, (gy + r) * s + s * 0.12, s * 0.76, s * 0.76, s * 0.14);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      ctx.shadowColor = colors[cur.k + 1]!;
      ctx.shadowBlur = s * 0.8;
      for (let r = 0; r < m.length; r++)
        for (let c = 0; c < m[0]!.length; c++)
          if (m[r]![c]) cellRect(ctx, (cur.x + c) * s, (cur.y + r + smooth) * s, s, colors[cur.k + 1]!);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    // 碎片
    for (const b of bits) {
      ctx.globalAlpha = Math.max(0, Math.min(1, b.life));
      ctx.fillStyle = colors[b.c] || '#fff';
      ctx.fillRect(b.x * s, b.y * s, b.s * s, b.s * s);
    }
    ctx.globalAlpha = 1;

    // 右欄：下一塊、消除行數、剩餘時間
    const rx = s * 10.7;
    const rw = s * 4.3;
    ctx.fillStyle = 'rgba(27,31,58,0.92)';
    ctx.beginPath();
    ctx.roundRect(rx, 0, rw, s * 5.2, s * 0.45);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `700 ${s * 0.72}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(t.timer.nextPiece, rx + rw / 2, s * 1.1);
    const nm = ROTS[next]![0]!;
    const ns = s * 0.78;
    const nx = rx + (rw - nm[0]!.length * ns) / 2;
    const bob = still ? 0 : Math.sin(time / 300) * s * 0.12;
    const ny = s * 1.6 + (s * 3.2 - nm.length * ns) / 2 + bob;
    for (let r = 0; r < nm.length; r++)
      for (let c = 0; c < nm[0]!.length; c++)
        if (nm[r]![c]) cellRect(ctx, nx + c * ns, ny + r * ns, ns, colors[next + 1]!);

    ctx.fillStyle = 'rgba(27,31,58,0.92)';
    ctx.beginPath();
    ctx.roundRect(rx, s * 5.7, rw, s * 3, s * 0.45);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `700 ${s * 0.72}px system-ui, sans-serif`;
    ctx.fillText(t.timer.lines, rx + rw / 2, s * 6.8);
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${s * 1.3}px system-ui, sans-serif`;
    ctx.fillText(String(lines), rx + rw / 2, s * 8.2);

    // 剩餘時間條：由上往下慢慢變短
    const ty = s * 9.2;
    const th = s * H - ty;
    ctx.fillStyle = 'rgba(27,31,58,0.92)';
    ctx.beginPath();
    ctx.roundRect(rx, ty, rw, th, s * 0.45);
    ctx.fill();
    const inner = th - s * 0.8;
    const fillH = inner * Math.max(0, Math.min(1, pct));
    const col = pct > 0.5 ? bar.ok : pct > 0.2 ? bar.mid : bar.low;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(rx + s * 1.2, ty + s * 0.4, rw - s * 2.4, inner, s * 0.4);
    ctx.fill();
    if (fillH > 0) {
      ctx.shadowColor = col;
      ctx.shadowBlur = still ? 0 : s * (0.6 + 0.4 * Math.sin(time / 200));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(rx + s * 1.2, ty + s * 0.4 + inner - fillH, rw - s * 2.4, fillH, s * 0.4);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    void ink;
  }

  $effect(() => {
    readColors();
    reset();
    if (still) {
      // 縮圖：固定一個有方塊落下中的畫面
      cur = { k: 2, r: 0, x: 4, y: 6, tx: 4, tr: 0 };
      next = 0;
      lines = 12;
      draw(0);
      const ro = new ResizeObserver(() => draw(0));
      if (host) ro.observe(host);
      return () => ro.disconnect();
    }
    let raf = 0;
    let last = performance.now();
    let colorT = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      step(dt);
      for (const b of bits) {
        b.vy += 30 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
      }
      bits = bits.filter((b) => b.life > 0 && b.y < H + 4);
      shake = Math.max(0, shake - dt);
      colorT += dt;
      if (colorT > 2) {
        colorT = 0;
        readColors();
      }
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="bg-host" bind:this={host}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</div>

<style>
  /* 畫布用絕對定位，才不會把外框撐大（外框變小時畫布才跟得上） */
  .bg-host {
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
