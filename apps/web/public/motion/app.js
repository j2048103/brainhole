/* 播放器與網頁互動 */
'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const save = (k, v) => {
    try {
      localStorage.setItem('bh-guide-' + k, v);
    } catch {
      /* 不能存就算了 */
    }
  };
  const load = (k) => {
    try {
      return localStorage.getItem('bh-guide-' + k);
    } catch {
      return null;
    }
  };
  const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    play: SVG('M7 5l12 7-12 7z'),
    pause: SVG('M8 5v14M16 5v14').replace('<svg', '<svg style="stroke-width:5"'),
    on: SVG('M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'),
    off: SVG('M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5'),
  };

  const film = $('film');
  const stage = $('stage');
  const player = $('player');
  const ctx = film.getContext('2d');
  let time = FILM[0].poster;
  let playing = false;
  let started = false;
  let speed = 1;
  let cur = -1;
  let tall = false;
  let dirty = true;
  let stageSeen = true;

  /* ---------- 大小 ---------- */
  function layout() {
    const maxed = player.classList.contains('max') || document.fullscreenElement === player;
    tall = maxed
      ? stage.clientHeight > stage.clientWidth * 1.05
      : innerWidth < 720 && innerHeight > innerWidth;
    stage.classList.toggle('tall', tall);
    const vw = tall ? 900 : 1600;
    const vh = tall ? 1350 : 900;
    const css = Math.min(stage.clientWidth, (stage.clientHeight * vw) / vh);
    const k = Math.min((css * Math.min(devicePixelRatio || 1, 2)) / vw, 1.4);
    film.width = Math.round(vw * k);
    film.height = Math.round(vh * k);
    dirty = true;
  }
  new ResizeObserver(layout).observe(stage);
  addEventListener('resize', layout);

  /* ---------- 段落與進度條 ---------- */
  const track = $('track');
  track.setAttribute('aria-valuemax', String(Math.round(TOTAL)));
  track.innerHTML = FILM.map((s) => `<i style="flex:${s.dur}"></i>`).join('');
  const segs = [...track.children];
  $('chapters').innerHTML = FILM.map(
    (s, i) => `<li><button type="button" data-i="${i}"><canvas></canvas><span>${s.name}</span></button></li>`,
  ).join('');
  const chBtns = [...$('chapters').querySelectorAll('button')];
  chBtns.forEach((b) =>
    b.addEventListener('click', () => {
      go(FILM[+b.dataset.i].start + 0.001);
      play();
      const r = stage.getBoundingClientRect();
      if (r.top < 0) $('hero').scrollIntoView();
    }),
  );
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  let shown = '';
  function ui() {
    const i = sceneAt(time);
    segs.forEach((e, k) =>
      e.style.setProperty('--p', (started ? clamp((time - FILM[k].start) / FILM[k].dur) : 0).toFixed(3)),
    );
    const s = `${fmt(started ? time : 0)} / ${fmt(TOTAL)}`;
    if (s !== shown) {
      $('time').textContent = shown = s;
      track.setAttribute('aria-valuenow', String(Math.round(time)));
      track.setAttribute('aria-valuetext', `${FILM[i].name} ${fmt(time)}`);
    }
    if (i !== cur) {
      cur = i;
      const f = FILM[i];
      $('hero').style.backgroundColor = f.bg;
      $('hero').style.color = f.fg || '#fff';
      stage.style.backgroundColor = f.bg;
      document.querySelector('meta[name=theme-color]').content = f.bg;
      $('now').textContent = f.name;
      chBtns.forEach((b, k) =>
        k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'),
      );
      const li = chBtns[i].parentElement;
      const ol = $('chapters');
      if (ol.scrollWidth > ol.clientWidth)
        ol.scrollTo({ left: li.offsetLeft - ol.clientWidth / 2 + li.clientWidth / 2, behavior: 'smooth' });
    }
  }

  /* ---------- 播放 ---------- */
  function go(t) {
    started = true;
    time = clamp(t, 0, TOTAL - 0.01);
    dirty = true;
  }
  function setPlaying(v) {
    playing = v;
    $('play').innerHTML = v ? I.pause : I.play;
    $('play').setAttribute('aria-label', v ? '暫停' : '播放');
    $('bigplay').hidden = v;
    $('bigplay').classList.toggle('first', !started);
    $('soundHint').hidden = !v || Sound.on;
    v ? Sound.play() : Sound.pause();
    dirty = true;
  }
  function play() {
    if (!started || time >= TOTAL - 0.05) go(0);
    setPlaying(true);
  }
  function sound(v) {
    Sound.set(v);
    if (!playing) Sound.pause();
    $('sound').innerHTML = Sound.on ? I.on : I.off;
    $('sound').setAttribute('aria-label', Sound.on ? '關掉聲音' : '打開聲音');
    $('soundHint').hidden = !playing || Sound.on;
    save('mute', Sound.on ? '' : '1');
  }
  /** 使用者按下播放：第一次順便開聲音（瀏覽器規定要點過才能出聲） */
  let firstPlay = true;
  function userPlay() {
    if (playing) return setPlaying(false);
    if (firstPlay && load('mute') !== '1') sound(true);
    firstPlay = false;
    play();
  }
  $('play').addEventListener('click', userPlay);
  $('bigplay').addEventListener('click', (e) => {
    e.stopPropagation();
    userPlay();
  });
  stage.addEventListener('click', userPlay);
  $('soundHint').addEventListener('click', (e) => {
    e.stopPropagation();
    sound(true);
  });
  $('sound').addEventListener('click', () => sound(!Sound.on));
  const jump = (d) => {
    const i = sceneAt(time);
    // 按「上一段」：先回到這一段開頭
    if (d < 0 && time - FILM[i].start > 1.5) go(FILM[i].start + 0.001);
    else go(FILM[clamp(i + d, 0, FILM.length - 1)].start + 0.001);
  };
  $('prev').addEventListener('click', () => jump(-1));
  $('next').addEventListener('click', () => jump(1));

  /* 拖進度條 */
  const seek = (e) => {
    for (let k = 0; k < segs.length; k++) {
      const r = segs[k].getBoundingClientRect();
      if (e.clientX <= r.right + 2 || k === segs.length - 1)
        return go(FILM[k].start + clamp((e.clientX - r.left) / r.width) * FILM[k].dur);
    }
  };
  track.addEventListener('pointerdown', (e) => {
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      /* 舊瀏覽器 */
    }
    seek(e);
    track.onpointermove = seek;
  });
  const drop = () => (track.onpointermove = null);
  track.addEventListener('pointerup', drop);
  track.addEventListener('pointercancel', drop);
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const free = e.target === document.body || e.target === track || e.target.closest?.('.player');
    if (!free) return;
    if (e.key === 'ArrowRight') go(time + 3);
    else if (e.key === 'ArrowLeft') go(time - 3);
    else if (e.key === ' ' && !e.target.closest?.('button')) userPlay();
    else if (e.key === 'Escape' && player.classList.contains('max')) maximize(false);
    else return;
    e.preventDefault();
  });

  /* 全螢幕 */
  function maximize(v) {
    player.classList.toggle('max', v);
    document.body.classList.toggle('lock', v);
    layout();
  }
  $('full').addEventListener('click', async () => {
    if (player.classList.contains('max')) return maximize(false);
    if (document.fullscreenElement) return document.exitFullscreen();
    try {
      await player.requestFullscreen();
    } catch {
      maximize(true); // iPhone 或預覽框不支援時，改成鋪滿視窗
    }
  });
  document.addEventListener('fullscreenchange', () => maximize(document.fullscreenElement === player));

  /* ---------- 小動畫 ---------- */
  const LOOP = 5.6;
  const tiles = [];
  const visible = new Set();
  const io = new IntersectionObserver((es) =>
    es.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target))),
  );
  const ALL = [...ACTS, ...TOOLS];
  function tileGrid(list, box) {
    box.innerHTML = list
      .map(
        (a) =>
          `<button type="button" class="tile" style="--c:${a.col}"><canvas></canvas><b>${a.name}</b><span>${a.line}</span></button>`,
      )
      .join('');
    [...box.children].forEach((b, i) => {
      const cv = b.firstElementChild;
      tiles.push({ cv, item: list[i], off: (i * 0.9) % LOOP });
      io.observe(cv);
      b.addEventListener('click', () => open(ALL.indexOf(list[i])));
    });
  }
  tileGrid(ACTS, $('actGrid'));
  tileGrid(TOOLS, $('toolGrid'));
  function fit(cv) {
    const w = Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2));
    const h = Math.round((w * CLIP.h) / CLIP.w);
    if (w && (cv.width !== w || cv.height !== h)) {
      cv.width = w;
      cv.height = h;
    }
    return w;
  }
  function paintTile(cv, item, t) {
    const w = fit(cv);
    if (w) renderTile(cv.getContext('2d'), item, t, w);
  }

  /* 點開看步驟 */
  const dlg = $('dlg');
  let at0 = 0;
  let dlgItem = null;
  let resume = false;
  function open(i) {
    const a = ALL[(i + ALL.length) % ALL.length];
    dlgItem = a;
    at0 = performance.now();
    $('dlgT').textContent = a.name;
    $('dlgC').setAttribute('aria-label', a.name + '示範動畫');
    dlg.style.setProperty('--c', a.col);
    $('dlgS').innerHTML = a.steps.map((s) => `<li>${s}</li>`).join('');
    if (!dlg.open) {
      resume = playing;
      if (playing) setPlaying(false);
      dlg.showModal();
    }
  }
  $('dlgP').addEventListener('click', () => open(ALL.indexOf(dlgItem) - 1));
  $('dlgN').addEventListener('click', () => open(ALL.indexOf(dlgItem) + 1));
  dlg.addEventListener('close', () => {
    dlgItem = null;
    if (resume) setPlaying(true);
    resume = false;
    flushUpdate();
  });
  for (const [d, x] of [
    [dlg, $('dlgX')],
    [$('set'), $('setX')],
  ]) {
    x.addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
  }

  /* 設定 */
  $('gear').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    $('set').showModal();
  });
  $('fx').addEventListener('change', (e) => {
    FX.full = e.target.value === 'full';
    save('fx', e.target.value);
    dirty = true;
  });
  $('sp').addEventListener('change', (e) => {
    speed = +e.target.value;
  });
  if (load('fx') === 'less') {
    FX.full = false;
    document.querySelector('input[value=less]').checked = true;
  }

  /* ---------- 每一格 ---------- */
  new IntersectionObserver((e) => {
    stageSeen = e[0].isIntersecting;
  }).observe(stage);
  let last = 0;
  let lastTile = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (playing) {
      const a = time;
      time += dt * speed;
      if (time >= TOTAL) {
        time = TOTAL - 0.01;
        setPlaying(false);
      }
      Sound.step(a, time, speed);
      dirty = true;
    }
    if (dirty && stageSeen) {
      ctx.setTransform(film.width / (tall ? 900 : 1600), 0, 0, film.height / (tall ? 1350 : 900), 0, 0);
      FX.cover = !started;
      renderFilm(ctx, time, tall);
      FX.cover = false;
      ui();
      dirty = false;
    }
    if (dlgItem) {
      const t = (now - at0) / 1000;
      paintTile($('dlgC'), dlgItem, FX.full || t < 5 ? t % 6.2 : 5);
    } else if (now - lastTile > 32) {
      lastTile = now;
      for (const x of tiles)
        if (visible.has(x.cv) && (FX.full || !x.done)) {
          paintTile(x.cv, x.item, FX.full ? (now / 1000 + x.off) % LOOP : 5);
          x.done = !FX.full;
        } else if (FX.full) x.done = false;
    }
  }

  /* ---------- 新版本提示 ---------- */
  let pending = false;
  function flushUpdate() {
    if (pending && !document.querySelector('dialog[open]') && !player.classList.contains('max'))
      $('update').hidden = false;
  }
  $('reload').addEventListener('click', () => location.reload());
  if ('serviceWorker' in navigator) {
    const had = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register('/sw.js') // 和腦洞共用同一個 Service Worker

      .then((reg) => {
        setInterval(() => reg.update(), 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) reg.update();
        });
      })
      .catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had) {
        pending = true;
        flushUpdate();
      }
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) setPlaying(false);
  });

  /* ---------- 開始 ---------- */
  $('sound').innerHTML = I.off;
  setPlaying(false);
  await Promise.all([
    loadImages(),
    document.fonts
      ? Promise.all([500, 700, 900].map((w) => document.fonts.load(`${w} 40px "Guide TC"`, '腦洞'))).catch(
          () => {},
        )
      : 0,
  ]);
  layout();
  chBtns.forEach((b, i) => {
    const cv = b.querySelector('canvas');
    cv.width = 300;
    cv.height = 187;
    const c = cv.getContext('2d');
    c.setTransform(0.208, 0, 0, 0.208, -16, 0);
    renderFilm(c, FILM[i].start + FILM[i].poster, false);
  });
  dirty = true;
  requestAnimationFrame(frame);
  window.__guide = {
    go,
    TOTAL,
    FILM,
    play: () => setPlaying(true),
    get time() {
      return time;
    },
  };
})();
