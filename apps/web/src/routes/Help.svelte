<script lang="ts">
  /** 使用說明（講師用，規格第 12 節第 3 階段）。 */
  import Brand from '../lib/ui/Brand.svelte';
  import Card from '../lib/ui/Card.svelte';
  import { link } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { helpIntro, helpSections } from '../lib/strings.help';

  type Block = { list: false; text: string } | { list: true; items: string[] };
  function blocks(body: string[]): Block[] {
    const out: Block[] = [];
    for (const p of body) {
      if (p.startsWith('・')) {
        const last = out.at(-1);
        if (last?.list) last.items.push(p.slice(1));
        else out.push({ list: true, items: [p.slice(1)] });
      } else out.push({ list: false, text: p });
    }
    return out;
  }
</script>

<main class="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-4 py-6">
  <header class="toolbar flex flex-wrap items-center justify-between gap-3">
    <a href="/" use:link class="no-underline"><Brand size={40} /></a>
    <a href="/host" use:link class="font-semibold text-primary-ink underline">{t.host.mySessions}</a>
  </header>
  <h1>{t.help.title}</h1>
  <p class="m-0 text-[length:var(--fs-body)]">{helpIntro}</p>
  <nav aria-label={t.help.toc}>
    <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
      {#each helpSections as s (s.id)}
        <li>
          <a
            class="chip inline-flex min-h-10 items-center rounded-full bg-surface-2 px-4 font-semibold text-text no-underline"
            href="#{s.id}">{s.title}</a
          >
        </li>
      {/each}
    </ul>
  </nav>
  {#each helpSections as s (s.id)}
    <Card>
      <h2 id={s.id} class="scroll-mt-4">{s.title}</h2>
      {#each blocks(s.body) as b, i (i)}
        {#if b.list}
          <ul class="mt-3 mb-0 flex list-disc flex-col gap-2 pl-5">
            {#each b.items as it (it)}<li>{it}</li>{/each}
          </ul>
        {:else}
          <p class="mt-3 mb-0">{b.text}</p>
        {/if}
      {/each}
    </Card>
  {/each}
</main>
