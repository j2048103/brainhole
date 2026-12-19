/**
 * 活動報告 PDF：在瀏覽器端把每個活動畫成 A4 頁面（canvas），再組成 PDF 檔下載。
 * 不用列印視窗，手機也能直接存檔；字由瀏覽器畫，中文一定正確。
 * 顏色一律讀 app.css 的設計變數（報告固定用淺色主題）。
 */
import { locale } from './i18n';
import {
  activityHeadline,
  type ActivityInfo,
  type BoardConfig,
  type BoardObj,
  type PollAgg,
  type QuadAgg,
  type QuadrantConfig,
  type QuizAgg,
  type RankAgg,
  type Report,
  type ScaleAgg,
  type ScaleConfig,
  type TextItem,
  type WordAgg,
} from '@irs/shared';
import mascot from '../assets/art/mascot.webp';
import { boardDataUrl } from '../activities/board/png';
import { hashIndex, layoutCloud } from './cloud';
import { buildPdf, saveFile, wrapText } from './pdf';
export { saveFile };
import { prefs } from './prefs.svelte';
import { t } from './strings';
import { hostOf } from './util';

/** A4 直式，150 dpi */
const W = 1240;
const H = 1754;
const M = 96;
const CW = W - M * 2;
const TOP = 130;
const FOOT = 120;
const BOTTOM = H - FOOT;

type Act = Report['activities'][number];

const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const date = (n: number) =>
  new Date(n).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', hour12: false });

class Doc {
  pages: HTMLCanvasElement[] = [];
  ctx!: CanvasRenderingContext2D;
  y = 0;
  private vars: CSSStyleDeclaration;
  body: string;
  display: string;

  constructor(readonly title: string) {
    this.vars = getComputedStyle(document.documentElement);
    this.body = this.v('--font') || 'sans-serif';
    this.display = this.v('--font-display') || this.body;
  }

  v(name: string): string {
    return this.vars.getPropertyValue(name).trim();
  }

  page() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    this.ctx = c.getContext('2d')!;
    this.ctx.fillStyle = this.v('--c-surface');
    this.ctx.fillRect(0, 0, W, H);
    this.ctx.textBaseline = 'alphabetic';
    this.pages.push(c);
    this.y = this.pages.length === 1 ? M : TOP;
  }

  /** 剩下的空間不夠就換頁 */
  ensure(h: number) {
    if (this.y + h > BOTTOM) this.page();
  }

  font(size: number, weight = 400, display = false) {
    this.ctx.font = `${weight} ${size}px ${display ? this.display : this.body}`;
  }

  lines(text: string, size: number, maxW: number, weight = 400, display = false): string[] {
    this.font(size, weight, display);
    return wrapText((s) => this.ctx.measureText(s).width, text, maxW);
  }

  /** 寫一段文字（自動斷行、換頁） */
  text(
    text: string,
    o: {
      size: number;
      weight?: number;
      color?: string;
      display?: boolean;
      x?: number;
      maxW?: number;
      lh?: number;
    },
  ) {
    const x = o.x ?? M;
    const maxW = o.maxW ?? CW - (x - M);
    const lh = o.lh ?? Math.round(o.size * 1.45);
    for (const line of this.lines(text, o.size, maxW, o.weight, o.display)) {
      this.ensure(lh);
      this.font(o.size, o.weight, o.display);
      this.ctx.fillStyle = o.color ?? this.v('--c-text');
      this.ctx.fillText(line, x, this.y + o.size);
      this.y += lh;
    }
  }

  round(x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 2;
      c.stroke();
    }
  }

  /** 每頁的頁首（第 2 頁起）與頁尾（兩行個人標籤＋頁碼） */
  decorate() {
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const c = p.getContext('2d')!;
      c.textBaseline = 'alphabetic';
      if (i > 0) {
        c.font = `400 22px ${this.body}`;
        c.fillStyle = this.v('--c-text-muted');
        c.textAlign = 'left';
        let head = this.title;
        while (c.measureText(head).width > CW - 160 && head.length > 1) head = head.slice(0, -2) + '…';
        c.fillText(head, M, 70);
        c.strokeStyle = this.v('--c-border');
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(M, 92);
        c.lineTo(W - M, 92);
        c.stroke();
      }
      c.textAlign = 'right';
      c.font = `400 22px ${this.body}`;
      c.fillStyle = this.v('--c-text-muted');
      c.fillText(`${i + 1} / ${n}`, W - M, i > 0 ? 70 : H - 52);
      c.textAlign = 'center';
      c.font = `700 24px ${this.display}`;
      c.fillStyle = this.v('--c-text');
      c.fillText(t.footerLab, W / 2, H - 70);
      c.font = `400 19px ${this.body}`;
      c.fillStyle = this.v('--c-text-muted');
      c.fillText(t.footerCopy, W / 2, H - 38);
      c.textAlign = 'left';
    });
  }
}

