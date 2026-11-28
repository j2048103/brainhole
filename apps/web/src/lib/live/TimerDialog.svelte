<script lang="ts">
  /** 講師：大計時器。選分鐘、開始／暫停／加減一分鐘、舞台全螢幕或縮到角落。 */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Field from '../ui/Field.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import BigTimer from './BigTimer.svelte';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  const timer = $derived(room.session?.timer ?? null);
  let label = $state('');
  let custom = $state(8);
  let err = $state('');
  const PRESETS = [1, 3, 5, 10, 15, 20];

  async function send(msg: Parameters<RoomClient['send']>[0]) {
    err = '';
    const a = await room.send(msg);
    if (!a.ok) err = ackMessage(a);
  }
  const start = (min: number) =>
    send({ t: 'host.timer', action: 'start', secs: Math.round(min * 60), label: label.trim() });
</script>

<Dialog bind:open title={t.timer.title} wide>
  <div class="flex flex-col gap-4">
    <p class="m-0 text-muted">{t.timer.intro}</p>
    {#if timer}
      <div class="rounded-[var(--radius-lg)] bg-surface-2 p-4"><BigTimer {timer} /></div>
      <div class="flex flex-wrap gap-2">
        {#if timer.running}
          <Button size="lg" onclick={() => send({ t: 'host.timer', action: 'pause' })}
            >⏸ {t.timer.pause}</Button
          >
        {:else if timer.left > 0}
          <Button size="lg" onclick={() => send({ t: 'host.timer', action: 'resume' })}
            >▶ {t.timer.resume}</Button
          >
        {/if}
        <Button
          variant="secondary"
          size="lg"
          onclick={() => send({ t: 'host.timer', action: 'add', secs: 60 })}>{t.timer.plus1}</Button
        >
        <Button
          variant="secondary"
          size="lg"
          onclick={() => send({ t: 'host.timer', action: 'add', secs: -60 })}>{t.timer.minus1}</Button
        >
        <Button variant="secondary" size="lg" onclick={() => send({ t: 'host.timer', action: 'reset' })}
          >↺ {t.timer.reset}</Button
        >
        <Button variant="ghost" size="lg" onclick={() => send({ t: 'host.timer', action: 'hide' })}
          >{t.timer.hide}</Button
        >
      </div>
      <Toggle
        label={t.timer.big}
        checked={timer.big}
        onchange={(v) => send({ t: 'host.timer', action: 'big', big: v })}
      />
    {/if}
    <div class="flex flex-col gap-3 border-t border-border pt-3">
      <Field label={t.timer.label} placeholder={t.timer.labelPlaceholder} bind:value={label} maxlength={40} />
      <div class="flex flex-wrap gap-2" role="group" aria-label={t.timer.minutes}>
        {#each PRESETS as m (m)}
          <Button variant="secondary" size="lg" onclick={() => start(m)}
            ><Icon name="segment" /> {m} {t.timer.minutes}</Button
          >
        {/each}
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="w-48"><NumberField label={t.timer.custom} min={1} max={240} bind:value={custom} /></div>
        <Button size="lg" onclick={() => start(custom)}>▶ {t.timer.start}</Button>
      </div>
    </div>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
  </div>
</Dialog>
