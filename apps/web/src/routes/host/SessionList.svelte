<script lang="ts">
  /** 講師首頁「我的場次」：搜尋、狀態篩選、排序、精簡列表、次要動作收進「⋯」、分批顯示。 */
  import type { SessionRow } from '@irs/shared';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Seg from '../../lib/ui/Seg.svelte';
  import { link, router } from '../../lib/router.svelte';
  import { t } from '../../lib/strings';
  import { fmtTime } from '../../lib/util';
  import {
    PAGE_SIZE,
    countByStatus,
    filterSessions,
    type SortKey,
    type StatusFilter,
  } from '../../lib/sessionList';

  let {
    sessions,
    canCreate,
    note = '',
    onduplicate,
    onexport,
    onstatus,
    ondelete,
    onrename,
  }: {
    sessions: SessionRow[];
    canCreate: boolean;
    note?: string;
    onduplicate: (s: SessionRow) => void;
    onexport: (s: SessionRow) => void;
    onstatus: (s: SessionRow, status: SessionRow['status']) => void;
    ondelete: (s: SessionRow) => void;
    onrename: (s: SessionRow) => void;
  } = $props();

  const PREF = 'irs.sessionList';
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(PREF) ?? '{}') as { sort?: SortKey };
    } catch {
      return {};
    }
  })();
  const SORTS: SortKey[] = ['recent', 'created', 'title', 'people'];

  let filter = $state<StatusFilter>('all');
  let query = $state('');
  let sort = $state<SortKey>(saved.sort && SORTS.includes(saved.sort) ? saved.sort : 'recent');
  let shown = $state(PAGE_SIZE);
  let menuFor = $state<string | null>(null);

  const counts = $derived(countByStatus(sessions));
  const result = $derived(filterSessions(sessions, filter, query, sort));
  const page = $derived(result.slice(0, shown));
  const rest = $derived(Math.max(0, result.length - shown));

  // 換條件就回到第一批
  $effect(() => {
    void filter;
    void query;
    void sort;
    shown = PAGE_SIZE;
  });
  $effect(() => {
    try {
      localStorage.setItem(PREF, JSON.stringify({ sort }));
    } catch {
      /* 私密模式存不了就算了 */
    }
  });

  function reset() {
    query = '';
    filter = 'all';
  }

  // 「⋯」選單：點外面或按 Esc 關閉
  function toggleMenu(id: string, e: MouseEvent) {
    e.stopPropagation();
    menuFor = menuFor === id ? null : id;
  }
  function menuMount(el: HTMLElement) {
    el.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus();
    const off = (e: MouseEvent) => {
      if (!el.contains(e.target as Node)) menuFor = null;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        menuFor = null;
        (el.previousElementSibling as HTMLElement | null)?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...el.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        const n = items.length;
        items[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus();
      }
    };
    window.addEventListener('click', off);
    window.addEventListener('keydown', key);
    return {
      destroy() {
        window.removeEventListener('click', off);
        window.removeEventListener('keydown', key);
      },
    };
  }
  function pick(fn: () => void) {
    menuFor = null;
    fn();
  }
</script>

