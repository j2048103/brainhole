<script lang="ts">
  /**
   * 標誌：Winnie 的 AI 動態頭像（靜音循環短片，原片處理見 tools/icons/make-logo-video.sh）。
   * 動作很輕（眨眼、燈泡亮），Winnie 要求一律播放：Windows 關掉「動畫效果」時瀏覽器會回報
   * 減少動態，原本只顯示靜態圖，大家都看不到動畫。只是裝飾，螢幕閱讀器略過。
   */
  import webm from '../../assets/art/logo-v2.webm';
  import mp4 from '../../assets/art/logo-v2.mp4';
  import poster from '../../assets/art/logo-v2.webp';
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

<video
  use:autoplay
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
</style>
