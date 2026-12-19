<script lang="ts">
  import type { QuizConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import OptionList from '../lib/ui/OptionList.svelte';
  import TextArea from '../lib/ui/TextArea.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: QuizConfig } = $props();
  $effect(() => {
    if (config.correct >= config.options.length) config.correct = 0;
  });
</script>

<div class="flex flex-col gap-3">
  <Field label={t.quiz.question} bind:value={config.question} maxlength={200} />
  <OptionList bind:options={config.options} legend={t.quiz.options} addLabel={t.quiz.addOption} max={6}>
    {#snippet extra(i)}
      <button
        type="button"
        role="radio"
        aria-checked={config.correct === i}
        aria-label="{t.quiz.markCorrect}: {t.misc.option(i + 1)}"
        title={t.quiz.markCorrect}
        class="grid h-[var(--tap)] w-[var(--tap)] shrink-0 place-items-center rounded-[var(--radius)] border-2 text-[length:var(--fs-button)] font-bold {config.correct ===
        i
          ? 'border-ok bg-ok-soft text-ok'
          : 'border-border bg-surface text-muted'}"
        onclick={() => (config.correct = i)}>✓</button
      >
    {/snippet}
  </OptionList>
  <p class="m-0 text-[length:var(--fs-small)] text-muted">✓ = {t.quiz.correct}</p>
  <TextArea label={t.quiz.explain} bind:value={config.explain} rows={2} maxlength={300} />
</div>
