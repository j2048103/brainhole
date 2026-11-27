<script lang="ts">
  import { router } from './lib/router.svelte';
  import UpdateBar from './lib/ui/UpdateBar.svelte';
  import Home from './routes/Home.svelte';
  import Join from './routes/Join.svelte';
  import Room from './routes/Room.svelte';
  import Host from './routes/Host.svelte';
  import Stage from './routes/Stage.svelte';
  import Design from './routes/Design.svelte';
  import NotFound from './routes/NotFound.svelte';
  import './lib/prefs.svelte';

  const r = $derived(router.route);
</script>

{#key r}
  {#if r.name === 'home'}<Home />
  {:else if r.name === 'join'}<Join code={r.code} />
  {:else if r.name === 'room'}<Room code={r.code} />
  {:else if r.name === 'host'}<Host code={r.code} />
  {:else if r.name === 'stage'}<Stage code={r.code} />
  {:else if r.name === 'design'}<Design />
  {:else}<NotFound />{/if}
{/key}
<UpdateBar />
