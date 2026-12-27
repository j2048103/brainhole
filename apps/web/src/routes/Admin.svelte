<script lang="ts">
  /** 白名單管理（擁有者）：只有名單內的 Email 可以登入成為講師。 */
  import type { AllowEntry, DemoStatus } from '@irs/shared';
  import Toggle from '../lib/ui/Toggle.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import Confirm from '../lib/ui/Confirm.svelte';
  import StorageCard from './host/StorageCard.svelte';
  import * as api from '../lib/api';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';

  let list = $state<AllowEntry[]>([]);
  let email = $state('');
  let err = $state('');
  let denied = $state(false);
  /** 用通行碼登入的網站沒有白名單 */
  let keyed = $state(false);
  api.getMe().then(
    (m) => (keyed = m.key),
    () => {},
  );
  api.listAllow().then(
    (l) => (list = l),
    () => (denied = true),
  );

  /** 體驗入口開關 */
  let demo = $state<DemoStatus | null>(null);
  let demoPurgeOpen = $state(false);
  api.getDemo().then(
    (d) => (demo = d),
    () => {},
  );
  async function setDemo(patch: { enabled?: boolean; purge?: boolean }) {
    try {
      demo = await api.setDemo(patch);
    } catch {
      demo = await api.getDemo().catch(() => demo);
    }
  }

  /** 要移除／刪除的講師 */
  let target = $state('');
  let removeOpen = $state(false);
  let purgeOpen = $state(false);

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
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <Brand size={52} />
    <span class="flex items-center gap-2"
      ><LangSwitch /><Button variant="ghost" class="whitespace-nowrap" onclick={() => router.go('/host')}
        >{t.back}</Button
      ></span
    >
  </header>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="m-0">{demo ? t.admin.pageTitle : t.admin.title}</h1>
    {#if !denied && __OWNER_GUIDE__}<Button variant="secondary" onclick={() => router.go('/admin/guide')}
        >{t.admin.guide}</Button
      >{/if}
  </div>
  {#if denied}
    <Card><p class="m-0 text-danger">⚠ {t.host.notAllowed}</p></Card>
  {:else}
    {#if demo}
      <Card>
        <div class="flex flex-col gap-2">
          <h2 class="m-0">🎈 {t.demo.adminTitle}</h2>
          <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.demo.adminHint}</p>
          <Toggle
            label={t.demo.adminToggle}
            checked={demo.enabled}
            hint={t.demo.adminStats(demo.teachers, demo.sessions)}
            onchange={(v) => setDemo({ enabled: v })}
          />
          <div class="flex flex-wrap gap-2">
            {#if demo.enabled}<Button variant="secondary" onclick={() => router.go('/demo')}
                >{t.demo.adminOpen}</Button
              >{/if}
            <Button variant="ghost" class="!text-danger" onclick={() => (demoPurgeOpen = true)}
              >{t.demo.adminPurge}</Button
            >
          </div>
        </div>
      </Card>
      <StorageCard />
      <h2 class="m-0">{keyed ? t.admin.keyTitle : t.admin.title}</h2>
    {/if}
    {#if keyed}
      <Card><p class="m-0">{t.admin.keyInfo}</p></Card>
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
            <li
              class="flex min-h-[var(--tap)] flex-wrap items-center gap-x-3 border-b border-border py-1 last:border-0"
            >
              <span class="min-w-[14rem] flex-1 break-all">{a.email}</span>
              {#if a.owner}
                <span
                  class="chip rounded-full bg-primary-soft px-3 text-[length:var(--fs-small)] font-semibold text-on-primary-soft"
                  >{t.admin.owner}</span
                >
              {:else}
                <Button
                  variant="ghost"
                  onclick={() => {
                    target = a.email;
                    removeOpen = true;
                  }}>{t.admin.remove}</Button
                >
                <Button
                  variant="ghost"
                  class="!text-danger"
                  onclick={() => {
                    target = a.email;
                    purgeOpen = true;
                  }}>{t.admin.purge}</Button
                >
              {/if}
            </li>
          {/each}
        </ul>
      </Card>
    {/if}
  {/if}
</main>

<Confirm
  bind:open={demoPurgeOpen}
  title={t.demo.adminPurge}
  message={t.demo.adminPurgeConfirm}
  confirmLabel={t.delete}
  onconfirm={() => setDemo({ purge: true })}
/>
<Confirm
  bind:open={removeOpen}
  title={t.admin.removeTitle}
  message={t.admin.removeConfirm(target)}
  confirmLabel={t.admin.remove}
  onconfirm={async () => {
    list = await api.removeAllow(target);
  }}
/>
<Confirm
  bind:open={purgeOpen}
  title={t.admin.purgeTitle}
  message={t.admin.purgeConfirm(target)}
  requireText={target}
  onconfirm={async () => {
    list = await api.removeAllow(target, true);
  }}
/>
