<script lang="ts">
  /** 品牌：標誌＋網站名稱＋英文小字。手機上自動縮小一點（phone，預設最多 44px），免得把頁首擠成好幾行。 */
  import LogoMark from './LogoMark.svelte';
  import { t } from '../strings';
  let {
    size = 40,
    phone = Math.min(size, 44),
    tagline = false,
  }: { size?: number; phone?: number; tagline?: boolean } = $props();
</script>

<div class="brand no-select flex items-center gap-2.5" style="--s:{size}px;--sp:{phone}px">
  <span class="mark"><LogoMark {size} /></span>
  <div class="leading-tight">
    <div class="flex items-baseline gap-1.5 whitespace-nowrap">
      <span class="zh font-display font-bold text-text">{t.brand}</span>
      {#if t.brandEn}<span class="en text-muted">{t.brandEn}</span>{/if}
    </div>
    {#if tagline}
      <div class="text-[length:var(--fs-small)] text-muted">{t.tagline}</div>
    {/if}
  </div>
</div>

<style>
  .brand {
    --b: var(--s);
  }
  @media (max-width: 639.98px) {
    .brand {
      --b: var(--sp);
    }
  }
  .mark {
    display: block;
    flex: none;
    /* 頭像比字大一號（Winnie：圖片要更大） */
    width: calc(var(--b) * 1.45);
    height: calc(var(--b) * 1.45);
  }
  .mark :global(img) {
    width: 100%;
    height: 100%;
  }
  .mark:has(:global(video)) {
    border-radius: 50%;
    overflow: hidden;
  }
  .mark :global(video) {
    width: 100%;
    height: 100%;
    /* 原片人物四周留白多，放大裁掉一點邊 */
    transform: scale(1.18);
  }
  .zh {
    font-size: calc(var(--b) * 0.66);
  }
  .en {
    font-size: max(11px, calc(var(--b) * 0.3));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
</style>
