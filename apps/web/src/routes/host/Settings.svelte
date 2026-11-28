<script lang="ts">
  /** 活動設定：題目與選項、共同設定、匯出、清除、刪除。 */
  import Icon from '../../lib/ui/Icon.svelte';
  import { untrack } from 'svelte';
  import { CommonSettings, type ActivityInfo, type AnyConfig } from '@irs/shared';
  import type { RoomClient } from '../../lib/room.svelte';
  import { ackMessage } from '../../lib/room.svelte';
  import { t } from '../../lib/strings';
  import { download, exportUrl } from '../../lib/api';
  import { editors } from '../../activities/registry';
  import Button from '../../lib/ui/Button.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import NumberField from '../../lib/ui/NumberField.svelte';
  import Confirm from '../../lib/ui/Confirm.svelte';

  let { act, room, sid, named }: { act: ActivityInfo; room: RoomClient; sid: string; named: boolean } =
    $props();
  // 編輯中的副本；按「儲存」才送出
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  let title = $state(untrack(() => act.title));
  let config = $state<AnyConfig>(untrack(() => clone(act.config)));
  let common = $state<CommonSettings>(untrack(() => clone(act.common)));
  let note = $state('');
  let clearOpen = $state(false);
  let removeOpen = $state(false);
  const Editor = $derived(editors[act.type]);

  // 白板的頁、揭曉等由白板本身即時修改：同步回副本，避免儲存時蓋掉
  $effect(() => {
    if (act.type !== 'board') return;
    const live = act.config as Record<string, unknown>;
    untrack(() => {
      const c = config as Record<string, unknown>;
      c.frames = clone(live.frames);
      c.page = live.page;
      c.revealed = live.revealed;
    });
  });
  // 開放問答卡抽題後同步題目
  $effect(() => {
    if (act.type !== 'opentext') return;
    const p = (act.config as { prompt: string }).prompt;
    untrack(() => ((config as { prompt: string }).prompt = p));
  });

  const dirty = $derived(
    title !== act.title ||
      JSON.stringify(config) !== JSON.stringify(act.config) ||
      JSON.stringify(common) !== JSON.stringify(act.common),
  );

  async function save() {
    const a = await room.send({
      t: 'host.update',
      aid: act.id,
      title,
      config: config as Record<string, unknown>,
      common,
    });
    note = a.ok ? t.saved : ackMessage(a);
    if (a.ok) setTimeout(() => (note = ''), 1500);
  }
</script>

<div class="flex flex-col gap-3">
  <div class="flex items-center justify-between gap-2">
    <h2><Icon name={act.type} /> {t.type[act.type]}</h2>
    <Button disabled={!dirty} onclick={save}>{t.save}</Button>
  </div>
  {#if note}<p
      class="m-0 text-[length:var(--fs-small)] font-semibold {note === t.saved ? 'text-ok' : 'text-danger'}"
      role="status"
    >
      {note}
    </p>{/if}
  <Field label={t.host.title} bind:value={title} maxlength={80} />
  {#if act.type === 'qa'}
    <Toggle
      label={t.qa.wallToggle}
      checked={room.session?.wall === act.id}
      onchange={(v) => room.send({ t: 'host.session', patch: { wall: v ? act.id : null } })}
    />
  {/if}
  <Editor bind:config type={act.type} />
  <fieldset class="m-0 flex flex-col border-0 border-t border-border p-0 pt-3">
    <legend class="sr-only">{t.host.settings}</legend>
    {#if named}<Toggle label={t.host.showNames} bind:checked={common.showNames} />{/if}
    {#if act.type !== 'board' && act.type !== 'segment'}
      <Toggle label={t.host.allowEdit} bind:checked={common.allowEdit} />
      <Toggle label={t.host.hideResults} bind:checked={common.hideResults} />
    {/if}
    <div class="mt-1 grid grid-cols-2 gap-3">
      {#if act.type !== 'segment'}
        <NumberField label={t.host.timeLimit} min={0} max={3600} step={10} bind:value={common.timeLimit} />
      {/if}
      <NumberField label={t.flow.plan} min={0} max={240} bind:value={common.plan} />
    </div>
    <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.flow.planHint}</p>
  </fieldset>
  {#if dirty}<Button block onclick={save}>{t.save}</Button>{/if}
  <div class="flex flex-wrap gap-2 border-t border-border pt-3">
    <Button variant="secondary" onclick={() => download(exportUrl(sid, act.id))}
      ><Icon name="download" /> {t.host.exportCsv}</Button
    >
    <Button variant="ghost" onclick={() => (clearOpen = true)}>{t.host.clear}</Button>
    <Button variant="ghost" onclick={() => (removeOpen = true)}>{t.host.removeActivity}</Button>
  </div>
</div>

<Confirm
  bind:open={clearOpen}
  title={t.host.clear}
  message={t.host.clearConfirm}
  confirmLabel={t.host.clear}
  onconfirm={() => void room.send({ t: 'host.clear', aid: act.id })}
/>
<Confirm
  bind:open={removeOpen}
  title={t.host.removeActivity}
  message={t.host.removeConfirm}
  onconfirm={() => void room.send({ t: 'host.remove', aid: act.id })}
/>
