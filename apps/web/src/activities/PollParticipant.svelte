<script lang="ts">
  import type { ActivityInfo, PollConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as PollConfig);
  const mine = $derived(room.mine.choices ?? []);
  let picked = $state<number[]>([]);
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  const open = $derived(act.status === 'open');
  const locked = $derived(mine.length > 0 && !act.common.allowEdit);
  const max = $derived(cfg.multi ? Math.min(cfg.maxChoices, cfg.options.length) : 1);

  $effect(() => {
    // 收到伺服器確認的答案時同步畫面
    if (mine.length) picked = [...mine];
  });

  function toggle(i: number) {
    if (!open || locked) return;
    if (!cfg.multi) picked = [i];
    else if (picked.includes(i)) picked = picked.filter((x) => x !== i);
    else if (picked.length < max) picked = [...picked, i];
    st = 'idle';
  }

  async function submit() {
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { choices: picked } });
    if (a.ok) st = 'sent';
    else {
      st = 'error';
      err = ackMessage(a);
    }
  }
  const same = $derived(picked.length === mine.length && picked.every((x) => mine.includes(x)));
</script>

<div class="flex flex-col gap-3">
  <p class="m-0 text-muted">{cfg.multi ? t.poll.pickUpTo(max) : t.poll.pickOne}</p>
  <div class="flex flex-col gap-2" role={cfg.multi ? 'group' : 'radiogroup'} aria-label={cfg.question}>
    {#each cfg.options as o, i (i)}
      {@const on = picked.includes(i)}
      <button
        type="button"
        role={cfg.multi ? 'checkbox' : 'radio'}
        aria-checked={on}
        disabled={!open || locked}
        onclick={() => toggle(i)}
        class="flex min-h-14 items-center gap-3 rounded-[var(--radius)] border-2 px-4 text-left text-[length:var(--fs-button)] font-semibold {on
          ? 'border-primary bg-primary-soft text-on-primary-soft shadow-[0_2px_0_var(--c-primary)]'
          : 'border-border bg-surface text-text shadow-[0_2px_0_var(--c-border)]'} disabled:opacity-70"
      >
        <span
          aria-hidden="true"
          class="grid h-8 w-8 shrink-0 place-items-center border-2 {cfg.multi
            ? 'rounded-md'
            : 'rounded-full'} text-[length:var(--fs-small)] font-bold {on
            ? 'border-primary bg-primary text-on-primary'
            : 'border-border text-muted'}">{on ? '✓' : cfg.multi ? '' : String.fromCharCode(65 + i)}</span
        >
        <span class="break-words">{o || t.misc.option(i + 1)}</span>
      </button>
    {/each}
  </div>
  {#if open && !locked}
    <Button
      size="lg"
      block
      disabled={!picked.length || st === 'sending' || (same && mine.length > 0)}
      onclick={submit}
    >
      {mine.length ? t.poll.change : t.submit}
    </Button>
  {/if}
  <Submit state={mine.length && st === 'idle' ? 'sent' : st} error={err} />
</div>
