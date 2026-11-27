<script lang="ts">
  /** 開發與操作說明（擁有者）：程式放哪、改版流程、密鑰、退回上一版、怎麼提修改。 */
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import * as api from '../lib/api';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import * as g from '../lib/strings.guide';

  // 能讀白名單 = 擁有者（伺服器判斷）；其他人只看到提示
  let state = $state<'loading' | 'ok' | 'denied'>('loading');
  api.listAllow().then(
    () => (state = 'ok'),
    () => (state = 'denied'),
  );

  const pill: Record<g.Who, string> = {
    you: 'bg-warn-soft text-text',
    claude: 'bg-primary-soft text-on-primary-soft',
    auto: 'bg-ok-soft text-ok',
  };
</script>

<main class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-6">
  <header class="toolbar flex items-center justify-between gap-3">
    <Brand size={36} />
    <Button variant="ghost" onclick={() => router.go('/admin')}>{t.guide.back}</Button>
  </header>
  <div>
    <h1 class="m-0">{t.guide.title}</h1>
    <p class="mt-2 mb-0 text-muted">{g.guideIntro}</p>
  </div>

  {#if state === 'denied'}
    <Card><p class="m-0 text-danger">⚠ {t.host.notAllowed}</p></Card>
  {:else if state === 'ok'}
    <section class="flex flex-col gap-3">
      <h2 class="m-0">先講結論</h2>
      <p class="m-0">{g.guideSummary}</p>
      <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
        {#each g.guidePlaces as p (p.name)}
          <li
            class="flex items-start gap-3 rounded-[var(--radius)] border border-border bg-surface p-4 sm:flex-col"
          >
            <svg class="size-10 shrink-0 text-primary" viewBox="0 0 44 44" aria-hidden="true">
              {#if p.icon === 'book'}
                <rect
                  x="7"
                  y="6"
                  width="30"
                  height="34"
                  rx="3"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                />
                <path
                  d="M13 15h18M13 21h18M13 27h12"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linecap="round"
                />
              {:else if p.icon === 'cloud'}
                <path
                  d="M12 31a8 8 0 0 1 1-16 11 11 0 0 1 21 3 7 7 0 0 1-1 13z"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                />
              {:else}
                <rect
                  x="10"
                  y="19"
                  width="24"
                  height="18"
                  rx="3"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                />
                <path d="M15 19v-5a7 7 0 0 1 14 0v5" fill="none" stroke="currentColor" stroke-width="2.5" />
              {/if}
            </svg>
            <div class="min-w-0">
              <b>{p.name}</b>
              <p class="m-0 text-[length:var(--fs-small)] text-muted">{p.text}</p>
            </div>
          </li>
        {/each}
      </ul>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="m-0">一次改版怎麼走</h2>
      <p class="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-small)] text-muted">
        {#each ['you', 'claude', 'auto'] as const as w (w)}
          <span
            ><span class="rounded-full px-2 font-semibold {pill[w]}">{g.whoLabel[w]}</span>
            {g.whoHint[w]}</span
          >
        {/each}
      </p>
      <ol class="m-0 list-none p-0">
        {#each g.guideFlow as s, i (s.title)}
          <li class="relative flex gap-4 pb-5 last:pb-0">
            {#if i < g.guideFlow.length - 1}
              <span class="absolute top-10 bottom-0 left-[19px] w-0.5 bg-border" aria-hidden="true"></span>
            {/if}
            <span
              class="grid size-10 shrink-0 place-items-center rounded-full font-bold {s.who === 'you'
                ? 'bg-warn-soft text-text'
                : 'border-2 border-primary bg-surface text-primary-ink'} {s.who === 'auto'
                ? 'border-dashed'
                : ''}">{i + 1}</span
            >
            <div class="min-w-0 pt-1.5">
              <b
                >{s.title}
                <span class="ml-1 rounded-full px-2 text-[length:var(--fs-small)] font-semibold {pill[s.who]}"
                  >{g.whoLabel[s.who]}</span
                ></b
              >
              <p class="mt-1 mb-0 text-[length:var(--fs-small)] text-muted">{s.text}</p>
            </div>
          </li>
        {/each}
      </ol>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{g.guideFlowNote}</p>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="m-0">已經走完的階段</h2>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        {#each g.guideStages as s (s.tag)}
          <li class="flex gap-3 rounded-[var(--radius)] border border-border bg-surface px-4 py-3">
            <b class="shrink-0 text-primary-ink">{s.tag}</b>
            <span class="min-w-0">{s.text}</span>
          </li>
        {/each}
      </ul>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="m-0">鑰匙放在哪</h2>
      <p class="m-0">{g.guideKeysIntro}</p>
      <Card>
        <dl class="m-0 flex flex-col gap-3">
          {#each g.guideKeys as k (k.name)}
            <div>
              <dt class="font-mono text-[length:var(--fs-small)] font-semibold break-all">{k.name}</dt>
              <dd class="m-0 text-muted">{k.text}</dd>
            </div>
          {/each}
        </dl>
      </Card>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{g.guideKeysNote}</p>
    </section>

    <section class="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-danger-soft p-5">
      <h2 class="m-0 text-danger">{g.guideRollback.title}</h2>
      <p class="m-0">{g.guideRollback.easy}</p>
      <p class="m-0 font-semibold">{g.guideRollback.selfTitle}</p>
      <ol class="m-0 flex flex-col gap-1 pl-6">
        {#each g.guideRollback.steps as s (s)}<li>{s}</li>{/each}
      </ol>
      <p class="m-0 text-[length:var(--fs-small)] text-muted">{g.guideRollback.note}</p>
    </section>

    <section class="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-ok-soft p-5">
      <h2 class="m-0 text-ok">{g.guideAsk.title}</h2>
      <p class="m-0">{g.guideAsk.text}</p>
      <p class="m-0 rounded-[var(--radius)] border border-border bg-surface px-4 py-3">
        「{g.guideAsk.example}」
      </p>
      <p class="m-0">{g.guideAsk.after}</p>
    </section>

    <Card>
      <h2 class="mt-0">常見問題</h2>
      <dl class="m-0 flex flex-col gap-4">
        {#each g.guideFaq as f (f.q)}
          <div>
            <dt class="font-semibold">{f.q}</dt>
            <dd class="m-0 mt-1 text-muted">{f.a}</dd>
          </div>
        {/each}
      </dl>
    </Card>
  {:else}
    <p class="text-center text-muted">{t.loading}</p>
  {/if}
</main>
