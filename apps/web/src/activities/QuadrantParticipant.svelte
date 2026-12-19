<script lang="ts">
  import type { ActivityInfo, QuadrantConfig } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';
  import QuadPlane from './QuadPlane.svelte';

  let { act, room }: { act: ActivityInfo; room: RoomClient } = $props();
  const cfg = $derived(act.config as QuadrantConfig);
  const mine = $derived(room.mine.pt);
  const open = $derived(act.status === 'open');
  const locked = $derived(!!mine && !act.common.allowEdit);
  let pt = $state<[number, number] | null>(null);
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  $effect(() => {
    if (mine) pt = [...mine];
  });
  const same = $derived(!!mine && !!pt && mine[0] === pt[0] && mine[1] === pt[1]);

  async function submit() {
    if (!pt) return;
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { x: pt[0], y: pt[1] } });
    if (a.ok) st = 'sent';
    else {
      st = 'error';
      err = ackMessage(a);
    }
  }
</script>

<div class="flex flex-col gap-3">
  <p class="m-0 text-muted">{t.quadrant.hint}</p>
  <QuadPlane
    {cfg}
    onpick={open && !locked
      ? (x, y) => {
          pt = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
          st = 'idle';
        }
      : undefined}
  >
    {#if pt}
      <circle
        cx={pt[0] * 100}
        cy={(1 - pt[1]) * 100}
        r="4"
        style:fill="var(--c-primary)"
        style:stroke="var(--c-surface)"
        stroke-width="1.2"
      />
    {/if}
  </QuadPlane>
  {#if open && !locked}
    <Button size="lg" block disabled={!pt || st === 'sending' || same} onclick={submit}>
      {pt ? (mine ? t.poll.change : t.submit) : t.quadrant.pick}
    </Button>
  {/if}
  <Submit state={mine && st === 'idle' && same ? 'sent' : st} error={err} />
</div>
