/** 白板每頁匯出 PNG（在瀏覽器端畫，不經過伺服器）。 */
import { BOARD_H, BOARD_W, bgRegions, type BoardObj } from '@irs/shared';
import { noteFont } from './geom';

const css = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxW && line) {
        lines.push(line);
        line = ch;
      } else line += ch;
    }
    lines.push(line);
  }
  return lines;
}

export async function exportPng(objs: BoardObj[], bg: string, filename: string) {
  const scale = 2;
  const c = document.createElement('canvas');
  c.width = BOARD_W * scale;
  c.height = BOARD_H * scale;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  const font = getComputedStyle(document.body).fontFamily;
  ctx.fillStyle = css('--c-board', '#fbfbf8');
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  ctx.strokeStyle = css('--c-board-line', '#e3e6ea');
  ctx.lineWidth = 2;
  if (bg === 'grid') {
    ctx.lineWidth = 1;
    for (let x = 50; x < BOARD_W; x += 50) ctx.strokeRect(x, 0, 0, BOARD_H);
    for (let y = 50; y < BOARD_H; y += 50) ctx.strokeRect(0, y, BOARD_W, 0);
  } else if (bg !== 'blank') {
    for (const r of bgRegions(bg)) {
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      if (r.label) {
        ctx.fillStyle = css('--c-board-label', '#8a94a0');
        ctx.font = `700 28px ${font}`;
        ctx.fillText(r.label, r.x + 20, r.y + 40);
      }
    }
  }
  for (const o of [...objs].sort((a, b) => a.z - b.z)) {
    ctx.save();
    ctx.translate(o.x, o.y);
    const ink = o.color ?? css('--c-ink', '#1d1d1d');
    if (o.kind === 'note') {
      ctx.shadowColor = 'rgba(0,0,0,0.18)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = o.color ?? '#fff176';
      ctx.fillRect(0, 0, o.w, o.h);
      ctx.shadowColor = 'transparent';
      const fs = noteFont(o.text ?? '', o.w);
      ctx.fillStyle = css('--c-ink', '#1d1d1d');
      ctx.font = `600 ${fs}px ${font}`;
      const lines = wrap(ctx, o.text ?? '', o.w - 20);
      const lh = fs * 1.3;
      const top = Math.max(10, (o.h - lines.length * lh) / 2);
      lines.forEach((l, i) => ctx.fillText(l, 10, top + fs + i * lh, o.w - 20));
      if (o.name) {
        ctx.font = `400 13px ${font}`;
        ctx.globalAlpha = 0.6;
        ctx.fillText(o.name, 10, o.h - 8, o.w - 20);
      }
    } else if (o.kind === 'text') {
      ctx.fillStyle = ink;
      ctx.font = `600 32px ${font}`;
      wrap(ctx, o.text ?? '', o.w).forEach((l, i) => ctx.fillText(l, 0, 34 + i * 42));
    } else {
      ctx.strokeStyle = ink;
      ctx.lineWidth = o.sw ?? 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (o.tool === 'hl') ctx.globalAlpha = 0.35;
      const p = o.points;
      if (p && p.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(p[0]!, p[1]!);
        for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
        ctx.stroke();
        if (o.shape === 'arrow' && p.length >= 4) {
          const [x1, y1, x2, y2] = [p[p.length - 4]!, p[p.length - 3]!, p[p.length - 2]!, p[p.length - 1]!];
          const a = Math.atan2(y2 - y1, x2 - x1);
          const L = 10 + (o.sw ?? 4) * 3;
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45));
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45));
          ctx.stroke();
        }
      } else if (o.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(
          o.w / 2,
          o.h / 2,
          Math.max(1, o.w / 2 - ctx.lineWidth / 2),
          Math.max(1, o.h / 2 - ctx.lineWidth / 2),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      } else if (o.shape === 'rect') {
        const i = ctx.lineWidth / 2;
        ctx.strokeRect(i, i, o.w - i * 2, o.h - i * 2);
      }
    }
    ctx.restore();
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
