<script lang="ts">
  /** 新增活動選單：便利貼白板（Jamboard）放最大格，其他活動排成小格。 */
  import { ACTIVITY_TYPES, type ActivityType } from '@irs/shared';
  import { t } from '../../lib/strings';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import TypeBadge from '../../lib/ui/TypeBadge.svelte';

  let { open = $bindable(false), onpick }: { open?: boolean; onpick: (ty: ActivityType) => void } = $props();
  const others = ACTIVITY_TYPES.filter((ty) => ty !== 'board');
  const pick = (ty: ActivityType) => {
    open = false;
    onpick(ty);
  };
  const notes = [
    { text: t.picker.note1, c: '#ffe066', x: 0, y: 14, r: -5 },
    { text: t.picker.note2, c: '#ffab91', x: 58, y: 0, r: 3 },
    { text: t.picker.note3, c: '#a5d6a7', x: 110, y: 30, r: -2 },
    { text: t.picker.note4, c: '#90caf9', x: 40, y: 62, r: 4 },
  ];
</script>

<Dialog bind:open title={t.host.addActivity} wide>
  <div class="grid gap-3 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
    <button type="button" class="card tile hero" onclick={() => pick('board')} data-type="board">
      <span class="tape" aria-hidden="true"></span>
      <TypeBadge type="board" size={44} />
      <b class="hero-title">{t.type.board}</b>
      <span class="hint">{t.typeHint.board}</span>
      <span class="mini" aria-hidden="true">
        {#each notes as n, i (i)}
          <i style="background:{n.c};left:{n.x}px;top:{n.y}px;transform:rotate({n.r}deg)">{n.text}</i>
        {/each}
      </span>
    </button>
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
      {#each others as ty (ty)}
        <button type="button" class="card tile" onclick={() => pick(ty)} data-type={ty}>
          <TypeBadge type={ty} />
          <b>{t.type[ty]}</b>
          <span class="hint">{t.typeHint[ty]}</span>
        </button>
      {/each}
    </div>
  </div>
</Dialog>

<style>
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 14px;
    text-align: left;
    font: inherit;
    color: var(--c-text);
    background: var(--c-surface);
    border: 1.5px solid var(--c-border);
    border-radius: var(--radius);
    box-shadow: 0 2px 0 var(--c-border);
    cursor: pointer;
    transition:
      transform 0.12s,
      border-color 0.12s;
  }
  .tile:hover {
    border-color: var(--c-primary);
    transform: translateY(-2px);
  }
  .tile b {
    font-family: var(--font-display);
    font-size: calc(var(--fs-body) * 1.05);
  }
  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    line-height: 1.4;
  }
  .hero {
    min-height: 260px;
    overflow: hidden;
    background: var(--c-note-soft);
    border: 2px solid var(--c-note-edge);
    box-shadow: 0 3px 0 var(--c-note-edge);
  }
  .hero .hint {
    max-width: 15em;
    font-size: var(--fs-body);
  }
  .hero-title {
    font-size: var(--fs-h2) !important;
    margin-top: 4px;
  }
  .tape {
    position: absolute;
    top: -6px;
    left: 50%;
    width: 96px;
    height: 24px;
    transform: translateX(-50%) rotate(-3deg);
    background: color-mix(in oklab, var(--c-primary) 28%, transparent);
  }
  .mini {
    position: absolute;
    right: 14px;
    bottom: 12px;
    width: 172px;
    height: 128px;
  }
  .mini i {
    position: absolute;
    width: 64px;
    height: 64px;
    padding: 6px;
    font: 700 12px/1.25 var(--font-display);
    font-style: normal;
    color: #2b2b2b;
    box-shadow: 0 3px 6px rgb(0 0 0 / 0.15);
  }
</style>
