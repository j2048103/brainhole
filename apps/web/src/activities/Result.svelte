<script lang="ts">
  /** 活動結果（舞台、講師預覽、學員「顯示即時結果」共用）。 */
  import type { ActivityInfo, PollAgg, ScaleAgg, WordAgg } from '@irs/shared';
  import type { RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import PollResult from './PollResult.svelte';
  import ScaleResult from './ScaleResult.svelte';
  import WordResult from './WordResult.svelte';
  import TextList from './TextList.svelte';
  import Board from './board/Board.svelte';

  let {
    act,
    room,
    role,
    big = false,
  }: {
    act: ActivityInfo;
    room: RoomClient;
    role: 'host' | 'stage' | 'participant';
    big?: boolean;
  } = $props();
  const hidden = $derived(
    room.agg === null && (act.type === 'poll' || act.type === 'scale' || act.type === 'wordcloud'),
  );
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
{:else if act.type === 'board'}
  <Board {act} {room} {role} />
{:else}
  <TextList {act} {room} {role} {big} limit={big && act.type === 'qa' ? 6 : 0} />
{/if}
