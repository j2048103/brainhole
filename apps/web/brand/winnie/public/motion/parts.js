/* 畫面零件：九種活動、八個工具、學員手機、講師控制台。每個函式都吃「秒數 t」。 */
'use strict';
const TITLE = '教師增能研習';
const CODE = '9RYCC9';
const cnt = (v, p) => Math.round(v * p);

/* ================= 九種活動（內容區 x 40–960、y 140–548） ================= */
function bars(rows, t, o = {}) {
  rows.forEach(([name, v, col], i) => {
    const y = 158 + i * 98;
    const p = seg(t, 0.25 + i * 0.12, o.d || 2.2, inOut);
    T(name, 40, y, 31);
    T(`${cnt(v, p)}`, 868, y, 31, C.ink, { al: 'right' });
    T(`${cnt((v / 24) * 100, p)}%`, 960, y, 28, C.muted, { al: 'right', w: 500 });
    rr(40, y + 26, 920, 32, 16, C.s2);
    rr(40, y + 26, Math.max(32, 920 * (v / 12) * p), 32, 16, col);
  });
}
const POLL = [
  ['分組討論', 6, C.red],
  ['即時回饋', 12, C.blue],
  ['數位評量', 3, C.green],
  ['課堂經營', 3, C.gold],
];
const WORDS = [
  ['活潑', 500, 330, 132, C.blue, 0.2],
  ['好奇', 245, 235, 82, C.teal, 0.6],
  ['熱情', 760, 225, 88, C.pur, 0.85],
  ['有創意', 790, 420, 78, C.red, 1.1],
  ['安靜', 215, 415, 66, C.green, 1.35],
  ['貼心', 480, 185, 50, C.gold, 1.6],
  ['愛發問', 480, 488, 56, C.teal, 1.85],
  ['合作', 120, 325, 46, C.red, 2.05],
  ['樂觀', 900, 320, 48, C.blue, 2.2],
];
const ACTS = [
  {
    id: 'poll',
    name: '投票',
    ic: 'poll',
    col: '#3f78b0',
    q: '今天最想學會哪一招？',
    line: '單選或多選，結果用長條圖或圓環圖。',
    steps: ['按「新增活動」，選投票', '打題目和選項，按「開放並投影」', '學員點選項，長條圖馬上長出來'],
    draw: (t) => bars(POLL, t),
  },
  {
    id: 'wordcloud',
    name: '文字雲',
    ic: 'wordcloud',
    col: '#b8622a',
    q: '用一個詞形容你的班級',
    line: '越多人寫的詞越大。',
    steps: ['選文字雲，寫一個問題', '學員在手機輸入一個詞', '同樣的詞越多人寫，字就越大'],
    draw: (t) =>
      WORDS.forEach(([w, x, y, z, col, a], i) => {
        const grow = i === 0 ? 0.5 + 0.17 * (seg(t, 0.9, 0.4) + seg(t, 1.7, 0.4) + seg(t, 2.4, 0.4)) : 1;
        at(x, y, seg(t, a, 0.55, back) * grow, () => T(w, 0, 0, z, col, { al: 'center', w: 900 }));
      }),
  },
  {
    id: 'opentext',
    name: '開放問答卡',
    ic: 'opentext',
    col: '#4f8550',
    q: '今天最大的收穫是什麼？',
    line: '每人寫一張卡，適合破冰和反思。',
    steps: ['選開放問答卡，寫一個問題', '學員各寫一張卡送出', '大螢幕排成卡牆，可以抽一張來聊'],
    draw: (t) => {
      const s = [
        '分組引導技巧',
        '文字雲收集想法',
        '學到評量設計',
        '讓節奏更清楚',
        '和其他老師交流',
        '回去馬上試',
        '提問牆很好用',
        '想要更多實作',
        '原來可以這樣玩',
      ];
      s.forEach((w, i) => {
        const x = 185 + (i % 3) * 315;
        const y = 200 + Math.floor(i / 3) * 128;
        const pick = i === 4 ? Math.sin(clamp((t - 3) / 1.4) * Math.PI) * 0.12 : 0;
        at(x, y, seg(t, 0.15 + i * 0.22, 0.5, back) + pick, () => {
          paper(-145, -50, 290, 100, 14, i === 4 && t > 3 ? '#fff4cf' : C.surface);
          T(w, 0, 0, 30, C.ink, { al: 'center', max: 260 });
        });
      });
    },
  },
  {
    id: 'scale',
    name: '量表',
    ic: 'scale',
    col: '#2f7a78',
    q: '今天的研習',
    line: '幾個項目各打 1 到 5 分，看平均。',
    steps: ['選量表，列出要評分的項目', '學員每一項打 1 到 5 分', '馬上看到平均和分布'],
    draw: (t) =>
      [
        ['內容實用', 4.7, [0, 0, 0.03, 0.4, 1]],
        ['講師清楚', 4.5, [0, 0, 0.06, 0.85, 0.95]],
        ['願意推薦', 4.8, [0, 0, 0, 0.3, 1]],
      ].forEach(([n, v, h], i) => {
        const y = 210 + i * 130;
        const p = seg(t, 0.3 + i * 0.25, 1.6, inOut);
        T(n, 40, y, 36);
        T((v * p).toFixed(1), 470, y - 2, 66, C.teal, { al: 'right', w: 900 });
        T('/ 5', 482, y + 8, 28, C.muted, { w: 500 });
        h.forEach((k, j) => {
          const x = 590 + j * 76;
          const bh = Math.max(4, 88 * k * seg(t, 0.4 + i * 0.25 + j * 0.08, 1.2, back));
          rr(x, y + 40 - bh, 64, bh, 6, j > 2 ? C.teal : '#9cc0be');
          T(String(j + 1), x + 32, y + 60, 20, C.muted, { al: 'center', w: 500 });
        });
      }),
  },
  {
    id: 'qa',
    name: 'QA 提問',
    ic: 'qa',
    col: '#b0527c',
    q: '有問題嗎？',
    line: '大家按「我也想問」，熱門的排前面。',
    steps: ['選 QA 提問，開放作答', '學員送出問題，幫別人按「我也想問」', '票數多的自動排到最上面'],
    draw: (t) => {
      const swap = seg(t, 2.2, 0.6, inOut);
      const s = [
        ['計時器可以自訂嗎？', 5, 0, 1],
        ['怎麼帶不愛發言的學生？', 14, 2, 0],
        ['低年級也適用嗎？', 4, 1, 2],
        ['分組幾個人最好？', 2, 3, 3],
      ];
      s.forEach(([w, v, from, to], i) => {
        const y = 150 + lerp(from, to, swap) * 100;
        const hot = i === 1;
        const n = hot
          ? cnt(
              v,
              seg(t, 0.9, 1.4, (x) => x),
            )
          : cnt(v, seg(t, 0.3, 0.6));
        at(500, y + 41, (hot ? 1 + Math.sin(swap * Math.PI) * 0.04 : 1) * seg(t, i * 0.1, 0.4, back), () => {
          paper(-460, -41, 920, 82, 14, hot && t > 1 ? '#fbeaf2' : C.surface);
          T(w, -430, 0, 32);
          rr(330, -26, 108, 52, 26, hot ? '#b0527c' : C.s2);
          T(`▲ ${n}`, 384, 0, 25, hot ? C.white : C.ink, { al: 'center' });
        });
      });
    },
  },
  {
    id: 'board',
    name: '便利貼白板',
    ic: 'board',
    col: '#c4472f',
    q: '這學期想嘗試的新教法',
    line: '便利貼、畫筆、貼紙，大家一起貼。',
    steps: ['選便利貼白板，挑底圖', '學員貼便利貼、畫圖、投圓點', '拖一拖就能整理分類'],
    draw: (t) => {
      rr(40, 142, 920, 404, 14, '#fffdf6', '#ebe3d2');
      line(
        [
          [346, 152],
          [346, 536],
        ],
        '#ebe3d2',
        3,
      );
      line(
        [
          [653, 152],
          [653, 536],
        ],
        '#ebe3d2',
        3,
      );
      const s = [
        ['學習共同體', 130, 225, 0, 0.2],
        ['桌遊教學', 262, 330, 1, 0.55],
        ['專題學習', 440, 228, 3, 0.9],
        ['學思達', 566, 336, 2, 1.2],
        ['戶外教育', 744, 226, 4, 1.5],
        ['差異化教學', 868, 340, 5, 1.8],
        ['翻轉教室', 130, 442, 4, 2.1],
      ];
      s.forEach(([w, x, y, c, a], i) => {
        const p = seg(t, a, 0.45, back);
        sticky(x, y - (1 - clamp(p)) * 90, 122, 112, NOTES[c], w, 21, (rnd(i) - 0.5) * 0.14, p);
      });
      [
        [172, 268],
        [186, 252],
        [482, 272],
        [496, 258],
        [786, 270],
      ].forEach((q, i) => dot(q[0], q[1], 12 * seg(t, 2.5 + i * 0.14, 0.35, back), C.red));
      const p = seg(t, 3, 1, inOut);
      if (p > 0) {
        const pts = [];
        for (let i = 0; i <= 40 * p; i++) {
          const a = -2 + (i / 40) * 6.6;
          pts.push([504 + Math.cos(a) * 138, 284 + Math.sin(a) * 124]);
        }
        line(pts, C.blue, 6);
        const e = pts[pts.length - 1];
        if (t < 4.3) at(e[0] + 44, e[1] + 28, 1, () => pic('deco-pencil', 0, 0, 104));
      }
    },
  },
  {
    id: 'ranking',
    name: '排序',
    ic: 'ranking',
    col: '#7558a8',
    q: '最想先改善哪一項？',
    line: '把選項排順序，看平均名次。',
    steps: ['選排序，列出要排的項目', '學員在手機上拖曳排順序', '依平均名次排出全班的結果'],
    draw: (t) => {
      const a = seg(t, 1.2, 0.6, inOut);
      const b = seg(t, 2.1, 0.6, inOut);
      const ys = [lerp(2, 1, a) + lerp(0, -1, b), lerp(0, 0, a) + lerp(0, 1, b), lerp(1, 2, a), 3];
      [
        ['學生參與', '1.5', C.pur, 0.94],
        ['作業繳交', '2.3', C.green, 0.72],
        ['課堂秩序', '2.5', C.blue, 0.65],
        ['親師溝通', '3.8', C.gold, 0.32],
      ].forEach(([n, v, col, w], i) => {
        const y = 152 + ys[i] * 100;
        T(String(i + 1), 62, 152 + i * 100 + 41, 46, C.muted, { al: 'center', w: 900 });
        at(530, y + 41, seg(t, i * 0.1, 0.4), () => {
          paper(-430, -41, 860, 82, 14);
          rr(-430, -41, 860 * w * seg(t, 0.3, 1.2), 82, 14, col + '2e');
          for (let k = 0; k < 6; k++) dot(-398 + (k % 2) * 12, -14 + Math.floor(k / 2) * 14, 3.5, C.muted);
          T(n, -356, 0, 33);
          T(`平均名次 ${v}`, 404, 0, 27, col, { al: 'right' });
        });
      });
    },
  },
  {
    id: 'quadrant',
    name: '象限矩陣',
    ic: 'quadrant',
    col: '#a8701a',
    q: '這件事有多重要、多緊急？',
    line: '在兩個軸上點一個位置。',
    steps: ['選象限矩陣，設定兩個軸', '學員在圖上點一個位置', '一眼看出大家的想法落在哪裡'],
    draw: (t) => {
      const x0 = 200,
        y0 = 146,
        w = 600,
        h = 364;
      rr(x0, y0, w, h, 10, C.s2);
      rr(x0 + w / 2, y0, w / 2, h / 2, 10, '#fbe6bd');
      line(
        [
          [x0 + w / 2, y0],
          [x0 + w / 2, y0 + h * seg(t, 0, 0.6)],
        ],
        '#c9b98f',
        3,
      );
      line(
        [
          [x0, y0 + h / 2],
          [x0 + w * seg(t, 0, 0.6), y0 + h / 2],
        ],
        '#c9b98f',
        3,
      );
      T('很重要', x0 - 16, y0 + 20, 26, C.ink, { al: 'right' });
      T('不重要', x0 - 16, y0 + h - 18, 26, C.ink, { al: 'right' });
      T('不緊急', x0, y0 + h + 24, 26);
      T('很緊急', x0 + w, y0 + h + 24, 26, C.ink, { al: 'right' });
      for (let i = 0; i < 24; i++) {
        const px = 0.12 + rnd(i) * 0.8;
        const py = clamp(0.62 - px * 0.35 + (rnd(i + 50) - 0.5) * 0.5, 0.06, 0.94);
        dot(x0 + w * px, y0 + h * py, 12 * seg(t, 0.4 + i * 0.09, 0.35, back), 'rgba(47,99,163,.62)');
      }
      at(x0 + w * 0.56, y0 + h * 0.4, seg(t, 3, 0.5, back), () => {
        dot(0, 0, 27, C.white);
        dot(0, 0, 21, C.red);
        T('平均', 40, 0, 27, C.redD);
      });
    },
  },
  {
    id: 'quiz',
    name: '小測驗',
    ic: 'quiz',
    col: '#2f845a',
    q: '台灣最高的山是？',
    line: '公布後顯示答對率，不做排行榜。',
    steps: ['選小測驗，標出正確答案', '學員作答，這時不會洩漏答案', '按「公布結果」，看全班答對率'],
    draw: (t) => {
      const rv = seg(t, 2, 0.5);
      [
        ['A', '玉山', 20],
        ['B', '雪山', 4],
        ['C', '合歡山', 3],
        ['D', '阿里山', 1],
      ].forEach(([k, n, v], i) => {
        const y = 152 + i * 80;
        const good = i === 0 && rv > 0;
        at(500, y + 32, 1 + (i === 0 ? Math.sin(rv * Math.PI) * 0.03 : 0), () => {
          rr(-460, -32, 920, 64, 14, C.s2);
          rr(-460, -32, Math.max(20, 920 * (v / 20) * rv), 64, 14, i === 0 ? '#9fd3ae' : C.line);
          dot(-424, 0, 21, good ? C.ok : C.surface);
          good ? icon('quiz', -424, 0, 26, C.white, 3.4) : T(k, -424, 0, 22, C.muted, { al: 'center' });
          T(n, -386, 0, 32, good ? C.ok : C.ink);
          if (rv > 0.5) T(String(v), 434, 0, 30, C.ink, { al: 'right' });
        });
      });
      if (t < 2)
        T(
          `已作答 ${cnt(
            28,
            seg(t, 0.2, 1.7, (x) => x),
          )} 人`,
          40,
          512,
          32,
          C.muted,
        );
      else {
        T(`${cnt(71, seg(t, 2.1, 0.9))}%`, 40, 512, 62, C.ok, { w: 900 });
        T('答對率', 190, 516, 32);
      }
    },
  },
];
const actBy = Object.fromEntries(ACTS.map((a) => [a.id, a]));

