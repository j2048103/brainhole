// 安裝精靈的畫面。一個畫面只做一件事，做完自動到下一步
const pass = location.hash.slice(1);
const main = document.getElementById('main');
let S = null;
/** Cloudflare 的登入狀態：null 是還沒查 */
let cf = null;

/** 建立元素；文字一律當純文字放進去 */
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const p = (...t) => h('p', {}, ...t);
const link = (href, text, cls = 'btn') =>
  h('a', { href, target: '_blank', rel: 'noopener', className: cls }, text);
const row = (...k) => h('div', { className: 'row' }, ...k);
const btn = (text, onclick, className = '') => h('button', { type: 'button', onclick, className }, text);

async function call(name, body) {
  const r = await fetch('/do/' + name, {
    method: 'POST',
    headers: { 'x-pass': pass },
    body: JSON.stringify(body ?? {}),
  }).catch(() => {
    throw { error: '安裝精靈的視窗被關掉了。請重新雙擊「開始安裝」，會接著上次的地方繼續。' };
  });
  const data = await r.json();
  if (data.state) S = { ...S, ...data.state };
  if (!r.ok) throw data;
  return data;
}
const getState = () => fetch('/state', { headers: { 'x-pass': pass } }).then((r) => r.json());

const STEPS = ['名字和樣子', 'Cloudflare', '網址', '上線', '通行碼'];
function show(step, ...kids) {
  document
    .getElementById('steps')
    .replaceChildren(
      ...(step ? STEPS : []).map((t, i) =>
        h('li', { className: i + 1 === step ? 'now' : i + 1 < step ? 'ok' : '' }, t),
      ),
    );
  main.replaceChildren(...kids.flat().filter(Boolean));
  scrollTo(0, 0);
  main.querySelector('h1')?.setAttribute('tabindex', '-1');
  main.querySelector('h1')?.focus({ preventScroll: true });
}

/** after：需要換 Cloudflare 帳號時，登入後要接著做的事 */
function problem(e, again, after) {
  main.querySelector('.err')?.remove();
  const text = `我正在安裝「腦洞」（放在自己 Cloudflare 帳號的研習互動網站），安裝精靈出現這個訊息：\n${e.error}\n${e.detail ?? ''}\n我不會寫程式，請用繁體中文，一次一個步驟告訴我要怎麼做。`;
  const box = h(
    'div',
    { className: 'err', role: 'alert' },
    h('b', {}, e.error ?? '發生沒有預期的錯誤。'),
    h(
      'div',
      { className: 'row', style: 'margin-top:12px' },
      again && btn('再試一次', again),
      after && /另一個 Cloudflare/.test(e.error) && btn('換一個 Cloudflare 帳號', () => switchAccount(after)),
      e.detail && copyButton(text, '複製訊息去問 AI 助理'),
    ),
    e.detail && h('details', {}, h('summary', {}, '看原始訊息'), h('pre', {}, e.detail)),
  );
  main.append(box);
  box.scrollIntoView({ block: 'nearest' });
}
function copyButton(text, label = '複製') {
  const b = btn(label, async () => {
    await navigator.clipboard.writeText(text);
    b.textContent = '已複製';
    setTimeout(() => (b.textContent = label), 1500);
  });
  return b;
}
const copyRow = (text) => h('div', { className: 'copy' }, h('code', {}, text), copyButton(text));

/** 做一件要等的事：按鈕先鎖住，顯示正在做什麼；失敗就留在原畫面說明原因 */
async function work(text, job, extra) {
  main.querySelector('.err')?.remove();
  main.querySelector('.wait')?.remove();
  const locked = [...main.querySelectorAll('button, input')].filter((x) => !x.disabled);
  locked.forEach((x) => (x.disabled = true));
  const more = h('div', {});
  const box = h('div', { className: 'wait', role: 'status' }, h('div', {}, h('b', {}, text), more));
  main.append(box);
  box.scrollIntoView({ block: 'nearest' });
  const timer = extra && setInterval(async () => extra(await getState().catch(() => ({})), more), 1500);
  try {
    return await job();
  } finally {
    clearInterval(timer);
    box.remove();
    locked.forEach((x) => (x.disabled = false));
  }
}
const run = async (text, job, then, extra) => {
  try {
    const r = await work(text, job, extra);
    await then?.(r);
  } catch (e) {
    problem(e.error ? e : { error: '發生沒有預期的錯誤。', detail: String(e.stack ?? e) });
  }
};

