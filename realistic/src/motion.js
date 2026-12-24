// How everything alive moves. Nothing is a recording: each frame works out where the feet must stand, and the body follows from that.
// Feet on the ground do not slide, because the step is driven by the distance covered. Loose things (capes, tails, heads, blows) hang on springs.
import { pathAt } from './sim.js';

const TAU = Math.PI * 2, { sin, cos, max, min, abs, floor, PI, sqrt, hypot, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t), t * t * (3 - 2 * t));
// A weight on a spring: hz how quick, d how damped (below 1 it overshoots). Stays calm at any frame rate.
class Spring { constructor(x = 0) { this.x = x; this.v = 0; } to(goal, hz, d, dt) { const w = hz * TAU, k = 1 + 2 * d * w * dt + w * w * dt * dt; this.v = (this.v + w * w * dt * (goal - this.x)) / k; this.x += this.v * dt; return this.x; } }
const drift = (t, seed) => sin(t * 0.71 + seed * 1.7) * 0.6 + sin(t * 1.33 + seed * 4.1) * 0.4; // slow wandering between -1 and 1

const own = (seed, n) => { const v = sin(seed * 12.9898 + n * 78.233) * 43758.5453; return (v - floor(v)) * 2 - 1; }; // -1..1: what sets one creature apart from the next of its kind

// Where a foot is, p of the way through its step. On the ground for the first part (duty), then swinging forward. Leaves the result in F.
const F = { z: 0, y: 0, pitch: 0 };
function step(p, duty, a, lift, roll = 0.75, high = 0.1) {
  p -= floor(p);
  if (p < duty) { const u = p / duty; F.z = a * (1 - 2 * u); F.pitch = u < 0.14 ? -0.32 * (1 - u / 0.14) : u > 0.62 ? roll * ((u - 0.62) / 0.38) ** 2 : 0; F.y = max(0, F.pitch) * high; return; }
  const u = (p - duty) / (1 - duty), u2 = u * u, u3 = u2 * u, k = -2 * a * (1 - duty) / duty * 0.55; // leaves and lands at walking speed, so there is no jerk
  F.z = (2 * u3 - 3 * u2 + 1) * -a + (u3 - 2 * u2 + u) * k + (3 * u2 - 2 * u3) * a + (u3 - u2) * k; F.y = lift * sin(PI * u ** 0.82) + roll * high * (1 - u) ** 3; F.pitch = mix(roll, -0.32, ease(u * 1.15)) + sin(PI * u) * 0.12;
}

export class Mover {
  constructor(seed = 0) { this.seed = seed * 1.618; this.phase = (seed * 0.37) % 1; this.t = seed % 9; this.d = null; this.go = 1; this.turn = 0; this.yaw = null; this.fall = null; this.s = {}; this.dir = 0; this.swing = 9; this.wind = 0; this.aimed = 0; this.own = [0, 1, 2, 3].map(n => own(this.seed + 1, n)); this.roar = 0; }
  spring(name, goal, hz, d, dt) { return (this.s[name] ??= new Spring(goal)).to(goal, hz, d, dt); }
  fresh() { return new Spring(); }
  // A blow from direction a (relative to where the creature looks), in the creature's own strength.
  knock(a, k) { const p = this.s.jolt ??= new Spring(), q = this.s.twist ??= new Spring(); p.v = clamp(p.v - cos(a) * k * 5, -7, 7); q.v = clamp(q.v + sin(a) * k * 5, -7, 7); this.dir = cos(a) > 0 ? -1 : 1; }
}

