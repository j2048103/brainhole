<script lang="ts">
  /** 講師：大計時器。選分鐘、開始／暫停／加減一分鐘、舞台全螢幕或縮到角落。 */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import Field from '../ui/Field.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import Seg from '../ui/Seg.svelte';
  import TimerVisual, { ASPECT } from './timer/TimerVisual.svelte';
  import * as sound from './timer/sound';
  import { ackMessage, type RoomClient } from '../room.svelte';
  import { t } from '../strings';
  import {
    TIMER_CORNERS,
    TIMER_ENDS,
    TIMER_MUSIC,
    TIMER_SIZES,
    TIMER_STYLES,
    TimerLook,
    type TimerStyle,
  } from '@irs/shared';

  let { room, open = $bindable(false) }: { room: RoomClient; open?: boolean } = $props();
  const timer = $derived(room.session?.timer ?? null);
  let label = $state('');
  let custom = $state(8);
  let err = $state('');
  const PRESETS = [1, 3, 5, 10, 15, 20];
  const look = $derived(room.session?.timerLook ?? TimerLook.parse({}));
  /** 樣式縮圖：假裝已經過了四成 */
  const DEMO = { total: 600_000, left: 360_000, running: false, label: '', big: false, at: 0 };
  const setLook = (l: Partial<TimerLook>) => send({ t: 'host.timer', action: 'look', look: l });
  const where = $derived(timer ? (timer.big ? 'full' : look.corner) : look.full ? 'full' : look.corner);
  function setWhere(v: string) {
    if (v === 'full') setLook({ full: true });
    else setLook({ full: false, corner: v as TimerLook['corner'] });
  }

  async function send(msg: Parameters<RoomClient['send']>[0]) {
    err = '';
    const a = await room.send(msg);
    if (!a.ok) err = ackMessage(a);
  }
  const start = (min: number) =>
    send({ t: 'host.timer', action: 'start', secs: Math.round(min * 60), label: label.trim() });
</script>

