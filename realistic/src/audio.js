// Sound: short recordings (assets/sounds, and the horn calls in realistic/sounds) layered, pitched and placed left or right by where they happen. The build puts them in the page.
let ctx, master, dry, wet, muted = false, ear = null, live = 0, aside = 0, calling = null; const LOUD = 1.1, bank = {}, last = {}, beds = {};
export const setMuted = m => { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : LOUD, ctx.currentTime, 0.03); };
export const setEar = fn => { ear = fn; }; // (x, z) => [left/right from -1 to 1, loudness]
export function unlock() { // browsers allow sound only after a tap
  try {
    if (!ctx) {
      ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : LOUD;
      const squeeze = ctx.createDynamicsCompressor(); Object.entries({ threshold: -16, knee: 12, ratio: 5, attack: 0.004, release: 0.18 }).forEach(([k, v]) => { squeeze[k].value = v; }); // crowded fights stay clear instead of crackling
      dry = ctx.createGain(); dry.connect(master).connect(squeeze).connect(ctx.destination);
      const room = ctx.createConvolver(), n = ctx.sampleRate * 1.3 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); // echo of an open valley
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let q = 0; for (let i = 0; i < n; i++) { const t = i / n; q += (Math.random() * 2 - 1 - q) * (0.55 - 0.45 * t); d[i] = i < ctx.sampleRate * 0.018 ? 0 : q * (1 - t) ** 3; } }
      room.buffer = b; wet = ctx.createGain(); wet.gain.value = 0.3; wet.connect(room).connect(master); load();
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* sound is optional */ }
}
async function load() { // one after another, the common ones first; decoding happens outside the main thread
  const data = JSON.parse(document.getElementById('sounds').textContent);
  for (const name in data) try {
    const raw = atob(data[name]), a = new Uint8Array(raw.length); for (let i = 0; i < a.length; i++) a[i] = raw.charCodeAt(i);
    const b = await ctx.decodeAudioData(a.buffer), d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.015) i++; b.from = i / b.sampleRate; bank[name] = b; // skip the silence MP3 adds in front
  } catch { /* one missing sound is no reason to stop */ }
}

const R = (a, b) => a + Math.random() * (b - a), one = v => Array.isArray(v) ? v[Math.random() * v.length | 0] : v;
// One layer: a sound (or several to choose from), loudness, speed, delay, and optionally lp/hp (cut the highs/lows), echo, exact (always in tune) and solo (a horn call: never left out, and only one at a time).
function hit(name, vol = 1, rate = 1, delay = 0, o = {}) { return { name, vol, rate, delay, ...o }; }
function voice(l, pan, loud) {
  const b = bank[one(l.name)]; if (!b || (live > 26 && !l.solo)) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + l.delay; let end = s; s.buffer = b; s.playbackRate.value = l.rate * (l.exact ? 1 : R(0.94, 1.06));
  for (const k of ['lp', 'hp']) if (l[k]) { const f = ctx.createBiquadFilter(); f.type = k === 'lp' ? 'lowpass' : 'highpass'; f.frequency.value = l[k]; end = end.connect(f); }
  g.gain.value = l.vol * loud * (l.exact ? 1 : R(0.85, 1)); end = end.connect(g);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; end = end.connect(p); }
  end.connect(dry); const e = ctx.createGain(); e.gain.value = l.echo ?? 0.5; end.connect(e).connect(wet);
  if (l.solo) { calling?.gain.setTargetAtTime(0, ctx.currentTime, 0.08); calling = g; } // a new call cuts the last one short
  live++; s.onended = () => { live--; end.disconnect(); e.disconnect(); }; s.start(t, b.from);
}