/** 投影畫面的標題列 */
function stageHead(a) {
  chip(40, 22, a.name, a.ic, a.col, 20);
  T(a.q, 40, 100, 46, C.ink, { w: 900, max: 640 });
  qr(866, 18, 96);
  T(CODE, 846, 84, 30, C.redD, { al: 'right', ls: 3 });
  T('irs.winnie.tw/j', 846, 48, 17, C.muted, { al: 'right', w: 500 });
}

/* ================= 八個工具 ================= */
const PEOPLE =
  '李建宏 徐振宇 陳志豪 楊雅雯 吳宗翰 曾馨儀 葉佳穎 鄭宜蓁 王小明 洪志明 郭庭瑜 劉佩珊 周俊傑 許家豪 賴怡如 謝承恩 林怡君 張雅婷 黃淑芬 廖老師'.split(
    ' ',
  );
function confetti(t, a, cx, cy, n = 40) {
  const d = t - a;
  if (d < 0 || d > 2 || !FX.full) return;
  for (let i = 0; i < n; i++) {
    const an = rnd(i) * 6.28;
    const v = 260 + rnd(i + 9) * 420;
    at(
      cx + Math.cos(an) * v * outC(d / 2),
      cy + Math.sin(an) * v * 0.6 * outC(d / 2) + 220 * d * d * 0.5,
      1,
      () => rr(-9, -6, 18, 12, 2, [C.red, C.yel, C.blue, C.green, C.pur][i % 5]),
      an + d * 5,
      1 - clamp((d - 1.2) / 0.8),
    );
  }
}
function certificate(t) {
  rr(-330, -200, 660, 400, 8, C.white);
  const p = seg(t, 0.1, 1, inOut);
  g.save();
  g.setLineDash([2060 * p, 3000]);
  rr(-306, -176, 612, 352, 4, null, C.red, 6);
  g.restore();
  T('研習證明', 0, -112, 46, C.ink, { al: 'center', w: 900 });
  const name = typed('林怡君', t, 1.1, 5);
  rr(-105, -20, 210 * seg(t, 1, 0.5), 18, 4, '#fbdc93');
  T(name, 0, -36, 54, C.ink, { al: 'center', w: 900 });
  T(`參加「${TITLE}」，時數 3 小時，特此證明。`, 0, 44, 24, C.ink, { al: 'center', w: 500 });
  T('主辦單位：示範國小教務處', -270, 128, 20, C.muted, { w: 500 });
  at(
    230,
    104,
    lerp(2.2, 1, seg(t, 2, 0.3)) * (t > 2 ? 1 : 0),
    () => {
      dot(0, 0, 50, C.red);
      icon('award', 0, 0, 62, C.white, 2);
    },
    -0.2,
  );
}
const poster = (i, w, h) => {
  rr(-w / 2, -h / 2, w, h, 6, ['#c7a47d', '#b98f66', '#cfae8a'][i % 3]);
  at(
    0,
    0,
    1,
    () => {
      rr(-w * 0.41, -h * 0.4, w * 0.82, h * 0.8, 3, C.white);
      for (let k = 0; k < 4; k++) {
        const x = (k % 2 ? 1 : -1) * w * 0.22;
        const y = (k > 1 ? 1 : -1) * h * 0.2;
        line(
          [
            [0, 0],
            [x, y],
          ],
          '#8a8f94',
          2,
        );
        rr(x - w * 0.12, y - h * 0.1, w * 0.24, h * 0.2, 2, NOTES[(i + k) % 6]);
      }
      rr(-w * 0.15, -h * 0.09, w * 0.3, h * 0.18, h * 0.09, C.surface, [C.green, C.blue, C.red][i % 3], 3);
    },
    (rnd(i) - 0.5) * 0.08,
  );
};
function ringTimer(cx, cy, r, left, total) {
  const p = left / total;
  const col = p > 0.5 ? C.ok : p > 0.2 ? C.gold : C.red;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, r, 0, 7);
  g.strokeStyle = C.s2;
  g.lineWidth = r * 0.17;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.0001, p));
  g.strokeStyle = col;
  g.stroke();
  T(mmss(left), cx, cy, r * 0.62, col, { al: 'center', w: 900 });
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const TOOLS = [
  {
    id: 'wall',
    name: '匿名提問牆',
    ic: 'qa',
    col: '#b0527c',
    line: '不敢舉手的，用手機問。',
    steps: [
      '按上方「提問牆」，再按「開啟提問牆」',
      '學員隨時按「提問」丟問題',
      '按「投影這題」放大，回答完按「標記已回答」',
    ],
    draw: (t) => {
      ['可以分享簡報嗎？', '要怎麼開始？', '平板也可以用嗎？', '一個人要做幾題？'].forEach((w, i) => {
        const p = seg(t, 0.1 + i * 0.2, 0.7);
        const x = [210, 780, 240, 770][i];
        const y = [195, 185, 500, 505][i];
        at(
          x,
          y + (1 - p) * 120,
          p,
          () => {
            rr(-160, -34, 320, 68, 34, C.s2, C.line);
            T(w, 0, 0, 26, C.muted, { al: 'center' });
          },
          0,
          1 - 0.45 * seg(t, 1.4, 0.4),
        );
      });
      at(500, 345, seg(t, 1.4, 0.55, back), () => {
        paper(-370, -118, 740, 236, 10);
        pic('deco-tape', 0, -120, 120, -0.1);
        icon('qa', -318, -62, 34, C.muted);
        T('學員提問', -290, -62, 27, C.muted);
        T('怎麼帶不愛發言的學生？', -336, 6, 50, C.ink, { w: 900, max: 672 });
        T(
          `▲ ${
            3 +
            cnt(
              11,
              seg(t, 2, 1.6, (x) => x),
            )
          } 我也想問`,
          -336,
          74,
          31,
          '#b0527c',
        );
      });
    },
  },
  {
    id: 'groups',
    name: '分組',
    ic: 'users',
    col: '#2f63a3',
    line: '一鍵分好組，手機看得到自己在哪組。',
    steps: [
      '按上方「分組」，選分成幾組',
      '選「隨機」，或依答案「異質」打散',
      '按「投影分組名單」，還能建立分組白板',
    ],
    draw: (t) => {
      for (let i = 0; i < 5; i++) {
        const x = 134 + i * 183;
        sticky(
          x,
          345,
          170,
          360,
          NOTES[i],
          '',
          0,
          (i % 2 ? 1 : -1) * 0.012,
          seg(t, 1.1 + i * 0.09, 0.5, back),
        );
        at(x, 200, seg(t, 1.3 + i * 0.09, 0.4, back), () =>
          T(`第 ${i + 1} 組`, 0, 0, 34, C.ink, { al: 'center', w: 900 }),
        );
      }
      PEOPLE.forEach((n, i) => {
        const p = seg(t, 1.5 + (i % 5) * 0.06 + i * 0.03, 0.75, inOut);
        const sx = 110 + rnd(i * 3) * 780 + Math.sin(t * 2 + i) * 12;
        const sy = 170 + rnd(i * 7 + 2) * 350 + Math.cos(t * 2.2 + i) * 12;
        const x = lerp(sx, 134 + (i % 5) * 183, p);
        const y = lerp(sy, 268 + Math.floor(i / 5) * 66, p) - Math.sin(p * Math.PI) * 40;
        at(x, y, seg(t, i * 0.02, 0.3, back), () => {
          rr(-66, -26, 132, 52, 26, C.surface, C.line);
          T(n, 0, 0, 28, C.ink, { al: 'center' });
        });
      });
    },
  },
  {
    id: 'timer',
    name: '計時器',
    ic: 'timer',
    col: '#2f7a3e',
    line: '六種倒數畫面，手機也同步看得到。',
    steps: ['按上方「計時」，選幾分鐘', '挑一種畫面樣式，按「開始」', '可以設定時間到自動截止作答'],
    draw: (t) => {
      const left = lerp(300, 0, clamp((t - 0.3) / 4.2));
      ringTimer(270, 335, 158, left, 300);
      const s = mmss(left).replace(':', '');
      [...s].forEach((d, i) => {
        const x = 590 + i * 122 + (i ? 26 : 0);
        const col = left > 150 ? C.ok : left > 60 ? C.gold : C.red;
        paper(x, 205, 110, 156, 14);
        T(d, x + 55, 283, 106, col, { al: 'center', w: 900 });
        rr(x, 281, 110, 4, 0, 'rgba(0,0,0,.12)');
      });
      dot(721, 262, 7, C.muted);
      dot(721, 306, 7, C.muted);
      ['圓環', '沙漏', '方塊消除', '彈珠瀑布', '夜光城市', '翻牌數字'].forEach((n, i) => {
        const x = 590 + (i % 3) * 126;
        const y = 412 + Math.floor(i / 3) * 62;
        const on = i === 0 || i === 5;
        rr(x, y, 118, 50, 25, on ? C.ok : C.surface, on ? null : C.line);
        T(n, x + 59, y + 25, 24, on ? C.white : C.ink, { al: 'center' });
      });
    },
  },
  {
    id: 'pick',
    name: '抽籤點名',
    ic: 'dice',
    col: '#7558a8',
    line: '從在線的人裡抽一位，不重複。',
    steps: [
      '按上方「抽籤」，再按「抽一位」',
      '名字在大螢幕上跑，停在抽中的人',
      '被抽中的人，手機也會跳出通知',
    ],
    draw: (t) => {
      const stop = 2.4;
      const p = outC(clamp((t - 0.2) / stop)) * 28;
      paper(180, 205, 640, 270, 24);
      T('抽中', 500, 250, 32, C.muted, { al: 'center' });
      g.save();
      g.beginPath();
      g.rect(190, 290, 620, 160);
      g.clip();
      for (let k = Math.floor(p) - 1; k <= Math.floor(p) + 2; k++) {
        if (k < 0) continue;
        const n = k === 28 ? '林怡君' : PEOPLE[(k * 7) % 16];
        if (k > 28) break;
        const dy = (k - p) * 175;
        T(n, 500, 370 + dy, 112, t > stop + 0.2 ? C.redD : C.ink, { al: 'center', w: 900 });
      }
      g.restore();
      confetti(t, stop + 0.2, 500, 330);
    },
  },
  {
    id: 'gallery',
    name: '作品牆',
    ic: 'gallery',
    col: '#8a5a9e',
    line: '拍照上傳或貼連結，還能互評。',
    steps: ['新增活動選「作品牆」', '學員拍照上傳，或貼上作品連結', '按「放大投影」全班一起看，也能開放互評'],
    draw: (t) => {
      const z = inout(t, 2.6, 4.4, 0.5);
      for (let i = 0; i < 8; i++) {
        const x = 155 + (i % 4) * 230;
        const y = 236 + Math.floor(i / 4) * 206;
        at(x, y, seg(t, 0.1 + i * 0.2, 0.5, back), () => {
          paper(-104, -92, 208, 184, 10);
          at(0, -20, 1, () => poster(i, 192, 128));
          for (let k = 0; k < 5; k++)
            icon('star', -64 + k * 32, 68, 25 * seg(t, 0.6 + i * 0.2 + k * 0.05, 0.3, back), C.gold, 3);
        });
      }
      at(
        lerp(385, 500, z),
        lerp(236, 345, z),
        lerp(0.9, 2.05, z),
        () => {
          paper(-108, -92, 216, 184, 8);
          poster(1, 200, 150);
        },
        0,
        clamp(z * 3),
      );
    },
  },
  {
    id: 'res',
    name: '課程資料推播',
    ic: 'clip',
    col: '#bd432c',
    line: '講義、表單一按就送到大家手機。',
    steps: [
      '按上方「課程資料」，貼網址或上傳檔案',
      '選「現在給」或「課後才給」',
      '按「推播」，投影出現大 QR，手機跳出卡片',
    ],
    draw: (t) => {
      [
        ['file', '今日簡報'],
        ['link', '延伸閱讀'],
        ['link', '課後回饋表單'],
      ].forEach(([ic, n], i) => {
        const hot = i === 2;
        const y = 205 + i * 118;
        at(240, y, seg(t, 0.1 + i * 0.18, 0.45, back), () => {
          paper(-200, -46, 400, 92, 14, hot && t > 1.5 ? C.redS : C.surface);
          icon(ic, -160, 0, 36, C.red);
          T(n, -128, 0, 29, C.ink, { max: 190 });
          btn(82, -26, 104, 50, '推播', { kind: hot ? 'pri' : 'sec', t, press: hot ? 1.5 : null, size: 24 });
        });
      });
      const p = seg(t, 1.8, 0.6, back);
      at(715, 345, p, () => {
        paper(-190, -200, 380, 400, 18);
        T('課後回饋表單', 0, -160, 36, C.ink, { al: 'center', w: 900 });
        qr(-150, -126, 300, seg(t, 1.9, 0.9));
      });
      if (FX.full)
        for (let i = 0; i < 3; i++) {
          const d = clamp((t - 2.4 - i * 0.35) / 1.1);
          if (d > 0 && d < 1)
            at(
              715,
              345,
              1,
              () => rr(-190 - d * 60, -200 - d * 40, 380 + d * 120, 400 + d * 80, 30, null, C.red, 5),
              0,
              1 - d,
            );
        }
      cursor(t, [
        [0.6, 420, 520],
        [1.4, 380, 445],
        [1.5, 380, 445, 1],
        [2.4, 430, 530],
      ]);
    },
  },
  {
    id: 'cert',
    name: '研習證明',
    ic: 'award',
    col: '#a8701a',
    line: '填一次，學員自己下載 PDF。',
    steps: ['按上方「研習證明」，填時數和主辦單位', '確認樣子，按「確認公布」', '學員在手機確認姓名就能下載'],
    draw: (t) => at(500, 345, seg(t, 0, 0.5, back), () => certificate(t), -0.02),
  },
  {
    id: 'pulse',
    name: '節奏回饋與表情',
    ic: 'heart',
    col: '#c4472f',
    line: '太快、跟不上，馬上就知道。',
    steps: ['學員按右下角的愛心按鈕', '選「跟得上／有點快／跟不上」', '控制台看到人數，表情飄上大螢幕'],
    draw: (t) => {
      [
        ['🙂', '跟得上', 18, C.ok],
        ['😅', '有點快', 5, C.gold],
        ['😵', '跟不上', 1, C.red],
      ].forEach(([e, n, v, col], i) => {
        const x = 200 + i * 300;
        at(x, 390, seg(t, i * 0.15, 0.5, back), () => {
          paper(-128, -112, 256, 224, 20);
          T(e, 0, -52 + Math.sin(t * 5 + i) * 5, 74, C.ink, { al: 'center' });
          T(n, 0, 24, 33, C.ink, { al: 'center' });
          T(`${cnt(v, seg(t, 0.6, 2.2))} 人`, 0, 76, 38, col, { al: 'center', w: 900 });
        });
      });
      if (FX.full)
        for (let i = 0; i < 16; i++) {
          const d = (t * 0.34 + rnd(i)) % 1.0;
          at(
            90 + rnd(i + 20) * 820 + Math.sin(d * 9 + i) * 22,
            560 - d * 480,
            0.7 + rnd(i + 3) * 0.5,
            () => T(['👍', '👏', '❤️', '😂', '😮'][i % 5], 0, 0, 52, C.ink, { al: 'center' }),
            0,
            Math.sin(d * Math.PI),
          );
        }
    },
  },
];
const toolBy = Object.fromEntries(TOOLS.map((a) => [a.id, a]));

