<script lang="ts">
  /** 場次設定：主題色、加入碼、暫停加入、舞台連結、忽略詞、整場匯出。 */
  import Icon from '../../lib/ui/Icon.svelte';
  import { untrack } from 'svelte';
  import type { Cohost } from '@irs/shared';
  import { router } from '../../lib/router.svelte';
  import { copyText } from '../../lib/util';
  import type { RoomClient } from '../../lib/room.svelte';
  import { t } from '../../lib/strings';
  import * as api from '../../lib/api';
  import { THEMES } from '../../lib/prefs.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import ExportButtons from '../../lib/ui/ExportButtons.svelte';

  let {
    room,
    sid,
    onstage,
    owner = true,
    demo = false,
    keyed = false,
  }: {
    room: RoomClient;
    sid: string;
    onstage: (reset: boolean) => void;
    owner?: boolean;
    /** 示範講師不能邀請共同講師 */
    demo?: boolean;
    /** 用通行碼登入的網站：沒有個別帳號，不能邀請共同講師 */
    keyed?: boolean;
  } = $props();
  const s = $derived(room.session!);
  let ignore = $state(untrack(() => (room.session?.ignoreWords ?? []).join('、')));
  let title = $state(untrack(() => room.session?.title ?? ''));
  let note = $state('');
  const send = (patch: Record<string, unknown>) => room.send({ t: 'host.session', patch });
  /* 議程範本 */
  let tplName = $state(untrack(() => room.session?.title ?? ''));
  let tplNote = $state('');
  async function saveTpl() {
    if (!room.agenda.length) return (tplNote = t.templates.empty);
    try {
      await api.saveTemplate(sid, tplName.trim() || s.title);
      tplNote = t.templates.saved;
    } catch (e) {
      tplNote = (e as api.ApiError).code === 'limit' ? t.templates.limit : t.templates.empty;
    }
  }

  /* 共同講師 */
  let cohosts = $state<Cohost[]>([]);
  let inviteUrl = $state('');
  let coNote = $state('');
  untrack(() => {
    if (owner)
      void api.listCohosts(sid).then(
        (c) => (cohosts = c),
        () => {},
      );
  });
  async function invite(reset = false) {
    try {
      inviteUrl = (await api.createInvite(sid, reset)).url;
      coNote = (await copyText(inviteUrl)) ? t.cohost.copied : '';
    } catch {
      coNote = t.host.loginFailed;
    }
  }

  function saveIgnore() {
    const words = ignore
      .split(/[,，、\n]/)
      .map((w) => w.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 100);
    void send({ ignoreWords: words });
    note = t.saved;
  }
</script>

<div class="flex flex-col gap-3">
  <form
    class="flex items-end gap-2"
    onsubmit={(e) => {
      e.preventDefault();
      if (title.trim()) void send({ title: title.trim() });
    }}
  >
    <div class="min-w-0 flex-1"><Field label={t.host.sessionTitle} bind:value={title} maxlength={80} /></div>
    <Button type="submit" variant="secondary" disabled={!title.trim() || title === s.title}>{t.save}</Button>
  </form>
  <div>
    <div class="mb-1 font-semibold">{t.host.theme}</div>
    <div class="flex flex-wrap gap-2" role="radiogroup" aria-label={t.host.theme}>
      {#each THEMES as th (th.id)}
        <button
          type="button"
          role="radio"
          aria-checked={s.theme === th.id}
          aria-label={t.themes[th.id]}
          title={t.themes[th.id]}
          class="h-11 w-11 rounded-full border-4 {s.theme === th.id ? 'border-text' : 'border-transparent'}"
          style="background:{th.color}"
          onclick={() => send({ theme: th.id })}
        ></button>
      {/each}
    </div>
  </div>
  <Toggle label={t.host.lock} checked={s.locked} onchange={(v) => send({ locked: v })} />
  <Toggle
    label={t.pulse.enable}
    hint={t.pulse.enableHint}
    checked={s.pulse}
    onchange={(v) => send({ pulse: v })}
  />
  <div class="flex flex-wrap gap-2">
    <Button variant="secondary" onclick={() => api.newJoinCode(sid)}>{t.host.newCode}</Button>
    <Button variant="secondary" onclick={() => onstage(true)}>{t.host.resetStage}</Button>
  </div>
  <TextArea label={t.host.ignoreWords} hint={t.host.ignoreHint} bind:value={ignore} rows={3} />
  <div class="flex items-center gap-2">
    <Button variant="secondary" onclick={saveIgnore}>{t.save}</Button>
    {#if note}<span class="text-ok">{note}</span>{/if}
  </div>
  <div class="flex flex-col gap-2 border-t border-border pt-3">
    <h3 class="m-0 font-bold">{t.templates.title}</h3>
    <form
      class="flex items-end gap-2"
      onsubmit={(e) => {
        e.preventDefault();
        void saveTpl();
      }}
    >
      <div class="min-w-0 flex-1"><Field label={t.templates.name} bind:value={tplName} maxlength={60} /></div>
      <Button type="submit" variant="secondary">{t.templates.save}</Button>
    </form>
    {#if tplNote}<span class="text-[length:var(--fs-small)] font-semibold" role="status">{tplNote}</span>{/if}
  </div>
  {#if keyed}
    <div class="flex flex-col gap-1 border-t border-border pt-3">
      <h3 class="m-0 font-bold">{t.cohost.title}</h3>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.cohost.keyOff}</p>
    </div>
  {:else if owner && !demo}
    <div class="flex flex-col gap-2 border-t border-border pt-3">
      <h3 class="m-0 font-bold">{t.cohost.title}</h3>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.cohost.hint}</p>
      <div class="flex flex-wrap gap-2">
        <Button variant="secondary" onclick={() => invite(false)}
          >{inviteUrl ? t.cohost.copyInvite : t.cohost.invite}</Button
        >
        {#if inviteUrl}<Button variant="ghost" onclick={() => invite(true)}>{t.cohost.resetInvite}</Button
          >{/if}
      </div>
      {#if inviteUrl}<input
          readonly
          value={inviteUrl}
          aria-label={t.cohost.invite}
          class="min-h-10 w-full rounded-lg border-2 border-border bg-surface-2 px-2 text-[length:var(--fs-small)] text-text"
          onfocus={(e) => (e.target as HTMLInputElement).select()}
        />{/if}
      {#if coNote}<span class="text-[length:var(--fs-small)] font-semibold text-ok" role="status"
          >{coNote}</span
        >{/if}
      {#if !cohosts.length}<p class="m-0 text-muted">{t.cohost.none}</p>{/if}
      {#each cohosts as c (c.id)}
        <div class="flex items-center gap-2">
          <span class="min-w-0 flex-1 truncate">{c.name} <span class="text-muted">{c.email}</span></span>
          <Button
            variant="ghost"
            onclick={async () => (cohosts = await api.removeCohost(sid, c.id).catch(() => cohosts))}
            >{t.cohost.remove}</Button
          >
        </div>
      {/each}
    </div>
  {/if}
  <div class="flex flex-col gap-2 border-t border-border pt-3">
    <h3 class="m-0 font-bold">{t.report.export}</h3>
    <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.report.hint}</p>
    <ExportButtons {sid} />
  </div>
</div>