const BOW = ['bow1', 'bow2', 'bow3'], ROCK = ['rock1', 'rock2'], SLAM = ['slam1', 'slam2'], COIN = ['coins1', 'coins2'], SQUISH = ['squish1', 'squish2'], GRUNT = ['grunt1', 'grunt2'], PUNCH = ['punch1', 'punch2'];
const FIRE = { // a tower attacks
  moonbow: () => [hit('spell', 0.12, 1.5), hit(SQUISH, 0.16, 1.3)],
  thorn: () => [hit('creak', 0.24, 0.6), hit('twig', 0.35, 0.7, 0.06), hit('moan', 0.05, 0.6)],
  star: () => [hit('chime', 0.18, 1.7, 0, { echo: 1 }), hit('ghost', 0.13, 1.9, 0, { hp: 300, echo: 1 })],
  longwatch: () => [hit(BOW, 0.55, 0.72), hit('swish', 0.16, 1.4, 0.05), hit('spell', 0.1, 1.2, 0.04, { echo: 1 })],
  moonwell: () => [hit('zap', 0.16, 0.6), hit('spell', 0.2, 0.8, 0, { echo: 1 }), hit('deep', 0.2, 1.6)],
  hawk: () => [hit('hawk', 0.32, 1.05), hit('swoop', 0.2, 0.7, 0.1)],
  crossbow: () => [hit('latch', 0.16, 1.3), hit('wood2', 0.13, 1.9, 0.01)],
  lancer: () => [hit('swish', 0.14, 1.5), hit('blade2', 0.3, 0.95), hit('clang', 0.3, 0.8, 0.1)],
  chapel: () => [hit('bigbell', 0.34, 1, 0, { echo: 1 }), hit('deep', 0.16, 1.4)],
  mortar: () => [hit('boom', 0.6, 0.62, 0, { lp: 2600 }), hit('soft', 0.6, 0.8), hit('bell', 0.07, 0.6, 0.05, { echo: 1 })],
  volley: () => [hit('fire', 0.36, 1.3, 0, { lp: 4200 }), hit('swoop', 0.2, 0.7)],
  toll: () => [hit(COIN, 0.22, 1.1)],
  hurler: () => [hit('creak', 0.2, 0.6), hit('swoop', 0.4, 0.45, 0.05), hit('fire', 0.14, 1.4, 0.05)],
  brute: () => [hit(SLAM, 0.5, 0.75), hit(GRUNT, 0.2, 0.9), hit('metal', 0.2, 0.7)],
  drum: () => [hit('soft', 0.8, 0.95, 0, { echo: 0.9 }), hit('soft', 0.55, 1.25, 0.16, { echo: 0.9 })],
  furnace: () => [hit('pour', 0.25, 0.6), hit('fire', 0.38, 1.1, 0, { lp: 3200 })],
  tar: () => [hit('metal', 0.3, 1.1), hit(BOW, 0.4, 0.6), hit('clang', 0.18, 0.7, 0.18)],
  shaman: () => [hit('zap', 0.3, 1.1), hit('thunder', 0.22, 1.7, 0.02)],
  wisp: () => [hit('ghost', 0.15, 1.4, 0, { hp: 300, echo: 1 }), hit('moan', 0.05, 1.5)],
  bone: () => [hit('chop', 0.24, 0.8), hit('swish', 0.18, 0.8, 0.02), hit('ghost', 0.09, 0.8, 0, { echo: 1 })],
  hex: () => [hit('spell', 0.17, 0.55, 0, { echo: 1 }), hit('moan', 0.1, 0.6)],
  reaper: () => [hit('twig', 0.3, 0.7), hit('creak', 0.16, 0.8), hit('moan', 0.1, 0.75, 0.05, { echo: 1 })],
  banshee: () => [hit('fire', 0.36, 0.8, 0, { lp: 3000 }), hit('scream', 0.07, 0.8, 0, { echo: 1, hp: 350 })],
  headsman: () => [hit('swish', 0.18, 1.1), hit('chop', 0.5, 0.75, 0.12), hit('metal', 0.25, 0.8, 0.12)],
  vial: () => [hit('swish', 0.16, 1.5), hit('ice', 0.1, 1.8, 0.03)],
  censer: () => [hit('fire', 0.22, 1.7, 0, { hp: 500 }), hit('metal', 0.12, 0.7), hit('moan', 0.04, 1.8)],
  needler: () => [hit('latch', 0.14, 1.7), hit('swish', 0.1, 2.2, 0.01)],
  vat: () => [hit(SQUISH, 0.32, 0.9), hit('grunt2', 0.13, 1.7), hit('swish', 0.16, 1.4)],
  still: () => [hit('zap', 0.26, 1.4), hit('spell', 0.1, 1.8)],
  crucible: () => [hit('pour', 0.3, 0.9), hit('boom', 0.35, 1.1, 0.02, { lp: 2200 }), hit('ice', 0.1, 0.8, 0.05)],
  dragon: () => [hit('fire', 0.46, 0.85, 0, { lp: 3600 }), hit('roar1', 0.16, 1.15), hit('swoop', 0.24, 0.5)],
  meteor: () => [hit('fire', 0.4, 0.7, 0, { lp: 3000 }), hit('deep', 0.35, 1), hit('swoop', 0.3, 0.45, 0.05)],
  titan: () => [hit('slam1', 0.6, 0.6), hit('rock1', 0.45, 0.65), hit('deep', 0.45, 0.8)],
  tempest: () => [hit('zap', 0.34, 0.9), hit('thunder', 0.3, 1.5, 0.02), hit('spell', 0.08, 1.4)],
  sunbow: () => [hit(BOW, 0.65, 0.5), hit('chime', 0.14, 0.9, 0.03, { echo: 1 }), hit('swish', 0.24, 0.9, 0.03)],
  rivet: () => [hit('hammer2', 0.2, 1.7), hit('metal', 0.16, 1.5, 0.02)],
  hammer: () => [hit('slam1', 0.45, 0.85), hit('clang', 0.3, 0.6), hit('fire', 0.12, 2, 0.12, { hp: 900 })],
  smith: () => [hit('anvil', 0.4, 1), hit('chime', 0.12, 1.1, 0.05, { echo: 1 })],
  pipe: () => [hit('fire', 0.42, 1, 0, { lp: 3800 }), hit('roar1', 0.09, 1.3), hit('swoop', 0.2, 0.6)],
  bombard: () => [hit('boom', 0.75, 0.52, 0, { lp: 2400 }), hit('deep', 0.4, 1), hit('metal', 0.14, 0.6, 0.12)],
  breaker: () => [hit('swish', 0.2, 0.8), hit('slam2', 0.45, 1, 0.1), hit('anvil', 0.25, 0.8, 0.11)],
};
const BURST = { // where a shot with a blast lands
  mortar: () => [hit('blast', 0.42, 1.05, 0, { echo: 0.9 }), hit('deep', 0.4, 1.1), hit(ROCK, 0.2, 0.8, 0.06)],
  hurler: () => [hit(SQUISH, 0.3, 0.6), hit(SLAM, 0.3, 0.8), hit('fire', 0.2, 1.1, 0, { lp: 2600 })],
  meteor: () => [hit('blast', 0.5, 0.75, 0, { echo: 0.9 }), hit('deep', 0.5, 0.8), hit(ROCK, 0.35, 0.65, 0.06), hit('fire', 0.3, 0.8, 0.05)],
  furnace: () => [hit('fire', 0.38, 0.9, 0, { lp: 2600 }), hit('deep', 0.2, 1.5), hit('crackle', 0.35, 1, 0.1)],
  hex: () => [hit('ghost', 0.16, 0.8, 0, { echo: 1 })],
  vial: () => [hit('ice', 0.3, 1.4), hit(SQUISH, 0.22, 1.2, 0.02), hit('fire', 0.16, 1.9, 0.05, { hp: 700 })],
  crucible: () => [hit('blast', 0.42, 0.9, 0, { echo: 0.9 }), hit('ice', 0.2, 0.9), hit('spell', 0.16, 0.8, 0.05, { echo: 1 })],
  bombard: () => [hit('blast', 0.48, 0.85, 0, { echo: 0.9 }), hit('deep', 0.5, 0.9), hit(ROCK, 0.3, 0.7, 0.06)],
};
const thud = [hit(PUNCH, 0.3, 1), hit('soft', 0.3, 1.15, 0.12)], bones = [hit('chop', 0.35, 1.3), hit('twig', 0.35, 0.7, 0.05)], plated = [hit('plate', 0.3, 0.95), hit('metal', 0.2, 0.8, 0.09), hit('soft', 0.3, 1, 0.1)], bug = [hit(SQUISH, 0.35, 0.95)], spirit = [hit('ghost', 0.2, 1.25, 0, { echo: 1 }), hit('moan', 0.09, 1.35)], ogre = [hit(GRUNT, 0.26, 0.95), hit('soft', 0.45, 0.8, 0.15)], tree = [hit('creak', 0.3, 0.75), hit(['wood1', 'chop'], 0.4, 0.8, 0.1), hit('leaves', 0.2, 1, 0.1)];
const DIE = { // by what it was made of
  rat: [hit('dog1', 0.12, 2.1), hit(PUNCH, 0.15, 1.4)], wolf: [hit(['dog1', 'dog2'], 0.24, 0.95), ...thud], boar: [hit('grunt1', 0.2, 1.5), ...thud], wolfman: [hit(['dog1', 'dog2'], 0.24, 0.75), ...thud], moonfang: [hit(['dog1', 'dog2'], 0.14, 0.6), hit('chime', 0.1, 0.9, 0, { echo: 1 }), ...thud], runner: [hit(['dog1', 'dog2'], 0.24, 0.8), hit('fire', 0.22, 1.2)],
  raven: [hit('hawk', 0.17, 0.6), ...bones], drake: [hit('hawk', 0.18, 0.55), hit('swoop', 0.2, 0.8)], griffin: [hit('hawk', 0.2, 0.75), hit('swoop', 0.2, 0.8)], bat: [hit('hawk', 0.12, 1.2), hit('swoop', 0.2, 1)], gargoyle: [hit(ROCK, 0.45, 1), hit('hawk', 0.1, 0.5)], ornithopter: [hit('clang', 0.25, 1.1), hit('metal', 0.2, 1.2, 0.06), hit('creak', 0.2, 1.2, 0.1)],
  spider: bug, spiderling: bug, scorpion: [hit(SQUISH, 0.3, 0.8), hit('clang', 0.2, 1.1)], serpent: [hit(SQUISH, 0.3, 0.7), hit('hawk', 0.1, 0.5), hit('soft', 0.3, 1)], stag: [hit('horse', 0.14, 0.8), ...bones], nightmare: [hit('horse', 0.18, 0.75), hit('fire', 0.22, 1.1), ...thud], phantom: [hit('horse', 0.14, 0.9, 0, { echo: 1 }), ...spirit], ram: [hit('horse', 0.12, 0.6), ...ogre],
  raider: ogre, tusker: [hit('grunt1', 0.22, 1), ...ogre], bogshaman: ogre, fiend: [hit(GRUNT, 0.26, 0.75), hit('fire', 0.2, 1)], executioner: [hit(GRUNT, 0.22, 0.9), ...plated], ghost: spirit, lantern: [hit('fire', 0.2, 1.4), ...spirit], ghoul: [hit('moan', 0.12, 0.8), ...thud], outcast: [hit('moan', 0.12, 0.7), ...bones], moonling: [hit('chime', 0.16, 1.2, 0, { echo: 1 }), ...thud], treant: tree,
  oathless: plated, levy: [hit('wood1', 0.35, 1.1), hit('metal', 0.15, 1), ...thud], boneguard: [...bones, hit('metal', 0.2, 0.9, 0.1)], boulder: [hit(ROCK, 0.5, 0.8)], slag: [hit(ROCK, 0.5, 0.7), hit('fire', 0.22, 0.9)], imp: [hit('fire', 0.22, 1.7), hit('grunt2', 0.12, 1.9)],
  slime: [hit(SQUISH, 0.4, 0.75), hit('pour', 0.16, 1.4)], moth: [hit('swoop', 0.2, 1.2), hit('hawk', 0.07, 1.6)], homunculus: [hit(SQUISH, 0.25, 1.1), hit('grunt2', 0.14, 1.2)], adept: [hit('ice', 0.2, 1.3), ...thud], golem: [hit('clang', 0.3, 0.6), hit('metal', 0.3, 0.7, 0.1), hit('bell', 0.08, 0.6)], delver: [hit(GRUNT, 0.24, 1.15), ...plated],
};
const call = (name, vol, delay, long) => { aside = ctx.currentTime + delay + long; return [hit(name, vol, 1, delay, { exact: true, solo: true, echo: 0 })]; }; // the music steps back while it plays
const SOUND = {
  thunder: () => [hit('thunder', 1, R(0.75, 1), 0.35, { echo: 0.8 })],
  fire: e => FIRE[e.tower.type]?.(), burst: e => BURST[e.tower.type]?.(),
  die: e => e.creep.b.boss ? [hit('roar2', 0.7, 0.8, 0, { echo: 1 }), hit('slam1', 0.8, 0.5, 0.7), hit('deep', 0.8, 0.7, 1.1), hit('blast', 0.4, 0.7, 1.2)] : DIE[e.creep.b.look || e.creep.type] || thud,
  execute: () => [hit('blade1', 0.4, 0.85)], coin: () => [hit('coins2', 0.2, 1.15, 0, { echo: 0.2 })],
  build: e => [hit('hammer1', 0.5, 0.95), hit('hammer2', 0.5, 1.05, 0.17), hit(e.tower.family === 'siege' ? 'rock2' : 'wood1', 0.4, 0.95, 0.34)],
  sell: () => [hit('wood1', 0.45, 0.85), hit('coins1', 0.4, 1, 0.1)], bought: () => [hit('coins1', 0.45, 1, 0, { echo: 0.2 }), hit('leather', 0.3, 1, 0.1)],
  shop: () => [hit('shopbell', 0.3, 1, 0, { echo: 0.3 })], loot: () => [hit('coins1', 0.4, 0.9), hit('sparkle', 0.28, 1, 0.12), hit('chime', 0.3, 1.2, 0.2)],
  enhance: () => [hit('leather', 0.35, 0.9), hit('anvil', 0.22, 1.25, 0.08)], level: () => [hit('anvil', 0.4, 1), hit('anvil', 0.4, 1.02, 0.24), hit('anvil', 0.45, 1.2, 0.48), hit('bell', 0.18, 1.2, 0.6, { echo: 1 })],
  power: e => ({
    elf: () => [hit('chime', 0.5, 0.8, 0, { echo: 1 }), hit('sparkle', 0.3, 0.8), ...Array.from({ length: 7 }, (_, i) => hit(BOW, 0.4, R(0.8, 1.2), 0.15 + i * 0.09)), hit('swish', 0.4, 0.8, 0.3)],
    human: () => [...call('rally', 0.9, 0, 1.3), hit('bell', 0.3, 0.562, 0.3, { exact: true }), hit('blade1', 0.4, 0.9, 0.6)],
    ogre: () => [hit('blast', 0.7, 0.6), hit('deep', 0.9, 0.6), hit('rock1', 0.6, 0.6, 0.15), hit('rock2', 0.6, 0.55, 0.4), hit('slam1', 0.8, 0.5, 0.7), hit('roar1', 0.35, 0.8, 0.1)],
    veil: () => [hit('scream', 0.35, 0.62, 0, { echo: 1, lp: 3500 }), hit('moan', 0.4, 0.6, 0.1, { echo: 1 }), hit('ghost', 0.4, 0.5, 0.2, { echo: 1 }), hit('laugh', 0.25, 0.7, 0.7, { echo: 1 })],
    mage: () => [hit('thunder', 0.45, 1.2, 0, { echo: 1 }), hit('pour', 0.5, 0.8, 0.1), hit('fire', 0.4, 1.8, 0.35, { hp: 600 }), hit('spell', 0.3, 0.6, 0.05, { echo: 1 })],
    dwarf: () => [...call('deeps', 0.9, 0, 1.5), ...[0.05, 0.2, 0.38, 0.6].map(d => hit('boom', 0.6, R(0.5, 0.7), d, { lp: 2600 })), hit('blast', 0.6, 0.7, 0.3, { echo: 1 }), hit('blast', 0.5, 0.6, 0.65, { echo: 1 })],
  })[e.clan]?.(),
  turn: e => [hit('roar2', 0.6, 0.95, 0, { echo: 1 }), ...({
    shield: () => [hit('clang', 0.5, 0.7, 0.15, { echo: 1 }), hit('spell', 0.4, 0.7, 0.2, { echo: 1 })], numb: () => [hit('ice', 0.6, 0.6, 0.15, { echo: 1 }), hit('ghost', 0.35, 0.5, 0.1, { echo: 1 })],
    mend: () => [hit('pour', 0.6, 0.7, 0.1, { echo: 0.6 }), hit('chime', 0.35, 0.7, 0.25, { echo: 1 })], charge: () => [hit('roar1', 0.6, 0.7, 0.2, { echo: 1 }), hit('slam1', 0.8, 0.6, 0.35)],
    horde: () => [...call('muster', 0.9, 0.3, 1.4), hit('blast', 0.6, 0.6, 0.1)] })[e.kind]()],
  shatter: () => [hit('ice', 0.7, 0.8, 0, { echo: 0.8 }), hit('clang', 0.4, 1.1, 0.05), hit('deep', 0.6, 0.8, 0.1)],
  summon: () => [hit('roar1', 0.55, 0.9, 0, { echo: 1 }), ...call('muster', 0.75, 0.3, 1.4)],
  leak: () => [hit('wood1', 0.8, 0.6), hit('slam1', 0.6, 0.7), hit('creak', 0.4, 0.7, 0.15), hit('bigbell', 0.4, 0.8, 0.1)],
  wave: e => e.boss ? [...call('omen', 0.95, 0, 3.4), hit('roar2', 0.6, 0.85, 1.9, { echo: 1 })] : call(e.n % 2 ? 'march1' : 'march2', 0.75, 0, 1.7),
  cleared: e => e.mini ? call('triumph', 0.9, 0.8, 4.4) : call(e.n % 2 ? 'clear1' : 'clear2', 0.8, 0.12, 2.3), // war drums and horns; after a boss they wait for its last roar
  won: () => [...call('triumph', 1, 0.8, 4.4), hit('applause', 0.45, 1, 3.3)],
  lost: () => [...call('fall', 0.95, 0.1, 4), ...[0.1, 2.3].flatMap(d => [hit('bigbell', 0.6, 0.46, d, { exact: true, echo: 1 }), hit('bigbell', 0.2, 0.92, d, { exact: true, echo: 1 })]), // the bell tolls F and A
    hit('blast', 0.4, 0.6, 0.2)],
  pick: () => [hit('leather', 0.2, 1.2, 0, { echo: 0.1 })],
};
const GAP = { fire: 0.09, burst: 0.09, die: 0.07, coin: 0.08 }; // the same sound never restarts faster than this
export function play(e) {
  if (!ctx || muted || ctx.state !== 'running' || !SOUND[e.t]) return;
  const now = ctx.currentTime, what = e.t === 'die' ? e.creep.b.look || e.creep.type : e.t === 'fire' || e.t === 'burst' ? e.tower.type : '', key = e.t + what; if (now - (last[key] ?? -1) < (GAP[e.t] || 0.06)) return;
  const l = SOUND[e.t](e); if (!l) return; last[key] = now;
  const p = e.creep && !e.creep.b.boss ? e.creep : e.t === 'burst' || e.t === 'coin' ? e : e.tower, [pan, loud] = p && ear ? ear(p.x, p.z) : [0, 1]; for (const q of l) voice(q, pan, loud);
}

