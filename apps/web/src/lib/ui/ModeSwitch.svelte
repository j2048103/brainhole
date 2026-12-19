<script lang="ts">
  /** 淺色 / 深色 / 跟隨裝置：按一下依序切換，記在這台裝置上。 */
  import { prefs, type Mode } from '../prefs.svelte';
  import { t } from '../strings';
  import Icon from './Icon.svelte';

  const order: Mode[] = ['system', 'light', 'dark'];
  const icon = { system: 'contrast', light: 'sun', dark: 'moon' } as const;
  const label = $derived(t.mode[prefs.mode]);
  function next() {
    prefs.set({ mode: order[(order.indexOf(prefs.mode) + 1) % order.length]! });
  }
</script>

<button
  type="button"
  class="no-select flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full border-2 border-border bg-surface px-2 text-text"
  aria-label="{t.mode.label}{t.misc.colon}{label}"
  title="{t.mode.label}{t.misc.colon}{label}"
  onclick={next}><Icon name={icon[prefs.mode]} size="1.25em" /></button
>
