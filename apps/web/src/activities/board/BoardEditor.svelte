<script lang="ts">
  import type { BoardConfig, BoardMode } from '@irs/shared';
  import Field from '../../lib/ui/Field.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import NumberField from '../../lib/ui/NumberField.svelte';
  import { t } from '../../lib/strings';

  let { config = $bindable() }: { config: BoardConfig } = $props();
  const modes: BoardMode[] = ['own', 'all', 'add', 'readonly'];
</script>

<div class="flex flex-col gap-3">
  <Field label={t.board.prompt} bind:value={config.prompt} maxlength={200} />
  <fieldset class="m-0 flex flex-col gap-1 border-0 p-0">
    <legend class="mb-1 font-semibold">{t.board.mode}</legend>
    {#each modes as m (m)}
      <label class="flex min-h-[var(--tap)] cursor-pointer items-center gap-3">
        <input
          type="radio"
          name="board-mode"
          value={m}
          bind:group={config.mode}
          class="h-5 w-5 accent-[var(--c-primary)]"
        />
        {t.board.modes[m]}
      </label>
    {/each}
  </fieldset>
  <Toggle label={t.board.blind} bind:checked={config.blind} />
  <Toggle label={t.board.follow} bind:checked={config.follow} />
  <Toggle label={t.board.studentImages} bind:checked={config.studentImages} />
  <NumberField label={t.board.dots} min={0} max={10} bind:value={config.dots} />
</div>
