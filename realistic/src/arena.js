// The Arena without the network: a computer rival, and the running account of who sent what. Rules only, so tools can play whole matches.
import { Game, getMap, hash, lucky } from './sim.js';
import { TOWERS, CLANS, GEAR, MAPS, COLS, ROWS, cellX, cellZ, MAX_RANK, MAX_TOWERS } from './data.js';
import { ARENA, PACKS, packHp, flowOf } from './cards.js';

/* ---------- sending ---------- */
export const packWait = (g, id) => (g.waits?.[id] || 0) - g.age;
export const packOpen = (g, id) => Math.max(g.wave + (g.phase === 'build' ? 1 : 0), 1) >= PACKS[id].wave;
export const gather = (g, dt) => { g.age = (g.age || 0) + dt; g.souls = Math.min(ARENA.most, (g.souls ?? ARENA.souls) + flowOf(g.wave) * dt); }; // Souls, the purse for sending
export function send(g, id) { // pays for a pack with Souls, never with coins
  const p = PACKS[id]; if (!packOpen(g, id) || packWait(g, id) > 0 || g.phase === 'lost' || g.phase === 'won' || !(g.souls >= p.cost)) return false; g.souls -= p.cost;
  (g.waits ??= {})[id] = g.age + ARENA.cool; (g.sent ??= {})[id] = (g.sent[id] || 0) + 1; g.rev++; return true;
}
export function take(g, id, level, times = 1) { const p = PACKS[id]; if (p) for (let i = 0; i < Math.min(4, times); i++) g.receive(id, p.n, p.gap, packHp(level)); }

