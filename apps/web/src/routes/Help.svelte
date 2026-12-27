<script lang="ts">
  /** 使用說明（講師用）：圖文版，每一步一張截圖＋一兩句話。 */
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Card from '../lib/ui/Card.svelte';
  import { link } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { motionGuide } from '$brand';
  import {
    helpActivities,
    helpFaq,
    helpImg,
    helpIntro,
    helpSteps,
    helpTips,
    helpTools,
    helpToc,
    type HelpPic,
  } from '../lib/strings.help';
  import Icon from '../lib/ui/Icon.svelte';

  /* ---------- 放大看：在原頁面燈箱檢視，點空白處關閉，左右箭頭／滑動換張 ---------- */
  type Item = HelpPic & { title: string };
  const all: Item[] = [...helpSteps, ...helpActivities, ...helpTools, ...helpTips];
  let at = $state(-1);
  let dlg: HTMLDialogElement | undefined = $state();
  const cur = $derived(all[at]);
  function show(p: HelpPic) {
    at = all.indexOf(p as Item);
    dlg?.showModal();
  }
  function go(d: number) {
    at = (at + d + all.length) % all.length;
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
    else return;
    e.preventDefault();
  }
  /** 點圖片和按鈕以外的地方就關 */
  function onclick(e: MouseEvent) {
    const el = e.target as Element;
    if (el.closest('button')) return;
    if (el instanceof HTMLImageElement && onPicture(el, e)) return;
    dlg?.close();
  }
  /** 圖片是 object-contain，框比圖大：只有點在圖上才不關 */
  function onPicture(img: HTMLImageElement, e: MouseEvent) {
    const r = img.getBoundingClientRect();
    const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight) || 1;
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    const x = r.left + (r.width - w) / 2;
    const y = r.top + (r.height - h) / 2;
    return e.clientX >= x && e.clientX <= x + w && e.clientY >= y && e.clientY <= y + h;
  }
  let y = $state(0);
  let sx = 0;
  let sy = 0;
  function down(e: PointerEvent) {
    sx = e.clientX;
    sy = e.clientY;
  }
  function up(e: PointerEvent) {
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - sy)) go(dx < 0 ? 1 : -1);
  }
</script>

{#snippet pic(p: HelpPic)}
  <button
    type="button"
    onclick={() => show(p)}
    aria-label="{t.help.zoom}{t.misc.colon}{p.alt}"
    class="zoom block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-surface-2 p-0 {p.phone
      ? 'aspect-[4/3]'
      : 'aspect-video'}"
  >
    <img
      src={helpImg(p.img)}
      alt=""
      loading="lazy"
      decoding="async"
      width={p.phone ? 640 : 1200}
      height={p.phone ? 1247 : 675}
      class="block h-full w-full {p.phone ? 'object-contain' : 'object-cover object-top'}"
    />
  </button>
{/snippet}

