<script lang="ts">
  /** 開放問答卡與 QA 的學員作答：寫下回覆或提問，下方看到大家的內容。 */
  import type { ActivityInfo, OpenTextConfig, QaConfig, TextItem } from '@irs/shared';
  import { TEXT_MAX } from '@irs/shared';
  import Button from '../lib/ui/Button.svelte';
  import TextArea from '../lib/ui/TextArea.svelte';
  import { ackMessage, type RoomClient } from '../lib/room.svelte';
  import { loadDraft, saveDraft } from '../lib/draft';
  import { t } from '../lib/strings';
  import Submit from './Submit.svelte';
  import TextList from './TextList.svelte';

  let { act, room, source }: { act: ActivityInfo; room: RoomClient; source?: TextItem[] } = $props();
  const qa = $derived(act.type === 'qa');
  const cfg = $derived(act.config as OpenTextConfig | QaConfig);
  const mineCount = $derived((source ?? room.textItems).filter((x) => x.own).length);
  const left = $derived(Math.max(0, cfg.perPerson - mineCount));
  const open = $derived(act.status === 'open');
  const dk = $derived(`tx.${act.id}`);
  let text = $state(loadDraft(`tx.${(() => act.id)()}`));
  let st = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
  let err = $state('');
  $effect(() => saveDraft(dk, text));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    st = 'sending';
    const a = await room.send({ t: 'submit', aid: act.id, data: { text: text.trim() } });
    if (a.ok) {
      st = 'sent';
      text = '';
    } else {
      st = 'error';
      err = ackMessage(a);
    }
  }
</script>

<div class="flex flex-col gap-4">
  {#if qa && (cfg as QaConfig).anonymous}
    <p class="m-0 text-[length:var(--fs-small)] text-muted">🔒 {t.qa.anonNotice}</p>
  {/if}
  {#if open && left > 0}
    <form class="flex flex-col gap-2" onsubmit={submit}>
      <TextArea
        label={qa ? t.qa.placeholder : t.opentext.placeholder}
        srLabel
        placeholder={qa ? t.qa.placeholder : t.opentext.placeholder}
        bind:value={text}
        maxlength={TEXT_MAX}
        rows={5}
        big
        hint="{text.length} / {TEXT_MAX}"
      />
      <Button type="submit" size="lg" block disabled={!text.trim() || st === 'sending'}
        >{qa ? t.qa.ask : t.submit}</Button
      >
    </form>
  {/if}
  <Submit state={st} error={err} />
  {#if st === 'sent' && qa && (cfg as QaConfig).moderate}
    <p class="m-0 text-[length:var(--fs-small)] font-semibold text-ok" role="status">{t.qa.pendingHint}</p>
  {/if}
  <TextList {act} {room} role="participant" {source} />
</div>
