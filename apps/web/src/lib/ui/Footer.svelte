<script lang="ts">
  /**
   * 頁尾個人標籤：每個頁面都要有這兩行（Winnie 的固定規定），兩行都不能省略。
   * 分享版的內容由安裝的人決定（可以不放），最下面的「使用腦洞製作」也可以關掉。
   */
  import { site, SOURCE_URL } from '../site';
  import { t } from '../strings';
  let { compact = false }: { compact?: boolean } = $props();
  /** 在「｜」後面切開。不用 lookbehind 正規式：iOS 16.4 以前不支援，整頁會空白 */
  const parts = $derived(t.footerCopy.split('｜').map((s, i, a) => (i < a.length - 1 ? s + '｜' : s)));
</script>

{#if site.footer || (site.credit && !compact)}
  <footer class="site-footer no-select" class:compact>
    {#if site.footer}
      {#if site.footer.link}
        <a class="lab" href={site.footer.link} target="_blank" rel="noopener">{t.footerLab}</a>
      {:else}
        <span class="lab" tabindex="-1">{t.footerLab}</span>
      {/if}
      {#if t.footerCopy}
        <!-- 放不下時只在「｜」後面換行，不拆開詞語 -->
        <span class="copy"
          >{#each parts as part, i (i)}<span class="part">{part}</span>{/each}</span
        >
      {/if}
    {/if}
    {#if site.credit && !compact}
      <a class="credit" href={SOURCE_URL} target="_blank" rel="noopener">{t.footerCredit}</a>
    {/if}
  </footer>
{/if}

<style>
  .site-footer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 28px 16px calc(20px + env(safe-area-inset-bottom));
    text-align: center;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
  .lab {
    display: inline-block;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: calc(var(--fs-small) * 1.12);
    color: var(--c-text);
    padding: 2px 10px;
    border-radius: 999px;
    cursor: default;
    transition:
      transform 0.18s ease,
      color 0.18s ease,
      background 0.18s ease;
  }
  a.lab {
    cursor: pointer;
    text-decoration: none;
  }
  .credit {
    color: inherit;
    text-underline-offset: 3px;
  }
  .lab:hover {
    transform: translateY(-2px) rotate(-1.5deg);
    color: var(--c-on-primary-soft);
    background: var(--c-primary-soft);
  }
  .copy {
    line-height: 1.5;
  }
  .part {
    display: inline-block;
  }
  .compact {
    padding: 6px 16px;
    gap: 0;
    font-size: 13px;
  }
  .compact .lab {
    font-size: 14px;
    padding: 0 8px;
  }
  @media print {
    .site-footer {
      padding: 12px 0 0;
    }
  }
</style>
