// Pure game rules. No rendering here, so tools/balance.mjs can run whole games headless.
import { CARD, ARENA, scoreOf, arenaHp } from './cards.js';
import { COLS, ROWS, CELL, cellX, cellZ, MAPS, START_COINS, START_LIVES, MAX_RANK, LEVELS, MAX_TOWERS, MINIS, WEATHER, weatherAt, TOWERS, CLANS, GEAR, SLOTS, EXTRA_SLOT, crowdHp, earlyHp, easeHp, CREEPS, SURGE, surgeList, WAVES, rivalOf, PATHS, FAMILIES, POWERS, POWER_WAIT, SUMMON, waveList, endlessHp, waveHp, waveCoin, waveBonus } from './data.js';

/* ---------- maps ---------- */
function layRoad(corners) {
  const pts = corners.map(([c, r]) => [cellX(c), cellZ(r)]);
  pts[pts.length - 1][0] += 1.2;
  const out = [pts[0]], R = 1.5;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const d = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u = [(a[0] - b[0]) / d(a, b), (a[1] - b[1]) / d(a, b)], v = [(c[0] - b[0]) / d(b, c), (c[1] - b[1]) / d(b, c)];
    for (let k = 0; k <= 8; k++) { // rounded corner (quadratic curve)
      const t = k / 8, p = (1 - t) ** 2, q = t * t;
      out.push([b[0] + u[0] * R * p + v[0] * R * q, b[1] + u[1] * R * p + v[1] * R * q]);
    }
  }
  out.push(pts[pts.length - 1]);
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, len, total: len[len.length - 1] };
}
export function pathAt({ pts, len }, d) {
  let i = 1;
  while (i < len.length - 1 && len[i] < d) i++;
  const t = (d - len[i - 1]) / (len[i] - len[i - 1]), a = pts[i - 1], b = pts[i];
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dz: b[1] - a[1] };
}
const key = (c, r) => c + ',' + r, maps = {};
// Works out roads, river and buildable cells for a map once, then reuses them.
export function getMap(id) {
  if (maps[id]) return maps[id];
  const m = MAPS[id], roadCells = new Set(), blocked = new Set(m.blocked.map(([c, r]) => key(c, r)));
  for (const road of m.roads) for (let i = 1; i < road.length; i++) {
    let [c, r] = road[i - 1]; const [c2, r2] = road[i];
    roadCells.add(key(c, r));
    while (c !== c2 || r !== r2) { c += Math.sign(c2 - c); r += Math.sign(r2 - r); roadCells.add(key(c, r)); }
  }
  const river = m.river && { ...m.river, pts: m.river.pts.map(([c, r]) => [cellX(c), cellZ(r)]) };
  const riverDist = (x, z) => { // distance from the middle of the stream
    let best = Infinity;
    if (river) for (let i = 1; i < river.pts.length; i++) {
      const [a, b] = [river.pts[i - 1], river.pts[i]], vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)));
      best = Math.min(best, Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t));
    }
    return best;
  };
  const free = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !roadCells.has(key(c, r)) && !blocked.has(key(c, r)) && !(river && riverDist(cellX(c), cellZ(r)) < river.width + 0.35);
  return maps[id] = { id, ...m, paths: m.roads.map(layRoad), river, riverDist, buildable: free, isRoad: (c, r) => roadCells.has(key(c, r)) };
}

export const MODES = ['First', 'Strongest', 'Nearest'];

