<script lang="ts">
  /** 管理頁的「儲存空間」：Cloudflare 用量，以及把上傳檔案搬到擁有者的 Google 雲端硬碟。 */
  import type { StorageStatus } from '@irs/shared';
  import Button from '../../lib/ui/Button.svelte';
  import Card from '../../lib/ui/Card.svelte';
  import Confirm from '../../lib/ui/Confirm.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import * as api from '../../lib/api';
  import { t } from '../../lib/strings';

  const s = t.storage;
  let st = $state<StorageStatus | null>(null);
  let failed = $state(false);
  let disconnectOpen = $state(false);

  // 從 Google 回來時網址帶著結果：顯示一次，再把網址清乾淨
  const back = new URLSearchParams(location.search).get('drive') ?? '';
  const result = back ? (s.results[back] ?? s.results.failed!) : '';
  if (back) history.replaceState(history.state, '', location.pathname);

  async function run(p: Promise<StorageStatus>) {
    try {
      st = await p;
      failed = false;
    } catch {
      failed = true;
    }
  }
  void run(api.getStorage());

  const size = (n: number) =>
    n >= 1024 ** 3
      ? `${(n / 1024 ** 3).toFixed(1)} GB`
      : `${n ? Math.max(0.1, n / 1024 ** 2).toFixed(1) : 0} MB`;
  const percent = (a: number, b: number) => Math.min(100, Math.round((a / b) * 100));
  const connect = () => location.assign('/api/admin/drive/connect');
</script>

{#snippet bar(label: string, used: number, limit: number)}
  <div class="flex flex-col gap-1">
    <div class="flex flex-wrap justify-between gap-x-3">
      <span class="font-semibold">{label}</span>
      <span>{size(used)} / {size(limit)}</span>
    </div>
    <div
      class="h-3 overflow-hidden rounded-full bg-surface-2"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent(used, limit)}
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div
        class="h-full rounded-full {percent(used, limit) >= 80 ? 'bg-danger' : 'bg-primary'}"
        style:width="{Math.max(1, percent(used, limit))}%"
      ></div>
    </div>
  </div>
{/snippet}

<Card>
  <div class="flex flex-col gap-3">
    <h2 class="m-0">{s.title}</h2>
    {#if result}
      <p
        class="m-0 rounded-xl px-4 py-3 font-semibold {back === 'ok'
          ? 'bg-ok-soft text-ok'
          : 'bg-warn-soft text-warn'}"
        role="status"
      >
        {result}
      </p>
    {/if}
    {#if failed}<p class="m-0 text-danger" role="alert">{s.failed}</p>{/if}
    {#if st}
      {@const d = st.drive}
      {@render bar(s.site, st.used, st.limit)}
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{s.siteHint}</p>
      {#if d.connected}
        {#if d.quota?.limit}{@render bar(s.drive, d.quota.used, d.quota.limit)}{/if}
        <p class="m-0">{s.connected(d.email, d.files, size(d.bytes))}</p>
        {#if d.error}
          <p class="m-0 rounded-xl bg-warn-soft px-4 py-3 font-semibold text-warn" role="alert">
            {s.errors[d.error]}
          </p>
        {/if}
        <Toggle
          label={s.toggle}
          hint={s.toggleHint}
          checked={d.on}
          onchange={(on) => run(api.setStorage({ on }))}
        />
        <p class="m-0 text-[length:var(--fs-small)] text-muted">{s.keep}</p>
        <div class="flex flex-wrap items-center gap-2">
          {#if d.error === 'revoked'}<Button onclick={connect}>{s.reconnect}</Button>{/if}
          <a
            class="inline-flex min-h-[var(--tap)] items-center px-2 text-primary-ink underline"
            href={d.link}
            target="_blank"
            rel="noopener">{s.openFolder}</a
          >
          <Button variant="ghost" class="!text-danger" onclick={() => (disconnectOpen = true)}
            >{s.disconnect}</Button
          >
        </div>
      {:else if d.configured}
        <p class="m-0">{s.intro}</p>
        {#if d.files}
          <p class="m-0 rounded-xl bg-warn-soft px-4 py-3 font-semibold text-warn">
            {s.lost(d.email, d.files)}
          </p>
        {/if}
        <div><Button onclick={connect}>{s.connect}</Button></div>
        <p class="m-0 text-[length:var(--fs-small)] text-muted">{s.privacy}</p>
      {:else}
        <p class="m-0 text-muted">{s.notConfigured}</p>
      {/if}
    {/if}
  </div>
</Card>

<Confirm
  bind:open={disconnectOpen}
  title={s.disconnect}
  message={s.disconnectConfirm(st?.drive.files ?? 0)}
  confirmLabel={s.disconnect}
  onconfirm={() => run(api.setStorage({ disconnect: true }))}
/>
