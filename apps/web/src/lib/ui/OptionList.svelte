<script lang="ts">
  /** 可增刪的選項清單（投票、排序、小測驗的設定共用）。 */
  import { t } from '../strings';
  import type { Snippet } from 'svelte';
  import Field from './Field.svelte';
  import Button from './Button.svelte';

  let {
    options = $bindable(),
    legend,
    addLabel,
    min = 2,
    max = 10,
    extra,
  }: {
    options: string[];
    legend: string;
    addLabel: string;
    min?: number;
    max?: number;
    /** 每一列後面的額外按鈕（例如「設為正確答案」） */
    extra?: Snippet<[number]>;
  } = $props();
</script>

<fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
  <legend class="mb-1 font-semibold">{legend}</legend>
  {#each options as _, i (i)}
    <div class="flex items-center gap-2">
      <span class="w-5 shrink-0 text-center font-bold text-muted" aria-hidden="true">{i + 1}</span>
      <div class="min-w-0 flex-1">
        <Field label={t.misc.option(i + 1)} srLabel bind:value={options[i]} maxlength={80} />
      </div>
      {#if extra}{@render extra(i)}{/if}
      <Button
        variant="ghost"
        aria-label={t.misc.removeX(t.misc.option(i + 1))}
        disabled={options.length <= min}
        onclick={() => (options = options.filter((__, j) => j !== i))}>✕</Button
      >
    </div>
  {/each}
  <div>
    <Button variant="secondary" disabled={options.length >= max} onclick={() => (options = [...options, ''])}
      >{addLabel}</Button
    >
  </div>
</fieldset>
