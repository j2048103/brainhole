<script lang="ts">
  /** 學員看到的課程資料清單（上課中的「資料」對話框、課後複習頁、研習結束畫面共用）。 */
  import type { Resource } from '@irs/shared';
  import Icon from '../ui/Icon.svelte';
  import { t } from '../strings';
  import { resIcon, resSub } from './res';

  let { list }: { list: Resource[] } = $props();
</script>

<ul class="m-0 flex list-none flex-col gap-2 p-0">
  {#each list as r (r.id)}
    <li>
      <a
        class="res flex min-h-16 items-center gap-3 rounded-[var(--radius-lg)] border-2 border-border bg-surface px-3 py-2 text-text no-underline"
        href={r.url}
        target="_blank"
        rel="noopener noreferrer"
        download={r.kind === 'file' && !r.mime?.startsWith('image/') && r.mime !== 'application/pdf'
          ? r.name
          : undefined}
      >
        <span class="ic ic-{r.kind}" aria-hidden="true"><Icon name={resIcon(r)} /></span>
        <span class="flex min-w-0 flex-1 flex-col">
          <b class="break-words">{r.title}</b>
          {#if r.note}<span class="text-[length:var(--fs-small)] break-words">{r.note}</span>{/if}
          <span class="truncate text-[length:var(--fs-small)] text-muted">{resSub(r)}</span>
        </span>
        <span class="go flex-none text-[length:var(--fs-small)] font-bold text-primary-ink"
          >{r.kind === 'file' ? t.res.download : t.res.openLink}
          <Icon name={r.kind === 'file' ? 'download' : 'arrow'} /></span
        >
      </a>
    </li>
  {/each}
</ul>

<style>
  .res:hover {
    border-color: var(--c-primary);
  }
  .ic {
    flex: none;
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: var(--radius);
    font-size: 1.25rem;
    background: var(--c-primary-soft);
    color: var(--c-on-primary-soft);
  }
  .ic-link {
    background: var(--c-surface-2);
    color: var(--c-text);
  }
</style>
