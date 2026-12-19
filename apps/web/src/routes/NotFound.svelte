<script lang="ts">
  import { router } from '../lib/router.svelte';
  import Button from '../lib/ui/Button.svelte';
  import { t } from '../lib/strings';
</script>

<main class="grid min-h-dvh place-items-center p-8 text-center">
  <div class="flex flex-col items-center gap-4">
    <h1>{t.misc.pageNotFound}</h1>
    <Button onclick={() => router.go('/')}>{t.home}</Button>
  </div>
</main>
