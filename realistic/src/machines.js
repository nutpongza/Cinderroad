// How towers without a crew move: bells swing, barrels recoil, winches wind, plants give way in the wind. Everything has weight: it starts slowly, overshoots a little and settles.
// models.js hands out the loose parts by name; each tower below says what they do from the time since the last shot and the time until the next.
import { Mover } from './motion.js';

const { sin, cos, min, max, abs, floor, PI, exp } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ease = t => (t = clamp(t), t * t * (3 - 2 * t));
const recoil = (f, back) => f < 0.045 ? f / 0.045 : 1 - ease((f - 0.045) / back); // thrown back at once, run out again slowly
const gust = (T, s) => sin(T * 0.9 + s) * 0.6 + sin(T * 1.7 + s * 2.3) * 0.3 + sin(T * 3.1 + s * 0.7) * 0.1; // wind
const hash = n => { const v = sin(n * 127.1) * 43758.5; return v - floor(v); };
const toward = (now, goal, step) => now + clamp(goal - now, -step, step);

// Turns that do not follow the target. Everything else looks where it shoots.
const FREE = new Set(['hammer', 'chapel', 'censer', 'still', 'volley', 'star', 'toll', 'wisp', 'thorn', 'reaper', 'titan', 'tempest', 'meteor']);
// [kick back, tip up, sway in the wind] for a head with no act of its own.
const HEAD = { mortar: [0.1, 0.04, 0], bombard: [0.14, 0.05, 0], crossbow: [0.05, 0.03, 0], rivet: [0.05, 0.03, 0], needler: [0.1, 0.05, 0], tar: [0.16, 0.07, 0], banshee: [0.16, 0.14, 0], pipe: [0.16, 0.12, 0], bone: [0.12, 0.12, 0.012], moonbow: [0.16, 0.3, 0.05], hawk: [0.03, 0.12, 0.02], moonwell: [0.08, 0, 0], hex: [0.12, 0.1, 0.02], dragon: [0.1, 0.1, 0.02], sunbow: [0.16, 0.06, 0] };

