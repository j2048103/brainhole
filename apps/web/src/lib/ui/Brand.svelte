<script lang="ts">
  /** 品牌標誌：魔術帽冒出點子（保留舊版魔術師元素，規格第 12 節）。 */
  let { size = 40, tagline = false }: { size?: number; tagline?: boolean } = $props();
  import { t } from '../strings';
</script>

<div class="no-select flex items-center gap-3">
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill="var(--c-primary)" />
    <ellipse cx="32" cy="46" rx="20" ry="5" fill="#1d1d1f" />
    <path d="M19 46 L22 26 H42 L45 46 Z" fill="#1d1d1f" />
    <rect x="21.4" y="38" width="21.2" height="4" fill="#ffd65c" />
    <circle cx="32" cy="16" r="5" fill="#ffd65c" />
    <circle cx="21" cy="13" r="2.6" fill="#fff" />
    <circle cx="43" cy="11" r="3.2" fill="#fff" />
  </svg>
  <div class="leading-tight">
    <div class="font-bold" style="font-size:{size * 0.5}px">
      {t.brand} <span class="font-semibold text-muted">{t.brandEn}</span>
    </div>
    {#if tagline}
      <div class="text-[length:var(--fs-small)] text-muted">{t.tagline}</div>
      <div class="text-[length:var(--fs-small)] text-muted">{t.taglineEn}</div>
    {/if}
  </div>
</div>