/* ================= 學員手機 ================= */
const ME = '林怡君';
function phoneHead(people = 24) {
  pic('mascot', 40, 40, 48);
  T('腦洞', 72, 42, 25, C.ink, { w: 900 });
  icon('users', 296, 42, 25, C.muted);
  T(String(people), 316, 42, 21, C.muted);
  T(`${TITLE}・你是 ${ME}`, 20, 88, 18, C.muted, { w: 500 });
}
function phoneWait(people) {
  phoneHead(people);
  pic('waiting', 180, 270, 230);
  T('講師即將開始', 180, 430, 32, C.ink, { al: 'center', w: 900 });
}
/** 掃 QR */
function phoneScan(t) {
  g.fillStyle = '#1f1a16';
  g.fillRect(0, 0, PW, PH);
  at(180, 262, 1 + Math.sin(t * 2) * 0.02, () => qr(-105, -105, 210), Math.sin(t * 1.6) * 0.04);
  const s = 132 - seg(t, 0.3, 0.5) * 8;
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    line(
      [
        [180 + a * s, 262 + b * (s - 42)],
        [180 + a * s, 262 + b * s],
        [180 + a * (s - 42), 262 + b * s],
      ],
      C.yel,
      8,
    );
  const y = 262 + Math.sin(t * 4) * 100;
  rr(62, y - 3, 236, 6, 3, C.yel);
  T('掃描 QR code', 180, 72, 26, C.white, { al: 'center' });
  at(180, 460, seg(t, 1.1, 0.4, back), () => {
    rr(-140, -32, 280, 64, 32, C.yel);
    T('irs.winnie.tw', 0, 0, 27, C.ink, { al: 'center' });
  });
}
function phoneJoin(t, press) {
  pic('mascot', 60, 70, 78);
  T('腦洞', 108, 62, 34, C.ink, { w: 900 });
  T('大家的點子，一起開', 108, 98, 18, C.muted, { w: 500 });
  paper(18, 145, 324, 340, 20);
  T(TITLE, 40, 192, 32, C.ink, { w: 900 });
  T(`加入碼 ${CODE}`, 40, 234, 22, C.muted);
  T('你的名字', 40, 284, 22);
  rr(40, 306, 280, 58, 12, C.white, C.red, 3);
  T(typed(ME, t, 0.3, 5), 56, 335, 27);
  btn(40, 392, 280, 64, '加入', { t, press, size: 29 });
}
/** 投票題；ans：點選項的時間、send：送出的時間 */
function phonePoll(t, ans, send) {
  phoneHead();
  chip(20, 108, '投票', 'poll', '#3f78b0', 20);
  T('今天最想學會哪一招？', 20, 172, 28, C.ink, { w: 900, max: 320 });
  POLL.forEach(([n], i) => {
    const y = 202 + i * 64;
    const on = i === 1 && t >= ans;
    rr(20, y + 3, 320, 54, 13, on ? C.redD : C.line);
    rr(20, y, 320, 54, 13, on ? C.redS : C.surface, on ? C.red : C.line, on ? 4 : 2);
    dot(50, y + 27, 17, on ? C.red : C.s2);
    T('ABCD'[i], 50, y + 27, 19, on ? C.white : C.muted, { al: 'center' });
    T(n, 82, y + 27, 25);
  });
  const done = t > send + 0.25;
  if (done)
    at(180, 490, seg(t, send + 0.25, 0.4, back), () => {
      rr(-160, -29, 320, 58, 14, C.okS);
      icon('quiz', -56, 0, 30, C.ok, 3.4);
      T('已送出', -30, 0, 28, C.ok);
    });
  else btn(20, 462, 320, 58, '送出', { t, press: send, size: 27, off: t < ans });
  tap(t, ans, 180, 294);
  tap(t, send, 180, 492);
}
function sheet(y, h, p, fn) {
  g.fillStyle = `rgba(38,48,58,${0.45 * p})`;
  g.fillRect(0, 0, PW, PH);
  g.save();
  g.translate(0, (1 - p) * (PH - y));
  paper(12, y, 336, h, 20, C.surface, C.line);
  fn();
  g.restore();
}
/** 各工具在學員手機上的樣子 */
const PHONES = {
  wall(t) {
    phoneHead();
    T('提問牆', 20, 135, 32, C.ink, { w: 900 });
    T('匿名提問，講師也不知道是誰問的。', 20, 172, 18, C.muted, { w: 500 });
    rr(20, 196, 320, 112, 14, C.white, C.red, 3);
    Tw(typed('怎麼帶不愛發言的學生？', t, 0.3, 11), 36, 226, 25, 290);
    btn(20, 326, 320, 58, '提問', { t, press: 1.5, size: 27 });
    tap(t, 1.5, 180, 356);
    at(180, 455, seg(t, 1.8, 0.45, back), () => {
      paper(-160, -48, 320, 96, 14);
      T('怎麼帶不愛發言⋯', -140, 0, 23);
      rr(76, -22, 74, 44, 22, '#b0527c');
      T(
        `▲ ${
          3 +
          cnt(
            11,
            seg(t, 2.1, 1.5, (x) => x),
          )
        }`,
        113,
        0,
        20,
        C.white,
        { al: 'center' },
      );
    });
  },
  groups(t) {
    phoneWait(20);
    const p = seg(t, 2.3, 0.45);
    if (p > 0)
      sheet(150, 330, p, () => {
        T('分組結果', 36, 195, 26, C.muted);
        T('你在第 2 組', 36, 258, 46, C.redD, { w: 900 });
        T('組員', 36, 322, 22, C.muted);
        T('徐振宇、葉佳穎、', 36, 362, 27);
        T('劉佩珊', 36, 402, 27);
      });
  },
  timer(t) {
    const left = lerp(300, 0, clamp((t - 0.3) / 4.2));
    phoneHead();
    const col = left > 150 ? C.ok : left > 60 ? C.gold : C.red;
    rr(20, 112, 320, 72, 10, col + '26');
    icon('timer', 54, 148, 34, col, 2.4);
    T('小組討論', 82, 148, 27, col);
    T(mmss(left), 324, 148, 38, col, { al: 'right', w: 900 });
    chip(20, 208, '開放問答卡', 'opentext', '#4f8550', 20);
    T('你們這組的結論是？', 20, 272, 30, C.ink, { w: 900 });
    rr(20, 304, 320, 130, 14, C.white, C.line, 3);
    Tw(typed('先寫下來，再輪流說一個想法。', t, 0.7, 6), 36, 336, 25, 290);
    btn(20, 456, 320, 58, '送出', { size: 27 });
  },
  pick(t) {
    phoneWait(24);
    const p = seg(t, 2.6, 0.45);
    if (p > 0)
      sheet(150, 330, p, () => {
        at(180, 220, seg(t, 2.7, 0.5, back), () => {
          dot(0, 0, 44, C.yel);
          icon('dice', 0, 0, 52, C.ink);
        });
        T('你被抽中了！', 180, 315, 40, C.redD, { al: 'center', w: 900 });
        T('準備分享吧', 180, 364, 25, C.muted, { al: 'center' });
        btn(100, 402, 160, 54, '好', { size: 26 });
      });
  },
  res(t) {
    phoneWait(24);
    const p = seg(t, 2.1, 0.45);
    if (p > 0)
      sheet(190, 280, p, () => {
        T('講師傳給你', 36, 232, 24, C.redD);
        icon('link', 54, 290, 36, C.ink);
        T('課後回饋表單', 82, 290, 33, C.ink, { w: 900 });
        btn(36, 336, 288, 62, '打開', { t, press: 3.6, size: 28 });
        T('稍後也能在「資料」裡找到', 36, 434, 19, C.muted, { w: 500 });
      });
    tap(t, 3.6, 180, 368);
  },
  cert(t) {
    phoneHead();
    T('研習證明', 20, 138, 36, C.ink, { w: 900 });
    at(180, 270, 0.49 * seg(t, 0.1, 0.5, back), () => certificate(t + 1));
    T('證明上的姓名', 20, 396, 21, C.muted);
    T(ME, 160, 396, 25);
    btn(20, 424, 320, 64, '下載研習證明', { ic: 'download', t, press: 2.4, size: 26 });
    tap(t, 2.4, 180, 456);
    if (t > 2.6)
      at(180, 540, seg(t, 2.6, 0.4, back), () => {
        rr(-120, -26, 240, 52, 26, C.okS);
        T('PDF 已下載', 0, 0, 24, C.ok, { al: 'center' });
      });
  },
};

