<script lang="ts">
  import { SEGMENT_KINDS, type SegmentConfig } from '@irs/shared';
  import Seg from '../lib/ui/Seg.svelte';
  import TextArea from '../lib/ui/TextArea.svelte';
  import { t } from '../lib/strings';

  let { config = $bindable() }: { config: SegmentConfig } = $props();
</script>

<div class="flex flex-col gap-3">
  <div class="flex flex-col gap-1.5">
    <span class="font-semibold">{t.segment.kind}</span>
    <Seg
      label={t.segment.kind}
      bind:value={config.kind}
      options={SEGMENT_KINDS.map((k) => ({ value: k, label: `${t.segment.icon[k]} ${t.segment.kinds[k]}` }))}
    />
  </div>
  <TextArea label={t.segment.note} bind:value={config.note} maxlength={300} rows={3} />
</div>
