<script lang="ts">
  import { locale } from '../lib/i18n';
  /**
   * 活動報告（規格第 5 節「PDF 報告」）：每個活動一頁，含題目、結果圖表與白板截圖。
   * 用瀏覽器列印「另存為 PDF」，不需要伺服器產生 PDF。
   */
  import Icon from '../lib/ui/Icon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import {
    activityHeadline,
    type ActivityInfo,
    type BoardConfig,
    type BoardObj,
    type PollAgg,
    type QuadAgg,
    type QuizAgg,
    type RankAgg,
    type Report,
    type ScaleAgg,
    type TextItem,
    type WordAgg,
  } from '@irs/shared';
  import * as api from '../lib/api';
  import type { RoomClient } from '../lib/room.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import Button from '../lib/ui/Button.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import PollResult from '../activities/PollResult.svelte';
  import ScaleResult from '../activities/ScaleResult.svelte';
  import WordResult from '../activities/WordResult.svelte';
  import TextList from '../activities/TextList.svelte';
  import RankingResult from '../activities/RankingResult.svelte';
  import QuadrantResult from '../activities/QuadrantResult.svelte';
  import QuizResult from '../activities/QuizResult.svelte';
  import { boardDataUrl } from '../activities/board/png';

  let { sid: sidProp }: { sid: string } = $props();
  const sid = untrack(() => sidProp);
  let rep = $state<Report | null>(null);
  let err = $state('');
  let boards = $state<Record<string, string[]>>({});

  onMount(() => prefs.force('light'));
  onDestroy(() => prefs.force(null));

  /** 給結果元件用的唯讀「房間」：只有這個活動的資料，不會送出任何東西 */
  function staticRoom(items: TextItem[]): RoomClient {
    return {
      textItems: items,
      boardItems: [],
      items: {},
      editing: {},
      drag: {},
      mine: {},
      send: async () => ({ ok: true }),
      transient() {},
      resync() {},
    } as unknown as RoomClient;
  }

  async function load() {
    try {
      rep = await api.getReport(sid);
    } catch {
      err = t.stage.invalid;
      return;
    }
    // 白板每頁畫成圖片
    for (const a of rep.activities) {
      if (a.info.type !== 'board') continue;
      const cfg = a.info.config as BoardConfig;
      const objs = ((a.view.items ?? []) as BoardObj[]).filter((o) => !o.hidden);
      const pages: string[] = [];
      for (const f of cfg.frames)
        pages.push(
          await boardDataUrl(
            objs.filter((o) => o.frame === f.id),
            f,
            sid,
          ),
        );
      boards[a.info.id] = pages;
    }
  }
  void load();

  const info = (a: Report['activities'][number]) => a.info as unknown as ActivityInfo;
  const words = (agg: unknown): WordAgg | null => {
    const w = agg as WordAgg | null;
    return w ? { ...w, words: w.words.filter((x) => !x.hidden) } : null;
  };
  let busy = $state(false);
  let note = $state('');
  async function pdf() {
    if (!rep) return;
    busy = true;
    note = '';
    try {
      const { downloadReportPdf } = await import('../lib/reportPdf');
      await downloadReportPdf(sid, $state.snapshot(rep) as Report);
    } catch {
      note = t.report.failed;
    } finally {
      busy = false;
    }
  }
  const date = (n: number) => new Date(n).toLocaleString(locale);
</script>