const series = (d: Doc, i: number) => d.v(i % 6 === 0 ? '--c-primary' : `--c-series-${(i % 6) + 1}`);

/* ---------- 各活動 ---------- */

function bars(
  d: Doc,
  rows: { label: string; value: number; of: number; color: string; note: string; bold?: boolean }[],
) {
  for (const r of rows) {
    const labelLines = d.lines(r.label, 30, CW - 230, r.bold ? 700 : 400);
    d.ensure(labelLines.length * 42 + 60);
    d.text(r.label, { size: 30, weight: r.bold ? 700 : 400, maxW: CW - 230, lh: 42 });
    d.font(28, 700);
    d.ctx.fillStyle = d.v('--c-text');
    d.ctx.textAlign = 'right';
    d.ctx.fillText(r.note, W - M, d.y - 12);
    d.ctx.textAlign = 'left';
    d.round(M, d.y + 2, CW, 26, 13, d.v('--c-surface-2'));
    if (r.value > 0) d.round(M, d.y + 2, Math.max(26, (CW * r.value) / Math.max(1, r.of)), 26, 13, r.color);
    d.y += 56;
  }
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

function poll(d: Doc, act: ActivityInfo, agg: PollAgg) {
  const opts = (act.config as { options: string[] }).options;
  bars(
    d,
    opts.map((o, i) => ({
      label: o,
      value: agg.counts[i] ?? 0,
      of: agg.voters,
      color: series(d, i),
      note: `${agg.counts[i] ?? 0} ${t.pdf.votes} · ${pct(agg.counts[i] ?? 0, agg.voters)}`,
    })),
  );
  d.text(t.pdf.voters(agg.voters), { size: 26, color: d.v('--c-text-muted') });
}

function quiz(d: Doc, act: ActivityInfo, agg: QuizAgg) {
  const cfg = act.config as { options: string[]; correct: number };
  const answer = agg.answer ?? cfg.correct;
  const right = agg.right ?? agg.counts[answer] ?? 0;
  d.ensure(120);
  d.round(M, d.y, CW, 96, 20, d.v('--c-ok-soft'));
  d.font(34, 700, true);
  d.ctx.fillStyle = d.v('--c-ok');
  d.ctx.fillText(t.pdf.quizRight(right, agg.voters, pct(right, agg.voters)), M + 32, d.y + 60);
  d.y += 128;
  bars(
    d,
    cfg.options.map((o, i) => ({
      label: (i === answer ? '✓ ' : '') + o,
      value: agg.counts[i] ?? 0,
      of: agg.voters,
      color: i === answer ? d.v('--c-ok') : d.v('--c-text-muted'),
      note: `${agg.counts[i] ?? 0} ${t.pdf.people} · ${pct(agg.counts[i] ?? 0, agg.voters)}`,
      bold: i === answer,
    })),
  );
}

function scale(d: Doc, act: ActivityInfo, agg: ScaleAgg) {
  const cfg = act.config as ScaleConfig;
  cfg.items.forEach((it, i) => {
    const x = agg.items[i] ?? { avg: null, n: 0, dist: [] };
    const lines = d.lines(it, 30, CW - 260, 700);
    d.ensure(lines.length * 42 + 230);
    const top = d.y;
    d.text(it, { size: 30, weight: 700, maxW: CW - 260, lh: 42 });
    d.font(44, 700, true);
    d.ctx.fillStyle = series(d, i);
    d.ctx.textAlign = 'right';
    d.ctx.fillText(x.avg == null ? '—' : x.avg.toFixed(1), W - M - 70, top + 44);
    d.font(24);
    d.ctx.fillStyle = d.v('--c-text-muted');
    d.ctx.fillText(`/ ${cfg.max}`, W - M, top + 44);
    d.ctx.fillText(t.pdf.nPeople(x.n), W - M, top + 78);
    d.ctx.textAlign = 'left';
    d.y = Math.max(d.y, top + 90) + 8;
    // 分布：每個分數一根柱子
    const peak = Math.max(1, ...x.dist);
    const gap = 10;
    const bw = (CW - gap * (cfg.max - 1)) / cfg.max;
    const bh = 110;
    for (let k = 0; k < cfg.max; k++) {
      const v = x.dist[k] ?? 0;
      const bx = M + k * (bw + gap);
      d.round(bx, d.y, bw, bh, 8, d.v('--c-surface-2'));
      if (v) {
        const hh = Math.max(8, (bh * v) / peak);
        d.round(bx, d.y + bh - hh, bw, hh, 8, series(d, i));
      }
      d.ctx.textAlign = 'center';
      if (v) {
        // 人數：柱子夠高就寫在柱子裡（白字），不然寫在柱子上方
        const hh = Math.max(8, (bh * v) / peak);
        const inside = hh >= 40;
        d.font(22, 700);
        d.ctx.fillStyle = inside ? d.v('--c-on-primary') : d.v('--c-text');
        d.ctx.fillText(t.pdf.nPeople(v), bx + bw / 2, inside ? d.y + bh - hh + 28 : d.y + bh - hh - 8);
      }
      d.font(22);
      d.ctx.fillStyle = d.v('--c-text-muted');
      d.ctx.fillText(String(k + 1), bx + bw / 2, d.y + bh + 30);
      d.ctx.textAlign = 'left';
    }
    d.y += bh + 64;
    d.font(20);
    d.ctx.fillStyle = d.v('--c-text-muted');
    d.ctx.fillText(`1 = ${cfg.minLabel}`, M, d.y);
    d.ctx.textAlign = 'right';
    d.ctx.fillText(`${cfg.max} = ${cfg.maxLabel}`, W - M, d.y);
    d.ctx.textAlign = 'left';
    d.y += 50;
  });
}

function ranking(d: Doc, act: ActivityInfo, agg: RankAgg) {
  const opts = (act.config as { options: string[] }).options;
  const order = opts.map((o, i) => ({ o, i, avg: agg.avg[i] })).sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99));
  order.forEach((r, k) => {
    const lines = d.lines(r.o, 30, CW - 330, 700);
    const h = Math.max(80, lines.length * 42 + 30);
    d.ensure(h + 16);
    d.round(M, d.y, CW, h, 20, d.v('--c-surface-2'));
    d.ctx.beginPath();
    d.ctx.arc(M + 50, d.y + h / 2, 28, 0, Math.PI * 2);
    d.ctx.fillStyle = k === 0 ? d.v('--c-primary') : series(d, r.i);
    d.ctx.fill();
    d.font(30, 700, true);
    d.ctx.fillStyle = d.v('--c-on-primary');
    d.ctx.textAlign = 'center';
    d.ctx.fillText(String(k + 1), M + 50, d.y + h / 2 + 11);
    d.ctx.textAlign = 'right';
    d.font(26);
    d.ctx.fillStyle = d.v('--c-text-muted');
    d.ctx.fillText(r.avg == null ? '—' : t.pdf.avgRank(r.avg.toFixed(1)), W - M - 24, d.y + h / 2 + 9);
    d.ctx.textAlign = 'left';
    const y0 = d.y;
    d.y = y0 + (h - lines.length * 42) / 2 - 4;
    d.text(r.o, { size: 30, weight: 700, x: M + 100, maxW: CW - 330, lh: 42 });
    d.y = y0 + h + 16;
  });
  d.text(t.pdf.nPeople(agg.n), { size: 26, color: d.v('--c-text-muted') });
}

