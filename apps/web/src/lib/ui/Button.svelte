<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  type Props = HTMLButtonAttributes & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'md' | 'lg';
    block?: boolean;
    children: Snippet;
  };
  let {
    variant = 'primary',
    size = 'md',
    block = false,
    children,
    class: cls = '',
    ...rest
  }: Props = $props();
</script>

<button class="btn btn-{variant} btn-{size} {block ? 'w-full' : ''} {cls}" {...rest}>
  {@render children()}
</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 0 20px;
    border-radius: var(--radius);
    font: inherit;
    font-size: var(--fs-button);
    font-weight: 600;
    border: 2px solid transparent;
    cursor: pointer;
    transition:
      background 0.15s,
      transform 0.05s;
  }
  .btn:active:not(:disabled) {
    transform: translateY(1px);
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .btn-lg {
    min-height: 60px;
    font-size: calc(var(--fs-button) * 1.1);
    padding: 0 28px;
  }
  .btn-primary {
    background: var(--c-primary);
    color: var(--c-on-primary);
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--c-primary-strong);
  }
  .btn-secondary {
    background: var(--c-surface);
    color: var(--c-text);
    border-color: var(--c-border);
  }
  .btn-secondary:hover:not(:disabled) {
    background: var(--c-surface-2);
  }
  .btn-ghost {
    background: transparent;
    color: var(--c-text);
  }
  .btn-ghost:hover:not(:disabled) {
    background: var(--c-surface-2);
  }
  .btn-danger {
    background: var(--c-danger);
    color: #fff;
  }
</style>
