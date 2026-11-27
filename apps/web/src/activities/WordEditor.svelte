<script lang="ts">
  import type { WordcloudConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import NumberField from '../lib/ui/NumberField.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: WordcloudConfig } = $props();
  let sugg = $state((() => config.suggestions.join('，'))());
  $effect(() => {
    config.suggestions = sugg
      .split(/[,，、\n]/)
      .map((s) => s.trim().slice(0, 20))
      .filter(Boolean)
      .slice(0, 20);
  });
</script>

<div class="flex flex-col gap-3">
  <Field label={t.wordcloud.question} bind:value={config.question} maxlength={200} />
  <Field label={t.wordcloud.suggestions} bind:value={sugg} />
  <NumberField label={t.wordcloud.perPerson} min={1} max={10} bind:value={config.perPerson} />
</div>
