/* 主影片：九段。每段有 dur（秒）、bg（底色）、cap（字幕：[秒, 標題, 說明]）、sfx（音效：[秒, 名稱]）、draw(t)。 */
'use strict';
let P = false; // 直式版面
let W = 1600;
let H = 900;
const pick = (l, p) => (P ? p : l);
const DARK = C.ink;

/* 版面位置：橫式、直式各一組 */
const R = {
  solo: () => pick({ x: 270, y: 206, w: 1060, h: 652 }, { x: 26, y: 268, w: 848, h: 1040 }),
  main: () => pick({ x: 70, y: 222, w: 1040, h: 585 }, { x: 40, y: 282, w: 820, h: 461 }),
  mainPC: () => pick({ x: 60, y: 212, w: 1060, h: 620 }, { x: 26, y: 268, w: 848, h: 486 }),
};
const mix = (a, b, p) => ({
  x: lerp(a.x, b.x, p),
  y: lerp(a.y, b.y, p),
  w: lerp(a.w, b.w, p),
  h: lerp(a.h, b.h, p),
});
/** 學員手機，p：從下面升上來的進度 */
function phoneAt(p, fn, o = {}) {
  const s = pick(0.88, 1.12);
  const x = pick(1200, (900 - PW * 1.12) / 2) + (o.dx || 0);
  const y = pick(196, 792) + (1 - p) * pick(760, 640);
  if (p > 0.002) phone(x, y, s, fn, (1 - p) * 0.12);
}

/** 字幕：標題逐字跳上來，說明淡入 */
function caption(sc, t) {
  let i = sc.cap.length - 1;
  while (i > 0 && t < sc.cap[i][0]) i--;
  const [a, title, sub] = sc.cap[i];
  const nxt = sc.cap[i + 1]?.[0] ?? 1e9;
  const out = 1 - seg(t, nxt - 0.22, 0.22, inOut);
  const col = sc.fg || C.white;
  const x = pick(70, 44);
  const size = pick(62, 66);
  g.save();
  g.globalAlpha *= out;
  setFont(size, 900);
  const total = g.measureText(title).width;
  const k = Math.min(1, pick(1460, 812) / total);
  let cx = x;
  [...title].forEach((ch, j) => {
    setFont(size * k, 900);
    const w = g.measureText(ch).width;
    const p = seg(t, a + 0.05 + j * 0.03, 0.42, back);
    at(
      cx + w / 2,
      pick(82, 92) + (1 - p) * 46,
      1,
      () => T(ch, 0, 0, size * k, col, { al: 'center', w: 900 }),
      0,
      clamp(p * 1.4),
    );
    cx += w;
  });
  g.globalAlpha *= seg(t, a + 0.35, 0.4);
  Tw(sub, x, pick(156, 172), pick(33, 37), pick(1460, 812), col, { w: 700, lh: 1.32 });
  g.restore();
}
/** 背景：慢慢飄的紙片，讓色塊不死板 */
function backdrop(sc, t, seed) {
  g.fillStyle = sc.bg;
  g.fillRect(0, 0, W, H);
  const n = pick(9, 7);
  for (let i = 0; i < n; i++) {
    const s = 90 + rnd(seed + i) * 150;
    const x = rnd(seed + i * 3) * W + (FX.full ? Math.sin(t * 0.35 + i) * 26 : 0);
    const y = rnd(seed + i * 5) * H + (FX.full ? Math.cos(t * 0.3 + i * 2) * 26 : 0);
    at(
      x,
      y,
      1,
      () => rr(-s / 2, -s / 2, s, s, 8, 'rgba(255,255,255,.075)'),
      rnd(i + seed) * 3 + (FX.full ? t * 0.03 : 0),
    );
  }
}

const agenda0 = [
  { n: '小組討論', ic: 'opentext', col: '#4f8550', st: '草稿' },
  { n: '便利貼白板', ic: 'board', col: '#c4472f', st: '草稿' },
];
const pollItem = (st, a) => ({ n: '今天最想學會哪一招？', ic: 'poll', col: '#3f78b0', st, a });

