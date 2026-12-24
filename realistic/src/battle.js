// The building blocks of all effects, and how monsters look when they walk, suffer and die. Listens to events from the rules and plays effects from fx.js; weapons.js adds the towers.
import { air, MODE } from './surface.js';
import { MARK } from './fx.js';

export const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), TAU = Math.PI * 2;
export const pick = list => list[Math.floor(Math.random() * list.length)];
const SOIL = { elf: ['#6b5c48', '#a09480'], human: ['#64503a', '#b09a78'], ogre: ['#5a3e28', '#a07c5c'], veil: ['#4a4250', '#8d8596'], mage: ['#5a4a3c', '#a8977c'], dwarf: ['#54493f', '#a09688'] }; // each homeland: earth, and the dust it makes
const SPIRIT = new Set(['ghost', 'lantern', 'moonling', 'moonfang', 'phantom', 'vorrakh', 'stag', 'ithrune', 'wyrm']), DARK = new Set(['boneguard', 'ghoul', 'adept', 'nightmare', 'spider', 'spiderling', 'skitter', 'outcast', 'oathless', 'aldous', 'bat', 'raven']);
const HEAVY = new Set(['treant', 'boulder', 'slag', 'nightmare', 'phantom', 'boneguard', 'boar', 'tusker', 'raider', 'executioner', 'fiend', 'bogshaman', 'greymaw', 'gorrund', 'grull', 'brokk', 'azhgar', 'aldous', 'stag', 'oathless', 'ram', 'golem', 'delver']);
const FIERY = new Set(['imp', 'runner', 'nightmare', 'slag', 'fiend', 'brokk', 'azhgar']); // burn away in their own fire
const BEAST = new Set(['rat', 'wolf', 'boar', 'tusker', 'wolfman', 'ram']), BUG = new Set(['spider', 'spiderling', 'skitter', 'scorpion', 'slime', 'homunculus', 'serpent', 'wyrm']), PLATE = new Set(['levy', 'oathless', 'scorpion', 'golem', 'delver', 'ornithopter', 'executioner', 'boneguard']);
const VINE = new Set(['thorn']), GOO = new Set(['tar', 'hurler']), HAND = new Set(['reaper']), FUME = new Set(['censer']); // what slowed a monster decides how it looks; anything else is ice

const COAT = { goo: 0, vine: 1, hand: 2, fume: 3 }, BARK = { vine: ['#4e3d27', '#3f4a22', '#382c1a'], hand: ['#6f967a', '#8f8b72', '#4f755c'] };
const LEAFY = new Set(['treant', 'drake', 'ysmere']), WOODEN = new Set(['levy', 'treant']), STONY = new Set(['boulder', 'slag', 'gargoyle']), BONY = new Set(['boneguard', 'raven', 'stag', 'lantern', 'nightmare', 'phantom', 'outcast', 'griffin']);
const BURN = { moonbow: ['#6fdc8a', '#2f4a38'], thorn: ['#8fc23a', '#33402a'], volley: ['#ffeecb', '#8d857a'], banshee: ['#a040ff', '#33204a'], vial: ['#b8ff3a', '#44502a'], censer: ['#a8d83a', '#44502a'], vat: ['#b8ff3a', '#44502a'], mage: ['#b8ff3a', '#44502a'] }, FLAME = ['#ff7a22', '#3a3430'], TOXIC = new Set(['moonbow', 'thorn', 'vial', 'censer', 'vat']); // colours of what keeps hurting a monster
const TINT = { poison: [MODE.curse, 1, 0], holy: [MODE.burn, 1, 0], hell: [MODE.burn, 2, 0] };
const EDGE = { '#ff9a4a': 0, '#9cf5e0': 1, '#c08cff': 2, '#a8967c': 3 };
const BOSS = { vorrakh: '#7ff0d8', ithrune: '#58d8f0', aldous: '#ff3a4a', azhgar: '#ff5a1a', gorrund: '#ff8a3a', grull: '#c89a60', greymaw: '#a8a0c0', delver: '#ffb050', brokk: '#ff9a30', azoth: '#a8f03a', ysmere: '#ff5a8a', odo: '#ffd060', bray: '#6affa0', mire: '#b8ff6a', elder: '#ff9a3a', skitter: '#ffb02a', thornqueen: '#ff6a90' };
const LAND = { vorrakh: ['rime', '#a8d4d0', 0.1, 0], ithrune: ['mire', '#2a4648', 0, 0], wyrm: ['mire', '#2c4a4c', 0, 0], azhgar: ['blight', '#ff5a14', 0, 1], aldous: ['blight', '#c02030', 0, 0.55], azoth: ['blight', '#7fb020', 0, 0.6], ysmere: ['blight', '#a83456', 0, 0.5], brokk: ['blight', '#ff7a1a', 0, 0.85], bray: ['blight', '#3fbf80', 0, 0.5], odo: ['blight', '#c89a30', 0, 0.45] }, EARTH = ['blight', '#6a5a48', 0, 0]; // what the ground around a boss turns into: mark, colour, glow, how brightly its cracks shine
const bossColour = c => BOSS[c.type] || BOSS[c.b.look] || '#ff6a45';

const kind = c => c.b.look || c.type; // foes that stand in for another creep can have their own trail and way to die
export class Battle {
  constructor(view, fx) { this.view = view; this.fx = fx; this.dead = []; this.budget = 0; }
  clear() { this.rally = this.night = 0; for (const d of this.dead) d.v.root.removeFromParent(); this.dead.length = 0; this.fx.clear(); }
  earth() { return SOIL[this.view.clan] || SOIL.human; }
  ringAt(x, z, r, c, alpha) { this.fx.mb.put(x, 0.2, z, r, colour(c), alpha, 0, 0, 0.2, 1, 0); } // for this frame only
  often(dt, rate) { return Math.random() < rate * dt * this.fx.density; }
  muzzle(t, reach = 0.55) { const v = this.view.towers.get(t.id), a = v ? v.aim : 0; return [t.x + Math.sin(a) * reach, (v?.root.userData.muzzle || 1.5) * (v?.root.scale.y || 1), t.z + Math.cos(a) * reach]; }

