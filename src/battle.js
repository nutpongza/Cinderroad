// What every weapon and monster looks like in action. Listens to events from the rules and plays effects from fx.js.
import { CLANS } from './data.js';
import { air, LOOKS } from './surface.js';

const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), TAU = Math.PI * 2;
const pick = list => list[Math.floor(Math.random() * list.length)];

// Projectiles. shot: model (null = pure light), trail: colour and width, tk: ribbon kind (0 light, 1 smoke), hit: impact style. A path can change any of it.
const SHOTS = {
  moonbow: { shot: 'arrow', trail: '#bfe0ff', w: 0.13, hit: 'glint', c: '#d5ecff', 1: { w: 0.3, c: '#ffffff' } },
  hawk: { shot: 'hawk', trail: '#e8f0f4', w: 0.22, tk: 1, hit: 'claw', c: '#fff3d8' },
  crossbow: { shot: 'bolt', trail: '#ffe3b0', w: 0.08, hit: 'steel', c: '#ffd08a', 0: { w: 0.2, trail: '#ffb060' } },
  volley: { shot: 'arrow', trail: '#f3e2bd', w: 0.07, hit: 'steel', c: '#ffe0a0', 1: { trail: '#ff8a2a', w: 0.2, hit: 'fire', lit: 'flame' } },
  toll: { shot: null, trail: '#ffc93d', w: 0.14, hit: 'coin', c: '#ffd75e', lit: 'star' },
  chapel: { shot: null, trail: '#ffd98a', w: 0.24, hit: 'holy', c: '#ffe2a0', lit: 'glow', 1: { trail: '#ff9a3d', hit: 'sunfire', lit: 'flame', c: '#ffa040' } },
  wisp: { shot: null, trail: '#58e8c4', w: 0.2, hit: 'soul', c: '#7ff5dc', lit: 'soul', 1: { trail: '#b070ff', c: '#c79bff' } },
  star: { shot: null, trail: '#ffe9a8', w: 0.42, hit: 'star', c: '#fff0b8', lit: 'star' },
  mortar: { shot: 'rock', trail: '#8a8078', w: 0.34, tk: 1, hit: 'bomb', c: '#ff9a3d', lit: 'ember', 1: { hit: 'sky' } },
  hurler: { shot: 'rock', trail: '#9a8468', w: 0.32, tk: 1, hit: 'rock', c: '#b39a78' },
  furnace: { shot: null, trail: '#ff6a1a', w: 0.42, hit: 'fire2', c: '#ff7a22', lit: 'flame' },
  tar: { shot: 'tar', trail: '#1a1210', w: 0.22, tk: 3, hit: 'tar', c: '#1c1310', 1: { trail: '#ff6a1a', tk: 0, hit: 'pitch', lit: 'flame' } },
  hex: { shot: null, trail: '#a050f0', w: 0.3, hit: 'hex', c: '#b56bff', lit: 'glow', 1: { trail: '#8fdcff', hit: 'ice', c: '#a8e6ff' } },
};
const styleOf = t => { const s = SHOTS[t.type] || SHOTS.crossbow; return t.path === null ? s : { ...s, ...s[t.path] }; };
const SPIRIT = new Set(['ghost', 'vorrakh', 'stag', 'ithrune', 'wyrm']), DARK = new Set(['spider', 'spiderling', 'skitter', 'outcast', 'oathless', 'aldous', 'bat', 'raven']);
const HEAVY = new Set(['boar', 'raider', 'greymaw', 'gorrund', 'grull', 'azhgar', 'aldous', 'stag', 'oathless']);

export class Battle {
  constructor(view, fx) { this.view = view; this.fx = fx; this.dead = []; this.budget = 0; }
  clear() { for (const d of this.dead) d.v.root.removeFromParent(); this.dead.length = 0; this.fx.clear(); }
  styleOf(t) { return styleOf(t); }
  ringAt(x, z, r, c, alpha) { this.fx.mb.put(x, 0.2, z, r, colour(c), alpha, 0, 0, 0.2, 1, 0); } // for this frame only
  often(dt, rate) { return Math.random() < rate * dt * this.fx.density; }
  muzzle(t, reach = 0.55) { const v = this.view.towers.get(t.id), a = v ? v.aim : 0; return [t.x + Math.sin(a) * reach, (v?.root.userData.muzzle || 1.5) * (v?.root.scale.y || 1), t.z + Math.cos(a) * reach]; }