<section class="flex flex-col gap-3" aria-labelledby="my-sessions">
  <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
    <h2 id="my-sessions">{t.host.mySessions}</h2>
    {#if sessions.length}
      <span class="text-[length:var(--fs-small)] text-muted" aria-live="polite"
        >{t.host.list.count(page.length, result.length)}</span
      >
    {/if}
  </div>

  {#if sessions.length}
    <div class="tools flex flex-col gap-2">
      <div class="flex flex-wrap gap-2">
        <label class="search">
          <Icon name="search" />
          <input
            type="search"
            bind:value={query}
            placeholder={t.host.list.search}
            aria-label={t.host.list.search}
            enterkeyhint="search"
          />
          {#if query}
            <button
              type="button"
              class="clear"
              aria-label={t.host.list.clearSearch}
              onclick={() => (query = '')}><Icon name="x" /></button
            >
          {/if}
        </label>
        <label class="sort">
          <span class="text-muted">{t.host.list.sort}</span>
          <select bind:value={sort} aria-label={t.host.list.sort}>
            {#each SORTS as k (k)}<option value={k}>{t.host.list.sorts[k]}</option>{/each}
          </select>
        </label>
      </div>
      <Seg
        small
        label={t.host.list.filter}
        bind:value={filter}
        options={[
          { value: 'all', label: `${t.host.list.all} ${counts.all}` },
          { value: 'live', label: `${t.host.status.live} ${counts.live}` },
          { value: 'ended', label: `${t.host.status.ended} ${counts.ended}` },
          { value: 'archived', label: `${t.host.status.archived} ${counts.archived}` },
        ]}
      />
    </div>
  {/if}

  {#if note}<p class="m-0 text-danger" role="alert">⚠ {note}</p>{/if}

  {#if !sessions.length}
    <p class="text-muted">{t.host.noSessions}</p>
  {:else if !result.length}
    <div class="empty">
      <p class="m-0 font-semibold">{t.host.list.none}</p>
      {#if filter === 'all' && counts.archived && query}<p
          class="m-0 text-[length:var(--fs-small)] text-muted"
        >
          {t.host.list.archivedHint}
        </p>{/if}
      <div class="flex flex-wrap gap-2">
        {#if filter === 'all' && counts.archived && query}<Button
            variant="secondary"
            onclick={() => (filter = 'archived')}>{t.host.list.findArchived}</Button
          >{/if}
        <Button variant="ghost" onclick={reset}>{t.host.list.reset}</Button>
      </div>
    </div>
  {:else}
    <ul class="rows">
      {#each page as s (s.id)}
        <li class="row" class:menu-open={menuFor === s.id}>
          <div class="min-w-0 flex-1">
            <div class="flex min-w-0 items-center gap-2">
              <span class="state state-{s.status}">{t.host.status[s.status]}</span>
              <a href="/host/{s.id}" use:link class="name">{s.title}</a>
            </div>
            <div class="meta">
              <span>{t.joinCode} <b class="code">{s.code}</b></span>
              <span>{s.mode === 'named' ? t.misc.named : t.misc.anonymous}</span>
              <span>{s.participants} {t.host.participants}</span>
              <span>{fmtTime(sort === 'created' ? s.createdAt : s.updatedAt)}</span>
              {#if s.role === 'cohost'}<span class="shared"
                  >{t.cohost.shared} · {t.cohost.sharedBy(s.ownerName ?? '')}</span
                >{/if}
            </div>
          </div>
          <div class="acts">
            <Button onclick={() => router.go(`/host/${s.id}`)}>{t.host.open}</Button>
            <Button variant="ghost" onclick={() => router.go(`/host/${s.id}/report`)}
              ><Icon name="poll" /> {t.report.view}</Button
            >
            <div class="relative">
              <button
                type="button"
                class="more"
                aria-label="{t.host.list.more}{t.misc.colon}{s.title}"
                aria-haspopup="menu"
                aria-expanded={menuFor === s.id}
                onclick={(e) => toggleMenu(s.id, e)}><Icon name="more" size={22} /></button
              >
              {#if menuFor === s.id}
                <div
                  class="menu"
                  role="menu"
                  aria-label="{t.host.list.more}{t.misc.colon}{s.title}"
                  use:menuMount
                >
                  <button role="menuitem" onclick={() => pick(() => onrename(s))}
                    ><Icon name="pen" /> {t.host.rename}</button
                  >
                  {#if canCreate}
                    <button role="menuitem" onclick={() => pick(() => onduplicate(s))}
                      ><Icon name="copy" /> {t.host.duplicate}</button
                    >
                  {/if}
                  <button role="menuitem" onclick={() => pick(() => onexport(s))}
                    ><Icon name="download" /> {t.report.export}</button
                  >
                  {#if s.status === 'live'}
                    <button role="menuitem" onclick={() => pick(() => onstatus(s, 'ended'))}
                      ><Icon name="stop" /> {t.host.end}</button
                    >
                  {:else}
                    <button role="menuitem" onclick={() => pick(() => onstatus(s, 'live'))}
                      ><Icon name="play" /> {t.host.reopen}</button
                    >
                  {/if}
                  {#if s.status === 'archived'}
                    <button role="menuitem" onclick={() => pick(() => onstatus(s, 'ended'))}
                      ><Icon name="archive" /> {t.host.unarchive}</button
                    >
                  {:else}
                    <button role="menuitem" onclick={() => pick(() => onstatus(s, 'archived'))}
                      ><Icon name="archive" /> {t.host.archive}</button
                    >
                  {/if}
                  {#if s.role === 'owner'}
                    <hr />
                    <button role="menuitem" class="danger" onclick={() => pick(() => ondelete(s))}
                      ><Icon name="trash" /> {t.delete}</button
                    >
                  {/if}
                </div>
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>
    {#if rest}
      <div class="flex justify-center">
        <Button variant="secondary" onclick={() => (shown += PAGE_SIZE)}
          >{t.host.list.loadMore(Math.min(rest, PAGE_SIZE))}</Button
        >
      </div>
    {/if}
  {/if}
</section>

<style>
  .search {
    flex: 1 1 260px;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 0 6px 0 14px;
    border: 2px solid var(--c-border);
    border-radius: var(--radius);
    background: var(--c-surface);
    color: var(--c-text-muted);
  }
  .search:focus-within {
    border-color: var(--c-focus);
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--c-text);
    font: inherit;
    /* iOS 小於 16px 會自動放大畫面 */
    font-size: max(16px, 1em);
  }
  .search input::-webkit-search-cancel-button {
    display: none;
  }
  .clear {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .clear:hover {
    background: var(--c-surface-2);
  }
  .sort {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    padding-left: 14px;
    border: 2px solid var(--c-border);
    border-radius: var(--radius);
    background: var(--c-surface);
  }
  .sort select {
    min-height: calc(var(--tap) - 4px);
    border: 0;
    background: transparent;
    color: var(--c-text);
    font: inherit;
    font-weight: 600;
    padding-right: 10px;
    cursor: pointer;
  }
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-border);
    border-radius: var(--radius-lg);
    background: var(--c-surface);
    box-shadow: var(--shadow);
  }
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px 16px;
    padding: 12px 16px;
  }
  .row + .row {
    border-top: 1px solid var(--c-border);
  }
  .row:first-child {
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }
  .row:last-child {
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  }
  .row:hover {
    background: color-mix(in srgb, var(--c-surface-2) 45%, transparent);
  }
  .row.menu-open {
    z-index: 2;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--c-text);
    text-decoration: none;
  }
  .name:hover {
    text-decoration: underline;
  }
  .state {
    flex: none;
    padding: 1px 9px;
    border-radius: 999px;
    font-size: var(--fs-small);
    font-weight: 700;
    background: var(--c-surface-2);
    color: var(--c-text-muted);
    user-select: none;
  }
  .state-live {
    background: var(--c-ok-soft);
    color: var(--c-ok);
  }
  .state-archived {
    background: transparent;
    border: 1px dashed var(--c-border);
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin-top: 2px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
  .code {
    letter-spacing: 0.12em;
    color: var(--c-text);
  }
  .shared {
    color: var(--c-on-primary-soft);
    font-weight: 600;
  }
  .acts {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .more {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--c-text);
    cursor: pointer;
  }
  .more:hover,
  .more[aria-expanded='true'] {
    background: var(--c-surface-2);
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    z-index: 20;
    min-width: 190px;
    padding: 6px;
    border: 1px solid var(--c-border);
    border-radius: var(--radius);
    background: var(--c-surface);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.16);
  }
  .menu button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--c-text);
    font: inherit;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    user-select: none;
  }
  .menu button:hover,
  .menu button:focus-visible {
    background: var(--c-surface-2);
  }
  .menu .danger {
    color: var(--c-danger);
  }
  .menu hr {
    margin: 4px 6px;
    border: 0;
    border-top: 1px solid var(--c-border);
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 20px;
    border: 2px dashed var(--c-border);
    border-radius: var(--radius-lg);
  }
  @media (max-width: 640px) {
    .row {
      flex-wrap: wrap;
      padding: 12px;
    }
    .acts {
      width: 100%;
    }
    .acts > :global(.btn:first-child) {
      flex: 1;
    }
    .sort {
      flex: 1 1 100%;
    }
    /* 四個狀態鈕擠在同一行 */
    .tools :global([role='radiogroup']) {
      flex-wrap: nowrap;
      gap: 6px;
    }
    .tools :global([role='radiogroup'] button) {
      flex: 1 1 auto;
      padding: 0 6px;
      white-space: nowrap;
    }
    .meta {
      gap: 2px 10px;
    }
    .sort select {
      flex: 1;
    }
  }
</style>
