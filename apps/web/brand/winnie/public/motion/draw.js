/* 繪圖工具：所有畫面都用 Canvas 依「時間」畫出來，同一個時間永遠畫出同一格，所以可以拖進度條、跳段落。 */
'use strict';
const C = {
  bg: '#f8f3e8',
  surface: '#fffdf7',
  s2: '#f1e9d8',
  line: '#e2d6bf',
  ink: '#26303a',
  muted: '#665f53',
  red: '#bd432c',
  redD: '#9c3420',
  redS: '#fbe3dc',
  yel: '#f2b63f',
  blue: '#2f63a3',
  green: '#4f8550',
  gold: '#d99a1e',
  pur: '#7558a8',
  teal: '#2f7a78',
  ok: '#2f7a3e',
  okS: '#e4f1df',
  white: '#ffffff',
};
const NOTES = ['#fff07a', '#ffb98a', '#b9e4a6', '#a9dcf8', '#f7b7d2', '#cdbdf0'];
const FONT = '"Guide TC","PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';

let g = null; // 目前的畫布
const FX = { full: true, cover: false }; // full 動態效果：完整／減少；cover 封面（片名下的字換成播放按鈕）

/* ---------- 時間 ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, p) => a + (b - a) * p;
const outC = (p) => 1 - Math.pow(1 - p, 3);
const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const back = (p) => (FX.full ? 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2) : outC(p));
/** t 從 a 走到 a+d 時，進度 0→1 */
const seg = (t, a, d = 0.5, e = outC) => e(clamp((t - a) / d));
/** 出現又離開：a 進場、b 離場 */
const inout = (t, a, b, d = 0.4) => seg(t, a, d) * (1 - seg(t, b, d, inOut));
/** 固定的亂數（同一個種子永遠同一個值） */
const rnd = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** 關鍵影格：[[時間, 值...], ...] */
function keys(t, ks) {
  if (t <= ks[0][0]) return ks[0].slice(1);
  for (let i = 1; i < ks.length; i++) {
    if (t < ks[i][0]) {
      const p = inOut((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]));
      return ks[i].slice(1).map((v, k) => lerp(ks[i - 1][k + 1], v, p));
    }
  }
  return ks[ks.length - 1].slice(1);
}

/* ---------- 圖片 ---------- */
const IMG = {};
const loadImages = () =>
  Promise.all(
    ['mascot', 'waiting', 'deco-pencil', 'deco-star', 'deco-tape', 'deco-clip'].map(
      (n) =>
        new Promise((ok) => {
          const i = new Image();
          i.onload = i.onerror = ok;
          i.src = `img/${n}.webp`;
          IMG[n] = i;
        }),
    ),
  );
function pic(n, cx, cy, w, rot = 0) {
  const i = IMG[n];
  if (!i || !i.naturalWidth) return;
  const h = (w * i.naturalHeight) / i.naturalWidth;
  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  g.drawImage(i, -w / 2, -h / 2, w, h);
  g.restore();
}

/* ---------- 基本形狀 ---------- */
/** 以 (x,y) 為中心縮放、旋轉、淡入 */
function at(x, y, s, fn, rot = 0, alpha = 1) {
  if (s <= 0.001 || alpha <= 0.001) return;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  fn();
  g.restore();
}
function rr(x, y, w, h, r, fill, stroke, lw = 2) {
  if (w <= 0 || h <= 0) return;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.stroke();
  }
}
/** 紙張陰影：底下一條實線像紙的厚度 */
function paper(x, y, w, h, r, fill = C.surface, edge = C.line, d = 5) {
  rr(x, y + d, w, h, r, edge);
  rr(x, y, w, h, r, fill, edge, 2);
}
function dot(x, y, r, fill) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, 7);
  g.fillStyle = fill;
  g.fill();
}
function line(pts, col, w = 4) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = g.lineJoin = 'round';
  g.stroke();
}

