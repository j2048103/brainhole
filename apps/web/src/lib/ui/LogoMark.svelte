<script lang="ts">
  /**
   * 標誌：Winnie 的 AI 動態頭像（靜音循環短片，原片處理見 tools/icons/make-logo-video.sh）。
   * 偏好減少動態時只顯示第一格靜態圖。只是裝飾，螢幕閱讀器略過。
   */
  import webm from '../../assets/art/logo-v1.webm';
  import mp4 from '../../assets/art/logo-v1.mp4';
  import poster from '../../assets/art/logo-v1.webp';
  let { size = 40 }: { size?: number } = $props();

  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

{#if still}
  <img src={poster} width={size} height={size} alt="" draggable="false" class="mark" />
{:else}
  <video
    width={size}
    height={size}
    {poster}
    autoplay
    muted
    loop
    playsinline
    disablepictureinpicture
    disableremoteplayback
    preload="auto"
    aria-hidden="true"
    tabindex="-1"
    class="mark"
  >
    <source src={webm} type="video/webm" />
    <source src={mp4} type="video/mp4" />
  </video>
{/if}

<style>
  .mark {
    display: block;
    flex: none;
    border-radius: 50%;
    object-fit: cover;
    pointer-events: none;
    -webkit-user-drag: none;
    -webkit-touch-callout: none;
    box-shadow: 0 0 0 2px var(--c-surface);
  }
</style>
