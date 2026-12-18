<script lang="ts">
  /** 舞台：講師推播課程資料時，全螢幕顯示資料名稱與大 QR 碼。點一下先收起（講師再推播會再出現）。 */
  import type { RoomClient } from '../room.svelte';
  import Icon from '../ui/Icon.svelte';
  import { qrSvg } from '../qr';
  import { t } from '../strings';
  import { fullUrl, hostOf, resIcon } from './res';

  let { room }: { room: RoomClient } = $props();
  const push = $derived(room.session?.push ?? null);
  let hidden = $state(0);
  const show = $derived(!!push && push.at !== hidden);
  const qr = $derived(push ? qrSvg(fullUrl(push.url)) : '');
</script>

{#if show && push}
  <button
    type="button"
    class="pushov no-select fixed inset-0 z-50 flex cursor-zoom-out flex-col items-center justify-center gap-[2vh] border-0 bg-bg p-[3vh] text-text"
    aria-label={t.stage.qrClose}
    onclick={() => (hidden = push.at)}
  >
    <span
      class="flex max-w-[90vw] items-center gap-[1vw] text-[length:var(--fs-stage-title)] leading-tight font-bold"
    >
      <Icon name={resIcon({ kind: push.kind, mime: push.kind === 'file' ? 'file' : undefined })} />
      <span class="break-words">{push.title}</span>
    </span>
    <span class="qr block w-[min(80vw,62vh)] rounded-3xl bg-white p-[2vh]">{@html qr}</span>
    <span class="text-[length:var(--fs-stage-body)] leading-tight text-muted"
      >{t.res.scan}{push.kind === 'link' ? ` · ${hostOf(push.url)}` : ''}</span
    >
  </button>
{/if}

<style>
  .qr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  .pushov {
    animation: fade 0.25s ease-out;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pushov {
      animation: none;
    }
  }
</style>
