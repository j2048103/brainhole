<script lang="ts">
  import type { ConnStatus } from '../room.svelte';
  import { t } from '../strings';
  let { status }: { status: ConnStatus } = $props();
</script>

<div aria-live="polite" class="sticky top-0 z-30">
  {#if status === 'reconnecting' || status === 'connecting'}
    <div class="bg-warn-soft px-4 py-2 text-center text-[length:var(--fs-small)] font-semibold text-warn">
      ⟳ {status === 'connecting' ? t.connecting : t.reconnecting}
    </div>
  {:else if status === 'unauthorized'}
    <div class="bg-danger-soft px-4 py-2 text-center text-[length:var(--fs-small)] font-semibold text-danger">
      ⚠ {t.unauthorized}
    </div>
  {/if}
</div>
