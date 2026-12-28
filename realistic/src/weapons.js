// What every tower does when it attacks, the life of the cores, and the clan powers.
// Weapons behave like real ones: powder smoke, sparks, dust, dirt and embers. Magic shows itself as mist, soft light, leaves and lightning; nothing is ever drawn in the air or on the ground.
import { Battle, R, TAU, pick, colour } from './battle.js';
import { CLANS } from './data.js';
import { air, MODE } from './surface.js';
import { MARK } from './fx.js';

// Projectiles. shot: model (null = none), trail: colour and width, tk: ribbon kind (0 light, 1 smoke, 3 solid, 4 fire), thin: how faint the trail is, hit: impact style, lit: what the shot itself looks like. A path can change any of it.
const SHOTS = {
  moonbow: { shot: null, trail: '#a9c9a6', w: 0.15, tk: 1, thin: 0.4, hit: 'spore', c: '#a4d8a8', lit: 'mist', s: 0.3, 1: { s: 0.5, w: 0.26 } },
  longwatch: { shot: 'arrow', trail: '#e6ece6', w: 0.03, tk: 1, thin: 0.55, hit: 'arrow', c: '#e8efe6' },
  hawk: { shot: 'hawk', trail: '#e8ece6', w: 0.09, tk: 1, thin: 0.22, hit: 'claw', c: '#fff3d8' },
  crossbow: { shot: 'bolt', trail: '#d8d0c2', w: 0.024, tk: 1, thin: 0.45, hit: 'steel', c: '#ffd9a0', 0: { w: 0.04 } },
  tar: { shot: 'bolt', trail: '#4a4642', w: 0.03, tk: 3, hit: 'hook', c: '#ffc89a', lit: 'chain' },
  toll: { shot: 'coin', trail: '#ffdc98', w: 0.035, thin: 0.5, hit: 'coin', c: '#ffd98a' },
  wisp: { shot: null, trail: '#6fae84', w: 0.16, tk: 1, thin: 0.5, hit: 'soul', c: '#7fcf98', lit: 'mist', s: 0.26 },
  star: { shot: null, trail: '#cfeede', w: 0.1, thin: 0.6, hit: 'light', c: '#dff5e8', lit: 'light' },
  mortar: { shot: 'ball', trail: '#a8a29a', w: 0.13, tk: 1, thin: 0.6, hit: 'shell', c: '#ffb060', 1: { trail: '#ff9a3a', w: 0.16, tk: 4, thin: 0.7, hit: 'sky' } },
  hurler: { shot: 'rock', trail: '#3a322c', w: 0.24, tk: 1, thin: 0.7, hit: 'carcass', c: '#ff7a2a', lit: 'flame' },
  furnace: { shot: null, trail: '#ff6a1a', w: 0.16, tk: 4, thin: 0.75, hit: 'slag', c: '#ff7a22', lit: 'slag' },
  vial: { shot: 'flask', trail: '#c3cfa0', w: 0.06, tk: 1, thin: 0.45, hit: 'acid', c: '#c8e07a' },
  needler: { shot: null, trail: '#eef4f8', w: 0.024, thin: 0.9, hit: 'steel', c: '#e8f0f6', 1: { trail: '#ffe2a0', w: 0.03, c: '#ffe2a0' } },
  crucible: { shot: null, trail: '#ff9a4a', w: 0.18, tk: 4, thin: 0.75, hit: 'brew', c: '#ffa040', lit: 'slag', 0: { trail: '#c8d84a', c: '#d8e060' } },
  sunbow: { shot: 'bolt', trail: '#ffdc7a', w: 0.07, thin: 0.9, hit: 'steel', c: '#ffe6a0', lit: 'light', 1: { w: 0.11 } },
  meteor: { shot: 'rock', trail: '#ff7a2a', w: 0.3, tk: 4, thin: 0.85, hit: 'star', c: '#ff9a4a', lit: 'flame', 1: { trail: '#ffc04a' } },
  rivet: { shot: 'bolt', trail: '#ffa050', w: 0.026, thin: 0.8, hit: 'steel', c: '#ffb070', 1: { w: 0.045 } },
  bombard: { shot: 'ball', trail: '#7a746c', w: 0.2, tk: 1, thin: 0.7, hit: 'shell', c: '#ffa050' },
  hex: { shot: null, trail: '#7a4a70', w: 0.24, tk: 1, thin: 0.55, hit: 'hex', c: '#8a5478', lit: 'mist', s: 0.32, 1: { trail: '#a8a4ae', hit: 'ice', c: '#b8b4c0' } },
};
const SPARK = '#ffc477', STEEL = '#ffd9a8', POWDER = '#b9b2a8';

export class Arms extends Battle {
  styleOf(t) { const s = SHOTS[t.type] || SHOTS.crossbow; return t.path === null ? s : { ...s, ...s[t.path] }; }

