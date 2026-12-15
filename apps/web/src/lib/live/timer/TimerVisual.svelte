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
   * 最後 10 秒數字每跳一下就彈一下；顏色隨剩餘時間 綠 → 黃 → 紅。
   */
  import { t } from '../../strings';
  import { phase, useClock, type TimerState } from './clock.svelte';

  let {
    timer,
    style,
    still = false,
  }: {
    timer: TimerState;
    style: TimerStyle;
    /** 小預覽：不跑動畫 */
    still?: boolean;
  } = $props();

  const uid = $props.id();
  const c = useClock(() => timer);
  const ph = $derived(phase(c.pct, c.sec, c.up));
  const text = $derived(c.up ? t.timer.up : fmtClock(c.left));
  const pop = $derived(!still && timer.running && !c.up && c.sec <= 10);
  const moving = $derived(!still && timer.running && !c.up);

  /* 圓環 */
  const R = 84;
  const CIRC = 2 * Math.PI * R;

  /* 沙漏：上面的沙像倒過來的圓錐，剩一半時沙面在 0.7 的高度 */
  const topH = $derived(120 * Math.sqrt(c.pct));
  const botH = $derived(118 * (1 - Math.sqrt(c.pct)));

  /* 積木：6 × 7 = 42 塊，由下往上蛇行排 */
  const COLS = 6;
  const ROWS = 7;
  const N = COLS * ROWS;
  const filled = $derived(c.up ? N : Math.min(N, Math.floor((1 - c.pct) * N)));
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

  /* 青蛙：五片荷葉＋對岸，時間到才跳上岸 */
  const PADS = 5;
  const spot = $derived(c.up ? PADS : Math.min(PADS - 1, Math.floor((1 - c.pct) * PADS)));
  const frogX = $derived(spot === PADS ? 590 : 70 + spot * 100);
  const frogY = $derived(spot === PADS ? 120 : 158);
</script>

