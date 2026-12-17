<script lang="ts">
  /**
   * 翻牌的一位數：上半片往下翻過去、下半片接著落下（像車站的翻牌看板），
   * 翻的時候有陰影和反光。still = 小預覽，不翻。
   */
  let { ch, still = false, pop = false }: { ch: string; still?: boolean; pop?: boolean } = $props();

  let shown = $state('');
  let prev = $state('');
  let n = $state(0);
  $effect(() => {
    const c = ch;
    if (c === shown) return;
    prev = shown || c;
    shown = c;
    n++;
  });
</script>

<span class="flap" class:pop>
  <!-- 靜止的上半（新數字）與下半（舊數字，等下半片落下蓋住） -->
  <span class="half top"><span class="txt">{shown}</span></span>
  <span class="half bot"><span class="txt">{still ? shown : prev}</span></span>
  {#if !still}
    {#key n}
      <span class="half top fold"><span class="txt">{prev}</span><i class="shade"></i></span>
      <span class="half bot drop"><span class="txt">{shown}</span><i class="shade"></i></span>
    {/key}
  {/if}
  <span class="hinge"></span>
  <span class="gloss"></span>
</span>

<style>
  .flap {
    position: relative;
    display: inline-block;
    width: 0.8em;
    height: 1.18em;
    border-radius: 0.11em;
    perspective: 3.5em;
    box-shadow:
      0 0.05em 0 var(--c-border),
      0 0.12em 0.25em rgb(0 0 0 / 0.14);
  }
  .half {
    position: absolute;
    left: 0;
    right: 0;
    height: 50%;
    overflow: hidden;
    background: var(--c-surface);
    border: max(1.5px, 0.025em) solid var(--c-border);
  }
  .top {
    top: 0;
    border-radius: 0.11em 0.11em 0 0;
    border-bottom: 0;
    transform-origin: 50% 100%;
    background: linear-gradient(var(--c-surface), color-mix(in srgb, var(--c-surface) 88%, var(--c-text)));
  }
  .bot {
    bottom: 0;
    border-radius: 0 0 0.11em 0.11em;
    border-top: 0;
    transform-origin: 50% 0%;
  }
  .txt {
    position: absolute;
    left: 0;
    right: 0;
    height: 1.18em;
    line-height: 1.18em;
    text-align: center;
    /* 數字字型的字身偏下，往上提一點才會剛好被折線切在中間 */
    transform: translateY(-0.1em);
  }
  .top .txt {
    top: 0;
  }
  .bot .txt {
    bottom: 0;
  }
  .fold {
    z-index: 2;
    animation: fold 0.28s ease-in forwards;
    backface-visibility: hidden;
  }
  .drop {
    z-index: 2;
    transform: rotateX(90deg);
    animation: drop 0.32s 0.27s cubic-bezier(0.3, 1.5, 0.5, 1) forwards;
    backface-visibility: hidden;
  }
  @keyframes fold {
    to {
      transform: rotateX(-90deg);
    }
  }
  @keyframes drop {
    to {
      transform: rotateX(0deg);
    }
  }
  .shade {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .fold .shade {
    background: linear-gradient(transparent, rgb(0 0 0 / 0.25));
    animation: shadeIn 0.28s ease-in forwards;
    opacity: 0;
  }
  .drop .shade {
    background: linear-gradient(rgb(0 0 0 / 0.28), transparent);
    animation: shadeOut 0.32s 0.27s forwards;
  }
  @keyframes shadeIn {
    to {
      opacity: 1;
    }
  }
  @keyframes shadeOut {
    to {
      opacity: 0;
    }
  }
  .hinge {
    position: absolute;
    left: -0.03em;
    right: -0.03em;
    top: calc(50% - 0.012em);
    height: 0.024em;
    min-height: 1.5px;
    background: var(--c-bg);
    z-index: 3;
  }
  .hinge::before,
  .hinge::after {
    content: '';
    position: absolute;
    top: -0.03em;
    width: 0.05em;
    height: 0.09em;
    border-radius: 0.02em;
    background: var(--c-border);
  }
  .hinge::before {
    left: 0;
  }
  .hinge::after {
    right: 0;
  }
  .gloss {
    position: absolute;
    inset: 0;
    border-radius: 0.11em;
    background: linear-gradient(160deg, rgb(255 255 255 / 0.16), transparent 35%);
    pointer-events: none;
    z-index: 4;
  }
  .pop {
    animation: popFlap 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes popFlap {
    0% {
      transform: scale(1.12);
    }
    100% {
      transform: scale(1);
    }
  }
</style>
