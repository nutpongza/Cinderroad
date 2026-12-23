// Small synthesised sounds, so there are no audio files to load.
let ctx, out, muted = false; const last = {};
export const setMuted = m => { muted = m; };
export function unlock() { try { ctx ??= new AudioContext(); ctx.resume(); if (!out) { out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination); } } catch { /* sound is optional */ } }
function tone(f, to, len, type = 'triangle', vol = 1, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function noise(len, f, vol, delay = 0) { // filtered hiss, for thunder
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss(); s.loop = true; q.type = 'lowpass'; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(50, t + len);
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(q).connect(g).connect(out); s.start(t); s.stop(t + len);
}
let hissBuf; const hiss = () => { if (!hissBuf) { hissBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = hissBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return hissBuf; };
let rain; // steady rain, faded in and out with the weather
export function setRain(level) {
  if (!ctx || !out || (!rain && !level)) return;
  if (!rain) { const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(); rain = ctx.createGain(); s.buffer = hiss(); s.loop = true; q.type = 'bandpass'; q.frequency.value = 2600; q.Q.value = 0.4; rain.gain.value = 0; s.connect(q).connect(rain).connect(out); s.start(); }
  const v = muted ? 0 : level * 0.16; if (rain.want !== v) { rain.want = v; rain.gain.setTargetAtTime(v, ctx.currentTime, 0.4); }
}
const SOUND = {
  thunder: () => { noise(2.6, 420, 1.5, 0.35); noise(1.4, 160, 1.3, 1.1); },
  fire: () => tone(520 + Math.random() * 120, 220, 0.07, 'triangle', 0.22),
  burst: () => tone(140, 45, 0.22, 'sawtooth', 0.35),
  coin: () => { tone(1250, 1300, 0.06, 'square', 0.12); tone(1800, 1850, 0.1, 'square', 0.1, 0.05); },
  build: () => { tone(180, 90, 0.12, 'square', 0.4); tone(260, 130, 0.12, 'square', 0.3, 0.1); },
  bought: () => { tone(1100, 1150, 0.06, 'square', 0.12); tone(700, 720, 0.12, 'triangle', 0.4, 0.05); },
  loot: () => [659, 880, 1109, 1319].forEach((f, i) => tone(f, f, 0.4, 'triangle', 0.45, i * 0.09)),
  shop: () => { tone(990, 985, 0.35, 'sine', 0.35); tone(1480, 1475, 0.4, 'sine', 0.2, 0.07); },
  sell: () => tone(300, 120, 0.2, 'triangle', 0.5),
  enhance: () => { tone(520, 540, 0.1, 'triangle', 0.5); tone(780, 800, 0.16, 'triangle', 0.5, 0.08); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.5, i * 0.07)),
  power: () => { tone(90, 40, 0.8, 'sawtooth', 0.6); [330, 440, 660].forEach((f, i) => tone(f, f * 1.5, 0.5, 'triangle', 0.45, i * 0.08)); },
  summon: () => { tone(110, 70, 0.6, 'sawtooth', 0.5); tone(165, 98, 0.6, 'sawtooth', 0.35, 0.15); },
  leak: () => tone(220, 60, 0.45, 'sawtooth', 0.6),
  wave: e => (e.boss ? [98, 92, 73] : [147, 196]).forEach((f, i) => tone(f, f * 0.98, 0.55, 'sawtooth', 0.45, i * 0.28)),
  cleared: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.45, i * 0.1)),
  won: () => [392, 494, 587, 784, 988].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.5, i * 0.16)),
  lost: () => [294, 233, 185, 147].forEach((f, i) => tone(f, f * 0.96, 0.7, 'sawtooth', 0.35, i * 0.24)),
};
export function play(e) {
  if (!ctx || muted || !SOUND[e.t]) return;
  const now = ctx.currentTime; if (now - (last[e.t] || -1) < 0.06) return;
  last[e.t] = now; SOUND[e.t](e);
}
