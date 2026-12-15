<script lang="ts" module>
  import type { TimerStyle } from '@irs/shared';
  /** 每種樣式縮在角落時的長寬比（寬 / 高） */
  export const ASPECT: Record<TimerStyle, number> = {
    ring: 1,
    flip: 2.3,
    hourglass: 1.55,
    blocks: 1.55,
    frog: 2,
  };
  export const fmtClock = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };
</script>

<script lang="ts">
  /**
   * 視覺化倒數：五種畫面（圓環、沙漏、積木疊高、青蛙跳荷葉、翻牌），全部是自己畫的 SVG。
   * 整個元件依外框大小縮放（container query），全螢幕、角落、設定裡的小預覽都用同一份。
   * 每一格畫面都在動：數字每秒滾動、每秒一圈光波、各畫面有自己的持續動畫；
   * 最後 10 秒數字彈跳發光；時間到放彩帶（party）。顏色隨剩餘時間 綠 → 黃 → 紅。
   * 注意：這裡刻意不理會作業系統的「減少動態效果」（Windows 關掉「動畫效果」就會觸發），
   * 投影倒數的動畫是講師自己選的，Winnie 實測關掉後整個畫面不會動。
   */
  import { t } from '../../strings';
  import { phase, useClock, type TimerState } from './clock.svelte';
  import Digits from './Digits.svelte';
  import FlapDigit from './FlapDigit.svelte';
  import Confetti from './Confetti.svelte';

  let {
    timer,
    style,
    still = false,
    party = false,
  }: {
    timer: TimerState;
    style: TimerStyle;
    /** 小預覽：不跑動畫 */
    still?: boolean;
    /** 時間到放彩帶（舞台用） */
    party?: boolean;
  } = $props();

  const uid = $props.id();
  const c = useClock(() => timer);
  const ph = $derived(phase(c.pct, c.sec, c.up));
  const text = $derived(c.up ? t.timer.up : fmtClock(c.left));
  const moving = $derived(!still && timer.running && !c.up);
  const last10 = $derived(moving && c.sec <= 10);
  /** 這台裝置看著數到 0 才放彩帶 */
  const celebrate = $derived(party && !still && c.up && c.sawEnd);
  /** 已經過了幾毫秒（給連續動畫用） */
  const gone = $derived(Math.max(0, timer.total - c.left));

  /* ---------- 圓環 ---------- */
  const R = 80;
  const CIRC = 2 * Math.PI * R;
  const headA = $derived(-Math.PI / 2 + 2 * Math.PI * c.pct);
  const hx = (a: number, r = R) => 100 + r * Math.cos(a);
  const hy = (a: number, r = R) => 100 + r * Math.sin(a);
  /** 小衛星：每分鐘繞一圈 */
  const satA = $derived(-Math.PI / 2 + ((gone / 60000) % 1) * 2 * Math.PI);

  /* ---------- 沙漏：上面的沙像倒過來的圓錐，剩一半時沙面在 0.7 的高度 ---------- */
  const topH = $derived(120 * Math.sqrt(c.pct));
  const botH = $derived(118 * (1 - Math.sqrt(c.pct)));
  const sandTop = $derived(150 - topH);
  const pileTop = $derived(272 - botH - 4);
  const TWINKLES: [number, number, number][] = [
    [8, 60, 0],
    [190, 120, 0.8],
    [14, 230, 1.6],
    [186, 250, 2.3],
  ];
  const GLINTS: [number, number][] = [
    [120, 200],
    [260, 222],
    [400, 196],
    [470, 226],
    [200, 230],
  ];
  const GRAINS = Array.from({ length: 14 }, (_, i) => ({ dx: ((i * 37) % 7) - 3, d: (i * 0.071) % 1 }));

  /* ---------- 積木：6 × 7 = 42 塊，由下往上蛇行排 ---------- */
  const COLS = 6;
  const ROWS = 7;
  const N = COLS * ROWS;
  const exact = $derived((1 - c.pct) * N);
  const filled = $derived(c.up ? N : Math.min(N, Math.floor(exact)));
  const charge = $derived(c.up ? 0 : exact - Math.floor(exact));
  const BLOCK_COLORS = [
    'var(--c-series-2)',
    'var(--c-series-3)',
    'var(--c-series-4)',
    'var(--c-series-5)',
    'var(--c-series-6)',
    'var(--c-primary)',
  ];
  function cell(i: number) {
    const row = Math.floor(i / COLS);
    const k = i % COLS;
    const col = row % 2 === 0 ? k : COLS - 1 - k;
    return { x: 36 + col * 28, y: 254 - row * 28, fill: BLOCK_COLORS[(i * 5 + row) % 6]! };
  }
  const nextCell = $derived(filled < N ? cell(filled) : null);

  /* ---------- 青蛙：五片荷葉＋對岸，時間到才跳上岸 ---------- */
  const PADS = 5;
  const spot = $derived(c.up ? PADS : Math.min(PADS - 1, Math.floor((1 - c.pct) * PADS)));
  const frogX = $derived(spot === PADS ? 590 : 70 + spot * 100);
  const frogY = $derived(spot === PADS ? 120 : 158);
