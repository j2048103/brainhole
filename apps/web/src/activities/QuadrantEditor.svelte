<script lang="ts">
  import type { QuadrantConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: QuadrantConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <Field label={t.quadrant.question} bind:value={config.question} maxlength={200} />
  <div class="grid gap-3 sm:grid-cols-3">
    <Field label={t.quadrant.xLabel} bind:value={config.xLabel} maxlength={20} />
    <Field label={t.quadrant.xMin} bind:value={config.xMin} maxlength={20} />
    <Field label={t.quadrant.xMax} bind:value={config.xMax} maxlength={20} />
    <Field label={t.quadrant.yLabel} bind:value={config.yLabel} maxlength={20} />
    <Field label={t.quadrant.yMin} bind:value={config.yMin} maxlength={20} />
    <Field label={t.quadrant.yMax} bind:value={config.yMax} maxlength={20} />
  </div>
</div>
