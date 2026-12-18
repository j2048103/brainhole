<script lang="ts">
  /**
   * 課後複習頁（/r/加入碼）：研習結束後，學員點同一個加入網址就會到這裡。
   * 不必登入、換手機也能看講師給的資料與公開的成果；這台裝置加入過的話，另外看得到自己的作答。
   */
  import { untrack } from 'svelte';
  import {
    activityHeadline,
    type ActivityInfo,
    type BoardConfig,
    type BoardObj,
    type PollAgg,
    type QuadAgg,
    type QuizAgg,
    type RankAgg,
    type ReviewInfo,
    type ScaleAgg,
    type TextItem,
    type WordAgg,
  } from '@irs/shared';
  import * as api from '../lib/api';
  import type { RoomClient } from '../lib/room.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { link, router } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { rt } from './review.strings';
  import Brand from '../lib/ui/Brand.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import ResList from '../lib/res/ResList.svelte';
  import { mineText } from '../lib/res/mine';
  import PollResult from '../activities/PollResult.svelte';
  import ScaleResult from '../activities/ScaleResult.svelte';
  import WordResult from '../activities/WordResult.svelte';
  import TextList from '../activities/TextList.svelte';
  import RankingResult from '../activities/RankingResult.svelte';
  import QuadrantResult from '../activities/QuadrantResult.svelte';
  import QuizResult from '../activities/QuizResult.svelte';
  import { boardDataUrl } from '../activities/board/png';

  let { code: codeProp }: { code: string } = $props();
  const code = untrack(() => codeProp);
  let rv = $state<ReviewInfo | null>(null);
  let err = $state<'' | 'closed' | 'live' | 'notfound' | 'failed'>('');
  let boards = $state<Record<string, string[]>>({});

  /** 給結果元件用的唯讀「房間」 */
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

  /** 有這台裝置的學員憑證就帶上（附上自己的作答） */
  async function getReview(c: string): Promise<ReviewInfo> {
    const tok = api.loadToken('participant', c)?.token;
    let res: Response;
    try {
      res = await fetch(`/api/review?code=${encodeURIComponent(c)}`, {
        headers: tok ? { authorization: `Bearer ${tok}` } : {},
      });
    } catch {
      throw new api.ApiError(0, 'network');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new api.ApiError(res.status, (data as { error?: string }).error ?? 'error');
    return data as ReviewInfo;
  }

  async function load() {
    try {
      rv = await getReview(code);
      prefs.useSession(rv.theme);
    } catch (e) {
      const c = e instanceof api.ApiError ? e.code : '';
      if (c === 'closed') {
        // 研習還在進行中就回加入頁
        try {
          const info = await api.joinInfo(code);
          if (info.open) return router.go(`/j/${code}`, true);
        } catch {}
        err = 'closed';
      } else err = c === 'not_found' ? 'notfound' : 'failed';
      return;
    }
    for (const a of rv.acts) {
      if (a.info.type !== 'board' || !a.pub) continue;
      const cfg = a.info.config as BoardConfig;
      const objs = ((a.view.items ?? []) as BoardObj[]).filter((o) => !o.hidden);
      const pages: string[] = [];
      for (const f of cfg.frames)
        pages.push(
          await boardDataUrl(
            objs.filter((o) => o.frame === f.id),
            f,
            rv.sid,
          ),
        );
      boards[a.info.id] = pages;
    }
  }
  void load();

  const info = (a: ReviewInfo['acts'][number]) => a.info as unknown as ActivityInfo;
  const pubs = $derived(rv?.acts.filter((a) => a.pub) ?? []);
  const mine = $derived(
    rv?.you
      ? rv.acts.map((a) => ({ a, lines: mineText(info(a), a.view) })).filter((x) => x.lines.length)
      : [],
  );
  const date = (n: number) => new Date(n).toLocaleDateString(document.documentElement.lang || 'zh-TW');
</script>

<main class="mx-auto flex min-h-[calc(100dvh-110px)] max-w-2xl flex-col gap-4 px-4 py-4">
  <header class="flex items-center gap-2">
    <Brand size={30} phone={30} />
    <span class="flex-1"></span>
    <ModeSwitch />
    <LangSwitch />
  </header>

  {#if err}
    <Card class="py-10 text-center">
      <p class="m-0 text-[length:var(--fs-h2)] font-semibold">
        {err === 'closed' ? rt.closed : err === 'notfound' ? t.notFound : t.joinPage.failed}
      </p>
      {#if err === 'closed'}<p class="mt-2 text-muted">{rt.closedHint}</p>{/if}
      <a class="mt-4 inline-block text-primary-ink underline" href="/" use:link>{t.home}</a>
    </Card>
  {:else if !rv}
    <p class="text-muted">{rt.loading}</p>
  {:else}
    <section class="flex flex-col gap-1">
      <span class="chip tape self-start" style="--tc: var(--c-primary)"
        ><Icon name="archive" /> {rt.title}</span
      >
      <h1 class="m-0 mt-1 break-words">{rv.title}</h1>
      {#if rv.until}<p class="m-0 text-[length:var(--fs-small)] text-muted">
          {rt.until(date(rv.until))}
        </p>{/if}
      {#if rv.you}
        <p class="m-0 mt-2 font-semibold">{rt.hi(rv.you.name)}</p>
        {#if rv.you.cert}
          <a
            class="mt-2 flex min-h-[var(--tap)] items-center justify-center gap-2 self-start rounded-full bg-primary px-5 font-bold text-on-primary no-underline"
            href="/room/{code}"
            use:link><Icon name="award" /> {rt.cert}</a
          >
        {/if}
      {/if}
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="rv-files">
      <h2 id="rv-files" class="m-0 flex items-center gap-2 text-[length:var(--fs-h2)]">
        <Icon name="clip" />
        {rt.files}
      </h2>
      {#if rv.res.length}<ResList list={rv.res} />
      {:else}<p class="m-0 text-muted">{rt.noFiles}</p>{/if}
    </section>

    {#if mine.length}
      <section class="flex flex-col gap-2" aria-labelledby="rv-mine">
        <h2 id="rv-mine" class="m-0 flex items-center gap-2 text-[length:var(--fs-h2)]">
          <Icon name="pen" />
          {rt.mine}
          <span class="text-[length:var(--fs-small)] font-normal text-muted">{rt.mineHint}</span>
        </h2>
        <Card class="max-sm:p-4">
          <ul class="m-0 flex list-none flex-col gap-3 p-0">
            {#each mine as m (m.a.info.id)}
              <li class="flex flex-col gap-0.5">
                <span class="text-[length:var(--fs-small)] text-muted"
                  ><Icon name={m.a.info.type} />
                  {activityHeadline(info(m.a)) || t.type[m.a.info.type]}</span
                >
                {#each m.lines as l, k (k)}<b class="break-words">{l}</b>{/each}
              </li>
            {/each}
          </ul>
        </Card>
      </section>
    {/if}

    {#if pubs.length}
      <section class="flex flex-col gap-3" aria-labelledby="rv-results">
        <h2 id="rv-results" class="m-0 flex items-center gap-2 text-[length:var(--fs-h2)]">
          <Icon name="poll" />
          {rt.results}
        </h2>
        {#each pubs as a (a.info.id)}
          {@const act = info(a)}
          {@const agg = a.view.agg ?? null}
          <Card class="max-sm:p-4">
            <div class="text-[length:var(--fs-small)] text-muted">
              <Icon name={act.type} />
              {t.type[act.type]}
            </div>
            <h3 class="m-0 mb-3 break-words">{activityHeadline(act) || t.type[act.type]}</h3>
            {#if act.type === 'poll'}<PollResult {act} agg={agg as PollAgg} />
            {:else if act.type === 'scale'}<ScaleResult {act} agg={agg as ScaleAgg} />
            {:else if act.type === 'wordcloud'}<WordResult {act} agg={agg as WordAgg} />
            {:else if act.type === 'ranking'}<RankingResult {act} agg={agg as RankAgg} />
            {:else if act.type === 'quadrant'}<QuadrantResult {act} agg={agg as QuadAgg} />
            {:else if act.type === 'quiz'}<QuizResult {act} agg={agg as QuizAgg} />
            {:else if act.type === 'board'}
              {#each boards[act.id] ?? [] as src, k (k)}
                <img {src} alt="{t.type.board} {k + 1}" class="mb-2 w-full rounded-lg border border-border" />
              {:else}<p class="text-muted">{t.loading}</p>
              {/each}
            {:else}
              {@const items = ((a.view.items ?? []) as TextItem[]).filter((x) => !x.hidden)}
              {#if items.length}<TextList {act} room={staticRoom(items)} role="stage" />{/if}
            {/if}
          </Card>
        {/each}
      </section>
    {/if}
  {/if}
</main>
