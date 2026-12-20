<script lang="ts">
  /** 體驗入口：免登入，用示範講師身分試一場（擁有者可在管理頁關閉）。 */
  import { DEMO_MAX_SESSIONS, DEMO_TTL_HOURS } from '@irs/shared';
  import LogoMark from '../lib/ui/LogoMark.svelte';
  import Doodles from '../lib/ui/Doodles.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import * as api from '../lib/api';
  import { ApiError } from '../lib/api';
  import { link, router } from '../lib/router.svelte';
  import { t } from '../lib/strings';

  let open = $state<boolean | null>(null);
  let busy = $state(false);
  let err = $state('');
  /** 已用 Google 登入的正式講師：開始體驗前先問，不默默換掉帳號 */
  let signedIn = $state('');
  api.authConfig().then(
    (c) => (open = !!c.trial),
    () => (open = false),
  );
  api.getMe().then(
    (m) => (signedIn = m.demo ? '' : m.name || m.email),
    () => {},
  );

  async function start(force = false) {
    busy = true;
    err = '';
    try {
      const r = await api.demoLogin(force);
      router.go(r.to);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'demo_off') open = false;
      if (code === 'logged_in') {
        signedIn ||= t.hostLabel;
        return;
      }
      err =
        code === 'busy'
          ? t.demo.busy
          : code === 'rate_limited'
            ? t.demo.limited
            : code === 'demo_off'
              ? ''
              : t.demo.failed;
    } finally {
      busy = false;
    }
  }
</script>

<Doodles />
<main class="relative z-[1] mx-auto flex min-h-[calc(100dvh-110px)] max-w-lg flex-col gap-6 px-4 py-6">
  <div class="flex justify-end gap-2"><ModeSwitch /><LangSwitch /></div>
  <section class="flex flex-col items-center gap-2 pt-2 text-center">
    <a href="/" use:link aria-label={t.brand}><LogoMark size={110} /></a>
    <h1 class="m-0 mt-2"><span class="marker">{t.demo.title}</span></h1>
    {#if open !== false}<p class="m-0 text-muted">{t.demo.lead}</p>{/if}
  </section>
  {#if open === null}
    <p class="text-center text-muted">{t.loading}</p>
  {:else if open}
    <Card>
      <div class="flex flex-col gap-5">
        <ol class="m-0 flex list-none flex-col gap-4 p-0">
          {#each t.demo.steps as s, i (i)}
            <li class="flex items-start gap-3">
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-on-primary font-bold"
                aria-hidden="true">{i + 1}</span
              >
              <span class="pt-1">{s}</span>
            </li>
          {/each}
        </ol>
        {#if signedIn}
          <div class="flex flex-col gap-3 rounded-xl bg-warn-soft px-4 py-3 text-warn" role="note">
            <p class="m-0">{t.demo.signedIn(signedIn)}</p>
            <div class="flex flex-wrap gap-2">
              <Button onclick={() => router.go('/host')}>{t.demo.backToMine}</Button>
              <Button variant="secondary" disabled={busy} onclick={() => start(true)}
                >{busy ? t.demo.starting : t.demo.switch}</Button
              >
            </div>
          </div>
        {:else}
          <Button size="lg" block disabled={busy} onclick={() => start()}
            >{busy ? t.demo.starting : t.demo.start}</Button
          >
        {/if}
        {#if err}<p class="m-0 text-danger" role="alert">⚠ {err}</p>{/if}
        <p class="m-0 text-center text-[length:var(--fs-small)] text-muted">
          {t.demo.note(DEMO_TTL_HOURS, DEMO_MAX_SESSIONS)}
        </p>
      </div>
    </Card>
  {:else}
    <Card><p class="m-0 text-center">{t.demo.off}</p></Card>
  {/if}
  <nav class="flex justify-center gap-6 font-semibold">
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/" use:link>{t.home}</a>
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/help" use:link>{t.help.title}</a>
  </nav>
</main>
