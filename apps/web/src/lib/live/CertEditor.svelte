<script lang="ts">
  /**
   * 講師：研習證明預覽。用學員實際會拿到的畫法畫一張範例；
   * 點一塊文字選起來，拖曳移動位置，下面的滑桿調大小。
   */
  import { untrack } from 'svelte';
  import { CERT_PARTS, DEFAULT_CERT_LAYOUT, type CertPart, type CertSettings } from '@irs/shared';
  import Button from '../ui/Button.svelte';
  import { CERT_H, CERT_W, certFonts, drawCert, loadCertBg, type CertRects } from '../certPdf';
  import { t } from '../strings';

  let {
    sid,
    title,
    cert = $bindable(),
    sample,
  }: { sid: string; title: string; cert: CertSettings; sample: string } = $props();

  let cv: HTMLCanvasElement | undefined = $state();
  let bg = $state<ImageBitmap | null>(null);
  let sel = $state<CertPart | null>(null);
  const rects: CertRects = {};
  const result = $derived({ ok: true, name: sample || t.cert.sampleName, no: t.cert.sampleNo, why: '' });

  // 換底圖時重新讀
  $effect(() => {
    const id = cert.bg;
    void untrack(() => loadCertBg({ sid, title, cert: { ...cert, bg: id } })).then((b) => (bg = b));
  });
  let fontsReady = $state(false);
  void untrack(() => certFonts({ sid, title, cert }, [sample])).then(() => (fontsReady = true));

  $effect(() => {
    if (!cv) return;
    // 讀到這些才會在改變時重畫
    void [fontsReady, bg, sel, JSON.stringify(cert), result.name, title];
    const c = cv.getContext('2d')!;
    drawCert(c, { sid, title, cert }, result, bg, rects);
    if (sel && rects[sel]) {
      const r = rects[sel]!;
      const css = getComputedStyle(document.documentElement);
      c.save();
      c.setLineDash([14, 10]);
      c.lineWidth = 4;
      c.strokeStyle = css.getPropertyValue('--c-focus').trim();
      c.strokeRect(r.x, r.y, r.w, r.h);
      c.restore();
    }
  });

  /* ---------- 拖曳 ---------- */
  let drag: { k: CertPart; sx: number; sy: number; ox: number; oy: number } | null = null;
  function pt(e: PointerEvent) {
    const b = cv!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * CERT_W, y: ((e.clientY - b.top) / b.height) * CERT_H };
  }
  function down(e: PointerEvent) {
    const p = pt(e);
    // 後畫的在上面：倒著找
    const hit = [...CERT_PARTS].reverse().find((k) => {
      const r = rects[k];
      return r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    });
    sel = hit ?? null;
    if (!hit) return;
    cv!.setPointerCapture(e.pointerId);
    drag = { k: hit, sx: p.x, sy: p.y, ox: cert.layout[hit].x, oy: cert.layout[hit].y };
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const p = pt(e);
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
    cert.layout[drag.k] = {
      ...cert.layout[drag.k],
      x: clamp(drag.ox + (p.x - drag.sx) / CERT_W),
      y: clamp(drag.oy + (p.y - drag.sy) / CERT_H),
    };
  }
  function up() {
    drag = null;
  }
  /** 鍵盤也能微調（選起來後用方向鍵） */
  function key(e: KeyboardEvent) {
    if (!sel) return;
    const d = e.shiftKey ? 0.02 : 0.005;
    const b = cert.layout[sel];
    const m: Record<string, [number, number]> = {
      ArrowLeft: [-d, 0],
      ArrowRight: [d, 0],
      ArrowUp: [0, -d],
      ArrowDown: [0, d],
    };
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    cert.layout[sel] = {
      ...b,
      x: Math.max(0, Math.min(1, b.x + v[0])),
      y: Math.max(0, Math.min(1, b.y + v[1])),
    };
  }
</script>

<div class="flex flex-col gap-2">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <canvas
    bind:this={cv}
    width={CERT_W}
    height={CERT_H}
    class="block h-auto w-full touch-none rounded-[var(--radius)] border-2 border-border {sel
      ? 'cursor-move'
      : 'cursor-pointer'}"
    aria-label={t.cert.previewLabel}
    tabindex="0"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onkeydown={key}
  ></canvas>
  {#if sel}
    <div class="flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-surface-2 px-3 py-2">
      <b>{t.cert.parts[sel]}</b>
      <label class="flex flex-1 items-center gap-2">
        <span class="text-[length:var(--fs-small)] text-muted">{t.cert.size}</span>
        <input
          type="range"
          class="min-w-32 flex-1 accent-[var(--c-primary)]"
          min="0.4"
          max="2.5"
          step="0.05"
          bind:value={cert.layout[sel].s}
        />
        <span class="w-12 text-right tabular-nums">{Math.round(cert.layout[sel].s * 100)}%</span>
      </label>
      <Button variant="ghost" onclick={() => sel && (cert.layout[sel] = { ...DEFAULT_CERT_LAYOUT[sel] })}
        >{t.cert.resetPart}</Button
      >
    </div>
  {:else}
    <p class="m-0 text-[length:var(--fs-small)] text-muted">{t.cert.dragHint}</p>
  {/if}
</div>
