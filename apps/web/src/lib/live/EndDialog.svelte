<script lang="ts">
  /**
   * 講師：結束研習。一步一步收尾：開放研習證明 → 下載成果報告 → 結束研習。
   * 結束後學員不能再作答（RoomDO 判斷），但仍可下載研習證明。
   */
  import Icon from '../ui/Icon.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Button from '../ui/Button.svelte';
  import ExportButtons from '../ui/ExportButtons.svelte';
  import * as api from '../api';
  import type { RoomClient } from '../room.svelte';
  import { t } from '../strings';

  let {
    room,
    sid,
    open = $bindable(false),
    oncert,
    onres,
  }: { room: RoomClient; sid: string; open?: boolean; oncert: () => void; onres: () => void } = $props();
  const nRes = $derived(room.session?.res.length ?? 0);
  const ended = $derived(room.session && room.session.status !== 'live');
  const certOn = $derived(room.session?.cert?.on ?? false);
  let busy = $state(false);
  let err = $state('');

  async function end() {
    busy = true;
    err = '';
    try {
      // 投影與學員回到結束畫面
      await room.send({ t: 'host.current', aid: null });
      await api.updateSession(sid, { status: 'ended' });
    } catch {
      err = t.report.failed;
    }
    busy = false;
  }
  async function reopen() {
    busy = true;
    try {
      await api.updateSession(sid, { status: 'live' });
    } catch {}
    busy = false;
  }
</script>

<Dialog bind:open title={t.endSession.title} wide>
  <div class="flex flex-col gap-4">
    {#if ended}
      <div class="rounded-[var(--radius-lg)] bg-ok-soft px-4 py-3">
        <p class="m-0 font-bold text-ok">✓ {t.endSession.done}</p>
        <p class="m-0 mt-1 text-[length:var(--fs-small)]">{t.endSession.doneHint}</p>
      </div>
    {:else}
      <p class="m-0 text-muted">{t.endSession.intro}</p>
    {/if}
    <ol class="steps m-0 flex list-none flex-col gap-3 p-0">
      <li class="step">
        <span class="num">1</span>
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="font-bold">{t.endSession.step1}</div>
          <div class="text-[length:var(--fs-small)] {certOn ? 'font-semibold text-ok' : 'text-muted'}">
            {certOn ? '✓ ' + t.endSession.certOn : t.endSession.certOff}
          </div>
          <div>
            <Button variant={certOn ? 'secondary' : 'primary'} onclick={oncert}
              ><Icon name="award" /> {certOn ? t.endSession.certEdit : t.endSession.certSetup}</Button
            >
          </div>
        </div>
      </li>
      <li class="step">
        <span class="num">2</span>
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="font-bold">{t.endSession.stepRes}</div>
          <div class="text-[length:var(--fs-small)] {nRes ? 'font-semibold text-ok' : 'text-muted'}">
            {nRes ? '✓ ' : ''}{t.endSession.resHint(nRes)}
          </div>
          <div class="text-[length:var(--fs-small)] text-muted">{t.endSession.reviewHint}</div>
          <div>
            <Button variant="secondary" onclick={onres}><Icon name="clip" /> {t.endSession.resOpen}</Button>
          </div>
        </div>
      </li>
      <li class="step">
        <span class="num">3</span>
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="font-bold">{t.endSession.step2}</div>
          <ExportButtons {sid} onnavigate={() => (open = false)} />
        </div>
      </li>
      <li class="step">
        <span class="num">4</span>
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="font-bold">{t.endSession.step3}</div>
          {#if ended}
            <div>
              <Button variant="secondary" disabled={busy} onclick={reopen}>{t.endSession.reopen}</Button>
            </div>
          {:else}
            <div class="text-[length:var(--fs-small)] text-muted">{t.endSession.confirmHint}</div>
            <div>
              <Button variant="danger" disabled={busy} onclick={end}
                ><Icon name="flag" /> {t.endSession.confirm}</Button
              >
            </div>
          {/if}
        </div>
      </li>
    </ol>
    {#if err}<p class="m-0 font-semibold text-danger" role="alert">{err}</p>{/if}
  </div>
</Dialog>

<style>
  .step {
    display: flex;
    gap: 12px;
    padding: 12px 14px;
    border-radius: var(--radius-lg);
    background: var(--c-surface-2);
  }
  .num {
    flex: none;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--c-primary);
    color: var(--c-on-primary);
    font-weight: 700;
  }
</style>
