// Cuts the game's sounds out of the CC0 library "game-sound-effects" (npm) into assets/sounds. Only needed to change the set.
// Usage: npm pack game-sound-effects, unpack it, then: node tools/sounds.mjs path/to/package/public/sounds   (needs ffmpeg)
import { execFileSync as run } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const from = process.argv[2], to = 'assets/sounds', og = 'opengameart/', rp = 'rpg-audio/', im = 'impact-sounds/', sf = 'sci-fi-sounds/';
const CUT = { // name: [file, start, length, kbit/s]
  bow1: [og + 'arrow-1', 0.38, 0.5], bow2: [og + 'arrow-1', 1.03, 0.3], bow3: [og + 'arrow-2', 0.58, 0.4],
  twig: [og + 'twig_snap-1', 0.08, 0.25], leaves: [og + 'leaves-3', 0, 0.8], chime: [og + 'chime-2', 0, 1.2], sparkle: [og + 'magic-1', 0, 1.5], spell: [og + 'magic-4', 0.1, 1.2],
  water: [og + 'splash-2', 0, 0.55], hawk: [og + 'bird-5', 1.85, 0.55], swish: [og + 'whoosh-4', 0, 0.8], swoop: [og + 'whoosh-5', 0, 0.11],
  latch: [rp + 'metalLatch', 0, 0.2], blade1: [rp + 'drawKnife1', 0, 0.34], blade2: [rp + 'knifeSlice', 0, 0.5], clang: [og + 'clang-4', 0, 0.22], anvil: [og + 'clang-2', 0, 1.6],
  bell: [og + 'bell-3', 0, 0.95], bigbell: [im + 'impactBell_heavy_000', 0, 1.4], shopbell: [og + 'bell-5', 0, 1.1],
  boom: [og + 'gunshot-1', 0, 1.2], blast: [sf + 'explosionCrunch_004', 0, 1.6], deep: [sf + 'lowFrequency_explosion_001', 0, 1],
  coins1: [rp + 'handleCoins', 0, 0.75], coins2: [rp + 'handleCoins2', 0, 0.32], rock1: [im + 'impactMining_000', 0, 0.8], rock2: [im + 'impactMining_002', 0, 0.7],
  slam1: [og + 'ground_slam-1', 0, 0.45], slam2: [og + 'ground_slam-4', 0, 0.4], fire: [sf + 'thrusterFire_000', 0.9, 1], crackle: [og + 'campfire-2', 0.85, 0.9],
  squish1: [og + 'squish-1', 0, 0.3], squish2: [og + 'squish-3', 0, 0.32], pour: [og + 'pour-1', 0, 0.45], zap: [og + 'electric-1', 3.1, 0.7], thunder: [og + 'thunder-1', 0, 4],
  ghost: [og + 'portal-4', 0, 0.64], moan: [og + 'zombie-1', 0.4, 1.3], scream: [og + 'scream-1', 0, 1.6],
  roar1: [og + 'roar-1', 0, 2.2], roar2: [og + 'roar-2', 0, 2.6], grunt1: [og + 'roar-4', 0, 0.8], grunt2: [og + 'roar-5', 0, 0.75], dog1: [og + 'dog-1', 0, 0.28], dog2: [og + 'dog-3', 0, 0.29], horse: [og + 'horse-1', 0.2, 1.2],
  wood1: [im + 'impactPlank_medium_000', 0, 0.5], wood2: [im + 'impactWood_heavy_000', 0, 0.3], chop: [og + 'wood_chop-2', 0, 0.19], hammer1: [og + 'hammer-1', 0, 0.25], hammer2: [og + 'hammer-2', 0, 0.19], creak: [rp + 'creak2', 0.3, 0.5],
  plate: [im + 'impactPlate_heavy_000', 0, 0.45], metal: [im + 'impactMetal_heavy_000', 0, 0.16], punch1: [im + 'impactPunch_heavy_000', 0, 0.4], punch2: [im + 'impactPunch_medium_001', 0, 0.35], soft: [im + 'impactSoft_heavy_000', 0, 0.45],
  ice: [og + 'ice-4', 0, 0.8], leather: [rp + 'handleSmallLeather', 0, 0.3], laugh: [og + 'laugh-1', 0, 1.8], applause: [og + 'applause-1', 4, 4.5],
  // long beds for the weather, looped by the game
  rain: [og + 'rain-2', 1, 7, 48], wind: [og + 'wind-4', 1, 8, 40], night: [og + 'crickets-2', 0.5, 11, 40], birds: [og + 'forest-1', 0.5, 13, 40],
};
rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
for (const [name, [file, at, len, rate]] of Object.entries(CUT)) {
  const src = `${from}/${file}.mp3`, peak = -parseFloat(/max_volume: (\S+) dB/.exec(run('sh', ['-c', 'ffmpeg -ss "$1" -t "$2" -i "$3" -af volumedetect -f null - 2>&1', 'sh', at, len, src]).toString())[1]) - 1;
  const fade = rate ? '' : `,afade=t=in:d=0.002,afade=t=out:st=${Math.max(0, len - Math.min(0.25, len * 0.3))}:d=${Math.min(0.25, len * 0.3)}`;
  run('ffmpeg', ['-v', 'error', '-y', '-ss', at, '-t', len, '-i', src, '-af', `volume=${peak.toFixed(1)}dB${fade}`, '-ac', 1, '-ar', rate ? 24000 : 32000, '-b:a', `${rate || 64}k`, '-map_metadata', -1, `${to}/${name}.mp3`]);
}
// No free recording of a war horn was found, so this one is modelled: a low brass note with breath, wobble and a slow swell of overtones.
const R = 32000, N = R * 2.4 | 0, w = new Float32Array(N); let ph = 0, br = 0;
for (let i = 0; i < N; i++) {
  const t = i / R, env = Math.min(1, t / 0.16) * Math.min(1, (2.4 - t) / 0.7), f = 98 * (0.94 + 0.06 * Math.min(1, t / 0.13)) * (1 + 0.004 * Math.sin(t * 31) + 0.002 * Math.sin(t * 13.7)), open = env * (0.75 + 0.25 * Math.sin(Math.min(1, t / 1.1) * 1.57)); ph += f / R * 6.28319; let v = 0;
  for (let k = 1; k < 26; k++) { const h = k * 98, form = Math.exp(-(((h - 430) / 330) ** 2)) + 0.45 * Math.exp(-(((h - 1050) / 420) ** 2)) + 0.12; v += Math.sin(ph * k + k * k * 0.7) * form * Math.pow(open, 0.6 + k * 0.16); }
  br = br * 0.86 + (Math.random() - 0.5) * 0.14; w[i] = Math.tanh(v * 0.34) * env * 0.8 + br * env * 0.5;
}
writeFileSync('/tmp/horn.f32', Buffer.from(w.buffer)); run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', R, '-ac', 1, '-i', '/tmp/horn.f32', '-b:a', '64k', `${to}/horn.mp3`]);
writeFileSync(`${to}/CREDITS.md`, `# Sounds\n\nAll recordings are CC0 1.0 (public domain) according to the npm package [game-sound-effects](https://www.npmjs.com/package/game-sound-effects), which collects them from [Kenney](https://kenney.nl) and authors on [OpenGameArt](https://opengameart.org). They were cut and levelled by \`tools/sounds.mjs\`. \`horn\` was modelled there.\n\n| Sound | File in the package |\n|---|---|\n${Object.entries(CUT).map(([k, [f]]) => `| ${k} | ${f} |`).join('\n')}\n`);
