<script lang="ts">
  /** 送出狀態：送出中 → 已送出（收到 ack），失敗時顯示原因、內容保留（規格第 6 節「可見的樂觀更新」）。 */
  import { t } from '../lib/strings';
  let { state, error = '' }: { state: 'idle' | 'sending' | 'sent' | 'error'; error?: string } = $props();
</script>

<p class="m-0 min-h-7 text-[length:var(--fs-small)] font-semibold" aria-live="polite">
  {#if state === 'sending'}<span class="text-muted">⟳ {t.sending}</span>
  {:else if state === 'sent'}<span class="text-ok">{t.sent}</span>
  {:else if state === 'error'}<span class="text-danger">⚠ {error}</span>{/if}
</p>
