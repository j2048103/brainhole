<script lang="ts">
  /** 匯出整場結果：PDF 報告（瀏覽器端產生）、Excel（伺服器產生），其他格式收在下面。 */
  import Icon from './Icon.svelte';
  import Button from './Button.svelte';
  import * as api from '../api';
  import { router } from '../router.svelte';
  import { t } from '../strings';

  let { sid, onnavigate }: { sid: string; onnavigate?: () => void } = $props();
  let busy = $state(false);
  let note = $state('');

  async function pdf() {
    busy = true;
    note = '';
    try {
      const { downloadReportPdf } = await import('../reportPdf');
      await downloadReportPdf(sid);
    } catch {
      note = t.report.failed;
    } finally {
      busy = false;
    }
  }
</script>

<div class="flex flex-col gap-3">
  <div class="flex flex-wrap gap-2">
    <Button onclick={pdf} disabled={busy} aria-busy={busy}
      ><Icon name="download" /> {busy ? t.report.making : t.report.pdf}</Button
    >
    <Button variant="secondary" onclick={() => api.download(api.exportXlsxUrl(sid))}
      ><Icon name="download" /> {t.report.excel}</Button
    >
  </div>
  {#if note}<p class="m-0 font-semibold text-danger" role="alert">⚠ {note}</p>{/if}
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[length:var(--fs-small)]">
    <button
      type="button"
      class="link"
      onclick={() => {
        onnavigate?.();
        router.go(`/host/${sid}/report`);
      }}><Icon name="print" size={16} /> {t.report.preview}</button
    >
    <span class="text-muted">{t.report.more}：</span>
    <button type="button" class="link" onclick={() => api.download(api.exportUrl(sid))}
      >{t.host.exportAll}</button
    >
    <button type="button" class="link" onclick={() => api.download(api.exportJsonUrl(sid))}
      >{t.host.exportJson}</button
    >
  </div>
</div>

<style>
  .link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 40px;
    color: var(--c-on-primary-soft);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
