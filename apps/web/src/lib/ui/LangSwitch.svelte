<script lang="ts">
  /** 中文 / English 切換（換語言會重新載入頁面）。 */
  import { lang, setLang } from '../i18n';
  import { t } from '../strings';
</script>

<button
  type="button"
  class="no-select min-h-10 min-w-11 shrink-0 rounded-full border-2 border-border bg-surface px-2.5 whitespace-nowrap text-[length:var(--fs-small)] font-semibold text-text"
  lang={lang === 'en' ? 'zh-Hant' : 'en'}
  aria-label="{t.lang.label}: {lang === 'en' ? t.lang.zh : t.lang.en}"
  onclick={() => setLang(lang === 'en' ? 'zh' : 'en')}>{lang === 'en' ? '中' : 'EN'}</button
>
