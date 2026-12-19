<script lang="ts">
  /** 排序：拖曳（或 ▲▼）排出順序，最上面是第 1 名。 */
  import type { ActivityInfo, RankingConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as RankingConfig);
  const mine = $derived(room.mine.order);
  const open = $derived(act.status === 'open');
  const locked = $derived(!!mine && !act.common.allowEdit);
  let order = $state<number[]>([]);
  let touched = $state(false);
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');

  $effect(() => {
    const n = cfg.options.length;
    if (mine && mine.length === n) order = [...mine];
    else if (order.length !== n) order = cfg.options.map((_, i) => i);
  });

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length || from === to || !open || locked) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    order = next;
    touched = true;
    st = 'idle';
  }

  /* 拖曳：越過半列高度就換位置 */
  let dragIdx = $state<number | null>(null);
  let offset = $state(0);
  let startY = 0;
  let rowH = 60;
  function down(e: PointerEvent, i: number) {
    if (!open || locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    rowH = (e.currentTarget as HTMLElement).closest('li')!.getBoundingClientRect().height + 8;
    dragIdx = i;
    startY = e.clientY;
    offset = 0;
  }
  function moveP(e: PointerEvent) {
    if (dragIdx == null) return;
    offset = e.clientY - startY;
    const steps = Math.trunc((offset + Math.sign(offset) * rowH * 0.5) / rowH);
    if (steps) {
      const to = Math.max(0, Math.min(order.length - 1, dragIdx + steps));
      if (to !== dragIdx) {
        move(dragIdx, to);
        startY += (to - dragIdx) * rowH;
        offset = e.clientY - startY;
        dragIdx = to;
      }
    }
  }
  function up() {
    dragIdx = null;
    offset = 0;
  }

  async function submit() {
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { order } });
    if (a.ok) {
      st = 'sent';
      touched = false;
    } else {
      st = 'error';
      err = ackMessage(a);
    }
  }
</script>

<div class="flex flex-col gap-3">
  <p class="m-0 text-muted">{t.ranking.hint}</p>
  <ol class="no-select m-0 flex list-none flex-col gap-2 p-0" aria-label={cfg.question}>
    {#each order as opt, i (opt)}
      <li
        class="flex min-h-14 items-center gap-2 rounded-[var(--radius)] border-2 bg-surface pr-1 {dragIdx ===
        i
          ? 'z-10 border-primary shadow-[var(--shadow)]'
          : 'border-border'}"
        style={dragIdx === i ? `transform:translateY(${offset}px)` : ''}
      >
        <span
          class="handle grid h-14 w-12 shrink-0 cursor-grab place-items-center text-[length:var(--fs-button)] font-bold text-primary-ink"
          aria-hidden="true"
          onpointerdown={(e) => down(e, i)}
          onpointermove={moveP}
          onpointerup={up}
          onpointercancel={up}>{i + 1}</span
        >
        <span class="min-w-0 flex-1 py-2 text-[length:var(--fs-button)] font-semibold break-words"
          >{cfg.options[opt] || t.misc.option(opt + 1)}</span
        >
        <button
          type="button"
          class="arrow"
          aria-label="{t.ranking.moveUp}{t.misc.colon}{cfg.options[opt]}"
          disabled={i === 0 || !open || locked}
          onclick={() => move(i, i - 1)}>▲</button
        >
        <button
          type="button"
          class="arrow"
          aria-label="{t.ranking.moveDown}{t.misc.colon}{cfg.options[opt]}"
          disabled={i === order.length - 1 || !open || locked}
          onclick={() => move(i, i + 1)}>▼</button
        >
      </li>
    {/each}
  </ol>
  {#if open && !locked}
    <Button size="lg" block disabled={st === 'sending' || (!!mine && !touched)} onclick={submit}>
      {mine ? t.poll.change : t.submit}
    </Button>
  {/if}
  <Submit state={mine && st === 'idle' && !touched ? 'sent' : st} error={err} />
</div>

<style>
  .handle {
    touch-action: none;
  }
  .arrow {
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 10px;
    background: var(--c-surface-2);
    color: var(--c-text);
    font-size: 18px;
    cursor: pointer;
  }
  .arrow:disabled {
    opacity: 0.3;
  }
</style>
