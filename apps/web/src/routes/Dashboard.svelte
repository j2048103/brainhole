<script lang="ts">
  /** 講師首頁：Google 登入、場次清單、建立場次。 */
  import type { IdentityMode, Me, SessionRow, TemplateRow } from '@irs/shared';
  import Brand from '../lib/ui/Brand.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import Seg from '../lib/ui/Seg.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import Confirm from '../lib/ui/Confirm.svelte';
  import Dialog from '../lib/ui/Dialog.svelte';
  import ExportButtons from '../lib/ui/ExportButtons.svelte';
  import * as api from '../lib/api';
  import { link, router } from '../lib/router.svelte';
  import { THEMES, type ThemeId } from '../lib/prefs.svelte';
  import { t } from '../lib/strings';
  import { fmtTime } from '../lib/util';

  let me = $state<Me | null>(null);
  let checked = $state(false);
  let cfg = $state<{ google: boolean; dev: boolean }>({ google: false, dev: false });
  let sessions = $state<SessionRow[]>([]);
  let templates = $state<TemplateRow[]>([]);
  let template = $state('');
  let tplDel = $state<TemplateRow | null>(null);
  let tplDelOpen = $state(false);
  let showArchived = $state(false);
  let note = $state('');
  const q = new URLSearchParams(location.search);
  const loginErr = q.get('error');
  const loginEmail = q.get('email') ?? '';

  let title = $state('');
  let mode = $state<IdentityMode>('anonymous');
  let theme = $state<ThemeId>('coral');
  let busy = $state(false);
  let devEmail = $state('dev@example.com');

  async function load() {
    try {
      me = await api.getMe();
      sessions = await api.listSessions();
      templates = await api.listTemplates().catch(() => []);
    } catch {
      me = null;
      cfg = await api.authConfig().catch(() => cfg);
    }
    checked = true;
  }
  void load();

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    busy = true;
    try {
      const r = await api.createSession(title.trim(), mode, theme, template || undefined);
      router.go(`/host/${r.id}`);
    } catch {
      note = '建立失敗，請再試一次';
    } finally {
      busy = false;
    }
  }
  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      sessions = await api.listSessions();
    } catch {
      note = '操作失敗，請再試一次';
    }
  }
  async function devLogin(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api.devLogin(devEmail);
      await load();
    } catch {
      note = t.host.loginFailed;
    }
  }
  let toDelete = $state<SessionRow | null>(null);
  let delOpen = $state(false);
  let accOpen = $state(false);
  let exportFor = $state<SessionRow | null>(null);
  let exportOpen = $state(false);
  let exportEnded = $state(false);
  const list = $derived(sessions.filter((s) => showArchived || s.status !== 'archived'));
</script>