function quadrant(d: Doc, act: ActivityInfo, agg: QuadAgg) {
  const cfg = act.config as QuadrantConfig;
  const S = 780;
  d.ensure(S + 160);
  const x0 = M + (CW - S) / 2 + 20;
  const y0 = d.y + 20;
  const c = d.ctx;
  d.round(x0, y0, S, S, 16, d.v('--c-board'), d.v('--c-border'));
  c.strokeStyle = d.v('--c-board-line');
  c.lineWidth = 3;
  c.setLineDash([14, 10]);
  c.beginPath();
  c.moveTo(x0 + S / 2, y0);
  c.lineTo(x0 + S / 2, y0 + S);
  c.moveTo(x0, y0 + S / 2);
  c.lineTo(x0 + S, y0 + S / 2);
  c.stroke();
  c.setLineDash([]);
  c.globalAlpha = 0.5;
  c.fillStyle = d.v('--c-primary');
  for (const [px, py] of agg.pts) {
    c.beginPath();
    c.arc(x0 + px * S, y0 + (1 - py) * S, 13, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  if (agg.mean) {
    const mx = x0 + agg.mean[0] * S;
    const my = y0 + (1 - agg.mean[1]) * S;
    c.beginPath();
    c.arc(mx, my, 22, 0, Math.PI * 2);
    c.fillStyle = d.v('--c-highlight');
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = d.v('--c-text');
    c.stroke();
    d.font(24, 700);
    c.fillStyle = d.v('--c-text');
    c.fillText(t.pdf.mean, mx + 30, my + 8);
  }
  d.font(22);
  c.fillStyle = d.v('--c-text-muted');
  c.fillText(cfg.xMin, x0, y0 + S + 34);
  c.textAlign = 'right';
  c.fillText(cfg.xMax, x0 + S, y0 + S + 34);
  c.textAlign = 'center';
  d.font(26, 700);
  c.fillStyle = d.v('--c-text');
  c.fillText(`${cfg.xLabel} →`, x0 + S / 2, y0 + S + 40);
  c.save();
  c.translate(x0 - 30, y0 + S / 2);
  c.rotate(-Math.PI / 2);
  c.fillText(`${cfg.yLabel} →`, 0, 0);
  d.font(22);
  c.fillStyle = d.v('--c-text-muted');
  c.textAlign = 'left';
  c.fillText(cfg.yMin, -S / 2, 0);
  c.textAlign = 'right';
  c.fillText(cfg.yMax, S / 2, 0);
  c.restore();
  c.textAlign = 'left';
  d.y = y0 + S + 80;
  d.text(t.pdf.nPeople(agg.n), { size: 26, color: d.v('--c-text-muted') });
}

function wordcloud(d: Doc, agg: WordAgg) {
  const words = agg.words.filter((w) => !w.hidden);
  if (!words.length) return empty(d);
  const c = d.ctx;
  const measure = (s: string, fs: number) => {
    d.font(fs, 700, true);
    return c.measureText(s).width;
  };
  const BH = 720;
  const lay = layoutCloud(words, measure, CW / BH);
  d.ensure(BH + 40);
  d.round(M, d.y, CW, BH, 20, d.v('--c-board'), d.v('--c-border'));
  const pad = 30;
  const k = Math.min((CW - pad * 2) / lay.box.w, (BH - pad * 2) / lay.box.h);
  const cx = M + CW / 2;
  const cy = d.y + BH / 2;
  const bx = lay.box.x + lay.box.w / 2;
  const by = lay.box.y + lay.box.h / 2;
  const maxN = Math.max(1, ...words.map((w) => w.n));
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const it of lay.items) {
    d.font(it.fs * k, 700, true);
    c.fillStyle = it.n === maxN && maxN > 1 ? d.v('--c-primary') : series(d, 1 + hashIndex(it.w, 5));
    c.fillText(it.w, cx + (it.x - bx) * k, cy + (it.y - by) * k);
  }
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  d.y += BH + 40;
  // 詞頻表：三欄
  const top = [...words].sort((a, b) => b.n - a.n);
  d.text(t.pdf.wordTable(agg.people), { size: 28, weight: 700, display: true });
  d.y += 6;
  const colW = CW / 3;
  for (let i = 0; i < top.length; i += 3) {
    d.ensure(44);
    for (let j = 0; j < 3 && i + j < top.length; j++) {
      const w = top[i + j]!;
      const x = M + j * colW;
      d.font(26);
      c.fillStyle = d.v('--c-text');
      let label = w.w;
      while (c.measureText(label).width > colW - 110 && label.length > 1) label = label.slice(0, -2) + '…';
      c.fillText(label, x, d.y + 28);
      c.textAlign = 'right';
      c.fillStyle = d.v('--c-text-muted');
      c.fillText(t.pdf.nPeople(w.n), x + colW - 24, d.y + 28);
      c.textAlign = 'left';
    }
    d.y += 44;
  }
}

/** 作品牆：縮圖三欄，下面寫說明、作者與星星（依星星多到少） */
async function gallery(d: Doc, items: TextItem[]) {
  const list = items
    .filter((x) => !x.hidden && (x.thumb || x.url))
    .sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || a.at - b.at);
  if (!list.length) return empty(d);
  const cols = 3;
  const gap = 28;
  const w = (CW - gap * (cols - 1)) / cols;
  const ih = Math.round((w * 3) / 4);
  const imgs = await Promise.all(list.map((x) => (x.thumb ? loadImg(x.thumb) : Promise.resolve(null))));
  const c = d.ctx;
  for (let i = 0; i < list.length; i += cols) {
    const row = list.slice(i, i + cols);
    const texts = row.map((it) => d.lines(it.text, 22, w - 8).slice(0, 2));
    const h =
      ih +
      16 +
      Math.max(...texts.map((x) => x.length)) * 32 +
      36 +
      (row.some((x) => x.url && x.thumb) ? 32 : 0);
    d.ensure(h + gap);
    row.forEach((it, j) => {
      const x = M + j * (w + gap);
      const img = imgs[i + j];
      d.round(x, d.y, w, ih, 14, d.v('--c-surface-2'));
      if (img) {
        // 裁成 4:3 填滿
        const k = Math.max(w / img.width, ih / img.height);
        const sw = w / k;
        const sh = ih / k;
        d.ctx.save();
        d.ctx.beginPath();
        d.ctx.roundRect(x, d.y, w, ih, 14);
        d.ctx.clip();
        d.ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, d.y, w, ih);
        d.ctx.restore();
      } else if (it.url) {
        // 只有連結的作品：格子裡寫網域
        d.round(x, d.y, w, ih, 14, d.v('--c-primary-soft'));
        d.font(24, 700);
        c.fillStyle = d.v('--c-on-primary-soft');
        c.textAlign = 'center';
        c.fillText('🔗 ' + hostOf(it.url), x + w / 2, d.y + ih / 2 + 8, w - 24);
        c.textAlign = 'left';
      }
      let y = d.y + ih + 16;
      d.font(22, 700);
      c.fillStyle = d.v('--c-text');
      for (const l of texts[j]!) {
        c.fillText(l, x, y + 22);
        y += 32;
      }
      d.font(20);
      c.fillStyle = d.v('--c-text-muted');
      const meta = [it.name, it.votes ? `★ ${(it.stars ?? 0).toFixed(1)}（${it.votes}）` : ''].filter(
        Boolean,
      );
      c.fillText(meta.join(' · '), x, y + 22, w);
      if (it.url && it.thumb) c.fillText('🔗 ' + it.url, x, y + 54, w);
    });
    d.y += h + gap;
  }
}

