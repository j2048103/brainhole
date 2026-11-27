<script lang="ts">
  /** 開關（大點擊區）。 */
  let {
    checked = $bindable(false),
    label,
    hint = '',
    disabled = false,
    onchange,
  }: {
    checked?: boolean;
    label: string;
    hint?: string;
    disabled?: boolean;
    onchange?: (v: boolean) => void;
  } = $props();
</script>

<label class="no-select flex min-h-[var(--tap)] cursor-pointer items-center justify-between gap-3 py-1">
  <span class="flex flex-col">
    <span>{label}</span>
    {#if hint}<span class="text-[length:var(--fs-small)] text-muted">{hint}</span>{/if}
  </span>
  <input
    type="checkbox"
    role="switch"
    class="peer sr-only"
    bind:checked
    {disabled}
    onchange={() => onchange?.(checked)}
  />
  <span
    aria-hidden="true"
    class="relative h-8 w-14 shrink-0 rounded-full bg-border transition-colors peer-checked:bg-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--c-focus)] peer-disabled:opacity-50 after:absolute after:top-1 after:left-1 after:h-6 after:w-6 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:after:translate-x-6"
  ></span>
</label>
