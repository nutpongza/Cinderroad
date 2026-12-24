// What every weapon and monster looks like in action. Listens to events from the rules and plays effects from fx.js.
import { CLANS } from './data.js';
import { air, MODE } from './surface.js';

const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), TAU = Math.PI * 2;
const pick = list => list[Math.floor(Math.random() * list.length)];

// Projectiles. shot: model (null = pure light), trail: colour and width, tk: ribbon kind (0 light, 1 smoke), hit: impact style. A path can change any of it.
const SHOTS = {
  moonbow: { shot: null, trail: '#4fe08a', w: 0.4, tk: 4, hit: 'spore', c: '#7dffa8', lit: 'orb', 1: { w: 0.42, c: '#eafff0' } },
  longwatch: { shot: 'arrow', trail: '#5fffb0', w: 0.42, tk: 4, hit: 'glint', c: '#e6fff0', 1: { trail: '#ffffff', c: '#c8ffdc' } },
  hawk: { shot: 'hawk', trail: '#e0f0e0', w: 0.24, tk: 1, hit: 'claw', c: '#fff3d8' },
  crossbow: { shot: 'bolt', trail: '#ffd9a0', w: 0.06, hit: 'steel', c: '#ffd08a', 0: { w: 0.14, trail: '#ff9a50' } },
  tar: { shot: 'bolt', trail: '#8d8078', w: 0.09, tk: 1, hit: 'hook', c: '#ffb890', lit: 'chain' },
  toll: { shot: null, trail: '#ffc93d', w: 0.3, tk: 5, hit: 'coin', c: '#ffd75e', lit: 'star' },
  wisp: { shot: null, trail: '#4ae07a', w: 0.34, tk: 5, hit: 'soul', c: '#7dffa0', lit: 'soul' },
  star: { shot: null, trail: '#8ff0b8', w: 0.42, hit: 'star', c: '#e6fff0', lit: 'star' },
  mortar: { shot: 'rock', trail: '#ff8a30', w: 0.55, tk: 4, hit: 'bomb', c: '#ff9a3d', lit: 'ember', 1: { hit: 'sky' } },
  hurler: { shot: 'rock', trail: '#ff5a1a', w: 0.5, tk: 4, hit: 'rock', c: '#ff7a2a', lit: 'flame' },
  furnace: { shot: null, trail: '#ff6a1a', w: 0.55, tk: 4, hit: 'fire2', c: '#ff7a22', lit: 'flame' },
  vial: { shot: 'flask', trail: '#9fdc3a', w: 0.32, tk: 4, hit: 'acid', c: '#c8ff4a' },
  needler: { shot: null, trail: '#e4eef4', w: 0.08, hit: 'steel', c: '#f0f8ff', 1: { trail: '#ffd75e', w: 0.12, c: '#ffe08a' } },
  crucible: { shot: null, trail: '#ff9a4a', w: 0.5, tk: 5, hit: 'brew', c: '#ffc04a', orb: 0.42, lit: 'orb', 0: { trail: '#b8ff3a', c: '#c8ff4a' } },
  rivet: { shot: 'bolt', trail: '#ff8a3a', w: 0.08, hit: 'steel', c: '#ffc06a', 1: { w: 0.16, trail: '#ff6a2a' } },
  bombard: { shot: 'rock', trail: '#ff7a20', w: 0.58, tk: 4, hit: 'shell', c: '#ff8a2a', lit: 'ember' },
  hex: { shot: null, trail: '#ff2a9a', w: 0.3, hit: 'hex', c: '#ff5ac0', lit: 'glow', 1: { trail: '#c8b8d8', hit: 'ice', c: '#d8cce4' } },
};
const styleOf = t => { const s = SHOTS[t.type] || SHOTS.crossbow; return t.path === null ? s : { ...s, ...s[t.path] }; };
const SPIRIT = new Set(['ghost', 'lantern', 'moonling', 'vorrakh', 'stag', 'ithrune', 'wyrm']), DARK = new Set(['acolyte', 'boneguard', 'spider', 'spiderling', 'skitter', 'outcast', 'oathless', 'aldous', 'bat', 'raven']);
const HEAVY = new Set(['treant', 'cart', 'boulder', 'charger', 'courier', 'boneguard', 'boar', 'raider', 'greymaw', 'gorrund', 'grull', 'azhgar', 'aldous', 'stag', 'oathless', 'ram', 'golem', 'minecart', 'delver']);
const BEAST = new Set(['charger', 'courier', 'rat', 'wolf', 'boar', 'runner', 'ram']), BUG = new Set(['spider', 'spiderling', 'skitter', 'scorpion', 'slime', 'homunculus']), PLATE = new Set(['levy', 'oathless', 'raider', 'ram', 'scorpion', 'golem', 'delver', 'ornithopter']), BIRD = new Set(['hawk', 'raven', 'bat', 'moth']);
const VINE = new Set(['thorn']), GOO = new Set(['tar', 'hurler']), HAND = new Set(['reaper']), FUME = new Set(['censer']); // what slowed a monster decides how it looks; anything else is ice

const COAT = { goo: 0, vine: 1, hand: 2, fume: 3 }, BARK = { vine: ['#4e3d27', '#3f4a22', '#382c1a'], hand: ['#6f967a', '#8f8b72', '#4f755c'] };
const LEAFY = new Set(['treant', 'sprite']), WOODEN = new Set(['cart', 'levy', 'treant', 'ornithopter']), STONY = new Set(['boulder', 'minecart']), BONY = new Set(['boneguard']);
const BURN = { moonbow: ['#6fdc8a', '#2f4a38'], thorn: ['#8fc23a', '#33402a'], volley: ['#ffeecb', '#8d857a'], banshee: ['#a040ff', '#33204a'], vial: ['#b8ff3a', '#44502a'], censer: ['#a8d83a', '#44502a'], vat: ['#b8ff3a', '#44502a'], mage: ['#b8ff3a', '#44502a'] }, FLAME = ['#ff7a22', '#3a3430'], TOXIC = new Set(['moonbow', 'thorn', 'vial', 'censer', 'vat']); // colours of what keeps hurting a monster
const TINT = { poison: [MODE.curse, 1, 0], holy: [MODE.burn, 1, 0], hell: [MODE.burn, 2, 0] };
const EDGE = { '#ff9a4a': 0, '#9cf5e0': 1, '#c08cff': 2 };

const kind = c => c.b.look || c.type; // foes that stand in for another creep can have their own trail and way to die
export class Battle {
  constructor(view, fx) { this.view = view; this.fx = fx; this.dead = []; this.budget = 0; }
  clear() { this.rally = this.night = 0; for (const d of this.dead) d.v.root.removeFromParent(); this.dead.length = 0; this.fx.clear(); }
  styleOf(t) { return styleOf(t); }
  ringAt(x, z, r, c, alpha) { this.fx.mb.put(x, 0.2, z, r, colour(c), alpha, 0, 0, 0.2, 1, 0); } // for this frame only
  often(dt, rate) { return Math.random() < rate * dt * this.fx.density; }
  muzzle(t, reach = 0.55) { const v = this.view.towers.get(t.id), a = v ? v.aim : 0; return [t.x + Math.sin(a) * reach, (v?.root.userData.muzzle || 1.5) * (v?.root.scale.y || 1), t.z + Math.cos(a) * reach]; }