function textItems(d: Doc, act: ActivityInfo, items: TextItem[]) {
  const qa = act.type === 'qa';
  const list = items
    .filter((x) => !x.hidden)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (qa && a.likes !== b.likes) return b.likes - a.likes;
      return a.at - b.at;
    });
  if (!list.length) return empty(d);
  const pad = 28;
  for (const it of list) {
    const lines = d.lines(it.text, 30, CW - pad * 2);
    const prompt = it.prompt && !qa ? d.lines(it.prompt, 22, CW - pad * 2) : [];
    const meta = [
      it.name,
      it.likes ? `♥ ${it.likes}` : '',
      it.pinned ? t.pdf.pinned : '',
      qa && it.answered ? t.pdf.answered : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const h = pad * 2 + prompt.length * 32 + lines.length * 44 + (meta ? 40 : 0);
    if (h > BOTTOM - TOP) {
      // 特別長的就直接一行一行往下寫
      d.text(it.text, { size: 30 });
      d.y += 20;
      continue;
    }
    d.ensure(h + 18);
    d.round(M, d.y, CW, h, 20, it.pinned ? d.v('--c-note-soft') : d.v('--c-surface'), d.v('--c-border'));
    let y = d.y + pad;
    d.font(22);
    d.ctx.fillStyle = d.v('--c-text-muted');
    for (const l of prompt) {
      d.ctx.fillText(l, M + pad, y + 22);
      y += 32;
    }
    d.font(30);
    d.ctx.fillStyle = d.v('--c-text');
    for (const l of lines) {
      d.ctx.fillText(l, M + pad, y + 31);
      y += 44;
    }
    if (meta) {
      d.font(22);
      d.ctx.fillStyle = d.v('--c-text-muted');
      d.ctx.fillText(meta, M + pad, y + 30);
    }
    d.y += h + 18;
  }
}