/* ---------- the computer ---------- */
const spots = {};
function places(id) { // squares beside the road, and how much road each of them sees
  if (spots[id]) return spots[id]; const m = getMap(id), road = [], cells = [];
  for (const { pts } of m.paths) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.5) road.push([a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L]); }
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (m.buildable(c, r)) cells.push([c, r]); return spots[id] = { road, cells };
}
const sees = (id, c, r, R) => places(id).road.reduce((n, p) => n + (Math.hypot(p[0] - cellX(c), p[1] - cellZ(r)) < R), 0);
export function spend(g, R) {
  for (let i = g.bag.length; i--;) { const t = g.towers.filter(t => !g.whyNot(g.bag[i], t)).sort((a, b) => b.spent - a.spent)[0]; if (t) g.equipFromBag(i, t); }
  for (let guard = 0; guard < 40; guard++) {
    const most = Math.min(MAX_TOWERS, 4 + g.wave), roll = R();
    if (g.towers.length < most && (roll < 0.5 || g.towers.length < 3)) {
      const list = g.deck.filter(t => !g.atLimit(t)); if (!list.length) return; const type = g.towers.length < 2 ? list.reduce((a, b) => TOWERS[b].cost < TOWERS[a].cost ? b : a) : list[Math.floor(R() * list.length)]; if (g.coins < TOWERS[type].cost) return;
      g.build(type, ...places(g.map.id).cells.filter(([c, r]) => g.canBuild(c, r)).map(p => [sees(g.map.id, p[0], p[1], TOWERS[type].range) * (0.75 + 0.5 * R()), p]).sort((a, b) => b[0] - a[0])[0][1]);
    } else if (!g.towers.length) return;
    else {
      const t = g.towers[Math.floor(R() * g.towers.length)];
      if (roll < 0.3 && t.level < 3) { if (!g.levelUp(t, t.path ?? (R() < 0.5 ? 0 : 1))) return; }
      else if (roll > 0.8) { const slot = t.gear.indexOf(null), ids = Object.keys(GEAR).filter(i => g.gearUnlocked(i) && GEAR[i].cost <= g.coins && !['lens', 'charm'].includes(i) && !g.whyNot(i, t)).sort((a, b) => GEAR[b].cost - GEAR[a].cost); if (slot >= 0 && ids.length) g.buyGear(ids[Math.floor(R() * Math.min(4, ids.length))], t, slot); }
      else { const a = ['might', 'might', 'swift', 'fate', 'sight'][Math.floor(R() * 5)]; if (t.ranks[a] < MAX_RANK && !g.enhance(t, a)) return; }
    }
  }
}
// slow: seconds between two thoughts. tough: how much tougher its foes are than yours. send: how often a thought is about sending.
export const SKILL = { easy: { name: 'Easy', slow: 7, tough: 2.6, send: 0.25, level: 1 }, normal: { name: 'Normal', slow: 3, tough: 1.15, send: 0.4, level: 1 }, hard: { name: 'Hard', slow: 1.5, tough: 0.5, send: 0.7, level: 3 } };
const NAMES = ['Old Marrow', 'Sister Vane', 'Brannoch', 'The Tinker', 'Lady Hask', 'Grey Osric', 'Wick', 'Mother Thistle'];
export class Bot {
  constructor(seed, map, skill = 'normal') {
    this.luck = hash('bot' + seed); const R = this.R = lucky(this), clans = Object.keys(CLANS); this.bot = true; this.skill = SKILL[skill]; this.name = NAMES[Math.floor(R() * NAMES.length)]; const clan = clans[Math.floor(R() * clans.length)];
    this.game = new Game(clan, { mode: 'arena', map, seed }); this.game.age = 0; const all = Object.keys(PACKS); this.pack = []; while (this.pack.length < 4) { const id = all[Math.floor(R() * all.length)]; if (!this.pack.includes(id)) this.pack.push(id); }
    this.levels = Object.fromEntries(this.pack.map(id => [id, this.skill.level])); this.think = 1; this.rest = ARENA.rest + 3;
  }
  get clan() { return this.game.clan; } get lives() { return this.game.lives; } get wave() { return this.game.wave; } get towers() { return this.game.towers.length; } get sent() { return this.game.sent || {}; } get lost() { return this.game.phase === 'lost'; }
  receive(id, level, times) { const p = PACKS[id]; for (let i = 0; i < times; i++) this.game.receive(id, p.n, p.gap, packHp(level) * this.skill.tough); }
  update(dt) {
    const g = this.game; if (this.lost) return; gather(g, dt); if (g.phase === 'build' && (this.rest -= dt) <= 0) { g.startWave(); this.rest = ARENA.rest; } g.tough = this.skill.tough; g.update(dt); g.events.length = 0;
    if ((this.think -= dt) > 0) return; this.think = this.skill.slow * (0.6 + 0.8 * this.R());
    if (g.creeps.length > 6 && g.powerCd <= 0) g.usePower();
    if (g.wave > 0 && this.R() < this.skill.send) { const open = this.pack.filter(id => packOpen(g, id)), id = open[Math.floor(this.R() * open.length)]; if (id) send(g, id); }
    spend(g, this.R);
  }
}
// A match against a rival of any kind: what they have sent since we last looked goes onto our road, and the other way round for a computer rival.
export class Match {
  constructor(game, rival, levels) { Object.assign(this, { game, rival, levels, seen: {}, given: {}, over: null }); game.age = 0; game.souls = ARENA.souls; }
  update(dt) {
    const { game: g, rival: r } = this; if (this.over) return; g.phase === 'lost' ? g.age += dt : gather(g, dt); r.update?.(dt);
    for (const [id, n] of Object.entries(r.sent)) { const d = n - (this.seen[id] || 0); if (d > 0 && PACKS[id]) { this.seen[id] = n; take(g, id, r.levels[id] || 1, d); this.news?.(id, d); } }
    if (r.receive) for (const [id, n] of Object.entries(g.sent || {})) { const d = n - (this.given[id] || 0); if (d > 0) { this.given[id] = n; r.receive(id, this.levels[id] || 1, d); } }
    if (r.live) { if ((this.talk = (this.talk || 0) - dt) <= 0) { this.talk = 0.4; r.tell(g); } if (r.cut > 30) return void (this.over = 'void'); }
    if (g.phase === 'lost') { // whoever stood longer has won. A live rival's news may still be on its way, so wait a moment
      if (g.fell === undefined) { g.fell = g.age; r.tell?.(g, true); } if (r.live && g.age - g.fell < 1.5) return;
      const d = r.lost === false || r.lost === undefined ? null : r.live ? g.fell - r.lost : 0; this.over = d === null || d < -0.75 ? 'lost' : d > 0.75 ? 'won' : 'draw';
    } else if (r.lost !== false && r.lost !== undefined || r.gone) this.over = 'won';
  }
}
export const arenaMap = seed => Object.keys(MAPS)[hash('map' + seed) % 4];
