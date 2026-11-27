<script lang="ts">
  import { updateAvailable } from '../pwa';
</script>

{#if $updateAvailable}
  <div
    class="toolbar fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-3 bg-[#1e2a36] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-white"
    role="status"
  >
    <span>有新版本了！</span>
    <button
      class="rounded-lg bg-[#ffd65c] px-4 py-2 font-semibold text-[#222]"
      onclick={() => location.reload()}>重新整理</button
    >
  </div>
{/if}
