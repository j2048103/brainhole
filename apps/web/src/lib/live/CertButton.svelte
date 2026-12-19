<script lang="ts">
  /** 學員：講師開放研習證明後，畫面上方出現按鈕；填好姓名就能下載自己的證明（PDF）。 */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Field from '../ui/Field.svelte';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room, big = false }: { room: RoomClient; big?: boolean } = $props();
  const cert = $derived(room.session?.cert ?? null);
  let open = $state(false);
  let name = $state('');
  let err = $state('');
  let note = $state('');
  let busy = $state(false);

  async function show() {
    open = true;
    err = '';
    note = '';
    if (name) return;
    // 先問伺服器：記過的姓名、能不能取
    const a = await room.send({ t: 'cert.get' });
    if (a.ok && a.cert) {
      name = a.cert.name || (room.session?.mode === 'named' ? (room.you?.name ?? '') : '');
      if (!a.cert.ok) err = t.serverMsg(a.cert.why ?? '');
    }
  }

  async function download() {
    const n = name.trim();
    if (!n) {
      err = t.cert.needName;
      return;
    }
    busy = true;
    err = '';
    note = t.cert.making;
    const a = await room.send({ t: 'cert.get', name: n });
    if (!a.ok) {
      busy = false;
      note = '';
      err = ackMessage(a);
      return;
    }
    if (!a.cert?.ok) {
      busy = false;
      note = '';
      err = t.serverMsg(a.cert?.why ?? '');
      return;
    }
    try {
      const { downloadCerts } = await import('../certPdf');
      await downloadCerts(
        { sid: room.session!.id, title: room.session!.title, cert: cert! },
        [a.cert],
        `${room.session!.title}-${t.cert.docTitle}-${a.cert.name}.pdf`,
      );
      note = t.cert.done;
    } catch {
      note = '';
      err = t.cert.failed;
    }
    busy = false;
  }
</script>

{#if cert?.on}
  {#if big}
    <Button size="lg" onclick={show}><Icon name="award" /> {t.cert.download}</Button>
  {:else}
    <button
      type="button"
      class="chip tape flex min-h-10 items-center gap-1.5 self-start font-bold text-text"
      style="--tc: var(--c-highlight)"
      onclick={show}><Icon name="award" /> {t.cert.button}</button
    >
  {/if}
  <Dialog bind:open title={t.cert.title}>
    <div class="flex flex-col gap-4">
      <p class="m-0 text-muted">{t.cert.studentIntro}</p>
      <Field
        label={t.cert.yourName}
        hint={t.cert.nameHint}
        bind:value={name}
        maxlength={30}
        autocomplete="name"
      />
      {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
      {#if note}<p class="m-0 text-muted" role="status">{note}</p>{/if}
      <div class="flex justify-end">
        <Button size="lg" disabled={busy} onclick={download}
          ><Icon name="download" /> {t.cert.download}</Button
        >
      </div>
    </div>
  </Dialog>
{/if}
