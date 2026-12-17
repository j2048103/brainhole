<script lang="ts" module>
  import type { TimerStyle } from '@irs/shared';
  /** 每種樣式縮在角落時的長寬比（寬 / 高） */
  export const ASPECT: Record<TimerStyle, number> = {
    ring: 1,
    flip: 2.3,
    hourglass: 1.55,
    blocks: 1.55,
    marble: 1.6,
    city: 1.9,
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
   * 視覺化倒數：六種畫面（圓環、沙漏、方塊消除、彈珠瀑布、夜光城市、翻牌），全部是自己畫的 SVG。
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
  import BlockGame from './BlockGame.svelte';
  import MarbleFall from './MarbleFall.svelte';
  import NightCity from './NightCity.svelte';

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
  /** 翻牌整排有幾個字寬（em），用來算字級，1:00:00 也不會超出框 */
  const flipW = $derived.by(() => {
    if (c.up) return 3;
    const d = text.replace(/:/g, '').length;
    const k = text.length - d;
    return d * 0.8 + k * 0.3 + (text.length - 1) * 0.07 + 0.15;
  });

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
  const GRAINS = Array.from({ length: 14 }, (_, i) => ({ dx: ((i * 37) % 7) - 3, d: (i * 0.071) % 1 }));
</script>

{#snippet digits(cls: string)}
  <!-- 設定裡的小縮圖只看圖，數字太小反而擠 -->
  {#if !(still && (cls === 'beside' || cls === 'on-sky'))}<div class="digits {cls} ph-{ph}">
      {#if c.up}
        <span class="upText" class:still>{text}</span>
      {:else}
        {#key last10 ? c.sec : -1}
          <span class="beat" class:pop={last10}><Digits {text} {last10} {still} /></span>
        {/key}
      {/if}
    </div>{/if}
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
  style="--len:{text.length}"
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
    <div class="flip ph-{ph}" style="--fw:{flipW}">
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
      <div class="game"><BlockGame pct={c.pct} running={moving} up={c.up} {still} /></div>
      {@render digits('beside')}
    </div>
  {:else if style === 'marble'}
    <div class="side">
      <div class="marble">
        <MarbleFall pct={c.pct} total={timer.total} running={moving} up={c.up} {still} />
      </div>
      {@render digits('beside')}
    </div>
  {:else}
    <div class="city">
      <NightCity pct={c.pct} running={moving} up={c.up} {still} />
      {@render digits('on-sky')}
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
    font-size: min(21cqmin, calc(56cqmin / (var(--len) * 0.6)));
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
    gap: 0.07em;
    font-family: var(--font-display);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    font-size: min(62cqh, calc(92cqw / var(--fw)));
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
    font-size: min(17cqw, 34cqh, calc(42cqw / (var(--len) * 0.6)));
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

  /* 方塊消除 */
  .game {
    height: 94cqh;
    width: min(70.5cqh, 52cqw);
    flex: none;
  }
  /* ---------- 彈珠瀑布 ---------- */
  .marble {
    height: 94cqh;
    width: min(77cqh, 50cqw);
    flex: none;
  }
  /* ---------- 夜光城市：數字疊在天空上 ---------- */
  .city {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .on-sky {
    position: absolute;
    left: 0;
    right: 0;
    top: 26%;
    translate: 0 -50%;
    text-align: center;
    font-size: min(15cqw, 26cqh, calc(80cqw / (var(--len) * 0.6)));
    color: #fff !important;
    text-shadow:
      0 0 0.15em var(--ph),
      0 0.04em 0.1em rgb(0 0 0 / 0.4);
  }
</style>