async function board(d: Doc, act: ActivityInfo, items: BoardObj[], sid: string) {
  const cfg = act.config as BoardConfig;
  const objs = items.filter((o) => !o.hidden);
  for (let k = 0; k < cfg.frames.length; k++) {
    const f = cfg.frames[k]!;
    const src = await boardDataUrl(
      objs.filter((o) => o.frame === f.id),
      f,
      sid,
    );
    const img = await loadImg(src);
    if (!img) continue;
    const h = (CW * img.naturalHeight) / img.naturalWidth;
    d.ensure(h + 60);
    if (cfg.frames.length > 1) d.text(t.report.page(k + 1), { size: 24, color: d.v('--c-text-muted') });
    d.ctx.save();
    d.ctx.beginPath();
    d.ctx.roundRect(M, d.y, CW, h, 16);
    d.ctx.clip();
    d.ctx.drawImage(img, M, d.y, CW, h);
    d.ctx.restore();
    d.round(M, d.y, CW, h, 16, 'transparent', d.v('--c-border'));
    d.y += h + 30;
  }
  const notes = objs.filter((o) => o.kind === 'note' && o.text).length;
  d.text(t.pdf.notes(notes), { size: 26, color: d.v('--c-text-muted') });
}

function empty(d: Doc) {
  d.text(t.report.empty, { size: 28, color: d.v('--c-text-muted') });
}

