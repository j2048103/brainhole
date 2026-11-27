<script lang="ts" generics="T extends string | number">
  /** 分段選擇（單選按鈕組）。 */
  let {
    value = $bindable(),
    options,
    label,
    onchange,
    small = false,
  }: {
    value: T;
    options: { value: T; label: string }[];
    label: string;
    onchange?: (v: T) => void;
    small?: boolean;
  } = $props();
</script>

<div role="radiogroup" aria-label={label} class="no-select flex flex-wrap gap-1.5">
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      aria-checked={value === o.value}
      class="rounded-[var(--radius)] border-2 px-3 font-semibold {small
        ? 'min-h-10 text-[length:var(--fs-small)]'
        : 'min-h-[var(--tap)]'} {value === o.value
        ? 'border-primary bg-primary text-on-primary'
        : 'border-border bg-surface text-text hover:bg-surface-2'}"
      onclick={() => {
        value = o.value;
        onchange?.(o.value);
      }}>{o.label}</button
    >
  {/each}
</div>
