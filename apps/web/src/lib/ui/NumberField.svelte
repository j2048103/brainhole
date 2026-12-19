<script lang="ts">
  import { t } from '../strings';
  let {
    label,
    value = $bindable(0),
    min = 0,
    max = 100,
    step = 1,
    hint = '',
    id = 'n-' + Math.random().toString(36).slice(2, 8),
  }: {
    label: string;
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    hint?: string;
    id?: string;
  } = $props();
  function set(v: number) {
    value = Math.min(max, Math.max(min, Math.round(v / step) * step));
  }
</script>

<div class="flex flex-col gap-1.5">
  <label for={id} class="font-semibold">{label}</label>
  <div class="no-select flex items-center gap-2">
    <button
      type="button"
      class="stepper"
      aria-label={t.misc.decrease}
      onclick={() => set(value - step)}
      disabled={value <= min}>−</button
    >
    <input
      {id}
      type="number"
      inputmode="numeric"
      {min}
      {max}
      {step}
      {value}
      onchange={(e) => set(Number((e.target as HTMLInputElement).value) || 0)}
      class="min-h-[var(--tap)] w-16 max-w-24 min-w-0 flex-1 rounded-[var(--radius)] border-2 border-border bg-surface px-1 text-center text-[length:var(--fs-button)] text-text outline-none focus:border-primary"
    />
    <button
      type="button"
      class="stepper"
      aria-label={t.misc.increase}
      onclick={() => set(value + step)}
      disabled={value >= max}>＋</button
    >
  </div>
  {#if hint}<p class="m-0 text-[length:var(--fs-small)] text-muted">{hint}</p>{/if}
</div>

<style>
  .stepper {
    width: var(--tap);
    height: var(--tap);
    border-radius: var(--radius);
    border: 2px solid var(--c-border);
    background: var(--c-surface);
    color: var(--c-text);
    font-size: 22px;
    cursor: pointer;
  }
  input {
    appearance: textfield;
    -moz-appearance: textfield;
  }
  input::-webkit-inner-spin-button,
  input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .stepper:disabled {
    opacity: 0.4;
  }
</style>
