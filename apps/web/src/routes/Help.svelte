<script lang="ts">
  /** 使用說明（講師用）：圖文版，每一步一張截圖＋一兩句話。 */
  import Brand from '../lib/ui/Brand.svelte';
  import Card from '../lib/ui/Card.svelte';
  import { link } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import {
    helpActivities,
    helpFaq,
    helpIntro,
    helpSteps,
    helpTips,
    helpTools,
    helpToc,
    type HelpPic,
  } from '../lib/strings.help';
</script>

{#snippet pic(p: HelpPic)}
  <a
    href="/help/{p.img}.webp"
    target="_blank"
    rel="noopener"
    class="block overflow-hidden rounded-xl border border-border bg-surface-2 {p.phone
      ? 'aspect-[4/3]'
      : 'aspect-video'}"
  >
    <img
      src="/help/{p.img}.webp"
      alt={p.alt}
      loading="lazy"
      decoding="async"
      width={p.phone ? 640 : 1200}
      height={p.phone ? 1247 : 675}
      class="block h-full w-full {p.phone ? 'object-contain' : 'object-cover object-top'}"
    />
  </a>
{/snippet}

<main class="help mx-auto flex min-h-dvh max-w-5xl flex-col gap-8 px-4 py-6">
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <a href="/" use:link class="no-underline"><Brand size={40} /></a>
    <a href="/host" use:link class="font-semibold text-primary-ink underline">{t.host.mySessions}</a>
  </header>
  <div class="flex flex-col gap-3">
    <h1>{t.help.title}</h1>
    <p class="m-0 text-[length:var(--fs-body)]">{helpIntro}</p>
    <nav aria-label={t.help.toc}>
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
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
  </div>

  <section aria-labelledby="start" class="flex flex-col gap-4">
    <h2 id="start" class="scroll-mt-4">{helpToc[0]!.title}</h2>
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
    <h2 id="activities" class="scroll-mt-4">{helpToc[1]!.title}</h2>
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
      <h2 id={sec} class="scroll-mt-4">{helpToc.find((x) => x.id === sec)!.title}</h2>
      {#each tips as tip (tip.id)}
        <Card>
          <div class="grid items-center gap-4 md:grid-cols-2">
            {@render pic(tip)}
            <div>
              <h3 id={tip.id} class="m-0 scroll-mt-4 font-bold">{tip.title}</h3>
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
    <h2 id="faq" class="scroll-mt-4">{helpToc.find((x) => x.id === 'faq')!.title}</h2>
    {#each helpFaq as f (f.q)}
      <details class="rounded-xl border border-border bg-surface px-4">
        <summary class="min-h-12 cursor-pointer py-3 font-semibold">{f.q}</summary>
        <p class="mt-0 mb-3">{f.a}</p>
      </details>
    {/each}
  </section>
</main>
