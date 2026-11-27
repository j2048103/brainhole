<script lang="ts">
  /** 白名單管理（擁有者）：只有名單內的 Email 可以登入成為講師。 */
  import type { AllowEntry } from '@irs/shared';
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import * as api from '../lib/api';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';

  let list = $state<AllowEntry[]>([]);
  let email = $state('');
  let err = $state('');
  let denied = $state(false);
  api.listAllow().then(
    (l) => (list = l),
    () => (denied = true),
  );

  async function add(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    try {
      list = await api.addAllow(email.trim());
      email = '';
    } catch {
      err = t.admin.badEmail;
    }
  }
</script>

<main class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-6">
  <header class="toolbar flex items-center justify-between gap-3">
    <Brand size={36} />
    <Button variant="ghost" onclick={() => router.go('/host')}>{t.back}</Button>
  </header>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="m-0">{t.admin.title}</h1>
    {#if !denied}<Button variant="secondary" onclick={() => router.go('/admin/guide')}>{t.admin.guide}</Button
      >{/if}
  </div>
  {#if denied}
    <Card><p class="m-0 text-danger">⚠ {t.host.notAllowed}</p></Card>
  {:else}
    <p class="m-0 text-muted">{t.admin.hint}</p>
    <Card>
      <form class="flex items-end gap-2" onsubmit={add}>
        <div class="min-w-0 flex-1">
          <Field label={t.admin.email} type="email" bind:value={email} error={err} autocomplete="off" />
        </div>
        <Button type="submit" disabled={!email.trim()}>{t.admin.add}</Button>
      </form>
    </Card>
    <Card>
      <ul class="m-0 flex list-none flex-col gap-1 p-0">
        {#each list as a (a.email)}
          <li class="flex min-h-[var(--tap)] items-center gap-3 border-b border-border last:border-0">
            <span class="flex-1 break-all">{a.email}</span>
            {#if a.owner}
              <span
                class="chip rounded-full bg-primary-soft px-3 text-[length:var(--fs-small)] font-semibold text-on-primary-soft"
                >{t.admin.owner}</span
              >
            {:else}
              <Button variant="ghost" onclick={async () => (list = await api.removeAllow(a.email))}
                >{t.admin.remove}</Button
              >
            {/if}
          </li>
        {/each}
      </ul>
    </Card>
  {/if}
</main>
