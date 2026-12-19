<script lang="ts">
  /** 小測驗：單選；公布後顯示自己答對或答錯。 */
  import type { ActivityInfo, QuizConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as QuizConfig);
  const mine = $derived(room.mine.choice);
  const open = $derived(act.status === 'open');
  const locked = $derived(mine != null && !act.common.allowEdit);
  const revealed = $derived(act.status === 'revealed' && cfg.correct >= 0);
  let picked = $state<number | null>(null);
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  $effect(() => {
    if (mine != null) picked = mine;
  });

  async function submit() {
    if (picked == null) return;
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { choice: picked } });
    if (a.ok) st = 'sent';
    else {
      st = 'error';
      err = ackMessage(a);
    }
  }
  const right = $derived(revealed && mine === cfg.correct);
</script>

<div class="flex flex-col gap-3">
  {#if revealed}
    <p
      class="m-0 rounded-[var(--radius)] px-4 py-3 text-[length:var(--fs-h2)] font-bold {right
        ? 'bg-ok-soft text-ok'
        : 'bg-danger-soft text-danger'}"
      role="status"
    >
      {mine == null
        ? t.quiz.answerIs(cfg.options[cfg.correct] ?? '')
        : right
          ? '🎉 ' + t.quiz.right
          : t.quiz.wrong}
    </p>
    {#if cfg.explain}<p class="m-0 break-words">{cfg.explain}</p>{/if}
  {:else}
    <p class="m-0 text-muted">{t.quiz.pick}</p>
  {/if}
  <div class="flex flex-col gap-2" role="radiogroup" aria-label={cfg.question}>
    {#each cfg.options as o, i (i)}
      {@const on = picked === i}
      {@const good = revealed && i === cfg.correct}
      <button
        type="button"
        role="radio"
        aria-checked={on}
        disabled={!open || locked}
        onclick={() => {
          picked = i;
          st = 'idle';
        }}
        class="flex min-h-14 items-center gap-3 rounded-[var(--radius)] border-2 px-4 text-left text-[length:var(--fs-button)] font-semibold {good
          ? 'border-ok bg-ok-soft text-ok'
          : on
            ? 'border-primary bg-primary-soft text-on-primary-soft shadow-[0_2px_0_var(--c-primary)]'
            : 'border-border bg-surface text-text shadow-[0_2px_0_var(--c-border)]'} disabled:opacity-80"
      >
        <span
          aria-hidden="true"
          class="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 font-bold {on
            ? 'border-primary bg-primary text-on-primary'
            : 'border-border'}">{good ? '✓' : String.fromCharCode(65 + i)}</span
        >
        <span class="break-words">{o || t.misc.option(i + 1)}</span>
      </button>
    {/each}
  </div>
  {#if open && !locked}
    <Button
      size="lg"
      block
      disabled={picked == null || st === 'sending' || (mine != null && picked === mine)}
      onclick={submit}
    >
      {mine != null ? t.poll.change : t.submit}
    </Button>
  {/if}
  <Submit state={mine != null && st === 'idle' ? 'sent' : st} error={err} />
  {#if mine != null && !revealed && act.status !== 'open'}<p class="m-0 text-muted">
      {t.quiz.waitReveal}
    </p>{/if}
</div>
