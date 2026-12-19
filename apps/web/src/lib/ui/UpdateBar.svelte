<script lang="ts">
  import { t } from '../strings';
  import { updateAvailable } from '../pwa';
</script>

{#if $updateAvailable}
  <div
    class="update-bar toolbar fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-3 bg-[var(--c-text)] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-[var(--c-bg)]"
    role="status"
  >
    <span>{t.misc.newVersion}</span>
    <button
      class="rounded-lg bg-[var(--c-highlight)] px-4 py-2 font-bold text-[var(--c-ink)]"
      onclick={() => location.reload()}>{t.misc.reload}</button
    >
  </div>
{/if}
