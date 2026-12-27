<script lang="ts">
  /** 隱私權說明：Google 登入與雲端硬碟授權需要的公開頁面。 */
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { ps } from './privacy.strings';
</script>

<svelte:head><title>{ps.title}｜{t.brand}</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-6">
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <Brand size={52} />
    <span class="flex items-center gap-2">
      <LangSwitch />
      <Button variant="ghost" class="whitespace-nowrap" onclick={() => router.go('/')}>{t.home}</Button>
    </span>
  </header>
  <div class="flex flex-col gap-2">
    <h1 class="m-0">{ps.title}</h1>
    <p class="m-0">{ps.lead(t.brand)}</p>
    <p class="m-0 text-[length:var(--fs-small)] text-muted">{ps.updated}</p>
  </div>
  {#each ps.sections as s (s.title)}
    <Card>
      <h2 class="m-0">{s.title}</h2>
      <ul class="mt-3 mb-0 flex list-disc flex-col gap-2 pl-5">
        {#each s.items as item (item)}<li>{item}</li>{/each}
      </ul>
    </Card>
  {/each}
  <a
    class="text-primary-ink underline underline-offset-4"
    href="https://developers.google.com/terms/api-services-user-data-policy"
    target="_blank"
    rel="noopener">{ps.policy}</a
  >
</main>
