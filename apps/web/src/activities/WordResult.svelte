<script lang="ts">
  /** 文字雲：越多人寫的詞字越大，從中心往外螺旋排開；新答案進來時平滑移動。講師點詞可一鍵隱藏。 */
  import type { ActivityInfo, WordAgg } from '@irs/shared';
  import type { RoomClient } from '../lib/room.svelte';
  import { seriesColor } from '../lib/util';
  import { hashIndex, layoutCloud, type CloudLayout } from '../lib/cloud';
  import { t } from '../lib/strings';

  let {
    act,
    agg,
    room,
    host = false,
    big = false,
  }: { act: ActivityInfo; agg: WordAgg | null; room?: RoomClient; host?: boolean; big?: boolean } = $props();

  const words = $derived(agg?.words ?? []);
  const maxN = $derived(Math.max(1, ...words.map((w) => w.n)));

  let svg: SVGSVGElement | undefined = $state();
  /** 字型載入後重量字寬 */
  let fontTick = $state(0);
  let layout: CloudLayout = $state({ items: [], box: { x: -210, y: -80, w: 420, h: 160 } });
  /** 舞台：依可用空間決定長寬比，填滿投影畫面 */
  let boxW = $state(0);
  let boxH = $state(0);
  let prev = new Map<string, { x: number; y: number }>();

  // 量字寬：以 100px 量一次再等比換算，結果快取
  const widths = new Map<string, number>();
  let ctx: CanvasRenderingContext2D | null = null;
  let family = '';
  function measure(text: string, fs: number): number {
    let w100 = widths.get(text);
    if (w100 === undefined) {
      if (!ctx) ctx = document.createElement('canvas').getContext('2d');
      if (ctx) {
        ctx.font = `700 100px ${family}`;
        w100 = ctx.measureText(text).width;
      } else w100 = [...text].length * 100;
      widths.set(text, w100);
    }
    return (w100 * fs) / 100;
  }

  $effect(() => {
    if (!svg) return;
    const fonts = document.fonts;
    const onLoad = () => {
      widths.clear();
      fontTick++;
    };
    fonts?.addEventListener('loadingdone', onLoad);
    void fonts?.ready.then(onLoad);
    return () => fonts?.removeEventListener('loadingdone', onLoad);
  });

  $effect(() => {
    void fontTick;
    if (!svg) return;
    family = getComputedStyle(svg).fontFamily;
    const aspect =
      big && boxW && boxH ? Math.min(3, Math.max(1.3, boxW / boxH)) : boxW && boxW < 500 ? 1.05 : 1.5;
    const next = layoutCloud(words, measure, aspect, prev);
    prev = new Map(next.items.map((i) => [i.w, { x: i.x, y: i.y }]));
    layout = next;
  });

  const color = (w: string, n: number) =>
    n === maxN && maxN > 1 ? 'var(--c-primary)' : seriesColor(1 + hashIndex(w, 5));

  function toggle(w: { w: string; hidden?: boolean }) {
    if (!host || !room) return;
    void room.send({ t: 'host.word', aid: act.id, word: w.w, hidden: !w.hidden });
  }
  function key(e: KeyboardEvent, w: { w: string; hidden?: boolean }) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(w);
    }
  }
</script>

{#if !words.length}
  <p class="py-8 text-center text-muted">{t.wordcloud.empty}</p>
{:else}
  <figure class="m-0 py-2 {big ? 'flex h-full flex-col' : ''}">
    <div class={big ? 'min-h-0 flex-1' : ''} bind:clientWidth={boxW} bind:clientHeight={boxH}>
      <svg
        bind:this={svg}
        class="cloud block w-full {big ? 'h-full' : 'max-h-[60vh]'}"
        viewBox="{layout.box.x} {layout.box.y} {layout.box.w} {layout.box.h}"
        preserveAspectRatio="xMidYMid meet"
        role={host ? 'group' : 'img'}
        aria-label={act.title || t.type.wordcloud}
      >
        {#each layout.items as w (w.w)}
          <g class="word" style="transform:translate({w.x}px,{w.y}px)">
            {#if host}
              <text
                class="pop cursor-pointer {w.hidden ? 'is-hidden' : ''}"
                text-anchor="middle"
                dominant-baseline="central"
                style="font-size:{w.fs}px;fill:{color(w.w, w.n)}"
                role="button"
                tabindex="0"
                aria-pressed={!!w.hidden}
                aria-label="{w.w}{t.misc.paren(w.n)} {w.hidden ? t.host.unhide : t.host.hide}"
                onclick={() => toggle(w)}
                onkeydown={(e) => key(e, w)}><title>{w.w} · {w.n}</title>{w.w}</text
              >
            {:else}
              <text
                class="pop"
                text-anchor="middle"
                dominant-baseline="central"
                style="font-size:{w.fs}px;fill:{color(w.w, w.n)}"><title>{w.w} · {w.n}</title>{w.w}</text
              >
            {/if}
          </g>
        {/each}
      </svg>
    </div>
    <!-- 讀屏用：依人數排序的清單 -->
    <ul class="sr-only" aria-live="polite">
      {#each words.slice(0, 20) as w (w.w)}<li>{w.w}{t.misc.colon}{w.n}</li>{/each}
    </ul>
    <figcaption class="text-center text-muted {big ? 'text-[length:calc(var(--fs-stage-body)*0.6)]' : ''}">
      {agg?.people ?? 0}
      {t.stage.responses}{host ? ` · ${t.wordcloud.hideWord}` : ''}
    </figcaption>
  </figure>
{/if}

<style>
  .cloud {
    font-family: var(--font-display);
    font-weight: 700;
    user-select: none;
    -webkit-user-select: none;
    overflow: visible;
  }
  .word {
    transition: transform 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .word text {
    transition:
      font-size 0.7s cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 0.3s;
    outline: none;
  }
  .word text:focus-visible {
    stroke: var(--c-text);
    stroke-width: 1px;
  }
  .is-hidden {
    opacity: 0.3;
    text-decoration: line-through;
  }
  .pop {
    transform-box: fill-box;
    transform-origin: center;
    animation: pop 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
  }
  @keyframes pop {
    from {
      transform: scale(0.2);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .word,
    .word text,
    .pop {
      transition: none;
      animation: none;
    }
  }
</style>