{#snippet digits(cls: string)}
  <div class="digits {cls} ph-{ph}" class:up={c.up && !still}>
    {#key pop ? c.sec : -1}<span class:pop>{text}</span>{/key}
  </div>
{/snippet}

<div class="tv no-select s-{style}" class:still role="timer" aria-live="off" aria-label={text}>
  {#if style === 'ring'}
    <div class="dial">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {#each { length: 60 } as _, i (i)}
          <line
            x1="100"
            y1={i % 5 === 0 ? 4 : 6}
            x2="100"
            y2="10"
            class="tick"
            class:major={i % 5 === 0}
            transform="rotate({i * 6} 100 100)"
          />
        {/each}
        <circle cx="100" cy="100" r={R} class="track" />
        <circle
          cx="100"
          cy="100"
          r={R}
          class="bar ph-{ph}"
          stroke-dasharray={CIRC}
          stroke-dashoffset={CIRC * (1 - c.pct)}
          transform="rotate(-90 100 100)"
        />
      </svg>
      {@render digits('in-ring')}
    </div>
  {:else if style === 'flip'}
    <div class="flip ph-{ph}" class:up={c.up && !still}>
      {#if c.up}
        <span class="leaf wide">{text}</span>
      {:else}
        {#each text.split('') as ch, i (i)}
          {#if ch === ':'}<span class="colon">:</span>
          {:else}
            <span class="leaf">
              {#key ch}<span class="face" class:turn={!still} class:pop={pop && i === text.length - 1}
                  >{ch}</span
                >{/key}
            </span>
          {/if}
        {/each}
      {/if}
    </div>
  {:else if style === 'hourglass'}
    <div class="side">
      <svg viewBox="0 0 200 300" class="art" class:wobble={pop} aria-hidden="true">
        <defs>
          <clipPath id="hg-top-{uid}"
            ><path d="M50 30 H150 C150 95 108 120 104 150 H96 C92 120 50 95 50 30 Z" /></clipPath
          >
          <clipPath id="hg-bot-{uid}"
            ><path d="M96 150 H104 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 Z" /></clipPath
          >
        </defs>
        <path
          d="M50 30 H150 C150 95 108 120 104 150 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 C92 120 50 95 50 30 Z"
          class="glass"
        />
        <g clip-path="url(#hg-top-{uid})">
          <rect x="40" y={150 - topH} width="120" height={topH + 2} class="sand" />
        </g>
        <g clip-path="url(#hg-bot-{uid})">
          <path
            d="M40 272 V{272 - botH + 12} Q100 {272 - botH - 14} 160 {272 - botH + 12} V272 Z"
            class="sand"
          />
        </g>
        {#if moving && c.pct > 0}
          <line x1="100" y1="148" x2="100" y2={268 - botH} class="stream" />
        {/if}
        <path
          d="M50 30 H150 C150 95 108 120 104 150 C108 180 150 205 150 270 H50 C50 205 92 180 96 150 C92 120 50 95 50 30 Z"
          class="glass-line ph-{ph}"
        />
        <rect x="22" y="10" width="156" height="20" rx="7" class="wood" />
        <rect x="22" y="270" width="156" height="20" rx="7" class="wood" />
        <rect x="30" y="28" width="9" height="244" rx="4" class="wood" />
        <rect x="161" y="28" width="9" height="244" rx="4" class="wood" />
      </svg>
      {@render digits('beside')}
    </div>
  {:else if style === 'blocks'}
    <div class="side">
      <svg viewBox="0 0 240 300" class="art" aria-hidden="true">
        <rect x="26" y="58" width="188" height="230" rx="26" class="jar" />
        {#each { length: filled } as _, i (i)}
          {@const b = cell(i)}
          <g class:drop={!still && i === filled - 1} style="--from:{-(b.y + 30)}px">
            <rect x={b.x} y={b.y} width="26" height="26" rx="5" fill={b.fill} />
            <rect x={b.x + 3} y={b.y + 3} width="20" height="5" rx="2.5" class="shine" />
          </g>
        {/each}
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
        <rect x="0" y="146" width="640" height="94" rx="30" class="water" />
        <g clip-path="url(#pond-{uid})">
          {#each [178, 210] as y, k (y)}
            <path
              d="M-40 {y} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0"
              class="wave"
              class:flow={moving}
              style="animation-delay:{k * -1.5}s"
            />
          {/each}
        </g>
        <path d="M546 240 C546 170 556 118 640 104 V240 Z" class="shore" />
        <path d="M528 150 q4 -26 -2 -44 M536 150 q2 -20 8 -34 M520 152 q-6 -18 -14 -26" class="reed" />
        <line x1="626" y1="106" x2="626" y2="46" class="pole" />
        <path d="M626 46 L600 56 L626 66 Z" class="flag ph-{ph}" />
        {#each { length: PADS } as _, i (i)}
          <g class="pad" class:done={i < spot}>
            <ellipse cx={70 + i * 100} cy="160" rx="42" ry="13" />
            <path d="M{70 + i * 100} 160 l26 -11" class="notch" />
          </g>
        {/each}
        <g class="frog-pos" style="transform: translate({frogX}px, {frogY}px)">
          {#key spot}
            <g class:hop={!still && spot > 0}>
              <ellipse cx="-20" cy="-4" rx="11" ry="6" class="frog" />
              <ellipse cx="20" cy="-4" rx="11" ry="6" class="frog" />
              <ellipse cx="0" cy="-20" rx="27" ry="21" class="frog" />
              <ellipse cx="0" cy="-13" rx="16" ry="11" class="belly" />
              <circle cx="-13" cy="-38" r="10" class="frog" />
              <circle cx="13" cy="-38" r="10" class="frog" />
              <circle cx="-13" cy="-38" r="6.5" class="eye" />
              <circle cx="13" cy="-38" r="6.5" class="eye" />
              <circle cx="-12" cy="-37" r="3.2" class="pupil" />
              <circle cx="14" cy="-37" r="3.2" class="pupil" />
              <path d="M-9 -24 Q0 -17 9 -24" class="smile" />
              <circle cx="-17" cy="-24" r="3.5" class="cheek" />
              <circle cx="17" cy="-24" r="3.5" class="cheek" />
            </g>
          {/key}
        </g>
      </svg>
    </div>
  {/if}
  {#if !timer.running && !c.up && !still}<div class="paused">{t.timer.paused}</div>{/if}
</div>

<style>
  .tv {
    position: relative;
    width: 100%;
    height: 100%;
    container-type: size;
    display: grid;
    place-items: center;
    color: var(--c-text);
  }
  .digits {
    font-family: var(--font-display);
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: -0.02em;
  }
  .digits span {
    display: inline-block;
  }
  .ph-ok.digits,
  .flip.ph-ok {
    color: var(--c-ok);
  }
  .ph-mid.digits,
  .flip.ph-mid {
    color: var(--c-warn);
  }
  .ph-low.digits,
  .flip.ph-low {
    color: var(--c-danger);
  }
  .up {
    animation: blink 1s ease-in-out infinite;
  }
  .pop {
    animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes pop {
    0% {
      transform: scale(1.38);
    }
    100% {
      transform: scale(1);
    }
  }
  @keyframes blink {
    50% {
      opacity: 0.35;
    }
  }

  /* 圓環 */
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
  }
  .tick {
    stroke: var(--c-text);
    opacity: 0.22;
    stroke-width: 1.2;
  }
  .tick.major {
    opacity: 0.45;
    stroke-width: 2;
  }
  .track {
    fill: none;
    stroke: var(--c-surface-2);
    stroke-width: 14;
  }
  .bar {
    fill: none;
    stroke-width: 14;
    stroke-linecap: round;
    transition:
      stroke-dashoffset 0.3s linear,
      stroke 0.6s;
  }
  .bar.ph-ok {
    stroke: var(--c-ok);
  }
  .bar.ph-mid {
    stroke: var(--c-highlight);
  }
  .bar.ph-low {
    stroke: var(--c-danger);
  }
  .in-ring {
    font-size: 21cqmin;
  }
  .in-ring.up {
    font-size: 15cqmin;
  }
  .s-ring .paused {
    bottom: 26cqmin;
  }

  /* 翻牌 */
  .flip {
    display: flex;
    align-items: center;
    gap: 2cqw;
    font-family: var(--font-display);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    font-size: min(24cqw, 62cqh);
    line-height: 1;
    perspective: 600px;
  }
  .leaf {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 0.78em;
    height: 1.16em;
    border-radius: 0.1em;
    background: var(--c-surface);
    border: max(2px, 0.03em) solid var(--c-border);
    box-shadow: 0 0.06em 0 var(--c-border);
    overflow: hidden;
  }
  .leaf.wide {
    width: auto;
    padding: 0 0.25em;
    font-size: 0.7em;
    height: 1.4em;
  }
  .leaf::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: max(2px, 0.025em);
    background: var(--c-bg);
    opacity: 0.9;
  }
  .face {
    display: inline-block;
  }
  .face.turn {
    animation: turn 0.38s ease-out;
    transform-origin: 50% 50%;
  }
  .face.turn.pop {
    animation:
      turn 0.38s ease-out,
      pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes turn {
    0% {
      transform: rotateX(-88deg);
      opacity: 0.3;
    }
    100% {
      transform: rotateX(0);
      opacity: 1;
    }
  }
  .colon {
    width: 0.3em;
    text-align: center;
    margin-top: -0.08em;
  }

  /* 沙漏、積木：圖在左、數字在右 */
  .side {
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
  .sand {
    fill: var(--c-highlight);
  }
  .stream {
    stroke: var(--c-highlight);
    stroke-width: 3.5;
    stroke-dasharray: 5 6;
    animation: pour 0.5s linear infinite;
  }
  @keyframes pour {
    to {
      stroke-dashoffset: -11;
    }
  }
  .wood {
    fill: var(--c-type-quadrant);
    stroke: var(--c-text);
    stroke-opacity: 0.25;
    stroke-width: 2;
  }
  .wobble {
    animation: wobble 1s ease-in-out infinite;
    transform-origin: 50% 50%;
    transform-box: fill-box;
  }
  @keyframes wobble {
    25% {
      transform: rotate(-3deg);
    }
    75% {
      transform: rotate(3deg);
    }
  }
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
  .shine {
    fill: var(--c-surface);
    opacity: 0.35;
  }
  .drop {
    animation: drop 0.7s cubic-bezier(0.3, 0, 0.5, 1);
  }
  @keyframes drop {
    0% {
      transform: translateY(var(--from));
    }
    70% {
      transform: translateY(0);
    }
    82% {
      transform: translateY(-7px);
    }
    100% {
      transform: translateY(0);
    }
  }

  /* 青蛙 */
  .col {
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
  .wave.flow {
    animation: flow 3s linear infinite;
  }
  @keyframes flow {
    to {
      transform: translateX(-80px);
    }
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
  .pad ellipse {
    fill: var(--c-ok);
    stroke: var(--c-text);
    stroke-opacity: 0.18;
    stroke-width: 2;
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
      transform: translateY(0) scale(1.05, 0.9);
    }
    45% {
      transform: translateY(-70px) scale(0.95, 1.08);
    }
    85% {
      transform: translateY(0) scale(1.06, 0.92);
    }
    100% {
      transform: translateY(0);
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
  @media (prefers-reduced-motion: reduce) {
    .tv * {
      animation: none !important;
      transition: none !important;
    }
  }
</style>
