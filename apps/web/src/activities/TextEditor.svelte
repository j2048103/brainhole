<script lang="ts">
  import type { OpenTextConfig, QaConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import NumberField from '../lib/ui/NumberField.svelte';
  import TextArea from '../lib/ui/TextArea.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable(), type }: { config: OpenTextConfig | QaConfig; type: 'opentext' | 'qa' } =
    $props();
  const ot = config as OpenTextConfig;
  let bank = $state((() => (type === 'opentext' ? ot.bank.join('\n') : ''))());
  $effect(() => {
    if (type !== 'opentext') return;
    (config as OpenTextConfig).bank = bank
      .split('\n')
      .map((s) => s.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 50);
  });
</script>

<div class="flex flex-col gap-3">
  <Field label={type === 'qa' ? t.qa.prompt : t.opentext.prompt} bind:value={config.prompt} maxlength={200} />
  {#if type === 'opentext'}
    <TextArea label={t.opentext.bank} bind:value={bank} rows={6} />
  {/if}
  <NumberField
    label={type === 'qa' ? t.qa.perPerson : t.opentext.perPerson}
    min={1}
    max={type === 'qa' ? 20 : 5}
    bind:value={config.perPerson}
  />
  {#if type === 'qa'}
    <Toggle label={t.qa.anonymous} bind:checked={(config as QaConfig).anonymous} />
    <Toggle label={t.qa.moderate} bind:checked={(config as QaConfig).moderate} />
  {/if}
</div>
