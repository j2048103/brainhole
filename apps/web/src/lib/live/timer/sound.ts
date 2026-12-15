/**
 * 大計時器的聲音：全部用 Web Audio 現場合成（不用音檔、沒有版權問題、不佔下載量）。
 * - tick()：最後 10 秒的滴答聲
 * - end(kind)：時間到的音效（鈴聲、風鈴、哨音）
 * - music：倒數時的背景音樂（輕柔／輕快兩種，五聲音階隨機旋律，不會重複得很煩）
 * 瀏覽器規定要使用者點過頁面才能出聲：unlock() 掛在第一次點擊上，needsTap() 讓舞台顯示「點一下開聲音」。
 */
import type { TimerLook } from '@irs/shared';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ac(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

/** 使用者點了頁面：讓聲音可以播 */
export function unlock() {
  const c = ac();
  if (c && c.state !== 'running') void c.resume();
}

/** 瀏覽器還沒允許出聲（要點一下） */
export function needsTap(): boolean {
  const c = ac();
  return !!c && c.state !== 'running';
}

function tone(
  freq: number,
  at: number,
  dur: number,
  vol: number,
  type: OscillatorType = 'sine',
  dest?: AudioNode,
) {
  const c = ac();
  if (!c || !master) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(dest ?? master);
  o.start(at);
  o.stop(at + dur + 0.05);
}

/** 最後 10 秒的滴答（最後 3 秒音高一點） */
export function tick(sec: number) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  tone(sec <= 3 ? 1320 : 990, now, 0.09, 0.22, 'triangle');
}

/** 時間到 */
export function end(kind: TimerLook['end']) {
  const c = ac();
  if (!c || c.state !== 'running' || kind === 'none') return;
  const now = c.currentTime;
  if (kind === 'bell') {
    // 叮叮叮：三聲加上泛音，像櫃台服務鈴
    [0, 0.42, 0.84].forEach((d) => {
      tone(1046.5, now + d, 1.1, 0.3);
      tone(2093, now + d, 0.6, 0.08);
    });
  } else if (kind === 'chime') {
    // 風鈴：往上走的琶音
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, now + i * 0.13, 1.6, 0.2));
  } else {
    // 哨音：短短兩聲，下課的感覺
    [0, 0.5].forEach((d) => {
      const o = c.createOscillator();
      const g = c.createGain();
      const lfo = c.createOscillator();
      const lg = c.createGain();
      o.type = 'sine';
      o.frequency.value = 2200;
      lfo.frequency.value = 28;
      lg.gain.value = 90;
      lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, now + d);
      g.gain.exponentialRampToValueAtTime(0.22, now + d + 0.03);
      g.gain.setValueAtTime(0.22, now + d + (d ? 0.55 : 0.28));
      g.gain.exponentialRampToValueAtTime(0.0001, now + d + (d ? 0.7 : 0.36));
      o.connect(g).connect(master!);
      o.start(now + d);
      lfo.start(now + d);
      o.stop(now + d + 0.8);
      lfo.stop(now + d + 0.8);
    });
  }
}

/* ---------- 背景音樂 ---------- */
const SCALE = [0, 2, 4, 7, 9]; // 大調五聲音階
const MOODS = {
  calm: { bpm: 66, root: 220, wave: 'sine' as OscillatorType, vol: 0.07, notes: 2 },
  bright: { bpm: 104, root: 293.66, wave: 'triangle' as OscillatorType, vol: 0.06, notes: 4 },
};
let bus: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let playing: keyof typeof MOODS | null = null;
let nextAt = 0;
let step = 0;
let last = 2;

const hz = (root: number, deg: number) => {
  const oct = Math.floor(deg / SCALE.length);
  const i = ((deg % SCALE.length) + SCALE.length) % SCALE.length;
  return root * 2 ** ((SCALE[i]! + 12 * oct) / 12);
};

function schedule() {
  const c = ctx;
  if (!c || !bus || !playing) return;
  const m = MOODS[playing];
  const beat = 60 / m.bpm;
  const sub = beat / (m.notes / 2);
  while (nextAt < c.currentTime + 0.4) {
    const bar = Math.floor(step / (m.notes * 2)) % 4;
    // 和弦根音：I – vi – IV – V
    const chord = [0, 5, 3, 4][bar]!;
    if (step % (m.notes * 2) === 0) {
      tone(hz(m.root / 2, chord), nextAt, beat * 3.6, m.vol * 1.1, 'sine', bus);
      tone(hz(m.root / 2, chord + 2), nextAt, beat * 3.6, m.vol * 0.6, 'sine', bus);
    }
    // 旋律：在和弦附近小步移動，偶爾休息
    if (Math.random() > 0.22) {
      last = Math.max(chord, Math.min(chord + 7, last + Math.round((Math.random() - 0.5) * 3)));
      tone(hz(m.root, last), nextAt, sub * 1.8, m.vol, m.wave, bus);
    }
    nextAt += sub;
    step++;
  }
}

/** 開始／換背景音樂；none = 停止 */
export function music(mood: TimerLook['music']) {
  if (mood === 'none') return stopMusic();
  if (playing === mood) return;
  const c = ac();
  if (!c || !master) return;
  stopMusic();
  bus = c.createGain();
  bus.gain.value = 1;
  bus.connect(master);
  playing = mood;
  nextAt = c.currentTime + 0.1;
  step = 0;
  timer = setInterval(schedule, 150);
  schedule();
}

/** 最後 10 秒把音樂轉小聲，讓滴答聲聽得清楚 */
export function duck(on: boolean) {
  if (!bus || !ctx) return;
  bus.gain.setTargetAtTime(on ? 0.25 : 1, ctx.currentTime, 0.4);
}

export function stopMusic() {
  if (timer) clearInterval(timer);
  timer = null;
  playing = null;
  if (bus && ctx) {
    const b = bus;
    b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
    setTimeout(() => b.disconnect(), 1500);
  }
  bus = null;
}

let previewStop: ReturnType<typeof setTimeout> | undefined;

/** 講師在設定裡試聽：短短播一下 */
export async function preview(kind: 'tick' | TimerLook['end'] | TimerLook['music']) {
  const c = ac();
  if (c && c.state !== 'running') await c.resume().catch(() => {});
  if (kind === 'tick') return [0, 1, 2].forEach((i) => setTimeout(() => tick(5 - i), i * 1000));
  if (kind === 'calm' || kind === 'bright') {
    music(kind);
    clearTimeout(previewStop);
    previewStop = setTimeout(stopMusic, 6000);
    return;
  }
  if (kind === 'none') return stopMusic();
  end(kind);
}