/* ---------- 接著做還沒完成的事 ---------- */

function next() {
  const s = S.settings;
  if (s.siteUrl && s.login) return S.update ? update() : menu();
  if (!s.look) return S.old ? oldFound() : welcome();
  if (!cf?.loggedIn) return cloudflare();
  if (!s.siteUrl) return s.worker && s.subdomain && s.started ? publish() : address();
  return key();
}

function welcome() {
  show(
    0,
    h('h1', {}, '架一個你自己的腦洞'),
    p(
      '投票、文字雲、便利貼白板都有的研習互動網站，學員掃 QR Code 就能加入。照著畫面一步一步做，大約 15 分鐘，不用會寫程式，也不用付錢。',
    ),
    h(
      'div',
      { className: 'card' },
      h('b', {}, '開始前準備這兩樣'),
      h(
        'ul',
        {},
        h('li', {}, '一個 Email 信箱。等一下註冊 Cloudflare 要收信，網站會放在那裡。'),
        h('li', {}, '穩定的網路。會下載約 250 MB 的工具，請用 Wi-Fi，不要用手機流量。'),
      ),
    ),
    p('中途可以關掉。下次再雙擊「開始安裝」，會從上次的地方繼續。'),
    row(btn('開始', look, 'main'), btn('我以前裝過，只是換了電腦或資料夾', recover, 'plain')),
  );
}
function oldFound() {
  show(
    0,
    h('h1', {}, `找到你之前裝的「${S.old.name}」`),
    p('要把它更新到這個新版本嗎？網址、名字、通行碼、場次和學員作答都會保留。'),
    h('div', { className: 'address' }, S.old.siteUrl),
    row(
      btn('更新它', () => run('正在讀取原本的設定', () => call('adopt'), next), 'main'),
      btn('不是，我要另外架一個新的', welcome, 'plain'),
    ),
  );
}

/* ---------- 1 名字和樣子 ---------- */

const SIZES = [
  ['favicon-32', 32, false],
  ['apple-touch-icon', 180, true],
  ['icon-192', 192, false],
  ['icon-512', 512, false],
  ['icon-maskable-512', 512, true],
];
/** 用使用者的圖片或一兩個字做出每種大小的圖示 */
function makeIcons({ image, word, color }) {
  const out = {};
  for (const [name, n, full] of SIZES) {
    const c = h('canvas', { width: n, height: n });
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (!full) {
      g.beginPath();
      g.roundRect(0, 0, n, n, n * 0.22);
      g.clip();
    }
    // 手機會把主畫面圖示的邊緣裁掉，內容要縮在中間
    const k = name.includes('maskable') ? 0.76 : 1;
    if (image) {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, n, n);
      const side = Math.min(image.width, image.height);
      g.drawImage(
        image,
        (image.width - side) / 2,
        (image.height - side) / 2,
        side,
        side,
        (n * (1 - k)) / 2,
        (n * (1 - k)) / 2,
        n * k,
        n * k,
      );
    } else {
      g.fillStyle = color;
      g.fillRect(0, 0, n, n);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${n * k * ([...word].length > 1 ? 0.42 : 0.6)}px "Microsoft JhengHei","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif`;
      g.fillText(word, n / 2, n * 0.53);
    }
    out[name] = c.toDataURL('image/png');
  }
  return out;
}

