// Procedural sound: every noise is synthesized, no audio files ship.
// A soft step, a wall thud, chimes for pickups, a gate chord for the win.

let ctx = null;
let master = null;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.16;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, seconds, type, gain, slideTo) {
  if (!ensureContext() || ctx.state === 'suspended') return;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  env.gain.setValueAtTime(gain, now);
  env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(env);
  env.connect(master);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

export function playStep() { tone(180 + Math.random() * 40, 0.07, 'triangle', 0.25); }
export function playThud() { tone(90, 0.12, 'sine', 0.6, 55); }
export function playGem() { tone(1180, 0.16, 'sine', 0.4); setTimeout(() => tone(1560, 0.2, 'sine', 0.32), 60); }
export function playKey() { tone(880, 0.14, 'square', 0.16); setTimeout(() => tone(1318, 0.24, 'square', 0.14), 90); }
export function playFlask() { tone(520, 0.22, 'sine', 0.4, 760); }
export function playThorn() { tone(240, 0.18, 'sawtooth', 0.22, 130); }
export function playPulse() { tone(660, 0.35, 'sine', 0.35, 990); }
export function playLocked() { tone(160, 0.16, 'square', 0.2); setTimeout(() => tone(140, 0.2, 'square', 0.2), 110); }
export function playDark() { tone(320, 0.9, 'sine', 0.45, 70); }
export function playWon() {
  [523, 659, 784, 1046].forEach((freq, i) => {
    setTimeout(() => tone(freq, 0.42, 'triangle', 0.42), i * 120);
  });
}
