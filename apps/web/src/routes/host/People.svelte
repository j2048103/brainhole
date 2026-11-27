<script lang="ts">
  /** 名單（只有講師看得到）：在線狀態、封鎖。 */
  import type { RoomClient } from '../../lib/room.svelte';
  import { t } from '../../lib/strings';
  import Button from '../../lib/ui/Button.svelte';

  let { room }: { room: RoomClient } = $props();
  const list = $derived(
    [...room.people].sort(
      (a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'zh-Hant'),
    ),
  );
</script>

<div class="flex flex-col gap-2">
  <h2>{t.host.people} <span class="text-muted">({room.byRole.participant} / {room.people.length})</span></h2>
  <ul class="m-0 flex list-none flex-col p-0">
    {#each list as p (p.pid)}
      <li class="flex min-h-11 items-center gap-2 border-b border-border last:border-0">
        <span class={p.online ? 'text-ok' : 'text-muted'} aria-label={p.online ? t.online : t.host.offline}
          >●</span
        >
        <span class="flex-1 break-all {p.blocked ? 'line-through opacity-60' : ''}">{p.name}</span>
        <Button
          variant="ghost"
          onclick={() => room.send({ t: 'host.block', pid: p.pid, blocked: !p.blocked })}
          >{p.blocked ? t.host.unblock : t.host.block}</Button
        >
      </li>
    {/each}
  </ul>
</div>
