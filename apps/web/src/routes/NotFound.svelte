<script lang="ts">
  import { router } from '../lib/router.svelte';
  import Button from '../lib/ui/Button.svelte';
</script>

<main class="grid min-h-dvh place-items-center p-8 text-center">
  <div class="flex flex-col items-center gap-4">
    <h1>找不到這個頁面</h1>
    <Button onclick={() => router.go('/')}>回首頁</Button>
  </div>
</main>
