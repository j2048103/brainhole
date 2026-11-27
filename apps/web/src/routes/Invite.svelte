<script lang="ts">
  /** 共同講師邀請：登入（Google）後自動成為這個場次的共同講師。 */
  import { untrack } from 'svelte';
  import type { InviteInfo } from '@irs/shared';
  import * as api from '../lib/api';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';

  let { token: tokenProp }: { token: string } = $props();
  const token = untrack(() => tokenProp);
  let info = $state<InviteInfo | null>(null);
  let bad = $state(false);
  let loggedIn = $state(false);
  let cfg = $state({ google: false, dev: false });
  let devEmail = $state('cohost@example.com');
  let err = $state('');

  async function load() {
    try {
      info = await api.inviteInfo(token);
    } catch {
      bad = true;
      return;
    }
    try {
      await api.getMe();
      loggedIn = true;
    } catch {
      cfg = await api.authConfig().catch(() => cfg);
    }
  }
  void load();

  async function accept() {
    try {
      router.go((await api.acceptInvite(token)).to);
    } catch {
      err = t.cohost.invalid;
    }
  }
  async function dev(e: SubmitEvent) {
    e.preventDefault();
    try {
      const r = await api.devLogin(devEmail, token);
      router.go(r.to ?? '/host');
    } catch {
      err = t.host.loginFailed;
    }
  }
</script>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-10">
  <Brand size={40} />
  <Card>
    <div class="flex flex-col gap-4">
      <h1>{t.cohost.acceptTitle}</h1>
      {#if bad}
        <p class="m-0 text-danger" role="alert">⚠ {t.cohost.invalid}</p>
      {:else if !info}
        <p class="m-0 text-muted">{t.loading}</p>
      {:else}
        <p class="m-0">{t.cohost.acceptHint(info.title, info.owner)}</p>
        <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.cohost.hint}</p>
        {#if loggedIn}
          <Button size="lg" onclick={accept}>{t.cohost.accept}</Button>
        {:else}
          <p class="m-0 font-semibold">{t.cohost.loginFirst}</p>
          {#if cfg.google}
            <a
              href="/api/auth/login?invite={encodeURIComponent(token)}"
              class="flex min-h-[60px] items-center justify-center rounded-[var(--radius)] border-2 border-border bg-surface px-6 text-[length:var(--fs-button)] font-semibold text-text no-underline hover:bg-surface-2"
              >{t.host.login}</a
            >
          {:else}
            <p class="m-0 rounded-xl bg-warn-soft px-4 py-3 text-warn">⚠ {t.host.notConfigured}</p>
          {/if}
          {#if cfg.dev}
            <form class="flex flex-col gap-2 border-t border-border pt-4" onsubmit={dev}>
              <Field label={t.host.devLogin} bind:value={devEmail} type="email" />
              <Button type="submit" variant="secondary">{t.host.devLogin}</Button>
            </form>
          {/if}
        {/if}
      {/if}
      {#if err}<p class="m-0 text-danger" role="alert">⚠ {err}</p>{/if}
    </div>
  </Card>
</main>
