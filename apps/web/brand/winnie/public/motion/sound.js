/* 配樂與音效：全部用 Web Audio 即時合成，跟著影片時間走，沒有任何音檔。 */
'use strict';
const Sound = (() => {
  let ac = null;
  let master, music, fx, noise;
  let on = false;
  let lastBeat = -1;
  const BPM = 104;
  const STEP = 60 / BPM / 2; // 八分音符
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // C – Am – F – G，每個和弦一小節
  const CH = [
    [48, 60, 64, 67],
    [45, 57, 60, 64],
    [41, 57, 60, 65],
    [43, 59, 62, 67],
  ];
  const MEL = [
    76, 0, 79, 0, 81, 79, 76, 0, 72, 0, 76, 0, 79, 0, 76, 74, 77, 0, 81, 0, 84, 81, 77, 0, 79, 0, 83, 0, 86,
    83, 79, 0,
  ];

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.8;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp).connect(ac.destination);
    music = ac.createGain();
    music.gain.value = 0.32;
    music.connect(master);
    fx = ac.createGain();
    fx.gain.value = 0.6;
    fx.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function tone(f, at, len, vol, type = 'triangle', out = fx, to = 0) {
    const o = ac.createOscillator();
    const v = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    v.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(v).connect(out);
    o.start(at);
    o.stop(at + len + 0.02);
  }
  function hiss(at, len, vol, from, to, out = fx) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + len);
    const v = ac.createGain();
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(vol, at + len * 0.35);
    v.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f).connect(v).connect(out);
    s.start(at);
    s.stop(at + len + 0.02);
  }
  const SFX = {
    click: (a) => {
      tone(1500, a, 0.05, 0.4, 'square', fx, 700);
      tone(320, a, 0.07, 0.4);
    },
    pop: (a) => tone(420, a, 0.13, 0.6, 'sine', fx, 980),
    ding: (a) => {
      tone(hz(84), a, 0.5, 0.4, 'sine');
      tone(hz(88), a + 0.09, 0.6, 0.35, 'sine');
    },
    chord: (a) => [72, 76, 79, 84].forEach((m, i) => tone(hz(m), a + i * 0.06, 0.8, 0.35)),
    whoosh: (a) => hiss(a, 0.5, 0.7, 400, 2600),
    tick: (a) => tone(1100, a, 0.05, 0.5, 'sine'),
    type: (a) => {
      for (let i = 0; i < 8; i++) tone(1700 + (i % 3) * 180, a + i * 0.17, 0.025, 0.16, 'square');
    },
    rise: (a) => {
      for (let i = 0; i < 12; i++) tone(hz(64 + i), a + i * 0.2, 0.12, 0.16, 'sine');
    },
    roll: (a) => {
      for (let i = 0; i < 18; i++) tone(700, a + 2.3 * (1 - Math.pow(1 - i / 18, 0.34)), 0.03, 0.3, 'square');
    },
  };
  function beat(n, a) {
    const c = CH[Math.floor(n / 8) % 4];
    const s = n % 8;
    if (s === 0 || s === 4) tone(hz(c[0]), a, 0.36, 0.6, 'sine', music);
    if (s === 0 || s === 3 || s === 6) tone(130, a, 0.12, 0.7, 'sine', music, 46);
    if (s === 2 || s === 6) hiss(a, 0.07, 0.35, 5200, 4200, music);
    tone(hz(c[1 + (s % 3)]), a, 0.16, 0.16, 'triangle', music);
    const m = MEL[n % 32];
    if (m && Math.floor(n / 32) % 2 === 0) tone(hz(m), a, 0.3, 0.2, 'triangle', music);
  }
  return {
    get on() {
      return on;
    },
    set(v) {
      if (v && !ac && !init()) return;
      on = v;
      if (ac) v ? ac.resume() : ac.suspend();
      lastBeat = -1;
    },
    pause() {
      if (ac) ac.suspend();
      lastBeat = -1;
    },
    play() {
      if (ac && on) ac.resume();
    },
    /** 每一格呼叫：影片從 a 走到 b（秒） */
    step(a, b, speed) {
      if (!on || !ac || ac.state !== 'running') return;
      const now = ac.currentTime;
      const n = Math.floor((b + 0.09) / STEP);
      if (lastBeat < 0 || n - lastBeat > 4 || n < lastBeat) lastBeat = n - 1;
      while (lastBeat < n) {
        lastBeat++;
        beat(lastBeat, Math.max(now, now + (lastBeat * STEP - b) / speed));
      }
      for (const s of FILM)
        for (const [t, k] of s.sfx) {
          const x = s.start + t;
          if (x > a && x <= b) SFX[k](now);
        }
    },
  };
})();
