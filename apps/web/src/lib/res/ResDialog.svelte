<script lang="ts">
  import { locale } from '../i18n';
  /**
   * 講師：課程資料。加連結（自動產生 QR 碼）或上傳檔案；每則可選「現在給／課後才給」；
   * 按「推播」投影出大 QR 碼、學員手機跳出來。每則可修改名稱／說明／網址、上下移動。
   * 下方是課後複習頁的設定。
   * 權限與可見範圍都由 RoomDO 判斷，這裡只是介面。
   */
  import { REVIEW_DAYS, isHttpUrl, normalizeUrl, type Resource } from '@irs/shared';
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Field from '../ui/Field.svelte';
  import Seg from '../ui/Seg.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import Confirm from '../ui/Confirm.svelte';
  import * as api from '../api';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import { rs } from './strings.host';
  import { copyText } from '../util';
  import { qrSvg } from '../qr';
  import { fmtSize, fullUrl, resIcon, resSub } from './res';

  let { room, sid, open = $bindable(false) }: { room: RoomClient; sid: string; open?: boolean } = $props();

  const list = $derived(room.session?.res ?? []);
  const push = $derived(room.session?.push ?? null);
  const review = $derived(room.session?.review);
  const ended = $derived(room.session?.status !== 'live');

  let kind = $state<'link' | 'file'>('link');
  let url = $state('');
  let title = $state('');
  let addNote = $state('');
  let when = $state<'now' | 'after'>('now');
  let file = $state<File | null>(null);
  let busy = $state(false);
  let err = $state('');
  let note = $state('');
  let input: HTMLInputElement | undefined = $state();

  function flash(s: string) {
    note = s;
    setTimeout(() => (note = ''), 2000);
  }

  async function add(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    if (kind === 'link') {
      if (!isHttpUrl(normalizeUrl(url))) return void (err = rs.urlBad);
    } else if (!file) return void (err = rs.pick);
    busy = true;
    try {
      let fid: string | undefined;
      if (kind === 'file' && file) {
        if (file.size > 10 * 1024 * 1024) throw new Error('too_large');
        fid = (await api.uploadResFile(sid, file)).id;
      }
      const a = await room.send({
        t: 'host.res',
        action: 'add',
        kind,
        title: title.trim(),
        note: addNote.trim(),
        when,
        ...(kind === 'link' ? { url: url.trim() } : { file: fid }),
      });
      if (!a.ok) throw new Error(ackMessage(a));
      url = '';
      title = '';
      addNote = '';
      file = null;
      if (input) input.value = '';
    } catch (e2) {
      const c = e2 instanceof api.ApiError ? e2.code : e2 instanceof Error ? e2.message : '';
      err =
        c === 'too_large'
          ? rs.tooBig
          : c === 'bad_type'
            ? rs.badType
            : c === 'limit'
              ? rs.full
              : c && !(e2 instanceof api.ApiError)
                ? c
                : rs.failed;
    } finally {
      busy = false;
    }
  }

  const act = (r: Resource, action: 'push' | 'unpush' | 'remove' | 'move', to?: number) =>
    room.send({ t: 'host.res', action, id: r.id, to });
  const setWhen = (r: Resource, w: 'now' | 'after') =>
    room.send({ t: 'host.res', action: 'update', id: r.id, when: w });

  // 修改一則：名稱、說明，連結還能改網址
  let editId = $state<string | null>(null);
  let eTitle = $state('');
  let eNote = $state('');
  let eUrl = $state('');
  let eErr = $state('');
  function startEdit(r: Resource) {
    editId = r.id;
    eTitle = r.title;
    eNote = r.note;
    eUrl = r.kind === 'link' ? r.url : '';
    eErr = '';
  }
  async function saveEdit(e: SubmitEvent, r: Resource) {
    e.preventDefault();
    eErr = '';
    if (r.kind === 'link' && !isHttpUrl(normalizeUrl(eUrl))) return void (eErr = rs.urlBad);
    const a = await room.send({
      t: 'host.res',
      action: 'update',
      id: r.id,
      title: eTitle.trim(),
      note: eNote.trim(),
      ...(r.kind === 'link' ? { url: eUrl.trim() } : {}),
    });
    if (!a.ok) return void (eErr = ackMessage(a));
    editId = null;
    flash(rs.saved);
  }

  let del = $state<Resource | null>(null);
  let delOpen = $state(false);
  let qrFor = $state<string | null>(null);

  function setReview(p: Partial<{ on: boolean; days: number; acts: string[] }>) {
    if (!review) return;
    const { until: _u, ...cur } = review;
    void room.send({ t: 'host.session', patch: { review: { ...cur, ...p } } });
  }
  const pickable = $derived(room.agenda.filter((a) => a.type !== 'segment'));
  function toggleAct(id: string, on: boolean) {
    const s = new Set(review?.acts ?? []);
    if (on) s.add(id);
    else s.delete(id);
    setReview({ acts: [...s] });
  }
  const joinUrl = $derived(room.session ? `${location.origin}/j/${room.session.code}` : '');
  const dateText = (n: number) => new Date(n).toLocaleDateString(locale);
