<script lang="ts">
  /** 頁尾個人標籤：每個頁面都要有這兩行（Winnie 的固定規定），兩行都不能省略。 */
  import { t } from '../strings';
  let { compact = false }: { compact?: boolean } = $props();
</script>

<footer class="site-footer no-select" class:compact>
  <span class="lab" tabindex="-1">{t.footerLab}</span>
  <span class="copy">{t.footerCopy}</span>
</footer>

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
  .lab:hover {
    transform: translateY(-2px) rotate(-1.5deg);
    color: var(--c-on-primary-soft);
    background: var(--c-primary-soft);
  }
  .copy {
    line-height: 1.5;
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