{#snippet fit(aspect: number, h: string, child: import('svelte').Snippet)}
  <!-- 依外框大小縮放，長寬比固定，不會超出框 -->
  <div class="fitbox" style="height:{h}">
    <div style="aspect-ratio:{aspect};width:min(100cqw, calc(100cqh * {aspect}))">{@render child()}</div>
  </div>
{/snippet}

{#snippet row(label: string, control: import('svelte').Snippet)}
  <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
    <span class="font-semibold sm:w-44 sm:shrink-0">{label}</span>
    <div class="flex flex-wrap items-center gap-2">{@render control()}</div>
  </div>
{/snippet}

<Dialog bind:open title={t.timer.title} wide>
  <div class="flex flex-col gap-5">
    {#if timer}
      <section class="flex flex-col gap-3" aria-label={t.timer.now}>
        <div class="rounded-[var(--radius-lg)] bg-surface-2 p-3">
          {#snippet nowVisual()}<TimerVisual {timer} style={look.style} />{/snippet}
          {@render fit(ASPECT[look.style], 'min(210px, 30vh)', nowVisual)}
          {#if timer.label}<p class="m-0 mt-1 truncate text-center font-semibold text-muted">
              {timer.label}
            </p>{/if}
        </div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {#if timer.running}
            <Button
              size="lg"
              class="col-span-2 sm:col-span-1"
              onclick={() => send({ t: 'host.timer', action: 'pause' })}
              ><Icon name="closed" /> {t.timer.pause}</Button
            >
          {:else if timer.left > 0}
            <Button
              size="lg"
              class="col-span-2 sm:col-span-1"
              onclick={() => send({ t: 'host.timer', action: 'resume' })}
              ><Icon name="play" /> {t.timer.resume}</Button
            >
          {:else}
            <Button
              size="lg"
              class="col-span-2 sm:col-span-1"
              onclick={() => send({ t: 'host.timer', action: 'reset' })}>↺ {t.timer.reset}</Button
            >
          {/if}
          <Button
            variant="secondary"
            size="lg"
            onclick={() => send({ t: 'host.timer', action: 'add', secs: -60 })}>{t.timer.minus1}</Button
          >
          <Button
            variant="secondary"
            size="lg"
            onclick={() => send({ t: 'host.timer', action: 'add', secs: 60 })}>{t.timer.plus1}</Button
          >
          {#if timer.left > 0}
            <Button variant="secondary" size="lg" onclick={() => send({ t: 'host.timer', action: 'reset' })}
              >↺ {t.timer.reset}</Button
            >
          {/if}
          <Button variant="secondary" size="lg" onclick={() => send({ t: 'host.timer', action: 'hide' })}
            ><Icon name="stop" /> {t.timer.stop}</Button
          >
        </div>
      </section>
    {:else}
      <p class="m-0 text-muted">{t.timer.intro}</p>
    {/if}

    <section
      class="flex flex-col gap-3 {timer ? 'border-t border-border pt-4' : ''}"
      aria-label={t.timer.newTimer}
    >
      <h3 class="m-0 text-[length:var(--fs-body)] font-bold">
        {timer ? t.timer.newTimerRunning : t.timer.newTimer}
      </h3>
      <Field label={t.timer.label} placeholder={t.timer.labelPlaceholder} bind:value={label} maxlength={40} />
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-6" role="group" aria-label={t.timer.minutes}>
        {#each PRESETS as m (m)}
          <Button variant="secondary" size="lg" class="px-2!" onclick={() => start(m)}
            >{m} {t.timer.minutes}</Button
          >
        {/each}
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="w-48"><NumberField label={t.timer.custom} min={1} max={240} bind:value={custom} /></div>
        <Button onclick={() => start(custom)}><Icon name="play" /> {t.timer.start}</Button>
      </div>
    </section>

    <section class="flex flex-col gap-3 border-t border-border pt-4" aria-label={t.timer.lookTitle}>
      <h3 class="m-0 text-[length:var(--fs-body)] font-bold">{t.timer.lookTitle}</h3>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label={t.timer.lookTitle}>
        {#each TIMER_STYLES as st (st)}
          <button
            type="button"
            role="radio"
            aria-checked={look.style === st}
            class="no-select flex min-w-0 flex-col items-center gap-1.5 rounded-[var(--radius)] border-2 p-2 font-semibold {look.style ===
            st
              ? 'border-primary bg-primary-soft text-on-primary-soft'
              : 'border-border bg-surface hover:bg-surface-2'}"
            onclick={() => setLook({ style: st as TimerStyle })}
          >
            {#snippet thumb()}<TimerVisual timer={DEMO} style={st} still />{/snippet}
            <span class="block w-full overflow-hidden">{@render fit(ASPECT[st], '72px', thumb)}</span>
            <span class="text-[length:var(--fs-small)]">{t.timer.styles[st]}</span>
          </button>
        {/each}
      </div>
      {#snippet whereCtl()}
        <Seg
          small
          label={t.timer.where}
          value={where}
          options={[
            { value: 'full', label: t.timer.whereFull },
            ...TIMER_CORNERS.map((c) => ({ value: c, label: t.timer.corners[c] })),
          ]}
          onchange={setWhere}
        />
      {/snippet}
      {@render row(t.timer.where, whereCtl)}
      {#if where !== 'full'}
        {#snippet sizeCtl()}
          <Seg
            small
            label={t.timer.size}
            value={look.size}
            options={TIMER_SIZES.map((v) => ({ value: v, label: t.timer.sizes[v] }))}
            onchange={(v) => setLook({ size: v })}
          />
        {/snippet}
        {@render row(t.timer.size, sizeCtl)}
      {/if}
    </section>

    <section class="flex flex-col gap-3 border-t border-border pt-4" aria-label={t.timer.soundTitle}>
      <div>
        <h3 class="m-0 text-[length:var(--fs-body)] font-bold">{t.timer.soundTitle}</h3>
        <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.timer.soundHint}</p>
      </div>
      {#snippet tickCtl()}
        <Seg
          small
          label={t.timer.tick}
          value={look.tick ? 'on' : 'off'}
          options={[
            { value: 'on', label: t.timer.on },
            { value: 'off', label: t.timer.off },
          ]}
          onchange={(v) => setLook({ tick: v === 'on' })}
        />
        <Button variant="ghost" onclick={() => sound.preview('tick')}>🔊 {t.timer.listen}</Button>
      {/snippet}
      {@render row(t.timer.tick, tickCtl)}
      {#snippet endCtl()}
        <Seg
          small
          label={t.timer.end}
          value={look.end}
          options={TIMER_ENDS.map((v) => ({ value: v, label: t.timer.ends[v] }))}
          onchange={(v) => setLook({ end: v })}
        />
        {#if look.end !== 'none'}
          <Button variant="ghost" onclick={() => sound.preview(look.end)}>🔊 {t.timer.listen}</Button>
        {/if}
      {/snippet}
      {@render row(t.timer.end, endCtl)}
      {#snippet musicCtl()}
        <Seg
          small
          label={t.timer.music}
          value={look.music}
          options={TIMER_MUSIC.map((v) => ({ value: v, label: t.timer.musics[v] }))}
          onchange={(v) => setLook({ music: v })}
        />
        {#if look.music !== 'none'}
          <Button variant="ghost" onclick={() => sound.preview(look.music)}>🔊 {t.timer.listen}</Button>
        {/if}
      {/snippet}
      {@render row(t.timer.music, musicCtl)}
      <div class="rounded-[var(--radius)] bg-surface-2 p-3">
        <Toggle
          label={t.timer.lock}
          hint={t.timer.lockHint}
          checked={look.lock}
          onchange={(v) => setLook({ lock: v })}
        />
      </div>
    </section>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
  </div>
</Dialog>

<style>
  .fitbox {
    container-type: size;
    width: 100%;
    display: grid;
    place-items: center;
  }
</style>