/* ---------- on two legs ---------- */
// How weapons are carried: shoulder, elbow, wrist, how much the arm swings, how far it stands out.
const CARRY = { ready: [-0.12, -0.95, 0.1, 0.5, 0.14], heavy: [-0.42, -1.95, -0.1, 0.22, 0.2], pole: [-0.5, -0.95, 0, 0.18, 0.2], lamp: [-0.75, -0.75, 1.5, 0.3, 0.12], orb: [-0.35, -1.25, 1.2, 0.3, 0.1], bow: [-0.6, -0.7, 1.1, 0.2, 0.12], bare: [0.05, -0.4, 0, 1, 0.1], claws: [-0.16, -0.72, -0.3, 0.75, 0.3] };
const B = { sh: [0, 0], out: [0, 0], el: [0, 0], ha: [0, 0] };
function walker(P, m, o, dt) {
  const R = P.rig, I = R.id, J = R.J, leg = J.hip[1] - J.ankle, run = o.run, go = m.go, w = m.phase * TAU, T = m.t, sd = m.seed, heavy = o.heavy, big = (J.thick > 0.13 ? 1.25 : 1) * (1 + m.own[1] * 0.3);
  const daze = m.spring('daze', o.daze || 0, 1.7, 0.7, dt), sick = T * 1.9 + sd, burn = m.spring('burn', o.burn || 0, 3, 0.8, dt) * (1 - heavy * 0.7), cry = o.cry || 0, writhe = burn * sin(T * 10.5 + sd) * (0.6 + 0.4 * sin(T * 3.1));
  const duty = mix(0.62, 0.34, run), a = o.a * go, mid = duty / 2 * TAU, side = cos(w - mid);
  const breath = sin(T * mix(1.7, 1.1, heavy) + sd), idle = 1 - go, fallen = m.fall === null ? 0 : m.fall, jolt = m.spring('jolt', 0, 2.6, 0.42, dt), twist = m.spring('twist', 0, 2.4, 0.4, dt), lean = m.spring('lean', clamp(-m.turn * 0.12, -0.3, 0.3), 1.8, 0.6, dt);
  // hips: carried over the standing leg, dropping on the other side, turning with the stride
  const bounce = -cos(2 * (w - run * mid)) * mix(0.022, 0.05, run) * go * big, low = (leg - sqrt(leg * leg - a * a)) * 0.72 + 0.012 + idle * 0.012 + o.crouch * 0.1, face = m.dir > 0, buckle = fallen ? ease(fallen * 1.8) * (1 - ease((fallen - 0.62) * 2.6) * (face ? 0.8 : 0.45)) * 0.36 * leg / 0.8 : 0, crumple = fallen ? sin(PI * clamp(fallen * 1.05)) : 0; // the knees go first, then the weight comes down
  const hx = -side * mix(0.035, 0.016, run) * go * big + idle * drift(T * 0.6, sd) * 0.03 + daze * sin(sick) * 0.06, hy = bounce - low * (J.hip[1] / 0.865) - buckle - max(0, jolt) * 0.02, hyaw = cos(w) * mix(0.13, 0.2, run) * go + twist * 0.15 + o.twist * 0.35 + writhe * 0.05;
  P.set(I.hips, hyaw, mix(0.03, 0.12, run) * go + jolt * 0.2 + o.lean * 0.4 + daze * sin(T * 1.4 + sd) * 0.05 - cry * 0.06, -side * mix(0.055, 0.035, run) * go * big + lean * 0.5 + idle * drift(T * 0.6, sd) * 0.03 + daze * sin(sick + 0.5) * 0.07, hx, hy, jolt * 0.05 + o.lean * 0.12);
  P.set(I.spine, -hyaw * 0.8 + twist * 0.3 + o.twist * 0.3, mix(0.03, 0.1, run) * go + jolt * 0.35 + o.lean * 0.35 + breath * 0.008 + crumple * (face ? 0.45 : 0.2) + m.own[2] * 0.035 + daze * 0.08 - cry * 0.1, side * mix(0.05, 0.03, run) * go * big + lean * 0.3);
  const lag = m.spring('chest', cos(w) * mix(0.1, 0.18, run) * go, 3.2, 0.5, dt);
  P.set(I.chest, -lag - hyaw * 0.35 + twist * 0.5 + o.twist * 0.45, mix(0.02, 0.05, run) * go + jolt * 0.4 + o.lean * 0.35 - breath * 0.022 + crumple * (face ? 0.35 : 0.1) + m.own[2] * 0.03 + daze * 0.14 - cry * 0.2 + abs(writhe) * 0.08, side * 0.02 * go + lean * 0.2);
  P.size[I.chest] = 1 + (breath + 1) * 0.007;
  // the head stays level and looks where it is going; it nods a moment after the body
  const nod = m.spring('nod', bounce * 1.6 + jolt * 0.6, 2.8, 0.38, dt), look = drift(T * 0.55, sd + 3) * mix(0.32, 0.1, go) * (1 - o.busy) + clamp(m.turn * 0.18, -0.5, 0.5), up = -(mix(0.05, 0.2, run) * go + o.lean * 0.7) * 0.75;
  P.set(I.neck, (lag + hyaw * 0.1) * 0.6 + look * 0.4 - o.twist * 0.45, up * 0.5 + nod * 0.7 + crumple * 0.3 + daze * 0.2 - cry * 0.22, -lean * 0.4 + daze * cos(sick) * 0.1); P.set(I.head, lag * 0.4 + look * 0.6 - o.twist * 0.4, up * 0.5 + nod + drift(T * 0.8, sd + 7) * 0.05 + crumple * (face ? -0.1 : 0.35) + daze * (0.18 + 0.08 * sin(sick)) - cry * (0.24 + 0.03 * sin(T * 23)) + writhe * 0.08, -lean * 0.4 + drift(T * 0.4, sd + 5) * 0.05 + m.own[3] * 0.04 + daze * cos(sick) * 0.12);
  if (I.head2) P.set(I.head2, drift(T * 0.6, sd + 11) * 0.35, up * 0.5 + nod * 0.8 + drift(T * 0.9, sd + 13) * 0.07, drift(T * 0.5, sd + 9) * 0.08);
  // arms swing against the legs, the forearm and the hand trailing behind
  const load = CARRY[J.carry] || CARRY.bare, S = mix(0.42, 0.75, run) * go * (1 + m.own[0] * 0.25);
  for (let i = 0; i < 2; i++) {
    const c = i || J.carry === 'claws' ? load : J.shield ? [-0.5, -1.15, 0, 0.12, 0.1] : [0.05, mix(-0.32, -1.25, run), 0, 1, J.thick > 0.13 ? 0.24 : 0.13], q = cos(w + i * PI), late = cos(w + i * PI - 0.7), sag = m.spring('hand' + i, late * S * 0.35 * c[3] + bounce * 3, 2.4, 0.4, dt);
    B.sh[i] = c[0] + q * S * c[3] - jolt * 0.5 - up * 0.3 + breath * 0.02; B.el[i] = c[1] + min(0, late) * S * 0.8 * c[3] - abs(jolt) * 0.5; B.ha[i] = c[2] + sag; B.out[i] = c[4] + abs(twist) * 0.3 + breath * 0.012 + abs(bounce) * 0.6;
  }
  if (o.act) o.act(B, o);
  const arm = (i, k, sh, el, out) => { B.sh[i] = mix(B.sh[i], sh, k); B.el[i] = mix(B.el[i], el, k); B.out[i] = mix(B.out[i], out, k); };
  if (daze > 0.01) for (let i = 0; i < 2; i++) arm(i, daze * (i && J.carry ? 0.45 : 0.85), 0.06 + sin(sick + i) * 0.1, -0.24, 0.13 + 0.05 * sin(sick + i * 2)); // slack
  if (burn > 0.01) arm(0, burn * 0.6, -0.95 + writhe * 0.25, -1.75 + writhe * 0.35, 0.25); // an arm up against the heat
  if (cry > 0.01) for (let i = 0; i < 2; i++) arm(i, cry * (i && J.carry ? 0.7 : 0.9), -0.45 + 0.05 * sin(T * 21 + i), i && J.carry ? -1.35 : -0.75, 0.95);
  if (fallen) { const k = ease((fallen - 0.4) * 2), mid = crumple * (1 - k * 0.5); for (let i = 0; i < 2; i++) { const far = i === (sin(sd) > 0 ? 1 : 0); // reaches for the ground, or trails behind; then lies where it fell
    if (face) { arm(i, mid, -0.85 - i * 0.2, -0.75, 0.3); arm(i, k, far ? -2.95 : -0.08, far ? -0.35 : -0.3, far ? 0.55 : 0.6); } else { arm(i, mid, -0.75 - i * 0.25, -0.5, 0.35); arm(i, k, 0.02, far ? -0.75 : -0.2, far ? 0.95 : 0.6); } if (i && J.carry && J.carry !== 'orb' && J.carry !== 'bow') B.ha[1] = mix(B.ha[1], -1.35, k); } }
  for (let i = 0; i < 2; i++) { const s = i * 2 - 1; P.set(I['arm' + i], 0, B.sh[i], s * B.out[i]); P.set(I['fore' + i], -s * 0.22, B.el[i], 0); P.set(I['hand' + i], 0, B.ha[i], 0); }
  // legs: the knee bends as much as it has to
  let back = 0;
  for (let i = 0; i < 2; i++) { const s = i * 2 - 1; step(m.phase + i * 0.5, duty, a, mix(0.11, 0.24, run) * go * leg / 0.8, mix(0.6, 0.95, run) * go); back = min(back, F.z);
    const rest = idle * s * -0.07 * (i ? 1 : 1) + o.crouch * s * -0.16, wide = 1 + idle * 0.25 + o.crouch * 0.6, limp = fallen ? ease((fallen - 0.6) * 2.5) : 0; F.y += daze * max(0, sin(sick + (i ? 0 : PI)) - 0.7) * 0.2; P.reach(i, s * J.hip[0] * mix(wide, 0.85, run * go), J.ankle + F.y + limp * 0.1 * (i + 1), F.z + (J.heel || 0) + rest + run * go * 0.05 - (fallen ? buckle * 0.5 * (i ? 1 : -0.4) : 0), s * (0.14 + J.thick - 0.1), 0, 1, s * (0.12 + idle * 0.16), F.pitch + limp * 0.5); }
  if (I.jaw) { const bite = 0.05 + 0.05 * breath + cry * 0.62 + burn * 0.25 + crumple * 0.3 + run * go * 0.12 * (1 + sin(w * 2)) + max(0, sin(T * 0.83 + sd * 2)) ** 14 * 0.4 * (1 - daze); P.set(I.jaw, 0, m.spring('jaw', bite, 5, 0.6, dt), 0); if (I.jaw2) P.set(I.jaw2, 0, bite * 0.6 + max(0, sin(T * 0.71 + sd)) ** 14 * 0.4, 0); } // pants, snaps at the air now and then, roars
  if (I.tail1) for (let k = 1; k <= 3; k++) P.set(I['tail' + k], m.spring('ty' + k, sin(T * 1.7 - k * 0.8 + sd) * (0.1 + 0.06 * k) - hyaw * 0.6 - clamp(m.turn * 0.12, -0.35, 0.35), 2.2 - k * 0.35, 0.35, dt), m.spring('tp' + k, bounce * 2 + (k > 1 ? 0.05 * sin(T * 1.1 + sd - k) : -0.05 * go) + crumple * 0.2, 2.4 - k * 0.4, 0.35, dt), 0);
  // cape: hangs, is blown back by speed, and is pushed out by the leg behind
  if (I.cape1) { const air = o.speed * go * 0.13, push = max(0, -back - 0.12) * 0.5; let base = 0; for (let k = 1; k <= 3; k++) { const flap = sin(T * (3.4 + run * 4) - k * 1.1 + sd) * (0.025 + air * 0.1) * k, q = m.spring('cape' + k, clamp(air * (0.34 + k * 0.1) + (k === 1 ? push : -push * 0.2) + flap + bounce * 1.8 * k - o.lean * 0.4 * (k === 1), -0.12, 0.6), 2.1 - k * 0.35, 0.34, dt); base += q; P.set(I['cape' + k], sin(T * 1.7 + k + sd) * 0.03 - twist * 0.3 + (k > 1 ? lag * 0.4 : 0), k === 1 ? q - 0.03 : q * 0.55, clamp(m.turn * 0.08, -0.2, 0.2)); } }
  if (I.shield !== undefined) { const h = P.p[I.hand0]; P.put(I.shield, h[0] - 0.01, h[1] + 0.04, h[2] + 0.075, -0.25 - lag * 0.6 + twist + o.twist * 0.6, -0.08 + jolt * 0.7 + bounce, -0.05 + sin(w) * 0.03 * go); }
  if (I.wing0) for (let i = 0; i < 2; i++) { const s = i * 2 - 1, slow = J.wings === 'great', q = slow ? sin(T * 1.5) * 0.14 + bounce * 2 : sin(T * 34 + sd) * 0.45, r = slow ? sin(T * 1.5 - 0.9) * 0.2 : sin(T * 34 + sd - 0.8) * 0.3; P.set(I['wing' + i], s * (slow ? -0.12 - q * 0.5 : q), 0, s * q * 0.6); P.set(I['tip' + i], s * -r * 0.8, 0, s * r * 0.5); }
}