// Weather and time of day: quiet beds of rain, wind, crickets and birds that fade into each other.
const BED = { morning: { birds: 0.3, wind: 0.05 }, noon: { birds: 0.16, wind: 0.05 }, dust: { wind: 0.28 }, rain: { wind: 0.14 }, dusk: { night: 0.1, birds: 0.1, wind: 0.05 }, night: { night: 0.26, wind: 0.05 } };
function loop(name) { // the end of the recording is blended into its start, so the join cannot be heard
  const b = bank[name], r = b.sampleRate, d = b.getChannelData(0), f = r * 0.8 | 0, n = d.length - f - (r * 0.1 | 0), out = ctx.createBuffer(1, n, r), o = out.getChannelData(0), z = r * 0.06 | 0;
  o.set(d.subarray(z, z + n)); for (let i = 0; i < f; i++) { const k = i / f; o[i] = d[z + i] * Math.sqrt(k) + d[n + z + i] * Math.sqrt(1 - k); }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = out; s.loop = true; g.gain.value = 0; s.connect(g).connect(dry); s.start(); return { g, want: 0 };
}
export function ambience(weather, rain) { // called every frame; weather is null when nothing should be heard
  if (!ctx) return;
  for (const name of ['rain', 'wind', 'night', 'birds']) {
    const v = !weather ? 0 : name === 'rain' ? rain * 0.42 : (BED[weather]?.[name] || 0) * (name === 'birds' ? 1 - rain : 1); if (!beds[name] && (!v || !bank[name])) continue;
    const b = beds[name] ??= loop(name); if (Math.abs(b.want - v) > 0.004 || (!v && b.want)) { b.want = v; b.g.gain.setTargetAtTime(v, ctx.currentTime, 0.7); }
  }
}