/* ================= 講師控制台 ================= */
const TB = [
  ['提問牆', 'qa'],
  ['計時', 'timer'],
  ['分組', 'users'],
  ['抽籤', 'dice'],
  ['課程資料', 'clip'],
  ['研習證明', 'award'],
  ['大 QR', 'qr'],
];
/**
 * o.agenda：[{ n 名稱, ic, col, st 狀態, a 出現時間 }]、o.sel 選到第幾個、o.center／o.right 中間與右邊的內容、
 * o.press：{ present, next, end, add } 按下的時間
 */
function consoleUI(t, o) {
  const pr = o.press || {};
  g.fillStyle = C.surface;
  g.fillRect(0, 0, CW, 134);
  g.fillStyle = C.line;
  g.fillRect(0, 134, CW, 2);
  pic('mascot', 40, 38, 52);
  T(TITLE, 76, 28, 27, C.ink, { w: 900 });
  T(`加入碼 ${CODE}`, 76, 58, 18, C.muted);
  dot(214, 58, 5, C.ok);
  T(`${o.people || 0} 人`, 226, 58, 18, C.muted);
  btn(560, 14, 116, 50, '投影', { ic: 'present', t, press: pr.present, size: 23 });
  btn(688, 14, 138, 50, '下一步 ▶', { t, press: pr.next, size: 23 });
  btn(838, 14, 148, 50, '結束研習', { ic: 'flag', t, press: pr.end, size: 23 });
  let x = 16;
  TB.forEach(([n, ic]) => {
    const w = 58 + n.length * 20;
    btn(x, 82, w, 40, n, { ic, kind: 'sec', size: 19 });
    x += w + 12;
  });
  T('議程', 18, 162, 24, C.ink, { w: 900 });
  let y = 184;
  (o.agenda || []).forEach((a, i) => {
    const p = seg(t, a.a ?? -9, 0.45, back);
    const on = o.sel === i;
    at(133, y + 38, p, () => {
      paper(-117, -36, 234, 72, 13, on ? C.redS : C.surface, on ? C.red : C.line, 4);
      rr(-105, -24, 40, 40, 9, a.col + '26');
      icon(a.ic, -85, -4, 26, a.col, 2.4);
      T(a.n, -56, -13, 20, C.ink, { max: 164 });
      const col = { 草稿: C.muted, 開放作答: C.ok, 已截止: '#8a5a00', 已公布: C.red }[a.st];
      dot(-50, 16, 5, col);
      T(a.st, -39, 16, 16, col);
    });
    y += 84 * clamp(p);
  });
  btn(16, y + 4, 234, 50, '新增活動', { ic: 'plus', t, press: pr.add, size: 23 });
  o.addY = y + 29;
  if (o.center) o.center();
  if (o.right) {
    paper(730, 154, 254, 470, 16);
    o.right();
  }
}
/** 有新增活動選單的對話框 */
function addMenu(t, a, b, pickAt) {
  const p = seg(t, a, 0.4, back) * (1 - seg(t, b, 0.25, inOut));
  if (p <= 0) return;
  g.fillStyle = `rgba(38,48,58,${0.45 * clamp(p)})`;
  g.fillRect(0, 0, CW, CH);
  at(500, 310, p * 0.98, () => {
    paper(-255, -270, 510, 540, 22);
    T('新增活動', -230, -232, 28, C.ink, { w: 900 });
    icon('x', 222, -232, 28);
    ACTS.forEach((k, i) => {
      const x = -230 + (i % 3) * 157;
      const y = -200 + Math.floor(i / 3) * 152;
      const hot = i === 0 && t > pickAt - 0.5;
      at(x + 72, y + 68, seg(t, a + 0.15 + i * 0.04, 0.35, back), () => {
        paper(-72, -68, 145, 136, 14, hot ? C.redS : C.surface, hot ? C.red : C.line, 4);
        rr(-28, -50, 56, 56, 12, k.col + '26');
        icon(k.ic, 0, -22, 38, k.col, 2.2);
        T(k.name, 0, 36, 24, C.ink, { al: 'center', max: 132 });
      });
      if (i === 0) ring(x + 72, y + 68, 145, 136, t - pickAt);
    });
  });
}
