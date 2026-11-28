<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';
  let {
    label,
    hint = '',
    error = '',
    value = $bindable(''),
    big = false,
    srLabel = false,
    id = 'f-' + Math.random().toString(36).slice(2, 8),
    ...rest
  }: HTMLInputAttributes & {
    label: string;
    hint?: string;
    error?: string;
    value?: string;
    big?: boolean;
    srLabel?: boolean;
  } = $props();
</script>

<div class="flex min-w-0 flex-col gap-1.5">
  <label for={id} class="font-semibold {srLabel ? 'sr-only' : ''}">{label}</label>
  <input
    {id}
    bind:value
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={hint || error ? id + '-d' : undefined}
    class="min-h-[var(--tap)] w-full min-w-0 rounded-[var(--radius)] border-2 border-border bg-surface px-4 text-[length:var(--fs-button)] text-text outline-none focus:border-primary {big
      ? 'min-h-16 text-[length:var(--fs-h2)]'
      : ''}"
    {...rest}
  />
  {#if error}
    <p id="{id}-d" class="text-[length:var(--fs-small)] text-danger" role="alert">
      <Icon name="warn" />
      {error}
    </p>
  {:else if hint}
    <p id="{id}-d" class="text-[length:var(--fs-small)] text-muted">{hint}</p>
  {/if}
</div>