// Music: three orchestra pieces (assets/music, composed by tools/music.py). Each is unpacked only when needed and thrown away afterwards, which keeps phones light.
let song = null, coming = null, volume = 0.45; const PAD = 0.25, broken = new Set(); // seconds of the loop repeated at both ends of the file
export const setMusic = v => { volume = v; };
async function unpack(name) {
  const el = document.getElementById(`music-${name}`), text = el.textContent.trim(), a = new Uint8Array(text.length * 3 / 4 | 0); let n = 0;
  for (let i = 0; i < text.length; i += 160000) { const raw = atob(text.slice(i, i + 160000)); for (let k = 0; k < raw.length; k++) a[n++] = raw.charCodeAt(k); await new Promise(r => setTimeout(r)); } // in small bites, so no frame is late
  const file = a.buffer.slice(0, n); try { return await new OfflineAudioContext(2, 1, 32000).decodeAudioData(file.slice(0)); } catch { return ctx.decodeAudioData(file); } // at its own 32 kHz it takes a third less memory
}
function hush(s, time) { s.g.gain.cancelScheduledValues(ctx.currentTime); s.g.gain.setTargetAtTime(0, ctx.currentTime, time / 3); s.src.stop(ctx.currentTime + time * 1.5); s.src.onended = () => s.g.disconnect(); }
export function music(name, level = 1, rate = 1) { // called every frame; name is null for silence
  if (!ctx || ctx.state !== 'running') return;
  if (!volume) name = null;
  if (!name) { if (song) { hush(song, 1.2); song = null; } return; }
  if (song?.name !== name && !coming && !muted && !broken.has(name) && document.readyState !== 'loading') {
    coming = name; unpack(name).then(b => {
      if (coming !== name) return; if (song) hush(song, name === 'boss' ? 0.8 : 2.5);
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + +document.getElementById(`music-${name}`).dataset.seconds; g.gain.value = 0; src.connect(g).connect(ctx.destination); src.start(0, PAD); song = { name, src, g, want: 0, rate: 1 };
    }).catch(() => { broken.add(name); }).finally(() => { coming = null; });
  }
  if (!song) return;
  const v = muted ? 0 : volume * level * (ctx.currentTime < aside ? 0.3 : 1); if (v !== song.want) { song.g.gain.setTargetAtTime(v, ctx.currentTime, song.want ? 0.25 : 0.5); song.want = v; }
  if (rate !== song.rate && song.name === name) { song.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.4); song.rate = rate; }
}
export const silence = hidden => { if (ctx) hidden ? ctx.suspend() : ctx.resume(); }; // while the page is out of sight