/* ---------- on four legs ---------- */
const GAIT = { walk: { off: [0.25, 0.5, 0.75, 0], duty: 0.64 }, trot: { off: [0, 0, 0.5, 0.5], duty: 0.44 }, gallop: { off: [0.42, 0.1, 0.54, 0], duty: 0.3 } };
function beast(P, m, o, dt) {
  const R = P.rig, I = R.id, G = GAIT[o.gait], go = m.go, w = m.phase * TAU, T = m.t, sd = m.seed, h = R.h, a = o.a * go, idle = 1 - go, run = o.gait === 'gallop' ? 1 : 0, trot = o.gait === 'trot' ? 1 : 0, fallen = m.fall === null ? 0 : m.fall, limp = ease(fallen * 2);
  const jolt = m.spring('jolt', 0, 2.8, 0.42, dt), twist = m.spring('twist', 0, 2.6, 0.4, dt), lean = m.spring('lean', clamp(-m.turn * 0.1, -0.28, 0.28), 1.9, 0.6, dt), breath = sin(T * 2.4 + sd), leg = R.reach, daze = m.spring('daze', o.daze || 0, 1.7, 0.7, dt), sick = T * 2 + sd, cry = o.cry || 0, writhe = m.spring('burn', o.burn || 0, 3, 0.8, dt) * sin(T * 13 + sd) * (0.6 + 0.4 * sin(T * 3.3));
  const gather = cos(w) * run * go, rock = (-cos(w - 1.2) * 0.13 * run + sin(w * 2) * 0.02 * (1 - run)) * go, heave = (sin(w + 0.9) * 0.1 * run - cos(w * 2 - G.duty * TAU) * (0.035 * trot + 0.012)) * go * h * 1.6, low = (leg - sqrt(max(0.01, leg * leg - a * a))) * mix(0.75, 0.5, run) + 0.02 * h + fallen * 0;
  const sway = sin(w) * (1 - run) * go, bend = clamp(m.turn * 0.12, -0.35, 0.35);
  P.set(I.hips, sway * 0.03 + twist * 0.2, rock + jolt * 0.25, lean + sway * 0.035 + twist * 0.15 + daze * sin(sick) * 0.09 + writhe * 0.05, -sway * 0.014 + daze * sin(sick) * 0.03 * h, heave - low + breath * 0.004, 0);
  P.set(I.rump, -sway * 0.07 - bend * 0.6 - twist * 0.2, -0.3 * gather - jolt * 0.2 + trot * sin(w * 2) * 0.02, sin(w + 0.6) * 0.05 * (1 - run) * go); P.set(I.chest, sway * 0.07 + bend * 0.5 + twist * 0.35, 0.2 * gather + jolt * 0.25, -sin(w + 0.6) * 0.04 * (1 - run) * go); P.size[I.chest] = 1 + breath * 0.008;
  const nod = m.spring('nod', -rock * 1.1 - gather * 0.24 + (1 - run) * go * sin(w * 2 + 0.5) * 0.05 + jolt * 0.5, 3.4, 0.5, dt), look = drift(T * 0.6, sd) * mix(0.5, 0.12, go);
  P.set(I.neck, look * 0.45 + bend * 0.7 - sway * 0.03, nod * 0.7 + run * 0.12 * go + limp * 0.4 + daze * 0.3 + (o.drag || 0) * 0.35 - cry * 0.45, -lean * 0.4 + daze * cos(sick) * 0.12); P.set(I.head, look * 0.55 + bend * 0.5, nod * 0.4 - run * 0.1 * go + drift(T * 0.9, sd + 4) * 0.07 + daze * (0.16 + 0.07 * sin(sick)) - cry * (0.3 + 0.03 * sin(T * 24)) + writhe * 0.1, -lean * 0.4 + drift(T * 0.5, sd + 6) * 0.06 + daze * cos(sick) * 0.14);
  if (I.jaw) P.set(I.jaw, 0, m.spring('jaw', 0.05 + 0.07 * (1 + sin(T * 5.2 + sd)) * mix(0.4, 1, go) + cry * 0.6 + max(0, sin(T * 0.8 + sd * 2)) ** 14 * 0.45, 5, 0.6, dt), 0);
  for (let k = 1; k <= 3; k++) { const y = m.spring('ty' + k, sin(T * (1.8 + trot * 2) - k * 0.8 + sd) * (0.1 + 0.05 * k) * mix(1, 0.6, run) - bend * 0.6 - sway * 0.1, 2.6 - k * 0.4, 0.35, dt), p = m.spring('tp' + k, (0.16 * run + 0.06) * go + gather * 0.22 - heave * 1.5 - limp * 0.3, 2.8 - k * 0.45, 0.32, dt); P.set(I['tail' + k], y, p, 0); }
  for (let i = 0; i < 4; i++) { const [s, e] = R.feet[i], B0 = R.at[I['paw' + i]]; step(m.phase - G.off[i] + 1, G.duty, a * (e > 0 ? 1 : 0.95), h * mix(0.2, 0.34, run) * go, 0.85 * go, h * 0.1); const u = m.phase - G.off[i] + 2, air = u - floor(u) > G.duty ? sin((u - floor(u) - G.duty) / (1 - G.duty) * PI) : 0;
    P.reach(i, B0[0] * mix(1, 0.8, run * go) * (1 + daze * 0.3), B0[1] + F.y + limp * h * 0.22, B0[2] + F.z + run * go * e * 0.04 + limp * e * h * 0.35, s * 0.06, 0, e, 0, F.pitch * 0.8 + air * 0.9 * go + limp * 0.8); }
}

