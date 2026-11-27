<script lang="ts">
  /** 活動種類的小色塊圖示：每種活動一個固定顏色，講師、學員、舞台都一樣，好認。 */
  import type { ActivityType } from '@irs/shared';
  import Icon from './Icon.svelte';
  let { type, size = 36 }: { type: ActivityType; size?: number } = $props();
</script>

<span
  class="badge"
  style="--tc: var(--c-type-{type}); width:{size}px; height:{size}px; font-size:{size * 0.55}px"
  aria-hidden="true"><Icon name={type} size="1em" /></span
>

<style>
  .badge {
    display: inline-grid;
    place-items: center;
    flex: none;
    border-radius: calc(var(--radius) * 0.75);
    color: var(--tc);
    background: color-mix(in oklab, var(--tc) 16%, var(--c-surface));
  }
</style>
