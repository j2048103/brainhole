<script lang="ts">
  /**
   * 講師：研習證明設定（主辦單位、時數、日期、簽署人、要先完成的活動）、開放學員下載、
   * 一次下載全班證明。能不能取證明由伺服器（RoomDO）判斷。
   */
  import { untrack } from 'svelte';
  import { CertSettings, activityHeadline, type CertResult } from '@irs/shared';
  import CertEditor from './CertEditor.svelte';
  import Seg from '../ui/Seg.svelte';
  import { compressImage } from '../image';
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Field from '../ui/Field.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  };
  let f = $state<CertSettings>(CertSettings.parse({}));
  let uploading = $state(false);
  let fileIn: HTMLInputElement | undefined = $state();
  let need = $state('');
  let err = $state('');
  let note = $state('');
  let busy = $state(false);
  let certs = $state<CertResult[] | null>(null);
  // 可以當「要先完成」的活動：有作答的活動（流程說明除外）
  const acts = $derived(room.agenda.filter((a) => a.type !== 'segment'));

  $effect(() => {
    if (open) untrack(reset);
  });
  function reset() {
    const c = room.session?.cert;
    f = c
      ? JSON.parse(JSON.stringify(c))
      : CertSettings.parse({ date: today(), signer: room.you?.name ?? '' });
    need = f.need ?? '';
    err = '';
    note = '';
    void load();
  }

  async function load() {
    certs = null;
    try {
      const { getReport } = await import('../api');
      certs = (await getReport(room.session!.id)).certs ?? [];
    } catch {
      certs = [];
    }
  }

  async function save(on = f.on) {
    busy = true;
    err = '';
    note = '';
    f.on = on;
    const a = await room.send({
      t: 'host.session',
      patch: { cert: { ...f, hours: Math.round(f.hours * 2) / 2, need: need || null } },
    });
    busy = false;
    if (!a.ok) err = ackMessage(a);
    else {
      note = on ? t.cert.published : t.cert.saved;
      void load();
    }
  }

  /** 上傳底圖：先在瀏覽器縮小，再傳到場次（只有講師能傳，伺服器判斷） */
  async function pickBg(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!file) return;
    uploading = true;
    err = '';
    try {
      const blob = await compressImage(file);
      const r = await room.upload('cert', blob);
      if (!r.ok) throw new Error(r.error);
      f.bg = r.id;
      // 有底圖通常就不需要預設框線
      f.frame = false;
    } catch {
      err = t.board.uploadFailed;
    }
    uploading = false;
  }

  const ready = $derived((certs ?? []).filter((c) => c.ok));
  const named = $derived(ready.filter((c) => c.name));

  async function all() {
    if (!named.length) return;
    busy = true;
    try {
      const { downloadCerts } = await import('../certPdf');
      const s = room.session!;
      await downloadCerts(
        { sid: s.id, title: s.title, cert: { ...f, need: need || null } },
        named,
        `${s.title}-${t.cert.pdfFile}.pdf`,
      );
    } catch {
      err = t.cert.failed;
    }
    busy = false;
  }
</script>

<Dialog bind:open title={t.cert.title} wide>
  <div class="flex flex-col gap-4">
    <p class="m-0 text-muted">{t.cert.intro}</p>
    <div class="grid gap-4 md:grid-cols-2">
      <Field label={t.cert.org} bind:value={f.org} maxlength={60} />
      <Field label={t.cert.signer} bind:value={f.signer} maxlength={40} />
      <Field label={t.cert.date} bind:value={f.date} maxlength={30} />
      <NumberField label={t.cert.hours} bind:value={f.hours} min={0} max={100} step={0.5} />
    </div>
    <label class="flex flex-col gap-1">
      <span class="font-semibold">{t.cert.need}</span>
      <select class="min-h-11 rounded-lg border-2 border-border bg-surface px-2 text-text" bind:value={need}>
        <option value="">{t.cert.needNone}</option>
        {#each acts as a (a.id)}<option value={a.id}>{activityHeadline(a) || t.type[a.type]}</option>{/each}
      </select>
    </label>
    <div class="flex flex-col gap-3 border-t border-border pt-3">
      <h3 class="m-0 text-[length:var(--fs-h2)]">{t.cert.styleTitle}</h3>
      <div class="flex flex-wrap items-center gap-2">
        <input bind:this={fileIn} type="file" accept="image/*" class="sr-only" onchange={pickBg} />
        <Button variant="secondary" disabled={uploading} onclick={() => fileIn?.click()}
          ><Icon name={uploading ? 'loading' : 'image'} />
          {uploading ? t.board.uploading : f.bg ? t.cert.changeBg : t.cert.uploadBg}</Button
        >
        {#if f.bg}<Button variant="ghost" onclick={() => (f.bg = null)}>{t.cert.removeBg}</Button>{/if}
        <span class="text-[length:var(--fs-small)] text-muted">{t.cert.bgHint}</span>
      </div>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Seg
          small
          label={t.cert.ink}
          bind:value={f.ink}
          options={[
            { value: 'dark', label: t.cert.inkDark },
            { value: 'light', label: t.cert.inkLight },
          ]}
        />
        <div class="min-w-48"><Toggle label={t.cert.frame} bind:checked={f.frame} /></div>
      </div>
      {#if room.session}
        <CertEditor
          sid={room.session.id}
          title={room.session.title}
          bind:cert={f}
          sample={named[0]?.name ?? ''}
        />
      {/if}
    </div>
    <div
      class="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] px-4 py-3 {f.on
        ? 'bg-ok-soft'
        : 'bg-surface-2'}"
    >
      <div class="flex min-w-0 flex-1 flex-col">
        <b class={f.on ? 'text-ok' : ''}>{f.on ? '✓ ' + t.cert.isOn : t.cert.isOff}</b>
        <span class="text-[length:var(--fs-small)] text-muted"
          >{f.on ? t.cert.onHint : t.cert.publishHint}</span
        >
      </div>
      {#if f.on}
        <Button variant="secondary" disabled={busy} onclick={() => save(false)}>{t.cert.unpublish}</Button>
        <Button disabled={busy} onclick={() => save(true)}>{t.cert.saveChanges}</Button>
      {:else}
        <Button variant="secondary" disabled={busy} onclick={() => save(false)}>{t.cert.saveDraft}</Button>
        <Button disabled={busy} onclick={() => save(true)}><Icon name="award" /> {t.cert.publish}</Button>
      {/if}
    </div>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
    {#if note}<p class="m-0 text-ok" role="status">{note}</p>{/if}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 text-muted">
        {#if certs}
          {t.cert.ready(ready.length, certs.length)}{#if ready.length - named.length}<br />{t.cert.noName(
              ready.length - named.length,
            )}{/if}
        {:else}{t.loading}{/if}
      </p>
      <div class="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy || !named.length} onclick={all}
          ><Icon name="download" /> {t.cert.all}</Button
        >
      </div>
    </div>
  </div>
</Dialog>
