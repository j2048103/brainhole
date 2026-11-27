<script lang="ts">
  /** 腦洞標誌：番茄紅圓上開了一個洞，點子（黃色小球）發著光從洞裡跳出來。 */
  let { size = 40 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" class="mark">
  <circle cx="32" cy="32" r="30" fill="var(--c-brand)" />
  <ellipse cx="32" cy="46" rx="18" ry="7.5" fill="var(--c-brand-hole)" />
  <circle cx="32" cy="27" r="9.5" fill="var(--c-brand-spark)" />
  <g stroke="var(--c-brand-ray)" stroke-width="3" stroke-linecap="round"
    ><path d="M32 7.5v4" /><path d="M45 13l-2.8 2.8" /><path d="M19 13l2.8 2.8" /></g
  >
</svg>

<style>
  .mark {
    flex: none;
    overflow: visible;
  }
</style>