const ACT = {
  hammer(p, h, v, q, u) { // steam lifts the block, then lets it fall; it strikes on the very moment the ground shakes
    const top = 0.24, low = -0.3, fall = q.foe && q.wait < 0.15 ? ((0.15 - q.wait) / 0.15) ** 2 : 0, f = q.f; let y = f < 0.16 ? low + 0.035 * max(0, sin(f * 40)) * (1 - f / 0.16) : f < 9 ? low + (top - low) * ease((f - 0.16) / min(0.9, q.beat * 0.6)) : top;
    v.drop = toward(v.drop ?? top, y + (low - y) * fall, q.dt * (fall || f < 0.16 ? 14 : 3)); h.position.y = u.y + v.drop + (f > 1.5 ? sin(q.T * 9) * 0.004 : 0);
  },
  chapel(p, h, v, q) {
    const s = q.m.s.swing ??= q.m.fresh(); if (q.shot) s.v += (s.v < 0 ? -1 : 1) * 2; s.v = clamp(s.v, -2.6, 2.6); const a = q.m.spring('swing', 0.02 * gust(q.T, q.s), 0.72, 0.045, q.dt); h.rotation.set(a, 0, 0); p.clapper[0].rotation.x = -q.m.spring('clap', a * 1.15, 1.1, 0.25, q.dt);
  },
  censer(p, h, v, q) {
    const a = q.m.s.sx ??= q.m.fresh(), b = q.m.s.sz ??= q.m.fresh(); if (q.shot) { const k = q.T * 2.4; a.v += cos(k) * 1.1; b.v += sin(k) * 1.1; } h.rotation.set(q.m.spring('sx', 0.05 * gust(q.T, q.s), 0.48, 0.07, q.dt), sin(q.T * 0.4 + q.s) * 0.3, q.m.spring('sz', 0.05 * gust(q.T * 0.8, q.s + 3), 0.48, 0.07, q.dt));
  },
  furnace(p, h, v, q) { const tip = q.foe && q.wait < 0.3 ? ease(1 - q.wait / 0.3) : 1 - ease((q.f - 0.12) / 0.7); h.rotation.x = q.m.spring('tip', -0.12 + 0.5 * tip, 2.6, 0.45, q.dt); },
  crucible(p, h, v, q) { const tip = q.foe && q.wait < 0.45 ? ease(1 - q.wait / 0.45) : 1 - ease((q.f - 0.15) / 1.1), a = q.m.spring('tip', -0.5 + 0.55 * tip + 0.015 * gust(q.T, q.s), 1.8, 0.35, q.dt); h.rotation.x = a; p.cog.forEach((c, i) => { c.rotation.z = a * (i % 2 ? -3 : 3); }); },
  mortar(p, h, v, q) { gun(p, q, 0.24, 0.65, 1.12); }, bombard(p, h, v, q) { gun(p, q, 0.3, 0.9, 0.98); },
  crossbow(p, h, v, q) { if (q.shot) v.step = (v.step || 0) + 1; const a = q.m.spring('step', (v.step || 0) * PI / 3, 5, 0.6, q.dt); p.drum[0].rotation.z = a; p.cog.forEach((c, i) => { c.rotation.z = a * (i % 2 ? -0.9 : 0.55); }); },
  rivet(p, h, v, q) { if (q.shot) { v.step = (v.step || 0) + 1; (v.last ??= [9, 9])[v.step % 2] = 0; } const l = v.last ??= [9, 9]; p.barrel.forEach((b, i) => { l[i] += q.dt; b.position.z = b.userData.at[2] - 0.17 * recoil(l[i], 0.26); }); p.drums[0].rotation.x = q.m.spring('step', (v.step || 0) * PI / 3, 6, 0.55, q.dt); },
  needler(p, h, v, q) { const k = recoil(q.f, min(0.5, q.beat * 0.8)); p.plunger[0].position.z = 0.24 * k; p.cog[0].rotation.z = -k * 2.2; },
  tar(p, h, v, q) { // loosed, then wound back by the winch while the next harpoon slides in
    const f = q.f, load = f > 8 ? 1 : ease((f - 0.25) / max(0.5, q.beat * 0.72)), snap = f < 0.05 ? f / 0.05 : 1, draw = f > 8 ? 1 : max(1 - snap, load), shake = f < 0.6 ? sin(f * 60) * exp(-f * 9) * 0.05 : 0, z = 0.14 - 0.56 * draw + shake, bend = 0.16 * draw;
    p.limb.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * bend * -1; }); p.cord.forEach((c, i) => { const s = i ? 1 : -1, x = 0.9 * cos(bend) - 0.44 * sin(bend) * 0.6, tx = s * (0.12 + x), tz = 0.62 - 0.44 - 0.9 * sin(bend); c.position.set(tx, 0.3, tz); c.rotation.set(0, Math.atan2(-tx, z - tz), 0); c.scale.set(1, 1, Math.hypot(tx, z - tz)); });
    const on = f > 8 || f > 0.35; p.harpoon[0].visible = on; p.harpoon[0].position.z = z + 0.42 - (f > 8 ? 0 : (1 - ease((f - 0.35) / 0.4)) * 0.5); p.winch[0].rotation.x = -draw * 7;
  },
  sunbow(p, h, v, q) { // as the harpoon thrower, but the string is light
    const f = q.f, load = f > 8 ? 1 : ease((f - 0.3) / max(0.5, q.beat * 0.72)), draw = f > 8 ? 1 : max(1 - (f < 0.05 ? f / 0.05 : 1), load), z = 0.16 - 0.6 * draw + (f < 0.6 ? sin(f * 60) * exp(-f * 9) * 0.05 : 0), bend = 0.16 * draw;
    p.limb.forEach((l, i) => { l.rotation.y = (i ? -1 : 1) * bend; }); p.cord.forEach((c, i) => { const s = i ? 1 : -1, tx = s * (0.08 + cos(bend) - 0.42 * sin(bend)), tz = 0.62 - 0.42 * cos(bend) - sin(bend); c.position.set(tx, 0.32, tz); c.rotation.set(0, Math.atan2(-tx, z - tz), 0); c.scale.set(1, 1, Math.hypot(tx, z - tz)); });
    const on = f > 8 || f > 0.35; p.harpoon[0].visible = on; p.harpoon[0].position.z = z + 0.42 - (f > 8 ? 0 : (1 - ease((f - 0.35) / 0.4)) * 0.5);
  },
  dragon(p, h, v, q) { // it breathes, folds and stirs its wings, and rears up to spit fire
    const roar = q.f < 0.7 ? 1 - ease((q.f - 0.25) / 0.45) : q.foe && q.wait < 0.25 ? 0.6 * ease(1 - q.wait / 0.25) : 0, k = q.m.spring('roar', roar, 2.4, 0.6, q.dt), beat = 0.07 * sin(q.T * 1.3 + q.s) + 0.03 * sin(q.T * 2.9); h.scale.setScalar(1 + 0.012 * sin(q.T * 1.6 + q.s)); if (!q.foe) v.glance = (hash(floor(q.T * 0.3 + q.s)) - 0.5) * 1.8;
    p.wing.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(-0.5 - 0.35 * k, s * (0.5 - 0.5 * k), s * (0.62 + beat + 0.3 * k + 0.2 * k * sin(q.T * 14))); }); if (p.jaw) p.jaw[0].rotation.x = 0.04 + 0.5 * k;
  },
  meteor(p, h, v, q, u) { // it hangs there, turning; it dips as it throws, and glows up again
    const k = q.m.spring('dip', q.f < 0.25 ? 1 : 0, 2, 0.4, q.dt); h.position.y = u.y + 0.06 * sin(q.T * 0.9 + q.s) - 0.18 * k; h.rotation.y += q.dt * (0.35 + (q.foe ? 0.7 * (1 - clamp(q.wait / q.beat)) : 0)); h.scale.setScalar(1 - 0.12 * k); p.belt[0].rotation.y -= q.dt * 1.3;
  },
  titan(p, h, v, q, u) { // rises slowly, comes down at once, on the very moment the ground shakes
    const top = 0.55, low = -0.42, fall = q.foe && q.wait < 0.14 ? ((0.14 - q.wait) / 0.14) ** 2 : 0, f = q.f; const y = f < 0.2 ? low : f < 9 ? low + (top - low) * ease((f - 0.2) / min(1.1, q.beat * 0.7)) : 0.1 + 0.04 * sin(q.T * 0.8 + q.s);
    v.drop = toward(v.drop ?? 0.1, y + (low - y) * fall, q.dt * (fall || f < 0.2 ? 16 : 2.4)); h.position.y = u.y + v.drop; let d = (q.foe ? Math.atan2(q.foe.x - q.x, q.foe.z - q.z) : h.rotation.y) - h.rotation.y; d = Math.atan2(sin(d), cos(d)); h.rotation.y += d * min(1, q.dt * 4);
  },
  tempest(p, h, v, q, u) { const k = q.foe ? 1 - clamp(q.wait / q.beat) : 0, b = q.f < 0.2 ? 1 - q.f / 0.2 : 0; v.rev = (v.rev || 0.6) + ((0.6 + 6 * k * k) - (v.rev || 0.6)) * min(1, q.dt * 5); h.rotation.y += q.dt * 0.5; h.position.y = u.y + 0.03 * sin(q.T * 1.1 + q.s); h.scale.setScalar(1 + 0.1 * b); p.hoop[0].rotation.y += q.dt * v.rev; p.hoop[1].rotation.x += q.dt * v.rev * 1.4; p.hoop[1].rotation.z += q.dt * 0.4; },
  hurler(p, h, v, q) { // the arm flies up against the crossbar, shudders, and is wound down with a new stone
    const f = q.f, up = -2.02, down = -0.88, go = q.foe && q.wait < 0.09 ? ease(1 - q.wait / 0.09) * 0.8 : 0, a = f < 0.3 ? up + sin(f * 46) * exp(-f * 11) * 0.12 : f < 9 ? up + (down - up) * ease((f - 0.3) / max(0.4, q.beat * 0.62)) : down;
    v.arm = toward(v.arm ?? down, a + (up - a) * go, q.dt * 24); p.arm[0].rotation.x = v.arm; p.load[0].visible = f > min(0.75, q.beat * 0.55);
  },
  still(p, h, v, q) { const k = q.foe ? 1 - clamp(q.wait / q.beat) : 0; v.rev = (v.rev || 0.7) + ((0.7 + 7 * k * k) - (v.rev || 0.7)) * min(1, q.dt * 5); h.rotation.y += q.dt * v.rev; },
  toll(p, h, v, q) { const s = q.m.s.vane ??= q.m.fresh(); if (q.shot) s.v += 5; h.rotation.set(0, q.m.spring('vane', 0.8 * gust(q.T * 0.5, q.s), 0.5, 0.18, q.dt), 0); }, // a sign on a pole, turned by the wind
  volley() {},
  star(p, h, v, q) { // three fae, each on a path of its own, beating their wings
    p.fae.forEach((o, i) => { const w = 0.55 + i * 0.07, a = q.T * w + i * 2.094 + q.s, r = 0.55 + 0.1 * sin(q.T * 0.7 + i * 2); o.position.set(sin(a) * r, i * 0.13 - 0.06 + 0.09 * sin(q.T * 1.3 + i * 1.9) - 0.02 * sin(q.T * 26 + i), cos(a) * r); o.rotation.order = 'YXZ'; o.rotation.set(0.22, a + PI / 2, -0.18); });
    p.wingL.forEach((o, i) => { const b = sin(q.T * 26 + i * 2) * 0.5; o.rotation.y = b; p.wingR[i].rotation.y = -b; });
  },
  wisp(p, h, v, q, u) { h.position.y = u.y + 0.045 * gust(q.T * 0.8, q.s); h.rotation.set(0.02 * gust(q.T * 0.7, q.s), h.rotation.y + q.dt * (0.12 + (q.foe ? 0.25 : 0)), 0.02 * gust(q.T * 0.6, q.s + 2)); },
  reaper(p, h, v, q, u) { // the great hand gropes about, and clutches when the dead rise
    const grab = q.f < 0.12 ? ease(q.f / 0.12) : 1 - ease((q.f - 0.3) / 0.6), k = q.m.spring('grab', q.f > 8 ? 0 : grab, 4, 0.5, q.dt); h.rotation.set(0.14 * gust(q.T * 0.6, q.s) + 0.55 * k, 0.6 * gust(q.T * 0.35, q.s + 1), 0.12 * gust(q.T * 0.5, q.s + 4)); h.position.y = u.y + 0.05 * gust(q.T * 0.45, q.s) + 0.22 * k;
  },
  thorn(p, h, v, q, u) { const s = q.m.s.push ??= q.m.fresh(); if (q.shot) s.v -= 4.5; const k = q.m.spring('push', 0, 2.2, 0.3, q.dt), b = 1 + 0.025 * sin(q.T * 1.5 + q.s); h.scale.set(b - k * 0.45, b + k, b - k * 0.45); h.rotation.set(0.05 * gust(q.T, q.s), 0.1 * gust(q.T * 0.4, q.s), 0.05 * gust(q.T, q.s + 2)); h.position.y = u.y + k * 0.15; },
  moonbow(p, h, v, q) { const k = 1 + 0.02 * sin(q.T * 1.4 + q.s), b = q.m.s.back?.x || 0; h.scale.set(k - b * 0.2, k + b * 0.25, k - b * 0.2); },
  hawk(p, h, v, q) { const n = floor(q.T * 0.55 + q.s); if (!q.foe) v.glance = (hash(n + q.s) - 0.5) * 2.4; h.rotation.x += 0.02 * sin(q.T * 2.2); },
  hex(p, h, v, q, u) { const n = floor(q.T * 0.6 + q.s); if (!q.foe) v.glance = (hash(n + q.s) - 0.5) * 2; h.position.y = u.y + 0.03 * sin(q.T * 0.9 + q.s); const k = q.m.s.back?.x || 0; h.scale.setScalar(1 + k * 0.35 + 0.012 * sin(q.T * 2)); },
  moonwell(p, h, v, q, u) { h.position.y = u.y + 0.025 * sin(q.T * 0.8 + q.s); h.rotation.z = 0.05 * gust(q.T * 0.5, q.s); },
};
function gun(p, q, throw_, back, lie) { // the barrel jumps back in its cradle and is raised for near targets
  const b = p.barrel[0], a = q.m.spring('lie', lie - (q.foe ? (0.55 - q.near) * 0.4 : 0), 1.2, 0.8, q.dt), k = throw_ * recoil(q.f, back), [x, y, z] = b.userData.at; b.rotation.x = a; b.position.set(x, y - cos(a) * k, z - sin(a) * k);
}

