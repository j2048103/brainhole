<script lang="ts">
  /** 中文 / English 切換（換語言會重新載入頁面）。 */
  import { lang, setLang } from '../i18n';
  import { t } from '../strings';
</script>

<button
  type="button"
  class="no-select min-h-9 shrink-0 rounded-lg border border-border bg-surface px-3 whitespace-nowrap text-[length:var(--fs-small)] font-semibold text-text"
  lang={lang === 'en' ? 'zh-Hant' : 'en'}
  aria-label="{t.lang.label}: {lang === 'en' ? t.lang.zh : t.lang.en}"
  onclick={() => setLang(lang === 'en' ? 'zh' : 'en')}>{lang === 'en' ? t.lang.zh : t.lang.en}</button
>
