<script lang="ts">
  import type { Component } from 'svelte';
  import { router } from './lib/router.svelte';
  import UpdateBar from './lib/ui/UpdateBar.svelte';
  import Footer from './lib/ui/Footer.svelte';
  import Home from './routes/Home.svelte';
  import Join from './routes/Join.svelte';
  import Room from './routes/Room.svelte';
  import NotFound from './routes/NotFound.svelte';
  import { t } from './lib/strings';
  import { applyHostLang } from './lib/i18n';
  import './lib/prefs.svelte';

  const r = $derived(router.route);
  // 講師、舞台、管理頁另外載入，學員手機只下載需要的程式
  /** 講師端頁面：選英文時先補上講師用的英文字串再載入頁面 */
  const host =
    <T,>(f: () => Promise<T>) =>
    () =>
      applyHostLang().then(f);
  const lazy = {
    dashboard: host(() => import('./routes/Dashboard.svelte')),
    host: host(() => import('./routes/Host.svelte')),
    stage: host(() => import('./routes/Stage.svelte')),
    admin: host(() => import('./routes/Admin.svelte')),
    // 只有 irs.winnie.tw 有（見 vite.config.ts）
    guide: host(() =>
      __OWNER_GUIDE__ ? import('./routes/Guide.svelte') : import('./routes/NotFound.svelte'),
    ),
    design: host(() => import('./routes/Design.svelte')),
    report: host(() => import('./routes/Report.svelte')),
    invite: host(() => import('./routes/Invite.svelte')),
    help: host(() => import('./routes/Help.svelte')),
    quickstart: host(() => import('./routes/QuickStart.svelte')),
    review: host(() => import('./routes/Review.svelte')),
    privacy: () => import('./routes/Privacy.svelte'),
    demo: host(() => import('./routes/Demo.svelte')),
  };
</script>

{#key r}
  {#if r.name === 'home'}<Home />
  {:else if r.name === 'join'}<Join code={r.code} />
  {:else if r.name === 'room'}<Room code={r.code} />
  {:else if r.name === 'notfound'}<NotFound />
  {:else}
    {#await lazy[r.name]()}
      <p class="p-8 text-center text-muted">{t.loading}</p>
    {:then m}
      {@const C = m.default as Component<{ sid?: string; token?: string; code?: string }>}
      {#if r.name === 'host' || r.name === 'stage' || r.name === 'report'}<C sid={r.sid} />
      {:else if r.name === 'invite'}<C token={r.token} />
      {:else if r.name === 'review'}<C code={r.code} />
      {:else}<C />{/if}
    {:catch}
      <p class="p-8 text-center text-danger">{t.misc.loadFailed}</p>
    {/await}
  {/if}
{/key}
<!-- 頁尾個人標籤：每頁都有（舞台在自己的畫面裡放精簡版） -->
{#if r.name !== 'stage'}<Footer />{/if}
<UpdateBar />