function look() {
  const s = S.settings;
  const again = !!s.siteUrl;
  const f = s.footer;
  let theme = s.theme;
  let kind = 'keep';
  let image = null;
  const field = (label, hint, value, props = {}) => {
    const input = h('input', { type: 'text', value, ...props });
    return [h('label', {}, label, hint && h('small', {}, hint), input), input];
  };
  const [nameL, name] = field('網站的名字', '例如「王老師的研習」。學員打開網頁時會看到。', s.name, {
    maxLength: 20,
  });
  const [enL, en] = field('英文名字（可以不填）', '', s.en, { maxLength: 24 });
  const [wordL, word] = field('放哪一兩個字', '', [...s.name][0], { maxLength: 4 });
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
  const preview = h('img', { src: '/icon-192.png', width: 56, height: 56, alt: '目前的圖示' });
  const title = h('b', {});
  const bar = h('div', { className: 'look' }, preview, title);
  const colors = h(
    'div',
    { className: 'swatches', role: 'group', 'aria-label': '顏色' },
    S.themes.map((t) =>
      h(
        'button',
        { type: 'button', onclick: () => ((theme = t.id), draw()), 'data-id': t.id },
        h('i', { style: 'background:' + t.main }),
        t.name,
      ),
    ),
  );
  const KINDS = [
    ['keep', s.icon ? '維持現在的圖示' : '用內建圖示'],
    ['image', '用我的圖片'],
    ['word', '用一兩個字'],
    s.icon && ['kit', '改回內建圖示'],
  ].filter(Boolean);
  const kinds = h(
    'div',
    { className: 'swatches', role: 'group', 'aria-label': '圖示' },
    KINDS.map(([id, label]) =>
      h(
        'button',
        {
          type: 'button',
          'data-id': id,
          style: 'padding:4px 16px',
          onclick: () => {
            if (id === 'image') return file.click();
            kind = id;
            draw();
          },
        },
        label,
      ),
    ),
  );
  const main_ = () => S.themes.find((t) => t.id === theme).main;
  const icons = () =>
    kind === 'image'
      ? makeIcons({ image })
      : kind === 'word'
        ? makeIcons({ word: [...word.value.trim()].slice(0, 2).join('') || '腦', color: main_() })
        : kind === 'kit'
          ? null
          : undefined;
  const draw = () => {
    bar.style.setProperty('--c', main_());
    title.textContent = [name.value.trim() || '網站的名字', en.value.trim()].filter(Boolean).join(' ');
    for (const b of colors.children) b.setAttribute('aria-pressed', b.dataset.id === theme);
    for (const b of kinds.children) b.setAttribute('aria-pressed', b.dataset.id === kind);
    wordL.hidden = kind !== 'word';
    preview.src = icons()?.['icon-192'] ?? '/icon-192.png';
  };
  file.onchange = async () => {
    if (!file.files[0]) return;
    try {
      image = await createImageBitmap(file.files[0]);
      kind = 'image';
      draw();
    } catch {
      problem({ error: '這張圖片讀不出來，請換一張 PNG 或 JPG。' });
    }
  };
  for (const i of [name, en, word]) i.oninput = draw;

  const showF = h('input', { type: 'checkbox', checked: f.show });
  const [badgeL, badge] = field('標籤文字', '例如「王老師的教學實驗室」', f.badge, { maxLength: 40 });
  const [emojiL, emoji] = field('標籤前的小圖案（可以不填）', '', f.emoji || '✨', { maxLength: 8 });
  const [copyL, copy] = field('版權文字（可以不填）', '', f.copy || `© ${new Date().getFullYear()}`, {
    maxLength: 60,
  });
  const [linkL, url] = field('點標籤要打開的網址（可以不填）', '以 https:// 開頭', f.link, {
    maxLength: 300,
  });
  const footer = h('div', { hidden: !f.show }, badgeL, emojiL, copyL, linkL);
  const credit = h('input', { type: 'checkbox', checked: s.credit });
  showF.onchange = () => (footer.hidden = !showF.checked);

  const submit = (e) => {
    e.preventDefault();
    const body = {
      name: name.value,
      en: en.value,
      theme,
      icons: icons(),
      credit: credit.checked,
      footer: {
        show: showF.checked,
        badge: badge.value,
        emoji: emoji.value,
        copy: copy.value,
        link: url.value,
      },
    };
    run(
      '正在存',
      () => call('look', body),
      () => (again ? publish() : next()),
    );
  };
  show(
    again ? 0 : 1,
    h('h1', {}, again ? '改名字和樣子' : '幫網站取名字'),
    p('不知道要填什麼可以直接按下一步，之後隨時能改。'),
    h(
      'form',
      { onsubmit: submit },
      bar,
      nameL,
      enL,
      h('label', {}, '顏色', h('small', {}, '網站平常的顏色，每場研習可以另外挑。')),
      colors,
      h('label', {}, '圖示', h('small', {}, '瀏覽器分頁和手機主畫面上的小圖。')),
      kinds,
      file,
      wordL,
      h(
        'details',
        { open: f.show || !s.credit },
        h('summary', {}, '網頁最下面放自己的標籤（可以跳過）'),
        h('label', { style: 'font-weight:400' }, showF, ' 要放'),
        footer,
        h('label', { style: 'font-weight:400' }, credit, ' 顯示一行小字「使用開源專案「腦洞」製作」'),
      ),
      row(
        h('button', { className: 'main' }, again ? '存好並更新網站' : '下一步'),
        again && btn('取消', menu, 'plain'),
      ),
    ),
  );
  draw();
}

