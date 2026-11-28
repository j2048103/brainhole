<script lang="ts">
  import type { GalleryConfig } from '@irs/shared';
  import Field from '../lib/ui/Field.svelte';
  import NumberField from '../lib/ui/NumberField.svelte';
  import Toggle from '../lib/ui/Toggle.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: GalleryConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <Field
    label={t.gallery.prompt}
    placeholder={t.gallery.promptPlaceholder}
    bind:value={config.prompt}
    maxlength={200}
  />
  <NumberField label={t.gallery.perPerson} min={1} max={3} bind:value={config.perPerson} />
  <Toggle label={t.gallery.rate} hint={t.gallery.rateHint} bind:checked={config.rate} />
</div>
