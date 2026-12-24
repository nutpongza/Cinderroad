// The lavish layer of the realistic edition: magic circles, orbs, domes, storms and pillars on top of the plain effects in battle.js.
// Every tower has its own shape in three beats: it gathers power, lets go, and leaves something behind. Calm mode and the lower graphics levels thin it out.
import { Battle } from './battle.js';
import { CLANS } from './data.js';
import { SHELL, MARK } from './fx.js';

const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), TAU = Math.PI * 2, pick = list => list[Math.floor(Math.random() * list.length)];
const AURA = { elf: ['#6fffb8', '#e8fff2'], human: ['#ffc24a', '#fff2cc'], ogre: ['#ff6a22', '#ffd08a'], veil: ['#a050ff', '#ecc8ff'], mage: ['#8cf03a', '#f0ffb0'], dwarf: ['#ff9a30', '#ffe2b0'] };
const TONE = { // tower: main colour, hot colour
  moonbow: ['#4fffa0', '#eafff2'], thorn: ['#5fe07a', '#d8ffb0'], star: ['#8ff8d0', '#ffffff'], longwatch: ['#5fffc0', '#ffffff'], moonwell: ['#7fd8ff', '#ffffff'], hawk: ['#fff0c0', '#ffffff'],
  crossbow: ['#ffb050', '#fff0d0'], lancer: ['#ffd070', '#ffffff'], chapel: ['#ffd070', '#fff8e0'], mortar: ['#ff9030', '#fff0c0'], volley: ['#ffe0a0', '#ffffff'], toll: ['#ffc830', '#fff4c0'],
  hurler: ['#ff6a22', '#ffe0a0'], brute: ['#ff7a30', '#ffd8a0'], drum: ['#ff8a40', '#ffe0b0'], furnace: ['#ff5a14', '#ffe08a'], tar: ['#ff4a2a', '#ffc0a0'], shaman: ['#58b4ff', '#e8f6ff'],
  wisp: ['#40f080', '#e0ffe8'], bone: ['#60ffa0', '#ffffff'], hex: ['#ff3ab0', '#ffe0f4'], reaper: ['#50e880', '#e0ffe0'], banshee: ['#a848ff', '#f0d8ff'], headsman: ['#ff2a48', '#ffe0e0'],
  vial: ['#b0ff30', '#f4ffd0'], censer: ['#a8e03a', '#f0ffb0'], needler: ['#c8e8ff', '#ffffff'], vat: ['#a0ff40', '#f0ffd0'], still: ['#40ffd0', '#eafffa'], crucible: ['#ffb030', '#fff4d0'],
  rivet: ['#ff9a3a', '#fff0d0'], hammer: ['#ff9a4a', '#ffe8c8'], smith: ['#60c8ff', '#ecfaff'], pipe: ['#ff7a1a', '#fff0b0'], bombard: ['#ff8020', '#fff0c0'], breaker: ['#ffb050', '#fff4dc'],
};
const BOSS = { vorrakh: ['dome', '#7ff0d8'], ithrune: ['storm', '#58d8f0'], aldous: ['wall', '#ff3a4a'], azhgar: ['storm', '#ff5a1a'], gorrund: ['wall', '#ff8a3a'], grull: ['storm', '#c89a60'], greymaw: ['storm', '#a8a0c0'], delver: ['wall', '#ffb050'], brokk: ['wall', '#ff9a30'], azoth: ['storm', '#a8f03a'] };
const LAND = { vorrakh: ['rime', '#a8d4d0', 0.1, 0], ithrune: ['mire', '#2a4648', 0, 0], wyrm: ['mire', '#2c4a4c', 0, 0], azhgar: ['blight', '#ff5a14', 0, 1], aldous: ['blight', '#c02030', 0, 0.55], azoth: ['blight', '#7fb020', 0, 0.6] }, EARTH = ['blight', '#6a5a48', 0, 0]; // what the ground around a boss turns into: mark, colour, glow, how brightly its cracks shine
const HUSH = { veil: 0.3 }, hush = clan => HUSH[clan] || 0.5; // how strongly each clan's circles show. The circles are an accent under the towers, not the main thing on the board
const lin = {}; const colour = c => lin[c] ??= (n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2))(parseInt(c.slice(1), 16));

