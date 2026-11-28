<script lang="ts">
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  let {
    label,
    value = $bindable(''),
    hint = '',
    error = '',
    id = 'ta-' + Math.random().toString(36).slice(2, 8),
    srLabel = false,
    big = false,
    ...rest
  }: HTMLTextareaAttributes & {
    label: string;
    value?: string;
    hint?: string;
    error?: string;
    srLabel?: boolean;
    big?: boolean;
  } = $props();
</script>

<div class="flex flex-col gap-1.5">
  <label for={id} class="font-semibold {srLabel ? 'sr-only' : ''}">{label}</label>
  <textarea
    {id}
    bind:value
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={hint || error ? id + '-d' : undefined}
    class="min-h-[calc(var(--tap)*2)] rounded-[var(--radius)] border-2 border-border bg-surface p-3 text-text outline-none focus:border-primary {big
      ? 'min-h-[28dvh] text-[length:var(--fs-button)]'
      : ''}"
    {...rest}
  ></textarea>
  {#if error}
    <p id="{id}-d" class="m-0 text-[length:var(--fs-small)] text-danger" role="alert">⚠ {error}</p>
  {:else if hint}
    <p id="{id}-d" class="m-0 text-[length:var(--fs-small)] text-muted">{hint}</p>
  {/if}
</div>
