<script lang="ts">
  import type { ActivityInfo, ScaleConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as ScaleConfig);
  const mine = $derived(room.mine.ratings);
  let ratings = $state<(number | null)[]>([]);
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  const open = $derived(act.status === 'open');
  const locked = $derived(!!mine && !act.common.allowEdit);

  $effect(() => {
    ratings = mine ? [...mine] : cfg.items.map(() => null);
  });

  async function submit() {
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { ratings } });
    if (a.ok) st = 'sent';
    else {
      st = 'error';
      err = ackMessage(a);
    }
  }
  const nums = $derived(Array.from({ length: cfg.max }, (_, i) => i + 1));
</script>

<div class="flex flex-col gap-5">
  {#each cfg.items as item, i (i)}
    <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-[length:var(--fs-button)] font-semibold break-words"
        >{item || t.misc.item(i + 1)}</legend
      >
      <div
        class="grid gap-1.5 {cfg.max === 10 ? 'grid-cols-5' : 'grid-cols-5'}"
        role="radiogroup"
        aria-label={item}
      >
        {#each nums as n (n)}
          <button
            type="button"
            role="radio"
            aria-checked={ratings[i] === n}
            disabled={!open || locked}
            onclick={() => {
              ratings[i] = n;
              st = 'idle';
            }}
            class="min-h-[var(--tap)] rounded-[var(--radius)] border-2 text-[length:var(--fs-button)] font-bold {ratings[
              i
            ] === n
              ? 'border-primary bg-primary text-on-primary'
              : 'border-border bg-surface text-text'} disabled:opacity-70">{n}</button
          >
        {/each}
      </div>
      <div class="flex justify-between text-[length:var(--fs-small)] text-muted">
        <span>1 {cfg.minLabel}</span><span>{cfg.max} {cfg.maxLabel}</span>
      </div>
    </fieldset>
  {/each}
  {#if open && !locked}
    <Button size="lg" block disabled={ratings.every((r) => r == null) || st === 'sending'} onclick={submit}>
      {mine ? t.poll.change : t.submit}
    </Button>
  {/if}
  <Submit state={mine && st === 'idle' ? 'sent' : st} error={err} />
</div>