  /* ---------- building blocks ---------- */
  sparks(x, y, z, color, n, speed = 4) { this.view.burst(x, y, z, color, this.fx.many(n), speed, 0.6); }
  smoke(x, y, z, color, n, size, speed = 1, o = {}) { for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU); this.fx.puff('smoke', x + Math.cos(a) * size * 0.3, y + R(size * 0.3), z + Math.sin(a) * size * 0.3, { vx: Math.cos(a) * R(speed), vz: Math.sin(a) * R(speed), vy: R(0.3, 1.2), drag: 2, size: size * R(0.5, 0.9), grow: 2.1, life: R(0.6, 1.2), color, alpha: 0.6, spin: R(-0.8, 0.8), ...o }); } }
  flames(x, y, z, n, size, color = '#ff7a22', spread = 0.4) { for (let i = this.fx.many(n); i-- > 0;) this.fx.puff('flame', x + R(-spread, spread), y + R(spread * 0.5), z + R(-spread, spread), { vy: R(0.8, 2.2), size: size * R(0.6, 1.1), grow: 0.7, life: R(0.3, 0.6), color, glow: 0.85, tall: 1.35 }); }
  flash(x, y, z, color, size, life = 0.14) { this.fx.puff('glow', x, y, z, { size, grow: 1.4, life, color, glow: 1 }); }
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
    else if (t.type === 'crossbow') { this.smoke(x, y, z, '#cfc4b0', 2, 0.18, 0.6); if (p === 0) this.flash(x, y, z, '#ffc070', 0.45); }
    else if (t.type === 'chapel') { this.glint(x, y + 0.2, z, '#ffe2a0', 0.7 * big); }
    else if (t.type === 'wisp') this.flash(x, y, z, '#58e8c4', 0.5);
    else if (t.type === 'hex') { this.flash(x, y, z, styleOf(t).c, 0.75 * big); }
    else if (t.type === 'moonbow') this.glint(x, y, z, '#cfe8ff', (p === 1 ? 0.75 : 0.4) * big);
    else if (t.type === 'hawk') this.debris(x, y, z, '#8a5f38', 2, 0.08, 1, 1.5, { flat: 0.15, long: 2, g: 3 });
  }
  strike(t, e, big) { // spear thrust or headsman's axe
    const f = this.fx, a = Math.atan2(e.x - t.x, e.z - t.z), from = [t.x + Math.sin(a) * 0.4, 1.5 * big, t.z + Math.cos(a) * 0.4], to = [e.x, 0.8, e.z];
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
      M('roots', p === 1 ? '#7fae2c' : '#3f6a2c', 0.8, { glow: 0.1, alpha: 0.85 }); for (const q of [0.45, 0.78]) this.ringOf(10 * q + 3, x, z, r * q, (a, b) => f.spike(a, b, R(0.5, 0.95) * big, p === 1 ? '#6f7d2a' : pick(['#4a3a28', '#3d5a30']), R(0.45, 0.75), 0.5));
      if (p === 1) this.ringOf(9, x, z, r * 0.55, (a, b) => f.puff('smoke', a, 0.3, b, { vy: 0.5, size: 0.5, grow: 2, life: 0.9, color: '#8fc23a', alpha: 0.42 })); else this.debris(x, 0.8, z, '#5c8f3c', 6, 0.05, 4, 3, { flat: 0.15, long: 1.8, g: 5 });
    } else if (t.type === 'moonwell') {
      M('ripple', '#8fd8ff', 0.9, { from: 0.25, glow: 0.6, alpha: 0.5 }); if (p === 1) M('wave', '#4fb8e8', 0.7, { from: 0.2, alpha: 0.7 }); this.ringOf(12, x, z, 0.75, (a, b, q) => f.puff('drop', a, 1, b, { vx: Math.cos(q) * r * 0.9, vz: Math.sin(q) * r * 0.9, vy: R(2.5, 4), g: 11, size: 0.13, grow: 0.8, life: 0.75, color: '#bfeaff', glow: 0.5 })); f.shaft(x, z, '#bfe6ff', 0.75 * big, 4.5, 0.4);
    } else if (t.type === 'brute') {
      M('crack', '#ff9a4d', 1.3, { glow: 0, from: 0.65 }); this.dust(x, z, r * 0.75); this.ringOf(8, x, z, r * 0.6, (a, b) => this.debris(a, 0.2, b, '#6b5644', 1.4, 0.15, 1.5, 5)); if (p === 0) this.ringOf(9, x, z, r * 0.8, (a, b) => f.spike(a, b, R(0.5, 1), '#6e5a48', 0.6, 0.4)); this.view.shake = Math.max(this.view.shake, 0.08);
    } else if (t.type === 'drum') { // three beats of sound
      for (let i = 0; i < 3; i++) f.after(i * 0.09, () => f.mark('ring', x, z, r * (0.6 + i * 0.2), p === 1 ? '#8fd0ff' : '#ffb060', 0.42, { from: 0.15, alpha: 0.7 - i * 0.18, y: 0.13 + i * 0.25 }));
      if (p === 1) this.ringOf(4, x, z, r * 0.65, (a, b) => f.bolt([x, 2, z], [a, 0.2, b], '#6fb8ff', 0.1, 0.22, 0.4));
    } else if (t.type === 'reaper') {
      const c = p === 0 ? '#ffd75e' : '#a86bff'; for (let i = 0; i < 2; i++) f.mark('slash', x, z, r * (1 - i * 0.22), i ? '#efe0ff' : c, 0.42, { rot: this.turn = (this.turn || 0) + 2.4, y: 0.75 - i * 0.2, alpha: 0.6 }); this.ringOf(6, x, z, r * 0.7, (a, b, q) => f.puff('soul', a, 0.6, b, { vx: -Math.cos(q) * r * 1.1, vz: -Math.sin(q) * r * 1.1, vy: 1.2, size: 0.32, grow: 0.5, life: 0.6, color: '#c9a6ff', alpha: 0.75, glow: 0.7 }));
    } else if (t.type === 'banshee') {
      const c = p === 1 ? '#c08cff' : '#a8f5e6'; M('wave', c, 0.6, { from: 0.25, y: 0.5, alpha: 0.5 }); M('ring', '#e8fffa', 0.45, { from: 0.15, y: 1.3, alpha: 0.6 }); this.ringOf(6, x, z, 0.6, (a, b, q) => f.puff('soul', a, 1.7, b, { vx: Math.cos(q) * r * 1.5, vz: Math.sin(q) * r * 1.5, vy: -1, drag: 1, size: 0.5, grow: 1.5, life: 0.6, color: c, alpha: 0.65, glow: 0.7 }));
    } else { M('slash', '#ff3350', 0.4, { y: 0.8 }); M('slash', '#ffd0d0', 0.3, { y: 0.9, rot: R(TAU) }); }
  }
  pierce(e) {
    const { tower: t } = e, f = this.fx, a = this.muzzle(t), b = [e.x, 0.7, e.z], bone = t.type === 'bone', c = bone ? '#d9c8ff' : t.path === 1 ? '#ffd98a' : '#c8f0ff';
    f.ribbon([a, b], c, 0.2, 0.28); f.ribbon([a, b], '#ffffff', 0.07, 0.24); this.flash(...a, c, 0.6); this.glint(...a, c, 0.9);
    for (let i = 1; i <= 4; i++) { const k = i / 5, q = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; bone ? this.debris(...q, '#e6dfcc', 0.8, 0.07, 1.2, 1.5, { long: 2.2 }) : f.puff('smoke', ...q, { size: 0.16, grow: 2.6, life: 0.45, color: '#dbe8ee', alpha: 0.4 }); }
    this.dust(e.x, e.z, 0.4);
  }
  chain(e) {
    const f = this.fx, star = e.tower.type === 'star', c = star ? '#ffe08a' : this.view.clan === 'ogre' ? '#58b4ff' : '#9fdcff', w = 0.09 * (1 + (e.tower.level - 1) * 0.35) * (e.tower.type === 'shaman' && e.tower.path === 1 ? 1.6 : 1);
    for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], A = [a[0], a[2], a[1]], B = [b[0], b[2], b[1]]; f.after((i - 1) * 0.035, () => { f.bolt(A, B, c, w * (1 - i * 0.05), star ? 0.3 : 0.24, star ? 0.16 : 0.42); this.glint(...B, star ? '#fff2c0' : '#bfe4ff', star ? 0.95 : 0.7, 0.24); if (star) this.flash(...B, c, 0.5); else { this.sparks(...B, '#a8dcff', 3, 4); if (B[1] < 2) f.mark('scorch', B[0], B[2], 0.6, '#4aa8ff', 0.7); } }); }
    const q = e.pts[1]; if (q) f.light(q[0], q[2] + 0.6, q[1], c, 26);
  }
  hit(e) { // single hits; blasts and beams draw their own
    const { creep: c, tower: t } = e, a = t?.form?.attack; if (!a || a === 'splash' || a === 'chain' || this.budget-- <= 0) return;
    const y = (c.b.air ? 3 : 0.75 * c.b.size), s = styleOf(t);
    if (a === 'melee') return; if (a === 'pierce') { this.glint(c.x, y, c.z, '#eaf6ff', 0.65); return this.sparks(c.x, y, c.z, t.type === 'bone' ? '#d9c8ff' : '#d8f2ff', 4, 4); }
    if (a === 'pulse') return this.sparks(c.x, y, c.z, { thorn: '#9fd06a', moonwell: '#bfeaff', brute: '#d8b48a', drum: '#ffc27a', reaper: '#c9a6ff', banshee: '#a8f5e6' }[t.type] || '#ff6a7a', 3, 3);
    this.impact(s.hit, c.x, y, c.z, s.c, 1 + (t.level - 1) * 0.25, c);
  }
  impact(kind, x, y, z, color, k, c) {
    const f = this.fx;
    if (kind === 'claw') { for (let i = -1; i <= 1; i++) f.ribbon([[x - 0.4 + i * 0.22, y + 0.55, z], [x + i * 0.22, y + 0.1, z + 0.15], [x + 0.35 + i * 0.22, y - 0.45, z]], '#fff0d0', 0.09 * k, 0.22, { taper: 0.6 }); this.debris(x, y, z, '#8a5f38', 4, 0.09, 1.6, 2, { flat: 0.12, long: 2, g: 3 }); return; }
    if (kind === 'holy' || kind === 'sunfire') { f.shaft(x, z, color, 0.42 * k, y + 3.6, 0.32); if (y < 2) f.mark('ring', x, z, 0.9 * k, color, 0.35, { from: 0.3 }); this.glint(x, y, z, '#fff6d8', 0.9 * k); if (kind === 'sunfire') this.flames(x, y - 0.3, z, 5, 0.45 * k); return; }
    if (kind === 'soul') { this.flash(x, y, z, color, 0.7 * k); for (let i = f.many(2.5); i-- > 0;) f.puff('soul', x + R(-0.2, 0.2), y, z, { vx: R(-0.8, 0.8), vy: R(1, 2), size: 0.27 * k, grow: 0.6, life: 0.55, color, alpha: 0.8, glow: 0.8 }); return; }
    if (kind === 'fire') { this.flames(x, y - 0.2, z, 3, 0.38 * k); this.sparks(x, y, z, '#ffb04a', 3, 3); return; }
    if (kind === 'coin') { this.glint(x, y, z, color, 0.6 * k); this.sparks(x, y, z, '#ffd75e', 5, 3.5); return; }
    this.glint(x, y, z, color, (kind === 'glint' ? 0.65 : 0.5) * k); this.sparks(x, y, z, color, kind === 'steel' ? 5 : 3, 4.5);
    if (c?.b.armor >= 0.3) this.sparks(x, y, z, '#ffcf8a', 4, 6); // blades ring on armour
  }
  blast(e) {
    const t = e.tower, f = this.fx, s = styleOf(t), { x, z, r } = e, y = e.air ? 3 : 0.35, big = 1 + (t.level - 1) * 0.12, land = !e.air, k = s.hit;
    if (k === 'bomb' || k === 'sky' || k === 'fire2' || k === 'pitch') {
      this.flash(x, y + 0.3, z, '#ffb060', r * 0.65, 0.12); this.flames(x, y, z, k === 'bomb' ? 7 : 10, r * 0.38 * big, s.c === '#1c1310' ? '#ff7a22' : s.c, r * 0.4); this.sparks(x, y + 0.2, z, '#ffc060', 12, 6.5); f.light(x, y + 1, z, '#ff8a3a', 35);
      f.after(0.07, () => this.smoke(x, y + 0.3, z, '#3d3733', k === 'bomb' ? 8 : 4, r * 0.36, 1.6)); if (land) { f.mark('scorch', x, z, r * 0.95, '#ff6a1a', 2.6, { glow: 0 }); f.mark('ring', x, z, r * 1.1, '#ffd0a0', 0.26, { from: 0.25 }); if (k === 'bomb') { this.debris(x, 0.3, z, '#5b4634', 9, 0.15, 4, 6); this.dust(x, z, r * 0.7); } if (k === 'pitch') f.mark('splat', x, z, r * 0.9, '#120c0a', 2.2, { glow: 0 }); }
      if (k === 'bomb') this.view.shake = Math.max(this.view.shake, 0.12);
    } else if (k === 'rock') { this.debris(x, y, z, '#8d8a83', 9, 0.17, 3.8, 5); this.debris(x, y, z, '#6b5138', 5, 0.1, 3, 6); if (land) { this.dust(x, z, r); f.mark('crack', x, z, r, '#c98a50', 1.6, { glow: 0, from: 0.7 }); } else this.smoke(x, y, z, '#a8906c', 5, 0.5); }
    else if (k === 'tar') { if (land) f.mark('splat', x, z, r, '#120d0b', 2.8, { glow: 0, from: 0.5 }); this.ringOf(10, x, z, 0.3, (a, b, q) => f.puff('drop', a, 0.4, b, { vx: Math.cos(q) * r * 1.5, vz: Math.sin(q) * r * 1.5, vy: R(2.5, 4.5), g: 12, size: R(0.12, 0.24), grow: 0.8, life: 0.7, color: '#1c1310' })); }
    else if (k === 'ice') { this.flash(x, y + 0.3, z, '#c8f0ff', r * 0.8); if (land) { f.mark('roots', x, z, r, '#c8efff', 1.5, { glow: 0.5 }); this.ringOf(9, x, z, r * 0.55, (a, b) => f.spike(a, b, R(0.5, 1.15), '#bfeaff', R(0.7, 1), 0.45)); f.spike(x, z, 1.4, '#e2f7ff', 0.9, 0.1); } this.smoke(x, y, z, '#d8f0fa', 6, 0.5, 1.4, { alpha: 0.35 }); this.debris(x, y, z, '#d5f3ff', 6, 0.1, 3, 4); }
    else if (k === 'hex') { this.flash(x, y + 0.2, z, '#b56bff', r * 0.8); if (land) f.mark('sigil', x, z, r * 1.05, t.path === 0 ? '#ff5ad0' : '#b060ff', 1.3); for (let i = f.many(5); i-- > 0;) f.puff('soul', x + R(-r, r) * 0.5, y, z + R(-r, r) * 0.5, { vy: R(1.2, 2.4), size: 0.28, grow: 0.6, life: 0.8, color: '#c08cff', alpha: 0.7, glow: 0.7 }); this.smoke(x, y, z, '#4a2a6a', 5, r * 0.34, 1); }
    else { f.shaft(x, z, '#ffe9a8', 0.6 * big, 9, 0.3); this.glint(x, y + 0.5, z, '#fff6d0', r * 1.1, 0.3); this.flash(x, y + 0.3, z, '#ffe08a', r); this.ringOf(7, x, z, 0.3, (a, b, q) => f.puff('star', a, y + 0.3, b, { vx: Math.cos(q) * r * 1.8, vz: Math.sin(q) * r * 1.8, vy: 1.6, g: 4, size: 0.32, grow: 0.3, life: 0.6, color: '#ffe9a8', glow: 1 })); if (land) { f.mark('scorch', x, z, r * 0.8, '#ffd060', 1.6, { glow: 0 }); f.mark('ring', x, z, r * 1.1, '#fff0c0', 0.32, { from: 0.2 }); } f.light(x, y + 1.5, z, '#ffe0a0', 45); }
  }
  // Called for each projectile every frame: trail and the light it carries.
  flight(s, o) {
    const st = o.style ??= styleOf(s.tower), f = this.fx, p = o.position, T = this.view.time, k = 1 + (s.tower.level - 1) * 0.15;
    if (!o.trail) o.trail = f.ribbon([], st.trail, st.w * k, 1e9, { trail: true, kind: st.tk || 0, glow: st.tk ? 0 : 1, alpha: st.tk === 1 ? 0.7 : 1 });
    const q = o.trail.pts, last = q.at(-1); if (!last || Math.hypot(last[0] - p.x, last[1] - p.y, last[2] - p.z) > 0.12) { q.push([p.x, p.y, p.z]); if (q.length > 14) q.shift(); }
    if (st.lit === 'flame') { f.now('glow', p.x, p.y, p.z, 0.7 * k, '#ff6a1a', 0.7); f.now('flame', p.x, p.y, p.z, 0.36 * k, '#ff9a3a', 1, 0.8, s.id * 0.37 % 1); if (Math.random() < 0.35 * f.density) this.flames(p.x, p.y, p.z, 1, 0.24, '#ff7a22', 0.08); }
    else if (st.lit === 'soul') { f.now('glow', p.x, p.y, p.z, 0.6 * k, st.c, 0.55); f.now('soul', p.x, p.y, p.z, 0.36 * k, st.c, 1, 0.6, s.id * 0.37 % 1); }
    else if (st.lit === 'star') { f.now('glow', p.x, p.y, p.z, 0.5 * k, st.c, 0.7); f.now('star', p.x, p.y, p.z, (s.tower.type === 'star' ? 0.85 : 0.42) * k, st.c, 1, 1, 0, T * 5); }
    else if (st.lit === 'glow') { f.now('glow', p.x, p.y, p.z, 0.75 * k, st.c, 0.8); f.now('glow', p.x, p.y, p.z, 0.3 * k, '#ffffff'); }
    else if (st.lit === 'ember') f.now('glow', p.x, p.y, p.z, 0.45, '#ff7a22', 0.7);
  }
  land(o) { if (o.trail) { o.trail.age = 0; o.trail.life = 0.24; } }
  towerIdle(t, v, dt) { // quiet life in the towers
    const f = this.fx, y = v.root.userData.muzzle * v.root.scale.y;
    if (t.type === 'furnace' && this.often(dt, 5)) f.puff('smoke', t.x, y + 1.1, t.z, { vy: 1.1, vx: 0.3, size: 0.22, grow: 3, life: 1.6, color: '#4a4440', alpha: 0.5 });
    if (t.type === 'wisp' && this.often(dt, 1.6)) f.puff('soul', t.x + R(-0.5, 0.5), y - 0.3, t.z + R(-0.5, 0.5), { vy: 0.6, size: 0.17, grow: 0.7, life: 1.3, color: '#7ff5dc', alpha: 0.7, glow: 0.8 });
    if (t.level > 2 && this.often(dt, 2.2)) { const a = R(TAU); f.puff('star', t.x + Math.cos(a) * 0.95, 0.4, t.z + Math.sin(a) * 0.95, { vy: R(0.7, 1.3), size: 0.2, grow: 0.4, life: 1.4, color: CLANS[this.view.clan].color, glow: 1 }); }
  }
  work(e, up) { // built, sold, improved or raised a level
    const { x, z } = e.tower, f = this.fx, c = CLANS[this.view.clan].color;
    if (!up) { this.dust(x, z, 1.3); return this.debris(x, 0.4, z, '#8a7354', 7, 0.11, 2.5, 4); }
    if (up === 1) { this.glint(x, 1.8, z, c, 0.8); return this.ringOf(6, x, z, 0.8, (a, b) => f.puff('star', a, 0.3, b, { vy: R(1.5, 2.6), size: 0.24, grow: 0.3, life: 0.7, color: c, glow: 1 })); }
    f.mark('sigil', x, z, 2, c, 1.4); f.shaft(x, z, c, 1.2, 8, 0.8); f.shaft(x, z, '#ffffff', 0.45, 8, 0.5); this.dust(x, z, 1.6); f.light(x, 2.5, z, c, 40);
    this.ringOf(14, x, z, 1, (a, b, q, i) => f.after(i * 0.03, () => f.puff('star', a, 0.2, b, { vy: R(2, 3.5), size: 0.32, grow: 0.3, life: 0.9, color: i % 2 ? c : '#fff6d8', glow: 1 })));
  }

  /* ---------- monsters ---------- */
  look(v, name) { // change the surface of every part at once
    if (v.now === name) return; v.now = name;
    if (!v.skin) { v.skin = []; v.root.traverse(m => { if (m.isMesh && LOOKS.has(m.material)) v.skin.push([m, m.material]); }); }
    for (const [m, base] of v.skin) m.material = name ? LOOKS.get(base)[name] : base;
  }
  edge(c) { return c.burnT > 0 || c.type === 'imp' || c.type === 'azhgar' ? '#ff9a4a' : SPIRIT.has(c.type) ? '#9cf5e0' : DARK.has(c.type) ? '#c08cff' : '#ff9a4a'; }
  status(c, v, y, dt, step) {
    const f = this.fx, T = this.view.time, s = c.b.size, h = y + s * (v.wings ? 0.4 : v.float || v.arm ? 1.75 : 1.15), mid = y + s * 0.6, g = c.b.air ? null : 0.125;
    v.flash = Math.max(0, (v.flash || 0) - dt);
    this.look(v, v.flash > 0.52 && !f.calm ? 'hit' : c.stunT > 0 ? 'stun' : c.burnT > 0 ? 'burn' : c.slowT > 0 ? 'frost' : c.curseT > 0 || c.fearT > 0 ? 'curse' : null);
    const under = (kind, size, color, alpha, age = 0.4) => g && f.mb.put(c.x, g, c.z, size * s, colour(color), alpha, kind, age, c.id % 7 / 7, 1, 0);
    if (c.stunT > 0) for (let i = 0; i < 3; i++) { const a = T * 5 + i * TAU / 3; f.now('star', c.x + Math.cos(a) * 0.42 * s, h + 0.18 + Math.sin(a * 2) * 0.05, c.z + Math.sin(a) * 0.42 * s, 0.22 + s * 0.05, '#ffe98a', 1, 1, 0, a); }
    if (c.burnT > 0) { under(8, 1.1, '#ff6a1a', 0.55); if (this.often(dt, 9 + s * 4)) this.flames(c.x, mid - 0.15 * s, c.z, 1.4, 0.36 * s, '#ff7a22', 0.28 * s); if (this.often(dt, 3)) f.puff('smoke', c.x, h, c.z, { vy: 1.2, size: 0.2 * s, grow: 2.4, life: 0.8, color: '#3a3430', alpha: 0.45 }); }
    if (c.slowT > 0) { under(7, 0.85, '#bfeaff', 0.65); if (this.often(dt, 2.5)) f.puff('smoke', c.x + R(-0.3, 0.3), y + 0.2, c.z + R(-0.3, 0.3), { size: 0.24 * s, grow: 2, life: 0.8, color: '#d8f2ff', alpha: 0.3 }); }
    if (c.curseT > 0) { under(3, 0.95, '#d050ff', 0.8); if (this.often(dt, 2.5)) f.puff('soul', c.x + R(-0.3, 0.3) * s, mid, c.z, { vy: 1.3, size: 0.18, grow: 0.6, life: 0.7, color: '#c878ff', alpha: 0.8, glow: 0.7 }); }
    if (c.fearT > 0 && this.often(dt, 9)) f.puff('soul', c.x, h, c.z, { vx: -c.dx, vz: -c.dz, vy: 1, size: 0.32, grow: 1.3, life: 0.6, color: '#a070ff', alpha: 0.7, glow: 0.5 });
    if (c.b.regen && c.hp < c.max && c.burnT <= 0 && this.often(dt, 3)) f.puff('star', c.x + R(-0.4, 0.4) * s, mid, c.z + R(-0.4, 0.4) * s, { vy: 1.1, size: 0.2, grow: 0.4, life: 0.8, color: '#8fff9a', glow: 1 });
    // footsteps
    const n = Math.floor(step / Math.PI); if (g && !v.float && n !== v.stepped) { const first = v.stepped === undefined; v.stepped = n; if (!first && c.stunT <= 0 && (HEAVY.has(c.type) || c.haste > 1 || this.often(1, 0.25))) this.step(c, n % 2 ? 1 : -1, s); }
    this.aura(c, v, y, dt, s, h, mid);
  }
  step(c, side, s) {
    const f = this.fx, x = c.x - c.dz * side * 0.2 * s, z = c.z + c.dx * side * 0.2 * s, big = s > 1.8;
    if (air.uRain.value > 0.5) { f.mark('ripple', x, z, 0.35 * s, '#b8ccd4', 0.45, { from: 0.4, glow: 0.4, alpha: 0.55 }); if (big) this.ringOf(5, x, z, 0.2, (a, b, q) => f.puff('drop', a, 0.1, b, { vx: Math.cos(q) * 1.4, vz: Math.sin(q) * 1.4, vy: 2, g: 10, size: 0.09, life: 0.4, color: '#c8dce4', glow: 0.2 })); }
    else for (let i = f.many(big ? 4 : 1); i-- > 0;) f.puff('smoke', x + R(-0.15, 0.15) * s, 0.12, z + R(-0.15, 0.15) * s, { vx: R(-0.5, 0.5) * s, vz: R(-0.5, 0.5) * s, vy: 0.35, drag: 2, size: 0.13 * s, grow: 2.4, life: R(0.4, 0.8), color: '#a89070', alpha: 0.4 });
    if (c.type === 'azhgar') { f.mark('scorch', x, z, 0.75, '#ff6a1a', 2.4, { glow: 0 }); this.flames(x, 0.1, z, 2, 0.35, '#ff7a22', 0.15); }
    if (c.type === 'grull') f.mark('crack', x, z, 1.1, '#c98a50', 1.6, { glow: 0, from: 0.8 });
  }
  aura(c, v, y, dt, s, h, mid) { // what follows each kind of monster around
    const f = this.fx, t = c.type, at = (sp = 0.4) => [c.x + R(-sp, sp) * s, c.z + R(-sp, sp) * s], rise = (kind, rate, o, sp) => { if (this.often(dt, rate)) { const [x, z] = at(sp); f.puff(kind, x, y + R(0.2, 1) * s, z, { vy: R(0.5, 1.2), life: R(0.6, 1.1), ...o }); } };
    if (t === 'ghost') rise('smoke', 5, { vx: -c.dx, vz: -c.dz, size: 0.24, grow: 1.8, color: '#a8dcea', alpha: 0.3, glow: 0.4 }, 0.15);
    else if (t === 'imp') rise('flame', 6, { size: 0.17, grow: 0.5, color: '#ff8a2a', glow: 0.9 }, 0.2);
    else if (t === 'stag') rise('smoke', 3, { size: 0.2, grow: 2, color: '#7fae4a', alpha: 0.3 });
    else if (t === 'outcast') rise('star', 1.6, { size: 0.15, grow: 0.3, color: '#ff7ab0', glow: 1 });
    else if (t === 'scorpion' || t === 'skitter') rise('drop', t === 'skitter' ? 5 : 1.5, { vy: 0, g: 7, size: 0.09, color: '#b8ff4a', glow: 0.5 }, 0.3);
    else if (t === 'vorrakh') { f.mb.put(c.x, 0.124, c.z, 2.3 * s * 0.6, colour('#7ff0d8'), 0.6, 3, 0.4, 0.3, 1, 0); rise('soul', 7, { size: 0.42, grow: 0.7, color: '#9cf5e0', alpha: 0.75, glow: 0.7 }, 0.6); rise('smoke', 6, { vy: 0.2, size: 0.6, grow: 2, color: '#1a1c2a', alpha: 0.5 }, 0.5); }
    else if (t === 'ithrune' || t === 'wyrm') { rise('drop', 9, { vy: 1.5, g: 8, size: 0.13, color: '#a8e8f0', glow: 0.4 }, 0.4); if (this.often(dt, 2.5)) f.mark('ripple', c.x, c.z, 0.9 * s, '#8fdcec', 0.9, { from: 0.4, glow: 0.7, alpha: 0.7 }); }
    else if (t === 'azhgar') { f.now('glow', c.x, mid, c.z, 1.7 * s * 0.6, '#ff5a1a', 0.35); rise('flame', 14, { size: 0.4, grow: 0.5, color: '#ff7a22', glow: 0.9 }, 0.45); rise('star', 7, { vy: 2, size: 0.14, grow: 0.3, color: '#ffb04a', glow: 1 }, 0.6); }
    else if (t === 'aldous') { rise('smoke', 7, { vy: 0.3, size: 0.4, grow: 2, color: '#1c1218', alpha: 0.5 }, 0.35); rise('star', 3, { size: 0.16, grow: 0.3, color: '#ff4a4a', glow: 1 }); }
    else if (t === 'gorrund' || t === 'grull') { if (Math.sin(this.view.time * 1.7 + c.id) > 0.93) rise('smoke', 18, { vx: c.dx * 1.6, vz: c.dz * 1.6, size: 0.18, grow: 2.6, color: '#d8d4cc', alpha: 0.4 }, 0.1); }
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
    for (let i = 0; i < 3; i++) f.after(i * 0.13, () => f.mark('wave', c.x, c.z, 3 + i * 1.4, '#ff6a45', 0.7, { from: 0.15, y: 0.4 + i * 0.2 })); this.flash(c.x, y, c.z, '#ff7a4a', 2.6, 0.3); this.sparks(c.x, y, c.z, '#ff8a5a', 16, 7);
    for (const { pts: [q] } of this.view.map.paths) { f.mark('sigil', q[0] + 0.8, q[1], 2.3, '#ff4a35', 5.5); f.shaft(q[0] + 0.8, q[1], '#ff5a3a', 1.2, 9, 1); this.smoke(q[0] + 0.6, 0.5, q[1], '#3a1a1c', 8, 0.9, 1.5); }
  }
  die(e, v) {
    const c = e.creep, f = this.fx, s = c.b.size, y = y0(c), edge = this.edge(c), hot = c.burnT > 0;
    if (v) { this.view.creeps.delete(c.id); v.root.traverse(m => { m.castShadow = false; }); this.dead.push({ v, t: 0, life: c.b.boss ? 1.7 : 0.55, edge, side: R() < 0.5 ? -1 : 1, air: c.b.air, y: v.root.position.y, ry: v.root.rotation.y }); }
    if (c.b.boss) return this.fall(c, s, edge);
    if (SPIRIT.has(c.type)) for (let i = f.many(3); i-- > 0;) f.puff('soul', c.x + R(-0.2, 0.2), y, c.z, { vy: R(1.4, 2.6), vx: R(-0.5, 0.5), size: 0.32 * s, grow: 0.6, life: 0.9, color: '#a8f5e6', alpha: 0.8, glow: 0.7 });
    if (c.slowT > 0 && !hot) { this.debris(c.x, y, c.z, '#cdefff', 7, 0.11 * s, 2.6, 4); this.flash(c.x, y, c.z, '#c8efff', 0.7 * s); return; } // frozen foes shatter
    if (hot) { this.flames(c.x, y - 0.2, c.z, 5, 0.42 * s); f.mark('scorch', c.x, c.z, 0.7 * s, '#ff6a1a', 1.6, { glow: 0 }); }
    this.sparks(c.x, y, c.z, edge, 6, 3.4); this.smoke(c.x, y - 0.2, c.z, DARK.has(c.type) ? '#3a2c48' : '#8a7a68', 3, 0.3 * s, 1);
  }
  fall(c, s, edge) { // a boss dies in stages
    const f = this.fx, { x, z } = c; this.view.shake = 0.7; this.flash(x, s * 0.7, z, '#ffffff', s * 1.3, 0.16); f.light(x, 3, z, edge, 80);
    for (let i = 0; i < 5; i++) f.after(0.15 + i * 0.2, () => { const a = R(TAU), q = [x + Math.cos(a) * 0.5 * s, R(0.4, 1.2) * s, z + Math.sin(a) * 0.5 * s]; this.flash(...q, edge, s * 0.6); this.sparks(...q, edge, 12, 6); this.flames(...q, 3, 0.3 * s, edge === '#ff9a4a' ? '#ff7a22' : edge); });
    f.after(1.25, () => { this.view.shake = 0.9; f.shaft(x, z, edge, s * 0.55, 16, 1); f.shaft(x, z, '#ffffff', s * 0.16, 16, 0.6); f.mark('ring', x, z, s * 2.6, '#ffe6c0', 0.6, { from: 0.1 }); f.mark('crack', x, z, s * 1.8, edge, 4, { glow: 0, from: 0.5 }); this.dust(x, z, s * 1.4); this.debris(x, 1, z, '#6b5a50', 18, 0.2, 5, 8); this.sparks(x, 1, z, '#ffcf5a', 40, 9); f.light(x, 3, z, edge, 120); });
  }
  power(e) {
    const f = this.fx, v = this.view, list = [...v.creeps.values()];
    if (e.clan === 'elf') list.forEach((c, n) => { const { x, y, z } = c.root.position; for (let i = 0; i < 3; i++) f.after(R(0.3), () => { const a = [x - 2.5 + R(-0.4, 0.4), 15, z - 2], b = [x + R(-0.4, 0.4), y + 0.4, z + R(-0.4, 0.4)]; f.ribbon([a, b], '#cfe8ff', 0.16, 0.3); f.ribbon([a, b], '#ffffff', 0.05, 0.22); this.glint(...b, '#e8f6ff', 0.8); if (n < 25) f.mark('ring', b[0], b[2], 0.8, '#bfe0ff', 0.35, { from: 0.2 }); }); });
    if (e.clan === 'human') for (const t of v.towers.values()) { const p = t.root.position; f.shaft(p.x, p.z, '#ffd98a', 1.1, 7, 0.9); f.mark('sigil', p.x, p.z, 1.9, '#ffd98a', 1.8); this.ringOf(6, p.x, p.z, 0.8, (a, b) => f.puff('star', a, 0.3, b, { vy: R(2, 3.5), size: 0.3, grow: 0.3, life: 0.9, color: '#ffe6a8', glow: 1 })); }
    if (e.clan === 'ogre') { v.shake = 1; for (const p of v.map.paths) for (let i = 4; i < p.pts.length; i += 5) f.after(i * 0.012, () => { const q = p.pts[i]; f.mark('crack', q[0], q[1], 2.6, '#ff8a3a', 2.4, { glow: 0, from: 0.6 }); this.dust(q[0], q[1], 1.3); }); list.forEach(c => { const { x, z } = c.root.position; this.debris(x, 0.2, z, '#6b5644', 5, 0.16, 2.5, 7); f.spike(x + 0.5, z, 1, '#6e5a48', 0.7, 0.5); }); }
    if (e.clan === 'veil') list.forEach(c => { const { x, y, z } = c.root.position; if (y < 2) f.mark('sigil', x, z, 1.3, '#c06bff', 1.5); for (let i = f.many(3); i-- > 0;) f.puff('soul', x + R(-0.6, 0.6), y + 2.6, z + R(-0.6, 0.6), { vy: -2, size: 0.42, grow: 0.6, life: 0.8, color: '#c08cff', alpha: 0.85, glow: 0.7 }); this.smoke(x, y + 0.3, z, '#2a1840', 2, 0.5); });
  }
  loot(e) { const f = this.fx; f.shaft(e.x, e.z, '#ffd75e', 0.9, 11, 1.6); f.mark('sigil', e.x, e.z, 2.2, '#ffd75e', 2); this.ringOf(10, e.x, e.z, 0.7, (a, b) => f.puff('star', a, 0.4, b, { vy: R(1.5, 3.5), size: 0.34, grow: 0.3, life: 1.2, color: '#ffe9a8', glow: 1 })); }
  leak(at) { const f = this.fx, [x, z] = at; this.view.shake = Math.max(this.view.shake, 0.35); this.flash(x, 1.5, z, '#ff5a45', 2.6, 0.25); f.mark('ring', x, z, 3.4, '#ff5a45', 0.5, { from: 0.15 }); this.debris(x, 2, z, '#a59e8e', 9, 0.2, 3.5, 4); this.sparks(x, 1.5, z, '#ff7a55', 14, 6); this.smoke(x, 1, z, '#8f897b', 6, 0.7); }
  event(e, v) {
    switch (e.t) {
      case 'fire': return this.fire(e); case 'pierce': return this.pierce(e); case 'beam': return this.chain(e); case 'burst': return this.blast(e); case 'hit': return this.hit(e);
      case 'spawn': return this.spawn(e); case 'die': return this.die(e, this.view.creeps.get(e.creep.id)); case 'summon': return this.call(e); case 'power': return this.power(e); case 'loot': return this.loot(e); case 'leak': return this.leak(this.view.gateAt);
      case 'build': case 'sell': return this.work(e, 0); case 'enhance': return this.work(e, 1); case 'level': return this.work(e, 2);
      case 'crit': return void (this.budget-- > 0 && this.glint(e.x, e.air ? 3.2 : 1.1, e.z, '#fff0b0', 1.1));
      case 'push': return this.smoke(e.creep.x, y0(e.creep), e.creep.z, '#bfeee4', 2, 0.35, 1.5, { glow: 0.4, alpha: 0.4 });
      case 'execute': { const c = e.creep, y = y0(c); this.flash(c.x, y, c.z, '#ff2a48', 1.2); for (const s of [-1, 1]) this.fx.ribbon([[c.x - 0.9 * s, y + 0.9, c.z], [c.x + 0.9 * s, y - 0.6, c.z]], '#ff3a55', 0.2, 0.3); }
    }
  }
  update(dt, camera) {
    this.budget = Math.ceil(12 * this.fx.density);
    this.dead = this.dead.filter(d => {
      d.t += dt; const k = d.t / d.life; if (k >= 1) { d.v.root.removeFromParent(); return false; }
      const list = d.stage === (d.stage = Math.min(9, Math.floor(k * 10))); if (!list) { if (!d.v.skin) this.look(d.v, 'hit'); for (const [m, base] of d.v.skin) m.material = LOOKS.get(base).die[d.edge][d.stage]; d.v.now = 'die'; if (k > 0.35) d.v.root.traverse(m => { if (m.isMesh && !m.castShadow && m.material.type === 'MeshBasicMaterial') m.visible = false; }); }
      const r = d.v.root; if (d.air) { d.y = Math.max(0.3, d.y - dt * 5); r.rotation.z += dt * 4 * d.side; } else r.rotation.z = d.side * Math.min(1, k * 1.6) * 0.75; r.position.y = d.y - (d.air ? 0 : k * k * 0.2); return true;
    });
    this.fx.update(dt, camera);
  }
}
const y0 = c => c.b.air ? 3 : 0.6 * c.b.size;
const shades = {}; const colour = c => shades[c] ??= (n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2))(parseInt(c.slice(1), 16));
