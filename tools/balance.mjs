// Plays whole games with a simple bot and reports how far each clan gets.
import { Game, buildable, PATH } from '../src/sim.js';
import { CLANS, TOWERS, GEAR, COLS, ROWS, cellX, cellZ, MAX_RANK } from '../src/data.js';
const N = +process.argv[2] || 12;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const cover = (c, r, R) => PATH.pts.length && (() => { let n = 0; for (const p of samples) if (Math.hypot(p[0] - cellX(c), p[1] - cellZ(r)) < R) n++; return n; })();
const samples = []; for (let i = 1; i < PATH.pts.length; i++) { const [a, b] = [PATH.pts[i - 1], PATH.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.5) samples.push([a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L]); }
const cells = []; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (buildable(c, r)) cells.push([c, r]);

function spend(g, rng, style) {
  for (let guard = 0; guard < 200; guard++) {
    const maxT = style === 'casual' ? 30 : Math.min(16, 4 + g.wave), roll = rng();
    if (g.towers.length < maxT && (roll < 0.5 || g.towers.length < 3)) {
      const list = CLANS[g.clan].towers, type = g.towers.length < 2 ? list[0] : list[Math.floor(rng() * 4)];
      if (g.coins < TOWERS[type].cost) return;
      const best = cells.filter(([c, r]) => g.canBuild(c, r)).map(p => [cover(p[0], p[1], TOWERS[type].range) * (0.75 + 0.5 * rng()), p]).sort((a, b) => b[0] - a[0])[0][1];
      g.build(type, ...best);
    } else if (style === 'casual') { return; }
    else {
      const t = g.towers[Math.floor(rng() * g.towers.length)];
      if (roll > 0.8) {
        const slot = t.gear.indexOf(null), ids = Object.keys(GEAR).filter(i => g.gearUnlocked(i) && GEAR[i].cost <= g.coins && !['lens', 'charm'].includes(i)).sort((a, b) => GEAR[b].cost - GEAR[a].cost);
        if (slot >= 0 && ids.length) g.buyGear(ids[Math.floor(rng() * Math.min(4, ids.length))], t, slot);
      } else {
        const a = ['might', 'might', 'swift', 'fate', 'sight'][Math.floor(rng() * 5)];
        if (t.ranks[a] < MAX_RANK && !g.enhance(t, a)) return;
      }
    }
  }
}
for (const style of ['casual', 'steady']) for (const clan in CLANS) {
  const ends = [], lives = []; let wins = 0; const at = {};
  for (let i = 1; i <= N; i++) {
    const rng = seeded(i * 7919), g = new Game(clan, { rng });
    while (g.phase !== 'won' && g.phase !== 'lost') {
      spend(g, rng, style); g.startWave();
      while (g.phase === 'wave') { g.update(1 / 20); g.events.length = 0; }
      if ([5, 10, 15, 20, 25].includes(g.wave)) (at[g.wave] ??= []).push(g.lives);
    }
    ends.push(g.wave); if (g.phase === 'won') { wins++; lives.push(g.lives); }
  }
  ends.sort((a, b) => a - b);
  console.log(style.padEnd(7), clan.padEnd(6), `wins ${wins}/${N}`, 'median wave', ends[N >> 1], 'range', ends[0] + '-' + ends[N - 1], 'lives left', lives.join(',') || '-', '| avg lives at', Object.entries(at).map(([w, l]) => `${w}:${(l.reduce((a, b) => a + b) / l.length).toFixed(0)}(${l.length})`).join(' '));
}