</script>

<Dialog bind:open title={rs.title} wide>
  <div class="flex flex-col gap-5">
    <p class="m-0 text-muted">{rs.intro}</p>

    <form class="addbox flex flex-col gap-3" onsubmit={add}>
      <Seg
        label={rs.title}
        bind:value={kind}
        options={[
          { value: 'link', label: rs.link },
          { value: 'file', label: rs.file },
        ]}
      />
      {#if kind === 'link'}
        <Field
          label={rs.url}
          bind:value={url}
          placeholder={rs.urlHint}
          inputmode="url"
          autocomplete="off"
          maxlength={2000}
        />
      {:else}
        <div class="flex flex-col gap-1.5">
          <span class="font-semibold">{rs.file}</span>
          <div class="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onclick={() => input?.click()}
              ><Icon name="file" /> {rs.pick}</Button
            >
            {#if file}<span class="min-w-0 break-all"
                >{rs.picked}{file.name}{t.misc.paren(fmtSize(file.size))}</span
              >{/if}
          </div>
          <input
            bind:this={input}
            type="file"
            class="sr-only"
            tabindex="-1"
            accept=".pdf,.docx,.pptx,.xlsx,image/png,image/jpeg,image/gif,image/webp"
            onchange={(e) => {
              file = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
              err = file && file.size > 10 * 1024 * 1024 ? rs.tooBig : '';
            }}
          />
          <span class="text-[length:var(--fs-small)] text-muted">{rs.fileHint}</span>
        </div>
      {/if}
      <Field label={rs.name} bind:value={title} placeholder={rs.nameHint} maxlength={80} />
      <Field label={rs.note} bind:value={addNote} placeholder={rs.noteHint} maxlength={200} />
      <div class="flex flex-col gap-1.5">
        <span class="font-semibold">{rs.when}</span>
        <Seg
          label={rs.when}
          bind:value={when}
          options={[
            { value: 'now', label: `${rs.now}・${rs.nowHint}` },
            { value: 'after', label: `${rs.after}・${rs.afterHint}` },
          ]}
        />
      </div>
      {#if err}<p class="m-0 font-semibold text-danger" role="alert"><Icon name="warn" /> {err}</p>{/if}
      <div>
        <Button type="submit" disabled={busy} aria-busy={busy}
          ><Icon name="plus" /> {busy ? rs.uploading : rs.add}</Button
        >
      </div>
    </form>

    <section class="flex flex-col gap-2" aria-label={rs.title}>
      {#if !list.length}
        <p class="m-0 rounded-[var(--radius-lg)] bg-surface-2 px-4 py-3 text-muted">{rs.empty}</p>
      {:else}
        <p class="m-0 text-[length:var(--fs-small)] text-muted">{rs.pushHint}</p>
      {/if}
      {#each list as r, i (r.id)}
        {@const pushing = push?.id === r.id}
        <div class="item {pushing ? 'pushing' : ''}">
          <div class="flex items-center gap-3">
            <span class="ic" aria-hidden="true"><Icon name={resIcon(r)} /></span>
            <div class="flex min-w-0 flex-1 flex-col">
              <a
                class="font-bold break-words text-text"
                href={r.url}
                target="_blank"
                rel="noopener noreferrer">{r.title}</a
              >
              <span class="truncate text-[length:var(--fs-small)] text-muted">{resSub(r)}</span>
              {#if r.note}<span class="text-[length:var(--fs-small)] break-words">{r.note}</span>{/if}
              <span
                class="text-[length:var(--fs-small)] font-semibold {r.when === 'now' || ended
                  ? 'text-ok'
                  : 'text-warn'}"
                >{pushing
                  ? '📣 ' + rs.pushing
                  : r.when === 'now' || ended
                    ? rs.visibleNow
                    : rs.visibleAfter}</span
              >
            </div>
            <Button
              variant={pushing ? 'primary' : 'secondary'}
              onclick={() => act(r, pushing ? 'unpush' : 'push')}
              ><Icon name="send" /> {pushing ? rs.unpush : rs.push}</Button
            >
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-1.5">
            <Seg
              small
              label={rs.when}
              value={r.when}
              onchange={(w) => setWhen(r, w)}
              options={[
                { value: 'now', label: rs.now },
                { value: 'after', label: rs.after },
              ]}
            />
            <span class="flex-1"></span>
            <Button
              variant="ghost"
              aria-label="QR code"
              onclick={() => (qrFor = qrFor === r.id ? null : r.id)}><Icon name="qr" /></Button
            >
            <Button
              variant="ghost"
              aria-label={rs.copy}
              onclick={async () => (await copyText(fullUrl(r.url))) && flash(rs.copied)}
              ><Icon name="copy" /></Button
            >
            <Button
              variant="ghost"
              aria-label={rs.edit}
              aria-expanded={editId === r.id}
              onclick={() => (editId === r.id ? (editId = null) : startEdit(r))}><Icon name="pen" /></Button
            >
            <Button
              variant="ghost"
              aria-label={rs.moveUp}
              disabled={i === 0}
              onclick={() => act(r, 'move', i - 1)}><Icon name="up" /></Button
            >
            <Button
              variant="ghost"
              aria-label={rs.moveDown}
              disabled={i === list.length - 1}
              onclick={() => act(r, 'move', i + 1)}><Icon name="down" /></Button
            >
            <Button
              variant="ghost"
              aria-label={rs.remove}
              onclick={() => {
                del = r;
                delOpen = true;
              }}><Icon name="trash" /></Button
            >
          </div>
          {#if editId === r.id}
            <form class="editbox mt-2 flex flex-col gap-3" onsubmit={(e) => saveEdit(e, r)}>
              <Field label={rs.nameEdit} bind:value={eTitle} maxlength={80} />
              {#if r.kind === 'link'}
                <Field label={rs.url} bind:value={eUrl} inputmode="url" autocomplete="off" maxlength={2000} />
              {/if}
              <Field label={rs.note} bind:value={eNote} placeholder={rs.noteHint} maxlength={200} />
              {#if eErr}<p class="m-0 font-semibold text-danger" role="alert">
                  <Icon name="warn" />
                  {eErr}
                </p>{/if}
              <div class="flex flex-wrap gap-2">
                <Button type="submit">{rs.save}</Button>
                <Button type="button" variant="ghost" onclick={() => (editId = null)}>{rs.cancel}</Button>
              </div>
            </form>
          {/if}
          {#if qrFor === r.id}
            <div class="qr mt-2 bg-white">{@html qrSvg(fullUrl(r.url))}</div>
          {/if}
        </div>
      {/each}
      {#if note}<p class="m-0 font-semibold text-ok" role="status">{note}</p>{/if}
    </section>

    <section class="review flex flex-col gap-3">
      <h3 class="m-0 flex items-center gap-2"><Icon name="archive" /> {rs.reviewTitle}</h3>
      {#if review}
        <Toggle
          label={rs.reviewOn}
          hint={rs.reviewHint}
          checked={review.on}
          onchange={(v) => setReview({ on: v })}
        />
        {#if review.on}
          <div class="flex flex-col gap-1.5">
            <span class="font-semibold">{rs.reviewDays}</span>
            <Seg
              label={rs.reviewDays}
              value={review.days}
              onchange={(d) => setReview({ days: d })}
              options={REVIEW_DAYS.map((d) => ({ value: d, label: rs.days(d) }))}
            />
            <span class="text-[length:var(--fs-small)] text-muted"
              >{review.until ? rs.reviewUntil(dateText(review.until)) : rs.reviewPending}</span
            >
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="font-semibold">{rs.reviewActs}</span>
            <span class="text-[length:var(--fs-small)] text-muted">{rs.reviewActsHint}</span>
            <div class="flex flex-col">
              {#each pickable as a (a.id)}
                <label class="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    class="size-5 accent-[var(--c-primary)]"
                    checked={review.acts.includes(a.id)}
                    onchange={(e) => toggleAct(a.id, (e.currentTarget as HTMLInputElement).checked)}
                  />
                  <Icon name={a.type} />
                  <span class="min-w-0 break-words">{a.title || t.type[a.type]}</span>
                </label>
              {/each}
            </div>
          </div>
          <div class="text-[length:var(--fs-small)]">
            {rs.reviewLink}{t.misc.colon}<b class="break-all">{joinUrl}</b>
          </div>
        {/if}
      {/if}
    </section>
  </div>
</Dialog>

<Confirm
  bind:open={delOpen}
  title={rs.remove}
  message={del ? rs.removeConfirm(del.title) : ''}
  onconfirm={async () => {
    if (del) await act(del, 'remove');
    del = null;
  }}
/>

<style>
  .addbox,
  .editbox,
  .review {
    padding: 14px;
    border-radius: var(--radius-lg);
    background: var(--c-surface-2);
  }
  .item {
    padding: 10px 12px;
    border: 2px solid var(--c-border);
    border-radius: var(--radius-lg);
    background: var(--c-surface);
  }
  .item.pushing {
    border-color: var(--c-primary);
  }
  .ic {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--radius);
    background: var(--c-primary-soft);
    color: var(--c-on-primary-soft);
    font-size: 1.2rem;
  }
  .qr {
    width: 180px;
    padding: 6px;
    border-radius: var(--radius);
  }
  .qr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
