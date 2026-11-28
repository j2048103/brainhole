<script lang="ts">
  import type { ActivityInfo, WordcloudConfig } from '@irs/shared';
  import { WORD_MAX } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { loadDraft, saveDraft } from '../lib/draft';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as WordcloudConfig);
  const words = $derived(room.mine.words ?? []);
  const left = $derived(Math.max(0, cfg.perPerson - words.length));
  const open = $derived(act.status === 'open');
  const dk = $derived(`wc.${act.id}`);
  let word = $state(loadDraft(`wc.${(() => act.id)()}`));
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  $effect(() => saveDraft(dk, word));

  async function send(w: string) {
    const v = w.trim();
    if (!v) return;
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { word: v } });
    if (a.ok) {
      st = 'sent';
      if (w === word) word = '';
    } else {
      st = 'error';
      err = ackMessage(a);
    }
  }
  async function remove(id: string) {
    const a = await room.send({ t: 'remove', aid: act.id, id });
    if (!a.ok) {
      st = 'error';
      err = ackMessage(a);
    }
  }
</script>

<div class="flex flex-col gap-3">
  {#if open}
    {#if left > 0}
      <form
        class="flex flex-col gap-2"
        onsubmit={(e) => {
          e.preventDefault();
          void send(word);
        }}
      >
        <Field
          label={t.wordcloud.placeholder}
          bind:value={word}
          maxlength={WORD_MAX}
          autocomplete="off"
          enterkeyhint="send"
          big
        />
        <Button type="submit" size="lg" block disabled={!word.trim() || st === 'sending'}>{t.submit}</Button>
      </form>
      <p class="m-0 text-muted">{t.wordcloud.left(left)}</p>
      {#if cfg.suggestions.length}
        <div class="flex flex-wrap gap-2">
          {#each cfg.suggestions.filter((s) => s) as s (s)}
            <button
              type="button"
              class="chip min-h-[var(--tap)] rounded-full border-2 border-border bg-surface px-4 font-semibold text-text hover:bg-surface-2"
              disabled={words.some((w) => w.w === s)}
              onclick={() => send(s)}>{s}</button
            >
          {/each}
        </div>
      {/if}
    {:else}
      <p class="m-0 rounded-xl bg-ok-soft px-4 py-2 font-semibold text-ok">✓ {t.wordcloud.full}</p>
    {/if}
  {/if}
  <Submit state={st} error={err} />
  {#if words.length}
    <div>
      <div class="mb-1 text-[length:var(--fs-small)] text-muted">{t.wordcloud.yourWords}</div>
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
        {#each words as w (w.id)}
          <li
            class="chip flex items-center gap-1 rounded-full bg-primary-soft py-1 pr-1 pl-4 font-semibold text-on-primary-soft"
          >
            {w.w}
            {#if open && act.common.allowEdit}
              <button
                type="button"
                class="grid h-9 w-9 place-items-center rounded-full hover:bg-surface"
                aria-label="{t.delete} {w.w}"
                onclick={() => remove(w.id)}>✕</button
              >
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</div>