/* ---------- 2 Cloudflare ---------- */

const downloading = (st, more) => {
  if (st.busy) more.replaceChildren(p('第一次要下載約 250 MB，大約 1 到 5 分鐘。這段時間不用做任何事。'));
};
async function cloudflare(then = next) {
  const title = h('h1', {}, '準備放網站的地方');
  const about = p('網站會放在 Cloudflare，一家很多網站都在用的公司。免費方案就夠用，不用填信用卡。');
  // 先看這台電腦是不是已經登入過
  if (cf === null) {
    show(2, title, about);
    try {
      cf = await work('正在準備工具', () => call('check'), downloading);
    } catch (e) {
      return problem(e, () => cloudflare(then), then);
    }
    return cf.loggedIn ? afterLogin(then) : cloudflare(then);
  }
  show(
    2,
    title,
    about,
    row(
      btn('我還沒有帳號', () => signup(then), 'main'),
      btn('我已經有帳號', () => signin(then)),
    ),
  );
}
const switchAccount = (then) =>
  run(
    '正在登出',
    () => call('logout'),
    () => ((cf = { loggedIn: false, accounts: [] }), signin(then)),
  );
function signup(then) {
  show(
    2,
    h('h1', {}, '註冊 Cloudflare'),
    h(
      'ol',
      { className: 'do' },
      h(
        'li',
        {},
        p('打開註冊頁，填 Email 和密碼，按「Sign up」（註冊）。也可以直接用 Google 帳號註冊。'),
        link('https://dash.cloudflare.com/sign-up', '打開註冊頁'),
      ),
      h('li', {}, p('到信箱找 Cloudflare 寄來的信，按信裡的連結完成驗證。沒看到的話，找一下垃圾信件。')),
      h('li', {}, p('註冊後如果問你要做什麼，或要你加入網域，都不用理會，直接回到這裡。')),
    ),
    row(
      btn('註冊好了，也驗證過 Email', () => signin(then), 'main'),
      btn('回上一步', () => cloudflare(then), 'plain'),
    ),
  );
}
function signin(then) {
  show(
    2,
    h('h1', {}, '讓安裝精靈幫你上傳網站'),
    h(
      'ol',
      { className: 'do' },
      h('li', {}, p('按下面的按鈕，會打開 Cloudflare 的網頁。需要的話先登入。')),
      h('li', {}, p('網頁會列出一長串英文權限，拉到最下面，按「Allow」（允許）。')),
      h('li', {}, p('看到英文說完成了，就回到這個頁面，會自動繼續。')),
    ),
    row(
      btn(
        '打開 Cloudflare 授權頁',
        () =>
          run(
            '等你在 Cloudflare 的網頁按「Allow」',
            () => call('login'),
            (r) => ((cf = { loggedIn: true, accounts: r.accounts }), afterLogin(then)),
            (st, more) => {
              if (st.loginUrl)
                more.replaceChildren(p('網頁沒有自動打開嗎？', link(st.loginUrl, '按這裡打開', '')));
            },
          ),
        'main',
      ),
      btn('回上一步', () => cloudflare(then), 'plain'),
    ),
    p(h('span', { className: 'soft' }, '這個授權只存在你的電腦裡，不會傳給別人。')),
  );
}
function afterLogin(then) {
  if (cf.accounts.length === 1 || S.settings.picked) return then();
  show(
    2,
    h('h1', {}, '網站要放在哪個帳戶？'),
    p('你的 Cloudflare 登入可以使用這幾個帳戶。'),
    h(
      'div',
      { className: 'menu' },
      cf.accounts.map((a) =>
        btn(a.name, () =>
          run(
            '正在切換',
            () => call('account', { id: a.id }),
            () => ((cf.accounts = [a]), then()),
          ),
        ),
      ),
    ),
  );
}