/* ---------- 封面與整份 ---------- */

async function cover(d: Doc, rep: Report) {
  const logo = await loadImg(mascot);
  d.page();
  const c = d.ctx;
  if (logo) c.drawImage(logo, M, d.y, 96, 96);
  d.font(56, 700, true);
  c.fillStyle = d.v('--c-text');
  c.fillText(t.brand, M + 116, d.y + 66);
  const bw = c.measureText(t.brand).width;
  d.font(24, 700);
  c.fillStyle = d.v('--c-text-muted');
  c.fillText(t.brandEn.toUpperCase(), M + 116 + bw + 16, d.y + 64);
  d.y += 150;
  d.text(t.report.title, { size: 30, color: d.v('--c-primary'), weight: 700 });
  d.y += 4;
  d.text(rep.title, { size: 64, weight: 700, display: true, lh: 84 });
  d.y += 10;
  d.text(
    `${date(rep.createdAt)} · ${rep.participants} ${t.report.participants} · ${t.report.generated} ${date(Date.now())}`,
    { size: 26, color: d.v('--c-text-muted') },
  );
  d.y += 30;
  c.strokeStyle = d.v('--c-border');
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(M, d.y);
  c.lineTo(W - M, d.y);
  c.stroke();
  d.y += 40;
  d.text(t.pdf.contents, { size: 34, weight: 700, display: true });
  d.y += 8;
  rep.activities.forEach((a, i) => {
    const act = a.info as unknown as ActivityInfo;
    const head = activityHeadline(act) || t.type[act.type];
    const lines = d.lines(head, 28, CW - 330);
    d.ensure(lines.length * 40 + 24);
    const y0 = d.y;
    c.beginPath();
    c.arc(M + 14, y0 + 20, 10, 0, Math.PI * 2);
    c.fillStyle = d.v(`--c-type-${act.type}`);
    c.fill();
    d.font(24, 700);
    c.fillStyle = d.v('--c-text-muted');
    c.fillText(`${i + 1}. ${t.type[act.type]}`, M + 38, y0 + 29);
    d.text(head, { size: 28, x: M + 220, maxW: CW - 330, lh: 40 });
    d.font(24);
    c.fillStyle = d.v('--c-text-muted');
    c.textAlign = 'right';
    c.fillText(`${act.count} ${t.stage.responses}`, W - M, y0 + 29);
    c.textAlign = 'left';
    d.y += 14;
  });
  if (!rep.activities.length) empty(d);
}

