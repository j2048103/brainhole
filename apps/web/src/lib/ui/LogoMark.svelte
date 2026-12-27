<script lang="ts">
  /**
   * 標誌。圖從品牌資料夾來（$brand）；分享版的使用者換過圖示時用他自己的圖。
   * irs.winnie.tw 是 Winnie 的 AI 動態頭像（靜音循環短片，原片處理見 tools/icons/make-logo-video.sh）。
   * 動作很輕（眨眼、燈泡亮），Winnie 要求一律播放：Windows 關掉「動畫效果」時瀏覽器會回報
   * 減少動態，原本只顯示靜態圖，大家都看不到動畫。只是裝飾，螢幕閱讀器略過。
   */
  import { logoVideo, mascot } from '$brand';
  import { site } from '../site';
  let { size = 40 }: { size?: number } = $props();

  /** 確保靜音後自動播放；被省電或瀏覽器擋下時，等使用者第一次點畫面或回到分頁再試 */
  function autoplay(v: HTMLVideoElement) {
    v.muted = true;
    v.defaultMuted = true;
    const retry = () => {
      if (v.paused && document.visibilityState === 'visible') v.play().catch(() => {});
    };
    v.play().catch(() => {});
    addEventListener('pointerdown', retry, { passive: true });
    document.addEventListener('visibilitychange', retry);
    return {
      destroy() {
        removeEventListener('pointerdown', retry);
        document.removeEventListener('visibilitychange', retry);
      },
    };
  }
</script>

{#if logoVideo}
  <video
    use:autoplay
    width={size}
    height={size}
    poster={logoVideo.poster}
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
    <source src={logoVideo.webm} type="video/webm" />
    <source src={logoVideo.mp4} type="video/mp4" />
  </video>
{:else}
  <img src={site.logo || mascot} width={size} height={size} alt="" draggable="false" class="mark still" />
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
  }
  /* 靜態圖：完整顯示，不裁成圓形 */
  .still {
    border-radius: 18%;
    object-fit: contain;
  }
</style>
