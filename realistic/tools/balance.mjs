// Plays whole games with a simple bot, on four threads, and shows how often each clan wins.
// clans, maps: which ones. from, to: game numbers (same number, same luck). set: numbers to try in place of the game's own. secs: stop after this long.
import { Game, getMap } from '../src/sim.js';
import { MAPS, CREEPS, CLANS, TOWERS, GEAR, COLS, ROWS, cellX, cellZ, MAX_RANK, MAX_TOWERS } from '../src/data.js';
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const cover = (c, r, R) => samples.reduce((n, p) => n + (Math.hypot(p[0] - cellX(c), p[1] - cellZ(r)) < R), 0);
let samples, cells;
function useMap(id) {
  const m = getMap(id); samples = []; cells = [];
  for (const { pts } of m.paths) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.5) samples.push([a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L]); }
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (m.buildable(c, r)) cells.push([c, r]);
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

// node realistic/tools/balance.mjs '{"clans":["ogre"],"maps":["vale"],"from":1,"to":24,"set":{"TOWERS.vial.dmg":25,"CLANS.ogre.mod.dmg":0.15}}'
import { isMainThread, Worker, workerData, parentPort } from 'node:worker_threads';
const apply = set => { for (const [k, v] of Object.entries(set || {})) { const p = k.split('.'), last = p.pop(); let o = { TOWERS, CLANS, MAPS, CREEPS, ...DATA }[p.shift()]; for (const q of p) o = o[q]; if (!o || !(last in o) && !String(k).startsWith('MAPS')) throw Error('no ' + k); o[last] = v; } };
import * as DATA from '../src/data.js';
const play = ([clan, map, i]) => {
  useMap(map); const rng = seeded(i * 7919), g = new Game(clan, { rng, map }); let early = 0, mid = 0, mini = 0, fin = 0;
  while (g.phase !== 'won' && g.phase !== 'lost') {
    spend(g, rng, 'steady'); g.startWave(); const had = g.lives, dt = 1 / 20; let left = 1, boss = null;
    while (g.phase === 'wave') { g.update(dt); g.events.length = 0; boss ||= g.creeps.find(c => c.b.final); if (boss) left = Math.max(0, boss.hp / boss.max); if (g.creeps.length > 5 || g.creeps.some(c => c.b.boss)) g.usePower(); }
    const d = had - g.lives; if (g.mini) mini += d; else if (g.wave > 29) fin = left; else if (g.wave > 10) mid += d; else early += d;
  }
  return { clan, map, won: g.phase === 'won', wave: g.wave, early, mid, mini, left: g.wave > 29 && !g.mini ? (g.phase === 'won' ? 0 : fin) : 1, spare: g.lives };
};
if (!isMainThread) { apply(workerData.set); parentPort.on('message', m => { if (!m) process.exit(0); parentPort.postMessage(play(m)); }); }
else {
  const o = JSON.parse(process.argv[2] || '{}'), clans = o.clans || Object.keys(CLANS), maps = o.maps || Object.keys(MAPS), jobs = [], out = [], t0 = Date.now();
  for (let i = o.from || 1; i <= (o.to || 8); i++) for (const m of maps) for (const c of clans) jobs.push([c, m, i]);
  const total = jobs.length, stop = o.secs ? t0 + o.secs * 1000 : Infinity;
  await Promise.all([...Array(4)].map(() => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { set: o.set } }); const next = () => { if (Date.now() > stop || !jobs.length) { w.terminate(); ok(); } else w.postMessage(jobs.shift()); }; w.on('message', r => { out.push(r); next(); }); w.on('error', no); next(); })));
  const pct = (a) => a.length ? (a.filter(r => r.won).length + '/' + a.length + ' ' + Math.round(100 * a.filter(r => r.won).length / a.length) + '%').padEnd(12) : '-';
  console.log((o.name || 'base') + '  games', out.length + '/' + total, Math.round((Date.now() - t0) / 1000) + 's');
  for (const c of clans) { const a = out.filter(r => r.clan === c), n = a.length || 1, avg = k => (a.reduce((s, r) => s + r[k], 0) / n); console.log(' ', c.padEnd(6), 'all', pct(a), ...maps.map(m => m + ' ' + pct(a.filter(r => r.map === m))), '| boss left', Math.round(avg('left') * 100) + '%', 'lost early/mid/mini', avg('early').toFixed(1), avg('mid').toFixed(1), avg('mini').toFixed(1), 'before30', a.filter(r => r.wave < 30).length); }
}
