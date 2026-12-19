<script lang="ts">
  import type { ScaleConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import Field from '../lib/ui/Field.svelte';
  import Seg from '../lib/ui/Seg.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: ScaleConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <Field label={t.scale.question} bind:value={config.question} maxlength={200} />
  <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
    <legend class="mb-1 font-semibold">{t.scale.items}</legend>
    {#each config.items as _, i (i)}
      <div class="flex items-center gap-2">
        <span class="w-5 shrink-0 text-center font-bold text-muted" aria-hidden="true">{i + 1}</span>
        <div class="min-w-0 flex-1">
          <Field label={t.misc.item(i + 1)} srLabel bind:value={config.items[i]} maxlength={80} />
        </div>
        <Button
          variant="ghost"
          aria-label={t.misc.removeX(t.misc.item(i + 1))}
          disabled={config.items.length <= 1}
          onclick={() => (config.items = config.items.filter((__, j) => j !== i))}>✕</Button
        >
      </div>
    {/each}
    <div>
      <Button
        variant="secondary"
        disabled={config.items.length >= 8}
        onclick={() => (config.items = [...config.items, ''])}>{t.scale.addItem}</Button
      >
    </div>
  </fieldset>
  <div>
    <div class="mb-1 font-semibold">{t.scale.max}</div>
    <Seg
      label={t.scale.max}
      bind:value={config.max}
      options={[
        { value: 5, label: '1–5' },
        { value: 10, label: '1–10' },
      ]}
    />
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    <Field label={t.scale.minLabel} bind:value={config.minLabel} maxlength={20} />
    <Field label={t.scale.maxLabel} bind:value={config.maxLabel} maxlength={20} />
  </div>
</div>
