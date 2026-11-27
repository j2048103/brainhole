<script lang="ts">
  import type { Component } from 'svelte';
  import { router } from './lib/router.svelte';
  import UpdateBar from './lib/ui/UpdateBar.svelte';
  import Home from './routes/Home.svelte';
  import Join from './routes/Join.svelte';
  import Room from './routes/Room.svelte';
  import NotFound from './routes/NotFound.svelte';
  import { t } from './lib/strings';
  import './lib/prefs.svelte';

  const r = $derived(router.route);
  // 講師、舞台、管理頁另外載入，學員手機只下載需要的程式
  const lazy = {
    dashboard: () => import('./routes/Dashboard.svelte'),
    host: () => import('./routes/Host.svelte'),
    stage: () => import('./routes/Stage.svelte'),
    admin: () => import('./routes/Admin.svelte'),
    design: () => import('./routes/Design.svelte'),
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
      {@const C = m.default as Component<{ sid?: string }>}
      {#if r.name === 'host' || r.name === 'stage'}<C sid={r.sid} />{:else}<C />{/if}
    {:catch}
      <p class="p-8 text-center text-danger">⚠ 載入失敗，請重新整理</p>
    {/await}
  {/if}
{/key}
<UpdateBar />