/** 成果摘要（給主辦單位）：人數、時數、證明、回饋量表平均、文字回饋精選 */
function summary(d: Doc, rep: Report) {
  const acts = rep.activities.map((a) => ({ act: a.info as unknown as ActivityInfo, view: a.view }));
  const real = acts.filter((a) => a.act.type !== 'segment');
  const scales = real.filter((a) => a.act.type === 'scale' && a.view.agg);
  const texts = real
    .filter((a) => a.act.type === 'opentext')
    .flatMap((a) => ((a.view.items ?? []) as TextItem[]).filter((x) => !x.hidden))
    .sort((a, b) => b.likes - a.likes || b.text.length - a.text.length);
  if (!rep.participants && !real.length) return;
  d.page();
  const c = d.ctx;
  d.text(t.pdf.summary, { size: 44, weight: 700, display: true });
  d.y += 16;
  const ok = rep.certs?.filter((x) => x.ok).length ?? 0;
  const tiles: [string, string][] = [
    [t.pdf.sumPeople, String(rep.participants)],
    [t.pdf.sumActs, String(real.length)],
    [t.pdf.sumResp, String(real.reduce((n, a) => n + a.act.count, 0))],
  ];
  if (rep.cert) {
    tiles.push([t.pdf.sumHours, String(rep.cert.hours)]);
    tiles.push([t.pdf.sumCerts, String(ok)]);
  }
  const tw = (CW - (tiles.length - 1) * 20) / tiles.length;
  tiles.forEach(([label, val], i) => {
    const x = M + i * (tw + 20);
    d.round(x, d.y, tw, 150, 18, d.v('--c-surface-2'));
    d.font(64, 700, true);
    c.fillStyle = d.v('--c-text');
    c.fillText(val, x + 24, d.y + 82);
    d.font(24);
    c.fillStyle = d.v('--c-text-muted');
    c.fillText(label, x + 24, d.y + 124, tw - 40);
  });
  d.y += 190;
  if (rep.cert?.org || rep.cert?.date) {
    d.text([rep.cert.org, rep.cert.date].filter(Boolean).join(' · '), {
      size: 26,
      color: d.v('--c-text-muted'),
    });
    d.y += 20;
  }
  if (scales.length) {
    d.text(t.pdf.sumScale, { size: 32, weight: 700, display: true });
    d.y += 6;
    for (const a of scales) {
      const cfg = a.act.config as ScaleConfig;
      const agg = a.view.agg as ScaleAgg;
      d.text(cfg.question || activityHeadline(a.act), { size: 26, weight: 700 });
      cfg.items.forEach((item, i) => {
        const it = agg.items[i];
        d.ensure(52);
        const y = d.y;
        d.font(24);
        c.fillStyle = d.v('--c-text');
        c.fillText(item, M + 20, y + 30, 420);
        const bx = M + 460;
        const bw = CW - 460 - 220;
        d.round(bx, y + 10, bw, 24, 12, d.v('--c-surface-2'));
        if (it?.avg != null) d.round(bx, y + 10, (bw * it.avg) / cfg.max, 24, 12, d.v('--c-primary'));
        d.font(24, 700);
        c.fillStyle = d.v('--c-text');
        c.textAlign = 'right';
        c.fillText(
          it?.avg != null ? `${it.avg.toFixed(1)} / ${cfg.max}（${t.pdf.nPeople(it.n)}）` : '—',
          W - M,
          y + 30,
        );
        c.textAlign = 'left';
        d.y += 52;
      });
      d.y += 16;
    }
  }
  if (texts.length) {
    d.text(t.pdf.sumQuotes, { size: 32, weight: 700, display: true });
    d.y += 6;
    for (const x of texts.slice(0, 8)) {
      d.ensure(44);
      d.font(24, 700);
      c.fillStyle = d.v('--c-primary');
      c.fillText('“', M, d.y + 28);
      d.text(x.text.replace(/\s+/g, ' ').slice(0, 160), { size: 24, x: M + 30, lh: 36 });
      d.y += 10;
    }
  }
}