/* ---------- on eight legs ---------- */
function crawler(P, m, o, dt) {
  const R = P.rig, I = R.id, go = m.go, w = m.phase * TAU, T = m.t, sd = m.seed, fallen = m.fall === null ? 0 : m.fall, curl = ease(fallen * 1.8), jolt = m.spring('jolt', 0, 3, 0.4, dt), twist = m.spring('twist', 0, 2.8, 0.4, dt), y = cos(w * 2) * 0.014 * go + sin(T * 1.9 + sd) * 0.006 - abs(jolt) * 0.06;
  P.set(I.hips, sin(w) * 0.05 * go + twist * 0.4, jolt * 0.3 + sin(w * 2 + 1) * 0.02 * go, cos(w) * 0.03 * go, sin(w) * 0.012 * go, y, 0);
  P.set(I.jaw, sin(T * 1.3 + sd) * 0.1 + twist * 0.3, sin(T * 2.7 + sd) * 0.06 + jolt * 0.3, 0);
  const bob = m.spring('rear', -y * 5 + jolt * 0.6, 2, 0.28, dt), wag = m.spring('wag', -sin(w) * 0.12 * go - clamp(m.turn * 0.12, -0.3, 0.3), 1.8, 0.35, dt); P.set(I.rear, wag, bob, 0); P.set(I.hook, wag * 0.8, bob * 0.8 + sin(T * 1.6 + sd) * 0.07 + (o.sting ? jolt * 1.4 : 0), sin(T * 1.1 + sd) * 0.05);
  for (let n = 0; n < 8; n++) { const i = n % 4, s = n < 4 ? -1 : 1, [x, q, z] = R.feet[n]; step(m.phase + ((i + (s > 0 ? 1 : 0)) % 2) * 0.5 + i * 0.05, 0.56, o.a * go, 0.12 * go, 0); const tap = go < 0.5 && sin(T * 2.3 + n * 5 + sd) > 0.97 ? 0.03 : 0;
    P.reach(n, mix(x, x * 0.45, curl), q + F.y + tap + curl * 0.42, mix(z + F.z, z * 0.5, curl), s * 0.35, 1, 0); }
}