  /* ---------- building blocks ---------- */
  sparks(x, y, z, color, n, speed = 4, o) { this.fx.sparks(x, y, z, color, n, speed, o); }
  smoke(x, y, z, color, n, size, speed = 1, o = {}) { for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU); this.fx.puff('smoke', x + Math.cos(a) * size * 0.3, y + R(size * 0.3), z + Math.sin(a) * size * 0.3, { vx: Math.cos(a) * R(speed), vz: Math.sin(a) * R(speed), vy: R(0.3, 1.2), drag: 2, size: size * R(0.5, 0.9), grow: 2.1, life: R(0.6, 1.2), color, alpha: 0.6, spin: R(-0.8, 0.8), ...o }); } }
  flames(x, y, z, n, size, color = '#ff7a22', spread = 0.4) { for (let i = this.fx.many(n); i-- > 0;) this.fx.puff('flame', x + R(-spread, spread), y + R(spread * 0.5), z + R(-spread, spread), { vy: R(0.8, 2.2), size: size * R(0.6, 1.1), grow: 0.7, life: R(0.3, 0.6), color, glow: 0.85, tall: 1.35 }); }
  flash(x, y, z, color, size, life = 0.14) { this.fx.puff('glow', x, y, z, { size: size * 0.85, grow: 1.4, life, color, alpha: 0.62, glow: 1 }); }
  debris(x, y, z, color, n, size, speed = 3.5, up = 4, o) { for (let i = this.fx.many(n); i-- > 0;) this.fx.chunk(x, y, z, color, size, speed, up, o); }
  ringOf(n, x, z, r, fn) { n = Math.max(4, Math.round(n * (0.3 + 0.7 * this.fx.density))); const o = R(TAU); for (let i = 0; i < n; i++) { const a = o + i / n * TAU + R(-0.15, 0.15); fn(x + Math.cos(a) * r, z + Math.sin(a) * r, a, i); } }
  // Dust driven out over the ground: one torn sheet close to the earth, and a few clouds that roll with it. In the rain, a splash instead.
  dust(x, z, r, color = this.earth()[1]) {
    const f = this.fx; if (air.uRain.value > 0.5) { f.mark('ripple', x, z, r * 1.2, '#b8ccd4', 0.6, { from: 0.4, glow: 0.4, alpha: 0.5 }); this.ringOf(5, x, z, r * 0.3, (a, b, q) => f.puff('drop', a, 0.15, b, { vx: Math.cos(q) * r * 1.4, vz: Math.sin(q) * r * 1.4, vy: R(1.4, 2.6), g: 10, size: 0.055, life: 0.45, color: '#b9c4c8', glow: 0.1 })); return; }
    f.mark('blow', x, z, r * 1.5, color, 0.8, { from: 0.25, glow: 0, alpha: 0.55 });
    this.ringOf(3 + r * 3, x, z, r * 0.35, (a, b, q) => f.puff('smoke', a, 0.18, b, { vx: Math.cos(q) * r * 2.6, vz: Math.sin(q) * r * 2.6, vy: R(0.2, 0.7), drag: 3, size: 0.2 + r * 0.11, grow: 2.6, life: R(0.7, 1.2), color, alpha: 0.42, spin: R(-0.5, 0.5) }));
  }
  hit(e) { // single hits; blasts and beams draw their own
    const { creep: c, tower: t } = e, a = t?.form?.attack, v = this.view.creeps.get(c.id), st = t?.stats;
    if (v && st?.slow && !(c.slowT > 0 && v.held && this.view.time - v.heldAt < 0.4)) { v.held = VINE.has(t.type) ? 'vine' : HAND.has(t.type) ? 'hand' : GOO.has(t.type) ? 'goo' : FUME.has(t.type) ? 'fume' : t.type === 'hex' && t.path !== 1 ? 'gaze' : 'ice'; v.heldAt = this.view.time; }
    if (v && c.b.resist && (st?.slow || st?.stun) && !(v.shook > this.view.time)) { v.shook = this.view.time + 0.7; this.shrug(c, v.held); } if (!a || a === 'splash' || a === 'chain' || this.budget-- <= 0) return;
    this.hitBy(c, t, c.b.air ? 3 : 0.75 * c.b.size);
  }

  /* ---------- monsters ---------- */
  shrug(c, held) { // a slow or root breaks off a monster that resists it
    const f = this.fx, y = 0.5 * c.b.size, col = held === 'vine' ? '#5c8f3c' : held === 'goo' ? '#2a1c16' : '#d5f3ff';
    this.debris(c.x, y, c.z, col, 6, 0.08, 4, 3.5, { flat: held === 'vine' ? 0.2 : 0.6, long: 2 }); this.dust(c.x, c.z, 0.6 * c.b.size);
  }
  coils(c, v, y, s, G) { // tendrils that rise from the ground and wind around the legs. They follow the monster and draw back when they let go
    const f = this.fx; if (!v.coils) { if (f.lines.length > 130) return; v.coils = Array.from({ length: f.density > 0.5 ? 5 : 3 }, (_, i) => ({ a: i * 1.9 + c.id, dir: i % 2 ? 1 : -1, h: R(0.35, 0.85), wide: R(0.85, 1.25), w: R(0.018, 0.034), turn: R(2.6, 4.6), wave: R(TAU) })); }
    v.coils.forEach((q, i) => {
      if (!q.r || q.r.age >= q.r.life) { if (f.lines.length > 200) return; q.r = f.ribbon(Array.from({ length: 14 }, () => [0, 0, 0]), BARK[v.held][i % 3], q.w * s, 0.12, { kind: 6, glow: 0, taper: 0.8 }); f.lines.at(-1) === q.r || (q.r = null); }
      if (!q.r) return; q.r.age = 0; q.r.alpha = Math.min(1, G * 1.6);
      q.r.pts.forEach((p, n) => { const u = n / 13 * G, a = q.a + q.dir * u * q.turn, r = (0.74 - 0.48 * Math.sin(Math.min(1, u * 1.6) * 1.57) + 0.05 * Math.sin(u * 11 + q.wave)) * q.wide * s; p[0] = c.x + Math.cos(a) * r; p[1] = y - 0.05 + (Math.min(1, u * 5) * 0.12 + u * u * q.h + 0.03 * Math.sin(u * 14 + q.wave)) * s; p[2] = c.z + Math.sin(a) * r; });
    });
  }
  look(v, name) { // change the surface of every part at once
    if (v.now === name) return; v.now = name;
    v.root.userData.look = name ? TINT[name] || [MODE[name], 0, 0] : null;
  }
  edge(c) { return c.burnT > 0 || FIERY.has(kind(c)) ? '#ff9a4a' : SPIRIT.has(kind(c)) ? '#9cf5e0' : '#a8967c'; }
  status(c, v, y, dt, step) {
    const f = this.fx, T = this.view.time, s = c.b.size, h = y + s * (v.wings ? 0.4 : v.float || v.arm ? 1.75 : 1.15), mid = y + s * 0.6, g = c.b.air ? null : 0.125;
    v.flash = Math.max(0, (v.flash || 0) - dt);
    const held = c.slowT > 0 && !c.b.resist, G = v.grip = Math.min(1, Math.max(0, (v.grip || 0) + ((held ? 1.02 : -0.02) - (v.grip || 0)) * (1 - Math.exp(-dt * (held ? 5 : 2.6))))), what = COAT[v.held] ?? -1, hit = v.flash > 0.52 && !f.calm, burning = c.burnT > 0 && !(G > 0.05 && TOXIC.has(c.burnBy?.type)); // what holds a monster spreads and lets go gradually
    if (G > 0.02 && !(c.stunT > 0) && !burning && v.held !== 'gaze') { v.now = 'held'; const l = v.coat ??= [0, 0, 0]; l[0] = what < 0 ? MODE.frost : MODE.coat; l[1] = G; l[2] = Math.max(0, what) + (hit ? 0.5 : 0); v.root.userData.look = l; }
    else this.look(v, hit ? 'hit' : c.stunT > 0 ? 'stun' : c.burnT > 0 ? { moonbow: 'poison', thorn: 'poison', volley: 'holy', banshee: 'hell', vial: 'poison', censer: 'poison', vat: 'poison' }[c.burnBy?.type] || 'burn' : c.curseT > 0 || c.fearT > 0 || held ? 'curse' : null);
    const under = (kind, size, color, alpha, age = 0.4, glow = 1) => g && f.mb.put(c.x, g, c.z, size * s, colour(color), alpha, kind, age, c.id % 7 / 7, glow, 0);
    if (c.stunT > 0) for (let i = 0; i < 3; i++) { const a = T * (1.1 + i * 0.5) + i * 2.1 + c.id, r = (0.22 + 0.16 * Math.sin(a * 1.7)) * s; f.now('mote', c.x + Math.cos(a) * r, h + 0.06 + Math.sin(a * 2.3) * 0.12, c.z + Math.sin(a) * r, 0.07 + s * 0.016, '#ffe9bc', 0.4 + 0.3 * Math.sin(a * 3)); } // specks before the eyes; the staggering body says the rest
    if (c.burnT > 0) { const [hot, ash] = BURN[c.burnBy?.type] || FLAME, toxic = TOXIC.has(c.burnBy?.type); if (!toxic) under(MARK.glow, 1.1, hot, 0.2); if (toxic) { if (this.often(dt, 5)) f.puff('smoke', c.x + R(-0.3, 0.3) * s, mid, c.z + R(-0.3, 0.3) * s, { vx: 0.2, vy: 0.6, size: 0.2 * s, grow: 2.2, life: 1, color: ash, alpha: 0.4 }); if (this.often(dt, 2.5)) f.puff('drop', c.x + R(-0.3, 0.3) * s, mid, c.z + R(-0.3, 0.3) * s, { vy: 0, g: 7, size: 0.045 * s, life: 0.45, color: hot, glow: 0.15 }); } else { if (this.often(dt, 9 + s * 3)) this.flames(c.x - c.dx * 0.1 * s, mid - 0.1 * s, c.z - c.dz * 0.1 * s, 1.3, 0.27 * s, hot, 0.26 * s); if (this.often(dt, 2.6)) f.puff('smoke', c.x, h, c.z, { vx: 0.3, vy: 1.1, size: 0.17 * s, grow: 2.8, life: 1.1, color: ash, alpha: 0.42 }); if (this.often(dt, 1.2)) f.sparks(c.x, mid, c.z, hot, 1, 1.4, { up: 1.4 }); } }
    if (G > 0.02) {
      const grow = 0.55 + 0.45 * G, near = (q = 0.45) => [c.x + R(-q, q) * s, c.z + R(-q, q) * s];
      if (v.held === 'vine' || v.held === 'hand') {
        under(22, 1.45 * grow, v.held === 'vine' ? '#5a4629' : '#4a6e58', 0.85 * G, 0.4, 0); if (!c.b.air) this.coils(c, v, y, s, G);
        if (held && this.often(dt, 1.2)) { const [x, z] = near(); v.held === 'vine' ? f.puff('leaf', x, mid, z, { vy: 0.5, g: 1.3, vx: R(-0.4, 0.4), size: 0.1, grow: 0.8, life: 1, color: pick(['#7d9a45', '#5f7d34']), spin: 3 }) : f.puff('soul', x, y + 0.2 * s, z, { vy: 0.7, size: 0.13 * s, grow: 0.7, life: 0.9, color: '#8fe0ac', alpha: 0.5, glow: 0.5 }); }
      } else if (v.held === 'fume') { under(21, 1.2 * grow, '#5c6a20', 0.55 * G, 0.4, 0); if (held && this.often(dt, 5)) { const [x, z] = near(); f.puff('smoke', x, y + R(0.1, 0.5) * s, z, { vy: 0.3, size: 0.32 * s, grow: 2.2, life: 1.3, color: pick(['#8fb03a', '#6f8f3a']), alpha: 0.32 }); } }
      else if (v.held === 'gaze') { under(MARK.glow, 1.2 * grow, '#2a1c30', 0.5 * G, 0.4, 0); if (held && this.often(dt, 4)) { const [x, z] = near(); f.puff('haze', x, y + R(0.1, 0.4) * s, z, { vy: 0.12, size: 0.36 * s, grow: 1.9, life: 1.3, color: '#5a3c5c', alpha: 0.32, glow: 0.1 }); } } // the eye's stare weighs on it like a shadow
      else if (v.held === 'goo') { under(21, 1.2 * grow, '#3d2f20', G, 0.4, 0); if (held && this.often(dt, 5)) { const [x, z] = near(0.3); f.puff('drop', x, y + R(0.3, 0.7) * s, z, { vy: -0.1, g: 5, size: 0.075 * s, grow: 0.8, life: 0.45, color: '#35261a' }); } }
      else { under(20, 1.35 * grow, '#c4dcea', 0.9 * G, 0.4, 0.12); if (held && this.often(dt, 3)) { const [x, z] = near(); f.puff('mote', x, y + R(0.3, 1) * s, z, { vy: -0.35, vx: R(-0.15, 0.15), size: 0.07, grow: 0.6, life: 0.9, color: '#e4f4ff', alpha: 0.8, glow: 0.8 }); } if (held && this.often(dt, 1.8)) { const [x, z] = near(); f.puff('smoke', x, y + 0.12, z, { vy: 0.08, size: 0.34 * s, grow: 1.9, life: 1.4, color: '#dcebf4', alpha: 0.2 }); } }
    }
    const low = c.hp / c.max; // wounds: badly hurt monsters trail dust or mist; bosses rage from half health
    if (!c.b.boss && low < 0.35 && this.often(dt, 5)) f.puff(SPIRIT.has(kind(c)) ? 'haze' : 'smoke', c.x - c.dx * 0.3, mid, c.z - c.dz * 0.3, { vy: 0.5, size: 0.13 * s, grow: 2.2, life: 0.6, color: SPIRIT.has(kind(c)) ? '#a8dcd0' : '#5a4238', alpha: 0.34 });
    if (c.b.boss && low < 0.5) {
      const e = bossColour(c);
      if (!v.rage) { v.rage = 1; this.view.shake = 0.45; this.dust(c.x, c.z, 0.9 * s); f.mark('crack', c.x, c.z, 1.3 * s, '#5a4028', 3, { glow: 0, from: 0.5 }); this.flash(c.x, mid, c.z, e, 1.1 * s, 0.3); this.sparks(c.x, mid, c.z, e, 22, 7); }
      if (this.often(dt, 8)) f.puff('mote', c.x + R(-0.4, 0.4) * s, y + R(0.2, 0.9) * s, c.z + R(-0.4, 0.4) * s, { vx: 0.3, vy: R(1, 2.2), size: 0.13, life: 1, color: e, glow: 1 });
    }
    if (c.curseT > 0) { if (this.often(dt, 4)) f.puff('haze', c.x + R(-0.35, 0.35) * s, y + R(0.2, 0.9) * s, c.z + R(-0.35, 0.35) * s, { vy: 0.35, size: 0.24 * s, grow: 1.8, life: 0.9, color: '#8a5a9a', alpha: 0.36, glow: 0.15 }); }
    if (c.fearT > 0 && this.often(dt, 5)) f.puff('haze', c.x, mid, c.z, { vx: -c.dx, vz: -c.dz, vy: 0.4, size: 0.34 * s, grow: 1.8, life: 0.8, color: '#6a5686', alpha: 0.4, glow: 0.2 });
    if (c.b.regen && c.hp < c.max && c.burnT <= 0 && this.often(dt, 3)) f.puff('mote', c.x + R(-0.4, 0.4) * s, mid, c.z + R(-0.4, 0.4) * s, { vy: 1.1, size: 0.2, grow: 0.4, life: 0.8, color: '#8fff9a', glow: 1 });
    // footsteps
    const n = Math.floor(step / Math.PI); if (g && !v.float && n !== v.stepped) { const first = v.stepped === undefined; v.stepped = n; if (!first && c.stunT <= 0 && (HEAVY.has(kind(c)) || c.haste > 1 || this.often(1, 0.25))) this.step(c, n % 2 ? 1 : -1, s); }
    this.aura(c, v, y, dt, s, h, mid);
  }
  step(c, side, s) {
    const f = this.fx, x = c.x - c.dz * side * 0.2 * s, z = c.z + c.dx * side * 0.2 * s, big = s > 1.8;
    if (air.uRain.value > 0.5) { f.mark('ripple', x, z, 0.35 * s, '#b8ccd4', 0.45, { from: 0.4, glow: 0.4, alpha: 0.55 }); if (big) this.ringOf(5, x, z, 0.2, (a, b, q) => f.puff('drop', a, 0.1, b, { vx: Math.cos(q) * 1.4, vz: Math.sin(q) * 1.4, vy: 2, g: 10, size: 0.09, life: 0.4, color: '#c8dce4', glow: 0.2 })); }
    else for (let i = f.many(big ? 4 : 1); i-- > 0;) f.puff('smoke', x + R(-0.15, 0.15) * s, 0.12, z + R(-0.15, 0.15) * s, { vx: R(-0.5, 0.5) * s, vz: R(-0.5, 0.5) * s, vy: 0.35, drag: 2, size: 0.13 * s, grow: 2.4, life: R(0.4, 0.8), color: '#a89070', alpha: 0.4 });
    if (kind(c) === 'azhgar') { f.mark('scorch', x, z, 0.75, '#ff6a1a', 2.4, { glow: 0 }); this.flames(x, 0.1, z, 2, 0.35, '#ff7a22', 0.15); }
    if (big && c.b.boss && kind(c) !== 'azhgar') f.mark('crack', x, z, 0.42 * s, '#4a3826', 2.6, { glow: 0, from: 0.8, alpha: 0.75 }); // the ground gives way where a boss has trodden, and stays that way for a while
  }
  aura(c, v, y, dt, s, h, mid) { // what follows each kind of monster around
    const f = this.fx, t = kind(c), at = (sp = 0.4) => [c.x + R(-sp, sp) * s, c.z + R(-sp, sp) * s], rise = (kind, rate, o, sp) => { if (this.often(dt, rate)) { const [x, z] = at(sp); f.puff(kind, x, y + R(0.2, 1) * s, z, { vy: R(0.5, 1.2), life: R(0.6, 1.1), ...o }); } };
    if ((t === 'runner' || t === 'phantom' || t === 'nightmare' || t === 'wolfman' || t === 'ram' || c.haste > 1) && c.stunT <= 0 && !c.b.air && this.often(dt, 5)) { const o = R(-0.3, 0.3) * s; f.puff('smoke', c.x - c.dz * o - c.dx * 0.3 * s, 0.15, c.z + c.dx * o - c.dz * 0.3 * s, { vx: -c.dx * 0.6, vz: -c.dz * 0.6, vy: 0.4, drag: 1.5, size: 0.16 * s, grow: 3, life: R(0.6, 1), color: this.earth()[1], alpha: 0.4 }); } // the fast ones kick up dust
    if (t === 'runner' || t === 'nightmare') rise('mote', 5, { vx: -c.dx, vz: -c.dz, vy: 0.9, size: 0.13, grow: 0.3, life: 0.8, color: '#ffa04a', glow: 1 }, 0.3);
    else if (t === 'ghost' || t === 'phantom') rise('smoke', 5, { vx: -c.dx, vz: -c.dz, size: 0.24, grow: 1.8, color: '#a8dcea', alpha: 0.3, glow: 0.4 }, 0.15);
    else if (t === 'lantern') rise('haze', 2.5, { vy: 0.3, size: 0.2, grow: 1.7, color: '#a898c8', alpha: 0.32, glow: 0.4 }, 0.2);
    else if (t === 'moonling' || t === 'moonfang') rise('mote', 3, { size: 0.17, grow: 0.3, color: '#bfe0ff', glow: 1 }, 0.3);
    else if (t === 'drake' || t === 'treant' || t === 'ysmere') rise('leaf', t === 'drake' ? 1 : 2.5, { vy: 0.1, g: 0.6, size: 0.14, grow: 1, life: 1.2, color: t === 'ysmere' ? '#d8486f' : '#7da84a', spin: 3 }, 0.4);
    else if (t === 'boneguard' || t === 'ghoul') rise('smoke', 2.5, { size: 0.2, grow: 2, color: '#4a3466', alpha: 0.4 });
    else if (t === 'bogshaman') rise('haze', 2, { vy: 0.3, size: 0.2, grow: 1.7, color: '#8aa86a', alpha: 0.32, glow: 0.3 }, 0.4);
    else if (t === 'boulder' && c.stunT <= 0) rise('smoke', 4, { vx: -c.dx, vz: -c.dz, vy: 0.3, size: 0.2, grow: 2, color: '#a89070', alpha: 0.35 }, 0.4);
    else if (t === 'imp' || t === 'fiend') rise('flame', 6, { size: 0.17, grow: 0.5, color: '#ff8a2a', glow: 0.9 }, 0.2);
    else if (t === 'stag') rise('smoke', 3, { size: 0.2, grow: 2, color: '#7fae4a', alpha: 0.3 });
    else if (t === 'outcast') rise('mote', 1.6, { size: 0.15, grow: 0.3, color: '#9cf5e0', glow: 1 });
    else if (t === 'scorpion' || t === 'skitter') rise('drop', t === 'skitter' ? 3 : 1, { vy: 0, g: 7, size: 0.045, color: '#a4b83a', glow: 0.15 }, 0.3);
    else if (t === 'vorrakh') { rise('haze', 6, { vy: 0.4, size: 0.5, grow: 1.9, color: '#8fd0c2', alpha: 0.4, glow: 0.45 }, 0.6); rise('smoke', 6, { vy: 0.2, size: 0.6, grow: 2, color: '#1a1c2a', alpha: 0.5 }, 0.5); }
    else if (t === 'ithrune' || t === 'wyrm') { rise('drop', 8, { vy: 1.5, g: 8, size: 0.07, color: '#b4d4d8', glow: 0.15 }, 0.4); }
    else if (t === 'azhgar') { f.now('glow', c.x, mid, c.z, s, '#ff5a1a', 0.22); rise('flame', 14, { size: 0.4, grow: 0.5, color: '#ff7a22', glow: 0.9 }, 0.45); rise('mote', 7, { vy: 2, size: 0.14, grow: 0.3, color: '#ffb04a', glow: 1 }, 0.6); }
    else if (t === 'aldous') { rise('smoke', 7, { vy: 0.3, size: 0.4, grow: 2, color: '#1c1218', alpha: 0.5 }, 0.35); rise('mote', 3, { size: 0.16, grow: 0.3, color: '#ff4a4a', glow: 1 }); }
    else if (t === 'gorrund' || t === 'grull') { if (Math.sin(this.view.time * 1.7 + c.id) > 0.93) rise('smoke', 18, { vx: c.dx * 1.6, vz: c.dz * 1.6, size: 0.18, grow: 2.6, color: '#d8d4cc', alpha: 0.4 }, 0.1); }
    else if (t === 'slime') rise('drop', 2, { vy: 0.6, g: 5, size: 0.055, color: '#a4b83a', glow: 0.15 }, 0.4);
    else if (t === 'moth') rise('mote', 3, { vy: -0.5, size: 0.13, grow: 0.4, color: '#d8ff8a', glow: 0.9 }, 0.3);
    else if (t === 'adept') rise('smoke', 2.5, { size: 0.2, grow: 2, color: '#8a5ab0', alpha: 0.38 }, 0.3);
    else if (t === 'golem') rise('smoke', 3, { vx: -c.dx * 0.6, vz: -c.dz * 0.6, vy: 1.2, size: 0.14, grow: 2.6, color: '#e4e2de', alpha: 0.4 }, 0.15);
    else if (t === 'ornithopter') rise('smoke', 5, { vx: -c.dx * 1.4, vz: -c.dz * 1.4, vy: 0.4, size: 0.15, grow: 2.4, color: '#5a524c', alpha: 0.4 }, 0.1);
    else if (t === 'slag' || t === 'brokk') { rise('mote', 4, { vy: 1.6, size: 0.13, grow: 0.3, color: '#ffb04a', glow: 1 }, 0.3); if (c.stunT <= 0) rise('smoke', 3, { vx: -c.dx, vz: -c.dz, vy: 0.4, size: 0.2, grow: 2, color: '#5a524c', alpha: 0.35 }, 0.3); }
    else if (t === 'azoth') { rise('smoke', 5, { vy: 0.3, size: 0.36, grow: 2, color: '#6f8f3a', alpha: 0.42 }, 0.4); rise('mote', 4, { size: 0.17, grow: 0.3, color: '#c8ff4a', glow: 1 }); }
    else if (t === 'greymaw') rise('smoke', 3, { vy: 0.2, size: 0.3, grow: 2, color: '#6a625c', alpha: 0.4 });
    if (c.b.boss) this.reign(c, v, dt, s, mid);
  }
  reign(c, v, dt, s, mid) { // the ground sickens under a boss. It has soft edges and stays put while the boss walks on
    const f = this.fx, T = this.view.time, low = c.hp / c.max < 0.5, [land, tint, glow, shine] = LAND[c.type] || LAND[c.b.look] || EARTH;
    f.mb.put(c.x, 0.125, c.z, 1.25 * s, colour(tint), 0.9, MARK[land], land === 'blight' ? shine * (0.45 + (low ? 0.35 : 0) + 0.12 * Math.sin(T * 2.3)) : 0.4, 0.3, glow);
    if (c.shield > 0) f.dome(c.x, 0.02, c.z, 0.62 * s, '#a8c4f0', 0.32 + 0.35 * c.shield / c.shieldFull + 0.05 * Math.sin(T * 6), 2.6);
    if (c.mendT > 0 && c.burnT <= 0) { if (this.often(dt, 14)) { const a = R(TAU), r = R(0.3, 0.9) * s; f.puff('drop', c.x + Math.cos(a) * r, 0.2, c.z + Math.sin(a) * r, { vy: R(1.6, 3), size: 0.07, grow: 0.6, life: 1.2, color: '#a8dcd0', glow: 0.4 }); } f.now('glow', c.x, mid, c.z, 0.9 * s, '#5fc0a8', 0.18 + 0.06 * Math.sin(T * 5)); }
    if (c.chargeT > 0 && c.stunT <= 0) { if (this.often(dt, 14)) f.puff('smoke', c.x - c.dx * 0.4 * s + R(-0.3, 0.3) * s, 0.25, c.z - c.dz * 0.4 * s + R(-0.3, 0.3) * s, { vx: -c.dx, vz: -c.dz, vy: 0.7, size: 0.32 * s, grow: 2.2, life: 1, color: this.earth()[1], alpha: 0.5 }); if (this.often(dt, 6)) this.debris(c.x - c.dx * 0.4 * s, 0.2, c.z - c.dz * 0.4 * s, this.earth()[0], 1, 0.09, 1.6, 4); }
  }
  spawn(e) {
    const c = e.creep, f = this.fx; if (c.d > 1) { this.smoke(c.x, 0.4, c.z, '#5a4a66', 2, 0.25); return; }
    if (c.b.boss) { // it comes out of the dark behind a wall of dust, and the cave shakes stones loose
      const x = c.x + 0.4, z = c.z, [soil, dust] = this.earth(), col = bossColour(c); this.view.shake = 0.6; for (let i = 0; i < 3; i++) f.after(i * 0.28, () => { this.view.shake = Math.max(this.view.shake, 0.4); this.dust(x + i * 0.5, z, 2.4 + i * 0.5); this.debris(x, 3.2, z, soil, 6, 0.16, 2.4, 1.5); for (let j = f.many(6); j-- > 0;) f.puff('smoke', x, R(0.4, 2.2), z + R(-1.4, 1.4), { vx: R(2, 5), vz: R(-1.4, 1.4), vy: R(0.1, 0.8), drag: 1.6, size: R(0.7, 1.1), grow: 2.4, life: R(1.4, 2.4), color: j % 3 ? dust : '#3a3236', alpha: 0.5, spin: R(-0.4, 0.4) }); });
      f.mark('crack', x + 1, z, 2.6, soil, 5, { glow: 0, from: 0.5 }); this.flash(x, 1.8, z, col, 2.2, 0.7); f.light(x, 2, z, col, 60); this.sparks(x, 1.2, z, col, 12, 5); return;
    }
    this.smoke(c.x, y0(c), c.z, c.haste > 1 ? '#5a3a30' : '#4a4244', 2, 0.36, 0.9, { alpha: 0.42 });
  }
  call(e) { // a boss roars: the air drives the dust away from it, and something stirs in the caves
    const c = e.creep, f = this.fx, s = c.b.size, [soil, dust] = this.earth(), v = this.view.creeps.get(c.id); if (v?.mover) v.mover.roar = 1.5; this.view.shake = 0.35;
    for (let i = 0; i < 2; i++) f.after(i * 0.16, () => { f.mark('blow', c.x, c.z, 2.6 * s, dust, 0.9, { from: 0.15, glow: 0, alpha: 0.55 - i * 0.15 }); this.debris(c.x, 0.2, c.z, soil, 3, 0.07, 3, 2.4); }); this.smoke(c.x + c.dx * 0.5 * s, 0.9 * s, c.z + c.dz * 0.5 * s, '#c9c2b8', 3, 0.3 * s, 1.6, { alpha: 0.3 });
    for (const { pts: [q] } of this.view.map.paths) { f.light(q[0] + 0.4, 1.4, q[1], '#ff5a3a', 50); this.flash(q[0] + 0.2, 1.3, q[1], '#ff6a3a', 1.6, 1.4); this.smoke(q[0] + 0.6, 0.6, q[1], '#3a2c2c', 7, 0.8, 1.6, { life: 1.8 }); this.dust(q[0] + 0.8, q[1], 1.6); }
  }
  turn(e) { // a boss changes the fight: it stops the eye for a moment, then the ground and the air around it answer
    const c = e.creep, f = this.fx, s = c.b.size, { x, z } = c, mid = 0.6 * s, v = this.view.creeps.get(c.id); if (v?.mover) v.mover.roar = 1.5; this.view.shake = 0.8; this.dust(x, z, 1.1 * s); f.after(0.12, () => this.dust(x, z, 1.7 * s)); this.debris(x, 0.3, z, this.earth()[0], 10, 0.12, 4, 6); f.mark('crack', x, z, 1.7 * s, '#5a4028', 5, { glow: 0, from: 0.4 }); f.light(x, 2, z, bossColour(c), 60);
    if (e.kind === 'shield') { this.flash(x, mid, z, '#bcd8ff', 1.4 * s, 0.35); this.sparks(x, mid, z, '#d8e8ff', 24, 6); }
    if (e.kind === 'numb') { const r = c.b.turn.reach; for (const q of [0.3, 0.55, 0.8, 1]) f.after(q * 0.4, () => this.ringOf(6 + q * 12, x, z, r * q, (a, b, o) => { f.puff('smoke', a, 0.4, b, { vx: Math.cos(o) * 2, vz: Math.sin(o) * 2, vy: 0.2, drag: 1.4, size: 0.9, grow: 2.2, life: 1.6, color: '#dcecf4', alpha: 0.35 }); if (R() < 0.5) f.spike(a, b, R(0.4, 0.9), '#a8c8d8', R(0.9, 1.6), 0.45); })); f.mark('rime', x, z, r * 1.15, '#c4dcea', 5.5, { glow: 0.1, from: 0.3 }); this.flash(x, mid, z, '#d8f4ff', 1.6 * s, 0.3); }
    if (e.kind === 'mend') { f.mark('mire', x, z, 2 * s, '#2c5a5c', c.b.turn.time, { glow: 0, from: 0.4 }); this.ringOf(16, x, z, 0.8 * s, (a, b) => f.puff('drop', a, 0.2, b, { vy: R(3, 5), g: 7, size: 0.16, life: 1.1, color: '#a8dcd0', glow: 0.3 })); }
    if (e.kind === 'charge') { this.debris(x, 0.3, z, '#7a6450', 16, 0.18, 4.5, 7); this.flash(x, mid, z, '#ff5a2a', 1.3 * s, 0.25); this.sparks(x, mid, z, '#ff7a3a', 20, 7); }
    if (e.kind === 'horde') { this.call(e); this.flames(x, 0.2, z, 14, 0.6 * s, '#ff7a22', 0.8 * s); f.mark('scorch', x, z, 1.5 * s, '#ff6a1a', 5, { glow: 0 }); }
  }
  shatter(e) { const c = e.creep, s = c.b.size, y = 0.7 * s; this.view.shake = 0.6; this.debris(c.x, y, c.z, '#cfe2ff', 26, 0.13 * s, 5, 7, { flat: 0.2, long: 1.7 }); this.sparks(c.x, y, c.z, '#ffffff', 26, 8); this.flash(c.x, y, c.z, '#e4f0ff', 1.7 * s, 0.25); }
  die(e, v) {
    const c = e.creep, f = this.fx, s = c.b.size, y = y0(c), edge = this.edge(c), hot = c.burnT > 0;
    if (v) { this.view.creeps.delete(c.id); this.dead.push({ v, t: 0, life: c.b.boss ? 2.9 : v.pose && !c.b.air ? this.fx.level.rich ? 1.65 : 1.25 : 0.7, c, edge, side: R() < 0.5 ? -1 : 1, air: c.b.air, y: v.root.position.y, ry: v.root.rotation.y, lean: v.root.rotation.x }); }
    if (c.b.boss) return this.fall(c, s, edge);
    if (SPIRIT.has(kind(c))) for (let i = f.many(3); i-- > 0;) f.puff('haze', c.x + R(-0.2, 0.2), y, c.z, { vy: R(0.8, 1.8), vx: R(-0.4, 0.6), size: 0.3 * s, grow: 1.9, life: 1.1, color: '#a8dcd0', alpha: 0.5, glow: 0.45 });
    if (c.slowT > 0 && !hot && (v?.held || 'ice') === 'ice') { this.debris(c.x, y, c.z, '#cfe2ea', 9, 0.09 * s, 2.6, 4, { flat: 0.4 }); this.smoke(c.x, y, c.z, '#dcebf4', 3, 0.3 * s, 1, { alpha: 0.35 }); return; } // frozen foes shatter
    if (hot) { this.flames(c.x, y - 0.2, c.z, 4, 0.3 * s); this.sparks(c.x, y, c.z, '#ffb45a', 4, 3); f.mark('scorch', c.x, c.z, 0.7 * s, '#ff6a1a', 1.6, { glow: 0 }); }
    // what is left behind depends on what it was made of
    if (BUG.has(kind(c))) { if (!c.b.air) f.mark('splash', c.x, c.z, 0.75 * s, kind(c) === 'scorpion' ? '#7fa82a' : '#6a8f2a', 2.6, { glow: 0.1, from: 0.4 }); this.ringOf(5, c.x, c.z, 0.1, (a, b, q) => f.puff('drop', a, y, b, { vx: Math.cos(q) * 2.2, vz: Math.sin(q) * 2.2, vy: R(2, 3.6), g: 11, size: 0.06 * s, life: 0.6, color: '#94a83a', glow: 0.1 })); }
    if (PLATE.has(kind(c))) this.debris(c.x, y, c.z, '#8a8f96', 6, 0.13 * s, 3, 5, { flat: 0.25 });
    if (kind(c) === 'griffin' || kind(c) === 'moth') for (let i = f.many(8); i-- > 0;) f.puff('leaf', c.x + R(-0.4, 0.4), y, c.z + R(-0.4, 0.4), { vx: R(-1.6, 1.6), vz: R(-1.6, 1.6), vy: R(0, 1.6), g: 2.2, drag: 1.6, size: 0.13, grow: 1, life: R(0.9, 1.5), color: '#3a3532', spin: R(-5, 5) });
    if (FIERY.has(kind(c))) { this.flames(c.x, y, c.z, 5, 0.34 * s, '#ff8a2a', 0.3 * s); this.sparks(c.x, y, c.z, '#ffb04a', 6, 3.6); }
    const k = kind(c); if (WOODEN.has(k)) this.debris(c.x, y, c.z, '#6b4a2f', 7, 0.13 * s, 3, 5, { flat: 0.3, long: 2.4 }); if (STONY.has(k)) this.debris(c.x, y, c.z, '#7a746a', 9, 0.17 * s, 3, 5); if (BONY.has(k)) this.debris(c.x, y, c.z, '#d3c7a4', 7, 0.1 * s, 3, 5, { flat: 0.6, long: 2.2 });
    if (LEAFY.has(k)) for (let i = f.many(9); i-- > 0;) f.puff('leaf', c.x + R(-0.4, 0.4), y + R(0, 0.6), c.z + R(-0.4, 0.4), { vx: R(-1.4, 1.4), vz: R(-1.4, 1.4), vy: R(0.4, 2), g: 2.2, drag: 1.4, size: 0.16, grow: 1, life: R(0.9, 1.5), color: i % 2 ? '#7da84a' : '#4f7a34', spin: R(-5, 5) });
    if (BEAST.has(k)) this.debris(c.x, y, c.z, '#7b6a5d', 5, 0.07 * s, 2.4, 3.5, { flat: 0.3, long: 2 });
    if (PLATE.has(k)) this.sparks(c.x, y, c.z, '#ffd9a8', 4, 3.4); this.smoke(c.x, y - 0.2, c.z, DARK.has(k) ? '#4a4252' : '#a8967c', 3, 0.26 * s, 1, { alpha: 0.42 }); if (!c.b.air) f.after(this.landing(c) * 0.95, () => this.dust(...this.lies(c), 0.45 * s)); // and the dust of the body as it lands
  }
  // Where the middle of a fallen body lies, and how long it takes to get there.
  lies(c) { const d = this.dead.find(d => d.c === c), s = c.b.size, r = d?.v.root, m = d?.v.mover, q = d?.v.pose?.rig.kind; if (!r) return [c.x, c.z]; const k = q === 'walker' ? 0.8 * s * (m.dir || 1) : 0; return [r.position.x + Math.sin(r.rotation.y) * k, r.position.z + Math.cos(r.rotation.y) * k]; }
  landing(c) { const q = this.dead.find(d => d.c === c)?.v.pose?.rig.kind; return (q === 'walker' ? 0.5 : q === 'beast' ? 0.34 : 0.5) * Math.sqrt(c.b.size); }
  fall(c, s) { // a boss dies in stages: it staggers under blow after blow, then comes down like a tower
    const f = this.fx, { x, z } = c, col = bossColour(c), [soil, dust] = this.earth(), ghost = SPIRIT.has(kind(c)); this.view.shake = 0.6; this.flash(x, s * 0.7, z, '#ffe6c8', s * 0.9, 0.1); f.light(x, 3, z, col, 70);
    for (let i = 0; i < 4; i++) f.after(0.08 + i * 0.17, () => { const a = R(TAU), q = [x + Math.cos(a) * 0.5 * s, R(0.4, 1.2) * s, z + Math.sin(a) * 0.5 * s]; this.view.shake = Math.max(this.view.shake, 0.25); this.sparks(...q, col, 9, 5); this.smoke(...q, ghost ? '#8fb8b0' : '#6a5a50', 3, 0.28 * s, 1.4); this.debris(...q, ghost ? '#a8c4c0' : '#6b5a50', 3, 0.09, 3, 3.4); });
    f.after(this.landing(c), () => {
      const [x, z] = this.lies(c); this.view.shake = 1; f.mark('crack', x, z, s * 1.7, soil, 6, { glow: 0, from: 0.6 }); this.dust(x, z, s * 1.5); f.after(0.1, () => f.mark('blow', x, z, s * 3.4, dust, 1.3, { from: 0.2, glow: 0, alpha: 0.5 })); this.debris(x, 0.5, z, soil, 16, 0.17, 5, 7.5); this.sparks(x, 0.8, z, col, 22, 7); f.light(x, 2, z, col, 110); this.flash(x, 0.8, z, col, s * 1.3, 0.35);
      for (let i = f.many(9); i-- > 0;) f.puff(i % 3 ? 'smoke' : ghost ? 'haze' : 'smoke', x + R(-0.5, 0.5) * s, R(0.2, 0.7) * s, z + R(-0.5, 0.5) * s, { vx: 0.4 + R(-0.7, 0.7), vz: R(-0.7, 0.7), vy: R(0.8, 2), drag: 0.6, size: s * R(0.32, 0.5), grow: 2.4, life: R(1.8, 2.8), color: ghost ? '#8fb8b0' : i % 2 ? '#5a4e48' : dust, alpha: 0.46, spin: R(-0.3, 0.3) });
    });
  }
  loot(e) { const f = this.fx; this.flash(e.x, 0.8, e.z, '#ffd98a', 1.5, 0.7); f.light(e.x, 1.4, e.z, '#ffd07a', 45); this.sparks(e.x, 0.5, e.z, '#ffdf9a', 16, 5, { up: 1.5, life: 1.8 }); this.ringOf(8, e.x, e.z, 0.6, (a, b) => f.puff('mote', a, 0.3, b, { vy: R(0.8, 2), size: 0.17, life: R(1, 1.7), color: '#ffe2a0', glow: 1 })); }
  event(e, v) {
    switch (e.t) {
      case 'fire': return this.fire(e); case 'pierce': return this.pierce(e); case 'beam': return this.chain(e); case 'burst': return this.blast(e); case 'hit': return this.hit(e);
      case 'spawn': return this.spawn(e); case 'die': return this.die(e, this.view.creeps.get(e.creep.id)); case 'summon': return this.call(e); case 'turn': return this.turn(e); case 'shatter': return this.shatter(e); case 'power': return this.power(e); case 'loot': return this.loot(e); case 'leak': return this.leak(this.view.gateAt);
      case 'build': case 'sell': return this.work(e, 0); case 'enhance': return this.work(e, 1); case 'level': return this.work(e, 2);
      case 'crit': return void (this.budget-- > 0 && this.sparks(e.x, e.air ? 3.1 : 1, e.z, '#ffe2b0', 5, 5));
      case 'push': return this.smoke(e.creep.x, y0(e.creep), e.creep.z, this.earth()[1], 2, 0.3, 1.5, { alpha: 0.4 });
      case 'execute': { const c = e.creep, y = y0(c); this.sparks(c.x, y, c.z, '#ffd9a8', 8, 6); this.dust(c.x, c.z, 0.8); }
    }
  }
  update(dt, camera) {
    this.budget = Math.ceil(12 * this.fx.density); this.rally = Math.max(0, (this.rally || 0) - dt);
    this.dead = this.dead.filter(d => {
      d.t += dt; const k = d.t / d.life, r = d.v.root; if (k >= 1) { r.removeFromParent(); return false; }
      const gone = d.v.pose ? Math.max(0, (k - 0.5) / 0.5) : k; r.userData.look = [MODE.die, k < 0.06 ? 0 : 0.1 + gone * 0.82, EDGE[d.edge]]; if (gone > 0.35 && !d.dim) { d.dim = true; r.traverse(m => { m.castShadow = false; if (m.isMesh && m.material.type === 'MeshBasicMaterial') m.visible = false; }); }
      this.view.drop(d, dt, k); return true;
    });
    this.fx.update(dt, camera);
  }
}
const y0 = c => c.b.air ? 3 : 0.6 * c.b.size;
const shades = {}; export const colour = c => shades[c] ??= (n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2))(parseInt(c.slice(1), 16));