export class Arcane extends Battle {
  /* ---------- shapes ---------- */
  circle(x, z, size, color, life, o = {}) { this.fx.mark(this.view.clan, x, z, size, color, life, { ...o, alpha: (o.alpha || 1) * 0.62 * hush(this.view.clan) }); }
  gather(x, y, z, color, n, reach, life = 0.28) { for (let i = this.fx.many(n); i-- > 0;) { const a = R(TAU), e = R(-0.6, 1), r = reach * R(0.7, 1), u = [Math.cos(a) * r, e * r, Math.sin(a) * r]; this.fx.puff('star', x + u[0], y + u[1], z + u[2], { vx: -u[0] / life, vy: -u[1] / life, vz: -u[2] / life, size: 0.22, grow: 0.5, life, color, glow: 1 }); } } // light drawn inwards
  helix(x, z, r, h, color, n = 2, life = 0.8, w = 0.14, turns = 1.6) { const o = R(TAU); for (let k = 0; k < n; k++) { const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, a = o + k * TAU / n + u * turns * TAU, q = r * (1 - u * 0.65); pts.push([x + Math.cos(a) * q, 0.1 + u * h, z + Math.sin(a) * q]); } this.fx.ribbon(pts, color, w, life, { taper: 0.75 }); } }
  nova(x, y, z, r, color, life = 0.45) { this.fx.shell('nova', x, y, z, r, color, life, { from: 0.25 }); }
  bloom(x, y, z, color, size) { this.fx.puff('flare', x, y, z, { size, grow: 1.35, life: 0.2, color, glow: 1 }); }
  crystals(x, z, r, n, color, h, life = 0.9) { this.ringOf(n, x, z, r, (a, b) => this.fx.spike(a, b, h * R(0.6, 1.1), color, life * R(0.8, 1.1), 0.45)); }
  runesUp(x, z, r, n, color, h = 1.6) { this.ringOf(n, x, z, r, (a, b) => this.fx.puff('rune', a, 0.3, b, { vy: h * R(0.7, 1.1), size: 0.2, grow: 1, life: 1, color, glow: 1 })); }

  /* ---------- towers ---------- */
  fire(e) {
    super.fire(e); const t = e.tower, f = this.fx, [c, hot] = TONE[t.type], [x, y, z] = this.muzzle(t), lv = t.level, k = 0.8 + lv * 0.2, far = t.form.attack; if (t.form.rate > 1.6) { if (this.often(1, 0.5)) this.bloom(x, y, z, c, 0.55 * k); return; } // fast guns stay light
    if (far === 'pulse') return this.wave(t, c, hot, k);
    if (far === 'melee') return this.cut(t, e, c, hot, k);
    this.bloom(x, y, z, c, 1.15 * k); if (lv > 2) this.circle(t.x, t.z, 1.35 * k, c, 0.75, { alpha: 0.75 });
    if (['moonbow', 'star', 'moonwell', 'hex', 'bone', 'still', 'shaman', 'crucible', 'longwatch', 'toll'].includes(t.type)) this.gather(x, y, z, hot, 5, 0.9 * k);
    if (t.type === 'hex') f.puff('orb', x, y, z, { size: 0.42 * k, grow: 1.5, life: 0.3, color: c, glow: 1 });
    if (t.type === 'longwatch') { const Y = e.air ? 3 : 0.7; f.ribbon([[x, y, z], [(x + e.x) / 2, (y + Y) / 2, (z + e.z) / 2], [e.x, Y, e.z]], c, 0.12 * k, 0.5, { kind: 5, alpha: 0.8 }); }
    if (t.type === 'mortar' || t.type === 'bombard') { f.mark('wave', t.x, t.z, 2.4, c, 0.45, { from: 0.2, alpha: 0.6 }); this.nova(x, y + 0.2, z, 0.8 * k, c, 0.28); }
  }
  cut(t, e, c, hot, k) {
    const f = this.fx, { x, z } = e, y = e.air ? 3 : 0.8, a = Math.atan2(x - t.x, z - t.z);
    if (t.type === 'wisp') { const m = this.muzzle(t, 0.2); f.ribbon([m, [(m[0] + x) / 2, (m[1] + y) / 2 + 0.5, (m[2] + z) / 2], [x, y, z]], c, 0.34 * k, 0.5, { kind: 5 }); f.puff('orb', ...m, { size: 0.4 * k, grow: 1.3, life: 0.45, color: c, glow: 1 }); f.mark('vortex', x, z, 1.1 * k, c, 0.6, { alpha: 0.8 }); return; }
    if (t.type === 'lancer') { for (const s of [-1, 0, 1]) { const q = a + s * 0.32; f.ribbon([[t.x, 1.4, t.z], [t.x + Math.sin(q) * 2, 1.1, t.z + Math.cos(q) * 2], [t.x + Math.sin(q) * 4, 0.6, t.z + Math.cos(q) * 4]], s ? c : hot, 0.17 * k, 0.26, { kind: 4 }); } f.shaft(x, z, c, 0.5 * k, 7, 0.4); this.circle(x, z, 1.2 * k, c, 0.5); }
    else if (t.type === 'headsman') { f.mark('slash', x, z, 2.1 * k, c, 0.42, { y: 1 }); this.crystals(x, z, 0.7, 5, '#5a0a18', 0.9 * k, 0.6); f.puff('shade', x, 1.7, z, { vy: 1, size: 0.8 * k, grow: 1.5, life: 0.6, color: '#ff5068', alpha: 0.7, glow: 0.6 }); }
    else if (t.type === 'vat') { f.mark('vortex', x, z, 1.3 * k, c, 0.6); this.helix(x, z, 0.8, 1.8, c, 3, 0.4, 0.13, 0.7); }
    else { this.crystals(x, z, 0.8 * k, 6, '#c07030', 1 * k, 0.6); this.nova(x, 0.4, z, 1.1 * k, c, 0.3); const A = [t.x, 3 * k, t.z]; f.bolt(A, [x, 0.4, z], '#ffd890', 0.1, 0.2, 0.35); }
    this.bloom(x, y, z, hot, 1.1 * k);
  }
  wave(t, c, hot, k) {
    const f = this.fx, { x, z } = t, r = t.stats.range; this.circle(x, z, r * 0.8, c, 0.8, { alpha: 0.45 });
    if (t.type === 'thorn') { this.helix(x, z, r * 0.45, 2.4 * k, '#3f8f4a', 3, 0.8, 0.13, 0.8); this.ringOf(8, x, z, r * 0.6, (a, b) => f.puff('leaf', a, 0.3, b, { vx: R(-1, 1), vz: R(-1, 1), vy: R(1.2, 2.4), g: 1, size: 0.17, life: 1.2, color: pick(['#8fff9a', '#e8fff0']), glow: 0.6, spin: 4 })); }
    else if (t.type === 'chapel') { f.shell('pillar', x, 0, z, 0.9 * k, c, 0.6, { tall: 8 }); f.shell('dome', x, 0, z, r * 0.9, c, 0.6, { from: 0.15, tall: 0.5, alpha: 0.55 }); this.runesUp(x, z, r * 0.55, 6, hot); }
    else if (t.type === 'volley') { f.shell('storm', x, 0.1, z, 1.7 * k, '#ffb050', 0.7, { tall: 2, alpha: 0.9 }); f.shell('nova', x, 0.2, z, r * 0.85, c, 0.5, { from: 0.15, tall: 0.35 }); }
    else if (t.type === 'brute') { this.nova(x, 0.2, z, r * 0.55, '#ff8a40', 0.35); this.crystals(x, z, r * 0.55, 8, '#c8501a', 0.9 * k, 0.6); }
    else if (t.type === 'drum') { for (let i = 0; i < 2; i++) f.after(i * 0.13, () => f.shell('dome', x, 0.2, z, r * (0.7 + i * 0.25), c, 0.45, { from: 0.15, tall: 0.35, alpha: 0.6 })); this.runesUp(x, z, 1.1, 4, hot, 2.2); }
    else if (t.type === 'censer') { f.mark('vortex', x, z, r * 0.7, c, 0.9, { alpha: 0.2 }); f.shell('storm', x, 0, z, 1.4 * k, c, 0.9, { tall: 1.8, alpha: 0.6 }); this.runesUp(x, z, r * 0.5, 4, hot); }
    else if (t.type === 'hammer') { this.nova(x, 0.2, z, r * 0.6, c, 0.35); this.crystals(x, z, r * 0.5, 7, '#e07820', 0.8 * k, 0.55); this.bloom(x, 0.8, z, hot, 1.7 * k); }
    else if (t.type === 'smith') { f.shell('wall', x, 0, z, r * 0.6, c, 1, { tall: 0.3, alpha: 0.8 }); this.crystals(x, z, r * 0.75, 7, '#58b8f0', 0.8 * k, 0.9); this.bloom(x, 1.7, z, hot, 1.4 * k); }
    else if (t.type === 'reaper') { f.mark('vortex', x, z, r * 0.6, '#2fae58', 0.8, { alpha: 0.3 }); this.ringOf(4, x, z, r * 0.5, (a, b) => f.puff('shade', a, 0.8, b, { vy: 1.1, size: 0.6, grow: 1.4, life: 0.9, color: '#7affa0', alpha: 0.65, glow: 0.6 })); }
    else if (t.type === 'banshee') { f.shell('storm', x, 0.1, z, 1.6 * k, c, 0.8, { tall: 2.2, alpha: 0.9 }); f.shell('nova', x, 0.3, z, r * 0.8, c, 0.55, { from: 0.15, tall: 0.4 }); f.puff('shade', x, 3.1, z, { vy: 0.7, size: 1.1 * k, grow: 1.5, life: 0.8, color: '#c890ff', alpha: 0.8, glow: 0.7 }); }
  }
  pierce(e) {
    super.pierce(e); const t = e.tower, f = this.fx, a = this.muzzle(t), b = [e.x, 0.7, e.z], [c, hot] = TONE[t.type], k = 0.8 + t.level * 0.2; this.bloom(...a, hot, 1.6 * k);
    if (t.type === 'pipe') { f.ribbon([a, [(a[0] + b[0]) / 2, a[1] * 0.6 + 0.35, (a[2] + b[2]) / 2], b], c, 0.95 * k, 0.42, { kind: 4 }); f.after(0.1, () => this.nova(...b, 1.1 * k, c, 0.35)); return; }
    f.ribbon([a, b], c, 0.5 * k, 0.6, { kind: 5 }); f.ribbon([a, b], c, 0.8 * k, 0.32, { kind: 4, alpha: 0.6 });
    f.puff('orb', ...a, { size: 0.5 * k, grow: 1.6, life: 0.4, color: c, glow: 1 }); this.circle(t.x, t.z, 1.4 * k, c, 0.8);
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.min(7, Math.ceil(L / 1.6)); for (let i = 1; i <= n; i++) { const u = i / n, x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u; f.after(u * 0.12, () => t.type === 'bone' ? f.spike(x + R(-0.3, 0.3), z + R(-0.3, 0.3), R(0.5, 1), '#e8ffe8', 0.7, 0.6) : f.mark('ring', x, z, 0.8, c, 0.4, { from: 0.2 })); }
  }
  chain(e) {
    super.chain(e); const f = this.fx, t = e.tower, [c, hot] = TONE[t.type], k = 0.8 + t.level * 0.2, p = e.pts; this.circle(t.x, t.z, 1.3 * k, c, 0.7, { alpha: 0.8 });
    if (p[0]) { f.puff('orb', p[0][0], p[0][2], p[0][1], { size: 0.46 * k, grow: 1.3, life: 0.35, color: c, glow: 1 }); this.bloom(p[0][0], p[0][2], p[0][1], hot, 1.3 * k); }
    for (let i = 1; i < p.length; i++) { const [x, z, y] = p[i], a = p[i - 1]; f.after((i - 1) * 0.05, () => { if (t.type === 'star') f.ribbon([[a[0], a[2], a[1]], [(a[0] + x) / 2, Math.max(a[2], y) + 0.9, (a[1] + z) / 2], [x, y, z]], c, 0.32, 0.5, { kind: 5 }); else { f.bolt([x + R(-1.4, 1.4), 7, z + R(-1.4, 1.4)], [x, y, z], c, 0.13, 0.22, 0.7); this.nova(x, y, z, 0.7 * k, c, 0.3); } this.bloom(x, y, z, hot, 1 * k); }); }
  }
  blast(e) {
    super.blast(e); const f = this.fx, t = e.tower, [c, hot] = TONE[t.type], { x, z, r } = e, y = e.air ? 3 : 0.3, land = !e.air, k = 0.8 + t.level * 0.2;
    this.nova(x, y, z, r * 0.95, c, 0.42); this.bloom(x, y + 0.5, z, hot, r * 0.95); if (!land) return;
    if (t.type === 'mortar') { this.circle(x, z, r * 1.15, c, 1.3); f.shell('pillar', x, 0, z, r * 0.36, '#ffc060', 0.55, { tall: 9 }); this.helix(x, z, r * 0.7, 3.4, hot, 2, 0.6, 0.13); }
    else if (t.type === 'bombard') { this.circle(x, z, r * 1.1, c, 1.2, { alpha: 0.7 }); this.crystals(x, z, r * 0.6, 8, '#ff7a1a', 1.3 * k, 0.8); f.shell('storm', x, 0, z, r * 0.6, '#ff7a22', 0.7, { tall: 2.4 }); }
    else if (t.type === 'crucible') { f.shell('storm', x, 0, z, r * 0.75, c, 1, { tall: 2.8 }); this.runesUp(x, z, r * 0.7, 8, hot, 2.4); this.helix(x, z, r * 0.8, 4, pick(['#ff7ad0', '#5fffd0']), 3, 0.8, 0.14); }
    else if (t.type === 'hex') { f.mark('vortex', x, z, r, c, 0.9, { alpha: 0.4 }); f.shell('wall', x, 0, z, r * 0.6, c, 0.7, { tall: 0.6, alpha: 0.5 }); f.puff('portal', x, 1.5, z, { size: r * 0.5, grow: 1.4, life: 0.6, color: c, glow: 0.3 }); }
    else if (t.type === 'vial') { f.mark('vortex', x, z, r, c, 1.2, { alpha: 0.6 }); for (let i = f.many(4); i-- > 0;) f.puff('orb', x + R(-r, r) * 0.5, 0.2, z + R(-r, r) * 0.5, { vy: R(0.8, 1.7), size: R(0.12, 0.26), grow: 1.5, life: R(0.5, 0.9), color: c, glow: 0.8 }); }
    else f.shell('storm', x, 0, z, r * 0.6, c, 0.6, { tall: 1.9 });
  }
  impact(kind, x, y, z, color, k, c) {
    super.impact(kind, x, y, z, color, k, c); const f = this.fx; if (kind === 'steel' || kind === 'coin' && this.often(1, 0.5)) return;
    this.bloom(x, y, z, color, 0.95 * k); this.nova(x, y, z, 0.62 * k, color, 0.3);
    if (kind === 'spore' && y < 2) f.mark('elf', x, z, 0.95 * k, color, 0.7); else if (kind === 'soul' && y < 2) f.mark('vortex', x, z, 0.9 * k, color, 0.6);
    else if (kind === 'coin') this.helix(x, z, 0.45, 1.8, '#ffd75e', 2, 0.45, 0.08); else if (kind === 'claw') f.puff('flare', x, y, z, { size: 1, grow: 0.6, life: 0.25, color: '#fff4d8', glow: 1, rot: R(-0.6, 0.6) });
    else if (kind === 'glint') for (let i = 0; i < 4; i++) { const a = R(TAU); f.ribbon([[x, y, z], [x + Math.cos(a) * 1.1, y + R(-0.3, 0.8), z + Math.sin(a) * 1.1]], color, 0.09, 0.24, { taper: 0.9 }); }
  }
  flight(s, o) {
    super.flight(s, o); const st = o.style, f = this.fx, p = o.position, k = 0.85 + s.tower.level * 0.15;
    if (st.lit === 'orb') { f.now('glow', p.x, p.y, p.z, 0.95 * k, st.c, 0.6); f.now('orb', p.x, p.y, p.z, (st.orb || 0.3) * k, st.c, 1, 1, s.id * 0.37 % 1); if (this.often(1 / 60, 14)) f.puff('star', p.x, p.y, p.z, { vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), vy: R(-0.4, 0.6), size: 0.17, grow: 0.3, life: 0.5, color: st.c, glow: 1 }); }
  }
  towerIdle(t, v, dt) {
    super.towerIdle(t, v, dt); const f = this.fx, [c, hot] = TONE[t.type], lv = t.level, [a] = AURA[this.view.clan]; // the clan's circle turns under every tower and wakes when it fires
    f.mb.put(t.x, 0.135, t.z, 1.12 + lv * 0.07, colour(a), (0.04 + lv * 0.035 + (v.kick || 0) * 0.16) * hush(this.view.clan) * 1.3, MARK[this.view.clan], 0.4, t.id * 0.13 % 1, 1);
    if (lv > 2) { f.sb.put(t.x, 0.1, t.z, 1.12, colour(c), 0.36 * hush(this.view.clan), SHELL.wall, 0.3, t.id * 0.37 % 1, 1, 0, 0.62); if (this.often(dt, 1.2)) f.puff('rune', t.x + R(-1, 1), 0.4, t.z + R(-1, 1), { vy: R(0.6, 1), size: 0.17, grow: 1, life: 1.7, color: hot, glow: 1 }); }
    if (['star', 'moonwell', 'hex', 'wisp', 'bone', 'shaman', 'still', 'smith', 'chapel', 'crucible'].includes(t.type) && this.often(dt, 1.6)) { const u = this.muzzle(t, 0); this.gather(...u, c, 2, 0.8, 0.6); }
  }

  /* ---------- the field ---------- */
  core(dt) {
    super.core(dt); const v = this.view, f = this.fx, [x, z] = v.gateAt, [c, hot] = AURA[v.clan], T = v.time; v.guard = Math.max(0, (v.guard || 0) - dt * 0.8);
    f.mb.put(x + 1.2, 0.14, z, 4.6, colour(c), 0.3 * Math.min(1, hush(v.clan) * 1.6), MARK[v.clan], 0.4, 0.2, 1); f.sb.put(x + 1.2, 0, z, 4.7, colour(v.guard > 0.05 ? '#ff5a45' : c), 0.13 + v.guard * 0.7, SHELL.dome, 0.3 + (T * 0.09) % 0.3, 0.3, 1, 0, 0.95); f.sb.put(x + 1.2, 0, z, 0.7, colour(c), 0.26, SHELL.pillar, 0.3, 0.6, 1, 0, 26);
    for (const { pts: [q] } of v.map.paths) { // the way in: a torn portal in the mouth of the cave
      const wake = v.creeps.size ? 1 : 0.7; f.now('portal', q[0] + 0.5, 1.5, q[1], 1.75 + Math.sin(T * 1.7) * 0.05, '#ff4a2a', wake, 0.25, 0.4, 0, 1.05); f.mb.put(q[0] + 1.3, 0.14, q[1], 2.3, colour('#ff3a1a'), 0.4 * wake, MARK.vortex, 0.4, 0.7, 1);
      if (this.often(dt, 4)) f.puff('star', q[0] + 0.6, R(0.4, 2.6), q[1] + R(-1.3, 1.3), { vx: R(0.6, 1.8), vy: R(0.2, 1), size: 0.18, grow: 0.3, life: 1.1, color: pick(['#ff7a3a', '#ff3a4a', '#ffc060']), glow: 1 });
    }
    if (this.often(dt, 9)) f.puff(R() < 0.75 ? 'star' : 'glow', R(-22, 22), R(0.3, 2.4), R(-14, 14), { vx: R(-0.25, 0.25), vz: R(-0.25, 0.25), vy: R(0.08, 0.4), size: R(0.1, 0.2), grow: 1, life: R(2.5, 4.5), color: R() < 0.6 ? c : hot, alpha: 0.85, glow: 1 }); // loose magic in the air
  }
  work(e, up) {
    super.work(e, up); const { x, z } = e.tower, f = this.fx, [c, hot] = AURA[this.view.clan]; this.circle(x, z, up === 2 ? 2.9 : 2.2, c, up === 2 ? 1.8 : 1.1);
    if (!up) { f.shell('pillar', x, 0, z, 0.9, c, 0.6, { tall: 6 }); this.helix(x, z, 1.2, 2.8, hot, 2, 0.7, 0.1); return; }
    this.runesUp(x, z, 1.1, 7, hot, 2.4); if (up < 2) return;
    f.shell('wall', x, 0, z, 1.5, c, 1.5, { tall: 1.5 }); f.shell('pillar', x, 0, z, 1.1, c, 1, { tall: 10 }); this.helix(x, z, 1.7, 5, hot, 3, 1, 0.16, 2); f.after(0.25, () => this.nova(x, 1, z, 2.6, c, 0.6)); this.bloom(x, 2, z, hot, 3);
  }
  leak(at) { super.leak(at); const v = this.view, [x, z] = at; v.guard = 1; this.nova(x + 0.4, 1.2, z, 3, '#ff4a35', 0.6); this.bloom(x, 1.6, z, '#ff9a80', 3.4); }

  /* ---------- monsters ---------- */
  aura(c, v, y, dt, s, h, mid) {
    super.aura(c, v, y, dt, s, h, mid); const f = this.fx; if (!c.b.boss) return;
    const id = BOSS[c.type] ? c.type : c.b.look, col = (BOSS[id] || [0, '#ff6a45'])[1], [land, tint, glow, shine] = LAND[id] || EARTH, low = c.hp / c.max < 0.5, T = this.view.time;
    f.mb.put(c.x, 0.125, c.z, 1.25 * s, colour(tint), 0.9, MARK[land], land === 'blight' ? shine * (0.45 + (low ? 0.35 : 0) + 0.12 * Math.sin(T * 2.3)) : 0.4, 0.3, glow); // the ground sickens under a boss. No circle: it has soft edges and stays put while the boss walks on
    if (c.shield > 0) { const k = c.shield / c.shieldFull; f.sb.put(c.x, 0.02, c.z, 0.62 * s, colour('#9cc4ff'), 0.3 + 0.35 * k + 0.05 * Math.sin(T * 6), SHELL.dome, 0.3 + T * 0.12 % 0.3, 0.4, 1, 0, 2.6); }
    if (c.mendT > 0 && c.burnT <= 0) { if (this.often(dt, 16)) { const a = R(TAU), r = R(0.3, 0.9) * s; f.puff('drop', c.x + Math.cos(a) * r, 0.2, c.z + Math.sin(a) * r, { vy: R(1.6, 3), size: 0.12, grow: 0.6, life: 1.2, color: '#a8f5e2', glow: 0.6 }); } f.now('glow', c.x, mid, c.z, 0.9 * s, '#5fe0c0', 0.22 + 0.08 * Math.sin(T * 5)); }
    if (c.chargeT > 0 && c.stunT <= 0) { if (this.often(dt, 14)) f.puff('smoke', c.x - c.dx * 0.4 * s + R(-0.3, 0.3) * s, 0.25, c.z - c.dz * 0.4 * s + R(-0.3, 0.3) * s, { vx: -c.dx, vz: -c.dz, vy: 0.7, size: 0.32 * s, grow: 2.2, life: 1, color: '#a08a6c', alpha: 0.5 }); if (this.often(dt, 10)) f.puff('flame', c.x + R(-0.3, 0.3) * s, R(0.5, 1.2) * s, c.z + R(-0.3, 0.3) * s, { vx: -c.dx * 2, vz: -c.dz * 2, vy: 0.8, size: 0.26, grow: 0.5, life: 0.5, color: '#ff4a22', glow: 0.9 }); }
    if (this.often(dt, low ? 4 : 2)) { const a = R(TAU); f.puff('star', c.x + Math.cos(a) * s * 0.6, 0.3, c.z + Math.sin(a) * s * 0.6, { vy: R(0.8, 1.7), size: 0.05 * s, grow: 0.4, life: 1.2, color: col, glow: 1 }); }
  }
  turn(e) {
    super.turn(e); const c = e.creep, f = this.fx, s = c.b.size, { x, z } = c, col = (BOSS[c.type] || BOSS[c.b.look] || [0, '#ff6a45'])[1]; this.bloom(x, 0.7 * s, z, col, 2.2 * s); this.nova(x, 0.6 * s, z, 1.5 * s, col, 0.6);
    if (e.kind === 'numb') f.shell('nova', x, 0.2, z, c.b.turn.reach, '#bfe8f4', 0.8, { from: 0.1, tall: 0.3 }); else if (e.kind === 'mend') this.helix(x, z, 0.9 * s, 1.6 * s, '#8ff0dc', 3, 1.4, 0.14, 1.4); else if (e.kind === 'horde') this.crystals(x, z, 0.9 * s, 10, '#e0521a', 1.6, 1.2);
  }
  shatter(e) { super.shatter(e); const c = e.creep, s = c.b.size; this.nova(c.x, 0.6 * s, c.z, 1.3 * s, '#cfe2ff', 0.45); this.bloom(c.x, 0.7 * s, c.z, '#ffffff', 2 * s); }
  spawn(e) {
    super.spawn(e); const c = e.creep, f = this.fx; if (c.d > 1) return; const col = c.b.boss ? (BOSS[c.b.look || c.type] || [0, '#ff6a45'])[1] : '#ff5a35', x = c.x + 0.4;
    if (!c.b.boss) { this.bloom(x, c.b.air ? 3 : 1, c.z, col, 1.1); return; }
    f.puff('portal', x, 2.4, c.z, { size: 3.2, grow: 1.25, life: 1.4, color: col, glow: 0.3 }); f.shell('pillar', x, 0, c.z, 1.8, col, 1.5, { tall: 9 }); this.nova(x, 1.5, c.z, 5, col, 0.9); this.runesUp(x, c.z, 2.2, 10, '#ffd0b0', 2.5);
    for (let i = 0; i < (f.calm ? 1 : 5); i++) f.after(0.1 + i * 0.13, () => f.bolt([x + R(-3, 3), 11, c.z + R(-3, 3)], [x + R(-1.6, 1.6), 0.1, c.z + R(-1.6, 1.6)], col, 0.2, 0.3, 1)); this.bloom(x, 2, c.z, col, 6);
  }
  die(e, v) {
    super.die(e, v); const c = e.creep, f = this.fx, s = c.b.size, y = c.b.air ? 3 : 0.6 * s, col = this.edge(c), [g] = AURA[this.view.clan]; if (c.b.boss) return; this.bloom(c.x, y, c.z, col, 1.2 * s);
    if (s > 1.05) this.nova(c.x, y, c.z, 0.9 * s, col, 0.35); if (this.view.creeps.size < 26) f.puff('orb', c.x, y, c.z, { vy: 1.7, size: 0.15 * s, grow: 0.3, life: 0.9, color: g, glow: 1 }); // what is left of it rises
  }
  fall(c, s, edge) {
    super.fall(c, s, edge); const f = this.fx, { x, z } = c, col = (BOSS[c.b.look || c.type] || [0, edge])[1]; f.mark('vortex', x, z, s * 2.4, col, 1.6); this.gather(x, s * 0.7, z, col, 26, s * 1.8, 0.9); f.shell('storm', x, 0, z, s * 1.2, col, 1.5, { tall: 2.6 });
    f.after(1.25, () => { this.nova(x, s * 0.6, z, s * 2.6, col, 0.9); f.after(0.12, () => this.nova(x, s * 0.6, z, s * 1.7, '#fff0d0', 0.6)); f.shell('pillar', x, 0, z, s * 0.8, col, 1.6, { tall: 14 }); this.circle(x, z, s * 2.4, AURA[this.view.clan][0], 2.4); this.helix(x, z, s * 1.4, 9, col, 4, 1.3, 0.3, 2); this.bloom(x, s * 0.7, z, '#ffffff', s * 3.4); this.ringOf(14, x, z, s * 0.6, (a, b, q) => f.puff('soul', a, 1, b, { vx: Math.cos(q) * 2.4, vz: Math.sin(q) * 2.4, vy: R(2, 4), size: 0.4, grow: 0.6, life: 1.5, color: col, glow: 0.8 })); });
  }
  call(e) { super.call(e); const c = e.creep, col = (BOSS[c.b.look || c.type] || [0, '#ff6a45'])[1]; this.fx.shell('dome', c.x, 0.1, c.z, c.b.size * 1.7, col, 0.8, { from: 0.2, alpha: 0.45 }); for (const { pts: [q] } of this.view.map.paths) this.fx.shell('storm', q[0] + 0.8, 0, q[1], 1.9, '#ff4a35', 1.4, { tall: 2.4 }); }

  /* ---------- clan powers ---------- */
  power(e) {
    super.power(e); const f = this.fx, v = this.view, [c, hot] = AURA[e.clan], [gx, gz] = v.gateAt, calm = f.calm, roads = v.map.paths, foes = [...v.creeps.values()].slice(0, 14).map(q => q.root.position);
    const spots = n => roads.flatMap(p => Array.from({ length: n }, (_, i) => { let d = p.total * (i + 0.7) / (n + 0.4); for (let j = 1; j < p.pts.length; j++) { const [a, b] = [p.pts[j - 1], p.pts[j]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= L) return [a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, (b[0] - a[0]) / L, (b[1] - a[1]) / L]; d -= L; } return [...p.pts.at(-1), 1, 0]; })), n = calm ? 2 : roads.length > 1 ? 3 : 5;
    f.mark(e.clan, 0, 0, 13.5, c, 3, { alpha: 0.42, y: 0.28 }); f.shell('pillar', gx + 1.2, 0, gz, 1.8, c, 1.6, { tall: 14 }); this.bloom(gx, 3, gz, c, 5); this.nova(gx + 1, 1, gz, 7, c, 0.9);
    if (e.clan === 'elf') { for (const [x, z] of spots(n)) f.after(R(0.5), () => { f.shell('pillar', x, 0, z, 0.8, '#3fb8d8', 1.3, { tall: 12 }); f.mark('elf', x, z, 2.2, c, 1.8); this.helix(x, z, 1.4, 6, hot, 3, 1, 0.15); }); this.ringOf(26, 0, 0, 10, (a, b) => f.puff('leaf', a * R(0.3, 1.6), R(4, 8), b * R(0.3, 1.2), { vx: R(-1, 1), vy: -1.6, size: 0.3, life: 3, color: pick([c, hot]), glow: 0.8, spin: 3 })); }
    else if (e.clan === 'human') { f.shell('dome', 0, 0, 0, 13, c, 1.6, { from: 0.1, tall: 0.45, alpha: 0.6 }); for (const t of v.towers.values()) { const p = t.root.position; f.after(0.25, () => { f.shell('wall', p.x, 0, p.z, 1.5, c, 2.4, { tall: 1.3 }); this.helix(p.x, p.z, 1.5, 5, hot, 2, 1.1, 0.14); }); } }
    else if (e.clan === 'ogre') for (const [x, z] of spots(n)) f.after(R(0.6), () => { f.shell('storm', x, 0, z, 1.9, '#ff6a1a', 1.6, { tall: 2.6 }); this.nova(x, 0.3, z, 2.6, '#ff8a30', 0.6); this.crystals(x, z, 1.5, 7, '#e0521a', 1.9, 1.3); });
    else if (e.clan === 'mage') for (const [x, z, dx, dz] of spots(n)) { f.shell('storm', x, 0, z, 2.1, c, 2.6, { tall: 2.8, vx: -dx * 1.8, vz: -dz * 1.8 }); f.mark('vortex', x, z, 2.6, c, 2.4); this.runesUp(x, z, 1.8, 6, hot, 2.5); }
    else if (e.clan === 'dwarf') for (const [x, z] of spots(n)) f.after(R(0.1, 0.8), () => { f.ribbon([[x + 6, 19, z - 4], [x + 3, 9.5, z - 2], [x, 0.2, z]], '#ff7a1a', 1, 0.5, { kind: 4 }); f.after(0.12, () => { this.nova(x, 0.4, z, 3, '#ff8a22', 0.6); f.shell('storm', x, 0, z, 1.6, '#ff7a22', 1, { tall: 2.4 }); f.mark('dwarf', x, z, 2.5, c, 1.7); this.bloom(x, 1, z, hot, 4); }); });
    else { f.mark('vortex', 0, 0, 12, '#7a30e0', 2.6, { alpha: 0.6, y: 0.26 }); f.puff('portal', 0, 6, -2, { size: 4.6, grow: 1.2, life: 2, color: c, alpha: 0.9, glow: 0.3 }); for (const [x, z, dx, dz] of spots(n)) f.shell('storm', x, 0, z, 1.8, c, 2.2, { tall: 2.8, vx: -dx * 2.4, vz: -dz * 2.4 }); }
    for (const p of foes) if (p.y < 2) this.bloom(p.x, 1, p.z, hot, 1.8);
  }
}
