<script lang="ts">
  /**
   * 講師控制台（規格第 9 節）：左側議程、中間預覽、右側設定；手機上改為底部切換的遙控模式。
   * 講師可以從兩個裝置同時登入（筆電控制、手機遙控）。
   */
  import Icon from '../lib/ui/Icon.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { DEMO_TTL_HOURS, type ActivityStatus } from '@irs/shared';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import LogoMark from '../lib/ui/LogoMark.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import ConnectionBanner from '../lib/ui/ConnectionBanner.svelte';
  import Countdown from '../lib/ui/Countdown.svelte';
  import * as api from '../lib/api';
  import { RoomClient, ackMessage } from '../lib/room.svelte';
  import { router } from '../lib/router.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t, statusTone, headline } from '../lib/strings';
  import { lang } from '../lib/i18n';
  import { copyText } from '../lib/util';
  import Result from '../activities/Result.svelte';
  import Agenda from './host/Agenda.svelte';
  import Settings from './host/Settings.svelte';
  import SessionPanel from './host/SessionPanel.svelte';
  import RenameDialog from './host/RenameDialog.svelte';
  import People from './host/People.svelte';
  import PulseMeter from '../lib/live/PulseMeter.svelte';
  import PickDialog from '../lib/live/PickDialog.svelte';
  import EmoteLayer from '../lib/live/EmoteLayer.svelte';
  import WallDialog from '../lib/live/WallDialog.svelte';
  import GroupDialog from '../lib/live/GroupDialog.svelte';
  import CertDialog from '../lib/live/CertDialog.svelte';
  import TimerDialog from '../lib/live/TimerDialog.svelte';
  import BigTimer from '../lib/live/BigTimer.svelte';
  import EndDialog from '../lib/live/EndDialog.svelte';
  import Present from '../lib/live/Present.svelte';
  import ResDialog from '../lib/res/ResDialog.svelte';

  let picking = $state(false);
  let walling = $state(false);
  let grouping = $state(false);
  let certing = $state(false);
  let timing = $state(false);
  let ending = $state(false);
  let resing = $state(false);
  let renaming = $state(false);
  /** 場次設定預設收起（手機切到「場次」分頁時打開） */
  let sessionOpen = $state(false);
  /** 這個分頁全螢幕投影 */
  let presenting = $state(false);

  let { sid: sidProp }: { sid: string } = $props();
  const sid = untrack(() => sidProp);
  const room = new RoomClient(() => api.hostTicket(sid));
  const wallTodo = $derived(room.wallList.filter((x) => !x.answered).length);
  /** 流程：議程中目前活動的下一個 */
  const curIdx = $derived(room.agenda.findIndex((a) => a.id === room.session?.current));
  const nextAct = $derived(room.agenda[curIdx + 1] ?? null);
  /** 研習結束後不能再推進流程或開放活動（伺服器也會擋），要先「重新開放」 */
  const live = $derived(room.session?.status === 'live');
  const canNext = $derived(live && room.agenda.length > 0 && (!!nextAct || !!room.session?.current));
  let nextErr = $state('');
  async function next() {
    nextErr = '';
    const a = await room.send({ t: 'host.next', lang });
    if (!a.ok) nextErr = ackMessage(a);
    else if (a.id) select(a.id);
  }
  onDestroy(() => {
    room.close();
    prefs.useSession(null);
  });
  $effect(() => {
    if (room.session) prefs.useSession(room.session.theme);
  });

  // 擁有者還是共同講師（共同講師不能刪除場次、不能邀請別人）
  let owner = $state(true);
  /** 體驗入口進來的示範講師：顯示提示、不能邀請共同講師 */
  let demo = $state(false);
  let keyed = $state(false);
  void api.getMe().then(
    (m) => ((demo = m.demo), (keyed = m.key)),
    () => {},
  );
  void api.getSession(sid).then(
    (r) => (owner = r.role === 'owner'),
    () => {},
  );
  let sel = $state<string | null>(null);
  let tab = $state<'agenda' | 'preview' | 'settings' | 'session' | 'people'>('preview');
  let note = $state('');
  // 預設選目前活動或第一個
  // 剛新增的活動要等房間廣播議程才會出現，所以只有「曾經出現又不見了」才換選取
  const seen = new Set<string>();
  $effect(() => {
    for (const a of room.agenda) seen.add(a.id);
    if (sel && (room.agenda.some((a) => a.id === sel) || !seen.has(sel))) return;
    const next = room.session?.current ?? room.agenda[0]?.id ?? null;
    if (next !== sel) select(next);
  });
  $effect(() => {
    if (tab === 'session') sessionOpen = true;
  });
  function select(aid: string | null) {
    sel = aid;
    room.watch(aid);
    if (aid && tab === 'agenda') tab = 'preview';
  }
  const act = $derived(sel ? (room.agenda.find((a) => a.id === sel) ?? null) : null);
  const viewing = $derived(act && room.aid === act.id);
  const joinUrl = $derived(room.session ? `${location.origin}/j/${room.session.code}` : '');

  /** 重新產生舞台連結：舊的投影視窗會失效，控制台重新載入拿新的連結 */
  async function openStage(reset = false) {
    if (!reset) {
      presenting = true;
      return;
    }
    try {
      await api.stageToken(sid, true);
      location.reload();
    } catch {
      note = t.present.failed;
    }
  }
  /** 分享加入連結（Winnie 上課時找不到）：手機叫出系統分享（LINE 等），電腦複製邀請文字 */
  async function invite(here = false) {
    if (!room.session) return;
    const text = t.host.inviteText(room.session.title, joinUrl, room.session.code);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: room.session.title, text });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    const ok = await copyText(text);
    flash(ok ? t.host.inviteCopied : joinUrl, here);
  }
  async function copyLink() {
    flash((await copyText(joinUrl)) ? t.host.linkCopied : joinUrl, true);
  }
  /** 按哪裡就在哪裡顯示「已複製」：上方工具列用 note，加入連結區塊用 joinNote */
  let joinNote = $state('');
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  function flash(msg: string, here: boolean) {
    if (here) joinNote = msg;
    else note = msg;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note = joinNote = ''), 4000);
  }
  const setStatus = (status: ActivityStatus) => act && room.send({ t: 'host.status', aid: act.id, status });
  const present = () => act && room.send({ t: 'host.current', aid: act.id });
  const nextStatus: Record<ActivityStatus, ActivityStatus[]> = {
    draft: ['open'],
    open: ['closed'],
    closed: ['revealed', 'open'],
    revealed: ['open', 'closed'],
  };
  /** 一鍵「開放並投影」 */
  async function go() {
    if (!act) return;
    if (act.status === 'draft') await room.send({ t: 'host.status', aid: act.id, status: 'open' });
    await room.send({ t: 'host.current', aid: act.id });
  }
  const tabs = [
    ['agenda', t.host.agenda],
    ['preview', t.host.preview],
    ['settings', t.host.settings],
    ['session', t.host.session],
    ['people', t.host.people],
  ] as const;