function activityHeader(d: Doc, act: ActivityInfo, i: number) {
  const c = d.ctx;
  c.beginPath();
  c.arc(M + 12, d.y + 18, 12, 0, Math.PI * 2);
  c.fillStyle = d.v(`--c-type-${act.type}`);
  c.fill();
  d.font(26, 700);
  c.fillStyle = d.v('--c-text-muted');
  c.fillText(
    `#${i + 1} ${t.type[act.type]} · ${t.status[act.status]} · ${act.count} ${t.stage.responses}`,
    M + 36,
    d.y + 28,
  );
  d.y += 60;
  const head = activityHeadline(act) || t.type[act.type];
  d.text(head, { size: 48, weight: 700, display: true, lh: 66 });
  const sub = act.title ? activityHeadline({ ...act, title: '' }) : '';
  if (sub) d.text(sub, { size: 30, color: d.v('--c-text-muted') });
  d.y += 30;
}

/** 等需要的字型都載入（標題用的霞鶩文楷是分片下載的） */
async function loadFonts(d: Doc, rep: Report) {
  const all = [
    rep.title,
    t.brand,
    t.footerLab,
    t.footerCopy,
    ...Object.values(t.pdf).filter((x) => typeof x === 'string'),
    ...rep.activities.flatMap((a) => [
      a.info.title,
      JSON.stringify(a.info.config),
      ...((a.view.agg as WordAgg | null)?.words?.map((w) => w.w) ?? []),
    ]),
  ].join('');
  const chars = [...new Set(all)].join('');
  try {
    await Promise.all([
      document.fonts.load(`700 40px ${d.display}`, chars),
      document.fonts.load(`400 40px ${d.body}`, chars),
      document.fonts.load(`700 40px ${d.body}`, chars),
    ]);
  } catch {
    /* 字型載入失敗就用系統字 */
  }
}

/** 產生整份報告的 PDF 檔內容 */
export async function reportPdf(rep: Report, sid: string): Promise<Uint8Array> {
  // 報告固定淺色（暖紙），深色模式下產生時暫時切過去
  const prev = prefs.forceMode;
  prefs.force('light');
  try {
    return await render(rep, sid);
  } finally {
    prefs.force(prev);
  }
}

async function render(rep: Report, sid: string): Promise<Uint8Array> {
  const d = new Doc(rep.title);
  await loadFonts(d, rep);
  await cover(d, rep);
  summary(d, rep);
  for (const [i, a] of rep.activities.entries()) {
    const act = a.info as unknown as ActivityInfo;
    // 流程說明頁沒有作答，報告不另外開一頁
    if (act.type === 'segment') continue;
    const agg = (a.view.agg ?? null) as unknown;
    d.page();
    activityHeader(d, act, i);
    if (act.type === 'board') await board(d, act, (a.view.items ?? []) as BoardObj[], sid);
    else if (act.type === 'gallery') await gallery(d, (a.view.items ?? []) as TextItem[]);
    else if (act.type === 'opentext' || act.type === 'qa')
      textItems(d, act, (a.view.items ?? []) as TextItem[]);
    else if (!agg) empty(d);
    else if (act.type === 'poll') poll(d, act, agg as PollAgg);
    else if (act.type === 'quiz') quiz(d, act, agg as QuizAgg);
    else if (act.type === 'scale') scale(d, act, agg as ScaleAgg);
    else if (act.type === 'ranking') ranking(d, act, agg as RankAgg);
    else if (act.type === 'quadrant') quadrant(d, act, agg as QuadAgg);
    else if (act.type === 'wordcloud') wordcloud(d, agg as WordAgg);
  }
  d.decorate();
  const jpgs: Uint8Array[] = [];
  for (const p of d.pages) {
    const blob = await new Promise<Blob | null>((r) => p.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) throw new Error('canvas');
    jpgs.push(new Uint8Array(await blob.arrayBuffer()));
  }
  return buildPdf(jpgs, `${rep.title} · ${t.report.title}`);
}

/** 抓報告資料、產生 PDF、下載 */
export async function downloadReportPdf(sid: string, rep?: Report) {
  const { getReport } = await import('./api');
  const r = rep ?? (await getReport(sid));
  const pdf = await reportPdf(r, sid);
  saveFile(pdf, `${r.title}-${t.report.title}.pdf`, 'application/pdf');
}