<main class="help mx-auto flex min-h-dvh max-w-5xl flex-col gap-8 px-4 py-6">
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <a href="/" use:link class="no-underline"><Brand size={56} /></a>
    <span class="flex items-center gap-3"
      ><a href="/host" use:link class="font-semibold text-primary-ink underline">{t.host.mySessions}</a
      ><LangSwitch /></span
    >
  </header>
  <div class="flex flex-col gap-3">
    <h1>{t.help.title}</h1>
    <p class="m-0 text-[length:var(--fs-body)]">{helpIntro}</p>
    <div class="flex flex-wrap gap-3">
      <a
        href="/help/start"
        use:link
        class="quick flex items-center gap-3 rounded-[var(--radius)] border-2 border-primary bg-primary-soft px-4 py-3 font-bold text-on-primary-soft no-underline"
        >{t.quick.banner}<span aria-hidden="true">→</span></a
      >
      <!-- 獨立的靜態網頁，不走前端路由；只有提供這一頁的外觀才顯示 -->
      {#if motionGuide}<a
          href={motionGuide}
          class="flex items-center gap-3 rounded-[var(--radius)] border-2 border-border bg-surface px-4 py-3 font-bold text-text no-underline"
          >{t.quick.motion}</a
        >{/if}
    </div>
  </div>

  <!-- 目錄固定在上方，捲到哪裡都能切換（手機可左右滑） -->
  <nav aria-label={t.help.toc} class="toc sticky top-0 z-10 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur-sm">
    <ul class="m-0 flex list-none gap-2 overflow-x-auto p-0 whitespace-nowrap [&>*]:shrink-0">
      {#each helpToc as s (s.id)}
        <li>
          <a
            class="chip inline-flex min-h-10 items-center rounded-full bg-surface-2 px-4 font-semibold text-text no-underline"
            href="#{s.id}">{s.title}</a
          >
        </li>
      {/each}
    </ul>
  </nav>

  <section aria-labelledby="start" class="flex flex-col gap-4">
    <h2 id="start" class="scroll-mt-20">{helpToc[0]!.title}</h2>
    <ol class="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {#each helpSteps as s, i (s.img)}
        <li>
          <Card>
            <div class="flex flex-col gap-3">
              {@render pic(s)}
              <div class="flex items-start gap-3">
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-bold text-on-primary"
                  aria-hidden="true">{i + 1}</span
                >
                <div class="min-w-0">
                  <h3 class="m-0 font-bold">{s.title}</h3>
                  <p class="mt-1 mb-0 text-muted">{s.text}</p>
                </div>
              </div>
            </div>
          </Card>
        </li>
      {/each}
    </ol>
  </section>

  <section aria-labelledby="activities" class="flex flex-col gap-4">
    <h2 id="activities" class="scroll-mt-20">{helpToc[1]!.title}</h2>
    <ul class="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {#each helpActivities as a (a.img)}
        <li>
          <Card>
            <div class="flex flex-col gap-2">
              {@render pic(a)}
              <h3 class="m-0 font-bold">{a.title}</h3>
              <p class="m-0 text-muted">{a.text}</p>
            </div>
          </Card>
        </li>
      {/each}
    </ul>
  </section>

  {#each [['tools', helpTools], ['tips', helpTips]] as const as [sec, tips] (sec)}
    <section aria-labelledby={sec} class="flex flex-col gap-4">
      <h2 id={sec} class="scroll-mt-20">{helpToc.find((x) => x.id === sec)!.title}</h2>
      {#each tips as tip (tip.id)}
        <Card>
          <div class="grid items-center gap-4 md:grid-cols-2">
            {@render pic(tip)}
            <div>
              <h3 id={tip.id} class="m-0 scroll-mt-20 font-bold">{tip.title}</h3>
              <ul class="mt-2 mb-0 flex list-disc flex-col gap-1.5 pl-5">
                {#each tip.points as p (p)}<li>{p}</li>{/each}
              </ul>
            </div>
          </div>
        </Card>
      {/each}
    </section>
  {/each}

  <section aria-labelledby="faq" class="flex flex-col gap-3">
    <h2 id="faq" class="scroll-mt-20">{helpToc.find((x) => x.id === 'faq')!.title}</h2>
    {#each helpFaq as f (f.q)}
      <details class="rounded-xl border border-border bg-surface px-4">
        <summary class="min-h-12 cursor-pointer py-3 font-semibold">{f.q}</summary>
        <p class="mt-0 mb-3">{f.a}</p>
      </details>
    {/each}
  </section>
</main>

<svelte:window bind:scrollY={y} />
{#if y > 600}
  <button
    type="button"
    class="totop fixed right-4 bottom-4 z-20"
    aria-label={t.help.top}
    title={t.help.top}
    onclick={() => scrollTo({ top: 0, behavior: 'smooth' })}>↑</button
  >
{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dlg}
  class="lightbox"
  aria-label={cur?.title ?? t.help.zoom}
  {onclick}
  onkeydown={onkey}
  onpointerdown={down}
  onpointerup={up}
  onclose={() => (at = -1)}
>
  {#if cur}
    <div class="flex h-full flex-col items-center justify-center gap-3 p-4 sm:p-6">
      <div class="flex w-full max-w-6xl items-center justify-between gap-3 text-on-primary">
        <div class="min-w-0">
          <div class="truncate text-[length:var(--fs-h2)] font-bold">{cur.title}</div>
          <div class="text-[length:var(--fs-small)] opacity-80">{at + 1} / {all.length}</div>
        </div>
        <button type="button" class="nav" aria-label={t.help.close} onclick={() => dlg?.close()}
          ><Icon name="x" /></button
        >
      </div>
      <div class="flex min-h-0 w-full max-w-6xl flex-1 items-center justify-center gap-2 sm:gap-4">
        <button type="button" class="nav side" aria-label={t.help.prev} onclick={() => go(-1)}>‹</button>
        <img
          src={helpImg(cur.img)}
          alt={cur.alt}
          draggable="false"
          class="block max-h-full min-h-0 max-w-full min-w-0 rounded-xl object-contain shadow-[var(--shadow)]"
        />
        <button type="button" class="nav side" aria-label={t.help.next} onclick={() => go(1)}>›</button>
      </div>
      <p class="m-0 max-w-3xl text-center text-on-primary">{cur.alt}</p>
      <div class="flex gap-3">
        <button type="button" class="nav below" aria-label={t.help.prev} onclick={() => go(-1)}>‹</button>
        <button type="button" class="nav below" aria-label={t.help.next} onclick={() => go(1)}>›</button>
      </div>
    </div>
  {/if}
</dialog>

<style>
  .zoom {
    transition: transform 0.15s;
  }
  .zoom:hover {
    transform: translateY(-2px);
  }
  .lightbox {
    margin: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    border: 0;
    padding: 0;
    background: transparent;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .lightbox::backdrop {
    background: var(--c-lightbox);
    backdrop-filter: blur(2px);
  }
  .nav {
    flex-shrink: 0;
    width: 52px;
    height: 52px;
    border: 0;
    border-radius: 999px;
    background: var(--c-surface);
    color: var(--c-text);
    font-size: 30px;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: var(--shadow);
  }
  .totop {
    width: 52px;
    height: 52px;
    border: 0;
    border-radius: 999px;
    background: var(--c-primary);
    color: var(--c-on-primary);
    font-size: 24px;
    font-weight: 700;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: var(--shadow);
    padding-bottom: env(safe-area-inset-bottom, 0);
  }
  @media (max-width: 639.98px) {
    .nav.side {
      display: none;
    }
  }
  @media (min-width: 640px) {
    .nav.below {
      display: none;
    }
  }
  .nav:hover {
    background: var(--c-surface-2);
  }
</style>
