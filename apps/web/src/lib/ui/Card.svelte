<script lang="ts">
  import type { Snippet } from 'svelte';
  let { children, class: cls = '' }: { children: Snippet; class?: string } = $props();
</script>

<section class="rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-[var(--shadow)] {cls}">
  {@render children()}
</section>