// u: the model's loose parts. v: what we remember about this tower. t: the tower in the rules, or null for one that is only on show.
export function operate(u, v, t, foe, T, dt) {
  const h = u.head, m = u.mover ??= new Mover(t ? t.id : h.id % 40), shot = v.fired === 0; v.fired = (v.fired ?? 9) + dt;
  const q = { m, T, dt, x: t?.x, z: t?.z, shot, foe, f: v.fired, s: m.seed % 6.28, wait: t ? max(0, t.cd) : 9, beat: t ? 1 / t.stats.rate : 1, near: foe && t ? clamp(Math.hypot(foe.x - t.x, foe.z - t.z) / t.stats.range) : 0.5 }, k = HEAD[u.type];
  if (!FREE.has(u.type)) { // swings round with some weight
    if (foe && t) v.aim = Math.atan2(foe.x - t.x, foe.z - t.z); const goal = foe || v.glance === undefined ? v.aim || 0 : (v.aim || 0) + v.glance; let d = goal - (v.yaw ??= goal); d = Math.atan2(sin(d), cos(d)); v.turn = ((v.turn || 0) + d * 260 * dt) / (1 + 26 * dt + 260 * dt * dt); v.yaw += v.turn * dt; h.rotation.order = 'YXZ'; h.rotation.y = v.yaw;
  }
  if (k) { if (shot) (m.s.back ??= m.fresh()).v = -9; const b = m.spring('back', 0, 3.2, 0.38, dt); h.position.x = sin(h.rotation.y) * b * k[0]; h.position.z = cos(h.rotation.y) * b * k[0]; h.rotation.x = b * k[1] + gust(T, q.s) * k[2]; h.rotation.z = gust(T * 0.8, q.s + 2) * k[2]; }
  ACT[u.type]?.(u.parts, h, v, q, u);
}