/* ---------- 文字 ---------- */
function setFont(size, w = 700) {
  g.font = `${w} ${size}px ${FONT}`;
}
/** 單行字；max：放不下就自動縮小 */
function T(s, x, y, size, col = C.ink, o = {}) {
  let z = size;
  setFont(z, o.w);
  if (o.max) {
    const m = g.measureText(s).width;
    if (m > o.max) setFont((z = (size * o.max) / m), o.w);
  }
  g.textAlign = o.al || 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = col;
  if (o.ls) g.letterSpacing = o.ls + 'px';
  g.fillText(s, x, y + z * 0.36);
  if (o.ls) g.letterSpacing = '0px';
  return z;
}
function wrap(s, size, max, w = 700) {
  setFont(size, w);
  const out = [];
  let cur = '';
  for (const ch of s) {
    // 標點不放在行首
    if (ch === '\n' || (g.measureText(cur + ch).width > max && !'，。？！、」：'.includes(ch))) {
      out.push(cur);
      cur = ch === '\n' ? '' : ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function Tw(s, x, y, size, max, col = C.ink, o = {}) {
  const ls = wrap(s, size, max, o.w);
  const lh = size * (o.lh || 1.35);
  ls.forEach((l, i) => T(l, x, y + i * lh, size, col, o));
  return ls.length * lh;
}
/** 打字效果 */
const typed = (s, t, a, cps = 9) => [...s].slice(0, Math.max(0, Math.floor((t - a) * cps))).join('');

/* ---------- 線條圖示（和腦洞介面同一套，24×24） ---------- */
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICON = {
  poll: 'M5 20V10M12 20V4M19 20v-7',
  wordcloud: 'M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 8.5a4.8 4.8 0 0 1-.5 9.5z',
  opentext: 'M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5',
  scale: 'M3 17h18M6 17v-3M10 17v-6M14 17v-3M18 17v-6',
  qa: circ(12, 12, 9) + 'M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1V14M12 17.2v.1',
  board: 'M4 4h16v10l-6 6H4zM14 20v-6h6',
  ranking: 'M4 6h3M4 12h6M4 18h9M15 6l3-3 3 3M18 3v18',
  quadrant: 'M12 3v18M3 12h18' + circ(16.5, 7.5, 1.6),
  quiz: 'M4 12.5l5 5L20 6.5',
  gallery:
    'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' +
    circ(8.5, 9.5, 1.6) +
    'M21 16l-5-5-8 9',
  timer: circ(12, 13, 8) + 'M12 9v4l2.5 2M9.5 2.5h5',
  users:
    circ(9, 8, 3.5) +
    'M2.5 20c.8-3.5 3.4-5 6.5-5s5.7 1.5 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.2 3.5 5',
  dice: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM9 9v.1M15 15v.1M15 9v.1M9 15v.1',
  award: circ(12, 9, 6) + 'M8.5 13.8L7 21l5-2.5 5 2.5-1.5-7.2',
  clip: 'M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8',
  present:
    'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 14.5v-9A1.5 1.5 0 0 1 4.5 4zM12 16v4M8 20h8',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  heart:
    'M12 21s-7-4.4-9-9.2C1.6 8.2 4 5 7.3 5c2 0 3.5 1.1 4.7 2.7C13.2 6.1 14.7 5 16.7 5 20 5 22.4 8.2 21 11.8 19 16.6 12 21 12 21z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  pause: 'M9 5v14M15 5v14',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  link: circ(5.5, 18.5, 2.5) + circ(18.5, 5.5, 2.5) + 'M7.5 16.5c3-1 2-6 5-8s3-1 4-1.5',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z',
};
const P2 = {};
function icon(n, cx, cy, size, col = C.ink, w = 2) {
  P2[n] ||= new Path2D(ICON[n]);
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 24, size / 24);
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(P2[n]);
  g.restore();
}

/* ---------- 介面零件 ---------- */
/** 按鈕；press：按下的時間點，會凹下去再彈回來 */
function btn(x, y, w, h, label, o = {}) {
  const { ic, kind = 'pri', t = 0, press, size = h * 0.44, off } = o;
  const p = press != null ? clamp(1 - Math.abs(t - press - 0.06) / 0.14) : 0;
  const pri = kind === 'pri';
  g.save();
  if (off) g.globalAlpha *= 0.45;
  g.translate(x + w / 2, y + h / 2 + p * 4);
  g.scale(1 - p * 0.05, 1 - p * 0.05);
  rr(-w / 2, -h / 2 + 4 - p * 3, w, h, 14, pri ? C.redD : C.line);
  rr(-w / 2, -h / 2, w, h, 14, pri ? C.red : C.surface, pri ? null : C.line, 2);
  const col = pri ? C.white : C.ink;
  setFont(size, 700);
  const tw = g.measureText(label).width;
  const iw = ic ? size * 1.45 : 0;
  const k = Math.min(1, (w - 16) / (tw + iw));
  g.scale(k, k);
  if (ic) icon(ic, -(tw + iw) / 2 + size * 0.55, 0, size * 1.15, col, 2.2);
  T(label, -(tw + iw) / 2 + iw, 0, size, col);
  g.restore();
  if (press != null) ring(x + w / 2, y + h / 2, w, h, t - press);
}
/** 按下去時向外擴散的框 */
function ring(cx, cy, w, h, dt) {
  if (dt < 0 || dt > 0.6) return;
  const p = outC(dt / 0.6);
  g.save();
  g.globalAlpha *= 1 - p;
  rr(cx - w / 2 - 22 * p, cy - h / 2 - 22 * p, w + 44 * p, h + 44 * p, 18 + 16 * p, null, C.yel, 7);
  g.restore();
}
function chip(x, y, label, ic, col, size = 22) {
  setFont(size, 700);
  const w = g.measureText(label).width + size * 2.5;
  rr(x, y, w, size * 1.75, 6, col + '26');
  icon(ic, x + size * 1.0, y + size * 0.88, size * 1.05, col, 2.4);
  T(label, x + size * 1.8, y + size * 0.88, size, col);
  return w;
}
function sticky(x, y, w, h, col, text, size, rot = 0, s = 1) {
  at(
    x,
    y,
    s,
    () => {
      g.save();
      g.shadowColor = 'rgba(60,40,10,.22)';
      g.shadowBlur = 14;
      g.shadowOffsetY = 6;
      g.fillStyle = col;
      g.fillRect(-w / 2, -h / 2, w, h);
      g.restore();
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.fillRect(-w / 2, -h / 2, w, h * 0.16);
      if (text) {
        const ls = wrap(text, size, w - 16);
        ls.forEach((l, i) =>
          T(l, 0, (i - (ls.length - 1) / 2) * size * 1.25 + h * 0.04, size, C.ink, { al: 'center' }),
        );
      }
    },
    rot,
  );
}
/** 滑鼠：[[時間, x, y, 是否按下]] */
function cursor(t, ks, z = 1) {
  if (t < ks[0][0] - 0.3) return;
  const [x, y] = keys(
    t,
    ks.map((k) => k.slice(0, 3)),
  );
  let p = 0;
  for (const k of ks) if (k[3]) p = Math.max(p, clamp(1 - Math.abs(t - k[0] - 0.06) / 0.16));
  g.save();
  g.globalAlpha *= seg(t, ks[0][0] - 0.3, 0.3);
  g.translate(x, y);
  g.scale(z * (1 - p * 0.18), z * (1 - p * 0.18));
  g.beginPath();
  [
    [0, 0],
    [0, 44],
    [11, 34],
    [19, 52],
    [28, 48],
    [20, 31],
    [34, 31],
  ].forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
  g.closePath();
  g.shadowColor = 'rgba(0,0,0,.35)';
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  g.fillStyle = C.ink;
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = C.white;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.stroke();
  g.restore();
}
/** 手指點一下 */
function tap(t, a, x, y) {
  const d = t - a;
  if (d < -0.5 || d > 0.6) return;
  const p = clamp((d + 0.5) / 0.5);
  g.save();
  g.globalAlpha *= d < 0 ? p * 0.55 : 0.55 * (1 - d / 0.6);
  dot(x + (1 - outC(p)) * 60, y + (1 - outC(p)) * 90, d < 0 ? 26 : 26 + d * 60, d < 0 ? C.ink : C.yel);
  g.restore();
}
/** QR code（內容是 https://irs.winnie.tw） */
function qr(x, y, size, reveal = 1) {
  const n = QR.length;
  const u = size / (n + 4);
  rr(x, y, size, size, size * 0.05, C.white);
  // 全部放進同一條路徑再填色，格子之間才不會有細縫
  g.beginPath();
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (QR[r][c] === '1' && (reveal >= 1 || (r + c) / (2 * n) + rnd(r * n + c) * 0.25 < reveal * 1.25))
        g.rect(x + (c + 2) * u, y + (r + 2) * u, u, u);
  g.fillStyle = '#111';
  g.fill();
}

/* ---------- 裝置 ---------- */
/** 一塊畫面：把 lw×lh 的內容放進 rect，cam=[中心x, 中心y, 看見的寬度] */
function view(r, lw, lh, cam, fn, bg = C.bg) {
  const vw = Math.min(cam ? cam[2] : lw, lw, (lh * r.w) / r.h);
  const s = r.w / vw;
  const vh = r.h / s;
  const x = clamp((cam ? cam[0] : lw / 2) - vw / 2, 0, lw - vw);
  const y = clamp((cam ? cam[1] : lh / 2) - vh / 2, 0, Math.max(0, lh - vh));
  g.save();
  g.beginPath();
  g.roundRect(r.x, r.y, r.w, r.h, r.r ?? 22);
  g.clip();
  g.fillStyle = bg;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.translate(r.x, r.y);
  g.scale(s, s);
  g.translate(-x, -y);
  fn();
  g.restore();
}
function shadowBox(r, col, pad, rad) {
  g.save();
  g.shadowColor = 'rgba(20,14,6,.35)';
  g.shadowBlur = 44;
  g.shadowOffsetY = 20;
  rr(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, rad, col);
  g.restore();
}
const CW = 1000;
const CH = 640;
/** 講師電腦（控制台） */
function laptop(r, cam, fn) {
  shadowBox(r, '#26303a', 10, 28);
  view({ ...r, r: 18 }, CW, CH, cam, fn);
}
const SW = 1000;
const SH = 562;
/** 投影大螢幕 */
function screen(r, fn) {
  shadowBox(r, '#ffffff', 9, 14);
  rr(r.x - 26, r.y - 30, r.w + 52, 24, 12, '#26303a');
  view({ ...r, r: 6 }, SW, SH, null, fn);
}
const PW = 360;
const PH = 740;
/** 學員手機：x,y 是左上角，s 是縮放 */
function phone(x, y, s, fn, rot = 0) {
  g.save();
  g.translate(x + (PW * s) / 2, y + (PH * s) / 2);
  g.rotate(rot);
  g.scale(s, s);
  g.translate(-PW / 2, -PH / 2);
  shadowBox({ x: 0, y: 0, w: PW, h: PH }, '#1f1a16', 12, 54);
  g.beginPath();
  g.roundRect(0, 0, PW, PH, 42);
  g.clip();
  g.fillStyle = C.bg;
  g.fillRect(0, 0, PW, PH);
  fn();
  g.restore();
}

/** https://irs.winnie.tw 的 QR code */
const QR = [
  '1111111010011110001111111',
  '1000001001100100101000001',
  '1011101000101111101011101',
  '1011101000001111101011101',
  '1011101001010110101011101',
  '1000001000101110101000001',
  '1111111010101010101111111',
  '0000000010110111100000000',
  '1101101001110010101000001',
  '0101000101001001010111110',
  '0011101110110001011111001',
  '1001000011111001010011111',
  '1100111101011000101100001',
  '1011110011000101110010010',
  '1111101110111011001011111',
  '1000100110110000110101101',
  '1001011001000010111110110',
  '0000000011011100100010110',
  '1111111000110000101010001',
  '1000001000101011100010011',
  '1011101011101111111110011',
  '1011101010000011001000011',
  '1011101001101010010011111',
  '1000001011000011000110111',
  '1111111011000110110001001',
];
