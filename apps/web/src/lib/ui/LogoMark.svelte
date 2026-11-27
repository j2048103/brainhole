<script lang="ts">
  /** 腦洞標誌「點子小熊」：小熊頭上冒出點子燈泡（和頁尾 🐻 Winnie EdTech Lab 同一家）。
   * 形狀改了要同步 tools/icons/make-icons.mjs，並用新檔名重產圖示。 */
  let { size = 40 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" class="mark">
  <g stroke="var(--c-brand-spark)" stroke-width="3" stroke-linecap="round"
    ><path d="M32 3v4" /><path d="M43 6l-2 3.5" /><path d="M21 6l2 3.5" /></g
  >
  <circle cx="32" cy="16" r="6" fill="var(--c-brand-spark)" />
  <circle cx="15" cy="27" r="7.5" fill="var(--c-brand-fur)" />
  <circle cx="49" cy="27" r="7.5" fill="var(--c-brand-fur)" />
  <circle cx="15" cy="27" r="3.5" fill="var(--c-brand-ear)" />
  <circle cx="49" cy="27" r="3.5" fill="var(--c-brand-ear)" />
  <ellipse cx="32" cy="41" rx="21" ry="19" fill="var(--c-brand-fur)" />
  <ellipse cx="32" cy="48" rx="10" ry="7.5" fill="var(--c-brand-muzzle)" />
  <ellipse cx="32" cy="44.5" rx="3.6" ry="2.6" fill="var(--c-brand-ink)" />
  <path
    d="M32 47v2.5M28.5 50.5c1.5 1.4 5.5 1.4 7 0"
    stroke="var(--c-brand-ink)"
    stroke-width="1.6"
    fill="none"
    stroke-linecap="round"
  />
  <circle cx="24" cy="37" r="2.4" fill="var(--c-brand-ink)" />
  <circle cx="40" cy="37" r="2.4" fill="var(--c-brand-ink)" />
  <circle cx="20" cy="44" r="2.6" fill="var(--c-brand-cheek)" opacity="0.55" />
  <circle cx="44" cy="44" r="2.6" fill="var(--c-brand-cheek)" opacity="0.55" />
</svg>

<style>
  .mark {
    flex: none;
    overflow: visible;
  }
</style>