/* ---------- through the air ---------- */
function flyer(P, m, o, dt) {
  const R = P.rig, I = R.id, sd = m.seed, T = m.t, fallen = m.fall === null ? 0 : 1, soar = R.glide * ease(sin(T * 0.62 + sd * 3) * 2.2 - 0.5) * (fallen ? 0 : 1); m.beat = (m.beat ?? sd) + dt * R.beats * mix(1, 0.4, soar) * TAU * (fallen ? 0.3 : 1); const A = mix(0.62, 0.05, soar), w = m.beat + 0.35 * sin(m.beat), f = sin(w), g = cos(w), jolt = m.spring('jolt', 0, 2.4, 0.35, dt), bank = m.spring('bank', clamp(-m.turn * 0.35, -0.8, 0.8), 1.2, 0.6, dt), fold = fallen ? 0.9 : 0;
  const lift = -f * 0.07 * (1 - soar) / max(1, R.beats * 0.5); P.set(I.hips, 0, 0.06 - g * 0.05 * (1 - soar) + jolt * 0.6, bank + jolt * 0.3, 0, lift, 0); P.set(I.head, drift(T * 0.8, sd) * 0.3 + clamp(m.turn * 0.2, -0.5, 0.5), -0.06 + g * 0.05 - jolt * 0.4, -bank * 0.7); P.set(I.tail, -bank * 0.35 + sin(T * 1.4 + sd) * 0.05, m.spring('tail', -g * 0.12 * (1 - soar) - soar * 0.08, 2.2, 0.4, dt), bank * 0.3); if (I.jaw) P.set(I.jaw, 0, 0.08 + max(0, sin(T * 1.1 + sd * 2)) ** 10 * 0.5 + fold * 0.4, 0); if (I.tail2) for (let k = 2; k <= 3; k++) P.set(I['tail' + k], m.spring('ty' + k, sin(T * 1.8 - k + sd) * 0.16 - bank * 0.3, 1.8 - k * 0.3, 0.35, dt), m.spring('tp' + k, -g * 0.1 * (1 - soar) + sin(T * 1.2 - k * 0.7 + sd) * 0.09, 1.8 - k * 0.3, 0.35, dt), 0);
  for (let i = 0; i < 2; i++) { const s = i * 2 - 1, up = f * A + 0.12 + soar * 0.1 + fold, mid = sin(w - 0.85) * A * 0.75 - max(0, g) * 0.22 * (1 - soar) + soar * (0.04 + sin(T * 5 + i + sd) * 0.015) + fold * 0.8, end = sin(w - 1.6) * A * 0.6 + soar * 0.1; P.set(I['in' + i], s * (0.06 * g * (1 - soar) + fold * 0.6), -g * 0.2 * (1 - soar), s * up); P.set(I['out' + i], s * max(0, g) * 0.3 * (1 - soar), -g * 0.12 * (1 - soar), s * mid); P.set(I['tip' + i], s * max(0, g) * 0.2 * (1 - soar), 0, s * end); }
}