const FILM = [
  {
    id: 'open',
    name: '開場',
    dur: 7,
    bg: C.yel,
    fg: DARK,
    poster: 5.6,
    cap: null,
    sfx: [
      [0.9, 'pop'],
      [1.5, 'whoosh'],
      [2.6, 'chord'],
    ],
    draw(t) {
      const cx = W / 2;
      const cy = H * pick(0.42, 0.38);
      // 一個點子掉下來 → 變成很多便利貼
      const drop = seg(t, 0, 0.8, (p) => p * p);
      if (t < 1.6) {
        at(
          cx,
          lerp(-60, cy, drop),
          1 + 5 * seg(t, 1.35, 0.25, inOut),
          () => {
            dot(0, 0, 26, C.white);
            dot(0, 0, 15, C.red);
          },
          0,
          1 - seg(t, 1.5, 0.1),
        );
        if (t > 0.8)
          for (let k = 0; k < 2; k++) {
            const q = clamp((t - 0.8 - k * 0.2) / 0.8);
            g.globalAlpha = 1 - q;
            g.beginPath();
            g.arc(cx, cy, 30 + q * 220, 0, 7);
            g.strokeStyle = C.white;
            g.lineWidth = 10 * (1 - q) + 1;
            g.stroke();
            g.globalAlpha = 1;
          }
      }
      const words = [
        '我有想法',
        '投票',
        '提問',
        '好點子',
        '文字雲',
        '分組',
        '試試看',
        '白板',
        '計時',
        '回饋',
        '排序',
        '我也是',
        '抽籤',
        '測驗',
      ];
      words.forEach((w, i) => {
        const p = seg(t, 1.45 + i * 0.035, 0.9);
        if (p <= 0) return;
        const an = (i / words.length) * Math.PI * 2 + t * (FX.full ? 0.07 : 0);
        const rx = pick(640, 350);
        const ry = pick(388, 560);
        const s = pick(142, 150);
        const x = cx + Math.cos(an) * rx * p;
        const y = H * 0.5 + Math.sin(an) * ry * p;
        sticky(x, y, s, s, NOTES[i % 6], w, 31, (rnd(i) - 0.5) * 0.5 + (1 - p) * 4, 0.3 + 0.7 * p);
      });
      const m = seg(t, 2.2, 0.6, back);
      at(cx, cy - pick(40, 60), m, () => pic('mascot', 0, 0, pick(330, 360)));
      [...'腦洞'].forEach((c, i) => {
        const p = seg(t, 2.6 + i * 0.14, 0.5, back);
        at(cx + (i - 0.5) * 156, cy + pick(218, 230), p, () =>
          T(c, 0, 0, 150, C.ink, { al: 'center', w: 900 }),
        );
      });
      at(cx, cy + pick(342, 360), (FX.cover ? 0 : pick(1, 0.8)) * seg(t, 3.3, 0.5, back), () => {
        rr(-300, -38, 600, 76, 38, C.ink);
        T('兩分多鐘，看懂怎麼用', 0, 0, 42, C.yel, { al: 'center', w: 900 });
      });
    },
  },
  {
    id: 'create',
    name: '建立場次',
    dur: 13,
    bg: '#2f63a3',
    poster: 7.6,
    cap: [
      [0, '先登入', '按「用 Google 登入」。Email 要先加進白名單。'],
      [2.5, '開一個場次', '取個名字，選學員要匿名還是實名。'],
      [6, '挑一個範本，按「建立」', '也可以從空白議程開始，之後都能改。'],
      [8.9, '場次開好了', '這組加入碼，就是學員進來的門牌。'],
    ],
    sfx: [
      [1.8, 'click'],
      [3, 'type'],
      [5.3, 'click'],
      [6.9, 'click'],
      [8.3, 'click'],
      [8.8, 'chord'],
    ],
    draw(t) {
      laptop(R.solo(), [500, 306, 1000], () => {
        const f = seg(t, 2.1, 0.55, inOut);
        const e = seg(t, 8.6, 0.5, inOut);
        // 登入
        at(500, 320 - f * 700, 1, () => {
          pic('mascot', 0, -170, 150);
          paper(-250, -76, 500, 250, 22);
          T('講師登入', 0, -22, 42, C.ink, { al: 'center', w: 900 });
          btn(-210, 42, 420, 84, '用 Google 登入', { kind: 'sec', t, press: 1.8, size: 33 });
        });
        // 建立表單
        at(0, (1 - f) * 700 - e * 700, 1, () => {
          T('建立場次', 250, 62, 38, C.ink, { w: 900 });
          T('場次名稱', 250, 114, 23);
          rr(250, 134, 500, 58, 12, C.white, t > 2.8 && t < 5 ? C.red : C.line, 3);
          const s = typed(TITLE, t, 3, 5);
          T(s, 268, 163, 28);
          if (t < 5 && t % 0.8 < 0.45) {
            setFont(28);
            const w = g.measureText(s).width;
            rr(272 + w, 147, 3, 32, 1, C.ink);
          }
          T('學員身分', 250, 224, 23);
          const nm = t > 5.3;
          btn(250, 244, 236, 54, '匿名（給代號）', { kind: nm ? 'sec' : 'pri', size: 25 });
          btn(502, 244, 248, 54, '實名（填姓名）', { kind: nm ? 'pri' : 'sec', t, press: 5.3, size: 25 });
          T('從範本開始', 250, 332, 23);
          ['空白議程', '研習開場（破冰）', '工作坊討論'].forEach((n, i) => {
            const y = 350 + i * 58;
            const on = t > 6.9 && i === 1;
            paper(250, y, 500, 52, 12, on ? C.redS : C.surface, on ? C.red : C.line, 3);
            T(n, 270, y + 26, 25, on ? C.redD : C.ink);
            if (i === 1) ring(500, y + 26, 500, 52, t - 6.9);
            [
              ['opentext', 'wordcloud', 'poll'],
              ['board', 'board', 'ranking'],
            ][i - 1]?.forEach((k, j) => icon(k, 630 + j * 38, y + 26, 25, C.muted));
          });
          btn(250, 532, 180, 60, '建立', { t, press: 8.3, size: 30 });
        });
        // 完成
        if (e > 0)
          at(500, 320 + (1 - e) * 700, 1, () => {
            pic('waiting', 0, -110, 250);
            at(0, 128, seg(t, 9, 0.5, back), () => {
              paper(-230, -72, 460, 150, 22);
              T('加入碼', 0, -34, 26, C.muted, { al: 'center' });
              [...CODE].forEach((c, i) =>
                at((i - 2.5) * 62, 26, seg(t, 9.2 + i * 0.09, 0.4, back), () =>
                  T(c, 0, 0, 66, C.redD, { al: 'center', w: 900 }),
                ),
              );
            });
          });
        confetti(t, 9, 500, 260);
        if (t < 8.8)
          cursor(
            t,
            [
              [0.9, 700, 560],
              [1.7, 570, 400],
              [1.8, 570, 400, 1],
              [2.9, 620, 172],
              [4.7, 620, 172],
              [5.2, 640, 276],
              [5.3, 640, 276, 1],
              [6.8, 560, 436],
              [6.9, 560, 436, 1],
              [8.2, 360, 560],
              [8.3, 360, 560, 1],
              [8.8, 380, 575],
            ],
            1.05,
          );
      });
    },
  },
  {
    id: 'plan',
    name: '安排活動',
    dur: 13,
    bg: C.red,
    poster: 3.3,
    cap: [
      [0, '按「新增活動」', '九種活動，挑一個今天要用的。'],
      [4.1, '打題目和選項', '在右邊改，改好按「儲存」。'],
      [9.1, '先排好，不怕被看到', '還是「草稿」的活動，學員看不到。'],
    ],
    sfx: [
      [1.6, 'click'],
      [1.9, 'pop'],
      [3.6, 'click'],
      [4.9, 'type'],
      [6.6, 'pop'],
      [6.9, 'pop'],
      [7.2, 'pop'],
      [7.5, 'pop'],
      [8.6, 'click'],
      [9.6, 'pop'],
      [10, 'pop'],
    ],
    draw(t) {
      const cam = P
        ? keys(t, [
            [0, 240, 320, 1000],
            [1.6, 240, 320, 1000],
            [2.1, 500, 320, 1000],
            [3.7, 500, 320, 1000],
            [4.6, 740, 320, 1000],
            [8.8, 740, 320, 1000],
            [9.5, 240, 320, 1000],
          ])
        : keys(t, [
            [0, 500, 300, 1000],
            [3.9, 500, 300, 1000],
            [4.8, 730, 360, 760],
            [8.7, 730, 360, 760],
            [9.4, 300, 300, 760],
            [12, 300, 300, 760],
          ]);
      const has = t > 3.8;
      const ag = has ? [pollItem('草稿', 3.9)] : [];
      if (t > 9.5) ag.push({ ...agenda0[0], a: 9.6 }, { ...agenda0[1], a: 10 });
      laptop(R.solo(), cam, () => {
        consoleUI(t, {
          agenda: ag,
          sel: has ? 0 : -1,
          press: { add: 1.6 },
          center() {
            if (!has) {
              paper(272, 160, 436, 300, 18);
              pic('mascot', 490, 270, 130);
              T('議程是空的，新增第一個活動吧', 490, 380, 25, C.muted, { al: 'center', max: 400 });
              return;
            }
            const q = typed('今天最想學會哪一招？', t, 4.9, 7);
            chip(272, 160, '草稿', 'poll', '#665f53', 18);
            T(q || '投票', 272, 222, 34, C.ink, { w: 900, max: 430 });
            btn(272, 254, 206, 56, '開放並投影', { ic: 'present', size: 25 });
            paper(272, 332, 436, 290, 18);
            POLL.forEach(([n, , c], i) => {
              const p = seg(t, 6.6 + i * 0.3, 0.4, back);
              at(490, 372 + i * 64, p, () => {
                T(n, -196, -8, 23);
                rr(-196, 8, 392, 20, 10, C.s2);
                rr(-196, 8, 20, 20, 10, c);
              });
            });
          },
          right:
            has &&
            (() => {
              icon('poll', 764, 186, 30, '#3f78b0', 2.4);
              T('投票', 786, 186, 27, C.ink, { w: 900 });
              btn(886, 164, 84, 44, '儲存', { t, press: 8.6, size: 22 });
              T('題目', 750, 236, 21, C.muted);
              rr(748, 252, 218, 74, 11, C.white, t > 4.7 && t < 6.5 ? C.red : C.line, 3);
              Tw(typed('今天最想學會哪一招？', t, 4.9, 7), 760, 288, 20, 204);
              T('選項', 750, 354, 21, C.muted);
              POLL.forEach(([n], i) =>
                at(857, 394 + i * 56, seg(t, 6.6 + i * 0.3, 0.35, back), () => {
                  rr(-109, -23, 218, 46, 11, C.white, C.line, 2);
                  T(`${i + 1}`, -92, 0, 20, C.muted);
                  T(n, -66, 0, 23);
                }),
              );
            }),
        });
        addMenu(t, 1.75, 3.7, 3.6);
        cursor(
          t,
          t < 9
            ? [
                [0.6, 420, 470],
                [1.5, 150, 218],
                [1.6, 150, 218, 1],
                [2.8, 344, 196],
                [3.5, 348, 206],
                [3.6, 348, 206, 1],
                [4.7, 880, 300],
                [6.4, 890, 310],
                [8.5, 932, 190],
                [8.6, 932, 190, 1],
                [9, 920, 220],
              ]
            : [
                [8.9, 920, 220],
                [9.9, 300, 420],
                [11, 210, 238],
                [13, 210, 238],
              ],
          1.05,
        );
        // 標出「草稿」
        const m = seg(t, 10.8, 0.5, inOut);
        if (m > 0) {
          g.save();
          g.setLineDash([300 * m, 600]);
          g.beginPath();
          g.ellipse(112, 236, 52, 18, 0, 0, 7);
          g.strokeStyle = C.red;
          g.lineWidth = 4;
          g.stroke();
          g.restore();
        }
      });
    },
  },
  {
    id: 'join',
    name: '投影與加入',
    dur: 16,
    bg: C.teal,
    poster: 6.2,
    cap: [
      [0, '按「投影」', '電腦接上投影機，大螢幕就有 QR code。'],
      [3.6, '學員掃一下就進來', '不用下載 App，也不用註冊。'],
      [8.8, '人數馬上跳', '100 人同時用也順暢。'],
      [12, '線上課？傳連結給他們', '按「分享加入連結」，貼到 LINE 或 Email。'],
    ],
    sfx: [
      [1.6, 'click'],
      [1.9, 'whoosh'],
      [4.2, 'whoosh'],
      [6, 'pop'],
      [7.9, 'click'],
      [8.9, 'pop'],
      [9.5, 'pop'],
      [10.1, 'pop'],
      [10.7, 'pop'],
      [13, 'pop'],
      [14.4, 'click'],
    ],
    draw(t) {
      const e = seg(t, 1.8, 0.8, inOut);
      const R0 = R.solo();
      const n =
        t < 8.2
          ? 0
          : cnt(
              24,
              seg(t, 8.3, 3, (x) => x),
            );
      if (e < 1)
        laptop(R0, P ? [738, 100, 1000] : [500, 300, 1000], () => {
          consoleUI(t, {
            agenda: [pollItem('草稿'), ...agenda0],
            sel: 0,
            press: { present: 1.6 },
            center() {
              paper(272, 160, 436, 260, 18);
              T('大螢幕現在顯示', 296, 194, 24);
              view({ x: 296, y: 220, w: 320, h: 180, r: 8 }, SW, SH, null, () => waitStage(0, 1));
            },
          });
          cursor(
            t,
            [
              [0.5, 760, 260],
              [1.5, 626, 46],
              [1.6, 626, 46, 1],
              [2, 640, 60],
            ],
            1.05,
          );
        });
      if (e > 0) {
        const big = R.main();
        const from = { x: R0.x + R0.w * 0.55, y: R0.y + 20, w: 40, h: 22 };
        const mid = pick({ x: 220, y: 222, w: 1160, h: 652 }, { x: 40, y: 420, w: 820, h: 461 });
        const r = mix(mix(from, mid, e), big, seg(t, 3.4, 0.7, inOut));
        screen(r, () => waitStage(n, seg(t, 2.1, 1.1)));
        // 代號泡泡飄進大螢幕
        if (t > 8.3)
          for (let i = 0; i < 14; i++) {
            const d = (t - 8.3 - i * 0.2) / 1.2;
            if (d < 0 || d > 1) continue;
            const sx = pick(1240 + rnd(i) * 200, 260 + rnd(i) * 380);
            const sy = pick(820, 1000);
            const p = inOut(d);
            at(
              lerp(sx, big.x + big.w * 0.72, p),
              lerp(sy, big.y + big.h * 0.72, p) - Math.sin(d * 3.14) * 120,
              1 - p * 0.45,
              () => {
                rr(-82, -28, 164, 56, 28, NOTES[i % 6]);
                T(PEOPLE[i], 0, 0, 29, C.ink, { al: 'center' });
              },
              0,
              Math.min(1, (1 - d) * 4),
            );
          }
      }
      phoneAt(seg(t, 3.9, 0.7), () => {
        if (t < 6) phoneScan(t - 4.4);
        else if (t < 8.2) {
          phoneJoin(t - 6, 1.9);
          tap(t, 7.9, 180, 424);
        } else if (t < 12.2) phoneWait(Math.max(1, n));
        else chatPhone(t - 12.2);
      });
      if (t > 5.75 && t < 6.25) phoneFlash(1 - Math.abs(t - 6) / 0.25);
    },
  },
  {
    id: 'play',
    name: '開始互動',
    dur: 16,
    bg: C.yel,
    fg: DARK,
    poster: 8.6,
    cap: [
      [0, '按「開放並投影」', '每個人的手機同時跳出題目。'],
      [4, '學員點選，按「送出」', '答案即時長在大螢幕上。'],
      [9.6, '時間到，按「截止」', '再按「公布結果」，大家一起看。'],
      [13.2, '接著按「下一步 ▶」', '自動換到下一個活動，照著流程走就好。'],
    ],
    sfx: [
      [1.8, 'click'],
      [2.2, 'ding'],
      [4.9, 'click'],
      [6, 'click'],
      [6.3, 'rise'],
      [10.6, 'click'],
      [12, 'click'],
      [12.2, 'chord'],
      [14.3, 'click'],
      [14.6, 'whoosh'],
    ],
    draw(t) {
      const live = t > 2.1;
      const big = t > 3.4 && t < 9.4;
      const sw = big ? seg(t, 3.4, 0.5, inOut) : t >= 9.4 ? 1 - seg(t, 9.4, 0.5, inOut) : 0;
      const moved = seg(t, 14.5, 0.5, inOut);
      const stat = t < 2.1 ? '草稿' : t < 10.8 ? '開放作答' : t < 12.2 ? '已截止' : '已公布';
      const PC = R.mainPC();
      if (sw < 1) {
        const cam = P
          ? keys(t, [
              [0, 460, 330, 600],
              [9.4, 490, 330, 560],
              [12.8, 490, 330, 560],
              [13.6, 720, 160, 600],
              [14.5, 720, 160, 600],
              [15.1, 490, 330, 560],
            ])
          : keys(t, [
              [0, 500, 300, 1000],
              [16, 500, 300, 1000],
            ]);
        laptop(PC, cam, () => {
          consoleUI(t, {
            people: 24,
            agenda: [
              pollItem(moved > 0.5 ? '已公布' : stat),
              { ...agenda0[0], st: moved > 0.5 ? '開放作答' : '草稿' },
              agenda0[1],
            ],
            sel: moved > 0.5 ? 1 : 0,
            press: { next: 14.3 },
            center() {
              if (moved > 0.5) {
                chip(272, 160, '開放作答', 'opentext', C.ok, 19);
                T('你們這組的結論是？', 272, 222, 34, C.ink, { w: 900 });
                paper(272, 262, 712, 350, 18);
                ['先寫，再說', '每人一分鐘', '換組分享', '一起整理'].forEach((s, i) =>
                  at(440 + (i % 2) * 370, 350 + (i > 1 ? 130 : 0), seg(t, 14.9 + i * 0.16, 0.4, back), () => {
                    paper(-160, -46, 320, 92, 14, NOTES[i]);
                    T(s, 0, 0, 30, C.ink, { al: 'center' });
                  }),
                );
                return;
              }
              chip(
                272,
                160,
                stat,
                live ? 'poll' : 'poll',
                stat === '開放作答' ? C.ok : stat === '草稿' ? C.muted : C.red,
                19,
              );
              T('今天最想學會哪一招？', 272, 222, 36, C.ink, { w: 900 });
              if (t < 2.4) btn(272, 252, 236, 62, '開放並投影', { ic: 'present', t, press: 1.8, size: 28 });
              else if (t < 11)
                btn(272, 252, 150, 62, '截止', { ic: 'pause', kind: 'sec', t, press: 10.6, size: 28 });
              else if (t < 12.5) btn(272, 252, 210, 62, '公布結果', { ic: 'star', t, press: 12, size: 28 });
              else btn(272, 252, 130, 62, '開放', { kind: 'sec', size: 28 });
              paper(272, 338, 712, 280, 18);
              const p = t < 9 ? 0 : 1;
              POLL.forEach(([n, v, c], i) => {
                const y = 366 + i * 62;
                const win = i === 1 && t > 12.2;
                const k = win ? 1 + Math.sin(clamp((t - 12.2) / 0.5) * Math.PI) * 0.04 : 1;
                at(628, y + 12, k, () => {
                  T(n, -330, -4, 25, win ? C.redD : C.ink);
                  T(`${v * p}`, 330, -4, 25, C.ink, { al: 'right' });
                  rr(-330, 14, 660, 20, 10, C.s2);
                  rr(-330, 14, Math.max(20, 660 * (v / 12) * p), 20, 10, c);
                });
              });
              confetti(t, 12.2, 628, 440);
            },
          });
          cursor(
            t,
            t < 9
              ? [
                  [0.6, 640, 480],
                  [1.7, 400, 290],
                  [1.8, 400, 290, 1],
                  [3, 430, 320],
                ]
              : [
                  [9.8, 560, 420],
                  [10.5, 350, 290],
                  [10.6, 350, 290, 1],
                  [11.9, 372, 290],
                  [12, 372, 290, 1],
                  [13.1, 430, 320],
                  [14.2, 770, 46],
                  [14.3, 770, 46, 1],
                  [16, 780, 80],
                ],
            1.05,
          );
        });
      }
      if (sw > 0) {
        g.save();
        g.globalAlpha = sw;
        screen(R.main(), () => {
          stageHead(ACTS[0]);
          bars(POLL, t - 5.7, { d: 2.9 });
        });
        g.restore();
      }
      phoneAt(1, () => {
        if (t < 2.2) phoneWait(24);
        else if (moved > 0.5) {
          phoneHead();
          chip(20, 108, '開放問答卡', 'opentext', '#4f8550', 20);
          T('你們這組的結論是？', 20, 174, 31, C.ink, { w: 900 });
          rr(20, 212, 320, 200, 14, C.white, C.red, 3);
          Tw(typed('先寫，再說', t, 14.9, 8), 38, 250, 28, 280);
          btn(20, 440, 320, 60, '送出', { size: 28 });
        } else phonePoll(t, 4.9, 6);
        const f = 1 - seg(t, 2.2, 0.5);
        if (t > 2.2 && f > 0) {
          g.fillStyle = `rgba(255,255,255,${f})`;
          g.fillRect(0, 0, PW, PH);
        }
      });
    },
  },
  {
    id: 'acts',
    name: '九種活動',
    dur: 28,
    bg: C.pur,
    poster: 5.8,
    cap: ACTS.map((a, i) => [i * 3.1, a.name, a.line]),
    sfx: ACTS.map((a, i) => [i * 3.1 + 0.05, 'pop']),
    draw(t) {
      const i = Math.min(8, Math.floor(t / 3.1));
      const d = t - i * 3.1;
      const r = pick({ x: 70, y: 222, w: 1080, h: 607 }, { x: 40, y: 292, w: 820, h: 461 });
      const slide = (k, dt, off) => {
        g.save();
        g.translate(off, 0);
        screen(r, () => {
          stageHead(ACTS[k]);
          ACTS[k].draw(dt);
        });
        g.restore();
      };
      const p = i ? seg(d, 0, 0.45, inOut) : 1;
      // 橫式右邊有清單，投影畫面只在左半邊滑動
      const far = pick(1200, W + 100);
      g.save();
      g.beginPath();
      g.rect(0, 0, pick(1198, W), H);
      g.clip();
      if (p < 1) slide(i - 1, 9, -p * far);
      slide(i, d * 1.32, (1 - p) * far);
      g.restore();
      sideList(ACTS, i, d);
    },
  },
  {
    id: 'tools',
    name: '研習工具',
    dur: 23,
    bg: '#3d7040',
    poster: 9,
    cap: ['wall', 'groups', 'timer', 'pick'].map((k, i) => [
      [0, 5.4, 11.6, 17.4][i],
      toolBy[k].name,
      toolBy[k].line,
    ]),
    sfx: [
      [1.5, 'click'],
      [1.8, 'pop'],
      [6.9, 'whoosh'],
      [7.7, 'ding'],
      [15.4, 'tick'],
      [15.7, 'tick'],
      [16, 'tick'],
      [16.3, 'ding'],
      [17.7, 'roll'],
      [20, 'chord'],
    ],
    draw(t) {
      const S = [0, 5.4, 11.6, 17.4];
      let i = 3;
      while (t < S[i]) i--;
      const d = t - S[i];
      const ids = ['wall', 'groups', 'timer', 'pick'];
      const p = i ? seg(d, 0, 0.45, inOut) : 1;
      const slide = (k, dt, off) => {
        g.save();
        g.translate(off, 0);
        screen(R.main(), () => {
          chip(40, 26, toolBy[ids[k]].name, toolBy[ids[k]].ic, toolBy[ids[k]].col, 24);
          T(TITLE, 960, 48, 24, C.muted, { al: 'right' });
          g.translate(0, -18);
          toolBy[ids[k]].draw(dt);
        });
        g.restore();
      };
      if (p < 1) slide(i - 1, 9, -p * (W + 100));
      slide(i, d, (1 - p) * (W + 100));
      phoneAt(1, () => PHONES[ids[i]](d));
    },
  },
  {
    id: 'finish',
    name: '收尾與帶走',
    dur: 20,
    bg: C.red,
    poster: 9.6,
    cap: [
      [0, '把表單推到大家手機', '「課程資料」按「推播」，不用等大家慢慢掃。'],
      [6.2, '按「結束研習」', '照著四步走，不會漏掉。'],
      [12.8, '學員自己下載研習證明', '確認姓名，存成 PDF。'],
      [16.6, '課後還能回來複習', '點原本的加入連結，資料都在。'],
    ],
    sfx: [
      [1.5, 'click'],
      [2.1, 'ding'],
      [3.6, 'click'],
      [7.4, 'click'],
      [8.4, 'pop'],
      [9.2, 'pop'],
      [10, 'pop'],
      [11.6, 'click'],
      [15.2, 'click'],
      [15.5, 'ding'],
      [16.8, 'whoosh'],
    ],
    draw(t) {
      if (t < 6.2) {
        screen(R.main(), () => {
          chip(40, 26, '課程資料', 'clip', C.red, 24);
          g.translate(0, -14);
          toolBy.res.draw(t);
        });
        phoneAt(1, () => PHONES.res(t));
      } else if (t < 12.8) {
        const d = t - 6.2;
        laptop(
          R.solo(),
          keys(
            d,
            P
              ? [
                  [0, 740, 200, 1000],
                  [1.3, 740, 200, 1000],
                  [1.9, 500, 320, 1000],
                ]
              : [[0, 500, 306, 1000]],
          ),
          () => {
            consoleUI(d, {
              people: 24,
              agenda: [pollItem('已公布'), { ...agenda0[0], st: '已截止' }, { ...agenda0[1], st: '已截止' }],
              sel: 2,
              press: { end: 1.2 },
              center() {
                paper(272, 160, 712, 450, 18);
                g.save();
                g.translate(290, 80);
                g.scale(0.68, 0.9);
                ACTS[5].draw(9);
                g.restore();
              },
            });
            const p = seg(d, 1.4, 0.45, back);
            if (p > 0) {
              g.fillStyle = `rgba(38,48,58,${0.5 * clamp(p)})`;
              g.fillRect(0, 0, CW, CH);
              at(500, 322, p, () => {
                paper(-252, -292, 504, 584, 22);
                T('結束研習', -224, -252, 32, C.ink, { w: 900 });
                icon('x', 218, -252, 28);
                [
                  ['研習證明', '開放學員下載', 'award'],
                  ['課程資料與回饋表單', '最後推播一次', 'clip'],
                  ['下載成果報告', 'PDF 或 Excel', 'download'],
                  ['結束研習', '投影回到結束畫面', 'flag'],
                ].forEach(([a, b, ic], i) => {
                  const y = -214 + i * 122;
                  const ok = d > 2.2 + i * 0.8 && i < 3;
                  rr(-228, y, 456, 110, 16, ok ? C.okS : C.s2);
                  dot(-188, y + 55, 25, ok ? C.ok : C.red);
                  if (ok)
                    at(-188, y + 55, seg(d, 2.2 + i * 0.8, 0.35, back), () =>
                      icon('quiz', 0, 0, 30, C.white, 3.6),
                    );
                  else T(String(i + 1), -188, y + 55, 28, C.white, { al: 'center', w: 900 });
                  T(a, -146, y + 38, 28, C.ink, { w: 900 });
                  T(b, -146, y + 76, 22, C.muted);
                  if (i === 3) btn(66, y + 28, 146, 54, '結束研習', { t: d, press: 5.4, size: 24 });
                  else icon(ic, 176, y + 55, 42, ok ? C.ok : C.muted);
                });
              });
            }
            cursor(
              d,
              [
                [0.4, 700, 260],
                [1.1, 915, 46],
                [1.2, 915, 46, 1],
                [2.2, 520, 200],
                [3.8, 520, 420],
                [5.3, 645, 530],
                [5.4, 645, 530, 1],
                [6.6, 655, 545],
              ],
              1.05,
            );
          },
        );
      } else {
        const d = t - 12.8;
        const b = seg(d, 3.8, 0.5, inOut);
        const cx = pick(560, 450);
        // 報告與檔案
        const doc = (x, y, s, rot, a, fn) =>
          at(cx + x, pick(530, 520) + y, s * seg(d, a, 0.6, back), fn, rot);
        g.save();
        g.translate(-b * (W + 200), 0);
        doc(0, 0, pick(1.25, 1.12), -0.03, 0.1, () => {
          shadowBox({ x: -330, y: -200, w: 660, h: 400 }, C.white, 0, 8);
          certificate(d);
        });
        g.restore();
        if (b > 0) {
          g.save();
          g.translate((1 - b) * (W + 200), 0);
          at(cx, pick(520, 515), pick(1.18, 1), () => {
            paper(-390, -225, 780, 450, 26);
            chip(-360, -200, '課後複習', 'file', C.red, 26);
            T(TITLE, -360, -120, 44, C.ink, { w: 900 });
            [
              ['file', '今日簡報', '下載'],
              ['link', '延伸閱讀', '打開'],
              ['award', '研習證明', '下載'],
            ].forEach(([ic, n, a], i) =>
              at(0, -36 + i * 92, seg(d, 4.2 + i * 0.22, 0.45, back), () => {
                paper(-360, -40, 720, 80, 14, C.white);
                icon(ic, -318, 0, 38, C.red);
                T(n, -284, 0, 31);
                T(a, 330, 0, 27, C.redD, { al: 'right' });
              }),
            );
          });
          g.restore();
        }
        phoneAt(1, () => {
          if (b < 0.5) PHONES.cert(d);
          else {
            pic('mascot', 44, 46, 56);
            T('腦洞', 80, 48, 28, C.ink, { w: 900 });
            chip(20, 94, '課後複習', 'file', C.red, 20);
            T(TITLE, 20, 162, 34, C.ink, { w: 900 });
            T(`${ME}，謝謝你的參與！`, 20, 206, 22, C.muted);
            T('我的作答', 20, 262, 26, C.ink, { w: 900 });
            [
              ['poll', '即時回饋'],
              ['wordcloud', '有創意'],
              ['opentext', '回去馬上試'],
            ].forEach(([ic, n], i) =>
              at(180, 318 + i * 74, seg(d, 4.3 + i * 0.2, 0.4, back), () => {
                paper(-160, -30, 320, 60, 12);
                icon(ic, -130, 0, 28, C.muted);
                T(n, -104, 0, 25);
              }),
            );
          }
        });
      }
    },
  },
  {
    id: 'end',
    name: '換你開一場',
    dur: 7,
    bg: C.yel,
    fg: DARK,
    poster: 4,
    cap: null,
    sfx: [
      [0.3, 'whoosh'],
      [1, 'chord'],
    ],
    draw(t) {
      const cx = W / 2;
      for (let i = 0; i < pick(16, 14); i++) {
        const d = clamp((t - rnd(i) * 1.2) / 1.6);
        const side = i % 2 ? 1 : -1;
        const x = cx + side * (pick(470, 330) + rnd(i + 4) * pick(300, 110));
        const y = lerp(-120, H * (0.12 + (Math.floor(i / 2) / pick(8, 7)) * 0.86), outC(d));
        if (P && y > 330 && y < 1140 && t > 0.6 && Math.abs(x - cx) < 400)
          sticky(
            x + side * 60,
            y,
            110,
            110,
            NOTES[i % 6],
            '',
            0,
            (rnd(i) - 0.5) * 0.9 + Math.sin(t + i) * 0.05,
          );
        else
          sticky(
            x,
            y,
            130,
            130,
            NOTES[i % 6],
            '',
            0,
            (rnd(i) - 0.5) * 0.9 + (FX.full ? Math.sin(t + i) * 0.05 : 0),
          );
      }
      const y = pick(300, 440);
      at(cx, y, seg(t, 0.3, 0.6, back), () => pic('waiting', 0, 0, pick(390, 440)));
      [...'換你開一場'].forEach((c, i) =>
        at(cx + (i - 2) * pick(122, 114), y + pick(296, 340), seg(t, 1 + i * 0.1, 0.5, back), () =>
          T(c, 0, 0, pick(118, 108), C.ink, { al: 'center', w: 900 }),
        ),
      );
      at(cx, y + pick(440, 490), seg(t, 1.9, 0.5, back), () => {
        rr(-250, -50, 500, 100, 50, C.red);
        T('irs.winnie.tw', 0, 0, 56, C.white, { al: 'center', w: 900 });
      });
    },
  },
];

