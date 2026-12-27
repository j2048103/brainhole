<script lang="ts">
  /** 加入頁（規格第 2 節）：實名場次先填姓名，匿名場次一鍵進入。 */
  import { untrack } from 'svelte';
  import type { JoinInfo } from '@irs/shared';
  import Brand from '../lib/ui/Brand.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { joinInfo, joinRoom, loadToken, saveToken, dropToken, ApiError } from '../lib/api';
  import { link, router } from '../lib/router.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/strings';

  let { code: codeProp }: { code: string } = $props();
  const code = untrack(() => codeProp);
  let info = $state<JoinInfo | null>(null);
  let loadErr = $state('');
  let name = $state('');
  let err = $state('');
  let busy = $state(false);

  const errText = (e: unknown) => {
    const c = e instanceof ApiError ? e.code : '';
    if (c === 'not_found') return t.notFound;
    if (c === 'ended') return t.joinPage.ended;
    if (c === 'locked') return t.joinPage.locked;
    if (c === 'full') return t.joinPage.full;
    if (c === 'name_required') return t.joinPage.nameRequired;
    if (c === 'blocked') return t.blocked;
    return t.joinPage.failed;
  };

  async function start() {
    // 這台裝置加入過：沿用原本的身分
    const prev = loadToken('participant', code);
    if (prev) {
      try {
        const r = await joinRoom(code, undefined, prev.token);
        saveToken('participant', code, { token: r.token, name: r.name, sid: r.sid });
        return router.go(`/room/${code}`, true);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) return router.go(`/room/${code}`, true);
        dropToken('participant', code);
      }
    }
    try {
      info = await joinInfo(code);
      // 研習結束、課後複習頁開放中：直接帶到複習頁
      if (!info.open && info.review) return router.go(`/r/${code}`, true);
      prefs.useSession(info.theme);
    } catch (e) {
      loadErr = errText(e);
    }
  }
  void start();

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (info?.mode === 'named' && !name.trim()) return void (err = t.joinPage.nameRequired);
    busy = true;
    err = '';
    try {
      const r = await joinRoom(code, name.trim() || undefined);
      saveToken('participant', code, { token: r.token, name: r.name, sid: r.sid });
      router.go(`/room/${code}`, true);
    } catch (e2) {
      err = errText(e2);
    } finally {
      busy = false;
    }
  }
</script>

<main class="mx-auto flex min-h-[calc(100dvh-110px)] max-w-md flex-col justify-center gap-6 px-4 py-8">
  <div class="flex items-start justify-between gap-3">
    <Brand size={60} phone={52} tagline /><span class="flex gap-2"><ModeSwitch /><LangSwitch /></span>
  </div>
  <Card>
    {#if loadErr}
      <div class="flex flex-col gap-4">
        <p class="m-0 text-[length:var(--fs-h2)] font-semibold text-danger" role="alert">
          <Icon name="warn" />
          {loadErr}
        </p>
        <a class="text-primary-ink underline" href="/" use:link>{t.home}</a>
      </div>
    {:else if !info}
      <p class="m-0 text-muted">{t.loading}</p>
    {:else}
      <form class="flex flex-col gap-4" onsubmit={submit}>
        <div>
          <h1 class="break-words">{info.title}</h1>
          <div class="mt-1 text-muted">{t.joinCode} <b class="tracking-[0.2em] text-text">{code}</b></div>
        </div>
        {#if !info.open}
          <p class="m-0 rounded-xl bg-warn-soft px-4 py-3 font-semibold text-warn" role="alert">
            <Icon name="closed" />
            {t.joinPage.locked}
          </p>
        {:else if info.mode === 'named'}
          <Field
            label={t.yourName}
            bind:value={name}
            maxlength={30}
            autocomplete="name"
            error={err}
            required
            enterkeyhint="go"
          />
          <p class="m-0 text-[length:var(--fs-small)] text-muted">ⓘ {t.joinPage.namedNotice}</p>
        {:else}
          <p class="m-0 text-muted">ⓘ {t.joinPage.anonNotice}</p>
          {#if err}<p class="m-0 text-danger" role="alert"><Icon name="warn" /> {err}</p>{/if}
        {/if}
        <Button type="submit" size="lg" block disabled={busy || !info.open}
          >{busy ? t.joinPage.joining : t.join}</Button
        >
      </form>
    {/if}
  </Card>
</main>