// Luck that can be saved and picked up again: the same seed and the same orders give the same game.
export const hash = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return (h ^ h >>> 13) >>> 0; };
export const lucky = (o, k = 'luck') => () => { let t = o[k] = (o[k] + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// mode: 'campaign' (30 waves, then endless if wished), 'arcade' (goes on until the gate falls, for points) or 'arena' (against a rival who sends monsters).
// seed: fixes the luck of the waves. deck: the six towers that can be built. cards: the level of each tower card that counts in this game.
export class Game {
  constructor(clan, { rng = Math.random, save = null, map = 'vale', mode = 'campaign', seed = null, deck = null, cards = {} } = {}) {
    if (save) { mode = save.mode || 'campaign'; seed = save.seed ?? null; deck = save.deck || null; cards = save.cards || {}; }
    if (seed !== null) { this.luck = save?.luck ?? seed | 0; rng = lucky(this); }
    Object.assign(this, { mode, seed, deck: deck || CLANS[clan].towers, cards, score: save?.score || 0, mail: [] });
    this.map = getMap(MAPS[save?.map] ? save.map : save ? 'vale' : map); // saves from draft 1 have no map
    Object.assign(this, { clan, lane: 0, minis: 0, mini: null, endless: false, powerCd: 0, rallyT: 0, hero: { kills: 0, dealt: 0, stats: { greed: 0 } }, rng, coins: START_COINS, lives: START_LIVES, wave: 0, phase: 'build', towers: [], creeps: [], shots: [], drops: [], surges: {}, penny: 0, bag: [], events: [], queue: [], time: 0, rev: 0, uid: 1, kills: 0, earned: 0 }); if (mode !== 'campaign') this.endless = true; if (mode === 'arena') this.coins = ARENA.coins;
    if (save) {
      Object.assign(this, { coins: save.coins, lives: save.lives, wave: save.wave, minis: save.minis ?? MINIS.filter(m => save.wave > m[0]).length, endless: !!save.endless || mode !== 'campaign', powerCd: save.powerCd || 0, bag: save.bag, kills: save.kills, earned: save.earned, surges: { ...save.surges } });
      for (const s of save.towers) this.towers.push({ ...this.makeTower(s.type, s.c, s.r), ranks: s.ranks, path: s.path ?? null, level: s.level ?? (s.path == null ? 1 : Object.values(s.ranks).reduce((a, b) => a + b) >= 14 ? 3 : 2), gear: s.gear, mode: s.mode, spent: s.spent, kills: s.kills, dealt: s.dealt });
      for (const t of this.towers) t.gear = t.gear.map(id => { const f = id && GEAR[id].family; if (!f || TOWERS[t.type].family === f) return id; this.bag.push(id); return null; }); // a special item whose tower changed kind goes back to the bag
      this.recalc();
    }
  }
  serialize() {
    return { ...(this.mode === 'campaign' ? {} : { mode: this.mode, seed: this.seed, luck: this.luck, deck: this.deck, cards: this.cards, score: this.score }), map: this.map.id, clan: this.clan, coins: this.coins, lives: this.lives, wave: this.wave, minis: this.minis, endless: this.endless, powerCd: this.powerCd, bag: this.bag, kills: this.kills, earned: this.earned, surges: { [this.wave + 1]: this.surges[this.wave + 1] },
      towers: this.towers.map(({ type, c, r, ranks, path, level, gear, mode, spent, kills, dealt }) => ({ type, c, r, ranks, path, level, gear, mode, spent, kills, dealt })) };
  }
  emit(t, data) { this.events.push({ t, ...data }); }

  /* ---------- player actions ---------- */
  makeTower(type, c, r) {
    return { id: this.uid++, type, c, r, x: cellX(c), z: cellZ(r), ranks: { might: 0, swift: 0, sight: 0, fate: 0 }, path: null, level: 1, form: TOWERS[type], gear: Array(SLOTS).fill(null), mode: 0, cd: 0, spent: TOWERS[type].cost, kills: 0, dealt: 0 };
  }
  towerAt(c, r) { return this.towers.find(t => t.c === c && t.r === r); }
  canBuild(c, r) { return this.map.buildable(c, r) && !this.towerAt(c, r); }
  full() { return this.towers.length >= MAX_TOWERS; }
  atLimit(type) { const n = TOWERS[type].limit; return !!n && this.towers.filter(t => t.type === type).length >= n; }
  pay(n) { if (this.coins < n) return false; this.coins -= n; return true; }
  build(type, c, r) {
    if (!this.canBuild(c, r) || !this.deck.includes(type) || this.full() || this.atLimit(type) || !this.pay(TOWERS[type].cost)) return null;
    const t = this.makeTower(type, c, r);
    this.towers.push(t); this.recalc(); this.emit('build', { tower: t });
    return t;
  }
  sellValue(t) { return Math.round(t.spent * 0.7); }
  sell(t) {
    this.coins += this.sellValue(t);
    this.bag.push(...t.gear.filter(Boolean));
    this.towers.splice(this.towers.indexOf(t), 1);
    this.recalc(); this.emit('sell', { tower: t });
  }
  rankCost(t, attr) { return Math.round((22 + TOWERS[t.type].cost * 0.2) * 1.3 ** t.ranks[attr]); }
  enhance(t, attr) {
    const cost = this.rankCost(t, attr);
    if (t.ranks[attr] >= MAX_RANK || !this.pay(cost)) return false;
    t.ranks[attr]++; t.spent += cost; this.recalc(); this.emit('enhance', { tower: t });
    return true;
  }
  levelCost(t) { return t.level < LEVELS.length ? Math.round(TOWERS[t.type].cost * LEVELS[t.level].cost / 5) * 5 : 0; }
  levelUp(t, path = t.path) { // level 2 needs a path (0 or 1); level 3 keeps it
    const cost = this.levelCost(t);
    if (!cost || !PATHS[t.type][path] || (t.path !== null && t.path !== path) || !this.pay(cost)) return false;
    t.level++; t.path = path; t.spent += cost; this.recalc(); this.emit('level', { tower: t });
    return true;
  }
  // The clan's power. Damage is a share of the wave's base health, so it stays useful all game.
  usePower() {
    if (this.phase !== 'wave' || this.powerCd > 0 || !this.creeps.length) return false;
    const p = POWERS[this.clan]; this.powerCd = POWER_WAIT; this.casts = (this.casts || 0) + 1;
    if (p.rally) this.rallyT = p.time;
    for (const c of [...this.creeps]) {
      if (c.dead || (p.stun && c.b.air && !p.air)) continue;
      const k = this.grip(c);
      if (p.stun) c.stunT = Math.max(c.stunT, p.stun * this.hold(c));
      if (p.slow && (c.slowT <= 0 || p.slow * this.hold(c) >= c.slow)) { c.slow = p.slow * this.hold(c); c.slowT = p.time; }
      if (p.fear) c.fearT = p.fear * k;
      if (p.curse && (c.curseT <= 0 || p.curse >= c.curse)) { c.curse = p.curse; c.curseT = p.time; }
      if (p.hurt) this.wound(c, waveHp(this.wave) * endlessHp(this.wave) * this.map.hp * p.hurt * (c.b.boss ? 3 : 1), this.hero);
    }
    this.rev++; this.emit('power', { clan: this.clan });
    return true;
  }
  goEndless() { if (this.phase !== 'won') return; this.endless = true; this.phase = 'build'; this.recalc(); }
  // What the next (or current) round is: a wave number, and a mini boss when one is due.
  miniDue() { if (this.mode === 'arena') return null; const m = MINIS[this.minis]; return m && this.wave === m[0] ? rivalOf(this.clan, m[1]) : null; }
  get round() { const mini = this.phase === 'build' ? this.miniDue() : this.mini; return { mini, n: this.wave + (this.phase === 'build' && !mini ? 1 : 0) }; }
  get weather() { return weatherAt(this.round.n); }
  roundList() { const r = this.round, list = r.mini ? [[r.mini, 1, 1]] : waveList(r.n, this.map.id, this.clan); return r.mini || r.n < SURGE.from ? list : surgeList(list, this.surges[r.n] ??= this.seed === null ? this.rng() : hash(`${this.seed}:${r.n}`) / 4294967296); }
  get surge() { // how many more creeps this round has than usual, in percent
    const r = this.round; if (r.mini || r.n < SURGE.from) return 0; const sum = l => l.reduce((n, g) => n + (CREEPS[g[0]].boss ? 0 : g[1]), 0), base = sum(waveList(r.n, this.map.id, this.clan)); return Math.round((sum(this.roundList()) / base - 1) * 100);
  }
  grip(c) { return c.b.boss && !c.b.minion ? 0.5 : 1; }
  hold(c) { return this.grip(c) * (1 - (c.b.resist || 0)); } // how much of a slow, root or stun works. Ordinary bosses shrug off half of slows and stuns; bosses that call helpers do not
  gearUnlocked(id) { return this.wave - (this.phase === 'wave' && !this.mini) >= GEAR[id].wave; } // counts finished waves
  // Why an item cannot go on a tower, in words, or null when it can. Without a slot it needs an empty one; with a slot it swaps.
  whyNot(id, t, slot = t.gear.indexOf(null)) {
    const f = GEAR[id].family;
    if (f && TOWERS[t.type].family !== f) return `Only for ${FAMILIES[f].name.toLowerCase()}`;
    if (f && t.gear.some((g, i) => g === id && i !== slot)) return 'It already has one';
    return slot < 0 ? 'Its gear slots are full' : null;
  }
  fit(id, t, slot = t.gear.indexOf(null)) { if (t.gear[slot]) this.bag.push(t.gear[slot]); t.gear[slot] = id; this.recalc(); this.emit('enhance', { tower: t }); return true; }
  buyGear(id, t, slot) { return !this.whyNot(id, t, slot) && this.gearUnlocked(id) && this.pay(GEAR[id].cost) && this.fit(id, t, slot); }
  buyItem(id) { if (!this.gearUnlocked(id) || !this.pay(GEAR[id].cost)) return false; this.bag.push(id); this.rev++; this.emit('bought', { id }); return true; }
  itemValue(id) { return Math.round(GEAR[id].cost / 2); }
  sellItem(i) { const [id] = this.bag.splice(i, 1); if (!id) return false; this.coins += this.itemValue(id); this.rev++; this.emit('bought', { id }); return true; }
  equipFromBag(i, t, slot) { return !!this.bag[i] && !this.whyNot(this.bag[i], t, slot) && this.fit(this.bag.splice(i, 1)[0], t, slot); }
  moveGear(a, i, b, slot) { // from one tower to another, or between slots of the same one
    const id = a.gear[i]; if (!id) return false;
    if (a === b) { if (slot === undefined || slot === i) return false; [a.gear[i], a.gear[slot]] = [a.gear[slot], id]; this.rev++; return true; }
    if (this.whyNot(id, b, slot)) return false;
    a.gear[i] = null; return this.fit(id, b, slot);
  }
  unequip(t, slot) { if (t.gear[slot]) { this.bag.push(t.gear[slot]); t.gear[slot] = null; this.recalc(); } }
  loot(c) { // a beaten boss leaves a special item that suits one of your towers, a new one if possible
    const mine = new Set(this.towers.map(t => TOWERS[t.type].family)), have = new Set([...this.bag, ...this.towers.flatMap(t => t.gear)]);
    const all = Object.keys(GEAR).filter(id => mine.has(GEAR[id].family)), fresh = all.filter(id => !have.has(id)), list = fresh.length ? fresh : all;
    if (!list.length) return;
    const id = list[Math.floor(this.rng() * list.length)]; this.bag.push(id); this.rev++; this.emit('loot', { id, creep: c, x: c.x, z: c.z });
  }
  slotWait(t) { return t.gear.length > SLOTS ? null : t.level < LEVELS.length ? 'Needs level 3' : this.wave - (this.phase === 'wave' && !this.mini) < EXTRA_SLOT.wave ? `After wave ${EXTRA_SLOT.wave}` : ''; } // null: already open, '': can be bought
  openSlot(t) {
    if (this.slotWait(t) !== '' || !this.pay(EXTRA_SLOT.cost)) return false;
    t.gear.push(null); t.spent += EXTRA_SLOT.cost; this.recalc(); this.emit('enhance', { tower: t }); return true;
  }
  setMode(t, m) { t.mode = m; this.rev++; }

  // Works out each tower's final numbers. Runs only when something changes.
  recalc() {
    const mod = CLANS[this.clan].mod, sky = WEATHER[this.weather];
    for (const t of this.towers) {
      const { x = {}, name, note, ...more } = PATHS[t.type][t.path] || {}, base = TOWERS[t.type], card = 1 + CARD.dmg * (this.cards[t.type] || 0);
      t.form = { ...base, ...more, dmg: base.dmg * (x.dmg || 1) * card, rate: base.rate * (x.rate || 1), range: base.range * (x.range || 1) };
      for (const id of t.gear) if (id) { // items that change how the weapon works
        const f = t.form, g = GEAR[id];
        if (g.multi) { if (f.attack === 'shot') { f.attack = 'volley'; f.volley = 1 + g.multi; } else f[f.attack] += g.multi + 1; }
        if (g.splash && f.splash) f.splash *= 1 + g.splash;
        for (const k of ['bossDmg', 'airDmg']) if (g[k]) f[k] = (f[k] || 0) + g[k];
        for (const k of ['execute', 'curse']) if (g[k]) f[k] = Math.max(f[k] || 0, g[k]);
        if (g.stun) f.stun = (f.stun || 0) + g.stun;
        if (g.echo) f.echo = g.echo;
      }
    }
    for (const t of this.towers) {
      const b = t.form, lv = LEVELS[t.level - 1], s = { dmg: 0, spd: lv.spd + (sky.spd || 0), range: lv.range + (sky.range || 0), crit: b.crit || 0, slow: b.slow || 0, burn: b.burn || 0, greed: b.greed || 0, pen: 1 - (1 - (mod.pen || 0)) * (1 - (b.pen || 0)), arc: 0 };
      for (const id of t.gear) if (id) {
        const g = GEAR[id];
        for (const k of ['dmg', 'spd', 'range', 'crit', 'greed', 'arc']) s[k] += g[k] || 0;
        s.slow = Math.max(s.slow, g.slow || 0); s.burn += g.burn || 0;
        if (g.pen) s.pen = 1 - (1 - s.pen) * (1 - g.pen);
      }
      for (const o of this.towers) { // strongest aura of each kind applies
        const a = o.form.aura;
        if (a && o !== t && Math.hypot(o.x - t.x, o.z - t.z) <= 6) { s.aDmg = Math.max(s.aDmg || 0, a.dmg || 0); s.aSpd = Math.max(s.aSpd || 0, a.spd || 0); s.aCrit = Math.max(s.aCrit || 0, a.crit || 0); }
      }
      const k = t.ranks;
      t.stats = {
        dmg: b.dmg * (1 + 0.18 * k.might) * lv.dmg * (b.attack === 'chain' ? 1 + (sky.bolt || 0) : 1) * (b.type === 'magic' ? 1 + (sky.magic || 0) : 1) * (1 + s.dmg + (s.aDmg || 0) + (mod.dmg || 0)),
        rate: b.rate * (1 + 0.08 * k.swift) * (1 + s.spd + (s.aSpd || 0)),
        range: b.range * (1 + 0.04 * k.sight) * (1 + s.range + (mod.range || 0)),
        crit: Math.min(1, 0.05 + 0.04 * k.fate + s.crit + (s.aCrit || 0) + (mod.crit || 0)),
        slow: s.slow, burn: s.burn * (1 + (sky.burn || 0) + (mod.burn || 0)), greed: s.greed, pen: s.pen, arc: s.arc, curse: b.curse || 0, stun: b.stun || 0,
      };
    }
    this.rev++;
  }

  /* ---------- waves ---------- */
  startWave() {
    if (this.phase !== 'build') return false;
    const { mini, n } = this.round, list = this.roundList();
    this.wave = n; this.mini = mini; if (mini) this.minis++;
    this.phase = 'wave'; this.queue = [];
    let at = 0.5;
    for (const [type, n, gap, share] of list) for (let i = 0; i < n; i++) { this.queue.push({ type, at, share }); at += gap; }
    this.time = this.penny = 0; this.recalc();
    this.emit('wave', { n: this.wave, mini, boss: list.map(g => g[0]).find(t => CREEPS[t].boss) });
    return true;
  }
  spawn(type, d = 0, path = this.map.paths[this.lane++ % this.map.paths.length], haste = 1, share = 1, sent = 0) {
    const b = CREEPS[type], hp = (sent || this.tough || 1) * (this.mode === 'arena' ? arenaHp(this.wave) : 1) * waveHp(this.wave) * endlessHp(this.wave) * b.hp * this.map.hp * earlyHp(this.wave, this.map.id) * easeHp(this.map.id, this.clan) * (b.mini ? this.map.mini ?? 1 : b.boss || haste > 1 ? 1 : crowdHp(this.wave, this.map.id));
    const c = { id: this.uid++, type, b, hp, max: hp, d, path, haste, share, callT: SUMMON.every, sent, fearT: 0, pushCd: 0, slow: 0, slowT: 0, burn: 0, burnT: 0, curse: 0, curseT: 0, stunT: 0, stunCd: 0, turns: 0, shield: 0, shieldT: 0, mendT: 0, chargeT: 0, side: b.boss ? 0 : (this.rng() - 0.5) * 0.9, dead: false };
    this.place(c); this.creeps.push(c); this.emit('spawn', { creep: c });
  }
  place(c) {
    const p = pathAt(c.path, Math.max(0, c.d)), l = Math.hypot(p.dx, p.dz) || 1;
    c.dx = p.dx / l; c.dz = p.dz / l; c.x = p.x - c.dz * c.side; c.z = p.z + c.dx * c.side;
  }
  update(dt) {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.time += dt; this.rallyT -= dt; if (this.phase === 'wave') this.powerCd = Math.max(0, this.powerCd - dt);
    while (this.queue.length && this.queue[0].at <= this.time) { const q = this.queue.shift(); this.spawn(q.type, 0, undefined, q.haste, q.share); }
    if (this.mail.length && this.wave) { for (const m of this.mail) if ((m.wait -= dt) <= 0) this.spawn(m.type, 0, undefined, 1, ARENA.share, m.hp); this.mail = this.mail.filter(m => m.wait > 0); }
    for (const c of [...this.creeps]) this.moveCreep(c, dt);
    for (const t of this.towers) this.fire(t, dt);
    for (const s of this.shots) this.moveShot(s, dt);
    for (const d of this.drops) if ((d.age += dt) > 3) this.collect(d);
    this.creeps = this.creeps.filter(c => !c.dead);
    this.shots = this.shots.filter(s => !s.done);
    this.drops = this.drops.filter(d => !d.done);
    if (this.phase === 'wave' && this.lives > 0 && !this.queue.length && !this.creeps.some(c => !c.sent)) this.endWave();
  }
  /* ---------- arena ---------- */
  // Monsters sent by the rival walk on their own account: they come at once, and a wave ends without waiting for them, so sending never holds the rival's waves up.
  receive(type, n, gap, hp = 1) { for (let i = 0; i < n; i++) this.mail.push({ type, wait: 0.4 + i * gap, hp: hp * ARENA.hp }); this.emit('mail', { type, n }); }
  endWave() {
    for (const d of this.drops) this.collect(d);
    this.drops = []; this.shots = []; for (const t of this.towers) t.numbT = 0;
    const toll = this.towers.reduce((n, t) => n + (t.form.income || 0), 0), mini = this.mini, bonus = waveBonus(this.wave) * (mini ? 2 : 1) + toll; this.score += scoreOf(this.wave, this.lives, mini);
    this.coins += bonus; this.earned += bonus;
    this.phase = this.wave >= WAVES.length && !this.endless ? 'won' : 'build'; this.mini = null; this.recalc();
    this.emit(this.phase === 'won' ? 'won' : 'cleared', { n: this.wave, mini, bonus });
  }
  moveCreep(c, dt) {
    if (c.dead) return;
    c.slowT -= dt; c.curseT -= dt; c.stunT -= dt; c.stunCd -= dt; c.pushCd -= dt;
    if (c.b.regen && c.burnT <= 0) c.hp = Math.min(c.max, c.hp + c.max * c.b.regen * dt);
    if (c.burnT > 0) { c.burnT -= dt; this.wound(c, c.burn * dt, c.burnBy); if (c.dead) return; }
    if (c.b.minion && (c.callT -= dt) <= 0) { // the final boss keeps calling, even while stunned
      c.callT += SUMMON.every; this.callHelpers(c, SUMMON.groups);
      this.emit('summon', { creep: c });
    }
    if (c.shield > 0 && (c.shieldT -= dt) <= 0) c.shield = 0; // not broken in time: it fades, and the boss is not stunned
    if (c.mendT > 0) { c.mendT -= dt; if (c.burnT <= 0) c.hp = Math.min(c.max, c.hp + c.max * c.b.turn.mend / c.b.turn.time * dt); }
    c.chargeT -= dt;
    if (c.stunT > 0) return;
    if (c.fearT > 0) { c.fearT -= dt; c.d = Math.max(0, c.d - c.b.speed * 0.9 * dt); this.place(c); return; }
    c.d += c.b.speed * c.haste * (1 + (WEATHER[this.weather].pace || 0)) * (c.slowT > 0 ? 1 - c.slow : 1) * (c.chargeT > 0 ? 1 + c.b.turn.charge : 1) * dt;
    this.place(c);
    if (c.d >= c.path.total) {
      c.dead = true;
      const n = c.b.final ? this.lives : c.b.mini ? 10 : c.b.boss ? 5 : 1;
      this.lives = Math.max(0, this.lives - n); this.emit('leak', { creep: c, n });
      if (this.lives === 0 && this.phase !== 'lost') { this.phase = 'lost'; this.rev++; this.emit('lost', {}); }
    }
  }

  callHelpers(c, groups) { // they line up behind anyone who is still on the way, so the queue stays in order
    const size = c.b.mini ? SUMMON.miniSize : SUMMON.size, type = rivalOf(this.clan, c.b.minion), from = Math.max(this.time, (this.queue.at(-1)?.at ?? 0) + SUMMON.gap);
    for (let g = 0; g < groups; g++) for (let i = 0; i < size; i++) this.queue.push({ type, at: from + (g * size + i) * SUMMON.gap + g * SUMMON.pause, haste: SUMMON.haste });
  }
  turn(c) { // a boss has fallen to one of its marks
    const p = c.b.turn;
    if (p.kind === 'shield') { c.shield = c.shieldFull = c.max * p.shield; c.shieldT = p.time; }
    else if (p.kind === 'numb') { for (const t of this.towers) if (Math.hypot(t.x - c.x, t.z - c.z) <= p.reach) t.numbT = p.time; }
    else if (p.kind === 'mend') c.mendT = p.time;
    else if (p.kind === 'charge') c.chargeT = p.time;
    else if (p.kind === 'horde') this.callHelpers(c, p.horde);
    this.emit('turn', { creep: c, kind: p.kind });
  }

  /* ---------- combat ---------- */
  inRange(t, range) {
    const air = t.form.air;
    return this.creeps.filter(c => !c.dead && c.d > 0.5 && (air || !c.b.air) && Math.hypot(c.x - t.x, c.z - t.z) <= range);
  }
  fire(t, dt) {
    if (t.numbT > 0) { t.numbT -= dt; return; } // frozen by a boss
    if ((t.cd -= dt * (this.rallyT > 0 ? 1 + POWERS[this.clan].rally : 1)) > 0) return;
    const b = t.form, s = t.stats, list = this.inRange(t, s.range);
    if (!list.length) { t.cd = 0; return; }
    const near = c => Math.hypot(c.x - t.x, c.z - t.z);
    const score = [c => c.d - c.path.total, c => c.hp, c => -near(c)][t.mode];
    const target = list.reduce((a, c) => score(c) > score(a) ? c : a);
    t.cd = 1 / s.rate;
    this.emit('fire', { tower: t, foe: target, x: target.x, z: target.z, air: target.b.air });
    if (b.attack === 'pulse') for (const c of list) this.hit(c, t, 1);
    else if (b.attack === 'volley') for (const c of [target, ...list.filter(c => c !== target).sort((a, c) => score(c) - score(a))].slice(0, b.volley)) this.shoot(t, c, 22);
    else if (b.attack === 'melee') this.hit(target, t, 1);
    else if (b.attack === 'chain') this.chain(target, t, b.chain, 1, t);
    else if (b.attack === 'pierce') {
      const L = near(target) || 1, ux = (target.x - t.x) / L, uz = (target.z - t.z) / L;
      const line = this.inRange(t, s.range * 1.15).filter(c => (c.x - t.x) * ux + (c.z - t.z) * uz > 0 && Math.abs((c.x - t.x) * uz - (c.z - t.z) * ux) < 1);
      line.sort((a, c) => (c === target) - (a === target) || near(a) - near(c));
      for (const c of line.slice(0, b.pierce)) this.hit(c, t, 1);
      this.emit('pierce', { tower: t, x: t.x + ux * s.range * 1.1, z: t.z + uz * s.range * 1.1 });
    } else {
      this.shoot(t, target, b.attack === 'splash' ? 13 : 22);
    }
    if (b.echo && this.rng() < b.echo) t.cd = 0.14;
  }
  shoot(t, target, speed) {
    this.shots.push({ id: this.uid++, tower: t, target, x: t.x, z: t.z, tx: target.x, tz: target.z, air: target.b.air, p: 0, from: [t.x, t.z], time: Math.max(0.12, Math.hypot(target.x - t.x, target.z - t.z) / speed) });
  }
  chain(first, t, n, mult, from) {
    const seen = new Set(), pts = [[from.x, from.z, from === t ? 2.4 : 0.8]];
    let c = first;
    while (c && n-- > 0) {
      seen.add(c); pts.push([c.x, c.z, c.b.air ? 3 : 0.8]);
      const { x, z } = c;
      this.hit(c, t, mult, true); mult *= 0.75;
      c = this.creeps.filter(o => !o.dead && !seen.has(o) && Math.hypot(o.x - x, o.z - z) < 4).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    }
    this.emit('beam', { pts, tower: t });
  }
  moveShot(s, dt) {
    if (!s.target.dead) { s.tx = s.target.x; s.tz = s.target.z; }
    s.p += dt / s.time;
    const p = Math.min(1, s.p);
    s.x = s.from[0] + (s.tx - s.from[0]) * p; s.z = s.from[1] + (s.tz - s.from[1]) * p;
    if (s.p < 1) return;
    s.done = true;
    const b = s.tower.form;
    if (b.attack === 'splash') {
      for (const c of this.creeps) if (!c.dead && (b.air || !c.b.air) && Math.hypot(c.x - s.tx, c.z - s.tz) <= b.splash) this.hit(c, s.tower, 1);
      this.emit('burst', { x: s.tx, z: s.tz, r: b.splash, tower: s.tower, air: s.air });
    } else if (!s.target.dead) this.hit(s.target, s.tower, 1);
  }
  hit(c, t, mult, noArc) {
    if (c.dead) return;
    const b = t.form, s = t.stats, crit = this.rng() < s.crit;
    const block = (b.type === 'magic' ? c.b.ward : c.b.armor) * (1 - s.pen);
    if (b.drain && b.attack === 'melee') { t.sips = t.prey === c.id ? Math.min(5, t.sips + 1) : 0; t.prey = c.id; mult *= 1 + b.drain * t.sips; } // a siphon pulls harder the longer it holds on
    const dmg = s.dmg * mult * (crit ? 2 : 1) * (1 - block) * (c.b.air ? 1 + (b.airDmg || 0) : 1) * (c.b.boss ? 1 + (b.bossDmg || 0) : 1);
    const k = this.grip(c), h = this.hold(c);
    if (s.slow) { if (c.slowT <= 0 || s.slow * h >= c.slow) { c.slow = s.slow * h; c.slowT = 1.6; } }
    if (s.burn) { const dps = s.dmg * mult * s.burn / 3; if (c.burnT <= 0 || dps >= c.burn) { c.burn = dps; c.burnT = 3; c.burnBy = t; } }
    if (s.stun && c.stunCd <= 0 && this.rng() < s.stun) { c.stunT = 0.7 * h * (1 + (CLANS[this.clan].mod.stun || 0)); c.stunCd = 3; }
    if (b.push && c.pushCd <= 0) { c.d = Math.max(0, c.d - b.push * k * (c.b.minion ? b.haul ?? 1 : 1)); c.pushCd = c.b.boss ? 10 : 4; this.place(c); this.emit('push', { creep: c, tower: t }); }
    if (crit) this.emit('crit', { x: c.x, z: c.z, air: c.b.air, dmg });
    this.emit('hit', { creep: c, tower: t });
    this.wound(c, dmg, t);
    if (b.execute && !c.dead && !c.b.boss && c.hp < c.max * b.execute) { this.emit('execute', { creep: c }); this.wound(c, c.hp + 1, t); }
    if (s.curse) { if (c.curseT <= 0 || s.curse >= c.curse) { c.curse = s.curse; c.curseT = 3; } }
    if (s.arc && !noArc && this.rng() < s.arc) this.chain(c, t, 3, 0.6, c);
  }
  wound(c, dmg, t) {
    if (c.dead) return;
    if (c.curseT > 0) dmg *= 1 + c.curse;
    if (c.shield > 0) {
      const held = Math.min(c.shield, dmg); t.dealt += held; c.shield -= held; dmg -= held; if (c.shield > 0) return;
      c.stunT = Math.max(c.stunT, c.b.turn.daze); this.emit('shatter', { creep: c });
    }
    t.dealt += Math.min(dmg, c.hp); c.hp -= dmg;
    if (c.hp > 0) { if (c.b.turn) while (c.turns < c.b.turn.at.length && c.hp <= c.max * c.b.turn.at[c.turns]) { c.turns++; this.turn(c); } return; }
    c.dead = true; t.kills++; this.kills++;
    const full = Math.max(1, Math.round(waveCoin(this.wave) * c.b.coin * (1 + (CLANS[this.clan].mod.coin || 0) + (WEATHER[this.weather].coin || 0) + t.stats.greed))), val = Math.floor(full * c.share + this.penny + 1e-6); this.penny += full * c.share - val; // fractions carry over to the next kill
    this.drops.push({ id: this.uid++, x: c.x, z: c.z, val, age: 0, big: !!c.b.boss });
    if (c.b.split) for (let i = 0; i < c.b.split; i++) this.spawn(c.b.brood || 'spiderling', c.d - i * 0.35, c.path, 1, c.share, c.sent);
    this.emit('die', { creep: c });
    if (c.b.boss) this.loot(c);
  }

  /* ---------- coins ---------- */
  collect(d, byHand) {
    if (d.done) return;
    d.done = true;
    const val = byHand ? Math.ceil(d.val * 1.2) : d.val;
    this.coins += val; this.earned += val;
    this.emit('coin', { x: d.x, z: d.z, val, byHand });
  }
  collectNear(x, z, r) { for (const d of this.drops) if (!d.done && d.age > 0.25 && Math.hypot(d.x - x, d.z - z) < r) this.collect(d, true); }
}