</script>

<ConnectionBanner status={room.status} />
{#if room.status === 'unauthorized'}
  <main class="mx-auto max-w-md px-4 py-10">
    <Card>
      <h2>{t.misc.noHostAccess}</h2>
      <p class="text-muted">{t.misc.noHostAccessHint}</p>
      <Button onclick={() => router.go('/host')}>{t.host.mySessions}</Button>
    </Card>
  </main>
{:else if room.status === 'deleted'}
  <main class="mx-auto max-w-md px-4 py-10"><Card><h2>{t.deleted}</h2></Card></main>
{:else}
  <div class="flex min-h-dvh flex-col">
    <header
      class="toolbar top-0 z-30 flex flex-wrap lg:sticky items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-2"
    >
      <button
        type="button"
        class="border-0 bg-transparent p-0"
        aria-label={t.host.mySessions}
        onclick={() => router.go('/host')}><Brand size={44} /></button
      >
      <div class="min-w-[min(100%,16rem)] flex-1">
        <div class="flex min-w-0 items-center gap-1">
          <div class="truncate font-bold">{room.session?.title ?? ''}</div>
          <button
            type="button"
            class="grid size-9 shrink-0 place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-surface-2 hover:text-text"
            aria-label={t.host.renameTitle}
            title={t.host.renameTitle}
            onclick={() => (renaming = true)}><Icon name="pen" size={18} /></button
          >
        </div>
        <div class="flex flex-wrap gap-x-3 text-[length:var(--fs-small)] text-muted">
          <span>{t.joinCode} <b class="tracking-[0.2em] text-text">{room.session?.code ?? ''}</b></span>
          <span>● {room.byRole.participant} {t.people}</span>
          {#if room.session?.locked}<span class="text-warn">⏸ {t.joinPage.locked}</span>{/if}
          {#if room.session && room.session.status !== 'live'}<span class="text-warn"
              >{t.host.status[room.session.status]}</span
            >{/if}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ModeSwitch />
        <LangSwitch />
        <span class="contents max-lg:hidden"
          ><Button onclick={() => (presenting = true)}><Icon name="present" /> {t.present.go}</Button></span
        >
        {#if canNext}
          <Button onclick={next} title={nextAct ? t.flow.nextTo(headline(nextAct)) : t.flow.end}
            >{t.flow.next} ▶</Button
          >
        {/if}
        <Button variant="danger" onclick={() => (ending = true)}
          ><Icon name="flag" /> {t.endSession.open}</Button
        >
      </div>
      <!-- 工具列：一行，放不下就左右滑 -->
      <div
        class="dense tools -mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 whitespace-nowrap [&>*]:shrink-0"
        role="toolbar"
        aria-label={t.host.tools}
      >
        <!-- 倒數進行中：控制鈕排第一個，手機不用滑就按得到 -->
        {#if room.session?.timer}
          <div class="flex items-stretch gap-1" role="group" aria-label={t.timer.title}>
            <Button variant="secondary" aria-label={t.timer.title} onclick={() => (timing = true)}
              ><BigTimer timer={room.session.timer} size="chip" /></Button
            >
            {#if room.session.timer.running}
              <Button
                variant="secondary"
                aria-label={t.timer.pause}
                title={t.timer.pause}
                onclick={() => room.send({ t: 'host.timer', action: 'pause' })}><Icon name="closed" /></Button
              >
            {:else if room.session.timer.left > 0}
              <Button
                variant="secondary"
                aria-label={t.timer.resume}
                title={t.timer.resume}
                onclick={() => room.send({ t: 'host.timer', action: 'resume' })}><Icon name="play" /></Button
              >
            {/if}
            <Button
              variant="secondary"
              aria-label={t.timer.plus1}
              title={t.timer.plus1}
              onclick={() => room.send({ t: 'host.timer', action: 'add', secs: 60 })}>{t.timer.plus1}</Button
            >
            <Button
              variant="secondary"
              aria-label={t.timer.hide}
              title={t.timer.hide}
              onclick={() => room.send({ t: 'host.timer', action: 'hide' })}
              ><Icon name="stop" /> {t.timer.stop}</Button
            >
          </div>
        {/if}
        <Button variant="secondary" onclick={() => invite()}><Icon name="link" /> {t.host.copyInvite}</Button>
        <Button variant="secondary" onclick={() => (walling = true)}
          ><Icon name="qa" />
          {t.wall.title}{#if room.session?.wall && wallTodo}<span
              class="ml-1 rounded-full bg-primary px-2 text-[length:var(--fs-small)] text-on-primary"
              >{wallTodo}</span
            >{/if}</Button
        >
        {#if !room.session?.timer}
          <Button variant="secondary" onclick={() => (timing = true)}
            ><Icon name="segment" /> {t.timer.open}</Button
          >
        {/if}
        <Button variant="secondary" onclick={() => (grouping = true)}
          ><Icon name="users" />
          {t.groups.open}{#if room.session?.groups}<span
              class="ml-1 rounded-full bg-primary px-2 text-[length:var(--fs-small)] text-on-primary"
              >{room.session.groups.names.length}</span
            >{/if}</Button
        >
        <Button variant="secondary" onclick={() => (picking = true)}
          ><Icon name="dice" /> {t.pick.open}</Button
        >
        <Button variant="secondary" aria-pressed={!!room.session?.push} onclick={() => (resing = true)}
          ><Icon name="clip" />
          {t.host.resOpen}{#if room.session?.res.length}<span
              class="ml-1 rounded-full bg-primary px-2 text-[length:var(--fs-small)] text-on-primary"
              >{room.session.res.length}</span
            >{/if}</Button
        >
        <Button
          variant="secondary"
          aria-pressed={room.session?.cert?.on ?? false}
          onclick={() => (certing = true)}><Icon name="award" /> {t.cert.open}</Button
        >
        <Button
          variant="secondary"
          aria-pressed={room.session?.bigQr ?? false}
          onclick={() => room.send({ t: 'host.session', patch: { bigQr: !room.session?.bigQr } })}
          ><Icon name="qr" /> {room.session?.bigQr ? t.host.bigQrOn : t.host.bigQr}</Button
        >
      </div>
      {#if room.session && room.session.status !== 'live'}
        <p
          class="m-0 flex w-full flex-wrap items-center gap-2 rounded-lg bg-warn-soft px-3 py-1.5 font-semibold text-warn"
          role="status"
        >
          <Icon name="flag" />
          {t.endSession.done}
          <button type="button" class="link" onclick={() => (ending = true)}>{t.endSession.reopen}</button>
        </p>
      {/if}
      {#if nextErr}<p class="m-0 w-full font-semibold text-danger" role="alert">{nextErr}</p>{/if}
      <PulseMeter {room} />
      {#if note}<p class="m-0 w-full text-[length:var(--fs-small)] font-semibold text-ok" role="status">
          {note}
        </p>{/if}
    </header>
    {#if demo && room.session}
      <p
        class="m-0 border-b border-border bg-warn-soft px-4 py-2 text-[length:var(--fs-small)] text-warn"
        role="note"
      >
        <strong>{t.demo.banner(DEMO_TTL_HOURS)}</strong>
        {t.demo.bannerTip(room.session.code)}
      </p>
    {/if}

    <!-- 手機：底部分頁；桌面：三欄 -->
    <main class="grid flex-1 gap-4 p-4 pb-24 lg:grid-cols-[280px_minmax(0,1fr)_340px] lg:pb-4">
      <aside class="dense {tab === 'agenda' ? '' : 'hidden'} lg:block">
        <Agenda {room} {sel} onselect={select} />
        <div class="mt-6 hidden lg:block"><People {room} /></div>
      </aside>

      <section class="{tab === 'preview' ? '' : 'hidden'} min-w-0 lg:block" aria-label={t.host.preview}>
        <div
          class="dense mb-4 rounded-[var(--radius-lg)] border border-border bg-surface p-3 shadow-[var(--shadow)]"
        >
          <Present
            {sid}
            bind:show={presenting}
            onnext={canNext ? next : undefined}
            nextLabel={nextAct ? t.flow.nextTo(headline(nextAct)) : t.flow.end}
          />
          {#if joinUrl}
            <div class="join mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <span class="font-bold"><Icon name="link" /> {t.host.joinLink}</span>
              <input
                class="min-w-0 flex-1 basis-48 rounded-[var(--radius)] border border-border bg-surface-2 px-2 py-1 font-mono text-[length:var(--fs-small)]"
                readonly
                value={joinUrl}
                aria-label={t.host.joinLink}
                onfocus={(e) => e.currentTarget.select()}
              />
              <Button variant="secondary" onclick={copyLink}><Icon name="copy" /> {t.host.copyLink}</Button>
              <Button variant="secondary" onclick={() => invite(true)}>{t.host.copyInvite}</Button>
              {#if joinNote}<p
                  class="m-0 w-full text-[length:var(--fs-small)] font-semibold text-ok"
                  role="status"
                >
                  {joinNote}
                </p>{:else}<p class="m-0 w-full text-[length:var(--fs-small)] text-muted">
                  {t.host.joinLinkHint}
                </p>{/if}
            </div>
          {/if}
        </div>
        {#if act}
          <div class="mb-3 flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-2">
              {#if act.type !== 'segment'}
                <span
                  class="chip rounded-full px-3 py-1 text-[length:var(--fs-small)] font-semibold {statusTone[
                    act.status
                  ]}"><Icon name={act.status} /> {t.status[act.status]}</span
                >
              {/if}
              {#if room.session?.current === act.id}
                <span
                  class="chip rounded-full bg-primary px-3 py-1 text-[length:var(--fs-small)] font-semibold text-on-primary"
                  ><Icon name="present" /> {t.host.presenting}</span
                >
              {/if}
              {#if act.type !== 'segment'}
                <Countdown until={act.closesAt} />
                {#if act.closesAt && act.status === 'open'}
                  <button
                    type="button"
                    class="link text-[length:var(--fs-small)]"
                    title={t.timer.stopCountdownHint}
                    onclick={() => room.send({ t: 'host.countdown', aid: act.id, action: 'stop' })}
                    >{t.timer.stopCountdown}</button
                  >
                {/if}
                <span class="text-[length:var(--fs-small)] text-muted">{act.count} {t.stage.responses}</span>
              {/if}
            </div>
            <h1 class="break-words">{headline(act)}</h1>
            <div class="flex flex-wrap gap-2">
              {#if live && room.session?.current !== act.id}
                <Button size="lg" onclick={act.status === 'draft' ? go : present}
                  ><Icon name="present" />
                  {act.status === 'draft' ? t.misc.openAndPresent : t.host.present}</Button
                >
              {/if}
              {#each act.type === 'segment' ? [] : nextStatus[act.status].filter((s) => live || s !== 'open') as s (s)}
                <Button
                  variant={s === 'open' || s === 'revealed' ? 'primary' : 'secondary'}
                  size="lg"
                  onclick={() => setStatus(s)}><Icon name={s} /> {t.statusAction[s]}</Button
                >
              {/each}
              {#if act.type === 'opentext'}
                <Button
                  variant="secondary"
                  size="lg"
                  onclick={() => room.send({ t: 'host.draw', aid: act.id })}>{t.opentext.draw}</Button
                >
              {/if}
            </div>
          </div>
          <Card>
            {#if viewing}
              {#key act.id}<Result {act} {room} role="host" />{/key}
            {:else}
              <p class="text-muted">{t.loading}</p>
            {/if}
          </Card>
        {:else}
          <Card class="py-12 text-center">
            <div class="flex justify-center"><LogoMark size={72} /></div>
            <p class="mt-3 text-muted">{t.host.noActivities}</p>
          </Card>
        {/if}
      </section>

      <aside
        class="dense {tab === 'settings' || tab === 'session' ? '' : 'hidden'} flex flex-col gap-4 lg:flex"
        aria-label={t.host.settings}
      >
        <div class="{tab === 'settings' ? '' : 'hidden'} lg:block">
          {#if act}
            <Card class="p-4!">
              {#key act.id}<Settings {act} {room} {sid} named={room.session?.mode === 'named'} />{/key}
            </Card>
          {/if}
        </div>
        <div class="{tab === 'session' ? '' : 'hidden'} lg:block">
          {#if room.session}
            <details
              class="more rounded-[var(--radius-lg)] border border-border bg-surface shadow-[var(--shadow)]"
              bind:open={sessionOpen}
            >
              <summary class="flex cursor-pointer items-center gap-2 px-4 py-3">
                <span class="flex flex-col">
                  <b class="text-[length:var(--fs-h2)]">{t.host.sessionMore}</b>
                  <span class="text-[length:var(--fs-small)] text-muted">{t.host.sessionMoreHint}</span>
                </span>
                <span class="chev ml-auto" aria-hidden="true">▾</span>
              </summary>
              <div class="px-4 pb-4">
                <SessionPanel {room} {sid} {owner} {demo} {keyed} onstage={openStage} />
              </div>
            </details>
          {/if}
        </div>
      </aside>
      <section class="{tab === 'people' ? '' : 'hidden'} lg:hidden"><Card><People {room} /></Card></section>
    </main>

    <PickDialog {room} bind:open={picking} />
    <WallDialog {room} bind:open={walling} />
    <GroupDialog {room} bind:open={grouping} />
    <CertDialog {room} bind:open={certing} />
    <TimerDialog {room} bind:open={timing} />
    <ResDialog {room} {sid} bind:open={resing} />
    <RenameDialog
      bind:open={renaming}
      value={room.session?.title ?? ''}
      onsave={async (title) => {
        const a = await room.send({ t: 'host.session', patch: { title } });
        if (!a.ok) return ackMessage(a);
      }}
    />
    <EndDialog
      {room}
      {sid}
      bind:open={ending}
      oncert={() => {
        ending = false;
        certing = true;
      }}
      onres={() => {
        ending = false;
        resing = true;
      }}
    />
    <EmoteLayer {room} />
    <nav
      class="dock fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label={t.host.remote}
    >
      {#each tabs as [k, label] (k)}
        <button
          type="button"
          class="min-h-14 border-0 bg-transparent text-[length:var(--fs-small)] font-semibold {tab === k
            ? 'text-primary-ink'
            : 'text-muted'}"
          aria-current={tab === k ? 'page' : undefined}
          onclick={() => (tab = k)}>{label}</button
        >
      {/each}
    </nav>
  </div>
{/if}

<style>
  .more > summary {
    list-style: none;
  }
  .more > summary::-webkit-details-marker {
    display: none;
  }
  .more[open] .chev {
    transform: rotate(180deg);
  }
</style>