/* ---------- 3 網址 ---------- */

const slug = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
async function address() {
  const s = S.settings;
  show(3, h('h1', {}, '決定網址'));
  let known = '';
  try {
    known = (await work('正在讀取你的帳號', () => call('account', { id: s.accountId }))).subdomain;
  } catch (e) {
    return problem(e, address);
  }
  const worker = h('input', {
    type: 'text',
    value: s.worker || slug(s.en) || 'my-ideas',
    maxLength: 40,
    spellcheck: false,
  });
  const sub = h('input', {
    type: 'text',
    value: '',
    maxLength: 60,
    spellcheck: false,
    placeholder: '例如 wang-teacher',
  });
  const url = h('div', { className: 'address' });
  const draw = () => {
    url.replaceChildren(
      '你的網址會是：',
      h('b', {}, `https://${worker.value || '網站代號'}.${known || sub.value || '你的名字'}.workers.dev`),
    );
  };
  worker.oninput = sub.oninput = draw;
  show(
    3,
    h('h1', {}, '決定網址'),
    p('只能用小寫英文、數字和減號。學員平常掃 QR Code 進來，不用自己打這串網址。'),
    h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          run(
            '正在確認這個網址能不能用',
            () => call('address', { worker: worker.value, sub: sub.value }),
            publish,
          );
        },
      },
      h('label', {}, '網站代號', h('small', {}, '網址的第一段'), worker),
      !known &&
        h(
          'label',
          {},
          '你的英文名字或學校簡稱',
          h('small', {}, '網址的第二段。整個 Cloudflare 帳號共用，之後不容易改，請想好再填。'),
          sub,
        ),
      url,
      row(h('button', { className: 'main' }, '用這個網址')),
    ),
  );
  draw();
}

/* ---------- 4 上線 ---------- */

function publish() {
  const again = !!S.settings.login;
  show(again ? 0 : 4, h('h1', {}, again ? '正在更新網站' : '正在把網站放上網路'), p('請不要關掉這個頁面。'));
  const go = async () => {
    try {
      await work('上傳中，大約 1 分鐘', () => call('deploy'), downloading);
      const { ok } = await work('等網站準備好。新的網址第一次可能要等幾分鐘', () => call('ready'));
      if (!ok)
        throw {
          error:
            '網站已經上傳，但還打不開。新網址有時要等 10 分鐘左右，請過一會兒再按「再試一次」。學校的網路也可能擋住新網址，可以換手機網路試試。',
        };
      if (again) finished('網站更新好了');
      else next();
    } catch (e) {
      // 登入過期：重新登入後接著上傳
      if (/重新登入/.test(e.error ?? '')) {
        cf = null;
        return signin(publish);
      }
      problem(
        e.error ? e : { error: '發生沒有預期的錯誤。', detail: String(e.stack ?? e) },
        publish,
        publish,
      );
    }
  };
  void go();
}

/* ---------- 5 通行碼 ---------- */