/* ---------- floating ---------- */
function shade(P, m, o, dt) {
  const I = P.rig.id, T = m.t, sd = m.seed, go = m.go, jolt = m.spring('jolt', 0, 1.8, 0.35, dt), twist = m.spring('twist', 0, 1.6, 0.35, dt), slow = o.heavy ? 0.7 : 1, daze = m.spring('daze', o.daze || 0, 1.2, 0.6, dt), cry = o.cry || 0, tilt = m.spring('tilt', 0.05 + clamp(o.speed * 0.055, 0, 0.26) * go, 1, 0.5, dt), side = m.spring('lean', clamp(-m.turn * 0.18, -0.4, 0.4), 1.1, 0.45, dt);
  P.set(I.hips, drift(T * 0.7, sd) * 0.1 + twist * 0.4, tilt + jolt * 0.4, side + drift(T * 0.5, sd + 2) * 0.05, drift(T * 0.8, sd + 1) * 0.04, 0, 0); P.set(I.chest, sin(T * 1.1 * slow + sd) * 0.08 + twist * 0.5, tilt * 0.3 + sin(T * 1.6 * slow + sd) * 0.05 + jolt * 0.5, side * 0.3); P.set(I.head, drift(T * 0.6, sd + 5) * 0.35, -tilt * 0.9 + sin(T * 1.6 * slow + sd - 0.8) * 0.06 + jolt * 0.4, drift(T * 0.45, sd + 8) * 0.14 - side * 0.6);
  for (let i = 0; i < 2; i++) { const s = i * 2 - 1; P.set(I['arm' + i], s * (sin(T * 0.9 * slow + i * 2 + sd) * 0.16 + cry * 0.7), (-0.12 + sin(T * 1.35 * slow + i * 1.9 + sd) * 0.26 - tilt * 0.5) * (1 - daze) + daze * (0.75 + 0.08 * sin(T * 1.8 + i)) - jolt * 0.6 - cry * 0.5, s * (0.06 + sin(T * 1.1 * slow + i) * 0.1)); }
  if (I.jaw) P.set(I.jaw, 0, 0.16 + 0.1 * sin(T * 1.3 + sd) + max(0, sin(T * 0.7 + sd * 2)) ** 8 * 0.45 + cry * 0.55, 0); // an endless scream
  for (let k = 1; k <= 3; k++) P.set(I['robe' + k], m.spring('ry' + k, sin(T * 1.9 * slow - k * 0.9 + sd) * 0.1 - clamp(m.turn * 0.1, -0.3, 0.3), 1.5, 0.35, dt), m.spring('rp' + k, clamp(o.speed * 0.075, 0, 0.3) * go + sin(T * 2.6 * slow - k * 1.2 + sd) * 0.1 - (k === 1 ? tilt * 0.6 : 0), 1.7 - k * 0.3, 0.3, dt), sin(T * 1.5 * slow - k + sd) * 0.07);
}

