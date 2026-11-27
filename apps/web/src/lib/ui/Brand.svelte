<script lang="ts">
  /** 品牌：標誌＋手寫感字標「腦洞」＋英文小字。 */
  import LogoMark from './LogoMark.svelte';
  import { t } from '../strings';
  let { size = 40, tagline = false }: { size?: number; tagline?: boolean } = $props();
</script>

<div class="no-select flex items-center gap-2.5">
  <LogoMark {size} />
  <div class="leading-tight">
    <div class="flex items-baseline gap-1.5 whitespace-nowrap">
      <span class="font-display font-bold text-text" style="font-size:{size * 0.62}px">{t.brand}</span>
      <span class="en text-muted" style="font-size:{Math.max(11, size * 0.28)}px">{t.brandEn}</span>
    </div>
    {#if tagline}
      <div class="text-[length:var(--fs-small)] text-muted">{t.tagline}</div>
    {/if}
  </div>
</div>

<style>
  .en {
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
</style>
