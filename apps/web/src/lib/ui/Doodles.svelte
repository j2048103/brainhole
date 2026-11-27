<script lang="ts">
  /** 首頁背景裝飾：散落的文具插圖（只是裝飾，螢幕閱讀器略過）。 */
  import noteYellow from '../../assets/art/deco-note-yellow.webp';
  import notePeach from '../../assets/art/deco-note-peach.webp';
  import pencil from '../../assets/art/deco-pencil.webp';
  import clip from '../../assets/art/deco-clip.webp';
  import tape from '../../assets/art/deco-tape.webp';
  import star from '../../assets/art/deco-star.webp';
  // w：寬度（px），手機版縮成 m 倍；phone：手機上是否顯示
  const items = [
    { src: noteYellow, w: 120, x: 'left:4%', y: 'top:9%', phone: true },
    { src: clip, w: 56, x: 'right:6%', y: 'top:11%', phone: true },
    { src: star, w: 34, x: 'right:20%', y: 'top:5%', phone: true },
    { src: pencil, w: 120, x: 'left:5%', y: 'bottom:22%', phone: false },
    { src: tape, w: 110, x: 'right:22%', y: 'bottom:12%', phone: false },
    { src: notePeach, w: 130, x: 'right:4%', y: 'bottom:24%', phone: false },
    { src: star, w: 26, x: 'left:11%', y: 'top:48%', phone: false },
  ];
</script>

<div class="doodles" aria-hidden="true">
  {#each items as d, i (i)}
    <img src={d.src} alt="" draggable="false" class:desk={!d.phone} style="{d.x};{d.y};--w:{d.w}px" />
  {/each}
</div>

<style>
  .doodles {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
  }
  img {
    position: absolute;
    width: var(--w);
    height: auto;
    -webkit-user-drag: none;
  }
  @media (max-width: 760px) {
    img {
      width: calc(var(--w) * 0.62);
      opacity: 0.85;
    }
    .desk {
      display: none;
    }
  }
</style>