</script>

{#snippet digits(cls: string)}
  <div class="digits {cls} ph-{ph}">
    {#if c.up}
      <span class="upText" class:still>{text}</span>
    {:else}
      {#key last10 ? c.sec : -1}
        <span class="beat" class:pop={last10}><Digits {text} {last10} {still} /></span>
      {/key}
    {/if}
  </div>
{/snippet}

{#snippet ripple(cx: number, cy: number, r: number)}
  {#if moving}
    {#key c.sec}
      <circle {cx} {cy} {r} class="ripple ph-{ph}" />
    {/key}
  {/if}
{/snippet}

<div
  class="tv motion-ok no-select s-{style} ph-{ph}"
  class:still
  class:moving
  class:last10
  class:done={c.up && !still}
  role="timer"
  aria-live="off"
  aria-label={text}
>
  {#if !still}<div class="aura" aria-hidden="true"></div>{/if}

  {#if style === 'ring'}
    <div class="dial">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id="arc-{uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" class="stop-a" />
            <stop offset="1" class="stop-b" />
          </linearGradient>
          <filter id="glow-{uid}" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.2" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {@render ripple(100, 100, R)}
        {#each { length: 60 } as _, i (i)}
          <line
            x1="100"
            y1={i % 5 === 0 ? 2 : 4}
            x2="100"
            y2="9"
            class="tick"
            class:major={i % 5 === 0}
            class:lit={i / 60 < c.pct}
            transform="rotate({i * 6} 100 100)"
          />
        {/each}
        <circle cx="100" cy="100" r={R} class="track" />
        <circle
          cx="100"
          cy="100"
          r={R}
          class="bar"
          stroke="url(#arc-{uid})"
          stroke-dasharray={CIRC}
          stroke-dashoffset={CIRC * (1 - c.pct)}
          transform="rotate(-90 100 100)"
          filter={still ? undefined : `url(#glow-${uid})`}
        />
        <circle cx="100" cy="100" r="64" class="inner" />
        {#if !still && !c.up}
          <circle cx={hx(satA, 64)} cy={hy(satA, 64)} r="3.2" class="sat" />
          {#each [1, 2, 3, 4, 5, 6] as k (k)}
            <circle
              cx={hx(headA - k * 0.06)}
              cy={hy(headA - k * 0.06)}
              r={5.5 - k * 0.75}
              class="spark ph-{ph}"
              style="opacity:{0.55 - k * 0.08}"
            />
          {/each}
          <circle cx={hx(headA)} cy={hy(headA)} r="13" class="halo ph-{ph}" />
          <circle cx={hx(headA)} cy={hy(headA)} r="7.5" class="head ph-{ph}" />
        {/if}
      </svg>
      {@render digits('in-ring')}
    </div>
  {:else if style === 'flip'}
    <div class="flip ph-{ph}">
      {#if c.up}
        {@render digits('flip-up')}
      {:else}
        {#each text.split('') as ch, i (i)}
          {#if ch === ':'}<span class="colon"><i></i><i></i></span>
          {:else}
            <FlapDigit {ch} {still} />
          {/if}
        {/each}
      {/if}
    </div>
  {:else if style === 'hourglass'}
    <div class="side">
      <svg viewBox="-10 -10 220 320" class="art" aria-hidden="true">
        <defs>
          <clipPath id="hg-top-{uid}"
            ><path d="M50 30 H150 C150 95 108 120 104 150 H96 C92 120 50 95 50 30 Z" /></clipPath
          >
          <clipPath id="hg-bot-{uid}"
            ><path d="M96 150 H104 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 Z" /></clipPath
          >
          <clipPath id="hg-all-{uid}">
            <path
              d="M50 30 H150 C150 95 108 120 104 150 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 C92 120 50 95 50 30 Z"
            />
          </clipPath>
          <linearGradient id="sand-{uid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" class="sand-a" />
            <stop offset="1" class="sand-b" />
          </linearGradient>
        </defs>
        <g class="sway">
          <g class="hg">
            <path
              d="M50 30 H150 C150 95 108 120 104 150 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 C92 120 50 95 50 30 Z"
              class="glass"
            />
            <g clip-path="url(#hg-top-{uid})">
              <path
                d="M40 {sandTop} L{88 - topH * 0.2} {sandTop} Q100 {sandTop + Math.min(14, topH * 0.5)} {112 +
                  topH * 0.2} {sandTop} L160 {sandTop} V152 H40 Z"
                fill="url(#sand-{uid})"
              />
            </g>
            <g clip-path="url(#hg-bot-{uid})">
              <path
                d="M40 272 V{272 - botH + 12} Q100 {272 - botH - 14} 160 {272 - botH + 12} V272 Z"
                fill="url(#sand-{uid})"
              />
            </g>
            {#if moving && c.pct > 0}
              <line x1="100" y1="148" x2="100" y2={pileTop} class="stream" />
              <g style="--fall:{pileTop - 150}px">
                {#each GRAINS as g, i (i)}
                  <circle
                    cx={100 + g.dx * 0.6}
                    cy="150"
                    r="2.4"
                    class="grain"
                    style="animation-delay:{-g.d * 0.7}s"
                  />
                {/each}
              </g>
              {#each [0, 1, 2] as k (k)}
                <circle
                  cx={96 + k * 4}
                  cy={pileTop}
                  r="1.5"
                  class="hopgrain"
                  style="animation-delay:{k * 0.17}s"
                />
              {/each}
            {/if}
            <g clip-path="url(#hg-all-{uid})">
              {#if !still}<rect x="-40" y="20" width="22" height="270" class="shine" />{/if}
            </g>
            <path
              d="M50 30 H150 C150 95 108 120 104 150 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 C92 120 50 95 50 30 Z"
              class="glass-line ph-{ph}"
            />
            <rect x="22" y="10" width="156" height="20" rx="7" class="wood" />
            <rect x="22" y="270" width="156" height="20" rx="7" class="wood" />
            <rect x="30" y="28" width="9" height="244" rx="4" class="wood" />
            <rect x="161" y="28" width="9" height="244" rx="4" class="wood" />
          </g>
        </g>
        {#if !still}
          {#each TWINKLES as [x, y, d], i (i)}
            <path
              d="M{x} {y - 7} L{x + 2} {y - 2} L{x + 7} {y} L{x + 2} {y + 2} L{x} {y + 7} L{x - 2} {y +
                2} L{x - 7} {y} L{x - 2} {y - 2} Z"
              class="twinkle"
              style="animation-delay:{d}s"
            />
          {/each}
        {/if}
      </svg>
      {@render digits('beside')}
    </div>
  {:else if style === 'blocks'}
    <div class="side">
      <svg viewBox="0 -40 240 340" class="art" aria-hidden="true">
        <defs>
          <clipPath id="jar-{uid}"><rect x="26" y="58" width="188" height="230" rx="26" /></clipPath>
        </defs>
        <rect x="26" y="58" width="188" height="230" rx="26" class="jar" />
        {#if !still}
          <g clip-path="url(#jar-{uid})">
            {#each [0, 1, 2, 3, 4] as k (k)}
              <circle
                cx={50 + k * 36}
                cy="290"
                r={3 + (k % 3)}
                class="bubble"
                style="animation-delay:{k * 0.9}s"
              />
            {/each}
          </g>
        {/if}
        {#each { length: filled } as _, i (i)}
          {@const b = cell(i)}
          <g
            class="blk"
            class:drop={!still && i === filled - 1 && !c.up}
            class:dance={c.up && !still}
            style="--from:{-(b.y + 40)}px; animation-delay:{c.up
              ? (i % COLS) * 0.06 + Math.floor(i / COLS) * 0.05
              : 0}s"
          >
            <rect x={b.x} y={b.y} width="26" height="26" rx="5" fill={b.fill} />
            <rect x={b.x + 3} y={b.y + 3} width="20" height="5" rx="2.5" class="shine-b" />
            <circle cx={b.x + 8} cy={b.y + 15} r="1.6" class="face" />
            <circle cx={b.x + 18} cy={b.y + 15} r="1.6" class="face" />
          </g>
        {/each}
        {#if !still && filled > 0 && !c.up}
          {@const b = cell(filled - 1)}
          {#key filled}
            <g class="burst" style="transform-origin:{b.x + 13}px {b.y + 26}px">
              {#each [0, 1, 2, 3, 4, 5, 6, 7] as k (k)}
                <line
                  x1={b.x + 13}
                  y1={b.y + 26}
                  x2={b.x + 13 + Math.cos((k / 8) * Math.PI * 2) * 22}
                  y2={b.y + 26 + Math.sin((k / 8) * Math.PI * 2) * 12}
                  class="ray"
                />
              {/each}
            </g>
          {/key}
        {/if}
        {#if nextCell && !c.up && !still}
          <rect x={nextCell.x} y={nextCell.y} width="26" height="26" rx="5" class="ghost" />
          <g class="hover" style="--x:{nextCell.x - 107}px">
            <g style="transform: translateX(var(--x))">
              <rect x="107" y="-30" width="26" height="26" rx="5" fill={nextCell.fill} class="next" />
              <rect x="107" y="0" width="26" height="4" rx="2" class="charge-bg" />
              <rect x="107" y="0" width={26 * charge} height="4" rx="2" fill={nextCell.fill} />
            </g>
          </g>
        {/if}
        <g clip-path="url(#jar-{uid})">
          {#if !still}<rect x="-30" y="40" width="20" height="260" class="shine" />{/if}
        </g>
        <rect x="26" y="58" width="188" height="230" rx="26" class="jar-line ph-{ph}" />
        <rect x="44" y="40" width="152" height="22" rx="8" class="rim" />
      </svg>
      {@render digits('beside')}
    </div>
  {:else}
    <div class="col">
      {@render digits('above')}
      <svg viewBox="0 0 640 240" class="art wide-art" aria-hidden="true">
        <defs>
          <clipPath id="pond-{uid}"><rect x="0" y="146" width="640" height="94" rx="30" /></clipPath>
        </defs>
        <!-- 天空：太陽、雲 -->
        <g class="sun" style="transform-origin:46px 40px">
          {#each { length: 10 } as _, k (k)}
            <line x1="46" y1="12" x2="46" y2="4" class="ray-sun" transform="rotate({k * 36} 46 40)" />
          {/each}
        </g>
        <circle cx="46" cy="40" r="18" class="sunball" />
        {#if !still}
          <g class="cloud c1"><path d="M0 60 q8 -16 24 -10 q8 -14 26 -6 q16 -2 16 14 z" /></g>
          <g class="cloud c2"><path d="M0 30 q6 -12 18 -8 q8 -10 20 -4 q12 0 12 12 z" /></g>
        {/if}
        <rect x="0" y="146" width="640" height="94" rx="30" class="water" />
        <g clip-path="url(#pond-{uid})">
          {#each [178, 210] as y, k (y)}
            <path
              d="M-80 {y} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0"
              class="wave w{k}"
              class:flow={!still}
            />
          {/each}
          {#if !still}
            {#each GLINTS as [x, y], k (k)}
              <path
                d="M{x - 5} {y} L{x} {y - 3} L{x + 5} {y} L{x} {y + 3} Z"
                class="glint"
                style="animation-delay:{k * 0.6}s"
              />
            {/each}
          {/if}
        </g>
        <path d="M546 240 C546 170 556 118 640 104 V240 Z" class="shore" />
        <path d="M528 150 q4 -26 -2 -44 M536 150 q2 -20 8 -34 M520 152 q-6 -18 -14 -26" class="reed" />
        <line x1="626" y1="106" x2="626" y2="46" class="pole" />
        <path d="M626 46 L600 56 L626 66 Z" class="flag ph-{ph}" style="transform-origin:626px 56px" />
        {#each { length: PADS } as _, i (i)}
          <g
            class="pad"
            class:done={i < spot}
            class:target={!c.up && i === spot + 1}
            style="animation-delay:{i * -0.7}s"
          >
            {#if !c.up && i === spot + 1 && !still}
              <ellipse cx={70 + i * 100} cy="160" rx="48" ry="16" class="pad-glow" />
            {/if}
            <ellipse cx={70 + i * 100} cy="160" rx="42" ry="13" />
            <path d="M{70 + i * 100} 160 l26 -11" class="notch" />
          </g>
        {/each}
        <g class="frog-pos" style="transform: translate({frogX}px, {frogY}px)">
          {#key spot}
            {#if !still && spot > 0}
              <g class="splash">
                <ellipse cx="0" cy="2" rx="30" ry="8" class="splash-ring" />
                {#each [-1, -0.5, 0, 0.5, 1] as d, k (k)}
                  <circle
                    cx={d * 22}
                    cy="0"
                    r="2.6"
                    class="drop-w"
                    style="--dx:{d * 26}px; animation-delay:0.55s"
                  />
                {/each}
              </g>
            {/if}
            <g class:hop={!still && spot > 0} class:party-hop={c.up && !still}>
              <g class="idle" class:still>
                <ellipse cx="-20" cy="-4" rx="11" ry="6" class="frog" />
                <ellipse cx="20" cy="-4" rx="11" ry="6" class="frog" />
                <ellipse cx="0" cy="-20" rx="27" ry="21" class="frog" />
                <ellipse cx="0" cy="-13" rx="16" ry="11" class="belly" />
                <circle cx="-13" cy="-38" r="10" class="frog" />
                <circle cx="13" cy="-38" r="10" class="frog" />
                <g class="eyes" style="transform-origin:0 -38px">
                  <circle cx="-13" cy="-38" r="6.5" class="eye" />
                  <circle cx="13" cy="-38" r="6.5" class="eye" />
                  <circle cx="-12" cy="-37" r="3.2" class="pupil" />
                  <circle cx="14" cy="-37" r="3.2" class="pupil" />
                  <circle cx="-11" cy="-39" r="1.1" class="eye" />
                  <circle cx="15" cy="-39" r="1.1" class="eye" />
                </g>
                <path d="M-9 -24 Q0 -17 9 -24" class="smile" />
                <circle cx="-17" cy="-24" r="3.5" class="cheek" />
                <circle cx="17" cy="-24" r="3.5" class="cheek" />
              </g>
            </g>
          {/key}
          {#if !still}
            <g class="fly">
              <g class="fly-path">
                <ellipse cx="0" cy="0" rx="3.2" ry="2.4" class="fly-body" />
                <ellipse cx="-2" cy="-3" rx="3" ry="2" class="wing" />
                <ellipse cx="2" cy="-3" rx="3" ry="2" class="wing" />
              </g>
            </g>
          {/if}
        </g>
      </svg>
    </div>
  {/if}
  {#if !timer.running && !c.up && !still}<div class="paused">{t.timer.paused}</div>{/if}
</div>
{#if celebrate}<Confetti />{/if}

<style>
  .tv {
    position: relative;
    width: 100%;
    height: 100%;
    container-type: size;
    display: grid;
    place-items: center;
    color: var(--c-text);
    --ph: var(--c-ok);
    --ph-soft: var(--c-ok-soft);
  }
  .tv.ph-mid {
    --ph: var(--c-highlight);
    --ph-soft: var(--c-warn-soft);
  }
  .tv.ph-low {
    --ph: var(--c-danger);
    --ph-soft: var(--c-danger-soft);
  }
  /* 背後一團會呼吸的光暈：最後 10 秒每秒閃一下 */
  .aura {
    position: absolute;
    inset: 4%;
    border-radius: 50%;
    background: radial-gradient(closest-side, var(--ph-soft), transparent);
    opacity: 0.7;
    animation: breathe 4s ease-in-out infinite;
    pointer-events: none;
    transition: background 0.8s;
  }
  .last10 .aura {
    animation: throb 1s ease-out infinite;
    opacity: 1;
  }
  .done .aura {
    animation: throb 0.9s ease-out 3;
  }
  @keyframes breathe {
    50% {
      transform: scale(1.08);
      opacity: 0.95;
    }
  }
  @keyframes throb {
    0% {
      transform: scale(1.12);
      opacity: 1;
    }
    100% {
      transform: scale(0.94);
      opacity: 0.55;
    }
  }

  .digits {
    position: relative;
    font-family: var(--font-display);
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: -0.02em;
    transition: color 0.6s;
  }
  .digits.ph-ok {
    color: var(--c-ok);
  }
  .digits.ph-mid {
    color: var(--c-warn);
  }
  .digits.ph-low {
    color: var(--c-danger);
  }
  .beat {
    display: inline-block;
  }
  .pop {
    animation: pop 0.5s cubic-bezier(0.2, 1.7, 0.4, 1);
  }
  @keyframes pop {
    0% {
      transform: scale(1.4) rotate(-3deg);
    }
    100% {
      transform: scale(1);
    }
  }
  .upText {
    display: inline-block;
    animation:
      slam 0.7s cubic-bezier(0.2, 1.6, 0.4, 1),
      glowBlink 1.2s 0.7s ease-in-out infinite;
  }
  .upText.still {
    animation: none;
  }
  @keyframes slam {
    0% {
      transform: scale(2.4);
      opacity: 0;
      filter: blur(8px);
    }
    100% {
      transform: scale(1);
      opacity: 1;
      filter: blur(0);
    }
  }
  @keyframes glowBlink {
    50% {
      transform: scale(1.06);
      text-shadow: 0 0 0.3em color-mix(in srgb, currentColor 50%, transparent);
    }
  }
  .ripple {
    fill: none;
    stroke: var(--ph);
    stroke-width: 3;
    animation: ripple 1s ease-out forwards;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes ripple {
    0% {
      opacity: 0.7;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: scale(1.22);
    }
  }

  /* ---------- 圓環 ---------- */
  .dial {
    position: relative;
    width: 94cqmin;
    height: 94cqmin;
    display: grid;
    place-items: center;
  }
  .dial svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .tick {
    stroke: var(--c-text);
    opacity: 0.18;
    stroke-width: 1.2;
    stroke-linecap: round;
    transition:
      stroke 0.4s,
      opacity 0.4s;
  }
  .tick.major {
    opacity: 0.35;
    stroke-width: 2;
  }
  .tick.lit {
    stroke: var(--ph);
    opacity: 0.9;
  }
  .track {
    fill: none;
    stroke: var(--c-surface-2);
    stroke-width: 15;
  }
  .inner {
    fill: none;
    stroke: var(--c-border);
    stroke-width: 1;
    stroke-dasharray: 2 5;
  }
  .moving .inner {
    animation: spin 40s linear infinite;
    transform-origin: 100px 100px;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .stop-a {
    stop-color: var(--ph);
    transition: stop-color 0.6s;
  }
  .stop-b {
    stop-color: var(--c-highlight);
  }
  .ph-low .stop-b {
    stop-color: var(--c-primary);
  }
  .bar {
    fill: none;
    stroke-width: 15;
    stroke-linecap: round;
  }
  .sat {
    fill: var(--c-series-2);
  }
  .spark,
  .head,
  .halo {
    fill: var(--ph);
  }
  .head {
    stroke: var(--c-surface);
    stroke-width: 3;
  }
  .halo {
    opacity: 0.35;
    animation: halo 1s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes halo {
    50% {
      transform: scale(1.45);
      opacity: 0.12;
    }
  }
  .in-ring {
    font-size: 21cqmin;
  }
  .in-ring .upText {
    font-size: 0.72em;
  }
  .s-ring .paused {
    bottom: 26cqmin;
  }

  /* ---------- 翻牌 ---------- */
  .flip {
    position: relative;
    display: flex;
    align-items: center;
    gap: 2cqw;
    font-family: var(--font-display);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    font-size: min(24cqw, 62cqh);
    line-height: 1;
    transition: color 0.6s;
  }
  .flip.ph-ok {
    color: var(--c-ok);
  }
  .flip.ph-mid {
    color: var(--c-warn);
  }
  .flip.ph-low {
    color: var(--c-danger);
  }
  .last10 .flip {
    animation: shake 1s ease-in-out infinite;
  }
  @keyframes shake {
    0%,
    100% {
      transform: none;
    }
    8% {
      transform: translateX(-0.02em) rotate(-0.6deg);
    }
    16% {
      transform: translateX(0.02em) rotate(0.6deg);
    }
    24% {
      transform: none;
    }
  }
  .flip-up {
    font-size: 0.62em;
  }
  .colon {
    display: inline-flex;
    flex-direction: column;
    gap: 0.28em;
    padding: 0 0.04em;
  }
  .colon i {
    display: block;
    width: 0.14em;
    height: 0.14em;
    border-radius: 50%;
    background: currentColor;
  }
  .moving .colon i {
    animation: dot 1s ease-in-out infinite;
  }
  @keyframes dot {
    50% {
      transform: scale(0.55);
      opacity: 0.4;
    }
  }

  /* ---------- 沙漏、積木：圖在左、數字在右 ---------- */
  .side {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4cqw;
    width: 100%;
    height: 100%;
  }
  .art {
    height: 94cqh;
    width: auto;
    max-width: 48cqw;
    overflow: visible;
  }
  .beside {
    font-size: min(17cqw, 34cqh);
  }
  .glass {
    fill: var(--c-surface-2);
    opacity: 0.55;
  }
  .glass-line {
    fill: none;
    stroke-width: 4;
    stroke-linejoin: round;
    transition: stroke 0.6s;
  }
  .glass-line.ph-ok,
  .jar-line.ph-ok {
    stroke: var(--c-border);
  }
  .glass-line.ph-mid,
  .jar-line.ph-mid {
    stroke: var(--c-highlight);
  }
  .glass-line.ph-low,
  .jar-line.ph-low {
    stroke: var(--c-danger);
  }
  .sand-a {
    stop-color: var(--c-highlight);
  }
  .sand-b {
    stop-color: var(--c-series-4);
  }
  .stream {
    stroke: var(--c-highlight);
    stroke-width: 2;
    opacity: 0.6;
  }
  .grain {
    fill: var(--c-series-4);
    animation: fall 0.7s linear infinite;
  }
  @keyframes fall {
    0% {
      transform: translateY(0);
      opacity: 0;
    }
    10% {
      opacity: 1;
    }
    100% {
      transform: translateY(var(--fall));
      opacity: 1;
    }
  }
  .hopgrain {
    fill: var(--c-highlight);
    animation: hopg 0.5s ease-out infinite;
  }
  @keyframes hopg {
    0%,
    100% {
      transform: translate(0, 0);
    }
    50% {
      transform: translate(3px, -6px);
    }
  }
  .shine {
    fill: var(--c-surface);
    opacity: 0.45;
    transform: skewX(-18deg);
    animation: sweep 3.6s ease-in-out infinite;
  }
  @keyframes sweep {
    0% {
      transform: translateX(0) skewX(-18deg);
    }
    60%,
    100% {
      transform: translateX(300px) skewX(-18deg);
    }
  }
  .wood {
    fill: var(--c-type-quadrant);
    stroke: var(--c-text);
    stroke-opacity: 0.25;
    stroke-width: 2;
  }
  .sway {
    transform-origin: 100px 150px;
  }
  .moving .sway {
    animation: sway 5s ease-in-out infinite;
  }
  .last10 .sway {
    animation: wobble 0.5s ease-in-out infinite;
  }
  @keyframes sway {
    25% {
      transform: rotate(-2deg);
    }
    75% {
      transform: rotate(2deg);
    }
  }
  @keyframes wobble {
    25% {
      transform: rotate(-4deg);
    }
    75% {
      transform: rotate(4deg);
    }
  }
  .hg {
    transform-origin: 100px 150px;
  }
  .done .hg {
    animation: flipOver 1.1s cubic-bezier(0.5, -0.3, 0.3, 1.3) forwards;
  }
  @keyframes flipOver {
    to {
      transform: rotate(180deg);
    }
  }
  .twinkle {
    fill: var(--c-highlight);
    animation: twinkle 2.4s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes twinkle {
    0%,
    100% {
      transform: scale(0.2) rotate(0deg);
      opacity: 0;
    }
    50% {
      transform: scale(1) rotate(45deg);
      opacity: 1;
    }
  }

  /* 積木 */
  .jar {
    fill: var(--c-surface-2);
    opacity: 0.5;
  }
  .jar-line {
    fill: none;
    stroke-width: 5;
    transition: stroke 0.6s;
  }
  .rim {
    fill: var(--c-surface);
    stroke: var(--c-border);
    stroke-width: 4;
  }
  .shine-b {
    fill: var(--c-surface);
    opacity: 0.4;
  }
  .face {
    fill: var(--c-ink);
    opacity: 0.35;
  }
  .drop {
    animation: drop 0.75s cubic-bezier(0.4, 0, 0.6, 1);
    transform-box: fill-box;
    transform-origin: 50% 100%;
  }
  @keyframes drop {
    0% {
      transform: translateY(var(--from));
    }
    62% {
      transform: translateY(0) scale(1.12, 0.78);
    }
    78% {
      transform: translateY(-10px) scale(0.94, 1.08);
    }
    90% {
      transform: translateY(0) scale(1.04, 0.96);
    }
    100% {
      transform: none;
    }
  }
  .dance {
    animation: dance 0.6s ease-in-out 4 alternate;
    transform-box: fill-box;
    transform-origin: 50% 100%;
  }
  @keyframes dance {
    to {
      transform: translateY(-9px) rotate(4deg);
    }
  }
  .burst {
    animation: burst 0.6s 0.45s ease-out both;
  }
  .ray {
    stroke: var(--c-highlight);
    stroke-width: 3;
    stroke-linecap: round;
  }
  @keyframes burst {
    0% {
      opacity: 0;
      transform: scale(0.2);
    }
    30% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: scale(1.3);
    }
  }
  .ghost {
    fill: none;
    stroke: var(--c-text);
    stroke-opacity: 0.35;
    stroke-width: 2;
    stroke-dasharray: 4 3;
    animation: ghost 1.2s ease-in-out infinite;
  }
  @keyframes ghost {
    50% {
      stroke-opacity: 0.08;
    }
  }
  .hover {
    animation: bob 1.6s ease-in-out infinite;
  }
  @keyframes bob {
    50% {
      transform: translateY(-6px) rotate(0deg);
    }
  }
  .next {
    stroke: var(--c-surface);
    stroke-width: 2;
  }
  .charge-bg {
    fill: var(--c-surface-2);
  }
  .bubble {
    fill: none;
    stroke: var(--c-series-2);
    stroke-opacity: 0.35;
    stroke-width: 1.5;
    animation: rise 4.5s ease-in infinite;
  }
  @keyframes rise {
    0% {
      transform: translateY(0);
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    100% {
      transform: translateY(-220px) translateX(8px);
      opacity: 0;
    }
  }

  /* ---------- 青蛙 ---------- */
  .col {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1cqh;
    width: 100%;
    height: 100%;
  }
  .above {
    font-size: min(16cqw, 30cqh);
  }
  .wide-art {
    width: 100cqw;
    height: auto;
    max-height: 66cqh;
    max-width: none;
  }
  .sunball {
    fill: var(--c-highlight);
  }
  .ray-sun {
    stroke: var(--c-highlight);
    stroke-width: 3;
    stroke-linecap: round;
  }
  .tv:not(.still) .sun {
    animation: spin 18s linear infinite;
  }
  .cloud path {
    fill: var(--c-surface);
    stroke: var(--c-border);
    stroke-width: 1.5;
  }
  .c1 {
    animation: drift 38s linear infinite;
  }
  .c2 {
    animation: drift 55s linear infinite;
    animation-delay: -20s;
  }
  @keyframes drift {
    from {
      transform: translateX(110px);
    }
    to {
      transform: translateX(560px);
    }
  }
  .water {
    fill: var(--c-series-2);
    opacity: 0.22;
  }
  .wave {
    fill: none;
    stroke: var(--c-series-2);
    stroke-opacity: 0.45;
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .wave.flow.w0 {
    animation: flowL 3s linear infinite;
  }
  .wave.flow.w1 {
    animation: flowR 4s linear infinite;
  }
  @keyframes flowL {
    to {
      transform: translateX(-80px);
    }
  }
  @keyframes flowR {
    from {
      transform: translateX(-80px);
    }
    to {
      transform: translateX(0);
    }
  }
  .glint {
    fill: var(--c-surface);
    animation: twinkle 2.2s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  .shore {
    fill: var(--c-series-3);
  }
  .reed {
    fill: none;
    stroke: var(--c-series-3);
    stroke-width: 4;
    stroke-linecap: round;
  }
  .pole {
    stroke: var(--c-text);
    stroke-width: 3;
    opacity: 0.6;
  }
  .flag.ph-ok {
    fill: var(--c-ok);
  }
  .flag.ph-mid {
    fill: var(--c-highlight);
  }
  .flag.ph-low {
    fill: var(--c-danger);
  }
  .tv:not(.still) .flag {
    animation: wave 1.2s ease-in-out infinite;
  }
  @keyframes wave {
    50% {
      transform: skewY(8deg) scaleX(0.9);
    }
  }
  .pad ellipse {
    fill: var(--c-ok);
    stroke: var(--c-text);
    stroke-opacity: 0.18;
    stroke-width: 2;
  }
  .tv:not(.still) .pad {
    animation: padbob 2.8s ease-in-out infinite;
  }
  @keyframes padbob {
    50% {
      transform: translateY(3px);
    }
  }
  .pad .pad-glow {
    fill: none;
    stroke: var(--c-highlight);
    stroke-width: 3;
    animation: glowRing 1.2s ease-in-out infinite;
  }
  @keyframes glowRing {
    50% {
      stroke-opacity: 0.2;
    }
  }
  .notch {
    stroke: var(--c-text);
    stroke-opacity: 0.3;
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .pad.done {
    opacity: 0.45;
  }
  .frog-pos {
    transition: transform 0.7s cubic-bezier(0.4, 0, 0.3, 1);
  }
  .hop {
    animation: hop 0.7s ease-out;
  }
  @keyframes hop {
    0% {
      transform: translateY(0) scale(1.08, 0.86);
    }
    45% {
      transform: translateY(-80px) scale(0.92, 1.1) rotate(-8deg);
    }
    82% {
      transform: translateY(0) scale(1.1, 0.88);
    }
    100% {
      transform: translateY(0);
    }
  }
  .party-hop {
    animation: partyHop 0.6s 0.8s ease-in-out infinite;
  }
  @keyframes partyHop {
    0%,
    100% {
      transform: translateY(0) scale(1.05, 0.92);
    }
    50% {
      transform: translateY(-34px) scale(0.95, 1.06);
    }
  }
  .idle {
    transform-origin: 0 0;
    animation: breatheFrog 2.4s ease-in-out infinite;
  }
  .idle.still {
    animation: none;
  }
  @keyframes breatheFrog {
    50% {
      transform: scale(1.03, 0.97);
    }
  }
  .eyes {
    animation: blink 4.2s infinite;
  }
  .still .eyes {
    animation: none;
  }
  @keyframes blink {
    0%,
    92%,
    100% {
      transform: scaleY(1);
    }
    95% {
      transform: scaleY(0.1);
    }
  }
  .frog {
    fill: var(--c-series-3);
    stroke: var(--c-ink);
    stroke-opacity: 0.35;
    stroke-width: 2;
  }
  .belly {
    fill: var(--c-ok-soft);
  }
  .eye {
    fill: var(--c-surface);
  }
  .pupil {
    fill: var(--c-ink);
  }
  .smile {
    fill: none;
    stroke: var(--c-ink);
    stroke-width: 2;
    stroke-linecap: round;
  }
  .cheek {
    fill: var(--c-primary-soft);
  }
  .splash-ring {
    fill: none;
    stroke: var(--c-series-2);
    stroke-width: 3;
    opacity: 0;
    animation: splash 0.7s 0.55s ease-out;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes splash {
    0% {
      opacity: 0.9;
      transform: scale(0.4);
    }
    100% {
      opacity: 0;
      transform: scale(1.6);
    }
  }
  .drop-w {
    fill: var(--c-series-2);
    opacity: 0;
    animation: droplet 0.6s ease-out;
  }
  @keyframes droplet {
    0% {
      opacity: 1;
      transform: translate(0, 0);
    }
    50% {
      transform: translate(calc(var(--dx) * 0.6), -22px);
    }
    100% {
      opacity: 0;
      transform: translate(var(--dx), 4px);
    }
  }
  .fly-path {
    offset-path: path(
      'M0 -70 C 30 -100, 50 -60, 20 -55 C -10 -50, -40 -95, -20 -105 C 0 -115, -30 -70, 0 -70'
    );
    animation: buzz 3.4s linear infinite;
  }
  @keyframes buzz {
    to {
      offset-distance: 100%;
    }
  }
  .fly-body {
    fill: var(--c-ink);
  }
  .wing {
    fill: var(--c-surface);
    opacity: 0.8;
    animation: flap 0.08s linear infinite alternate;
    transform-box: fill-box;
    transform-origin: center bottom;
  }
  @keyframes flap {
    to {
      transform: scaleY(0.3);
    }
  }

  .paused {
    position: absolute;
    bottom: 2cqh;
    left: 50%;
    transform: translateX(-50%);
    font-weight: 700;
    color: var(--c-text-muted);
    font-size: max(14px, 5cqmin);
  }
  .still *,
  .still {
    animation: none !important;
    transition: none !important;
  }
</style>
