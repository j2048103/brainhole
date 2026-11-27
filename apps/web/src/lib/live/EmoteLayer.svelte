<script lang="ts">
  /** 舞台：學員送來的表情從下方飄上來（同時最多 40 個，太多就只取樣）。 */
  import type { RoomClient } from '../room.svelte';

  let { room, big = false }: { room: RoomClient; big?: boolean } = $props();
  let floats = $state<{ id: number; e: string; x: number; d: number }[]>([]);
  let fid = 0;
  const MAX = 40;

  $effect(() => {
    room.onEmotes = (counts) => {
      const list: string[] = [];
      for (const [e, n] of Object.entries(counts)) for (let i = 0; i < Math.min(n, 12); i++) list.push(e);
      const room_ = MAX - floats.length;
      if (room_ <= 0) return;
      const add = list
        .sort(() => Math.random() - 0.5)
        .slice(0, room_)
        .map((e) => ({ id: ++fid, e, x: 4 + Math.random() * 88, d: 2600 + Math.random() * 1400 }));
      floats = [...floats, ...add];
      for (const f of add) setTimeout(() => (floats = floats.filter((g) => g.id !== f.id)), f.d);
    };
    return () => (room.onEmotes = null);
  });
</script>

<div class="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
  {#each floats as f (f.id)}
    <span
      class="emote absolute bottom-0 {big ? 'text-[clamp(40px,5vw,96px)]' : 'text-4xl'}"
      style="left:{f.x}%;animation-duration:{f.d}ms">{f.e}</span
    >
  {/each}
</div>

<style>
  .emote {
    animation-name: rise;
    animation-timing-function: ease-out;
    animation-fill-mode: forwards;
  }
  @keyframes rise {
    0% {
      transform: translateY(10%) scale(0.7);
      opacity: 0;
    }
    10% {
      opacity: 1;
    }
    100% {
      transform: translateY(-70vh) scale(1.15);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .emote {
      animation-name: fade;
    }
    @keyframes fade {
      0%,
      100% {
        opacity: 0;
      }
      30% {
        opacity: 1;
      }
    }
  }
</style>