function suggest() {
  // 不用容易看錯的字
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(10));
  const s = [...r].map((x) => abc[x % abc.length]).join('');
  return s.slice(0, 5) + '-' + s.slice(5);
}
function key() {
  const s = S.settings;
  const change = !!s.login;
  const input = h('input', {
    type: 'text',
    className: 'key',
    value: suggest(),
    maxLength: 64,
    spellcheck: false,
    autocomplete: 'off',
    'aria-label': '講師通行碼',
  });
  show(
    change ? 0 : 5,
    h('h1', {}, change ? '換一個講師通行碼' : '設定講師通行碼'),
    p('講師要輸入通行碼才能開場次。學員用加入碼進來，不需要它。'),
    p('可以用這組，也可以改成自己記得住的，至少 8 個字。'),
    h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          const k = input.value;
          run(
            '正在設定，並實際登入一次確認可以用',
            () => call('key', { key: k }),
            () => finished(change ? '通行碼換好了' : '完成，可以開場了', k),
          );
        },
      },
      input,
      row(
        copyButtonOf(input),
        btn('換一組', () => (input.value = suggest()), 'plain'),
      ),
      h(
        'div',
        { className: 'card' },
        h('b', {}, '請現在就抄下來或拍照。'),
        p('安裝精靈不會記住它。忘記的話，再打開安裝精靈設定一組新的就好，資料不會不見。'),
        change && p('換了以後，已經登入的講師都要用新的通行碼再登入一次。請避開研習時間。'),
        s.login === 'google' &&
          p(
            '這會關掉 Google 登入。用 Google 登入時建立的場次會暫時看不到，改回 Google 登入就會再出現，不會刪掉。',
          ),
      ),
      row(h('button', { className: 'main' }, '抄好了，用這組'), change && btn('取消', menu, 'plain')),
    ),
  );
}
const copyButtonOf = (input) => {
  const b = btn('複製', async () => {
    await navigator.clipboard.writeText(input.value);
    b.textContent = '已複製';
    setTimeout(() => (b.textContent = '複製'), 1500);
  });
  return b;
};

/* ---------- 完成與選單 ---------- */

function siteCard(k) {
  const { siteUrl } = S.settings;
  const q = qrcode(0, 'M');
  q.addData(siteUrl);
  q.make();
  const qr = h('div', { className: 'qr', role: 'img', 'aria-label': '網站的 QR Code' });
  qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return h(
    'div',
    { className: 'card done' },
    h(
      'div',
      {},
      h('b', {}, '你的網站'),
      copyRow(siteUrl),
      k && p('講師通行碼：', h('b', {}, k)),
      h(
        'div',
        { className: 'row', style: 'margin-top:14px' },
        link(siteUrl + '/host', '打開講師登入頁', 'btn main'),
      ),
    ),
    qr,
  );
}
function finished(title, k) {
  show(
    0,
    h('h1', {}, title),
    siteCard(k),
    h('h2', {}, '接下來'),
    h(
      'ol',
      { className: 'do' },
      h(
        'li',
        {},
        p(
          S.settings.login === 'google' ? '用 Google 帳號登入，' : '用通行碼登入，',
          '取個場次名稱，挑一個範本，按「建立」。',
        ),
      ),
      h('li', {}, p('按「投影」把畫面放上大螢幕，學員掃 QR Code 或輸入 6 碼加入碼。')),
      h(
        'li',
        {},
        p('第一次正式用之前，先用手機連現場的 Wi-Fi 打開看看。有些學校會擋新網站，要請資訊組放行。'),
      ),
      S.settings.login === 'google' &&
        h(
          'li',
          {},
          p(
            '想把學員照片和講義存到自己的 Google 雲端硬碟，登入後按「後台管理」，在「儲存空間」按「連接 Google 雲端硬碟」。',
          ),
        ),
    ),
    p('九種活動、分組、計時器怎麼用，都寫在網站的', link(S.settings.siteUrl + '/help', '使用說明', ''), '。'),
    p(`網址也存在安裝資料夾的「我的網站資訊.txt」。這個資料夾請留著，之後要改設定或更新都用它。`),
    row(btn('其他設定', menu), quitButton()),
  );
}
const quitButton = () =>
  btn(
    '關閉安裝精靈',
    async () => {
      await call('quit').catch(() => {});
      show(0, h('h1', {}, '已經關閉'), p('可以關掉這個頁面和黑色的視窗了。'));
    },
    'plain',
  );