  /* ---------- building blocks ---------- */
  sparks(x, y, z, color, n, speed = 4) { this.view.burst(x, y, z, color, this.fx.many(n), speed, 0.6); }
  smoke(x, y, z, color, n, size, speed = 1, o = {}) { for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU); this.fx.puff('smoke', x + Math.cos(a) * size * 0.3, y + R(size * 0.3), z + Math.sin(a) * size * 0.3, { vx: Math.cos(a) * R(speed), vz: Math.sin(a) * R(speed), vy: R(0.3, 1.2), drag: 2, size: size * R(0.5, 0.9), grow: 2.1, life: R(0.6, 1.2), color, alpha: 0.6, spin: R(-0.8, 0.8), ...o }); } }
  flames(x, y, z, n, size, color = '#ff7a22', spread = 0.4) { for (let i = this.fx.many(n); i-- > 0;) this.fx.puff('flame', x + R(-spread, spread), y + R(spread * 0.5), z + R(-spread, spread), { vy: R(0.8, 2.2), size: size * R(0.6, 1.1), grow: 0.7, life: R(0.3, 0.6), color, glow: 0.85, tall: 1.35 }); }
  flash(x, y, z, color, size, life = 0.14) { this.fx.puff('glow', x, y, z, { size: size * 0.85, grow: 1.4, life, color, alpha: 0.62, glow: 1 }); }
  glint(x, y, z, color, size, life = 0.2) { this.fx.puff('star', x, y, z, { size, grow: 0.5, life, color, glow: 1, rot: R(0.8) }); }
  debris(x, y, z, color, n, size, speed = 3.5, up = 4, o) { for (let i = this.fx.many(n); i-- > 0;) this.fx.chunk(x, y, z, color, size, speed, up, o); }
  ringOf(n, x, z, r, fn) { n = Math.max(4, Math.round(n * (this.fx.density + 1) / 2)); const o = R(TAU); for (let i = 0; i < n; i++) { const a = o + i / n * TAU + R(-0.15, 0.15); fn(x + Math.cos(a) * r, z + Math.sin(a) * r, a, i); } }
  dust(x, z, r, color = '#a8906c') { if (air.uRain.value > 0.5) { this.fx.mark('ripple', x, z, r * 1.2, '#b8ccd4', 0.6, { from: 0.4, glow: 0.4, alpha: 0.5 }); return; } this.ringOf(r * 6, x, z, r * 0.35, (a, b, q) => this.fx.puff('smoke', a, 0.2, b, { vx: Math.cos(q) * r * 2.4, vz: Math.sin(q) * r * 2.4, vy: 0.5, drag: 3.2, size: 0.3 + r * 0.1, grow: 2.4, life: R(0.5, 0.9), color, alpha: 0.5 })); }

  /* ---------- towers ---------- */
  fire(e) {
    const { tower: t } = e, f = this.fx, b = t.form, [x, y, z] = this.muzzle(t), r = t.stats.range, big = 1 + (t.level - 1) * 0.2, p = t.path;
    if (b.attack === 'melee') return this.strike(t, e, big);
    if (b.attack === 'pulse') return this.pulse(t, r, big);
    if (t.type === 'mortar') { this.flash(x, y + 0.3, z, '#ffb45a', 1.1 * big); this.flames(x, y + 0.3, z, 4, 0.5, '#ff8a2a', 0.1); this.smoke(x, y + 0.4, z, '#6b645e', 6, 0.55, 1.4); f.light(x, y + 1, z, '#ff9a4a', 40); }
    else if (t.type === 'furnace') { this.flames(x, y, z, 7, 0.55 * big, '#ff6a1a', 0.18); f.light(x, y, z, '#ff7a22', 30); }
    else if (t.type === 'crossbow') { this.flash(x, y, z, '#ffc070', p === 0 ? 0.5 : 0.32, 0.08); if (this.often(1, 0.35)) this.sparks(x, y - 0.1, z, '#ffd08a', 1, 2); }
    else if (t.type === 'wisp') this.flash(x, y, z, '#58e87a', 0.5);
    else if (t.type === 'hex') { const Y = e.air ? 3 : 0.7, c = styleOf(t).c; this.flash(x, y, z, c, 0.9 * big); f.ribbon([[x, y, z], [e.x, Y, e.z]], c, 0.34 * big, 0.3, { alpha: 0.8 }); f.ribbon([[x, y, z], [e.x, Y, e.z]], '#ffffff', 0.09, 0.22); }
    else if (t.type === 'moonbow') { for (let i = f.many(p === 1 ? 5 : 2); i-- > 0;) f.puff('smoke', x + R(-0.2, 0.2), y, z + R(-0.2, 0.2), { vy: R(0.4, 1), size: 0.24 * big, grow: 2, life: 0.6, color: '#7fd89a', alpha: 0.5 }); this.flash(x, y, z, '#d8ffe4', 0.4 * big); }
    else if (t.type === 'longwatch') { this.glint(x, y, z, styleOf(t).c, 1.1 * big); this.smoke(x, y, z, '#cfe6d4', 3, 0.3, 0.8); }
    else if (t.type === 'hurler') { this.flames(x, y + 0.4, z, 4, 0.4 * big, '#ff7a22', 0.15); this.smoke(x, y + 0.4, z, '#2e2622', 2, 0.35, 0.8); }
    else if (t.type === 'tar') { this.sparks(x, y, z, '#ffb070', 4, 3); this.smoke(x, y, z, '#6b5a50', 2, 0.25, 0.8); }
    else if (t.type === 'vial') { this.glint(x, y, z, '#d8ff8a', 0.6 * big); this.smoke(x, y, z, '#9fc84a', 2, 0.24, 0.8, { alpha: 0.4 }); }
    else if (t.type === 'needler') { this.glint(x, y, z, styleOf(t).c, 0.45 * big, 0.1); if (this.often(1, 0.4)) f.puff('drop', x, y, z, { vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), vy: 1.6, g: 8, size: 0.09, life: 0.5, color: '#e4eef4', glow: 0.4 }); }
    else if (t.type === 'crucible') { this.flash(x, y + 0.6, z, '#ffc04a', 1.1 * big); this.smoke(x, y + 0.7, z, '#8a7a4a', 4, 0.45, 1.2); for (let i = f.many(4); i-- > 0;) f.puff('drop', x, y + 0.6, z, { vx: R(-1.6, 1.6), vz: R(-1.6, 1.6), vy: R(2, 3.4), g: 8, size: 0.13, life: 0.6, color: '#ffb84a', glow: 0.7 }); f.light(x, y + 1, z, '#ffb84a', 32); }
    else if (t.type === 'rivet') { this.flash(x, y + 0.1, z, '#ff9a3a', p === 1 ? 0.6 : 0.4, 0.08); if (this.often(1, 0.5)) this.sparks(x, y, z, '#ffc06a', 2, 3); }
    else if (t.type === 'bombard') { this.flash(x, y + 0.4, z, '#ffb45a', 1.4 * big); this.flames(x, y + 0.4, z, 6, 0.6, '#ff8a2a', 0.12); this.smoke(x, y + 0.5, z, '#544c46', 8, 0.65, 1.6); this.dust(t.x, t.z, 0.9, '#8a847c'); f.light(x, y + 1, z, '#ff9a4a', 45); }
    else if (t.type === 'hawk') this.debris(x, y, z, '#e8eee4', 3, 0.08, 1, 1.5, { flat: 0.15, long: 2, g: 3 });
  }
  strike(t, e, big) { // spear thrust, headsman's axe or a siphon's beam
    if (t.type === 'wisp') {
      const f = this.fx, [x, y, z] = this.muzzle(t, 0.2), Y = e.air ? 3 : 0.8, k = 1 + (t.sips || 0) * 0.16, c = t.path === 1 ? '#b8ff5a' : '#4ae07a', arc = [], wob = R(-0.5, 0.5); for (let i = 0; i <= 6; i++) { const q = i / 6, s = Math.sin(q * Math.PI); arc.push([x + (e.x - x) * q + s * wob, y + (Y - y) * q + s * 0.5, z + (e.z - z) * q - s * wob]); }
      f.ribbon(arc, c, 0.24 * big * k, 0.55, { alpha: 0.85 }); f.ribbon(arc, '#eaffee', 0.07 * k, 0.45); this.flash(e.x, Y, e.z, c, 0.7 * k, 0.2);
      for (let i = 0; i < 2 + (f.density > 0.7); i++) f.after(i * 0.1, () => f.puff('soul', e.x, Y, e.z, { vx: (x - e.x) * 1.7, vz: (z - e.z) * 1.7, vy: (y - Y) * 1.7, size: 0.3 * k, grow: 0.5, life: 0.55, color: '#9dffb4', alpha: 0.9, glow: 0.9 })); return;
    }
    const f = this.fx, a = Math.atan2(e.x - t.x, e.z - t.z), from = [t.x + Math.sin(a) * 0.4, 1.5 * big, t.z + Math.cos(a) * 0.4], to = [e.x, 0.8, e.z];
    if (t.type === 'vat') { // three claws of the homunculus, dripping
      const c = Math.cos(a), s = -Math.sin(a); for (let i = -1; i <= 1; i++) f.ribbon([[e.x + c * (i * 0.26 - 0.45), 1.7, e.z + s * (i * 0.26 - 0.45)], [e.x + c * i * 0.26, 1, e.z + s * i * 0.26], [e.x + c * (i * 0.26 + 0.4), 0.3, e.z + s * (i * 0.26 + 0.4)]], i ? '#a8e03a' : '#e8ffa0', 0.14 * big, 0.26, { taper: 0.6 });
      this.ringOf(4, e.x, e.z, 0.1, (x, z, q) => f.puff('drop', x, 0.9, z, { vx: Math.cos(q) * 2, vz: Math.sin(q) * 2, vy: R(1.5, 3), g: 10, size: 0.12, life: 0.55, color: '#b8ff3a', glow: 0.5 })); f.mark('splash', e.x, e.z, 0.6 * big, '#7fae2a', 1.2, { glow: 0.1, from: 0.4 }); return;
    }
    if (t.type === 'breaker') { // the hammer comes down
      f.ribbon([[t.x + Math.sin(a) * 0.3, 2.9 * big, t.z + Math.cos(a) * 0.3], [(t.x + e.x) / 2, 3 * big, (t.z + e.z) / 2], [e.x, 0.4, e.z]], '#ffb060', 0.36 * big, 0.24, { alpha: 0.85 }); this.flash(e.x, 0.7, e.z, '#ffd08a', 0.9 * big, 0.12); f.mark('crack', e.x, e.z, 1.2 * big, '#ff9a4d', 1.1, { glow: 0, from: 0.6 }); f.mark('ring', e.x, e.z, 1.3 * big, '#ffd8a0', 0.28, { from: 0.25 }); this.sparks(e.x, 0.7, e.z, '#ffc060', 9, 6); this.debris(e.x, 0.3, e.z, '#7a746c', 4, 0.13, 2.4, 5); this.dust(e.x, e.z, 0.6, '#9a948a'); return;
    }
    if (t.type === 'headsman') {
      f.mark('slash', e.x, e.z, 1.5 * big, '#ff2a48', 0.34, { rot: R(TAU), y: 0.6 }); const s = Math.cos(a), c = -Math.sin(a), arc = []; for (let i = 0; i <= 8; i++) { const k = i / 8 * 2 - 1; arc.push([e.x + s * k * 1.2, 0.5 + (1 - k * k) * 1.7, e.z + c * k * 1.2]); }
      f.ribbon(arc, '#ff3350', 0.3 * big, 0.24, { alpha: 0.9 }); f.ribbon(arc, '#fff', 0.07, 0.18); this.sparks(e.x, 0.9, e.z, '#ff4a5e', 7, 5); return;
    }
    f.ribbon([from, [(from[0] + to[0]) / 2, 1.2, (from[2] + to[2]) / 2], to], '#ffe2a8', 0.24 * big, 0.2); f.ribbon([from, to], '#ffffff', 0.07, 0.15);
    this.glint(...to, '#fff0c8', 0.9 * big); this.sparks(...to, '#ffd08a', 6, 5); if (t.path === 1) f.mark('ring', e.x, e.z, 1.3, '#ffd98a', 0.35, { from: 0.3 });
  }
  pulse(t, r, big) {
    const f = this.fx, { x, z } = t, p = t.path, M = (k, c, life, o) => f.mark(k, x, z, r, c, life, o);
    if (t.type === 'thorn') {
      M('roots', p === 1 ? '#6f8f2c' : '#2f5a42', 0.9, { glow: 0.1, alpha: 0.9 }); for (const q of [0.45, 0.78]) this.ringOf(10 * q + 3, x, z, r * q, (a, b) => f.spike(a, b, R(0.6, 1.1) * big, p === 1 ? '#4c5a26' : pick(['#2c4436', '#e0eadc']), R(0.45, 0.75), 0.5));
      if (p === 1) this.ringOf(9, x, z, r * 0.55, (a, b) => f.puff('smoke', a, 0.3, b, { vy: 0.5, size: 0.5, grow: 2, life: 0.9, color: '#8fc23a', alpha: 0.42 })); else this.debris(x, 0.8, z, '#e8f0e4', 6, 0.05, 4, 3, { flat: 0.15, long: 1.8, g: 5 });
    } else if (t.type === 'chapel') { // the bell: three rings of sound and a shaft of light
      const c = p === 1 ? '#fff6e0' : '#ffd98a', Y = this.view.towers.get(t.id)?.root.userData.y || 2.4; for (let i = 0; i < 3; i++) f.after(i * 0.11, () => f.mark('ring', x, z, r * (0.7 + i * 0.15), c, 0.5, { from: 0.08, alpha: 0.8 - i * 0.2, y: Y * (1 - i * 0.4) + 0.14 }));
      M('sigil', c, 0.7, { alpha: 0.45 }); f.shaft(x, z, c, 0.5 * big, 7, 0.45); this.glint(x, Y, z, '#fff6d8', 1.2 * big);
    } else if (t.type === 'volley') { // white fire rolls outwards
      const c = p === 1 ? '#ffd8a0' : '#ffeecb'; M('wave', c, 0.5, { from: 0.2, alpha: 0.75 }); for (const q of [0.4, 0.8]) this.ringOf(6 + q * 8, x, z, r * q, (a, b, o) => f.puff('flame', a, 0.35, b, { vx: Math.cos(o) * 1.6, vz: Math.sin(o) * 1.6, vy: R(1, 2), size: R(0.45, 0.75) * big, grow: 0.6, life: R(0.35, 0.6), color: c, glow: 1, tall: 1.5 })); f.light(x, 1.8, z, '#fff0d0', 30);
    } else if (t.type === 'brute') {
      M('crack', '#ff9a4d', 1.3, { glow: 0, from: 0.65 }); this.dust(x, z, r * 0.75); this.ringOf(8, x, z, r * 0.6, (a, b) => this.debris(a, 0.2, b, '#6b5644', 1.4, 0.15, 1.5, 5)); if (p === 0) this.ringOf(9, x, z, r * 0.8, (a, b) => f.spike(a, b, R(0.5, 1), '#6e5a48', 0.6, 0.4)); this.view.shake = Math.max(this.view.shake, 0.08);
    } else if (t.type === 'drum') { // three beats of sound
      for (let i = 0; i < 3; i++) f.after(i * 0.09, () => f.mark('ring', x, z, r * (0.6 + i * 0.2), p === 1 ? '#8fd0ff' : '#ffb060', 0.42, { from: 0.15, alpha: 0.7 - i * 0.18, y: 0.13 + i * 0.25 }));
      if (p === 1) this.ringOf(4, x, z, r * 0.65, (a, b) => f.bolt([x, 2, z], [a, 0.2, b], '#6fb8ff', 0.1, 0.22, 0.4));
    } else if (t.type === 'censer') { // fumes roll out over the ground
      const c = p === 1 ? '#5f7a2a' : p === 0 ? '#c8b0e8' : '#a8d83a'; M('wave', c, 0.8, { from: 0.15, alpha: 0.5, y: 0.25 }); for (const q of [0.35, 0.72]) this.ringOf(4 + q * 9, x, z, r * q, (a, b, o) => f.puff('smoke', a, R(0.2, 0.6), b, { vx: Math.cos(o) * 1.2, vz: Math.sin(o) * 1.2, vy: 0.3, drag: 1.4, size: R(0.55, 0.85) * big, grow: 2, life: R(0.8, 1.2), color: c, alpha: 0.45, spin: R(-0.8, 0.8) })); this.ringOf(4, x, z, 0.4, (a, b, o) => f.puff('star', a, 1.4, b, { vx: Math.cos(o) * 2, vz: Math.sin(o) * 2, vy: 0.6, g: 2, size: 0.2, grow: 0.3, life: 0.7, color: '#e0ff9a', glow: 1 }));
    } else if (t.type === 'hammer') { // steam and a shock through the ground
      M('crack', '#ff9a4d', 1.2, { glow: 0, from: 0.65 }); M('ring', '#ffd8a0', 0.3, { from: 0.15 }); this.dust(x, z, r * 0.75, '#9a948a'); this.ringOf(8, x, z, r * 0.6, (a, b) => this.debris(a, 0.2, b, '#7a746c', 1.4, 0.15, 1.5, 5)); for (const s of [-1, 1]) this.smoke(x + s * 0.5, 2.4, z, '#e4e2de', 2, 0.35, 1.2, { alpha: 0.45 }); this.sparks(x, 0.7, z + 0.4, '#ffb04a', 7, 5); if (p === 0) this.ringOf(8, x, z, r * 0.8, (a, b) => f.spike(a, b, R(0.5, 1), '#76706a', 0.6, 0.4)); this.view.shake = Math.max(this.view.shake, 0.08);
    } else if (t.type === 'smith') { // a rune struck on the anvil lights up on the ground
      const c = p === 1 ? '#a8ecff' : p === 0 ? '#ffae4a' : '#7fd8ff'; M('sigil', c, 0.8, { alpha: 0.75 }); f.after(0.1, () => M('ring', '#ffffff', 0.35, { from: 0.1, alpha: 0.6 })); this.sparks(x, 1.7, z + 0.5, '#ffd08a', 9, 5); this.glint(x, 1.7, z + 0.5, c, 1.1 * big); if (p === 1) this.ringOf(8, x, z, r * 0.65, (a, b) => f.spike(a, b, R(0.5, 0.9), '#bfe8f8', R(0.6, 0.9), 0.4)); else this.ringOf(7, x, z, r * 0.6, (a, b) => f.puff('star', a, 0.2, b, { vy: R(1.2, 2.2), size: 0.3, grow: 0.3, life: 0.7, color: c, glow: 1 }));
    } else if (t.type === 'vat') { M('slash', '#a8e03a', 0.4, { y: 0.8 }); M('slash', '#e8ffa0', 0.3, { y: 0.9, rot: R(TAU) }); this.ringOf(7, x, z, r * 0.6, (a, b) => f.puff('drop', a, 0.6, b, { vy: R(1.5, 3), g: 9, size: 0.13, life: 0.6, color: '#b8ff3a', glow: 0.5 }));
    } else if (t.type === 'reaper') { // hands of the dead
      const c = p === 0 ? '#ffd75e' : '#4fdc7a'; M('roots', '#2f6b45', 0.8, { glow: 0.35, alpha: 0.75 }); for (const q of [0.5, 0.82]) this.ringOf(8 * q + 2, x, z, r * q, (a, b, o) => { for (let i = -1; i <= 1; i++) f.spike(a - Math.sin(o) * i * 0.13, b + Math.cos(o) * i * 0.13, (i ? R(0.4, 0.55) : R(0.6, 0.8)) * big, '#e6dabe', R(0.55, 0.75), 0.35); }); this.ringOf(5, x, z, r * 0.6, (a, b) => f.puff('soul', a, 0.3, b, { vy: 1.3, size: 0.3, grow: 0.5, life: 0.7, color: c, alpha: 0.75, glow: 0.7 }));
    } else if (t.type === 'banshee') { // hellfire waves
      const c = p === 1 ? '#ff4ad0' : '#a040ff'; M('wave', c, 0.6, { from: 0.2, y: 0.3, alpha: 0.75 }); f.after(0.12, () => M('ring', '#e8c8ff', 0.45, { from: 0.15, y: 0.5, alpha: 0.6 })); for (const q of [0.35, 0.75]) this.ringOf(5 + q * 9, x, z, r * q, (a, b, o) => f.puff('flame', a, 0.35, b, { vx: Math.cos(o) * 2.2, vz: Math.sin(o) * 2.2, vy: R(0.9, 1.8), size: R(0.5, 0.85) * big, grow: 0.6, life: R(0.4, 0.65), color: c, glow: 0.95, tall: 1.4 })); this.ringOf(3, x, z, 0.6, (a, b, q) => f.puff('soul', a, 1.7, b, { vx: Math.cos(q) * r, vz: Math.sin(q) * r, vy: -0.8, size: 0.5, grow: 1.4, life: 0.6, color: '#d8a8ff', alpha: 0.65, glow: 0.7 })); f.light(x, 1.6, z, '#a050ff', 30);
    } else { M('slash', '#ff3350', 0.4, { y: 0.8 }); M('slash', '#ffd0d0', 0.3, { y: 0.9, rot: R(TAU) }); }
  }
  pierce(e) {
    const { tower: t } = e, f = this.fx, a = this.muzzle(t), b = [e.x, 0.7, e.z], bone = t.type === 'bone', c = bone ? '#9dffb4' : '#6fffa0';
    if (t.type === 'pipe') { // a jet of fire that widens as it goes
      const hot = t.path === 1 ? '#ffe8b0' : '#ff8a2a', L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L; f.ribbon([a, b], '#ff5a14', 0.7, 0.34, { alpha: 0.6 }); f.ribbon([a, b], hot, 0.28, 0.28); this.flash(...a, '#ffb04a', 0.9); f.light(a[0], a[1], a[2], '#ff8a2a', 32);
      const n = Math.ceil(f.many(12)); for (let i = 0; i < n; i++) { const k = (i + R()) / n, w = 0.1 + k * 0.45; f.after(k * 0.14, () => f.puff('flame', a[0] + (b[0] - a[0]) * k + R(-w, w), a[1] + (b[1] - a[1]) * k + R(-0.15, 0.2), a[2] + (b[2] - a[2]) * k + R(-w, w), { vx: ux * 4, vz: uz * 4, vy: R(0.4, 1.2), drag: 2, size: 0.35 + k * 0.5, grow: 0.7, life: R(0.3, 0.55), color: hot, glow: 1, tall: 1.2 })); }
      f.mark('scorch', e.x, e.z, 0.8, '#ff6a1a', 1.4, { glow: 0 }); return;
    }
    if (!bone) { f.ribbon([a, b], '#0c2a1a', 0.5, 0.42, { glow: 0, alpha: 0.7 }); f.light(a[0], a[1], a[2], '#6fffa0', 26); }
    f.ribbon([a, b], c, 0.2, 0.28); f.ribbon([a, b], '#ffffff', 0.07, 0.24); this.flash(...a, c, 0.6); this.glint(...a, c, 0.9);
    for (let i = 1; i <= 4; i++) { const k = i / 5, q = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; bone ? this.debris(...q, '#e6dfcc', 0.8, 0.07, 1.2, 1.5, { long: 2.2 }) : f.puff('smoke', ...q, { size: 0.16, grow: 2.6, life: 0.45, color: '#cfe8d4', alpha: 0.5 }); }
    this.dust(e.x, e.z, 0.4);
  }
  chain(e) {
    const f = this.fx, star = e.tower.type === 'star', still = e.tower.type === 'still', c = star ? '#8ff0b8' : still ? '#4affd0' : this.view.clan === 'ogre' ? '#58b4ff' : '#9fdcff', w = 0.09 * (1 + (e.tower.level - 1) * 0.35) * (e.tower.type === 'shaman' && e.tower.path === 1 ? 1.6 : 1);
    for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], A = [a[0], a[2], a[1]], B = [b[0], b[2], b[1]]; f.after((i - 1) * 0.035, () => { f.bolt(A, B, c, w * (1 - i * 0.05), star ? 0.3 : 0.24, star ? 0.16 : 0.42); this.glint(...B, star ? '#f0fff2' : '#bfe4ff', star ? 0.95 : 0.7, 0.24); if (star) { this.flash(...B, c, 0.5); f.puff('soul', ...B, { vy: 1.4, size: 0.36, grow: 0.5, life: 0.6, color: '#d0ffe0', alpha: 0.9, glow: 0.9 }); } else { this.sparks(...B, '#a8dcff', 3, 4); if (B[1] < 2) f.mark('scorch', B[0], B[2], 0.6, '#4aa8ff', 0.7); } }); }
    const q = e.pts[1]; if (q) f.light(q[0], q[2] + 0.6, q[1], c, 26);
  }
  hit(e) { // single hits; blasts and beams draw their own
    const { creep: c, tower: t } = e, a = t?.form?.attack, v = this.view.creeps.get(c.id), st = t?.stats;
    if (v && st?.slow && !(c.slowT > 0 && v.held && this.view.time - v.heldAt < 0.4)) { v.held = VINE.has(t.type) ? 'vine' : HAND.has(t.type) ? 'hand' : GOO.has(t.type) ? 'goo' : FUME.has(t.type) ? 'fume' : 'ice'; v.heldAt = this.view.time; }
    if (v && c.b.resist && (st?.slow || st?.stun) && !(v.shook > this.view.time)) { v.shook = this.view.time + 0.7; this.shrug(c, v.held); } if (!a || a === 'splash' || a === 'chain' || this.budget-- <= 0) return;
    const y = (c.b.air ? 3 : 0.75 * c.b.size), s = styleOf(t);
    if (a === 'melee') return; if (a === 'pierce') { this.glint(c.x, y, c.z, '#eaf6ff', 0.65); return this.sparks(c.x, y, c.z, t.type === 'pipe' ? '#ffb04a' : t.type === 'bone' ? '#c8ffd4' : '#b0ffc8', 4, 4); }
    if (a === 'pulse') return this.sparks(c.x, y, c.z, { thorn: '#a8dcb4', chapel: '#ffe2a0', volley: '#fff0d0', brute: '#d8b48a', drum: '#ffc27a', reaper: '#9dffb4', banshee: '#c880ff', censer: '#c8f06a', hammer: '#ffcf9a', smith: '#a8e4ff', vat: '#c8ff4a' }[t.type] || '#ff6a7a', 3, 3);
    this.impact(s.hit, c.x, y, c.z, s.c, 1 + (t.level - 1) * 0.25, c);
  }
  impact(kind, x, y, z, color, k, c) {
    const f = this.fx;
    if (kind === 'claw') { for (let i = -1; i <= 1; i++) f.ribbon([[x - 0.4 + i * 0.22, y + 0.55, z], [x + i * 0.22, y + 0.1, z + 0.15], [x + 0.35 + i * 0.22, y - 0.45, z]], '#fff0d0', 0.09 * k, 0.22, { taper: 0.6 }); this.debris(x, y, z, '#e8eee4', 4, 0.09, 1.6, 2, { flat: 0.12, long: 2, g: 3 }); return; }
    if (kind === 'spore') { this.flash(x, y, z, color, 0.55 * k); for (let i = f.many(4); i-- > 0;) f.puff('smoke', x + R(-0.25, 0.25), y + R(-0.2, 0.2), z + R(-0.25, 0.25), { vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), vy: R(0.2, 0.9), size: 0.32 * k, grow: 1.9, life: 0.7, color: '#7fd89a', alpha: 0.55 }); this.sparks(x, y, z, color, 2, 2.5); return; }
    if (kind === 'hook') { this.glint(x, y, z, '#fff0e0', 0.8 * k); this.sparks(x, y, z, '#ffb070', 6, 5); for (const s of [-1, 1]) f.ribbon([[x + s * 0.5, y + 0.4, z], [x + s * 0.12, y - 0.1, z + 0.1], [x - s * 0.1, y - 0.4, z]], '#ff5a3a', 0.1 * k, 0.25, { taper: 0.6 }); return; }
    if (kind === 'soul') { this.flash(x, y, z, color, 0.7 * k); for (let i = f.many(2.5); i-- > 0;) f.puff('soul', x + R(-0.2, 0.2), y, z, { vx: R(-0.8, 0.8), vy: R(1, 2), size: 0.27 * k, grow: 0.6, life: 0.55, color, alpha: 0.8, glow: 0.8 }); return; }
    if (kind === 'coin') { this.glint(x, y, z, color, 0.6 * k); this.sparks(x, y, z, '#ffd75e', 5, 3.5); return; }
    this.glint(x, y, z, color, (kind === 'glint' ? 0.65 : 0.5) * k); this.sparks(x, y, z, color, kind === 'steel' ? 5 : 3, 4.5);
    if (c?.b.armor >= 0.3) this.sparks(x, y, z, '#ffcf8a', 4, 6); // blades ring on armour
  }
  blast(e) {
    const t = e.tower, f = this.fx, s = styleOf(t), { x, z, r } = e, y = e.air ? 3 : 0.35, big = 1 + (t.level - 1) * 0.12, land = !e.air, k = s.hit;
    if (k === 'bomb' || k === 'sky' || k === 'fire2' || k === 'shell') {
      this.flash(x, y + 0.3, z, '#ffb060', r * 0.65, 0.12); this.flames(x, y, z, k === 'bomb' || k === 'shell' ? 7 : 10, r * 0.38 * big, s.c, r * 0.4); this.sparks(x, y + 0.2, z, '#ffc060', 12, 6.5); f.light(x, y + 1, z, '#ff8a3a', 35);
      f.after(0.07, () => this.smoke(x, y + 0.3, z, '#3d3733', k === 'bomb' || k === 'shell' ? 8 : 4, r * 0.36, 1.6)); if (land) { f.mark('scorch', x, z, r * 0.95, '#ff6a1a', 2.6, { glow: 0 }); f.mark('ring', x, z, r * 1.1, '#ffd0a0', 0.26, { from: 0.25 }); if (k === 'shell') { this.debris(x, 0.3, z, '#3a3638', 7, 0.13, 5, 6, { flat: 0.4 }); f.mark('crack', x, z, r, '#ff8a3a', 1.6, { glow: 0, from: 0.6 }); this.dust(x, z, r * 0.8, '#8f8a82'); } if (k === 'bomb') { this.debris(x, 0.3, z, '#5b4634', 9, 0.15, 4, 6); this.dust(x, z, r * 0.7); } }
      if (k === 'bomb' || k === 'sky') { if (land) f.mark('sigil', x, z, r * 0.95, '#ffdc98', 0.8, { alpha: 0.7 }); f.shaft(x, z, '#ffe2a8', 0.6 * big, 6, 0.35); } if (k === 'bomb' || k === 'shell') this.view.shake = Math.max(this.view.shake, 0.12);
    } else if (k === 'rock') { this.debris(x, y, z, '#5a2a26', 6, 0.16, 3.8, 5); this.debris(x, y, z, '#e0d4ba', 4, 0.09, 3, 6, { long: 2.2 }); this.flames(x, y, z, 7, r * 0.36 * big, '#ff7a22', r * 0.35); this.flash(x, y + 0.3, z, '#ff9a4a', r * 0.6, 0.12); if (land) { this.dust(x, z, r); f.mark('splat', x, z, r * 0.85, '#2a100e', 1.8, { glow: 0 }); } else this.smoke(x, y, z, '#a8906c', 5, 0.5); }
    else if (k === 'acid') { // glass breaks, acid splashes and boils
      this.flash(x, y + 0.2, z, '#c8ff4a', r * 0.7, 0.14); this.debris(x, y, z, '#d8f0dc', 7, 0.08, 3.4, 4, { flat: 0.2, long: 1.6 }); this.ringOf(8, x, z, 0.15, (a, b, q) => f.puff('drop', a, y + 0.2, b, { vx: Math.cos(q) * r * 1.9, vz: Math.sin(q) * r * 1.9, vy: R(2, 3.6), g: 11, size: 0.15 * big, life: 0.6, color: '#b8ff3a', glow: 0.6 })); for (let i = f.many(5); i-- > 0;) f.puff('smoke', x + R(-r, r) * 0.5, y + 0.1, z + R(-r, r) * 0.5, { vy: R(0.5, 1.2), size: r * 0.3, grow: 2, life: R(0.7, 1.1), color: '#9fc84a', alpha: 0.45 });
      if (land) { f.mark('splash', x, z, r * 0.95, t.path === 0 ? '#c8ff3a' : '#8fc42a', 2, { glow: 0.35, from: 0.4 }); f.mark('ring', x, z, r, '#e8ffb0', 0.25, { from: 0.25, alpha: 0.7 }); }
    } else if (k === 'brew') { // the philosopher's fire: a bubble of colour that bursts
      const c = s.c; this.flash(x, y + 0.5, z, '#fff0c0', r * 0.9, 0.16); f.shaft(x, z, c, 0.8 * big, 8, 0.45); this.flames(x, y, z, 9, r * 0.36 * big, c, r * 0.45); this.ringOf(10, x, z, 0.3, (a, b, q) => f.puff('drop', a, y + 0.3, b, { vx: Math.cos(q) * r * 1.7, vz: Math.sin(q) * r * 1.7, vy: R(3, 5), g: 10, size: 0.2, life: 0.8, color: pick([c, '#ff7ad0', '#5fffd0']), glow: 0.8 })); f.after(0.08, () => this.smoke(x, y + 0.4, z, '#6a5a4a', 6, r * 0.34, 1.5));
      if (land) { f.mark('sigil', x, z, r * 1.05, c, 1.1, { alpha: 0.8 }); f.mark('ring', x, z, r * 1.15, '#fff0c8', 0.3, { from: 0.2 }); f.mark('scorch', x, z, r * 0.9, c, 2.2, { glow: 0 }); } f.light(x, y + 1.2, z, c, 45); this.view.shake = Math.max(this.view.shake, 0.1);
    }
    else if (k === 'ice') { this.flash(x, y + 0.3, z, '#e0d4ec', r * 0.8); if (land) { f.mark('crack', x, z, r, '#b8a8c8', 1.5, { glow: 0.3 }); this.ringOf(9, x, z, r * 0.55, (a, b) => f.spike(a, b, R(0.5, 1.15), '#8f8a9c', R(0.7, 1), 0.45)); f.spike(x, z, 1.4, '#aaa4b8', 0.9, 0.1); } this.smoke(x, y, z, '#a89cb8', 6, 0.5, 1.4, { alpha: 0.35 }); this.debris(x, y, z, '#8f8a9c', 6, 0.1, 3, 4); }
    else if (k === 'hex') { this.flash(x, y + 0.2, z, '#ff4ab8', r * 0.7); if (land) f.mark('sigil', x, z, r * 1.05, t.path === 0 ? '#ff5ad0' : '#b060ff', 1.3); for (let i = f.many(5); i-- > 0;) f.puff('soul', x + R(-r, r) * 0.5, y, z + R(-r, r) * 0.5, { vy: R(1.2, 2.4), size: 0.28, grow: 0.6, life: 0.8, color: '#c08cff', alpha: 0.7, glow: 0.7 }); this.smoke(x, y, z, '#4a2a6a', 5, r * 0.34, 1); }
    else { f.shaft(x, z, '#c0ffd8', 0.6 * big, 9, 0.3); this.glint(x, y + 0.5, z, '#f0fff2', r * 1.1, 0.3); this.flash(x, y + 0.3, z, '#8ff0b8', r); this.ringOf(7, x, z, 0.3, (a, b, q) => f.puff('star', a, y + 0.3, b, { vx: Math.cos(q) * r * 1.8, vz: Math.sin(q) * r * 1.8, vy: 1.6, g: 4, size: 0.32, grow: 0.3, life: 0.6, color: '#c0ffd8', glow: 1 })); if (land) { f.mark('scorch', x, z, r * 0.8, '#5fd08a', 1.6, { glow: 0 }); f.mark('ring', x, z, r * 1.1, '#dcffe6', 0.32, { from: 0.2 }); } f.light(x, y + 1.5, z, '#a0ffc0', 45); }
  }
  // Called for each projectile every frame: trail and the light it carries.
  flight(s, o) {
    const st = o.style ??= styleOf(s.tower), f = this.fx, p = o.position, T = this.view.time, k = 1 + (s.tower.level - 1) * 0.15;
    if (!o.trail) o.trail = f.ribbon([], st.trail, st.w * k, 1e9, { trail: true, kind: st.tk || 0, glow: st.tk === 1 ? 0 : 1, alpha: st.tk === 1 ? 0.7 : 1 });
    const q = o.trail.pts, last = q.at(-1); if (st.lit === 'chain') { const m = this.muzzle(s.tower, 0.7); q.length = 0; for (let i = 0; i <= 5; i++) { const u = i / 5; q.push([m[0] + (p.x - m[0]) * u, m[1] + (p.y - m[1]) * u - Math.sin(u * Math.PI) * 0.18, m[2] + (p.z - m[2]) * u]); } } else if (!last || Math.hypot(last[0] - p.x, last[1] - p.y, last[2] - p.z) > 0.12) { q.push([p.x, p.y, p.z]); if (q.length > 14) q.shift(); }
    if (st.lit === 'flame') { f.now('glow', p.x, p.y, p.z, 0.7 * k, '#ff6a1a', 0.7); f.now('flame', p.x, p.y, p.z, 0.36 * k, '#ff9a3a', 1, 0.8, s.id * 0.37 % 1); if (Math.random() < 0.35 * f.density) this.flames(p.x, p.y, p.z, 1, 0.24, '#ff7a22', 0.08); }
    else if (st.lit === 'soul') { f.now('glow', p.x, p.y, p.z, 0.6 * k, st.c, 0.55); f.now('soul', p.x, p.y, p.z, 0.36 * k, st.c, 1, 0.6, s.id * 0.37 % 1); }
    else if (st.lit === 'star') { f.now('glow', p.x, p.y, p.z, 0.5 * k, st.c, 0.7); f.now('star', p.x, p.y, p.z, (s.tower.type === 'star' ? 0.85 : 0.42) * k, st.c, 1, 1, 0, T * 5); }
    else if (st.lit === 'glow') { f.now('glow', p.x, p.y, p.z, 0.75 * k, st.c, 0.8); f.now('glow', p.x, p.y, p.z, 0.3 * k, '#ffffff'); }
    else if (st.lit === 'ember') f.now('glow', p.x, p.y, p.z, 0.45, '#ff7a22', 0.7);
  }
  land(o) { if (o.trail) { o.trail.age = 0; o.trail.life = 0.24; } }
  towerIdle(t, v, dt) { // quiet life in the towers
    const f = this.fx, y = v.root.userData.muzzle * v.root.scale.y;
    if (this.rally > 0) { const k = Math.min(1, this.rally); f.mb.put(t.x, 0.14, t.z, 1.55 + Math.sin(this.view.time * 9 + t.id) * 0.06, colour('#ffcf6a'), 0.75 * k, 11, 0.4, 0.2, 1, 0); if (this.often(dt, 6)) { const a = R(TAU); f.puff('flame', t.x + Math.cos(a) * 0.95, 0.4, t.z + Math.sin(a) * 0.95, { vy: R(1.6, 2.6), size: 0.2, grow: 0.3, life: 0.7, color: '#ffc84a', glow: 1, tall: 1.6 }); } }
    const near = (size, up, o) => f.puff(o.kind || 'smoke', t.x + R(-size, size), y + up, t.z + R(-size, size), o);
    v.chill = Math.max(0, Math.min(1, (v.chill || 0) + dt * (t.numbT > 0 ? 3 : -1.5))); // a tower frozen by a boss
    if (v.chill > 0) { const l = v.coat ??= [MODE.frost, 0, 0]; l[1] = v.chill * 1.4; v.root.userData.look = l; f.mb.put(t.x, 0.127, t.z, 1.7, colour('#c4dcea'), 0.95 * v.chill, 20, 0.4, 0.3, 0.1); if (this.often(dt, 4)) near(R(-0.5, 0.5), 0, { vy: 0.15, size: 0.4, grow: 2, life: 1.3, color: '#dcebf4', alpha: 0.28 }); } else if (v.coat) { v.coat = null; v.root.userData.look = null; }
    if (t.type === 'furnace' && this.often(dt, 5)) near(0.2, 0.5, { vy: 1.1, vx: 0.3, size: 0.22, grow: 3, life: 1.6, color: '#4a4440', alpha: 0.5 });
    if (t.type === 'wisp' && this.often(dt, 1.6)) near(0.5, -0.3, { kind: 'soul', vy: 0.6, size: 0.17, grow: 0.7, life: 1.3, color: '#6aff8a', alpha: 0.7, glow: 0.8 });
    if (t.type === 'moonbow' && this.often(dt, 2)) near(0.4, 0.1, { vy: 0.5, size: 0.14, grow: 2, life: 1.4, color: '#7fd89a', alpha: 0.45 });
    if (t.type === 'volley' && this.often(dt, 5)) near(0.35, 0.5, { kind: 'flame', vy: 1.4, size: 0.3, grow: 0.4, life: 0.6, color: '#fff0d0', glow: 1, tall: 1.6 });
    if (t.type === 'banshee' && this.often(dt, 3)) near(0.2, 0.9, { kind: 'flame', vy: 1.3, size: 0.3, grow: 0.4, life: 0.6, color: '#a040ff', glow: 1, tall: 1.6 });
    if (t.type === 'reaper' && this.often(dt, 1.4)) near(0.7, -0.6, { kind: 'soul', vy: 0.5, size: 0.18, grow: 0.7, life: 1.4, color: '#6aff8a', alpha: 0.6, glow: 0.8 });
    if (t.type === 'crossbow' && this.often(dt, 0.9)) f.puff('smoke', t.x - 0.46, 2, t.z - 0.46, { vy: 0.9, size: 0.12, grow: 3, life: 1, color: '#c8c4c0', alpha: 0.4 });
    if (t.type === 'censer' && this.often(dt, 5)) near(0.3, -0.2, { vy: 0.35, vx: 0.2, size: 0.24, grow: 2.6, life: 1.6, color: '#a8c84a', alpha: 0.38 });
    if (t.type === 'vat' && this.often(dt, 2)) near(0.35, -0.1, { vy: 0.7, size: 0.14, grow: 1.6, life: 0.9, color: '#c8ff6a', alpha: 0.5, glow: 0.4 });
    if (t.type === 'crucible' && this.often(dt, 2)) near(0.2, 0.6, { vy: 0.8, size: 0.18, grow: 2.4, life: 1.2, color: '#c8a86a', alpha: 0.4 });
    if (t.type === 'still' && this.often(dt, 1.3)) { const a = 1.047 + Math.floor(R(3)) * 2.094, k = v.root.scale.y; f.bolt([t.x, 2.35 * k, t.z], [t.x + Math.sin(a) * 0.72 * k, 1.95 * k, t.z + Math.cos(a) * 0.72 * k], '#7dffe0', 0.04, 0.14, 0.25); }
    if (t.type === 'pipe' && this.often(dt, 3)) f.puff('smoke', t.x, 2 * v.root.scale.y, t.z - 0.62, { vy: 0.9, size: 0.16, grow: 3, life: 1.3, color: '#5a524c', alpha: 0.45 });
    if (t.type === 'hammer' && this.often(dt, 2)) f.puff('smoke', t.x + pick([-0.34, 0.34]), 2.85 * v.root.scale.y, t.z - 0.14, { vy: 0.9, size: 0.14, grow: 3, life: 1.1, color: '#dcdad6', alpha: 0.4 });
    if (t.type === 'smith' && this.often(dt, 2.4)) f.puff('star', t.x + R(-0.2, 0.2), 1.15 * v.root.scale.y, t.z + 0.66, { vx: R(-0.7, 0.7), vy: R(0.8, 1.8), g: 3, size: 0.12, grow: 0.3, life: 0.7, color: '#ffb04a', glow: 1 });
    if (t.level > 2 && this.often(dt, 2.2)) { const a = R(TAU); f.puff('star', t.x + Math.cos(a) * 0.95, 0.4, t.z + Math.sin(a) * 0.95, { vy: R(0.7, 1.3), size: 0.2, grow: 0.4, life: 1.4, color: CLANS[this.view.clan].color, glow: 1 }); }
  }
  core(dt) { // the clan's core at the end of the road: falling silver leaves, candle smoke, embers or a storm of souls
    const v = this.view, f = this.fx, [x, z] = v.gateAt, T = v.time, orbit = (n, r, y, h, speed, size, color) => { for (let i = 0; i < n; i++) { const a = T * speed + i * TAU / n; f.now('soul', x + 1.3 + Math.cos(a) * r, y + Math.sin(a * 2 + i) * h, z + Math.sin(a) * r, size, color, 0.9, 0.8, i / n); } };
    if (v.clan === 'elf') { orbit(4, 2.3, 2.7, 0.5, 0.6, 0.34, '#c8ffdc'); if (this.often(dt, 3)) f.puff('leaf', x + 0.8 + R(-2.6, 2.6), 5, z + R(-2.6, 2.6), { vx: R(-0.3, 0.3), vy: -1.1, size: 0.2, grow: 0.9, life: 3.6, color: pick(['#f4faf0', '#9fdcb2']), glow: 0.2, spin: R(-2, 2) }); }
    else if (v.clan === 'veil') { orbit(f.density > 0.7 ? 9 : 5, 2.7, 3.6, 1.5, 1.5, 0.5, '#3fbf6a'); if (this.often(dt, 3)) f.puff('smoke', x + 1.3 + R(-2, 2), 2.2, z + R(-2, 2), { vy: 1, size: 0.6, grow: 2, life: 1.6, color: '#1f4a34', alpha: 0.4 }); }
    else if (v.clan === 'ogre') { for (const s of [-1, 1]) if (this.often(dt, 5)) f.puff('flame', x - 0.05, 3.7, z + s * 0.75, { vy: 1.6, size: 0.45, grow: 0.4, life: 0.6, color: '#ff7a22', glow: 1, tall: 1.6 }); if (this.often(dt, 1.5)) f.puff('smoke', x + 0.6, 5.6, z + R(-1, 1), { vy: 1, size: 0.5, grow: 2.4, life: 1.8, color: '#3a302c', alpha: 0.4 }); }
    else if (v.clan === 'mage') { if (this.often(dt, 4)) f.puff('smoke', x + 2.9, 5.6, z + pick([-1.3, 1.3]), { vy: 1.1, size: 0.45, grow: 2.6, life: 2, color: pick(['#9fc84a', '#6fae8a']), alpha: 0.42 }); if (this.often(dt, 3)) { const s = pick([-1, 1]); f.puff('star', x + 0.7 + R(-0.5, 0.5), R(0.6, 1.2), z + s * 2.35 + R(-0.5, 0.5), { vy: 1.1, size: 0.18, grow: 0.6, life: 1.3, color: s > 0 ? '#ffd88a' : '#a8ffe4', glow: 1 }); } if (this.often(dt, 1.2)) f.bolt([x + 1.5, 5.9, z], [x + 0.7, 3.8, z + pick([-2.35, 2.35])], '#7dffe0', 0.07, 0.18, 0.4); }
    else if (v.clan === 'dwarf') { for (const s of [-1, 1]) { if (this.often(dt, 3)) f.puff('smoke', x + 0.9, 6.4, z + s * 2.55, { vy: 1.2, size: 0.5, grow: 2.6, life: 2, color: '#4a4440', alpha: 0.45 }); if (this.often(dt, 3)) f.puff('star', x + 0.9 + R(-0.2, 0.2), 6.3, z + s * 2.55, { vx: R(-0.5, 0.5), vy: R(1.4, 2.6), size: 0.15, grow: 0.3, life: 1.2, color: '#ff9a3a', glow: 1 }); } if (this.often(dt, 2)) f.puff('flame', x + 0.2, 0.3, z + R(-0.6, 0.6), { vx: -0.5, vy: 0.9, size: 0.3, grow: 0.5, life: 0.6, color: '#ff8a2a', glow: 0.9, tall: 1.3 }); }
    else if (this.often(dt, 1.5)) f.puff('smoke', x + 0.6, 7, z + pick([-1.95, 1.95]), { vy: 0.8, size: 0.4, grow: 2.6, life: 2, color: '#4a4650', alpha: 0.35 });
  }
  work(e, up) { // built, sold, improved or raised a level
    const { x, z } = e.tower, f = this.fx, c = CLANS[this.view.clan].color;
    if (!up) { this.dust(x, z, 1.3); return this.debris(x, 0.4, z, '#8a7354', 7, 0.11, 2.5, 4); }
    if (up === 1) { this.glint(x, 1.8, z, c, 0.8); return this.ringOf(6, x, z, 0.8, (a, b) => f.puff('star', a, 0.3, b, { vy: R(1.5, 2.6), size: 0.24, grow: 0.3, life: 0.7, color: c, glow: 1 })); }
    f.mark('sigil', x, z, 2, c, 1.4); f.shaft(x, z, c, 1.2, 8, 0.8); f.shaft(x, z, '#ffffff', 0.45, 8, 0.5); this.dust(x, z, 1.6); f.light(x, 2.5, z, c, 40);
    this.ringOf(14, x, z, 1, (a, b, q, i) => f.after(i * 0.03, () => f.puff('star', a, 0.2, b, { vy: R(2, 3.5), size: 0.32, grow: 0.3, life: 0.9, color: i % 2 ? c : '#fff6d8', glow: 1 })));
  }

  /* ---------- monsters ---------- */
  shrug(c, held) { // a slow or root breaks off a monster that resists it
    const f = this.fx, y = 0.5 * c.b.size, col = held === 'vine' ? '#5c8f3c' : held === 'goo' ? '#2a1c16' : '#d5f3ff';
    this.debris(c.x, y, c.z, col, 6, 0.08, 4, 3.5, { flat: held === 'vine' ? 0.2 : 0.6, long: 2 }); f.mark('ring', c.x, c.z, 0.95 * c.b.size, '#ffe2a8', 0.32, { from: 0.35, alpha: 0.9 }); this.glint(c.x, y + 0.3, c.z, '#fff0c8', 0.6);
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
  edge(c) { return c.burnT > 0 || kind(c) === 'imp' || kind(c) === 'azhgar' ? '#ff9a4a' : SPIRIT.has(kind(c)) ? '#9cf5e0' : DARK.has(kind(c)) ? '#c08cff' : '#ff9a4a'; }
  status(c, v, y, dt, step) {
    const f = this.fx, T = this.view.time, s = c.b.size, h = y + s * (v.wings ? 0.4 : v.float || v.arm ? 1.75 : 1.15), mid = y + s * 0.6, g = c.b.air ? null : 0.125;
    v.flash = Math.max(0, (v.flash || 0) - dt);
    const held = c.slowT > 0 && !c.b.resist, G = v.grip = Math.min(1, Math.max(0, (v.grip || 0) + ((held ? 1.02 : -0.02) - (v.grip || 0)) * (1 - Math.exp(-dt * (held ? 5 : 2.6))))), what = COAT[v.held] ?? -1, hit = v.flash > 0.52 && !f.calm, burning = c.burnT > 0 && !(G > 0.05 && TOXIC.has(c.burnBy?.type)); // what holds a monster spreads and lets go gradually
    if (G > 0.02 && !(c.stunT > 0) && !burning) { v.now = 'held'; const l = v.coat ??= [0, 0, 0]; l[0] = what < 0 ? MODE.frost : MODE.coat; l[1] = G; l[2] = Math.max(0, what) + (hit ? 0.5 : 0); v.root.userData.look = l; }
    else this.look(v, hit ? 'hit' : c.stunT > 0 ? 'stun' : c.burnT > 0 ? { moonbow: 'poison', thorn: 'poison', volley: 'holy', banshee: 'hell', vial: 'poison', censer: 'poison', vat: 'poison' }[c.burnBy?.type] || 'burn' : c.curseT > 0 || c.fearT > 0 ? 'curse' : null);
    const under = (kind, size, color, alpha, age = 0.4, glow = 1) => g && f.mb.put(c.x, g, c.z, size * s, colour(color), alpha, kind, age, c.id % 7 / 7, glow, 0);
    if (c.stunT > 0) for (let i = 0; i < 3; i++) { const a = T * 5 + i * TAU / 3; f.now('star', c.x + Math.cos(a) * 0.42 * s, h + 0.18 + Math.sin(a * 2) * 0.05, c.z + Math.sin(a) * 0.42 * s, 0.22 + s * 0.05, '#ffe98a', 1, 1, 0, a); }
    if (c.burnT > 0) { const [hot, ash] = BURN[c.burnBy?.type] || FLAME, toxic = TOXIC.has(c.burnBy?.type); under(8, 1.1, hot, 0.32); if (toxic) { if (this.often(dt, 5)) f.puff('smoke', c.x + R(-0.3, 0.3) * s, mid, c.z + R(-0.3, 0.3) * s, { vy: 0.9, size: 0.26 * s, grow: 1.9, life: 0.8, color: hot, alpha: 0.5 }); } else { if (this.often(dt, 9 + s * 4)) this.flames(c.x, mid - 0.15 * s, c.z, 1.4, 0.36 * s, hot, 0.28 * s); if (this.often(dt, 3)) f.puff('smoke', c.x, h, c.z, { vy: 1.2, size: 0.2 * s, grow: 2.4, life: 0.8, color: ash, alpha: 0.45 }); } }
    if (G > 0.02) {
      const grow = 0.55 + 0.45 * G, near = (q = 0.45) => [c.x + R(-q, q) * s, c.z + R(-q, q) * s];
      if (v.held === 'vine' || v.held === 'hand') {
        under(22, 1.45 * grow, v.held === 'vine' ? '#5a4629' : '#5f9a78', 0.95 * G, 0.4, 0); if (!c.b.air) this.coils(c, v, y, s, G);
        if (held && this.often(dt, 1.2)) { const [x, z] = near(); v.held === 'vine' ? f.puff('leaf', x, mid, z, { vy: 0.5, g: 1.3, vx: R(-0.4, 0.4), size: 0.1, grow: 0.8, life: 1, color: pick(['#7d9a45', '#5f7d34']), spin: 3 }) : f.puff('soul', x, y + 0.2 * s, z, { vy: 0.7, size: 0.13 * s, grow: 0.7, life: 0.9, color: '#8fe0ac', alpha: 0.5, glow: 0.5 }); }
      } else if (v.held === 'fume') { under(21, 1.2 * grow, '#5c6a20', 0.55 * G, 0.4, 0); if (held && this.often(dt, 5)) { const [x, z] = near(); f.puff('smoke', x, y + R(0.1, 0.5) * s, z, { vy: 0.3, size: 0.32 * s, grow: 2.2, life: 1.3, color: pick(['#8fb03a', '#6f8f3a']), alpha: 0.32 }); } }
      else if (v.held === 'goo') { under(21, 1.2 * grow, '#3d2f20', G, 0.4, 0); if (held && this.often(dt, 5)) { const [x, z] = near(0.3); f.puff('drop', x, y + R(0.3, 0.7) * s, z, { vy: -0.1, g: 5, size: 0.075 * s, grow: 0.8, life: 0.45, color: '#35261a' }); } }
      else { under(20, 1.35 * grow, '#c4dcea', 0.9 * G, 0.4, 0.12); if (held && this.often(dt, 3)) { const [x, z] = near(); f.puff('star', x, y + R(0.3, 1) * s, z, { vy: -0.35, vx: R(-0.15, 0.15), size: 0.07, grow: 0.6, life: 0.9, color: '#e4f4ff', alpha: 0.8, glow: 0.8 }); } if (held && this.often(dt, 1.8)) { const [x, z] = near(); f.puff('smoke', x, y + 0.12, z, { vy: 0.08, size: 0.34 * s, grow: 1.9, life: 1.4, color: '#dcebf4', alpha: 0.2 }); } }
    }
    if (c.stunT > 0 && this.often(dt, 7)) { const a = R(TAU); f.ribbon([[c.x + Math.cos(a) * 0.5 * s, y + 0.1, c.z + Math.sin(a) * 0.5 * s], [c.x + R(-0.2, 0.2), mid, c.z + R(-0.2, 0.2)], [c.x - Math.cos(a) * 0.4 * s, h, c.z - Math.sin(a) * 0.4 * s]], '#ffe98a', 0.05, 0.12, { jag: 0.18 }); }
    const low = c.hp / c.max; // wounds: badly hurt monsters trail smoke or spirit light; bosses rage from half health
    if (!c.b.boss && low < 0.35 && this.often(dt, 5)) f.puff(SPIRIT.has(kind(c)) ? 'soul' : 'smoke', c.x - c.dx * 0.3, mid, c.z - c.dz * 0.3, { vy: 0.6, size: 0.17 * s, grow: 2, life: 0.6, color: SPIRIT.has(kind(c)) ? '#a8f5e6' : '#4a2c28', alpha: 0.5 });
    if (c.b.boss && low < 0.5) {
      const e = this.edge(c);
      if (!v.rage) { v.rage = 1; this.view.shake = 0.45; this.dust(c.x, c.z, 0.9 * s); f.mark('crack', c.x, c.z, 1.3 * s, '#5a4028', 3, { glow: 0, from: 0.5 }); this.flash(c.x, mid, c.z, e, 1.1 * s, 0.3); this.sparks(c.x, mid, c.z, e, 22, 7); }
      if (this.often(dt, 8)) f.puff('star', c.x + R(-0.4, 0.4) * s, y + R(0.2, 0.9) * s, c.z + R(-0.4, 0.4) * s, { vy: R(1.5, 3), size: 0.17, grow: 0.3, life: 0.8, color: e, glow: 1 });
    }
    if (c.curseT > 0) { under(8, 1, '#b050e0', 0.3); f.mb.put(c.x, h + 0.12, c.z, 0.34 * s, colour('#d878ff'), 0.6, 3, 0.4, c.id % 7 / 7, 1, T * 1.4); if (this.often(dt, 2.5)) f.puff('soul', c.x + R(-0.3, 0.3) * s, mid, c.z, { vy: 1.3, size: 0.18, grow: 0.6, life: 0.7, color: '#c878ff', alpha: 0.8, glow: 0.7 }); }
    if (c.fearT > 0 && this.often(dt, 9)) f.puff('soul', c.x, h, c.z, { vx: -c.dx, vz: -c.dz, vy: 1, size: 0.32, grow: 1.3, life: 0.6, color: '#a070ff', alpha: 0.7, glow: 0.5 });
    if (c.b.regen && c.hp < c.max && c.burnT <= 0 && this.often(dt, 3)) f.puff('star', c.x + R(-0.4, 0.4) * s, mid, c.z + R(-0.4, 0.4) * s, { vy: 1.1, size: 0.2, grow: 0.4, life: 0.8, color: '#8fff9a', glow: 1 });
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
    if ((t === 'runner' || t === 'courier' || t === 'ram' || c.haste > 1) && c.stunT <= 0 && this.often(dt, t === 'runner' ? 16 : 9)) { // speed lines
      const o = R(-0.32, 0.32) * s, L = (t === 'runner' ? 1.9 : 1.3) * s, x = c.x - c.dz * o - c.dx * 0.3, z = c.z + c.dx * o - c.dz * 0.3, q = y + R(0.25, 0.95) * s; f.ribbon([[x, q, z], [x - c.dx * L * 0.5, q, z - c.dz * L * 0.5], [x - c.dx * L, q + 0.05, z - c.dz * L]], t === 'ram' ? '#bfe6ff' : '#ff9a4a', 0.05 * s, 0.2, { taper: 1, alpha: 0.8 });
    }
    if (t === 'runner') rise('flame', 5, { vx: -c.dx, vz: -c.dz, vy: 0.5, size: 0.17, grow: 0.4, life: 0.4, color: '#ff8a2a', glow: 0.9 }, 0.2);
    else if (t === 'ghost') rise('smoke', 5, { vx: -c.dx, vz: -c.dz, size: 0.24, grow: 1.8, color: '#a8dcea', alpha: 0.3, glow: 0.4 }, 0.15);
    else if (t === 'lantern') rise('soul', 3, { size: 0.2, grow: 0.7, color: '#c9a6ff', alpha: 0.7, glow: 0.8 }, 0.2);
    else if (t === 'moonling') rise('star', 3, { size: 0.17, grow: 0.3, color: '#bfe0ff', glow: 1 }, 0.3);
    else if (t === 'sprite' || t === 'treant') rise('leaf', t === 'treant' ? 2 : 0.8, { vy: 0.1, g: 0.6, size: 0.14, grow: 1, life: 1.2, color: '#7da84a', spin: 3 }, 0.4);
    else if (t === 'acolyte') rise('smoke', 2, { size: 0.2, grow: 2, color: '#4a3466', alpha: 0.4 });
    else if (t === 'bogshaman') rise('soul', 2, { size: 0.18, grow: 0.7, color: '#9be07a', alpha: 0.7, glow: 0.6 }, 0.4);
    else if ((t === 'cart' || t === 'boulder') && c.stunT <= 0) rise('smoke', 4, { vx: -c.dx, vz: -c.dz, vy: 0.3, size: 0.2, grow: 2, color: '#a89070', alpha: 0.35 }, 0.4);
    else if (t === 'imp') rise('flame', 6, { size: 0.17, grow: 0.5, color: '#ff8a2a', glow: 0.9 }, 0.2);
    else if (t === 'stag') rise('smoke', 3, { size: 0.2, grow: 2, color: '#7fae4a', alpha: 0.3 });
    else if (t === 'outcast') rise('star', 1.6, { size: 0.15, grow: 0.3, color: '#ff7ab0', glow: 1 });
    else if (t === 'scorpion' || t === 'skitter') rise('drop', t === 'skitter' ? 5 : 1.5, { vy: 0, g: 7, size: 0.09, color: '#b8ff4a', glow: 0.5 }, 0.3);
    else if (t === 'vorrakh') { rise('soul', 7, { size: 0.42, grow: 0.7, color: '#9cf5e0', alpha: 0.75, glow: 0.7 }, 0.6); rise('smoke', 6, { vy: 0.2, size: 0.6, grow: 2, color: '#1a1c2a', alpha: 0.5 }, 0.5); }
    else if (t === 'ithrune' || t === 'wyrm') { rise('drop', 9, { vy: 1.5, g: 8, size: 0.13, color: '#a8e8f0', glow: 0.4 }, 0.4); }
    else if (t === 'azhgar') { f.now('glow', c.x, mid, c.z, 1.7 * s * 0.6, '#ff5a1a', 0.35); rise('flame', 14, { size: 0.4, grow: 0.5, color: '#ff7a22', glow: 0.9 }, 0.45); rise('star', 7, { vy: 2, size: 0.14, grow: 0.3, color: '#ffb04a', glow: 1 }, 0.6); }
    else if (t === 'aldous') { rise('smoke', 7, { vy: 0.3, size: 0.4, grow: 2, color: '#1c1218', alpha: 0.5 }, 0.35); rise('star', 3, { size: 0.16, grow: 0.3, color: '#ff4a4a', glow: 1 }); }
    else if (t === 'gorrund' || t === 'grull') { if (Math.sin(this.view.time * 1.7 + c.id) > 0.93) rise('smoke', 18, { vx: c.dx * 1.6, vz: c.dz * 1.6, size: 0.18, grow: 2.6, color: '#d8d4cc', alpha: 0.4 }, 0.1); }
    else if (t === 'slime') rise('drop', 3, { vy: 0.6, g: 5, size: 0.1, color: '#b8ff3a', glow: 0.5 }, 0.4);
    else if (t === 'moth') rise('star', 3, { vy: -0.5, size: 0.13, grow: 0.4, color: '#d8ff8a', glow: 0.9 }, 0.3);
    else if (t === 'adept') rise('smoke', 2.5, { size: 0.2, grow: 2, color: '#8a5ab0', alpha: 0.38 }, 0.3);
    else if (t === 'golem') rise('smoke', 3, { vx: -c.dx * 0.6, vz: -c.dz * 0.6, vy: 1.2, size: 0.14, grow: 2.6, color: '#e4e2de', alpha: 0.4 }, 0.15);
    else if (t === 'ornithopter') rise('smoke', 5, { vx: -c.dx * 1.4, vz: -c.dz * 1.4, vy: 0.4, size: 0.15, grow: 2.4, color: '#5a524c', alpha: 0.4 }, 0.1);
    else if (t === 'minecart') { rise('star', 4, { vy: 1.6, size: 0.13, grow: 0.3, color: '#ffb04a', glow: 1 }, 0.3); if (c.stunT <= 0) rise('smoke', 3, { vx: -c.dx, vz: -c.dz, vy: 0.4, size: 0.2, grow: 2, color: '#5a524c', alpha: 0.35 }, 0.3); }
    else if (t === 'azoth') { rise('smoke', 5, { vy: 0.3, size: 0.36, grow: 2, color: '#6f8f3a', alpha: 0.42 }, 0.4); rise('star', 4, { size: 0.17, grow: 0.3, color: '#c8ff4a', glow: 1 }); }
    else if (t === 'greymaw') rise('smoke', 3, { vy: 0.2, size: 0.3, grow: 2, color: '#6a625c', alpha: 0.4 });
  }
  spawn(e) {
    const c = e.creep, f = this.fx; if (c.d > 1) { this.smoke(c.x, 0.4, c.z, '#5a4a66', 2, 0.25); return; }
    if (c.b.boss) { this.view.shake = 0.5; f.mark('ring', c.x, c.z, 5, '#ff6a45', 0.7, { from: 0.1 }); f.mark('crack', c.x + 1, c.z, 3, '#ff6a2a', 3, { glow: 0, from: 0.5 }); this.dust(c.x, c.z, 2.6); this.smoke(c.x, 0.8, c.z, '#241a22', 14, 1.1, 2.4); f.light(c.x, 2, c.z, '#ff4a2a', 60); }
    else this.smoke(c.x, y0(c), c.z, c.haste > 1 ? '#5a1f1c' : '#2c2430', 3, 0.42, 0.9);
    if (c.haste > 1) this.flames(c.x, 0.2, c.z, 3, 0.4, '#ff4a2a', 0.3);
  }
  call(e) { // a boss roars and its helpers' caves light up
    const c = e.creep, f = this.fx, y = c.b.size * 0.8; this.view.shake = 0.35;
    for (let i = 0; i < 3; i++) f.after(i * 0.13, () => f.mark('wave', c.x, c.z, 3 + i * 1.4, '#ff6a45', 0.7, { from: 0.15, y: 0.4 + i * 0.2, alpha: 0.4 })); this.flash(c.x, y, c.z, '#ff7a4a', 2.6, 0.3); this.sparks(c.x, y, c.z, '#ff8a5a', 16, 7);
    for (const { pts: [q] } of this.view.map.paths) { f.mark('sigil', q[0] + 0.8, q[1], 2.3, '#ff4a35', 5.5); f.shaft(q[0] + 0.8, q[1], '#ff5a3a', 1.2, 9, 1); this.smoke(q[0] + 0.6, 0.5, q[1], '#3a1a1c', 8, 0.9, 1.5); }
  }
  turn(e) { // a boss changes the fight: it stops the eye for a moment, then the ground and the air around it answer
    const c = e.creep, f = this.fx, s = c.b.size, { x, z } = c, mid = 0.6 * s; this.view.shake = 0.8; this.dust(x, z, 1.1 * s); f.mark('crack', x, z, 1.7 * s, '#5a4028', 5, { glow: 0, from: 0.4 });
    if (e.kind === 'shield') { this.flash(x, mid, z, '#bcd8ff', 1.4 * s, 0.35); this.sparks(x, mid, z, '#d8e8ff', 24, 6); }
    if (e.kind === 'numb') { const r = c.b.turn.reach; for (const q of [0.3, 0.55, 0.8, 1]) f.after(q * 0.4, () => this.ringOf(6 + q * 12, x, z, r * q, (a, b, o) => { f.puff('smoke', a, 0.4, b, { vx: Math.cos(o) * 2, vz: Math.sin(o) * 2, vy: 0.2, drag: 1.4, size: 0.9, grow: 2.2, life: 1.6, color: '#dcecf4', alpha: 0.35 }); if (R() < 0.5) f.spike(a, b, R(0.4, 0.9), '#a8c8d8', R(0.9, 1.6), 0.45); })); f.mark('rime', x, z, r * 1.15, '#c4dcea', 5.5, { glow: 0.1, from: 0.3 }); this.flash(x, mid, z, '#d8f4ff', 1.6 * s, 0.3); }
    if (e.kind === 'mend') { f.mark('mire', x, z, 2 * s, '#2c5a5c', c.b.turn.time, { glow: 0, from: 0.4 }); this.ringOf(16, x, z, 0.8 * s, (a, b) => f.puff('drop', a, 0.2, b, { vy: R(3, 5), g: 7, size: 0.16, life: 1.1, color: '#a8f0e4', glow: 0.5 })); }
    if (e.kind === 'charge') { this.debris(x, 0.3, z, '#7a6450', 16, 0.18, 4.5, 7); this.flash(x, mid, z, '#ff5a2a', 1.3 * s, 0.25); this.sparks(x, mid, z, '#ff7a3a', 20, 7); }
    if (e.kind === 'horde') { this.call(e); this.flames(x, 0.2, z, 14, 0.6 * s, '#ff7a22', 0.8 * s); f.mark('scorch', x, z, 1.5 * s, '#ff6a1a', 5, { glow: 0 }); }
  }
  shatter(e) { const c = e.creep, s = c.b.size, y = 0.7 * s; this.view.shake = 0.6; this.debris(c.x, y, c.z, '#cfe2ff', 26, 0.13 * s, 5, 7, { flat: 0.2, long: 1.7 }); this.sparks(c.x, y, c.z, '#ffffff', 26, 8); this.flash(c.x, y, c.z, '#e4f0ff', 1.7 * s, 0.25); }
  die(e, v) {
    const c = e.creep, f = this.fx, s = c.b.size, y = y0(c), edge = this.edge(c), hot = c.burnT > 0;
    if (v) { this.view.creeps.delete(c.id); this.dead.push({ v, t: 0, life: c.b.boss ? 2.6 : v.pose && !c.b.air ? 1.25 : 0.7, c, edge, side: R() < 0.5 ? -1 : 1, air: c.b.air, y: v.root.position.y, ry: v.root.rotation.y, lean: v.root.rotation.x }); }
    if (c.b.boss) return this.fall(c, s, edge);
    if (SPIRIT.has(kind(c))) for (let i = f.many(3); i-- > 0;) f.puff('soul', c.x + R(-0.2, 0.2), y, c.z, { vy: R(1.4, 2.6), vx: R(-0.5, 0.5), size: 0.32 * s, grow: 0.6, life: 0.9, color: '#a8f5e6', alpha: 0.8, glow: 0.7 });
    if (c.slowT > 0 && !hot && (v?.held || 'ice') === 'ice') { this.debris(c.x, y, c.z, '#cdefff', 7, 0.11 * s, 2.6, 4); this.flash(c.x, y, c.z, '#c8efff', 0.7 * s); return; } // frozen foes shatter
    if (hot) { this.flames(c.x, y - 0.2, c.z, 5, 0.42 * s); f.mark('scorch', c.x, c.z, 0.7 * s, '#ff6a1a', 1.6, { glow: 0 }); }
    // what is left behind depends on what it was made of
    if (BUG.has(kind(c))) { if (!c.b.air) f.mark('splash', c.x, c.z, 0.75 * s, kind(c) === 'scorpion' ? '#7fa82a' : '#6a8f2a', 2.6, { glow: 0.1, from: 0.4 }); this.ringOf(5, c.x, c.z, 0.1, (a, b, q) => f.puff('drop', a, y, b, { vx: Math.cos(q) * 2.2, vz: Math.sin(q) * 2.2, vy: R(2, 3.6), g: 11, size: 0.11 * s, life: 0.6, color: '#a4d63a', glow: 0.3 })); }
    if (PLATE.has(kind(c))) this.debris(c.x, y, c.z, '#8a8f96', 6, 0.13 * s, 3, 5, { flat: 0.25 });
    if (BIRD.has(kind(c))) for (let i = f.many(8); i-- > 0;) f.puff('leaf', c.x + R(-0.4, 0.4), y, c.z + R(-0.4, 0.4), { vx: R(-1.6, 1.6), vz: R(-1.6, 1.6), vy: R(0, 1.6), g: 2.2, drag: 1.6, size: 0.13, grow: 1, life: R(0.9, 1.5), color: kind(c) === 'bat' ? '#5a3f4d' : '#30323f', spin: R(-5, 5) });
    const k = kind(c); if (WOODEN.has(k)) this.debris(c.x, y, c.z, '#6b4a2f', 7, 0.13 * s, 3, 5, { flat: 0.3, long: 2.4 }); if (STONY.has(k)) this.debris(c.x, y, c.z, '#7a746a', 9, 0.17 * s, 3, 5); if (BONY.has(k)) this.debris(c.x, y, c.z, '#d3c7a4', 7, 0.1 * s, 3, 5, { flat: 0.6, long: 2.2 });
    if (LEAFY.has(k)) for (let i = f.many(9); i-- > 0;) f.puff('leaf', c.x + R(-0.4, 0.4), y + R(0, 0.6), c.z + R(-0.4, 0.4), { vx: R(-1.4, 1.4), vz: R(-1.4, 1.4), vy: R(0.4, 2), g: 2.2, drag: 1.4, size: 0.16, grow: 1, life: R(0.9, 1.5), color: i % 2 ? '#7da84a' : '#4f7a34', spin: R(-5, 5) });
    if (BEAST.has(k)) this.debris(c.x, y, c.z, kind(c) === 'runner' ? '#d8562a' : '#7b6a5d', 5, 0.07 * s, 2.4, 3.5, { flat: 0.3, long: 2 });
    this.sparks(c.x, y, c.z, edge, 6, 3.4); this.smoke(c.x, y - 0.2, c.z, DARK.has(kind(c)) ? '#3a2c48' : '#8a7a68', 3, 0.3 * s, 1);
  }
  fall(c, s, edge) { // a boss dies in stages
    const f = this.fx, { x, z } = c; this.view.shake = 0.7; this.flash(x, s * 0.7, z, '#ffffff', s * 1.3, 0.16); f.light(x, 3, z, edge, 80);
    for (let i = 0; i < 5; i++) f.after(0.15 + i * 0.2, () => { const a = R(TAU), q = [x + Math.cos(a) * 0.5 * s, R(0.4, 1.2) * s, z + Math.sin(a) * 0.5 * s]; this.flash(...q, edge, s * 0.6); this.sparks(...q, edge, 12, 6); this.flames(...q, 3, 0.3 * s, edge === '#ff9a4a' ? '#ff7a22' : edge); });
    f.after(1.25, () => { this.view.shake = 0.9; f.shaft(x, z, edge, s * 0.55, 16, 1); f.shaft(x, z, '#ffffff', s * 0.16, 16, 0.6); f.mark('ring', x, z, s * 2.6, '#ffe6c0', 0.6, { from: 0.1 }); f.mark('crack', x, z, s * 1.8, edge, 4, { glow: 0, from: 0.5 }); this.dust(x, z, s * 1.4); this.debris(x, 1, z, '#6b5a50', 18, 0.2, 5, 8); this.sparks(x, 1, z, '#ffcf5a', 40, 9); f.light(x, 3, z, edge, 120); });
  }
  // Clan powers. Each builds up, lands and leaves something behind; the rules apply at once, so the first hits land within a blink.
  power(e) {
    const f = this.fx, v = this.view, list = [...v.creeps.values()], roads = v.map.paths, calm = f.calm;
    const along = (step, fn) => roads.forEach(p => { let gone = 0; for (let i = 1; i < p.pts.length; i++) { const [a, b] = [p.pts[i - 1], p.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = (step - gone % step) % step; d < L; d += step) fn(a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, (gone + d) / p.total, (b[0] - a[0]) / L, (b[1] - a[1]) / L); gone += L; } });
    if (e.clan === 'elf') { // a moon opens over the field, then arrows of light sweep the road
      f.mark('moon', 0, 0, 12, '#6fb0f0', 2.6, { from: 0.5, rot: 0.4, alpha: 0.35, y: 0.3 });
      const arrow = (x, y, z, big) => { const a = [x - 4 + R(-0.5, 0.5), 17, z - 3], b = [x, y, z], n = [x - 1.1, y + 4.6, z - 0.8]; f.ribbon([a, n, b], '#8fc4ff', 0.2 * big, 0.34, { alpha: 0.7 }); f.ribbon([n, b], '#ffffff', 0.07 * big, 0.26); this.glint(x, y, z, '#e8f6ff', 0.9 * big); };
      list.forEach((c, n) => { const { x, y, z } = c.root.position; for (let i = 0; i < 3; i++) f.after(i * 0.11 + R(0.06), () => { arrow(x + R(-0.4, 0.4), y + 0.4, z + R(-0.4, 0.4), 1.25); if (n < 25 && y < 2) { f.mark('ring', x, z, 1, '#bfe0ff', 0.4, { from: 0.2 }); f.shaft(x, z, '#a8d4ff', 0.35, 5, 0.45); } }); });
      along(calm ? 5 : 2.2, (x, z, k) => f.after(0.15 + k * 0.9 + R(0.08), () => { arrow(x + R(-0.7, 0.7), 0.1, z + R(-0.7, 0.7), 0.8); f.puff('star', x, 0.3, z, { vy: R(0.5, 1.2), size: 0.22, grow: 0.3, life: 1.3, color: '#cfe8ff', glow: 1 }); }));
    }
    if (e.clan === 'human') { // horns at the gate: a wave of gold runs over the board and every tower takes fire
      this.rally = 9; const [gx, gz] = v.gateAt; f.shaft(gx, gz, '#ffd98a', 2, 14, 1.3); f.light(gx, 3, gz, '#ffcf6a', 90);
      for (let i = 0; i < 3; i++) f.after(i * 0.15, () => f.mark('ring', gx, gz, 26 - i * 5, '#e0a040', 1.1, { from: 0.05, alpha: 0.3, y: 0.3 + i * 0.1 }));
      for (const t of v.towers.values()) { const p = t.root.position, far = Math.hypot(p.x - gx, p.z - gz) * 0.018; f.after(far, () => { f.mark('sun', p.x, p.z, 2.5, '#ffd06a', 1.5, { from: 0.3 }); f.shaft(p.x, p.z, '#ffc84a', 1, 8, 0.9); f.shaft(p.x, p.z, '#ffffff', 0.3, 8, 0.45); this.ringOf(8, p.x, p.z, 0.8, (a, b) => f.puff('star', a, 0.3, b, { vy: R(2, 4), size: 0.32, grow: 0.3, life: 1, color: '#ffe6a8', glow: 1 })); }); }
    }
    if (e.clan === 'ogre') { // the road splits from the gate back to the cave, with an aftershock
      v.shake = 1; f.after(0.75, () => { v.shake = Math.max(v.shake, 0.6); });
      along(calm ? 4.5 : 2.4, (x, z, k, dx, dz) => f.after((1 - k) * 0.55, () => { f.mark('crack', x, z, 2.1, '#ff8a3a', 2.8, { glow: 0, from: 0.6 }); for (const s of [-1, 1]) f.spike(x - dz * s * R(0.7, 1.2), z + dx * s * R(0.7, 1.2), R(0.8, 1.7), pick(['#6e5a48', '#5a4a40', '#7d6a56']), R(0.7, 1.1), 0.55); this.debris(x, 0.3, z, '#6b5644', 2.5, 0.17, 3, 9); if (R() < 0.6) this.smoke(x, 0.3, z, '#a08a6c', 2, 0.7, 1.4); if (R() < 0.35) this.flames(x, 0.15, z, 2, 0.5, '#ff7a22', 0.3); }));
      list.forEach(c => { const { x, y, z } = c.root.position; if (y > 2) return; this.dust(x, z, 1.2); this.debris(x, 0.2, z, '#8a7354', 6, 0.17, 2.6, 8); f.mark('ring', x, z, 1.5, '#ffb060', 0.4, { from: 0.2 }); });
    }
    if (e.clan === 'mage') { // green clouds gather over the road and burst into acid rain
      f.mark('sigil', 0, 0, 11.5, '#8fc42a', 2.4, { from: 0.4, alpha: 0.4, y: 0.3 }); const drop = (x, y, z, w) => { f.ribbon([[x - 0.5, y + 7, z - 0.3], [x, y, z]], '#c8ff4a', 0.09 * w, 0.24, { alpha: 0.85 }); };
      along(calm ? 5 : 2.4, (x, z, k) => { f.after(k * 0.25, () => f.puff('smoke', x + R(-0.8, 0.8), 6.6, z + R(-0.8, 0.8), { vy: 0.15, size: 1.5, grow: 1.7, life: 2, color: pick(['#5f7a2a', '#7f9a3a', '#4a6a4a']), alpha: 0.5, spin: R(-0.4, 0.4) })); for (let i = 0; i < (calm ? 1 : 3); i++) f.after(0.3 + k * 0.4 + i * 0.22 + R(0.1), () => { const u = x + R(-0.9, 0.9), w = z + R(-0.9, 0.9); drop(u, 0.1, w, 1); if (i === 0) f.mark('ripple', u, w, 0.6, '#c8ff4a', 0.6, { from: 0.3, glow: 0.6, alpha: 0.7 }); }); if (R() < 0.5) f.after(0.6 + k * 0.4, () => { f.mark('splash', x + R(-0.5, 0.5), z + R(-0.5, 0.5), R(0.7, 1.2), '#8fc42a', 3, { glow: 0.3, from: 0.3 }); f.puff('smoke', x, 0.3, z, { vy: 0.7, size: 0.6, grow: 2, life: 1.3, color: '#9fc84a', alpha: 0.4 }); }); });
      list.forEach((c, n) => { c.held = 'fume'; c.heldAt = v.time + 5; const { x, y, z } = c.root.position; for (let i = 0; i < 2; i++) f.after(0.1 + i * 0.15, () => drop(x + R(-0.3, 0.3), y + 0.5, z, 1.7)); if (n < 30) f.after(0.2, () => { this.flash(x, y + 0.6, z, '#c8ff4a', 0.7); this.ringOf(5, x, z, 0.1, (a, b, q) => f.puff('drop', a, y + 0.7, b, { vx: Math.cos(q) * 1.8, vz: Math.sin(q) * 1.8, vy: 2.6, g: 10, size: 0.13, life: 0.6, color: '#b8ff3a', glow: 0.6 })); }); });
    }
    if (e.clan === 'dwarf') { // the guns in the mountain open fire
      const [gx, gz] = v.gateAt; v.shake = 0.6; f.after(0.35, () => { v.shake = Math.max(v.shake, 0.9); }); for (let i = 0; i < 4; i++) f.after(i * 0.08, () => { const s = i % 2 ? 1 : -1; this.flash(gx + 0.9, 6.4, gz + s * 2.55, '#ffb45a', 2, 0.16); this.flames(gx + 0.9, 6.5, gz + s * 2.55, 4, 0.8, '#ff8a2a', 0.2); this.smoke(gx + 0.9, 6.8, gz + s * 2.55, '#4a4440', 4, 0.9, 1.6); });
      const shell = (x, y, z, big, wait) => f.after(wait, () => { f.ribbon([[x + 3.5, y + 13, z - 2], [x + 1, y + 5, z - 0.6], [x, y, z]], '#ff9a3a', 0.3 * big, 0.26, { alpha: 0.9 }); f.ribbon([[x + 1.4, y + 6.5, z - 0.8], [x, y, z]], '#fff0c0', 0.1 * big, 0.2); f.after(0.1, () => { this.flash(x, y + 0.4, z, '#ffc060', 1.5 * big, 0.14); this.flames(x, y + 0.1, z, 4, 0.6 * big, '#ff7a22', 0.4); this.sparks(x, y + 0.3, z, '#ffc060', 5, 6); if (y < 2) { f.mark('scorch', x, z, 1.2 * big, '#ff6a1a', 2.4, { glow: 0 }); f.mark('ring', x, z, 1.5 * big, '#ffd8a0', 0.3, { from: 0.2 }); this.debris(x, 0.3, z, '#6a645e', 4, 0.17, 3.4, 7); } if (R() < 0.6) this.smoke(x, y + 0.4, z, '#4a4440', 2, 0.7, 1.3); }); });
      list.forEach((c, n) => { const { x, y, z } = c.root.position; shell(x, y + 0.3, z, 1, n * 0.012); }); along(calm ? 7 : 4, (x, z, k) => shell(x + R(-1, 1), 0.1, z + R(-1, 1), 0.85, 0.1 + (1 - k) * 0.7));
    }
    if (e.clan === 'veil') { // a great shade rises over the field and the souls of the road run for the cave
      const top = [0, 5.5, -2]; f.mark('moon', 0, 0, 11, '#9a4aff', 2.4, { from: 0.4, alpha: 0.55, y: 0.3 });
      f.puff('shade', ...top, { vy: 0.8, size: 4.2, grow: 1.5, life: 1.9, color: '#8a5ae0', alpha: 0.85, glow: 0.35 }); for (const s of [-1, 1]) f.after(0.2, () => f.puff('shade', 11 * s, 3.6, 1, { vy: 0.7, vx: -s, size: 2.1, grow: 1.4, life: 1.5, color: '#7a4ad0', alpha: 0.75, glow: 0.35 }));
      for (let i = 0; i < 3; i++) f.after(0.2 + i * 0.16, () => f.mark('wave', 0, 0, 15 + i * 5, '#a860ff', 1, { from: 0.1, alpha: 0.26, y: 0.35 + i * 0.1 }));
      along(calm ? 6 : 3, (x, z, k, dx, dz) => f.after(0.1 + k * 0.5, () => { f.puff('soul', x + R(-0.6, 0.6), R(0.4, 1.3), z + R(-0.6, 0.6), { vx: -dx * 6, vz: -dz * 6, vy: 0.4, size: 0.42, grow: 0.7, life: 1.1, color: '#c08cff', alpha: 0.9, glow: 0.7 }); this.smoke(x, 0.2, z, '#3a2458', 1, 0.9, 0.8, { alpha: 0.35 }); }));
      list.forEach(c => { const { x, y, z } = c.root.position; if (y < 2) f.mark('sigil', x, z, 1.4, '#c06bff', 1.6); f.puff('shade', x, y + 1.6, z, { vy: 1.2, size: 0.75, grow: 1.5, life: 0.9, color: '#b080ff', alpha: 0.85, glow: 0.5 }); });
    }
  }
  loot(e) { const f = this.fx; f.shaft(e.x, e.z, '#ffd75e', 0.9, 11, 1.6); f.mark('sigil', e.x, e.z, 2.2, '#ffd75e', 2); this.ringOf(10, e.x, e.z, 0.7, (a, b) => f.puff('star', a, 0.4, b, { vy: R(1.5, 3.5), size: 0.34, grow: 0.3, life: 1.2, color: '#ffe9a8', glow: 1 })); }
  leak(at) { const f = this.fx, [x, z] = at; this.view.shake = Math.max(this.view.shake, 0.35); this.flash(x, 1.5, z, '#ff5a45', 2.6, 0.25); f.mark('ring', x, z, 3.4, '#ff5a45', 0.5, { from: 0.15 }); this.debris(x, 2, z, '#a59e8e', 9, 0.2, 3.5, 4); this.sparks(x, 1.5, z, '#ff7a55', 14, 6); this.smoke(x, 1, z, '#8f897b', 6, 0.7); }
  event(e, v) {
    switch (e.t) {
      case 'fire': return this.fire(e); case 'pierce': return this.pierce(e); case 'beam': return this.chain(e); case 'burst': return this.blast(e); case 'hit': return this.hit(e);
      case 'spawn': return this.spawn(e); case 'die': return this.die(e, this.view.creeps.get(e.creep.id)); case 'summon': return this.call(e); case 'turn': return this.turn(e); case 'shatter': return this.shatter(e); case 'power': return this.power(e); case 'loot': return this.loot(e); case 'leak': return this.leak(this.view.gateAt);
      case 'build': case 'sell': return this.work(e, 0); case 'enhance': return this.work(e, 1); case 'level': return this.work(e, 2);
      case 'crit': return void (this.budget-- > 0 && this.glint(e.x, e.air ? 3.2 : 1.1, e.z, '#fff0b0', 1.1));
      case 'push': return this.smoke(e.creep.x, y0(e.creep), e.creep.z, '#bfeee4', 2, 0.35, 1.5, { glow: 0.4, alpha: 0.4 });
      case 'execute': { const c = e.creep, y = y0(c); this.flash(c.x, y, c.z, '#ff2a48', 1.2); for (const s of [-1, 1]) this.fx.ribbon([[c.x - 0.9 * s, y + 0.9, c.z], [c.x + 0.9 * s, y - 0.6, c.z]], '#ff3a55', 0.2, 0.3); }
    }
  }
  update(dt, camera) {
    this.budget = Math.ceil(12 * this.fx.density); this.rally = Math.max(0, (this.rally || 0) - dt);
    this.dead = this.dead.filter(d => {
      d.t += dt; const k = d.t / d.life, r = d.v.root; if (k >= 1) { r.removeFromParent(); return false; }
      const gone = d.v.pose ? Math.max(0, (k - 0.42) / 0.58) : k; r.userData.look = [MODE.die, k < 0.06 ? 0 : 0.1 + gone * 0.82, EDGE[d.edge]]; if (gone > 0.35 && !d.dim) { d.dim = true; r.traverse(m => { m.castShadow = false; if (m.isMesh && m.material.type === 'MeshBasicMaterial') m.visible = false; }); }
      this.view.drop(d, dt, k); return true;
    });
    this.fx.update(dt, camera);
  }
}
const y0 = c => c.b.air ? 3 : 0.6 * c.b.size;
const shades = {}; const colour = c => shades[c] ??= (n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2))(parseInt(c.slice(1), 16));