  /* ---------- building blocks ---------- */
  aimed(from, e, rise = 0) { const Y = e.air ? 3 : 0.7, x = e.x - from[0], y = Y - from[1], z = e.z - from[2], l = Math.hypot(x, y, z) || 1, d = [x / l, y / l + rise, z / l], m = Math.hypot(...d); return d.map(v => v / m); } // which way a barrel points
  // Black powder: a tongue of fire along the barrel, grains thrown ahead of it, and a bank of smoke that the air stops and carries off.
  powder([x, y, z], d, k, n = 5) {
    const f = this.fx; this.flash(x + d[0] * 0.3, y + d[1] * 0.3, z + d[2] * 0.3, '#ffcf8a', 0.85 * k, 0.07); f.light(x, y + 0.5, z, '#ffa050', 34 * k);
    for (let i = f.many(3); i-- > 0;) { const v = R(3, 7) * k; f.puff('blaze', x + d[0] * 0.15, y + d[1] * 0.15, z + d[2] * 0.15, { vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, drag: 9, size: R(0.16, 0.26) * k, grow: 2, life: R(0.25, 0.42), color: '#8a8278', alpha: 0.9 }); }
    f.sparks(x, y, z, SPARK, 4 * k, 6, { dx: d[0], dy: d[1], dz: d[2], wide: 0.25, up: 0.1 });
    for (let i = f.many(n); i-- > 0;) { const v = R(1, 4.5) * k; f.puff('smoke', x + R(-0.1, 0.1), y + R(-0.1, 0.1), z + R(-0.1, 0.1), { vx: d[0] * v + R(-0.3, 0.6), vy: d[1] * v + R(0.1, 0.5), vz: d[2] * v + R(-0.3, 0.3), drag: 3, size: R(0.2, 0.34) * k, grow: 3, life: R(0.9, 1.7), color: POWDER, alpha: 0.42, spin: R(-0.5, 0.5) }); }
  }
  column(x, y, z, size, n, color, alpha = 0.4) { for (let i = this.fx.many(n); i-- > 0;) this.fx.puff('smoke', x + R(-0.3, 0.3) * size, y + R(size * 0.5), z + R(-0.3, 0.3) * size, { vx: 0.4 + R(-0.2, 0.2), vz: R(-0.2, 0.2), vy: R(0.7, 1.5), drag: 0.5, size: size * R(0.65, 1), grow: 2.5, life: R(1.3, 2.1), color, alpha, spin: R(-0.4, 0.4) }); }
  // Mist lit from inside: the look of all magic.
  mist(x, y, z, color, n, size, speed = 0.6, o = {}) { for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU); this.fx.puff('haze', x + Math.cos(a) * size * 0.4, y + R(-0.2, 0.3) * size, z + Math.sin(a) * size * 0.4, { vx: Math.cos(a) * R(speed), vz: Math.sin(a) * R(speed), vy: R(0.1, 0.6), drag: 1.6, size: size * R(0.7, 1.1), grow: 2, life: R(0.6, 1.1), color, alpha: 0.5, glow: 0.45, spin: R(-0.5, 0.5), ...o }); } }
  plume(x, z, n, color, k = 1) { if (air.uRain.value > 0.5) color = '#6a6258'; for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU), v = R(0.3, 1.5) * k; this.fx.puff('smoke', x, 0.15, z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R(3.6, 6.2) * Math.sqrt(k), g: 9.5, size: R(0.14, 0.24) * k, grow: 2.4, life: R(0.55, 0.8), color, alpha: 0.85, tall: 1.8 }); } } // earth thrown straight up
  // An explosion: a blink of light, a ball of fire that cools into smoke, earth thrown up, and a column that hangs in the air.
  explode(x, y, z, r, { land = true, fire = 5, k = 1, smoke = '#3b3632' } = {}) {
    const f = this.fx, [soil] = this.earth(); if (r > 1.2 && f.level.rich) this.view.finish?.blast(x, y + 0.3, z, r * 1.7); this.flash(x, y + 0.3, z, '#ffc48a', r * 0.6, 0.07); f.light(x, y + 1, z, '#ff9a4a', 34 * k);
    for (let i = f.many(fire); i-- > 0;) { const a = R(TAU), u = R(0.2, 1), c = Math.cos(a) * u, s = Math.sin(a) * u; f.puff('blaze', x + c * r * 0.2, y + R(0.15, 0.4), z + s * r * 0.2, { vx: c * r * 1.7, vz: s * r * 1.7, vy: R(0.8, 2.6), drag: 3.6, size: r * R(0.22, 0.34), grow: 2, life: R(0.55, 0.95), color: smoke, alpha: 0.95, spin: R(-1, 1) }); }
    f.sparks(x, y + 0.2, z, SPARK, 8 * k, 7, { up: 1 });
    if (land) { this.plume(x, z, 4 * k, soil, r / 2.4); this.debris(x, 0.25, z, soil, 7 * k, 0.085, 3.4, 6.5, { flat: 0.7 }); f.mark('scorch', x, z, r * 0.8, '#ff6a1a', 3.4, { glow: 0 }); this.dust(x, z, r * 0.85); }
    if (f.level.rich) f.after(0.14, () => this.column(x, y + 0.5, z, r * 0.4, 3, smoke));
  }
  sweep(a, b, color, w, alpha = 0.3, life = 0.13) { this.fx.ribbon([a, [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) * 0.9, (a[2] + b[2]) / 2], b], color, w, life, { alpha, glow: 0.35 }); } // the blur of a fast blade

  /* ---------- towers ---------- */
  fire(e) {
    const { tower: t } = e, f = this.fx, b = t.form, m = this.muzzle(t), [x, y, z] = m, big = 1 + (t.level - 1) * 0.18, p = t.path, s = this.styleOf(t);
    if (b.attack === 'melee') return this.strike(t, e, big);
    if (b.attack === 'pulse') return this.pulse(t, t.stats.range, big);
    switch (t.type) {
      case 'mortar': return this.powder([x, y + 0.35, z], this.aimed(m, e, 0.9), 1.05 * big, 5);
      case 'bombard': this.powder([x, y + 0.35, z], this.aimed(m, e, 0.7), 1.35 * big, 7); return this.dust(t.x, t.z, 1);
      case 'crossbow': if (this.often(1, 0.5)) f.puff('smoke', x, y, z, { vy: 0.3, size: 0.1, grow: 2.4, life: 0.5, color: '#c9c2b6', alpha: 0.28 }); return;
      case 'rivet': this.flash(x, y + 0.05, z, '#ffb060', 0.3 * big, 0.05); if (this.often(1, 0.6)) f.sparks(x, y, z, SPARK, 1.5, 4, { wide: 0.5 }); if (this.often(1, 0.5)) f.puff('smoke', x, y + 0.1, z, { vx: 0.3, vy: 0.7, size: 0.12, grow: 2.8, life: 0.7, color: '#d6d2cc', alpha: 0.35 }); return;
      case 'needler': if (this.often(1, 0.4)) f.puff('drop', x, y, z, { vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), vy: 1.2, g: 9, size: 0.05, life: 0.45, color: '#e4eef4', glow: 0.2 }); return;
      case 'longwatch': this.smoke(x, y, z, '#dcdfd6', 2, 0.14, 0.5, { alpha: 0.3 }); return;
      case 'hurler': this.flames(x, y + 0.4, z, 3, 0.32 * big, '#ff7a22', 0.12); f.sparks(x, y + 0.4, z, SPARK, 3, 3); return this.smoke(x, y + 0.4, z, '#2e2824', 2, 0.3, 0.7);
      case 'furnace': f.sparks(x, y, z, '#ff9a3a', 6, 4, { up: 1.2 }); this.flash(x, y, z, '#ff8a3a', 0.6 * big, 0.12); f.light(x, y, z, '#ff7a22', 24); return this.smoke(x, y + 0.2, z, '#4a423c', 2, 0.3, 0.6);
      case 'crucible': f.sparks(x, y + 0.5, z, s.c, 7, 4.5, { up: 1.2 }); this.flash(x, y + 0.5, z, '#ffc06a', 0.7 * big, 0.12); f.light(x, y + 1, z, '#ffb04a', 28); return this.column(x, y + 0.6, z, 0.4, 3, '#8a7a66', 0.35);
      case 'sunbow': this.flash(x, y, z, '#ffe6a0', 0.7 * big, 0.12); f.light(x, y, z, '#ffd070', 26); f.sparks(x, y, z, '#ffe0a0', 5, 4, { wide: 0.6 }); return this.dust(t.x, t.z, 0.6);
      case 'meteor': f.sparks(x, y, z, '#ffb060', 9 * big, 5, { up: 1.2 }); this.flash(x, y, z, '#ff9a4a', 0.9 * big, 0.12); f.light(x, y, z, '#ff8a3a', 30); return this.flames(x, y, z, 4, 0.36 * big, '#ff8a32', 0.3);
      case 'tar': this.dust(t.x, t.z, 0.5); f.sparks(x, y, z, SPARK, 2, 3); return this.smoke(x, y, z, '#b8a890', 1, 0.18, 0.6, { alpha: 0.35 });
      case 'hawk': this.feathers(x, y, z, '#ece9de', 2); return;
      case 'vial': for (let i = f.many(2); i-- > 0;) f.puff('drop', x, y, z, { vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), vy: 1.4, g: 9, size: 0.05, life: 0.45, color: '#c3dc6a', glow: 0.2 }); return;
      case 'moonbow': this.mist(x, y, z, s.c, p === 1 ? 4 : 2, 0.24 * big, 0.5); if (this.often(1, 0.5)) f.puff('leaf', x, y, z, { vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), vy: 0.8, g: 1, size: 0.09, life: 1, color: '#9fb77a', spin: 3 }); return;
      case 'hex': this.mist(x, y, z, s.c, 3, 0.34 * big, 0.5); this.flash(x, y, z, s.c, 0.5 * big, 0.2); return;
      case 'star': this.mist(x, y, z, '#bfe6cf', 2, 0.3 * big, 0.4); return this.flash(x, y, z, '#dff5e8', 0.45 * big, 0.18);
      case 'toll': f.puff('mote', x, y, z, { vy: 0.6, size: 0.16, life: 0.4, color: '#ffe2a0', glow: 1 }); return;
      case 'wisp': return this.mist(x, y, z, s.c, 2, 0.26, 0.4);
    }
  }
  feathers(x, y, z, color, n) { const f = this.fx; for (let i = f.many(n); i-- > 0;) f.puff('leaf', x + R(-0.2, 0.2), y + R(-0.1, 0.2), z + R(-0.2, 0.2), { vx: R(-1.2, 1.2), vz: R(-1.2, 1.2), vy: R(0.2, 1.4), g: 2, drag: 1.8, size: 0.1, grow: 1, life: R(0.8, 1.4), color, spin: R(-5, 5) }); }
  strike(t, e, big) { // lance, axe, hammer, claws, or the obelisk that drinks from a distance
    const f = this.fx, a = Math.atan2(e.x - t.x, e.z - t.z), ux = Math.sin(a), uz = Math.cos(a), Y = e.air ? 3 : 0.8;
    if (t.type === 'wisp') { // what it takes streams back to the stone as mist
      const m = this.muzzle(t, 0.2), k = 1 + (t.sips || 0) * 0.14, c = t.path === 1 ? '#a9b86a' : '#6fc48c', w = R(-0.4, 0.4), arc = []; for (let i = 0; i <= 7; i++) { const q = i / 7, s = Math.sin(q * Math.PI); arc.push([e.x + (m[0] - e.x) * q + s * w, Y + (m[1] - Y) * q + s * 0.45, e.z + (m[2] - e.z) * q - s * w]); }
      f.ribbon(arc, c, 0.17 * big * k, 0.6, { kind: 1, alpha: 0.6, glow: 0.4 }); f.ribbon(arc, '#e2f6e4', 0.022 * k, 0.4, { alpha: 0.5 }); const T = 0.6; for (let i = f.many(3); i-- > 0;) f.after(i * 0.09, () => f.puff('haze', e.x, Y, e.z, { vx: (m[0] - e.x) / T, vy: (m[1] - Y) / T, vz: (m[2] - e.z) / T, size: 0.26 * k, grow: 0.5, life: T, color: c, alpha: 0.6, glow: 0.5 })); return;
    }
    if (t.type === 'vat') {
      const c = Math.cos(a), s = -Math.sin(a); for (let i = -1; i <= 1; i++) this.sweep([e.x + c * (i * 0.22 - 0.4), 1.5, e.z + s * (i * 0.22 - 0.4)], [e.x + c * (i * 0.22 + 0.35), 0.4, e.z + s * (i * 0.22 + 0.35)], '#cfe08a', 0.05 * big, 0.45);
      this.ringOf(4, e.x, e.z, 0.1, (x, z, q) => f.puff('drop', x, 0.9, z, { vx: Math.cos(q) * 1.8, vz: Math.sin(q) * 1.8, vy: R(1.2, 2.6), g: 10, size: 0.07, life: 0.5, color: '#a4b83a', glow: 0.15 })); f.mark('splash', e.x, e.z, 0.6 * big, '#56682a', 1.6, { glow: 0, from: 0.5 }); return;
    }
    if (t.type === 'breaker') { // the hammer comes down
      this.sweep([t.x + ux * 0.3, 2.7 * big, t.z + uz * 0.3], [e.x, 0.4, e.z], '#d8cfc0', 0.2 * big); this.slam(e.x, e.z, 1.15 * big, 1); f.sparks(e.x, 0.6, e.z, SPARK, 8, 6, { up: 0.9 }); this.flash(e.x, 0.6, e.z, '#ffd9a0', 0.4 * big, 0.06); return;
    }
    if (t.type === 'headsman') {
      const c = uz, s = -ux, arc = []; for (let i = 0; i <= 8; i++) { const k = i / 8 * 2 - 1; arc.push([e.x + c * k * 1.1, 0.5 + (1 - k * k) * 1.5, e.z + s * k * 1.1]); } f.ribbon(arc, '#d9cfcb', 0.15 * big, 0.13, { alpha: 0.35, glow: 0.3, taper: 0.5 });
      f.sparks(e.x, 0.9, e.z, STEEL, 5, 5, { dx: ux, dz: uz, wide: 0.6 }); this.dust(e.x, e.z, 0.6); this.debris(e.x, 0.3, e.z, this.earth()[0], 3, 0.07, 2, 3.5); return;
    }
    this.sweep([t.x + ux * 0.5, 1.35 * big, t.z + uz * 0.5], [e.x, 0.8, e.z], '#e8e4da', 0.07 * big, 0.5); f.sparks(e.x - ux * 0.2, 0.9, e.z - uz * 0.2, STEEL, 6, 5, { dx: ux, dz: uz, wide: 0.5 }); this.smoke(e.x, 0.5, e.z, this.earth()[1], 2, 0.24, 0.8, { alpha: 0.35 }); if (t.path === 1) this.dust(e.x, e.z, 0.7);
  }
  slam(x, z, r, k = 1) { const f = this.fx, [soil] = this.earth(); if (r > 1.4 && f.level.rich) this.view.finish?.blast(x, 0.2, z, r * 1.4, 0.34); f.mark('crack', x, z, r, soil, 2.4, { glow: 0, from: 0.75, alpha: 0.85 }); this.dust(x, z, r * 0.85); this.plume(x, z, 2.5 * k, soil, 0.6); this.debris(x, 0.25, z, soil, 5 * k, 0.09, 2.6, 5.5); } // something heavy hits the ground
  pulse(t, r, big) {
    const f = this.fx, { x, z } = t, p = t.path, [soil, dust] = this.earth(), rich = f.level.rich;
    switch (t.type) {
      case 'thorn': // roots tear up through the soil
        f.mark('roots', x, z, r * 0.95, p === 1 ? '#4a4a24' : '#3a3020', 1.1, { glow: 0, alpha: 0.85 }); for (const q of [0.45, 0.8]) this.ringOf(9 * q + 3, x, z, r * q, (a, b, o, i) => { f.spike(a, b, R(0.5, 1) * big, p === 1 ? '#4c5228' : pick(['#4a3d2a', '#3c4430', '#57482f']), R(0.5, 0.85), 0.55); if (i % 2 === 0) this.debris(a, 0.15, b, soil, 1.2, 0.06, 1, 3); });
        this.ringOf(5, x, z, r * 0.55, (a, b) => f.puff('leaf', a, 0.3, b, { vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), vy: R(1.2, 2.2), g: 2, drag: 1, size: 0.11, life: 1.2, color: pick(['#7f9a52', '#a9b98a']), spin: R(-4, 4) })); this.smoke(x, 0.2, z, p === 1 ? '#8a9a52' : dust, 3, 0.4, r * 0.8, { alpha: 0.35 }); return;
      case 'chapel': { // the bell: the air it pushes lifts the dust all around
        const Y = this.view.towers.get(t.id)?.root.userData.y || 2.4, c = p === 1 ? '#fff0d0' : '#ffdf9e'; this.flash(x, Y, z, c, 0.75 * big, 0.3); f.light(x, 0.2, z, c, 30); f.mark('blow', x, z, r, dust, 0.75, { from: 0.12, glow: 0, alpha: 0.5 }); f.after(0.12, () => f.mark('blow', x, z, r * 0.85, dust, 0.7, { from: 0.12, glow: 0, alpha: 0.35 }));
        this.ringOf(7, x, z, r * 0.45, (a, b, o) => f.puff('mote', a, R(0.3, 1.6), b, { vx: Math.cos(o) * 1.6, vz: Math.sin(o) * 1.6, vy: 0.3, drag: 1.5, size: 0.11, life: R(0.6, 1), color: c, glow: 1, alpha: 0.8 })); return;
      }
      case 'volley': { // the fire leaps out of the bowl and rolls away over the ground
        const c = p === 1 ? '#ff9a48' : '#ffb868'; this.roll(x, z, r, big, '#6a625a', 0); this.ringOf(9, x, z, r * 0.4, (a, b, o) => f.puff('flame', a, 0.25, b, { vx: Math.cos(o) * r * 1.1, vz: Math.sin(o) * r * 1.1, vy: R(0.5, 1.3), drag: 2.2, size: R(0.3, 0.55) * big, grow: 1.3, life: R(0.35, 0.6), color: c, glow: 0.7, tall: 1.3 }));
        f.mark('blow', x, z, r, dust, 0.6, { from: 0.2, glow: 0, alpha: 0.35 }); f.mark('scorch', x, z, r * 0.8, '#ff7a2a', 1.6, { glow: 0, alpha: 0.5 }); f.sparks(x, 1.7, z, SPARK, 6, 4, { up: 1.3 }); if (rich) this.column(x, 2, z, 0.5, 2, '#6a625a', 0.3); f.light(x, 1.8, z, '#ffcf90', 28); return;
      }
      case 'titan': this.slam(x, z, r * 0.95, 1.7); this.ringOf(p === 0 ? 11 : 7, x, z, r * (p === 0 ? 0.85 : 0.7), (a, b) => f.spike(a, b, R(0.4, 0.95) * big, '#7a7672', 0.8, 0.5)); this.flash(x, 0.8, z, '#8ae0ff', 0.7 * big, 0.12); f.light(x, 1, z, '#6ad8ff', 26); this.view.shake = Math.max(this.view.shake, 0.09); return;
      case 'brute': this.slam(x, z, r * 0.9, 1.4); if (p === 0) this.ringOf(7, x, z, r * 0.75, (a, b) => f.spike(a, b, R(0.35, 0.8), soil, 0.7, 0.5)); this.view.shake = Math.max(this.view.shake, 0.07); return;
      case 'drum': // each beat makes the ground jump
        for (let i = 0; i < 2; i++) f.after(i * 0.14, () => { f.mark('blow', x, z, r * (0.75 + i * 0.25), dust, 0.5, { from: 0.25, glow: 0, alpha: 0.5 - i * 0.15 }); this.ringOf(5, x, z, r * (0.4 + i * 0.3), (a, b) => this.debris(a, 0.12, b, soil, 1, 0.05, 0.4, 2.4)); });
        if (p === 1) this.ringOf(3, x, z, r * 0.65, (a, b) => { f.bolt([x, 2, z], [a, 0.15, b], '#a8c8f0', 0.05, 0.18, 0.4); f.sparks(a, 0.2, b, '#cfe2ff', 2, 3); }); return;
      case 'censer': { // heavy fumes roll out over the ground
        const c = p === 1 ? '#5c6838' : p === 0 ? '#a89cb0' : '#94a34e'; for (const q of [0.25, 0.6]) this.ringOf(4 + q * 7, x, z, r * q, (a, b, o) => f.puff('smoke', a, R(0.15, 0.4), b, { vx: Math.cos(o) * r * 0.5, vz: Math.sin(o) * r * 0.5, vy: 0.15, drag: 1.3, size: R(0.45, 0.75) * big, grow: 2, life: R(1, 1.6), color: c, alpha: 0.4, spin: R(-0.5, 0.5) })); return;
      }
      case 'hammer': // steam, sparks from the anvil and a shock through the ground
        this.slam(x, z, r * 0.9, 1.3); for (const s of [-1, 1]) for (let i = f.many(2); i-- > 0;) f.puff('smoke', x + s * 0.5, 2.4 * big, z, { vx: s * R(1.4, 2.6), vy: R(0.2, 0.8), drag: 2.6, size: 0.24, grow: 3.4, life: R(0.7, 1.2), color: '#eceae6', alpha: 0.5 }); f.sparks(x, 0.75, z + 0.35, SPARK, 8, 5, { up: 0.8 }); if (p === 0) this.ringOf(7, x, z, r * 0.8, (a, b) => f.spike(a, b, R(0.35, 0.75), '#6a645e', 0.7, 0.5)); this.view.shake = Math.max(this.view.shake, 0.07); return;
      case 'smith': // a blow on white-hot iron
        f.sparks(x, 1.15 * big, z + 0.6, '#ffc880', 14, 5.5, { up: 0.9 }); this.flash(x, 1.2 * big, z + 0.6, '#ffc880', 0.5, 0.1); f.light(x, 1.3, z + 0.6, '#ffb060', 24); f.mark('blow', x, z, r, p === 1 ? '#dce8ee' : dust, 0.7, { from: 0.2, glow: 0, alpha: 0.45 });
        if (p === 1) { f.mark('rime', x, z, r * 0.95, '#c4dcea', 1.8, { glow: 0.08, from: 0.5, alpha: 0.75 }); this.ringOf(6, x, z, r * 0.55, (a, b, o) => f.puff('smoke', a, 0.2, b, { vx: Math.cos(o) * 1.4, vz: Math.sin(o) * 1.4, vy: 0.1, drag: 1.6, size: 0.5, grow: 2, life: 1.2, color: '#dcebf4', alpha: 0.3 })); } else this.ringOf(8, x, z, r * 0.5, (a, b, o) => f.puff('mote', a, 0.2, b, { vx: Math.cos(o) * 1.6, vz: Math.sin(o) * 1.6, vy: R(0.4, 1.4), drag: 1, size: 0.12, life: R(0.6, 1.1), color: '#ff9a4a', glow: 1 })); return;
      case 'vat': this.whirl(x, z, r, '#cfe08a', big); this.ringOf(7, x, z, r * 0.6, (a, b) => f.puff('drop', a, 0.7, b, { vy: R(1.2, 2.6), g: 10, size: 0.07, life: 0.55, color: '#a4b83a', glow: 0.15 })); return;
      case 'reaper': { // hands of the dead break through
        const c = p === 0 ? '#d8c07a' : '#8fc0a0'; for (const q of [0.45, 0.82]) this.ringOf(7 * q + 2, x, z, r * q, (a, b, o) => { for (let i = -1; i <= 1; i++) f.spike(a - Math.sin(o) * i * 0.12, b + Math.cos(o) * i * 0.12, (i ? R(0.35, 0.5) : R(0.5, 0.7)) * big, '#c9bd9f', R(0.6, 0.85), 0.35); this.debris(a, 0.1, b, soil, 1.4, 0.06, 1, 2.8); });
        for (let i = f.many(6); i-- > 0;) { const a = R(TAU), q = r * R(0.2, 0.8); f.puff('haze', x + Math.cos(a) * q, 0.3, z + Math.sin(a) * q, { vx: R(-0.3, 0.3), vz: R(-0.3, 0.3), vy: 0.25, size: R(0.5, 0.8), grow: 1.8, life: R(0.8, 1.4), color: c, alpha: 0.32, glow: 0.3 }); } f.mark('blow', x, z, r, dust, 0.7, { from: 0.4, glow: 0, alpha: 0.4 }); return;
      }
      case 'banshee': { // a breath of dark fire
        const c = p === 1 ? '#a04488' : '#7a4ac0'; this.roll(x, z, r, big, '#2c2438', 0.02); for (const q of [0.4]) this.ringOf(9, x, z, r * q, (a, b, o, i) => { f.puff('flame', a, 0.3, b, { vx: Math.cos(o) * r * 0.8, vz: Math.sin(o) * r * 0.8, vy: R(0.5, 1.2), drag: 1.8, size: R(0.36, 0.62) * big, grow: 1.3, life: R(0.35, 0.6), color: c, glow: 0.65, tall: 1.2 }); if (i % 3 === 0) f.puff('smoke', a, 0.4, b, { vx: Math.cos(o) * r * 0.6, vz: Math.sin(o) * r * 0.6, vy: 0.5, drag: 1.5, size: 0.5, grow: 2.2, life: 1.2, color: '#2c2438', alpha: 0.4 }); });
        f.mark('blow', x, z, r, '#4a4058', 0.6, { from: 0.2, glow: 0, alpha: 0.4 }); f.light(x, 1.6, z, c, 26); return;
      }
      default: this.whirl(x, z, r, '#d9cfcb', big); // the butcher's axe swings right round
    }
  }
  roll(x, z, r, big, smoke, hell) { this.ringOf(9, x, z, r * 0.18, (a, b, o) => { const v = r * R(1.9, 2.7); this.fx.puff('blaze', a, 0.32, b, { vx: Math.cos(o) * v, vz: Math.sin(o) * v, vy: R(0.1, 0.6), drag: 3, size: r * R(0.11, 0.165) * big, grow: 2.2, life: R(0.5, 0.8), color: smoke, alpha: hell ? 0.7 : 0.85, glow: hell, spin: R(-1.5, 1.5) }); }); } // fire that rolls out over the ground and dies as smoke
  whirl(x, z, r, color, big) { const o = R(TAU), pts = [], q = Math.min(r * 0.6, 2.2); for (let i = 0; i <= 14; i++) { const a = o + i / 14 * 5.4; pts.push([x + Math.cos(a) * q, 0.9 + Math.sin(a) * 0.15, z + Math.sin(a) * q]); } this.fx.ribbon(pts, color, 0.12 * big, 0.2, { alpha: 0.35, glow: 0.3, taper: 0.8 }); this.dust(x, z, r * 0.7); }
  pierce(e) {
    const { tower: t } = e, f = this.fx, a = this.muzzle(t), Y = e.air ? 3 : 0.7, b = [e.x, Y, e.z], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, big = 0.85 + t.level * 0.15, on = (k, w = 0) => [a[0] + (b[0] - a[0]) * k + R(-w, w), a[1] + (b[1] - a[1]) * k + R(-w, w) * 0.4, a[2] + (b[2] - a[2]) * k + R(-w, w)];
    if (t.type === 'pipe' || t.type === 'dragon') { // burning oil under pressure: narrow and bright at the nozzle, broad, rolling and smoky at the end
      const hot = t.type === 'dragon' && t.path === 1 ? '#8ae0ff' : t.path === 1 ? '#ffd9a0' : '#ff9a40', n = f.many(13), T = 0.34; this.flash(...a, '#ffc070', 0.5, 0.12); f.light(a[0] + ux * 1.5, a[1], a[2] + uz * 1.5, '#ff8a2a', 32);
      for (let i = 0; i < n; i++) { const w = i / n * 0.28, v = L / T * R(0.8, 1.5), far = i / n; f.after(w, () => f.puff(far > 0.35 && i % 3 === 0 ? 'blaze' : 'flame', ...a, { vx: ux * v + R(-0.8, 0.8), vz: uz * v + R(-0.8, 0.8), vy: (b[1] - a[1]) / T * 0.8 + R(-0.2, 0.8), drag: 2.4, size: R(0.16, 0.24) * big, grow: 4, life: R(0.4, 0.6), color: far > 0.35 && i % 3 === 0 ? '#3a332e' : hot, glow: far > 0.35 && i % 3 === 0 ? 0 : 0.9, alpha: 0.85 })); }
      for (const k of [0.45, 0.75, 1]) f.after(k * 0.3, () => { const q = on(k, 0.2); f.mark('scorch', q[0], q[2], 0.6 * big, '#ff6a1a', 2, { glow: 0, alpha: 0.7 }); if (f.level.rich) this.column(q[0], 0.7, q[2], 0.4, 1, '#3f3833', 0.35); }); return;
    }
    if (t.type === 'bone') { // a lance of bone: gone before the eye follows, only the splinters and the dust stay
      f.ribbon([a, b], '#efe8d2', 0.055 * big, 0.16, { alpha: 0.75, glow: 0.3 }); this.smoke(...a, '#c9c4b4', 2, 0.2, 0.7, { alpha: 0.35 }); for (let i = 1; i <= 3; i++) this.debris(...on(i / 4), '#d8cfb4', 0.9, 0.05, 1.2, 1.2, { long: 2.4, flat: 0.5 }); f.spike(e.x, e.z, 0.7 * big, '#d8cfb4', 1.2, 0.5); this.debris(e.x, 0.2, e.z, this.earth()[0], 3, 0.06, 1.6, 3); return this.dust(e.x, e.z, 0.5);
    }
    const c = '#bfe0d0'; f.ribbon([a, b], c, 0.24 * big, 0.45, { alpha: 0.34 }); f.ribbon([a, b], '#f4fffa', 0.05 * big, 0.3, { alpha: 0.9 }); this.flash(...a, c, 0.6 * big, 0.25); f.light(e.x - ux * L * 0.4, 0.3, e.z - uz * L * 0.4, '#a8d8c0', 26); // a ray of cold light, and mist where it has passed
    for (let i = f.many(5); i-- > 0;) f.puff('haze', ...on(R(), 0.1), { vy: 0.25, vx: 0.2, size: R(0.2, 0.36), grow: 2, life: R(0.6, 1), color: c, alpha: 0.35, glow: 0.45 });
  }
  chain(e) {
    const f = this.fx, t = e.tower, star = t.type === 'star', k = 1 + (t.level - 1) * 0.25, c = t.type === 'tempest' ? '#b0dcff' : t.type === 'still' ? '#9fe6da' : '#a8c4f4', P = e.pts;
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], A = [a[0], a[2], a[1]], B = [b[0], b[2], b[1]]; f.after((i - 1) * 0.04, () => {
      if (star) { const m = [(A[0] + B[0]) / 2, Math.max(A[1], B[1]) + 0.7, (A[2] + B[2]) / 2]; const arc = Array.from({ length: 10 }, (_, n) => { const u = n / 9; return A.map((v, j) => v * (1 - u) ** 2 + 2 * u * (1 - u) * m[j] + B[j] * u * u); }); f.ribbon(arc, '#bfe6cf', 0.13 * k, 0.5, { alpha: 0.45, kind: 1, glow: 0.7 }); f.ribbon(arc, '#f4fff8', 0.022 * k, 0.3, { alpha: 0.7 }); this.mist(...B, '#bfe6cf', 2, 0.32 * k); return this.flash(...B, '#dff5e8', 0.45 * k, 0.2); }
      f.bolt(A, B, c, 0.05 * k * (t.type === 'shaman' && t.path === 1 ? 1.5 : 1) * (1 - i * 0.04), 0.2, 0.4); this.flash(...B, '#dfeaff', 0.4 * k, 0.08); f.sparks(...B, '#cfe0ff', 3, 4); if (B[1] < 2) { f.mark('scorch', B[0], B[2], 0.5, '#ff8a3a', 1.4, { glow: 0, alpha: 0.7 }); this.smoke(...B, '#8a8884', 1, 0.22, 0.4, { alpha: 0.3 }); }
    }); }
    if (P[0]) this.flash(P[0][0], P[0][2], P[0][1], star ? '#dff5e8' : '#dfeaff', 0.5 * k, 0.12); const q = P[1]; if (q) f.light(q[0], q[2] + 0.6, q[1], c, 24);
  }
  hitBy(c, t, y) { // one foe is struck
    const f = this.fx, a = t.form.attack, s = this.styleOf(t); if (a === 'melee') return;
    if (a === 'pierce') return t.type === 'pipe' || t.type === 'dragon' ? this.flames(c.x, y, c.z, 1, 0.3, '#ff8a32', 0.15) : t.type === 'bone' ? this.debris(c.x, y, c.z, '#d8cfb4', 2, 0.05, 1.6, 2, { long: 2 }) : this.mist(c.x, y, c.z, '#bfe0d0', 1.5, 0.3);
    if (a === 'pulse') { if (t.type === 'volley' || t.type === 'banshee') return this.flames(c.x, y, c.z, 1, 0.3, t.type === 'volley' ? '#ffc880' : '#8a50d8', 0.15); return this.smoke(c.x, y * 0.6, c.z, this.earth()[1], 1, 0.22, 0.7, { alpha: 0.3 }); }
    this.impact(s.hit, c.x, y, c.z, s.c, 1 + (t.level - 1) * 0.2, c, t);
  }
  impact(kind, x, y, z, color, k, c, t) {
    const f = this.fx, a = Math.atan2(t.x - x, t.z - z), back = { dx: Math.sin(a), dz: Math.cos(a), wide: 0.7 }, hard = c.b.armor >= 0.3; // sparks fly back towards the shooter
    if (kind === 'claw') return this.feathers(x, y, z, '#ece9de', 3);
    if (kind === 'spore') { this.mist(x, y, z, color, 3, 0.34 * k, 0.8); if (this.often(1, 0.5)) f.puff('leaf', x, y, z, { vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), vy: 0.8, g: 1.5, size: 0.08, life: 0.9, color: '#9fb77a', spin: 4 }); return; }
    if (kind === 'soul') return this.mist(x, y, z, color, 3, 0.32 * k, 0.6);
    if (kind === 'coin') { f.sparks(x, y, z, '#ffe0a0', 3, 3.5, back); return this.debris(x, y, z, '#c8962e', 2, 0.05, 1.6, 2.4, { flat: 0.25 }); }
    if (kind === 'hook') { f.sparks(x, y, z, STEEL, 6, 5, back); this.debris(x, y, z, '#6b4a2f', 2, 0.05, 2, 2.5, { long: 2 }); return this.dust(c.x, c.z, 0.6); }
    if (hard || kind === 'steel' && this.often(1, 0.4)) f.sparks(x, y, z, kind === 'steel' ? color : STEEL, hard ? 4 : 1.5, 5, back); // iron on iron rings; on hide there is only a puff of dust
    if (!hard || kind === 'arrow') this.smoke(x, y, z, '#a8967c', kind === 'arrow' ? 3 : 1, 0.16 * k, 0.8, { alpha: 0.38, life: 0.45 });
  }
  blast(e) {
    const t = e.tower, f = this.fx, s = this.styleOf(t), { x, z, r } = e, y = e.air ? 3 : 0.35, big = 1 + (t.level - 1) * 0.12, land = !e.air, [soil, dust] = this.earth();
    switch (s.hit) {
      case 'shell': this.explode(x, y, z, r * 1.02, { land, k: big }); this.view.shake = Math.max(this.view.shake, 0.1); if (land && t.path === 1) f.mark('crack', x, z, r * 0.9, soil, 2.6, { glow: 0, from: 0.7 }); return;
      case 'sky': this.explode(x, y, z, r * 0.95, { land, k: big, fire: 6 }); return;
      case 'star': this.explode(x, y, z, r * 1.05, { land, k: big * 1.15, fire: 8 }); this.flames(x, y, z, 5, r * 0.26, '#ff8a32', r * 0.4); this.view.shake = Math.max(this.view.shake, 0.12); if (land) f.mark('crack', x, z, r * 0.9, '#3a2418', 3, { glow: 0.3, from: 0.7 }); return;
      case 'slag': // molten iron splashes, sticks and goes on glowing
        this.flash(x, y + 0.2, z, '#ffb060', r * 0.5, 0.1); f.sparks(x, y + 0.2, z, '#ff9a3a', 13 * big, 5.5, { up: 0.9, size: 1.5, life: 1.3 }); this.flames(x, y, z, 5, r * 0.28 * big, '#ff7a22', r * 0.35); if (land) f.mark('scorch', x, z, r * 0.85, '#ff7a22', 3, { glow: 0 }); f.after(0.1, () => this.column(x, y + 0.3, z, r * 0.32, 3, '#4a413a')); return f.light(x, y + 1, z, '#ff7a22', 28);
      case 'carcass': this.debris(x, y, z, '#5a2a26', 5, 0.12, 3.4, 4.6); this.debris(x, y, z, '#d3c7a4', 3, 0.06, 3, 5, { long: 2.2 }); for (let i = f.many(3); i-- > 0;) f.puff('blaze', x + R(-0.3, 0.3), y + 0.2, z + R(-0.3, 0.3), { vx: R(-1.5, 1.5), vz: R(-1.5, 1.5), vy: R(0.6, 1.8), drag: 3, size: r * R(0.24, 0.34) * big, grow: 1.9, life: R(0.5, 0.8), color: '#332c28', alpha: 0.95 }); f.sparks(x, y + 0.2, z, SPARK, 6, 5); if (land) { this.dust(x, z, r * 0.9); this.plume(x, z, 2, soil, 0.7); f.mark('splat', x, z, r * 0.7, '#2a1512', 2.4, { glow: 0, alpha: 0.8 }); } return;
      case 'acid': // glass breaks, the acid spreads, hisses and steams
        this.debris(x, y, z, '#cfe0cc', 5, 0.05, 2.8, 3.4, { flat: 0.2, long: 1.6 }); this.ringOf(6, x, z, 0.15, (a, b, q) => f.puff('drop', a, y + 0.1, b, { vx: Math.cos(q) * r * 1.6, vz: Math.sin(q) * r * 1.6, vy: R(1.6, 3), g: 11, size: 0.08 * big, life: 0.55, color: '#b4cc48', glow: 0.25 }));
        for (let i = f.many(4); i-- > 0;) f.puff('smoke', x + R(-r, r) * 0.45, y, z + R(-r, r) * 0.45, { vx: 0.25, vy: R(0.5, 1.1), size: r * 0.2, grow: 2.8, life: R(0.9, 1.5), color: '#b9c48c', alpha: 0.38 }); if (land) f.mark('splash', x, z, r * 0.9, t.path === 0 ? '#7f8a30' : '#66752a', 2.6, { glow: 0, from: 0.5 }); if (t.path === 1) this.explode(x, y, z, r * 0.8, { land: false, fire: 3, k: 0.7, smoke: '#5a6040' }); return;
      case 'brew': // volatile stuff: the biggest blast on the board
        this.explode(x, y, z, r * 1.1, { land, k: big * 1.15, fire: 6, smoke: '#4a4238' }); this.flames(x, y, z, 4, r * 0.3 * big, s.c, r * 0.4); this.ringOf(6, x, z, 0.3, (a, b, q) => f.puff('drop', a, y + 0.3, b, { vx: Math.cos(q) * r * 1.5, vz: Math.sin(q) * r * 1.5, vy: R(3, 5), g: 10, size: 0.1, life: 0.8, color: s.c, glow: 0.6 })); this.view.shake = Math.max(this.view.shake, 0.12); return;
      case 'ice': // the air turns to stone dust and falls
        this.mist(x, y + 0.2, z, '#c8c4d0', 4, r * 0.36, 1.2, { glow: 0.2 }); if (land) { f.mark('crack', x, z, r * 0.9, '#8a8690', 2, { glow: 0 }); this.ringOf(7, x, z, r * 0.5, (a, b) => f.spike(a, b, R(0.35, 0.85), '#7f7b86', R(0.8, 1.1), 0.5)); this.dust(x, z, r * 0.8, '#a8a4ac'); } return this.debris(x, y, z, '#8a8690', 5, 0.07, 2.4, 3.4);
      case 'hex': this.mist(x, y + 0.1, z, s.c, 5, r * 0.4, 1.4); for (let i = f.many(3); i-- > 0;) f.puff('smoke', x + R(-0.4, 0.4), y, z + R(-0.4, 0.4), { vx: R(-1, 1), vz: R(-1, 1), vy: R(0.3, 1), drag: 1.6, size: r * 0.3, grow: 2.2, life: R(0.9, 1.4), color: '#30222e', alpha: 0.5 }); this.flash(x, y + 0.2, z, s.c, r * 0.5, 0.25); if (land) f.mark('blow', x, z, r, '#54424e', 0.6, { from: 0.3, glow: 0, alpha: 0.4 }); return;
      default: this.flash(x, y + 0.3, z, '#dff5e8', r * 0.8, 0.22); this.mist(x, y + 0.2, z, '#bfe6cf', 5, r * 0.38, 1.5); if (land) { f.mark('blow', x, z, r, dust, 0.6, { from: 0.25, glow: 0, alpha: 0.4 }); this.debris(x, 0.2, z, soil, 4, 0.07, 2.6, 4); } f.light(x, y + 1.5, z, '#bfe6cf', 32);
    }
  }
  // Called for each projectile every frame: trail and the light it carries.
  flight(s, o) {
    const st = o.style ??= this.styleOf(s.tower), f = this.fx, p = o.position, k = 1 + (s.tower.level - 1) * 0.12, seed = s.id * 0.37 % 1;
    if (!o.trail) o.trail = f.ribbon([], st.trail, st.w * k, 1e9, { trail: st.lit !== 'chain', kind: st.tk || 0, glow: st.tk === 1 || st.tk === 3 ? 0 : 1, alpha: st.thin ?? 1 });
    const q = o.trail.pts, last = q.at(-1);
    if (st.lit === 'chain') { const m = this.muzzle(s.tower, 0.7); q.length = 0; for (let i = 0; i <= 5; i++) { const u = i / 5; q.push([m[0] + (p.x - m[0]) * u, m[1] + (p.y - m[1]) * u - Math.sin(u * Math.PI) * 0.18, m[2] + (p.z - m[2]) * u]); } return; }
    if (!last || Math.hypot(last[0] - p.x, last[1] - p.y, last[2] - p.z) > 0.14) { const r = q.length >= 13 ? q.shift() : [0, 0, 0]; r[0] = p.x; r[1] = p.y; r[2] = p.z; q.push(r); }
    if (st.lit === 'mist') { const z = st.s * k; f.now('haze', p.x, p.y, p.z, z * 1.3, st.c, 0.8, 0.45, seed, this.view.time * 2); f.now('glow', p.x, p.y, p.z, z * 1.1, st.c, 0.4); }
    else if (st.lit === 'light') { f.now('glow', p.x, p.y, p.z, 0.5 * k, st.c, 0.6); f.now('mote', p.x, p.y, p.z, 0.36 * k, '#ffffff'); }
    else if (st.lit === 'slag') { f.now('glow', p.x, p.y, p.z, 0.45 * k, st.c, 0.55); f.now('blaze', p.x, p.y, p.z, 0.24 * k, '#3a332e', 1, 0, seed); if (Math.random() < 0.25 * f.density) f.sparks(p.x, p.y, p.z, st.c, 1, 1.2); }
    else if (st.lit === 'flame') { f.now('glow', p.x, p.y, p.z, 0.5 * k, '#ff7a2a', 0.45); f.now('flame', p.x, p.y + 0.12, p.z, 0.32 * k, '#ff8a32', 0.9, 0.8, seed, 0, 1.3); }
  }
  land(o) { if (o.trail) { o.trail.age = 0; o.trail.life = o.style.tk === 1 ? 0.5 : 0.18; } }
  towerIdle(t, v, dt) { // quiet life in the towers
    const f = this.fx, S = v.root.scale.y, y = v.root.userData.muzzle * S, near = (size, up, o) => f.puff(o.kind || 'smoke', t.x + R(-size, size), y + up, t.z + R(-size, size), o), drift = (x, h, z, size, color, alpha = 0.32) => f.puff('smoke', t.x + x * S, h * S, t.z + z * S, { vx: 0.35, vy: R(0.6, 1), size, grow: 3.4, life: R(1.2, 1.9), color, alpha, spin: R(-0.4, 0.4) });
    if (this.rally > 0) { const k = Math.min(1, this.rally); f.mb.put(t.x, 0.14, t.z, 2, colour('#ffb45a'), 0.34 * k, MARK.glow, 0.4, 0.2, 1, 0); if (this.often(dt, 5)) { const a = R(TAU); f.puff('mote', t.x + Math.cos(a) * 0.9, 0.3, t.z + Math.sin(a) * 0.9, { vx: 0.3, vy: R(1, 2), size: 0.13, life: R(0.8, 1.4), color: '#ffb45a', glow: 1 }); } }
    v.chill = Math.max(0, Math.min(1, (v.chill || 0) + dt * (t.numbT > 0 ? 3 : -1.5))); // a tower frozen by a boss
    if (v.chill > 0) { const l = v.coat ??= [MODE.frost, 0, 0]; l[1] = v.chill * 1.4; v.root.userData.look = l; f.mb.put(t.x, 0.127, t.z, 1.7, colour('#c4dcea'), 0.95 * v.chill, MARK.rime, 0.4, 0.3, 0.1); if (this.often(dt, 4)) near(R(-0.5, 0.5), 0, { vy: 0.15, size: 0.4, grow: 2, life: 1.3, color: '#dcebf4', alpha: 0.28 }); } else if (v.coat) { v.coat = null; v.root.userData.look = null; }
    if (!f.level.rich) return;
    switch (t.type) {
      case 'furnace': if (this.often(dt, 3)) drift(R(-0.2, 0.2), 1.9, 0, 0.18, '#4a4440', 0.4); if (this.often(dt, 1.6)) f.sparks(t.x, 1.9 * S, t.z, '#ff9a3a', 1, 1.6, { up: 1.2 }); break;
      case 'wisp': case 'reaper': case 'bone': if (this.often(dt, 1.2)) near(0.5, -0.3, { kind: 'haze', vy: 0.3, size: 0.24, grow: 1.8, life: 1.6, color: '#7fb894', alpha: 0.26, glow: 0.4 }); break;
      case 'hex': if (this.often(dt, 1)) near(0.4, -0.4, { kind: 'haze', vy: 0.25, size: 0.26, grow: 1.8, life: 1.5, color: '#9a6088', alpha: 0.24, glow: 0.3 }); break;
      case 'moonbow': if (this.often(dt, 1.4)) near(0.4, 0.1, { kind: 'mote', vx: 0.2, vy: 0.25, size: 0.1, life: 2.2, color: '#cfe6b0', alpha: 0.8, glow: 0.8 }); break;
      case 'star': case 'moonwell': if (this.often(dt, 1)) near(0.4, 0.2, { kind: 'mote', vy: 0.3, size: 0.12, life: 1.8, color: '#dff5e8', glow: 1, alpha: 0.8 }); break;
      case 'volley': if (this.often(dt, 4)) near(0.3, 0.5, { kind: 'flame', vy: 1.4, size: 0.26, grow: 0.4, life: 0.6, color: '#ffc070', glow: 0.9, tall: 1.6 }); if (this.often(dt, 1.2)) drift(0, 3, 0, 0.2, '#6a625a'); if (this.often(dt, 1.5)) f.sparks(t.x, 2.4 * S, t.z, SPARK, 1, 1.4, { up: 1.4 }); break;
      case 'banshee': if (this.often(dt, 2.4)) near(0.2, 0.9, { kind: 'flame', vy: 1.3, size: 0.26, grow: 0.4, life: 0.6, color: '#8a50d8', glow: 0.8, tall: 1.6 }); if (this.often(dt, 1)) drift(pick([-0.5, 0.5]), 2, -0.52, 0.14, '#3a3342'); break;
      case 'crossbow': if (this.often(dt, 0.9)) drift(-0.46, 2, -0.46, 0.1, '#d6d2cc', 0.35); break;
      case 'censer': if (this.often(dt, 3)) near(0.3, -0.3, { vy: 0.12, vx: 0.25, size: 0.2, grow: 2.8, life: 2, color: '#94a34e', alpha: 0.28 }); break;
      case 'vat': if (this.often(dt, 1.6)) near(0.35, -0.3, { vy: 0.6, size: 0.12, grow: 2.2, life: 1.1, color: '#b9c48c', alpha: 0.32 }); break;
      case 'crucible': if (this.often(dt, 1.6)) drift(R(-0.2, 0.2), 2.6, 0.5, 0.16, '#a8987c'); break;
      case 'still': if (this.often(dt, 0.8)) { const a = 1.047 + Math.floor(R(3)) * 2.094; f.bolt([t.x, 2.35 * S, t.z], [t.x + Math.sin(a) * 0.72 * S, 1.95 * S, t.z + Math.cos(a) * 0.72 * S], '#9fe6da', 0.02, 0.1, 0.2); } if (this.often(dt, 0.7)) drift(0, 1.6, 0.3, 0.1, '#d6d2cc', 0.3); break;
      case 'pipe': if (this.often(dt, 1.8)) drift(0, 2, -0.62, 0.14, '#5a524c', 0.4); break;
      case 'hammer': if (this.often(dt, 1.6)) drift(pick([-0.34, 0.34]), 2.85, -0.14, 0.12, '#e2dfda', 0.38); break;
      case 'smith': if (this.often(dt, 1.4)) f.sparks(t.x + R(-0.2, 0.2), 1.1 * S, t.z + 0.66, SPARK, 1, 1.8); if (this.often(dt, 1)) drift(0, 2.6, -0.64, 0.16, '#6a625a'); break;
      case 'hurler': if (this.often(dt, 1)) drift(0, 1.6, 0, 0.14, '#3a322c'); break;
      case 'dragon': if (this.often(dt, 1.2)) drift(0, 2.6, 0.4, 0.13, '#5a504a', 0.4); if (this.often(dt, 1)) f.sparks(t.x + R(-0.5, 0.5), 0.8, t.z + R(-0.5, 0.5), '#ff8a3a', 1, 1.4, { up: 1.2 }); break;
      case 'meteor': if (this.often(dt, 5)) near(0.25, 0.1, { kind: 'flame', vy: 1.2, size: 0.3, grow: 0.4, life: 0.6, color: '#ff8a32', glow: 0.9, tall: 1.5 }); if (this.often(dt, 2)) f.sparks(t.x, 1.6 * S, t.z, '#ffb060', 1, 1.5); break;
      case 'tempest': if (this.often(dt, 1.4)) { const a = 0.5 + Math.floor(R(3)) * 2.094; f.bolt([t.x, 2.2 * S, t.z], [t.x + Math.sin(a) * 0.76 * S, 2.1 * S, t.z + Math.cos(a) * 0.76 * S], '#b0dcff', 0.022, 0.12, 0.2); } break;
      case 'sunbow': if (this.often(dt, 1.2)) near(0.5, 0.2, { kind: 'mote', vy: 0.3, size: 0.11, life: 1.6, color: '#ffe6a0', glow: 1, alpha: 0.8 }); break;
      case 'drum': case 'brute': break;
    }
  }

  /* ---------- the field ---------- */
  core(dt) { // the clan's core at the end of the road, and the caves at the start of it
    const v = this.view, f = this.fx, [x, z] = v.gateAt, T = v.time, rich = f.level.rich, up = (a, h, b, size, color, alpha = 0.38) => f.puff('smoke', a, h, b, { vx: 0.4, vy: R(0.7, 1.2), size, grow: 2.8, life: R(1.6, 2.4), color, alpha, spin: R(-0.3, 0.3) });
    v.guard = Math.max(0, (v.guard || 0) - dt * 0.8); if (v.guard > 0) f.now('glow', x + 0.6, 1.8, z, 3.4, '#ff5a35', 0.3 * v.guard);
    for (const { pts: [q] } of v.map.paths) { const wake = v.creeps.size ? 1 : 0.6; f.now('glow', q[0] - 0.1, 1.1, q[1], 1.5 + Math.sin(T * 1.7) * 0.06, '#ff5a2a', 0.26 * wake); if (rich && this.often(dt, 1.5 * wake)) f.puff('smoke', q[0] + 0.2, R(0.2, 0.9), q[1] + R(-1, 1), { vx: R(0.5, 1), vy: 0.12, size: 0.45, grow: 2.4, life: 2.2, color: '#4a4042', alpha: 0.3, spin: R(-0.3, 0.3) }); if (rich && this.often(dt, 1.2 * wake)) f.puff('mote', q[0] + 0.3, R(0.3, 1.8), q[1] + R(-1, 1), { vx: R(0.5, 1.2), vy: R(0.2, 0.7), size: 0.11, life: 1.6, color: '#ff8a4a', glow: 1 }); } // smoke and embers drift out of the caves
    if (rich > 1 && this.often(dt, 3)) f.puff('mote', R(-22, 22), R(0.4, 3), R(-14, 14), { vx: R(0.1, 0.5), vz: R(-0.15, 0.15), vy: R(-0.05, 0.12), size: R(0.05, 0.09), grow: 1, life: R(3, 5), color: '#fff2d8', alpha: 0.5, glow: 0.8 }); // specks in the light
    const glow = (n, r, h, wave, speed, size, color) => { for (let i = 0; i < n; i++) { const a = T * speed + i * TAU / n; f.now('mote', x + 1.3 + Math.cos(a) * r, h + Math.sin(a * 2 + i) * wave, z + Math.sin(a) * r, size, color, 0.6 + 0.4 * Math.sin(T * 2.3 + i * 1.7)); } };
    if (v.clan === 'elf') { glow(rich ? 6 : 3, 2.3, 2.7, 0.6, 0.35, 0.24, '#d8ffe0'); if (this.often(dt, 2)) f.puff('leaf', x + 0.8 + R(-2.6, 2.6), 5, z + R(-2.6, 2.6), { vx: R(-0.1, 0.5), vy: -0.9, size: 0.17, grow: 0.95, life: 4, color: pick(['#eef2e8', '#a9cfae']), spin: R(-2, 2) }); }
    else if (v.clan === 'veil') { if (rich && this.often(dt, 2)) { const a = R(TAU); f.puff('soul', x + 1.3 + Math.cos(a) * 2, R(1, 2), z + Math.sin(a) * 2, { vx: -Math.sin(a) * 1.2, vz: Math.cos(a) * 1.2, vy: R(0.8, 1.4), size: 0.4, grow: 0.8, life: 2, color: '#6fae86', alpha: 0.5, glow: 0.6 }); } if (this.often(dt, 1.6)) f.puff('haze', x + 1.3 + R(-2, 2), R(0.3, 1.8), z + R(-2, 2), { vy: 0.35, size: 0.8, grow: 1.8, life: 2.2, color: '#4f8a66', alpha: 0.26, glow: 0.3 }); }
    else if (v.clan === 'ogre') { for (const s of [-1, 1]) if (this.often(dt, 5)) f.puff('flame', x - 0.05, 3.7, z + s * 0.75, { vy: 1.6, size: 0.42, grow: 0.4, life: 0.6, color: '#ff7a22', glow: 0.9, tall: 1.6 }); if (this.often(dt, 1.2)) up(x + 0.6, 5.6, z + R(-1, 1), 0.45, '#3a302c'); if (rich && this.often(dt, 1.5)) f.sparks(x, 4, z + pick([-0.75, 0.75]), SPARK, 1, 1.8, { up: 1.4 }); }
    else if (v.clan === 'mage') { if (this.often(dt, 2.2)) up(x + 2.9, 5.6, z + pick([-1.3, 1.3]), 0.4, pick(['#a3ad78', '#8ea598'])); if (rich && this.often(dt, 0.7)) f.bolt([x + 1.5, 5.9, z], [x + 0.7, 3.8, z + pick([-2.35, 2.35])], '#9fe6da', 0.035, 0.13, 0.35); }
    else if (v.clan === 'dwarf') { for (const s of [-1, 1]) { if (this.often(dt, 1.8)) up(x + 0.9, 6.4, z + s * 2.55, 0.45, '#4a4440', 0.42); if (rich && this.often(dt, 1.2)) f.sparks(x + 0.9, 6.3, z + s * 2.55, SPARK, 1, 2.2, { up: 1.4 }); } }
    else if (this.often(dt, 1.3)) up(x + 0.6, 7, z + pick([-1.95, 1.95]), 0.36, '#5a5450', 0.32);
  }
  work(e, up) { // built, sold, improved or raised a level: masons at work, not magic
    const { x, z } = e.tower, f = this.fx, c = CLANS[this.view.clan].color, [soil] = this.earth(), top = this.muzzle(e.tower, 0)[1];
    if (up !== 1) { this.dust(x, z, up ? 1.8 : 1.4); this.debris(x, 0.4, z, soil, 4, 0.08, 2.2, 3.4); this.debris(x, 0.6, z, '#8d8476', 5, 0.09, 2.4, 4); this.debris(x, 0.6, z, '#7a5a3c', 3, 0.05, 2.2, 4, { long: 3 }); if (!up) return; }
    for (let i = 0; i < (up === 2 ? 3 : 1); i++) f.after(i * 0.13, () => { const a = R(TAU); f.sparks(x + Math.cos(a) * 0.4, top * R(0.5, 1), z + Math.sin(a) * 0.4, SPARK, 7, 4, { up: 0.9 }); }); this.flash(x, top, z, '#ffe2b0', 0.7, 0.15);
    if (up < 2) return; f.mark('glow', x, z, 3.4, c, 1.6, { alpha: 0.4 }); f.light(x, 2.5, z, c, 34); this.view.shake = Math.max(this.view.shake, 0.08); // the finished work shines for a moment
    this.ringOf(10, x, z, 0.8, (a, b, q, i) => f.after(0.1 + i * 0.03, () => f.puff('mote', a, R(0.3, top), b, { vx: R(-0.2, 0.4), vy: R(0.8, 1.8), size: 0.15, life: R(0.9, 1.5), color: i % 3 ? '#ffe2b0' : c, glow: 1 }))); this.smoke(x, 0.6, z, this.earth()[1], 4, 0.5, 1.6, { alpha: 0.35, life: 1.4 });
  }
  leak(at) { const f = this.fx, [x, z] = at, v = this.view; v.shake = Math.max(v.shake, 0.35); v.guard = 1; this.flash(x, 1.4, z, '#ff9a6a', 1.6, 0.14); this.debris(x, 2, z, '#a59e8e', 9, 0.14, 3.5, 4); f.sparks(x, 1.4, z, SPARK, 10, 6); this.dust(x, z, 1.6); this.smoke(x, 1, z, '#8f897b', 5, 0.6, 1.4); }

  /* ---------- clan powers ---------- */
  // Each builds up, lands and leaves something behind; the rules apply at once, so the first hits land within a blink. The most striking moments of the game, made of light, dust, fire and weather.
  power(e) {
    const f = this.fx, v = this.view, foes = [...v.creeps.values()].map(c => c.root.position), roads = v.map.paths, low = f.level.rich < 1 || f.calm, mid = f.level.rich < 2, [soil, dust] = this.earth(), [gx, gz] = v.gateAt;
    const along = (step, fn) => roads.forEach(p => { let gone = 0; for (let i = 1; i < p.pts.length; i++) { const [a, b] = [p.pts[i - 1], p.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = (step - gone % step) % step; d < L; d += step) fn(a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, (gone + d) / p.total, (b[0] - a[0]) / L, (b[1] - a[1]) / L); gone += L; } });
    const gap = (hi, md, lo) => (low ? lo : mid ? md : hi) * (roads.length > 1 ? 1.5 : 1);
    if (e.clan === 'elf') { // the sky darkens with arrows; they fall along the road and stand in the ground
      const arrow = (x, y, z, stand) => { const a = [x - 3.2 + R(-0.3, 0.3), y + 13, z - 2.4]; f.ribbon([[x - (x - a[0]) * 0.32, y + (a[1] - y) * 0.32, z - (z - a[2]) * 0.32], [x, y, z]], '#f2f6ec', 0.035, 0.13, { alpha: 0.8 }); if (stand) { f.spike(x, z, R(0.6, 0.85), '#8a6a48', 1.6, 0.32, 0.03); this.smoke(x, 0.15, z, dust, 1, 0.16, 0.5, { alpha: 0.4, life: 0.6 }); } };
      for (const p of foes) for (let i = 0; i < (low ? 1 : 3); i++) f.after(i * 0.11 + R(0.07), () => { arrow(p.x + R(-0.4, 0.4), p.y + 0.4, p.z + R(-0.4, 0.4)); if (i === 0) this.smoke(p.x, p.y + 0.5, p.z, '#a8967c', 1, 0.24, 0.8, { alpha: 0.35 }); });
      along(gap(0.9, 1.5, 3.2), (x, z, k) => f.after(0.1 + k * 0.9 + R(0.1), () => arrow(x + R(-0.9, 0.9), 0.1, z + R(-0.9, 0.9), true)));
      along(gap(3, 5, 9), (x, z, k) => f.after(k * 0.9, () => { f.puff('haze', x, 1, z, { vx: 0.6, vy: 0.2, size: 1.3, grow: 1.8, life: 1.8, color: '#a9cfae', alpha: 0.24, glow: 0.35 }); for (let i = f.many(3); i-- > 0;) f.puff('leaf', x + R(-1, 1), R(2, 5), z + R(-1, 1), { vx: R(0.5, 1.6), vz: R(-0.4, 0.4), vy: -1.2, size: 0.16, grow: 1, life: 2.4, color: pick(['#eef2e8', '#9fbf8a', '#7f9a62']), spin: R(-4, 4) }); }));
    }
    if (e.clan === 'human') { // horns at the gate: fires are lit from the gate outwards, and every tower takes flame
      this.rally = 9; f.light(gx, 3, gz, '#ffcf8a', 80); this.flash(gx, 2.6, gz, '#ffe2b0', 3, 0.5); for (let i = 0; i < 2; i++) f.after(i * 0.25, () => f.mark('blow', gx, gz, 24 - i * 6, dust, 1.7, { from: 0.06, glow: 0, alpha: 0.5 - i * 0.15 })); this.ringOf(12, gx, gz, 1.2, (a, b, q) => f.puff('smoke', a, 0.3, b, { vx: Math.cos(q) * 7, vz: Math.sin(q) * 7, vy: 0.4, drag: 1.4, size: 0.6, grow: 2.6, life: 1.4, color: dust, alpha: 0.42 }));
      for (const t of v.towers.values()) { const p = t.root.position; f.after(0.1 + Math.hypot(p.x - gx, p.z - gz) * 0.035, () => { f.light(p.x, 1.5, p.z, '#ffb45a', 36); f.mark('glow', p.x, p.z, 3, '#ffb45a', 1.6, { alpha: 0.4 }); this.ringOf(low ? 4 : 9, p.x, p.z, 0.95, (a, b) => f.puff('flame', a, 0.35, b, { vy: R(1.4, 3), size: R(0.45, 0.75), grow: 0.8, life: R(0.6, 1), color: '#ff9a3a', glow: 0.8, tall: 1.5 })); f.sparks(p.x, 0.8, p.z, SPARK, 14, 5, { up: 1.6, life: 1.6 }); if (!low) this.column(p.x, 1.6, p.z, 0.5, 2, '#6a625a', 0.3); }); }
    }
    if (e.clan === 'ogre') { // the road splits from the gate back to the cave
      v.shake = 1; f.after(0.7, () => { v.shake = Math.max(v.shake, 0.6); });
      along(gap(2, 2.8, 4.8), (x, z, k, dx, dz) => f.after((1 - k) * 0.6, () => { f.mark('rift', x, z, 2.7, '#ff6a1c', 4.2, { glow: 0, from: 0.8 }); for (const s of [-1, 1]) f.spike(x - dz * s * R(0.6, 1.2), z + dx * s * R(0.6, 1.2), R(0.7, 1.7), pick(['#6e5a48', '#5a4a40', '#7d6a56']), R(1, 1.6), 0.6); this.plume(x, z, 2, dust, 1.3); this.debris(x, 0.3, z, soil, 3, 0.14, 3, 8); if (R() < 0.6) this.dust(x, z, 1.7); if (!low && R() < 0.5) f.after(0.1, () => this.column(x, 0.8, z, 0.8, 1, '#5a4a40', 0.42)); if (R() < 0.35) { this.flames(x, 0.1, z, 3, 0.42, '#ff7a22', 0.3); f.sparks(x, 0.3, z, SPARK, 5, 5, { up: 1.3 }); } }));
      for (const p of foes) if (p.y < 2) this.debris(p.x, 0.2, p.z, soil, 4, 0.12, 2.6, 7);
    }
    if (e.clan === 'mage') { // low clouds gather over the road and burst into acid rain
      const drop = (x, y, z, w = 1) => f.ribbon([[x - 0.35, y + 4.6, z - 0.2], [x, y, z]], '#cfd99a', 0.022 * w, 0.17, { alpha: 0.55, glow: 0.6 });
      along(gap(2, 3, 5.4), (x, z, k) => { f.after(k * 0.3, () => f.puff('smoke', x + R(-0.8, 0.8), 5.6, z + R(-0.8, 0.8), { vx: 0.4, vy: 0.08, size: 2, grow: 1.6, life: 2.6, color: pick(['#5a6152', '#6d7464', '#4c534a']), alpha: 0.46, spin: R(-0.2, 0.2) }));
        for (let i = 0; i < (low ? 2 : mid ? 4 : 7); i++) f.after(0.35 + k * 0.4 + i * 0.16 + R(0.12), () => { const u = x + R(-1.1, 1.1), w = z + R(-1.1, 1.1); drop(u, 0.1, w); if (i % 3 === 0) f.puff('drop', u, 0.15, w, { vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), vy: 1.6, g: 9, size: 0.05, life: 0.35, color: '#b4cc48', glow: 0.2 }); });
        if (R() < 0.6) f.after(0.6 + k * 0.4, () => { f.mark('splash', x + R(-0.5, 0.5), z + R(-0.5, 0.5), R(0.7, 1.3), '#6a7a2c', 3.4, { glow: 0, from: 0.4 }); f.puff('smoke', x, 0.3, z, { vx: 0.3, vy: 0.6, size: 0.9, grow: 2.4, life: 2, color: '#a8ae8a', alpha: 0.24 }); }); if (R() < 0.12 && !f.calm) f.after(0.4 + R(0.8), () => { f.bolt([x + R(-1, 1), 5.6, z], [x, 0.1, z], '#cfe0b0', 0.05, 0.16, 0.7); f.light(x, 1, z, '#dfe8c0', 30); }); });
      for (const c of v.creeps.values()) { c.held = 'fume'; c.heldAt = v.time + 5; } for (const p of foes.slice(0, 30)) f.after(0.3 + R(0.2), () => { drop(p.x, p.y + 0.6, p.z, 1.4); this.ringOf(4, p.x, p.z, 0.1, (a, b, q) => f.puff('drop', a, p.y + 0.7, b, { vx: Math.cos(q) * 1.4, vz: Math.sin(q) * 1.4, vy: 2, g: 10, size: 0.06, life: 0.5, color: '#b4cc48', glow: 0.25 })); });
    }
    if (e.clan === 'dwarf') { // the guns in the mountain open fire
      v.shake = 0.6; f.after(0.35, () => { v.shake = Math.max(v.shake, 0.9); }); for (let i = 0; i < 4; i++) f.after(i * 0.08, () => this.powder([gx + 0.7, 6.5, gz + (i % 2 ? 1 : -1) * 2.55], [-0.75, 0.66, 0], 2.6, 6));
      const shell = (x, y, z, r, wait) => f.after(wait, () => { f.ribbon([[x + 2.2, y + 9, z - 1.2], [x + 0.9, y + 3.6, z - 0.5], [x, y, z]], '#ffcf98', 0.05, 0.13, { alpha: 0.9 }); f.after(0.08, () => this.explode(x, y, z, r, { land: y < 2, k: 0.75, fire: 3 })); });
      foes.forEach((p, n) => shell(p.x, p.y + 0.3, p.z, 1.7, n * 0.03)); along(gap(3.4, 4.8, 8), (x, z, k) => shell(x + R(-1, 1), 0.1, z + R(-1, 1), 2.2, 0.1 + (1 - k) * 0.8));
    }
    if (e.clan === 'veil') { // night runs down the road, and what lives in it drives the living back to the cave
      along(gap(1.9, 2.8, 5), (x, z, k, dx, dz) => f.after(0.05 + (1 - k) * 0.7, () => { f.puff('smoke', x + R(-0.5, 0.5), 0.5, z + R(-0.5, 0.5), { vx: -dx * 4, vz: -dz * 4, vy: 0.15, drag: 0.9, size: 1.25, grow: 2.3, life: 2.4, color: '#262130', alpha: 0.52, spin: R(-0.5, 0.5) }); f.puff('haze', x + R(-0.6, 0.6), R(0.4, 1.2), z + R(-0.6, 0.6), { vx: -dx * 5, vz: -dz * 5, vy: 0.2, drag: 0.8, size: 1.1, grow: 2.1, life: 1.9, color: '#6a5690', alpha: 0.28, glow: 0.25 }); if (!low && R() < 0.35) f.puff('soul', x, R(0.8, 1.6), z, { vx: -dx * 6, vz: -dz * 6, vy: 0.3, size: 0.5, grow: 0.8, life: 1.2, color: '#b09ad0', alpha: 0.6, glow: 0.6 }); }));
      f.mark('blow', 0, 0, 20, '#3a3246', 1.8, { from: 0.1, glow: 0, alpha: 0.45 }); for (const p of foes.slice(0, 24)) f.puff('shade', p.x, p.y + 1.5, p.z, { vy: 0.9, size: 0.65, grow: 1.5, life: 0.9, color: '#8f7cb0', alpha: 0.6, glow: 0.3 });
    }
  }
}