/** 等待畫面（大 QR） */
function waitStage(n, rev) {
  paper(50, 70, 420, 420, 22, C.white);
  qr(62, 82, 396, rev);
  pic('mascot', 556, 92, 84);
  T('腦洞', 608, 92, 46, C.ink, { w: 900 });
  T(TITLE, 520, 178, 34, C.muted);
  T('講師即將開始', 520, 252, 62, C.ink, { w: 900 });
  T('irs.winnie.tw/j', 520, 328, 34, C.ink, { w: 500 });
  T('加入碼', 520, 392, 36);
  T(CODE, 650, 392, 50, C.redD, { w: 900, ls: 5 });
  dot(536, 460, 13, C.ok);
  T('在線', 562, 460, 38);
  T(String(n), 650, 458, 58, C.ok, { w: 900 });
  T('人', 662 + String(n).length * 34, 460, 38);
}
function phoneFlash(a) {
  g.save();
  g.globalAlpha = clamp(a);
  phoneAt(1, () => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, PW, PH);
  });
  g.restore();
}
/** 聊天軟體收到加入連結 */
function chatPhone(t) {
  g.fillStyle = '#dfe8ee';
  g.fillRect(0, 0, PW, PH);
  g.fillStyle = C.ink;
  g.fillRect(0, 0, PW, 84);
  T('研習群組', 180, 50, 27, C.white, { al: 'center' });
  at(180, 235, seg(t, 0.7, 0.45, back), () => {
    paper(-154, -118, 308, 236, 20, C.white, '#c5d2da');
    T('請加入', -132, -84, 25);
    T(`「${TITLE}」`, -138, -46, 27, C.ink, { w: 900 });
    T('irs.winnie.tw/', -132, 4, 27, C.blue);
    T(`j/${CODE}`, -132, 42, 27, C.blue);
    line(
      [
        [-132, 60],
        [-132 + 128, 60],
      ],
      C.blue,
      2,
    );
    T(`加入碼：${CODE}`, -132, 88, 23, C.muted);
  });
  ring(145, 255, 220, 70, t - 2.2);
  tap(t, 2.2, 130, 262);
  at(180, 440, seg(t, 2.6, 0.4, back), () => {
    rr(-140, -36, 280, 72, 36, C.ok);
    T('進來了！', 0, 0, 31, C.white, { al: 'center' });
  });
}
/** 九種活動：旁邊的清單（橫式直排，直式九宮格） */
function sideList(list, cur, d) {
  list.forEach((a, i) => {
    const on = i === cur;
    const s = on ? seg(d, 0.05, 0.4, back) * 0.06 + 1 : 1;
    if (P) {
      const x = 170 + (i % 3) * 280;
      const y = 865 + Math.floor(i / 3) * 166;
      at(x, y, s, () => {
        paper(-128, -70, 256, 140, 18, on ? C.yel : C.surface, on ? C.gold : 'rgba(0,0,0,.18)');
        icon(a.ic, 0, -20, 58, on ? C.ink : a.col, 2.2);
        T(a.name, 0, 42, 31, C.ink, { al: 'center' });
      });
    } else {
      at(1385, 236 + i * 68, s, () => {
        paper(-160, -28, 320, 56, 13, on ? C.yel : C.surface, on ? C.gold : 'rgba(0,0,0,.18)', 4);
        icon(a.ic, -126, 0, 32, on ? C.ink : a.col, 2.4);
        T(a.name, -96, 0, 27);
      });
    }
  });
}

