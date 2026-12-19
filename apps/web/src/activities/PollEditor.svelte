<script lang="ts">
  import type { PollConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import Seg from '../lib/ui/Seg.svelte';
  import NumberField from '../lib/ui/NumberField.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: PollConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <Field label={t.poll.question} bind:value={config.question} maxlength={200} />
  <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
    <legend class="mb-1 font-semibold">{t.poll.options}</legend>
    {#each config.options as _, i (i)}
      <div class="flex items-center gap-2">
        <span class="w-5 shrink-0 text-center font-bold text-muted" aria-hidden="true">{i + 1}</span>
        <div class="min-w-0 flex-1">
          <Field label={t.misc.option(i + 1)} srLabel bind:value={config.options[i]} maxlength={80} />
        </div>
        <Button
          variant="ghost"
          aria-label={t.misc.removeX(t.misc.option(i + 1))}
          disabled={config.options.length <= 2}
          onclick={() => (config.options = config.options.filter((__, j) => j !== i))}>✕</Button
        >
      </div>
    {/each}
    <div class="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={config.options.length >= 10}
        onclick={() => (config.options = [...config.options, ''])}>{t.poll.addOption}</Button
      >
    </div>
  </fieldset>
  <div>
    <div class="mb-1 font-semibold">{t.poll.templates}</div>
    <div class="flex flex-wrap gap-2">
      {#each t.poll.presets as tp (tp.name)}
        <Button variant="secondary" onclick={() => (config.options = [...tp.options])}>{tp.name}</Button>
      {/each}
    </div>
  </div>
  <Toggle label={t.poll.multi} bind:checked={config.multi} />
  {#if config.multi}
    <NumberField
      label={t.poll.maxChoices}
      min={1}
      max={config.options.length}
      bind:value={config.maxChoices}
    />
  {/if}
  <div>
    <div class="mb-1 font-semibold">{t.poll.chart}</div>
    <Seg
      label={t.poll.chart}
      bind:value={config.chart}
      options={[
        { value: 'bar', label: t.poll.bar },
        { value: 'donut', label: t.poll.donut },
      ]}
    />
  </div>
</div>
