<script lang="ts">
  /** 講師快速上手：一頁看完的六步圖解，可以列印成一張 A4（橫式）或下載 PDF 傳給其他講師。 */
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import { link } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { helpImg, quickPdf, quickSteps } from '../lib/strings.help';

  /** 把「按鈕名稱」切出來，畫成按鈕的樣子 */
  function parts(s: string) {
    return s.split(/(「[^」]+」)/).map((x) => ({ key: x.startsWith('「'), text: x.replace(/[「」]/g, '') }));
  }
</script>

<main class="qs mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 py-6">
  <header class="toolbar no-print flex flex-wrap items-center justify-between gap-3">
    <a href="/" use:link class="no-underline"><Brand size={56} /></a>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href="/help" use:link class="font-semibold text-primary-ink underline">{t.quick.full}</a>
      <a href="/host" use:link class="font-semibold text-primary-ink underline">{t.host.mySessions}</a>
      <LangSwitch />
    </div>
  </header>

  <div class="head flex flex-wrap items-end justify-between gap-4">
    <div class="flex min-w-0 flex-col gap-2">
      <div class="print-only"><Brand size={26} /></div>
      <h1 class="m-0">{t.quick.title}</h1>
      <p class="lead m-0 text-[length:var(--fs-body)] text-muted">{t.quick.lead}</p>
    </div>
    <div class="no-print flex flex-wrap gap-2">
      <button type="button" class="act act-primary" onclick={() => print()}
        ><Icon name="print" /> {t.quick.print}</button
      >
      {#if quickPdf}<a class="act act-secondary" href={quickPdf} download={t.quick.pdfName}
          ><Icon name="download" /> {t.quick.pdf}</a
        >{/if}
    </div>
  </div>

  <ol class="steps m-0 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
    {#each quickSteps as s, i (s.img)}
      <li
        class="step flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface"
      >
        <img
          src={helpImg(s.img)}
          alt={s.alt}
          width="1200"
          height="900"
          decoding="async"
          loading={i < 3 ? 'eager' : 'lazy'}
          class="block aspect-[4/3] w-full border-b border-border object-cover"
        />
        <div class="body flex items-start gap-3 p-4">
          <span class="num" aria-hidden="true">{i + 1}</span>
          <div class="min-w-0">
            <h2 class="m-0">{s.title}</h2>
            <p class="mt-1 mb-0">
              {#each parts(s.text) as p, j (j)}{#if p.key}<span class="key">{p.text}</span
                  >{:else}{p.text}{/if}{/each}
            </p>
          </div>
        </div>
      </li>
    {/each}
  </ol>

  <p class="more m-0 text-center text-muted">
    {t.quick.more}
    <a href="/help" use:link class="no-print font-semibold text-primary-ink underline">{t.quick.full}</a>
    <span class="print-only font-semibold text-text">{location.host}/help</span>
  </p>
</main>

<style>
  .num {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: var(--c-primary);
    color: var(--c-on-primary);
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 800;
  }
  .step {
    box-shadow: var(--shadow);
  }
  .step h2 {
    font-size: var(--fs-h2);
    line-height: 44px;
  }
  .step p {
    line-height: 1.75;
  }
  /* 介面上的按鈕名稱 */
  .key {
    display: inline-block;
    margin: 0 2px;
    padding: 0 9px;
    border: 1.5px solid var(--c-border);
    border-bottom-width: 3px;
    border-radius: 8px;
    background: var(--c-surface-2);
    color: var(--c-text);
    font-weight: 700;
    line-height: 1.6;
    white-space: nowrap;
  }
  .act {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 0 20px;
    border-radius: var(--radius);
    border: 2px solid transparent;
    font: inherit;
    font-size: var(--fs-button);
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
  }
  .act-primary {
    background: var(--c-primary);
    color: var(--c-on-primary);
  }
  .act-primary:hover {
    background: var(--c-primary-strong);
  }
  .act-secondary {
    background: var(--c-surface);
    border-color: var(--c-border);
    color: var(--c-text);
  }
  .act-secondary:hover {
    background: var(--c-surface-2);
  }
  .print-only {
    display: none;
  }

  /* 列印：一張 A4 橫式 */
  @page {
    size: A4 landscape;
    margin: 5mm 9mm;
  }
  @media print {
    :global(body) {
      background: var(--c-bg);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    :global(.site-footer.site-footer) {
      padding: 1mm 0 0;
      gap: 0;
    }
    :global(.update-bar) {
      display: none !important;
    }
    .no-print {
      display: none !important;
    }
    .print-only {
      display: inline-block;
    }
    .qs {
      max-width: none;
      min-height: 0;
      padding: 0;
      gap: 2.5mm;
    }
    .head > div {
      flex-direction: row;
      align-items: baseline;
      gap: 4mm;
    }
    .head h1 {
      font-size: 20pt;
    }
    .lead {
      font-size: 10.5pt;
    }
    .steps {
      grid-template-columns: repeat(3, 1fr);
      gap: 3mm 4mm;
      /* 圖是 4:3，寬度限制住，兩排才放得進一頁 */
      width: 204mm;
      margin: 0 auto;
    }
    .step {
      box-shadow: none;
      break-inside: avoid;
    }
    .body {
      padding: 2mm 3mm;
      gap: 2.5mm;
    }
    .num {
      width: 8mm;
      height: 8mm;
      font-size: 13pt;
    }
    .step h2 {
      font-size: 13pt;
      line-height: 8mm;
    }
    .step p {
      font-size: 9pt;
      line-height: 1.45;
    }
    .key {
      line-height: 1.35;
      padding: 0 1.5mm;
      border-radius: 1.5mm;
    }
    .more {
      font-size: 9.5pt;
    }
    /* 英文說明比較長：字小一點、行距緊一點，才印得進一頁 */
    :global(html[lang='en']) .step p {
      font-size: 8pt;
      line-height: 1.3;
      letter-spacing: 0;
    }
    :global(html[lang='en']) .steps {
      width: 196mm;
    }
  }
</style>
