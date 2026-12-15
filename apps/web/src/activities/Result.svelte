<script lang="ts">
  /** 活動結果（舞台、講師預覽、學員「顯示即時結果」共用）。 */
  import {
    ACTIVITY_KIND,
    type ActivityInfo,
    type PollAgg,
    type QuadAgg,
    type QuizAgg,
    type RankAgg,
    type ScaleAgg,
    type WordAgg,
  } from '@irs/shared';
  import type { Snippet } from 'svelte';
  import type { RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import PollResult from './PollResult.svelte';
  import ScaleResult from './ScaleResult.svelte';
  import WordResult from './WordResult.svelte';
  import TextList from './TextList.svelte';
  import Board from './board/Board.svelte';
  import RankingResult from './RankingResult.svelte';
  import QuadrantResult from './QuadrantResult.svelte';
  import QuizResult from './QuizResult.svelte';
  import SegmentView from './SegmentView.svelte';
  import GalleryWall from './GalleryWall.svelte';

  let {
    act,
    room,
    role,
    big = false,
    timer,
  }: {
    act: ActivityInfo;
    room: RoomClient;
    role: 'host' | 'stage' | 'participant';
    big?: boolean;
    /** 舞台：流程說明頁裡的視覺化倒數（由舞台頁提供，學員手機不下載這段程式） */
    timer?: Snippet;
  } = $props();
  const hidden = $derived(room.agg === null && ACTIVITY_KIND[act.type] === 'agg');
</script>

{#if hidden}
  <div
    class="grid place-items-center gap-3 py-10 text-center {big ? 'text-[length:var(--fs-stage-body)]' : ''}"
  >
    <div class="text-[3em]" aria-hidden="true">🙈</div>
    <p class="m-0 font-semibold">{t.room.resultsHidden}</p>
  </div>
{:else if act.type === 'poll'}
  <PollResult {act} agg={room.agg as PollAgg} {big} />
{:else if act.type === 'scale'}
  <ScaleResult {act} agg={room.agg as ScaleAgg} {big} />
{:else if act.type === 'wordcloud'}
  <WordResult {act} agg={room.agg as WordAgg} {room} host={role === 'host'} {big} />
{:else if act.type === 'ranking'}
  <RankingResult {act} agg={room.agg as RankAgg} {big} />
{:else if act.type === 'quadrant'}
  <QuadrantResult
    {act}
    agg={room.agg as QuadAgg}
    {big}
    mine={role === 'participant' ? room.mine.pt : undefined}
  />
{:else if act.type === 'quiz'}
  <QuizResult {act} agg={room.agg as QuizAgg} {big} />
{:else if act.type === 'gallery'}
  <GalleryWall {act} {room} {role} {big} />
{:else if act.type === 'segment'}
  <SegmentView {act} {room} {big} {timer} />
{:else if act.type === 'board'}
  <Board {act} {room} {role} />
{:else}
  <TextList {act} {room} {role} {big} limit={big && act.type === 'qa' ? 6 : 0} />
{/if}