/* ---------- 時間軸 ---------- */
let acc = 0;
for (const s of FILM) {
  s.start = acc;
  acc += s.dur;
}
const TOTAL = acc;
const sceneAt = (t) => {
  let i = FILM.length - 1;
  while (i > 0 && t < FILM[i].start) i--;
  return i;
};
function drawScene(i, t) {
  const sc = FILM[i];
  backdrop(sc, t, i * 13 + 1);
  sc.draw(t);
  if (sc.cap) caption(sc, t);
}
/** 畫出第 t 秒；ctx 已經縮放成 W×H */
function renderFilm(ctx, t, portrait) {
  g = ctx;
  P = portrait;
  W = P ? 900 : 1600;
  H = P ? 1350 : 900;
  t = clamp(t, 0, TOTAL - 0.001);
  const i = sceneAt(t);
  const d = t - FILM[i].start;
  const D = 0.75;
  if (i && d < D) {
    drawScene(i - 1, FILM[i - 1].dur - 0.001);
    const p = inOut(d / D);
    g.save();
    g.beginPath();
    if (!FX.full) ((g.globalAlpha = p), g.rect(0, 0, W, H));
    else if (i % 3 === 0) g.arc(W * 0.5, H * 0.55, p * Math.hypot(W, H) * 0.56, 0, 7);
    else if (i % 3 === 1) {
      const y = lerp(H + 260, -20, p);
      g.moveTo(-10, y + 220 * (1 - p));
      g.lineTo(W + 10, y - 220 * (1 - p));
      g.lineTo(W + 10, H + 10);
      g.lineTo(-10, H + 10);
    } else {
      const x = lerp(W + 300, -20, p);
      g.moveTo(x - 260 * (1 - p), H + 10);
      g.lineTo(x + 260 * (1 - p), -10);
      g.lineTo(W + 20, -10);
      g.lineTo(W + 20, H + 10);
    }
    g.clip();
    drawScene(i, d);
    g.restore();
  } else drawScene(i, d);
}
/** 小動畫：只畫內容區（x 20–980、y 124–564） */
const CLIP = { x: 14, y: 118, w: 972, h: 452 };
function renderTile(ctx, item, t, w) {
  g = ctx;
  g.save();
  g.scale(w / CLIP.w, w / CLIP.w);
  g.fillStyle = C.bg;
  g.fillRect(0, 0, CLIP.w, CLIP.h);
  g.translate(-CLIP.x, -CLIP.y);
  item.draw(t);
  g.restore();
}
