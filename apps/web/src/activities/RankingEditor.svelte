<script lang="ts">
  import type { RankingConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import OptionList from '../lib/ui/OptionList.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: RankingConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <Field label={t.ranking.question} bind:value={config.question} maxlength={200} />
  <OptionList
    bind:options={config.options}
    legend={t.ranking.options}
    addLabel={t.ranking.addOption}
    max={8}
  />
</div>
