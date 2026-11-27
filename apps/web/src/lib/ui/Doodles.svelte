<script lang="ts">
  /** 首頁背景裝飾：散落的便利貼（只是裝飾，螢幕閱讀器略過）。便利貼色票例外可寫色碼。 */
  import { t } from '../strings';
  const notes = [
    { c: '#ffe066', x: '6%', y: '12%', r: -8, txt: t.doodles[0] },
    { c: '#ffab91', x: '78%', y: '9%', r: 6, txt: t.doodles[1] },
    { c: '#a5d6a7', x: '82%', y: '62%', r: -5, txt: t.doodles[2] },
    { c: '#90caf9', x: '4%', y: '68%', r: 7, txt: t.doodles[3] },
  ];
</script>

<div class="doodles" aria-hidden="true">
  {#each notes as n, i (i)}
    <i style="left:{n.x};top:{n.y};background:{n.c};--r:{n.r}deg">{n.txt}</i>
  {/each}
</div>

<style>
  .doodles {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
  }
  i {
    position: absolute;
    width: 116px;
    height: 116px;
    padding: 12px;
    font: 700 18px/1.3 var(--font-display);
    font-style: normal;
    color: #2b2b2b;
    transform: rotate(var(--r));
    box-shadow: 0 6px 14px rgb(60 40 10 / 0.14);
    opacity: 0.9;
  }
  @media (max-width: 760px) {
    i {
      width: 76px;
      height: 76px;
      font-size: 13px;
      padding: 8px;
      opacity: 0.55;
    }
    i:nth-child(n + 3) {
      display: none;
    }
  }
</style>