/* ---------- without legs ---------- */
function snake(P, m, o, dt, c, root) { // every part of the body passes over the same winding line, as a real snake does
  const R = P.rig, I = R.id, s = o.size, ry = root.rotation.y, cs = cos(ry), sn = sin(ry), jolt = m.spring('jolt', 0, 2.2, 0.35, dt), twist = m.spring('twist', 0, 2, 0.35, dt), T = m.t, sd = m.seed, limp = m.fall === null ? 0 : ease(m.fall), k = 2.5 / s, X = [], Z = [];
  for (let i = -1; i <= R.long; i++) { const d = c.d - i * R.gap * s, p = pathAt(c.path, d), l = hypot(p.dx, p.dz) || 1, A = (0.12 + 0.24 * clamp((i + 1) / 5)) * s * (1 - clamp((i - 9) / 4) * 0.4), off = c.side + sin(d * k + sd) * A, wx = p.x - p.dz / l * off - root.position.x, wz = p.z + p.dx / l * off - root.position.z; X.push((wx * cs - wz * sn) / s); Z.push((wx * sn + wz * cs) / s); }
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < X.length - 1; i++) { X[i] = X[i] * 0.5 + (X[i - 1] + X[i + 1]) * 0.25; Z[i] = Z[i] * 0.5 + (Z[i - 1] + Z[i + 1]) * 0.25; } // round corners
  let yaw0 = 0; for (let i = 0; i < R.long; i++) { const yaw = atan2(X[i] - X[i + 2], Z[i] - Z[i + 2]); if (!i) yaw0 = yaw; P.put(i, X[i + 1], 0.16 + (sin(c.d * k * 2 - i * 1.3) * 0.012 + jolt * 0.05 * sin(i)) - limp * 0.03, Z[i + 1], yaw, 0, limp * sin(i * 2 + sd) * 0.8); }
  for (let h = 0; h < (R.necks || 0); h++) { // every head has a mind of its own: it sways, looks about and now and then snaps at the air
    const q = sd * 1.7 + h * 2.3, bite = max(0, sin(T * 0.9 + q)) ** 16 * (1 - limp), back = max(0, sin(T * 0.9 + q - 0.42)) ** 10, cry = o.cry || 0, s1 = sin(T * 1.25 + q), s2 = sin(T * 1.25 + q - 0.9), fall = limp * (0.9 + h * 0.2);
    P.set(I['root' + h], -yaw0 * 0.4 + s1 * 0.13 + twist * 0.3, m.spring('hp' + h, sin(T * 1.7 + q) * 0.07 - back * 0.2 + bite * 0.5 - cry * 0.25 + (o.daze || 0) * 0.35 + fall + jolt * 0.5, 2, 0.5, dt), s2 * 0.06); P.set(I['bend' + h], -yaw0 * 0.3 + s2 * 0.2 + drift(T * 0.6, q) * 0.15, -sin(T * 1.7 + q - 0.8) * 0.12 + bite * 0.35 - back * 0.15 + fall * 0.6, 0);
    P.set(I['head' + h], -yaw0 * 0.3 + drift(T * 0.8, q + 2) * 0.25 - s2 * 0.15, sin(T * 1.7 + q - 1.5) * 0.09 - bite * 0.75 + back * 0.15 - cry * 0.35 - fall * 0.8 + (o.daze || 0) * 0.25, drift(T * 0.5, q) * 0.12); P.set(I['jaw' + h], 0, 0.06 + back * 0.45 + bite * 0.2 + cry * 0.6 + (o.burn || 0) * 0.25 + limp * 0.3, 0); }
  if (R.necks) return;
  const rear = m.spring('rear', drift(T * 0.9, sd) * 0.1 + (1 - m.go) * -0.12 + limp * 1.2, 1.3, 0.4, dt); P.set(I.neck, -yaw0 * 0.45 + twist * 0.4, rear + jolt * 0.7, drift(T * 0.7, sd + 4) * 0.08); P.set(I.head, -yaw0 * 0.45 + drift(T * 0.8, sd + 2) * 0.25, -rear * 0.7 - jolt * 0.4 + max(0, sin(T * 0.9 + sd)) ** 12 * 0.25, 0);
}