<main class="mx-auto flex min-h-dvh max-w-4xl flex-col gap-6 px-4 py-6">
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <a href="/" use:link class="no-underline"><Brand size={40} /></a>
    {#if me}
      <h1 class="sr-only">{t.host.mySessions}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <a href="/help" use:link class="font-semibold text-primary-ink underline">{t.help.link}</a>
        <span class="text-muted">{me.name}</span>
        {#if me.admin}<Button variant="ghost" onclick={() => router.go('/admin')}>{t.host.admin}</Button>{/if}
        <Button
          variant="secondary"
          onclick={async () => {
            await api.logout();
            me = null;
            await load();
          }}>{t.host.logout}</Button
        >
      </div>
    {/if}
  </header>

  {#if !checked}
    <p class="text-muted">{t.loading}</p>
  {:else if !me}
    <Card class="mx-auto w-full max-w-md">
      <div class="flex flex-col gap-4">
        <h1>{t.host.loginTitle}</h1>
        <p class="m-0 text-muted">{t.host.loginHint}</p>
        {#if loginErr === 'not_allowed'}
          <p class="m-0 rounded-xl bg-danger-soft px-4 py-3 text-danger" role="alert">
            ⚠ {t.host.notAllowed}{loginEmail}
          </p>
        {:else if loginErr === 'login_failed'}
          <p class="m-0 rounded-xl bg-danger-soft px-4 py-3 text-danger" role="alert">
            ⚠ {t.host.loginFailed}
          </p>
        {/if}
        {#if cfg.google}
          <a
            href="/api/auth/login"
            class="btn-google flex min-h-[60px] items-center justify-center gap-3 rounded-[var(--radius)] border-2 border-border bg-surface px-6 text-[length:var(--fs-button)] font-semibold text-text no-underline hover:bg-surface-2"
          >
            <svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true"
              ><path
                fill="#FFC107"
                d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
              /><path
                fill="#FF3D00"
                d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
              /><path
                fill="#4CAF50"
                d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
              /><path
                fill="#1976D2"
                d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
              /></svg
            >
            {t.host.login}
          </a>
        {:else}
          <p class="m-0 rounded-xl bg-warn-soft px-4 py-3 text-warn">⚠ {t.host.notConfigured}</p>
        {/if}
        {#if cfg.dev}
          <form class="flex flex-col gap-2 border-t border-border pt-4" onsubmit={devLogin}>
            <Field label={t.host.devLogin} bind:value={devEmail} type="email" />
            <Button type="submit" variant="secondary">{t.host.devLogin}</Button>
          </form>
        {/if}
        {#if note}<p class="m-0 text-danger" role="alert">⚠ {note}</p>{/if}
      </div>
    </Card>
  {:else}
    {#if !me.canCreate}
      <p class="m-0 rounded-xl bg-primary-soft px-4 py-3 text-on-primary-soft">{t.cohost.cantCreate}</p>
    {:else}
      <Card>
        <form class="flex flex-col gap-4" onsubmit={create}>
          <h2>{t.host.newSession}</h2>
          <Field
            label={t.host.sessionTitle}
            bind:value={title}
            maxlength={80}
            required
            placeholder="例如：11/28 教師研習"
          />
          <div>
            <div class="mb-1 font-semibold">
              {t.host.identity} <span class="font-normal text-muted">（{t.host.identityHint}）</span>
            </div>
            <Seg
              label={t.host.identity}
              bind:value={mode}
              options={[
                { value: 'anonymous', label: t.host.anonymous },
                { value: 'named', label: t.host.named },
              ]}
            />
          </div>
          <div>
            <div class="mb-1 font-semibold">{t.host.theme}</div>
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label={t.host.theme}>
              {#each THEMES as th (th.id)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === th.id}
                  onclick={() => (theme = th.id)}
                  class="chip flex min-h-[var(--tap)] items-center gap-2 rounded-full border-2 px-3 {theme ===
                  th.id
                    ? 'border-text'
                    : 'border-border'} bg-surface text-text"
                >
                  <span class="h-6 w-6 rounded-full" style="background:{th.color}"></span>{th.name}
                </button>
              {/each}
            </div>
          </div>
          <div>
            <div class="mb-1 font-semibold">{t.templates.pick}</div>
            <div class="flex flex-col gap-1.5" role="radiogroup" aria-label={t.templates.pick}>
              {#each [{ id: '', name: t.templates.none, count: 0, builtin: true, types: [], createdAt: 0 }, ...templates] as tp (tp.id)}
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={template === tp.id}
                    onclick={() => (template = tp.id)}
                    class="flex min-h-[var(--tap)] flex-1 flex-wrap items-center gap-x-3 rounded-[var(--radius)] border-2 px-3 text-left {template ===
                    tp.id
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border bg-surface text-text'}"
                  >
                    <span class="font-semibold">{tp.name}</span>
                    {#if tp.id}
                      <span class="text-[length:var(--fs-small)] text-muted"
                        >{tp.builtin ? t.templates.builtin : t.templates.mine} · {t.templates.activities(
                          tp.count,
                        )}
                        ·
                        {#each tp.types as ty, i (i)}<Icon name={ty} />{/each}</span
                      >
                    {/if}
                  </button>
                  {#if tp.id && !tp.builtin}
                    <Button
                      variant="ghost"
                      aria-label="{t.templates.remove}：{tp.name}"
                      onclick={() => {
                        tplDel = tp;
                        tplDelOpen = true;
                      }}>✕</Button
                    >
                  {/if}
                </div>
              {/each}
            </div>
          </div>
          <div>
            <Button type="submit" size="lg" disabled={busy || !title.trim()}
              >{busy ? t.host.creating : t.host.create}</Button
            >
          </div>
        </form>
      </Card>
    {/if}

    <section class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2>{t.host.mySessions}</h2>
        <div class="w-56"><Toggle label={t.host.showArchived} bind:checked={showArchived} /></div>
      </div>
      {#if note}<p class="m-0 text-danger" role="alert">⚠ {note}</p>{/if}
      {#if !list.length}
        <p class="text-muted">{t.host.noSessions}</p>
      {/if}
      {#each list as s (s.id)}
        <Card>
          <div class="flex flex-wrap items-center gap-3">
            <div class="min-w-0 flex-1">
              <a
                href="/host/{s.id}"
                use:link
                class="text-[length:var(--fs-h2)] font-bold break-words text-text no-underline hover:underline"
                >{s.title}</a
              >
              <div class="flex flex-wrap gap-x-3 text-[length:var(--fs-small)] text-muted">
                <span
                  class="chip rounded-full px-2 font-semibold {s.status === 'live'
                    ? 'bg-ok-soft text-ok'
                    : 'bg-surface-2'}">{t.host.status[s.status]}</span
                >
                <span>{t.joinCode} <b class="tracking-widest text-text">{s.code}</b></span>
                <span>{s.mode === 'named' ? '實名' : '匿名'}</span>
                {#if s.role === 'cohost'}<span
                    class="chip rounded-full bg-primary-soft px-2 font-semibold text-on-primary-soft"
                    >{t.cohost.shared} · {t.cohost.sharedBy(s.ownerName ?? '')}</span
                  >{/if}
                <span>{s.participants} {t.host.participants}</span>
                <span>{fmtTime(s.updatedAt)}</span>
              </div>
            </div>
            <div class="flex flex-wrap gap-1">
              <Button onclick={() => router.go(`/host/${s.id}`)}>{t.host.open}</Button>
              {#if me.canCreate}<Button
                  variant="ghost"
                  onclick={() => act(async () => router.go(`/host/${(await api.duplicateSession(s.id)).id}`))}
                  >{t.host.duplicate}</Button
                >{/if}
              <Button variant="ghost" onclick={() => router.go(`/host/${s.id}/report`)}
                ><Icon name="poll" /> {t.report.view}</Button
              >
              <Button
                variant="ghost"
                onclick={() => {
                  exportFor = s;
                  exportEnded = false;
                  exportOpen = true;
                }}><Icon name="download" /> {t.report.export}</Button
              >
              {#if s.status === 'live'}
                <Button
                  variant="ghost"
                  onclick={() =>
                    act(async () => {
                      await api.updateSession(s.id, { status: 'ended' });
                      exportFor = s;
                      exportEnded = true;
                      exportOpen = true;
                    })}>{t.host.end}</Button
                >
              {:else}
                <Button variant="ghost" onclick={() => act(() => api.updateSession(s.id, { status: 'live' }))}
                  >{t.host.reopen}</Button
                >
              {/if}
              {#if s.status !== 'archived'}
                <Button
                  variant="ghost"
                  onclick={() => act(() => api.updateSession(s.id, { status: 'archived' }))}
                  >{t.host.archive}</Button
                >
              {/if}
              {#if s.role === 'owner'}<Button
                  variant="ghost"
                  onclick={() => {
                    toDelete = s;
                    delOpen = true;
                  }}>{t.delete}</Button
                >{/if}
            </div>
          </div>
        </Card>
      {/each}
    </section>

    <p class="mt-6 text-center">
      <button
        type="button"
        class="text-[length:var(--fs-small)] text-danger underline"
        onclick={() => (accOpen = true)}>{t.host.deleteAccount}</button
      >
    </p>
  {/if}
</main>

<Dialog bind:open={exportOpen} title={t.report.dialogTitle}>
  {#if exportFor}
    <div class="flex flex-col gap-3">
      {#if exportEnded}<p class="m-0 font-semibold text-ok" role="status">✓ {t.report.ended}</p>{/if}
      <p class="m-0 font-bold break-words">{exportFor.title}</p>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.report.hint}</p>
      <ExportButtons sid={exportFor.id} onnavigate={() => (exportOpen = false)} />
    </div>
  {/if}
</Dialog>

<Confirm
  bind:open={delOpen}
  title={t.host.deleteSession}
  message={t.host.deleteConfirm}
  requireText={toDelete?.title ?? ''}
  onconfirm={() => act(() => api.deleteSession(toDelete!.id, toDelete!.title))}
/>
<Confirm
  bind:open={tplDelOpen}
  title={t.templates.remove}
  message={t.templates.removeConfirm}
  onconfirm={async () => {
    if (!tplDel) return;
    templates = await api.deleteTemplate(tplDel.id).catch(() => templates);
    if (template === tplDel.id) template = '';
  }}
/>
<Confirm
  bind:open={accOpen}
  title={t.host.deleteAccount}
  message={t.host.deleteAccountConfirm}
  requireText="刪除"
  onconfirm={async () => {
    await api.deleteAccount();
    me = null;
    await load();
  }}
/>
