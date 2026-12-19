<script lang="ts">
  /**
   * 作品牆的學員畫面：拍照或選照片 → 手機先壓縮 → 上傳；或貼作品連結（簡報、Canva、影片…）。
   * 下方看大家的作品、給星星。
   */
  import { isHttpUrl, normalizeUrl, type ActivityInfo, type GalleryConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import Field from '../lib/ui/Field.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import Seg from '../lib/ui/Seg.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import GalleryWall from './GalleryWall.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as GalleryConfig);
  const mine = $derived(room.textItems.filter((x) => x.own).length);
  const left = $derived(Math.max(0, cfg.perPerson - mine));
  const open = $derived(act.status === 'open');
  let input = $state<HTMLInputElement>();
  let file = $state<File | null>(null);
  let preview = $state('');
  let caption = $state('');
  let kind = $state<'photo' | 'link'>('photo');
  let url = $state('');
  const link = $derived(url.trim() ? normalizeUrl(url) : '');
  let busy = $state(false);
  let err = $state('');

  function pick() {
    const f = input?.files?.[0] ?? null;
    if (input) input.value = '';
    if (!f) return;
    if (preview) URL.revokeObjectURL(preview);
    file = f;
    preview = URL.createObjectURL(f);
    err = '';
  }

  async function send(e: SubmitEvent) {
    e.preventDefault();
    const withPhoto = kind === 'photo' && !!file;
    if (!withPhoto && !link) return;
    if (link && !isHttpUrl(link)) return void (err = t.gallery.urlBad);
    busy = true;
    err = '';
    try {
      let img: { img: string; thumb: string } | null = null;
      if (withPhoto) {
        const { photoPair } = await import('../lib/image');
        const p = await photoPair(file!);
        const [a, b] = [await room.upload(act.id, p.full), await room.upload(act.id, p.thumb)];
        if (!a.ok || !b.ok) {
          const e2 = !a.ok ? a.error : !b.ok ? b.error : '';
          err = e2 === 'limit' ? t.gallery.limit : e2 === 'too_large' ? t.gallery.tooBig : t.gallery.failed;
          busy = false;
          return;
        }
        img = { img: a.id, thumb: b.id };
      }
      const r = await room.send({
        t: 'submit',
        aid: act.id,
        data: { ...(img ?? {}), ...(link ? { url: link } : {}), text: caption.trim() },
      });
      if (!r.ok) err = ackMessage(r);
      else {
        if (preview) URL.revokeObjectURL(preview);
        file = null;
        preview = '';
        caption = '';
        url = '';
      }
    } catch {
      err = t.gallery.tooBig;
    }
    busy = false;
  }
</script>

<div class="flex flex-col gap-4">
  {#if open && left > 0}
    <form class="flex flex-col gap-3" onsubmit={send}>
      <Seg
        label={t.gallery.kind}
        bind:value={kind}
        options={[
          { value: 'photo', label: '📷 ' + t.gallery.photo },
          { value: 'link', label: '🔗 ' + t.gallery.link },
        ]}
      />
      {#if kind === 'photo'}
        <input
          bind:this={input}
          type="file"
          accept="image/*"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          onchange={pick}
        />
        {#if preview}
          <img src={preview} alt="" class="max-h-72 w-full rounded-xl border border-border object-contain" />
        {/if}
        <Button variant={preview ? 'secondary' : 'primary'} size="lg" block onclick={() => input?.click()}
          ><Icon name="image" /> {preview ? t.gallery.change : t.gallery.pick}</Button
        >
      {:else}
        <Field
          label={t.gallery.url}
          placeholder={t.gallery.urlPlaceholder}
          bind:value={url}
          inputmode="url"
          autocomplete="off"
          maxlength={2000}
        />
      {/if}
      {#if (kind === 'photo' && preview) || kind === 'link'}
        {#if kind === 'photo'}
          <Field
            label={t.gallery.urlOptional}
            placeholder={t.gallery.urlPlaceholder}
            bind:value={url}
            inputmode="url"
            autocomplete="off"
            maxlength={2000}
          />
        {/if}
        <Field
          label={t.gallery.caption}
          placeholder={t.gallery.captionPlaceholder}
          bind:value={caption}
          maxlength={120}
        />
        <Button type="submit" size="lg" block disabled={busy || (kind === 'photo' ? !file : !url.trim())}
          >{busy ? t.gallery.sending : t.gallery.send}</Button
        >
      {/if}
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.gallery.left(left)}</p>
    </form>
  {:else if open}
    <p class="m-0 text-muted">{t.gallery.full}</p>
  {/if}
  {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
  <GalleryWall {act} {room} role="participant" />
</div>