const MOVES = { walker, beast, crawler, flyer, shade, snake };
const NO = { twist: 0, lean: 0, crouch: 0, busy: 0, act: null };
// What stays the same for a kind of creature: its gait, the length of its step.
function habits(rig, speed, size, one = [0, 0, 0, 0]) {
  const v = speed / size, h = { ...NO, speed: v, size, run: 0, a: 0, stride: 1, heavy: clamp((size - 1.2) / 1.2) };
  if (rig.kind === 'walker') { const leg = rig.J.hip[1] - rig.J.ankle; h.run = ease((v / sqrt(leg / 0.8) - 0.9) / 2.9); h.a = mix(0.29, 0.47, h.run) * leg / 0.8; h.stride = 2 * h.a / mix(0.62, 0.34, h.run); }
  if (rig.kind === 'beast') { const l = rig.reach, f = v * v / (9.8 * l); h.gait = f < 0.45 ? 'walk' : f < 1.3 ? 'trot' : 'gallop'; h.a = l * { walk: 0.42, trot: 0.5, gallop: 0.66 }[h.gait]; h.stride = 2 * h.a / GAIT[h.gait].duty; h.quick = 6.5; } // small animals patter
  if (rig.kind === 'crawler') { h.a = mix(0.2, 0.3, clamp((v - 3) / 4)); h.stride = 2 * h.a / 0.56; h.quick = 8.5; h.sting = rig.sting; }
  h.a *= 1 + one[3] * 0.07; h.stride *= 1 + one[3] * 0.07; // no two keep step
  return h;
}
// Moves creature v (its root has already been placed) on by dt seconds.
export function move(v, c, dt) {
  const P = v.pose, m = v.mover, o = v.habit ??= habits(P.rig, c.b.speed, v.big || c.b.size, m.own); m.t += dt; if (m.roar > 0) m.roar = max(0, m.roar - dt); o.cry = m.roar > 0 ? ease((1.5 - m.roar) * 4) * ease(m.roar * 2.6) : 0; if (m.fall !== null) { o.cry = o.daze = o.burn = 0; m.go = max(0, m.go - dt * 11); MOVES[P.rig.kind](P, m, o, dt, c, v.root); return; }
  const gone = m.d === null ? 0 : min(abs(c.d - m.d), 1.5) / (v.big || c.b.size); m.d = c.d; const still = c.stunT > 0 || dt > 0 && gone / dt < o.speed * 0.08;
  if (dt > 0) { m.go += ((still ? 0 : clamp(0.55 + gone / dt / o.speed * 0.5)) - m.go) * (1 - Math.exp(-dt * 8)); m.phase += min(gone / o.stride, (o.quick || 4.2) * dt); m.phase -= m.phase > 1000 ? 1000 : 0; }
  const drag = o.drag = m.spring('drag', c.slowT > 0 && !(c.stunT > 0) ? clamp(c.slow) : 0, 1.6, 0.8, dt); o.daze = c.stunT > 0 ? 1 : 0; o.burn = c.burnT > 0 ? 1 : 0; // slowed: leans into it and drags itself on
  o.crouch = m.spring('crouch', c.stunT > 0 ? 0.45 : drag * 0.5, 2.2, 0.5, dt); o.lean = m.spring('lurch', c.stunT > 0 ? 0.18 : c.fearT > 0 ? 0.22 : drag * 0.55, 2, 0.6, dt); o.twist = 0;
  MOVES[P.rig.kind](P, m, o, dt, c, v.root);
}
/* ---------- the player's own fighters ---------- */
// ready: 0..1, how far the arm is drawn back for the next blow. fired: seconds since the last one.
const BLOW = { ready: 'chop', heavy: 'chop', pole: 'cast', orb: 'throw', bow: 'shoot', bare: 'chop' };
export function fight(P, m, ready, fired, rate, dt, foe = false) {
  const o = m.habit ??= { ...habits(P.rig, 1, 1), act: blow }; m.go = 0; m.t += dt; const len = clamp(0.9 / rate, 0.24, 0.62), hit = clamp(fired / 0.09), back = ease((fired - 0.12) / len);
  o.kind = BLOW[P.rig.J.carry] || 'chop'; o.strike = fired < 0.12 + len ? ease(hit) * (1 - back) : 0; o.draw = max(m.spring('draw', ready, 5, 0.75, dt), fired < 0.09 ? 1 : 0) * (fired < 0.09 ? 1 - ease(hit) : 1); const k = o.kind === 'cast' ? 0.5 : o.kind === 'shoot' ? 0.15 : 1;
  o.aim = m.spring('aim', foe ? 1 : 0, 1.6, 0.8, dt); o.busy = max(o.draw, o.strike); o.twist = (-o.draw * 0.75 + o.strike * 0.7) * k; o.lean = m.spring('lunge', (-o.draw * 0.2 + o.strike * 0.5) * k, 6, 0.6, dt); o.crouch = m.spring('crouch', 0.25 + o.draw * 0.4 + o.strike * 0.8 * k, 4, 0.6, dt); walker(P, m, o, dt);
}
function blow(b, o) {
  const d = clamp(o.draw), s = clamp(o.strike), to = (key, i, v, k) => { b[key][i] = mix(b[key][i], v, k); };
  if (o.kind === 'cast') { to('sh', 1, -0.7, d); to('el', 1, -1.5, d); to('sh', 1, -1.75, s); to('el', 1, -0.25, s); to('ha', 1, 0.75, s); to('sh', 0, -0.6, d); to('el', 0, -1.6, d); to('sh', 0, -1.5, s); to('el', 0, -0.2, s); to('out', 0, 0.4, s); return; }
  if (o.kind === 'shoot') { const q = clamp(o.aim); to('sh', 1, -1.52, q); to('el', 1, -0.04, q); to('ha', 1, 1.52, q); to('out', 1, -0.12, q); to('sh', 0, -1.3, d); to('el', 0, -2.05, d); to('out', 0, 0.5, d); to('sh', 0, -0.9, s); to('el', 0, -2.2, s); to('out', 0, 0.95, s); return; } // draws the string to the cheek and lets go
  to('sh', 1, o.kind === 'throw' ? -2.3 : -2.7, d); to('el', 1, -1.35, d); to('ha', 1, -0.35, d); to('out', 1, 0.35, d); to('sh', 0, -0.9, d); to('el', 0, -0.7, d); // wound up behind the head
  to('sh', 1, -0.75, s); to('el', 1, -0.15, s); to('ha', 1, 0.55, s); to('out', 1, 0.02, s); to('sh', 0, 0.5, s); to('el', 0, -0.9, s); // and through
}
// Death: how a body lies t seconds after the last blow. Returns how far it has tipped over, 0..1 with a small bounce.
export function topple(t, length) { const k = t / length; if (k >= 1) { const b = t - length; return 1 - abs(sin(b * 11)) * Math.exp(-b * 9) * 0.07; } return k ** 2.4; }