function menu() {
  const google = S.settings.login === 'google';
  const item = (title, text, onclick, cls = '') =>
    h('button', { type: 'button', onclick, className: cls }, title, h('small', {}, text));
  show(
    0,
    h('h1', {}, S.settings.name),
    siteCard(),
    h(
      'div',
      { className: 'menu' },
      S.update && item('更新到新版', '網址、名字、場次和學員作答都會保留', update, 'new'),
      item('改名字、顏色、圖示、頁尾', '改好會自動更新網站', look),
      google
        ? item('改回通行碼登入', 'Google 登入出問題時可以用', key)
        : item('換通行碼', '忘記了也按這裡', key),
      item(
        google ? '重新設定 Google 登入' : '改用 Google 帳號登入（選用）',
        '好幾位講師一起用、各自管理場次，或想把檔案存到自己的雲端硬碟時才需要，約 15 分鐘',
        google1,
      ),
      item('重新上傳網站', '網站怪怪的時候試試看，資料不會不見', publish),
    ),
    row(quitButton()),
  );
}
function update() {
  show(
    0,
    h('h1', {}, '有新版，要更新網站嗎？'),
    p(`「${S.settings.name}」的網址、名字、顏色、登入方式、場次和學員作答都會保留。`),
    p('大約 1 分鐘。更新時正在用的人會斷線幾秒再自動連回來，建議避開研習時間。'),
    row(btn('現在更新', publish, 'main'), btn('先不要', menu, 'plain')),
  );
}

/* ---------- Google 登入（選用） ---------- */

const G = 'https://console.cloud.google.com/';
const steps = (...li) =>
  h(
    'ol',
    { className: 'do' },
    li.map((x) => h('li', {}, x)),
  );
const googleHead = (n, t) => [
  h('p', { className: 'soft' }, `Google 登入　第 ${n} 頁，共 5 頁`),
  h('h1', {}, t),
];
const nav = (prev, nextFn) => row(btn('做好了，下一頁', nextFn, 'main'), btn('回上一頁', prev, 'plain'));
function google1() {
  show(
    0,
    googleHead(1, '在 Google 建立專案'),
    p('這是 Google 規定的手續，免費，只要做一次。做到一半不想做了可以隨時離開，現在的登入方式不會變。'),
    steps(
      [
        p('打開 Google 的頁面，用你的 Gmail 登入。第一次會要你同意條款。'),
        link(G + 'projectcreate', '打開建立專案頁'),
      ],
      p('專案名稱隨便填，例如「my ideas」，按「建立」。'),
      p('等右上角的鈴鐺通知說建立好了，確認畫面左上角顯示的是這個專案。'),
    ),
    nav(menu, google2),
  );
}
function google2() {
  show(
    0,
    googleHead(2, '填登入畫面的資料'),
    steps(
      [p('打開這一頁，按「開始」。'), link(G + 'auth/overview', '打開登入畫面設定')],
      [p('應用程式名稱填網站的名字，支援電子郵件選你的 Gmail，按「下一步」。'), copyRow(S.settings.name)],
      p('目標對象選「外部」，按「下一步」。'),
      p('聯絡資訊填你的 Gmail，按「下一步」，勾選同意，按「建立」。'),
    ),
    nav(google1, googlePublish),
  );
}
function googlePublish() {
  const url = S.settings.siteUrl;
  show(
    0,
    googleHead(3, '填網站網址，然後發布'),
    steps(
      [
        p('打開「品牌」頁，「應用程式首頁」貼上這一行：'),
        link(G + 'auth/branding', '打開品牌頁'),
        copyRow(url + '/'),
      ],
      [p('「應用程式隱私權政策連結」貼上這一行（你的網站已經有這一頁）：'), copyRow(url + '/privacy')],
      [
        p('「已授權網域」如果沒有這一行，按「新增網域」貼上：'),
        copyRow(new URL(url).hostname.split('.').slice(-3).join('.')),
      ],
      p('不要上傳標誌，不然要等 Google 審查。按「儲存」，出現「操作失敗」的話再按一次。'),
      [p('打開目標對象頁，按「發布應用程式」，再按「確認」。'), link(G + 'auth/audience', '打開目標對象頁')],
    ),
    h(
      'div',
      { className: 'card' },
      p(
        '「發布應用程式」還是灰的，也可以先用：在同一頁的「測試使用者」加入你和其他講師的 Gmail，就能登入。只是雲端硬碟每 7 天要重新連接一次，之後能發布就不用了。',
      ),
    ),
    nav(google2, google3),
  );
}
function google3() {
  show(
    0,
    googleHead(4, '建立用戶端，下載檔案'),
    steps(
      [
        p('打開這一頁，應用程式類型選「網頁應用程式」。'),
        link(G + 'auth/clients/create', '打開建立用戶端頁'),
      ],
      [
        p('找到「已授權的重新導向 URI」（不是上面的「JavaScript 來源」），按「新增 URI」，貼上這一行：'),
        copyRow(S.back),
      ],
      p('按「建立」。跳出的視窗裡按「下載 JSON」。這個視窗關掉就不能再下載，要重新建立。'),
      [
        p('想把學員照片和講義存到自己的 Google 雲端硬碟，再打開這一頁按「啟用」。不需要就跳過。'),
        link(G + 'apis/library/drive.googleapis.com', '打開雲端硬碟 API'),
      ],
    ),
    nav(googlePublish, google4),
  );
}
function google4() {
  let text = '';
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const pick = btn('選擇下載的 JSON 檔', () => file.click());
  file.onchange = async () => {
    if (!file.files[0]) return;
    text = await file.files[0].text();
    pick.textContent = '已選：' + file.files[0].name.slice(0, 28);
  };
  const email = h('input', { type: 'email', required: true, autocomplete: 'email' });
  show(
    0,
    googleHead(5, '交給安裝精靈'),
    h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!text) return problem({ error: '請先選剛才從 Google 下載的檔案。' });
          run(
            '正在跟 Google 確認，並更新網站',
            () => call('google', { file: text, email: email.value }),
            () => finished('Google 登入設定好了'),
          );
        },
      },
      h('label', {}, '剛才下載的檔案', h('small', {}, '在「下載」資料夾，檔名開頭是 client_secret')),
      h('div', { style: 'margin-top:8px' }, pick),
      file,
      h('label', {}, '你的 Gmail', h('small', {}, '這個帳號會是最高管理者，可以決定還有誰能開場次。'), email),
      h(
        'div',
        { className: 'card' },
        p('按下去之後，通行碼會失效，已經登入的講師要改用 Google 登入。用通行碼時建立的場次會歸到你的帳號。'),
        p('設定好後，請把下載的檔案刪掉，裡面有密鑰，不要傳給別人。'),
      ),
      row(h('button', { className: 'main' }, '改用 Google 登入'), btn('回上一頁', google3, 'plain')),
    ),
  );
}

