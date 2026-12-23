// Plays whole games with a simple bot and reports how far each clan gets.
// Usage: node tools/balance.mjs [games] [map,map] [steady|casual] [creep health factor] [boss health factor] [late crowd health]
import { Game, getMap } from '../src/sim.js';
import { MAPS, CREEPS, CLANS, TOWERS, GEAR, COLS, ROWS, cellX, cellZ, MAX_RANK, MAX_TOWERS } from '../src/data.js';
const N = +process.argv[2] || 12;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const cover = (c, r, R) => samples.reduce((n, p) => n + (Math.hypot(p[0] - cellX(c), p[1] - cellZ(r)) < R), 0);
let samples, cells;
function useMap(id) {
  if (process.argv[5]) MAPS[id].hp *= +process.argv[5];
  if (process.argv[7]) MAPS[id].crowd = +process.argv[7];
  if (process.argv[6]) for (const b of ['gorrund', 'odo', 'aldous', 'ysmere', MAPS[id].boss]) CREEPS[b].hp *= +process.argv[6];
  const m = getMap(id); samples = []; cells = [];
  for (const { pts } of m.paths) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.5) samples.push([a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L]); }
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (m.buildable(c, r)) cells.push([c, r]);
  console.log(`== ${id} (health x${MAPS[id].hp}): road ${m.paths.map(p => p.total.toFixed(0)).join(' + ')}, ${cells.length} free cells`);
}

function spend(g, rng, style) {
  if (style !== 'casual') for (let i = g.bag.length; i--;) { const t = g.towers.filter(t => !g.whyNot(g.bag[i], t)).sort((a, b) => b.spent - a.spent)[0]; if (t) g.equipFromBag(i, t); } // puts on what bosses dropped
  if (style !== 'casual') for (const t of [...g.towers].sort((a, b) => b.spent - a.spent)) if (g.coins > 1000 && !t.gear.includes(null)) g.openSlot(t);
  for (let guard = 0; guard < 200; guard++) {
    const maxT = style === 'casual' ? MAX_TOWERS : Math.min(MAX_TOWERS, 4 + g.wave), roll = rng();
    if (g.towers.length < maxT && (roll < 0.5 || g.towers.length < 3)) {
      const list = CLANS[g.clan].towers.filter(t => !g.atLimit(t)), type = g.towers.length < 2 ? list[0] : list[Math.floor(rng() * list.length)];
      if (g.coins < TOWERS[type].cost) return;
      const best = cells.filter(([c, r]) => g.canBuild(c, r)).map(p => [cover(p[0], p[1], TOWERS[type].range) * (0.75 + 0.5 * rng()), p]).sort((a, b) => b[0] - a[0])[0][1];
      g.build(type, ...best);
    } else if (style === 'casual' || !g.towers.length) { return; }
    else {
      const t = g.towers[Math.floor(rng() * g.towers.length)];
      if (roll < 0.3 && t.level < 3) { if (!g.levelUp(t, t.path ?? (rng() < 0.5 ? 0 : 1))) return; }
      else if (roll > 0.8) {
        const slot = t.gear.indexOf(null), ids = Object.keys(GEAR).filter(i => g.gearUnlocked(i) && GEAR[i].cost <= g.coins && !['lens', 'charm'].includes(i) && !g.whyNot(i, t)).sort((a, b) => GEAR[b].cost - GEAR[a].cost);
        if (slot >= 0 && ids.length) g.buyGear(ids[Math.floor(rng() * Math.min(4, ids.length))], t, slot);
      } else {
        const a = ['might', 'might', 'swift', 'fate', 'sight'][Math.floor(rng() * 5)];
        if (t.ranks[a] < MAX_RANK && !g.enhance(t, a)) return;
      }
    }
  }
}
for (const map of process.argv[3]?.split(',') || Object.keys(MAPS)) for (const style of process.argv[4] ? [process.argv[4]] : ['casual', 'steady']) for (const clan in CLANS) {
  if (clan === 'elf' && (process.argv[4] || style === 'casual')) useMap(map);
  const ends = [], lives = [], leak = {}; let wins = 0; const at = {};
  for (let i = 1; i <= N; i++) {
    const rng = seeded(i * 7919), g = new Game(clan, { rng, map });
    while (g.phase !== 'won' && g.phase !== 'lost') {
      spend(g, rng, style); g.startWave(); const had = g.lives;
      while (g.phase === 'wave') { g.update(1 / 20); g.events.length = 0; if (style === 'steady' && g.creeps.length > 5 || g.creeps.some(c => c.b.boss)) g.usePower(); }
      const part = g.mini ? 'minis' : g.wave > 29 ? 'final' : g.wave > 10 ? '11-29' : '1-10'; leak[part] = (leak[part] || 0) + had - g.lives;
      if ([5, 10, 15, 20, 25].includes(g.wave)) (at[g.wave] ??= []).push(g.lives);
    }
    ends.push(g.wave); if (g.phase === 'won') { wins++; lives.push(g.lives); }
  }
  ends.sort((a, b) => a - b);
  console.log(style.padEnd(7), clan.padEnd(6), `wins ${wins}/${N}`, 'median wave', ends[N >> 1], 'range', ends[0] + '-' + ends[N - 1], 'lives left', lives.join(',') || '-', '| lives lost per game', Object.entries(leak).map(([k, v]) => `${k}:${(v / N).toFixed(1)}`).join(' '), '| avg lives at', Object.entries(at).map(([w, l]) => `${w}:${(l.reduce((a, b) => a + b) / l.length).toFixed(0)}(${l.length})`).join(' '));
}