<main class="report mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6">
  <div class="no-print flex flex-wrap items-center gap-2">
    <Button variant="ghost" onclick={() => router.go(`/host/${sid}`)}>{t.report.back}</Button>
    <span class="flex-1"></span>
    <Button disabled={!rep || busy} aria-busy={busy} onclick={pdf}
      ><Icon name="download" /> {busy ? t.report.making : t.report.pdf}</Button
    >
    <Button variant="secondary" onclick={() => api.download(api.exportXlsxUrl(sid))}
      ><Icon name="download" /> {t.report.excel}</Button
    >
    <Button variant="ghost" disabled={!rep} onclick={() => print()}
      ><Icon name="print" /> {t.report.print}</Button
    >
  </div>
  {#if note}<p class="no-print m-0 font-semibold text-danger" role="alert">⚠ {note}</p>{/if}
  <p class="no-print m-0 text-muted">{t.report.printHint}</p>

  {#if err}
    <p class="text-danger">⚠ {err}</p>
  {:else if !rep}
    <p class="text-muted">{t.loading}</p>
  {:else}
    <header class="page copyable flex flex-col gap-2 border-b border-border pb-4">
      <Brand size={52} />
      <h1 class="m-0">{rep.title}</h1>
      <p class="m-0 text-muted">
        {t.report.title} · {date(rep.createdAt)} · {rep.participants}
        {t.report.participants} · {t.report.generated}
        {date(Date.now())}
      </p>
      <ol class="m-0 pl-6">
        {#each rep.activities as a (a.info.id)}
          <li>{t.type[a.info.type]}{t.misc.colon}{activityHeadline(info(a)) || t.type[a.info.type]}</li>
        {/each}
      </ol>
    </header>

    {#each rep.activities as a, i (a.info.id)}
      {@const act = info(a)}
      {@const agg = a.view.agg ?? null}
      <section class="page flex flex-col gap-3">
        <div class="text-[length:var(--fs-small)] text-muted">
          #{i + 1}
          <Icon name={act.type} />
          {t.type[act.type]} · {t.status[act.status]} · {act.count}
          {t.stage.responses}
        </div>
        <h2 class="m-0 break-words">{activityHeadline(act) || t.type[act.type]}</h2>
        {#if act.title && activityHeadline({ ...act, title: '' })}
          <p class="m-0 break-words">{activityHeadline({ ...act, title: '' })}</p>
        {/if}
        <div class="result">
          {#if act.type === 'poll'}<PollResult {act} agg={agg as PollAgg} />
          {:else if act.type === 'scale'}<ScaleResult {act} agg={agg as ScaleAgg} />
          {:else if act.type === 'wordcloud'}<WordResult {act} agg={words(agg)} />
          {:else if act.type === 'ranking'}<RankingResult {act} agg={agg as RankAgg} />
          {:else if act.type === 'quadrant'}<QuadrantResult {act} agg={agg as QuadAgg} />
          {:else if act.type === 'quiz'}<QuizResult {act} agg={agg as QuizAgg} />
          {:else if act.type === 'board'}
            {#each boards[act.id] ?? [] as src, k (k)}
              <figure class="m-0 mb-3">
                <img
                  {src}
                  alt="{t.type.board} {t.report.page(k + 1)}"
                  class="w-full rounded-lg border border-border"
                />
                {#if (boards[act.id]?.length ?? 0) > 1}<figcaption
                    class="text-[length:var(--fs-small)] text-muted"
                  >
                    {t.report.page(k + 1)}
                  </figcaption>{/if}
              </figure>
            {:else}<p class="text-muted">{t.loading}</p>
            {/each}
          {:else}
            {@const items = ((a.view.items ?? []) as TextItem[]).filter((x) => !x.hidden)}
            {#if items.length}
              <TextList {act} room={staticRoom(items)} role="stage" />
            {:else}<p class="text-muted">{t.report.empty}</p>{/if}
          {/if}
        </div>
      </section>
    {/each}
  {/if}
</main>

<style>
  .report .page {
    break-inside: avoid-page;
  }
  .report section.page {
    padding-top: 12px;
    border-top: 1px solid var(--c-border);
  }
  @media print {
    :global(body) {
      background: var(--c-surface);
    }
    .no-print {
      display: none !important;
    }
    .report {
      max-width: none;
      padding: 0;
    }
    .report section.page {
      break-before: page;
      border-top: 0;
    }
    .result :global(*) {
      transition: none !important;
    }
  }
</style>
