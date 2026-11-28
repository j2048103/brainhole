<script lang="ts">
  import { updateAvailable } from '../pwa';
</script>

{#if $updateAvailable}
  <div
    class="update-bar toolbar fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-3 bg-[var(--c-text)] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-[var(--c-bg)]"
    role="status"
  >
    <span>有新版本了！</span>
    <button
      class="rounded-lg bg-[var(--c-highlight)] px-4 py-2 font-bold text-[var(--c-ink)]"
      onclick={() => location.reload()}>重新整理</button
    >
  </div>
{/if}
