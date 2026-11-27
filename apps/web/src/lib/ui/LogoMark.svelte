<script lang="ts">
  /** 吉祥物頭像（Winnie 的 AI 插圖，原圖在 tools/icons/art）。只是裝飾，螢幕閱讀器略過。 */
  import mascot from '../../assets/art/mascot.webp';
  let { size = 40 }: { size?: number } = $props();
</script>

<img src={mascot} width={size} height={size} alt="" draggable="false" class="mark" />

<style>
  .mark {
    display: block;
    flex: none;
    object-fit: contain;
    -webkit-user-drag: none;
  }
</style>