/* ---------- 換電腦：找回以前的網站 ---------- */

function recover() {
  const find = async () => {
    show(0, h('h1', {}, '找回以前的網站'));
    let sites;
    try {
      ({ sites } = await work('正在你的 Cloudflare 帳號裡找', () => call('mine')));
    } catch (e) {
      return problem(e, find);
    }
    show(
      0,
      h('h1', {}, sites.length ? '是哪一個網站？' : '這個帳號裡沒有腦洞網站'),
      p(
        sites.length
          ? '選好後會讀回名字和樣子。場次和學員作答都在 Cloudflare，不會動到。'
          : '可能是用另一個 Email 註冊的。可以換帳號再找一次。',
      ),
      h(
        'div',
        { className: 'menu' },
        sites.map((x) =>
          btn(`${x.name}（${x.worker}）`, () =>
            run('正在讀回設定', () => call('recover', { worker: x.worker }), next),
          ),
        ),
      ),
      row(
        btn('換一個 Cloudflare 帳號', () => switchAccount(find)),
        btn('重新架一個', () => look(), 'plain'),
      ),
    );
  };
  if (cf?.loggedIn) afterLogin(find);
  else cloudflare(find);
}

/* ---------- 開始 ---------- */

try {
  S = await getState();
  if (S.error) throw S;
  next();
} catch (e) {
  show(0, h('h1', {}, '請重新打開安裝精靈'));
  problem({ error: e.error ?? '這個頁面已經失效。請關掉它，重新雙擊「開始安裝」。' });
}
