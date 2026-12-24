// Skeletons. A creature is one skin whose points are held by up to four bones each; the graphics chip bends the skin (surface.js), this file only works out where the bones are.
// All bones rest unturned, so a bone is just a point. Forward is +Z. Side 0 is x < 0, side 1 is x > 0 (the weapon hand).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part as stage } from './sculpt.js';

const S = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- small turn arithmetic on plain arrays: [x, y, z, w] ---------- */
const mul = (a, b, o) => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
const spin = (q, x, y, z, o) => { const [a, b, c, w] = q, u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x); o[0] = x + w * u + b * t - c * v; o[1] = y + w * v + c * u - a * t; o[2] = z + w * t + a * v - b * u; return o; };
const turn = (yaw, pitch, roll, o) => { // yaw, then pitch, then roll
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  o[0] = cy * sx * cz + sy * cx * sz; o[1] = sy * cx * cz - cy * sx * sz; o[2] = cy * cx * sz - sy * sx * cz; o[3] = cy * cx * cz + sy * sx * sz; return o; };
const M4 = new THREE.Matrix4(), VX = new THREE.Vector3(), VY = new THREE.Vector3(), VZ = new THREE.Vector3(), QT = new THREE.Quaternion();
const facing = (dx, dy, dz, px, py, pz, o) => { VY.set(-dx, -dy, -dz).normalize(); VZ.set(px, py, pz); VZ.addScaledVector(VY, -VZ.dot(VY)).normalize(); VX.crossVectors(VY, VZ); QT.setFromRotationMatrix(M4.makeBasis(VX, VY, VZ)); o[0] = QT.x; o[1] = QT.y; o[2] = QT.z; o[3] = QT.w; return o; };

export class Rig {
  // bones: [name, parent, x, y, z], parents first. limbs: [name, upper, lower, end, pole] are bent to reach a point.
  constructor(kind, bones, limbs = [], more = {}) {
    this.kind = kind; this.n = bones.length; this.id = {}; bones.forEach(([name], i) => { this.id[name] = i; });
    this.up = bones.map(b => b[1] === null ? -1 : this.id[b[1]]); this.at = bones.map(b => b.slice(2)); Object.assign(this, more);
    this.limbs = limbs.map(([a, b, c, pole]) => { const [i, j, k] = [a, b, c].map(q => this.id[q]), A = this.at[i], B = this.at[j], C = this.at[k], u = B.map((v, q) => v - A[q]), w = C.map((v, q) => v - B[q]), flip = q => [-q[0], -q[1], -q[2], q[3]];
      return { i, j, k, pole, u: Math.hypot(...u), w: Math.hypot(...w), qu: flip(facing(...u, ...pole, [])), qw: flip(facing(...w, ...pole, [])) }; });
  }
}
// One creature's present pose.
export class Pose {
  constructor(rig) { this.rig = rig; this.q = rig.at.map(() => [0, 0, 0, 1]); this.p = rig.at.map(a => [...a]); this.size = new Float32Array(rig.n).fill(1); this.frame = -1; this.base = 0; }
  // Turns bone i relative to its parent, and shifts it.
  set(i, yaw = 0, pitch = 0, roll = 0, x = 0, y = 0, z = 0) {
    const R = this.rig, u = R.up[i], a = R.at[i], p = this.p[i]; turn(yaw, pitch, roll, T);
    if (u < 0) { p[0] = a[0] + x; p[1] = a[1] + y; p[2] = a[2] + z; this.q[i][0] = T[0]; this.q[i][1] = T[1]; this.q[i][2] = T[2]; this.q[i][3] = T[3]; return; }
    const b = R.at[u], q = this.p[u]; spin(this.q[u], a[0] - b[0] + x, a[1] - b[1] + y, a[2] - b[2] + z, p); p[0] += q[0]; p[1] += q[1]; p[2] += q[2]; mul(this.q[u], T, this.q[i]);
  }
  // Puts bone i somewhere, regardless of its parent.
  put(i, x, y, z, yaw = 0, pitch = 0, roll = 0) { const p = this.p[i]; p[0] = x; p[1] = y; p[2] = z; turn(yaw, pitch, roll, this.q[i]); }
  // Bends limb n so that its end is at x, y, z; the joint points towards the pole. The end bone keeps its own turn.
  reach(n, x, y, z, px, py, pz, yaw = 0, pitch = 0, roll = 0) {
    const R = this.rig, L = R.limbs[n], H = this.p[L.i], b = R.at[L.i], u = R.up[L.i], q = this.p[u], c = R.at[u]; spin(this.q[u], b[0] - c[0], b[1] - c[1], b[2] - c[2], H); H[0] += q[0]; H[1] += q[1]; H[2] += q[2];
    let dx = x - H[0], dy = y - H[1], dz = z - H[2], d = Math.hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; d = Math.min((L.u + L.w) * 0.998, Math.max(Math.abs(L.u - L.w) + 0.01, d));
    const k = px * dx + py * dy + pz * dz; px -= k * dx; py -= k * dy; pz -= k * dz; const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
    const c1 = (L.u * L.u + d * d - L.w * L.w) / (2 * L.u * d), s1 = Math.sqrt(Math.max(0, 1 - c1 * c1)), K = this.p[L.j]; K[0] = H[0] + (dx * c1 + px * s1) * L.u; K[1] = H[1] + (dy * c1 + py * s1) * L.u; K[2] = H[2] + (dz * c1 + pz * s1) * L.u;
    const E = this.p[L.k]; E[0] = H[0] + dx * d; E[1] = H[1] + dy * d; E[2] = H[2] + dz * d;
    mul(facing(K[0] - H[0], K[1] - H[1], K[2] - H[2], px, py, pz, T), L.qu, this.q[L.i]); mul(facing(E[0] - K[0], E[1] - K[1], E[2] - K[2], px, py, pz, T), L.qw, this.q[L.j]); turn(yaw, pitch, roll, this.q[L.k]);
  }
  // Writes two pixels per bone: how it is turned, and how far it has moved.
  write(out, o) { const R = this.rig; for (let i = 0; i < R.n; i++, o += 8) { const q = this.q[i], a = R.at[i], p = this.p[i], s = this.size[i]; spin(q, a[0] * s, a[1] * s, a[2] * s, T); out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2]; out[o + 3] = q[3]; out[o + 4] = p[0] - T[0]; out[o + 5] = p[1] - T[1]; out[o + 6] = p[2] - T[2]; out[o + 7] = s; } }
}
const T = [0, 0, 0, 1];

/* ---------- joining the skin to the bones ---------- */
// hold(part, x, y, z, add) says which bones carry a point: add(bone, share).
export function skin(root, rig) {
  root.updateMatrixWorld(true); const by = new Map(), share = new Float32Array(rig.n), P = new THREE.Vector3(), seen = [];
  const add = (name, w) => { const i = rig.id[name]; if (i === undefined || !(w > 0.004)) return; if (!share[i]) seen.push(i); share[i] += w; };
  for (const kid of [...root.children]) {
    if (kid.name === 'arm0' || kid.name === 'arm1') { kid.rotation.set(0, 0, 0); kid.updateMatrixWorld(true); } // arms are joined on hanging straight
    kid.traverse(m => { if (!m.isMesh) return; const part = m.parent.name || kid.name || 'body', g = stage(() => { const g = m.geometry.clone().applyMatrix4(m.matrixWorld), p = g.attributes.position, n = p.count, B = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) {
        P.fromBufferAttribute(p, i); rig.hold(part, P.x, P.y, P.z, add, kid.userData.hold, i * 4); if (!seen.length) add(rig.root || 'hips', 1);
        seen.sort((a, b) => share[b] - share[a]); let sum = 0; const k = Math.min(4, seen.length); for (let j = 0; j < k; j++) sum += share[seen[j]]; let left = 255;
        for (let j = k - 1; j >= 0; j--) { const w = j ? Math.round(share[seen[j]] / sum * 255) : left; B[i * 4 + j] = seen[j]; W[i * 4 + j] = w; left -= w; } for (const j of seen) share[j] = 0; seen.length = 0;
      }
      g.setAttribute('bone', new THREE.BufferAttribute(B, 4)); g.setAttribute('hold', new THREE.BufferAttribute(W, 4, true)); return g; }); if (!by.has(m.material)) by.set(m.material, { list: [], cast: m.castShadow }); by.get(m.material).list.push(g); });
    kid.removeFromParent();
  }
  for (const [mat, { list, cast }] of by) { const m = new THREE.Mesh(stage(() => mergeGeometries(list)), mat); m.castShadow = m.receiveShadow = cast; root.add(m); }
  return root;
}
// Shares a point between bones that follow each other along a line. stops: the joints between them, as [place, half the width of the bend].
const along = (v, names, stops, add, k = 1) => { let rest = k; for (let i = 0; i < stops.length; i++) { const t = S(stops[i][0] - stops[i][1], stops[i][0] + stops[i][1], v); add(names[i], rest * (1 - t)); rest *= t; if (rest < 0.004) return; } add(names[stops.length], rest); };

// Two legs and two arms. J: where the joints are.
export function walkerRig(J) {
  const { hip, knee, ankle, sh, elbow, wrist, neck, spine, chest, heads = 1, hz = 0 } = J, b = [['hips', null, 0, hip[1] + 0.05, 0], ['spine', 'hips', 0, spine, 0], ['chest', 'spine', 0, chest, 0], ['neck', 'chest', 0, neck, hz * 0.6], ['head', 'neck', heads > 1 ? J.apart : 0, neck + 0.09, hz]];
  if (heads > 1) b.push(['head2', 'neck', -J.apart, neck + 0.09, hz]);
  for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['arm' + i, 'chest', s * sh[0], sh[1], sh[2] || 0], ['fore' + i, 'arm' + i, s * sh[0], sh[1] - elbow, sh[2] || 0], ['hand' + i, 'fore' + i, s * sh[0], sh[1] - wrist, sh[2] || 0], ['thigh' + i, 'hips', s * hip[0], hip[1], 0], ['shin' + i, 'thigh' + i, s * hip[0], knee, 0.012], ['foot' + i, 'shin' + i, s * hip[0], ankle, 0]); }
  if (J.cape) b.push(['cape1', 'chest', 0, sh[1] - 0.02, -0.1], ['cape2', 'cape1', 0, sh[1] - 0.45, -0.2], ['cape3', 'cape2', 0, sh[1] - 0.88, -0.28]);
  if (J.shield) b.push(['shield', null, ...J.shield]);
  if (J.wings) for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['wing' + i, 'chest', s * 0.12, chest + 0.12, -0.14], ['tip' + i, 'wing' + i, s * 0.85, chest + 0.5, -0.34]); }
  const wide = J.thick || 0.13, legs = [0, 1].map(i => ['thigh' + i, 'shin' + i, 'foot' + i, [0, 0, 1]]);
  const spine1 = (y, add, k) => along(y, ['hips', 'spine', 'chest', 'neck', 'head'], [[spine, 0.07], [chest, 0.09], [neck, 0.045], [neck + 0.075, 0.045]], add, k);
  const hold = (part, x, y, z, add, of, o) => {
    const i = x > 0 ? 1 : 0, s = i * 2 - 1;
    if (part === 'whole') { // one skin from neck to feet: the body itself knows how much of each point goes with a limb
      let rest = 1; for (const n of [0, 1]) { const a = of[o + n] / 255, l = of[o + 2 + n] / 255; if (a > 0.01) along(sh[1] - y, ['arm' + n, 'fore' + n, 'hand' + n], [[elbow, 0.05], [wrist + 0.02, 0.03]], add, a); if (l > 0.01) along(-y, ['thigh' + n, 'shin' + n, 'foot' + n], [[-knee, 0.06], [-ankle - 0.02, 0.035]], add, l); rest -= a + l; }
      if (rest > 0.01) spine1(y, add, rest); return; }
    if (part === 'arm0' || part === 'arm1') { const n = part.slice(3), d = sh[1] - y; if (Math.abs(z - (sh[2] || 0)) > wide || d > wrist) return add('hand' + n, 1); return along(d, ['arm' + n, 'fore' + n, 'hand' + n], [[elbow, 0.055], [wrist, 0.03]], add); }
    if (part === 'held') return add('hand1', 1);
    if (part === 'leg0' || part === 'leg1') return along(-y, ['thigh' + part[3], 'shin' + part[3], 'foot' + part[3]], [[-knee, 0.07], [-ankle - 0.02, 0.035]], add);
    if (part === 'shield') return add('shield', 1);
    if (part === 'head') return along(y, ['neck', heads > 1 && x < 0 ? 'head2' : 'head'], [[neck + 0.02, 0.07]], add);
    if (part === 'cape') { return along(-y, ['chest', 'cape1', 'cape2', 'cape3'], [[-sh[1] + 0.05, 0.06], [-sh[1] + 0.42, 0.2], [-sh[1] + 0.86, 0.22]], add); }
    if (part === 'wings' && Math.abs(x) > 0.1 && z < -0.05) return along(Math.abs(x), ['chest', 'wing' + i, 'tip' + i], [[0.16, 0.06], [0.9, 0.16]], add);
    let k = 1; // the skirt goes along with the legs
    if (y < hip[1]) { k = 1 - 0.68 * S(hip[1], hip[1] - 0.26, y); const t = S(-hip[0], hip[0], x); add('thigh0', (1 - k) * (1 - t)); add('thigh1', (1 - k) * t); }
    const pad = y > sh[1] - 0.16 && y < neck + 0.05 ? 0.55 * S(sh[0] - 0.03, sh[0] + 0.09, Math.abs(x)) : 0; if (pad) { add('arm' + i, pad * k); k *= 1 - pad; } // shoulder plates ride on the arm
    along(y, ['hips', 'spine', 'chest', 'neck', 'head'], [[spine, 0.07], [chest, 0.09], [neck, 0.045], [neck + 0.075, 0.045]], add, k);
  };
  return new Rig('walker', b, legs, { J, hold });
}
// Four legs. L: length, h: leg length, y: height of the body.
export function beastRig({ L, h, y, f, hy, hz, tail }) {
  const nz = 0.36 * L, b = [['hips', null, 0, y, -0.02], ['rump', 'hips', 0, y, -0.18 * L], ['chest', 'hips', 0, y, 0.14 * L], ['neck', 'chest', 0, y + 0.08, nz], ['head', 'neck', 0, hy, hz - 0.08]], tz = -0.52 * L;
  b.push(['tail1', 'rump', 0, y + 0.09, tz], ['tail2', 'tail1', 0, y + 0.02, tz - tail * 0.34], ['tail3', 'tail2', 0, y - tail * 0.2, tz - tail * 0.66]);
  const feet = [[-1, 1], [1, -1], [1, 1], [-1, -1]], limbs = feet.map(([s, e], i) => { const X = s * 0.125 * f, Y = h + 0.12, Z = e * 0.34 * L; b.push(['up' + i, e > 0 ? 'chest' : 'rump', X, Y, Z], ['low' + i, 'up' + i, X, Y - h * (e > 0 ? 0.56 : 0.61), Z + (e > 0 ? 0.01 : -0.065)], ['paw' + i, 'low' + i, X, Y - h * 0.97, Z]); return ['up' + i, 'low' + i, 'paw' + i, [0, 0, e]]; });
  const dy = hy - y - 0.08, dz = hz - 0.08 - nz, dl = Math.hypot(dy, dz);
  const hold = (part, x, q, z, add) => {
    if (part[0] === 'l') { const i = +part[3], e = feet[i][1], d = h + 0.12 - q; return along(d, ['up' + i, 'low' + i, 'paw' + i], [[h * (e > 0 ? 0.56 : 0.61), h * 0.1], [h * 0.95, h * 0.05]], add); }
    if (z < tz + 0.04) return along(tz - z, ['rump', 'tail1', 'tail2', 'tail3'], [[0, 0.04], [tail * 0.34, tail * 0.14], [tail * 0.66, tail * 0.14]], add);
    const t = ((q - y - 0.08) * dy + (z - nz) * dz) / dl; if (t > -0.1) { const front = S(-0.1, 0.1, t); if (front > 0.99) return along(t, ['neck', 'head'], [[dl - 0.02, 0.07]], add); add('neck', front); along(z, ['rump', 'hips', 'chest'], [[-0.18 * L, 0.13 * L], [0.12 * L, 0.13 * L]], add, 1 - front); return; }
    let k = 1; for (let i = 0; i < 4; i++) { const [s, e] = feet[i], X = x - s * 0.125 * f, Y = q - (h + 0.12), Z = z - e * 0.34 * L, w = 0.55 * Math.exp(-(X * X + Y * Y + Z * Z) / 0.018); if (w > 0.02) { add('up' + i, w); k -= w; } } // shoulders and haunches roll over the leg bones
    along(z, ['rump', 'hips', 'chest'], [[-0.18 * L, 0.13 * L], [0.12 * L, 0.13 * L]], add, Math.max(0, k));
  };
  return new Rig('beast', b, limbs, { hold, L, h, y, f, feet, reach: h * 0.97 + 0.02 });
}
// Real animals: the skin itself knows how much of each point goes with every leg and the tail. Anything laid on it later goes with the nearest point of the skin.
export function animalRig(J, body) {
  const feet = [[-1, 1], [1, -1], [1, 1], [-1, -1]], T = J.tail, [bx, by, bz] = J.body; void bx;
  const b = [['hips', null, 0, by, bz], ['rump', 'hips', ...J.rump], ['chest', 'hips', ...J.chest], ['neck', 'chest', ...J.neck], ['head', 'neck', ...J.head], ['tail1', 'rump', ...T[0]], ['tail2', 'tail1', ...T[1]], ['tail3', 'tail2', ...T[2]]];
  const legs = feet.map(([s, e], i) => { const L = e > 0 ? J.front : J.rear; L.forEach(([x, y, z], q) => b.push([['up', 'low', 'paw'][q] + i, q ? ['up', 'low'][q - 1] + i : e > 0 ? 'chest' : 'rump', s * x, y, z])); return [['up' + i, 'low' + i, 'paw' + i, [0, 0, e]], L]; });
  const far = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), nk = [0, 1, 2].map(a => J.head[a] - J.neck[a]), nl = Math.hypot(...nk), tl = far(T[0], T[1]), tm = tl + far(T[1], T[2]), len = J.chest[2] - J.rump[2], reach = Math.min(...[J.front, J.rear].map(L => far(L[0], L[1]) + far(L[1], L[2])));
  const own = (hold, i, x, y, z, add) => {
    let k = 1; for (let n = 0; n < 4; n++) { const w = hold[i + n] / 255; if (w < 0.01) continue; k -= w; const L = legs[n][1], d = L[0][1] - y; along(d, ['up' + n, 'low' + n, 'paw' + n], [[L[0][1] - L[1][1], 0.045], [L[0][1] - L[2][1], 0.03]], add, w); }
    if (k < 0.01) return; const t = hold.tail[i >> 2] / 255; if (t > 0.01) { along(far([0, y, z], T[0]), ['tail1', 'tail2', 'tail3'], [[tl, tl * 0.4], [tm, tl * 0.4]], add, k * t); k *= 1 - t; }
    const q = ((y - J.neck[1]) * nk[1] + (z - J.neck[2]) * nk[2]) / nl, f = S(-0.14, 0.12, q); if (f > 0.01) along(q, ['neck', 'head'], [[nl - 0.02, 0.09]], add, k * f); if (f < 0.99) along(z, ['rump', 'hips', 'chest'], [[(J.rump[2] + bz) / 2, len * 0.22], [(bz + J.chest[2]) / 2, len * 0.22]], add, k * (1 - f));
  };
  const P = body.attributes.position.array, H = body.userData.hold, C = 0.09, grid = new Map(), key = (x, y, z) => (x + 99) * 40000 + (y + 99) * 200 + z + 99; for (let i = 0; i < P.length; i += 3) { const q = key(Math.floor(P[i] / C), Math.floor(P[i + 1] / C), Math.floor(P[i + 2] / C)); grid.has(q) ? grid.get(q).push(i) : grid.set(q, [i]); }
  const near = (x, y, z) => { let d = 1e9, r = 0; const a = Math.floor(x / C), c = Math.floor(y / C), e = Math.floor(z / C), look = i => { const u = P[i] - x, v = P[i + 1] - y, w = P[i + 2] - z, q = u * u + v * v + w * w; if (q < d) { d = q; r = i; } }; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) grid.get(key(a + i, c + j, e + k))?.forEach(look); if (d > 1) for (let i = 0; i < P.length; i += 3) look(i); return r; };
  const hold = (part, x, y, z, add, mine, i) => { if (mine) return own(mine, i, x, y, z, add); const n = near(x, y, z); own(H, n / 3 * 4, P[n], P[n + 1], P[n + 2], add); };
  return new Rig('beast', b, legs.map(l => l[0]), { hold, h: J.front[0][1] - 0.12, y: by, feet, reach, near });
}
// Birds, bats and moths. beats: wing beats per second.
export function flyerRig({ head = true, beats = 2, glide = 0 }) {
  const b = [['hips', null, 0, 0, 0], ['head', 'hips', 0, 0.05, 0.24], ['tail', 'hips', 0, 0, -0.18]]; for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['in' + i, 'hips', s * 0.09, 0.05, 0.12], ['out' + i, 'in' + i, s * 0.45, 0.09, 0.18], ['tip' + i, 'out' + i, s * 0.76, 0.08, 0.14]); }
  return new Rig('flyer', b, [], { beats, glide, hold: (part, x, y, z, add) => { if (part[0] === 'w') { const i = part[4]; return along(Math.abs(x), ['in' + i, 'out' + i, 'tip' + i], [[0.45, 0.13], [0.76, 0.12]], add); } if (!head) return add('hips', 1); if (z < 0) return along(-z, ['hips', 'tail'], [[0.2, 0.08]], add); along(z, ['hips', 'head'], [[0.24, 0.08]], add); } });
}
// Spiders and scorpions. feet: [x, y, z, turn] of each leg.
export function crawlerRig(feet, sting) {
  const b = [['hips', null, 0, 0.46, 0.1], ['jaw', 'hips', 0, 0.44, 0.3], ['rear', 'hips', 0, 0.47, sting ? -0.5 : -0.1], ['hook', 'rear', 0, sting ? 1.1 : 0.55, sting ? -0.9 : -0.4]], limbs = [], P = (n, x, y) => { const [X, Y, Z, a] = feet[n]; return [X + x * Math.cos(a), Y + y, Z - x * Math.sin(a)]; };
  feet.forEach((_, n) => { const s = n < 4 ? -1 : 1; b.push(['up' + n, 'hips', ...P(n, 0, 0)], ['low' + n, 'up' + n, ...P(n, s * 0.41, 0.267)], ['paw' + n, 'low' + n, ...P(n, s * 0.622, -0.33)]); limbs.push(['up' + n, 'low' + n, 'paw' + n, [s * 0.3, 1, 0]]); });
  const hold = (part, x, y, z, add) => { if (part[0] === 'l') { const n = +part[3], [X, , Z] = feet[n]; return along(Math.hypot(x - X, z - Z), ['up' + n, 'low' + n], [[0.41, 0.03]], add); } if (z > 0.2) return along(z, ['hips', 'jaw'], [[0.32, 0.05]], add); if (sting && y > 0.6) return along(y, ['rear', 'hook'], [[1.05, 0.2]], add); along(-z, ['hips', 'rear'], [[sting ? 0.5 : 0.08, sting ? 0.12 : 0.05]], add); };
  return new Rig('crawler', b, limbs, { hold, feet: feet.map((_, n) => P(n, (n < 4 ? -1 : 1) * 0.622, -0.33)), sting });
}
// A long body that follows the road.
export function snakeRig(n = 12, gap = 0.26) {
  const b = []; for (let i = 0; i < n; i++) b.push(['s' + i, null, 0, 0.16, -i * gap]); b.push(['neck', 's0', 0, 0.3, 0], ['head', 'neck', 0, 0.66, 0.16]);
  return new Rig('snake', b, [], { gap, long: n, root: 's0', hold: (part, x, y, z, add) => { const i = +part.slice(1), d = z + i * gap; if (i === 0 && y > 0.32) return along(y, ['s0', 'neck', 'head'], [[0.36, 0.05], [0.64, 0.07]], add); const o = 0.5 * S(0.02, 0.17, Math.abs(d)), j = d > 0 ? i - 1 : i + 1; if (j < 0 || j >= n) return add(part, 1); add(part, 1 - o); add('s' + j, o); } });
}
// A ghost: a body with sleeves over a long torn robe.
export function shadeRig(jaw) {
  const b = [['hips', null, 0, 0.92, 0], ['chest', 'hips', 0, 1.02, 0], ['head', 'chest', 0, 1.17, 0], ['arm0', 'chest', -0.24, 1.06, 0.02], ['arm1', 'chest', 0.24, 1.06, 0.02], ['robe1', 'hips', 0, 0.8, 0], ['robe2', 'robe1', 0, 0.5, -0.04], ['robe3', 'robe2', 0, 0.22, -0.08]]; if (jaw) b.push(['jaw', 'head', 0, ...jaw]);
  return new Rig('shade', b, [], { hold: (part, x, y, z, add) => { if (part === 'skull') return add('head', 1); if (part === 'jaw') return add('jaw', 1); const a = Math.abs(x) > 0.18 && y < 1.12 && (z > 0.02 || y > 0.68) ? S(0.18, 0.27, Math.abs(x)) : 0; if (a) add(x > 0 ? 'arm1' : 'arm0', a); if (y > 0.92) along(y, ['hips', 'chest', 'head'], [[0.98, 0.05], [1.14, 0.05]], add, 1 - a); else along(-y, ['hips', 'robe1', 'robe2', 'robe3'], [[-0.84, 0.06], [-0.5, 0.12], [-0.2, 0.12]], add, 1 - a); } });
}

// Monsters. Two legs, bent like an animal's or straight; a head that hangs forward from hunched shoulders, a jaw that opens, and a tail for some.
// J: hip [x, y], knee and ankle [y, z], sh [x, y, z], elbow, wrist (below the shoulder), neckAt and headAt [y, z], jaw [y, z] of its hinge below the head, tail [[y, z] x 3], apart (two heads).
export function fiendRig(J) {
  const [hx, hy] = J.hip, [sx, sy, sz] = J.sh, two = J.heads > 1, X = two ? J.apart : 0, b = [['hips', null, 0, hy + 0.05, 0], ['spine', 'hips', 0, J.spine, J.lean * 0.15], ['chest', 'spine', 0, J.chest, J.lean * 0.5], ['neck', 'chest', 0, ...J.neckAt], ['head', 'neck', X, ...J.headAt], ['jaw', 'head', X, J.headAt[0] + J.jaw[0], J.headAt[1] + J.jaw[1]]];
  if (two) b.push(['head2', 'neck', -X, ...J.headAt], ['jaw2', 'head2', -X, J.headAt[0] + J.jaw[0], J.headAt[1] + J.jaw[1]]);
  for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['arm' + i, 'chest', s * sx, sy, sz], ['fore' + i, 'arm' + i, s * sx, sy - J.elbow, sz], ['hand' + i, 'fore' + i, s * sx, sy - J.wrist, sz], ['thigh' + i, 'hips', s * hx, hy, 0], ['shin' + i, 'thigh' + i, s * hx, ...J.kneeAt], ['foot' + i, 'shin' + i, s * hx, ...J.ankleAt]); }
  if (J.cape) b.push(['cape1', 'chest', 0, sy - 0.02, sz - 0.2], ['cape2', 'cape1', 0, sy - 0.45, sz - 0.3], ['cape3', 'cape2', 0, sy - 0.88, sz - 0.36]);
  if (J.shield) b.push(['shield', null, ...J.shield]);
  if (J.wings) for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['wing' + i, 'chest', s * 0.12, sy, sz - 0.16], ['tip' + i, 'wing' + i, s * J.span, sy + 0.45, sz - 0.34]); }
  if (J.tail) J.tail.forEach(([y, z], i) => b.push(['tail' + (i + 1), i ? 'tail' + i : 'hips', 0, y, z]));
  const stack = (y, add, k = 1) => along(y, ['hips', 'spine', 'chest'], [[J.spine, 0.08], [J.chest, 0.09]], add, k), dy = J.headAt[0] - J.neckAt[0], dz = J.headAt[1] - J.neckAt[1], dl = Math.hypot(dy, dz), T = J.tail, t1 = T && Math.hypot(T[1][0] - T[0][0], T[1][1] - T[0][1]), t2 = T && t1 + Math.hypot(T[2][0] - T[1][0], T[2][1] - T[1][1]);
  const hold = (part, x, y, z, add) => {
    const i = x > 0 ? 1 : 0, n = part.at(-1);
    if (part.startsWith('skull')) return add(n === '2' ? 'head2' : 'head', 1); if (part.startsWith('jaw')) return add(n === '2' ? 'jaw2' : 'jaw', 1); if (part === 'held') return add('hand1', 1); if (part === 'shield') return add('shield', 1);
    if (part.startsWith('arm')) { const d = sy - y; return along(d, ['arm' + n, 'fore' + n, 'hand' + n], [[J.elbow, 0.06], [J.wrist, 0.035]], add); }
    if (part.startsWith('pad')) { add('chest', 0.5); return add('arm' + n, 0.5); }
    if (part.startsWith('leg')) return along(-y, ['thigh' + n, 'shin' + n, 'foot' + n], [[-J.kneeAt[0], 0.07], [-J.ankleAt[0], 0.04]], add);
    if (part === 'cape') return along(-y, ['chest', 'cape1', 'cape2', 'cape3'], [[-sy + 0.05, 0.06], [-sy + 0.42, 0.2], [-sy + 0.86, 0.22]], add);
    if (part === 'tail') return along(Math.hypot(y - T[0][0], z - T[0][1]), ['tail1', 'tail2', 'tail3'], [[t1, t1 * 0.45], [t2, t1 * 0.45]], add);
    if (part === 'wings') return along(Math.abs(x), ['chest', 'wing' + i, 'tip' + i], [[0.14, 0.06], [J.span, 0.14]], add);
    if (part === 'skirt') { const q = S(hy + 0.02, hy - 0.3, y) * 0.7, t = S(-hx, hx, x); add('thigh0', q * (1 - t)); add('thigh1', q * t); return add('hips', 1 - q); }
    if (two) { const t = S(0.02, 0.2, y - J.neckAt[0]); if (t > 0.01) { add('neck', t * 0.35); add(i ? 'head' : 'head2', t * 0.65); } return stack(y, add, 1 - t); }
    const t = ((y - J.neckAt[0]) * dy + (z - J.neckAt[1]) * dz) / dl, f = S(-0.05, 0.1, t); if (f > 0.01) { const h = S(dl - 0.08, dl + 0.03, t); add('neck', f * (1 - h)); add('head', f * h); } if (f < 0.99) stack(y, add, 1 - f);
  };
  return new Rig('walker', b, [0, 1].map(i => ['thigh' + i, 'shin' + i, 'foot' + i, [0, 0, 1]]), { J: { ...J, ankle: J.ankleAt[0], heel: J.ankleAt[1], knee: J.kneeAt[0], thick: J.thick || 0.15 }, hold });
}
// Monsters on four legs. J: front and rear [[x, y, z] x 3] (shoulder or hip, the joint that bends, ankle), body, rump, chest [y, z], neckAt, headAt, jaw [y, z], tail [[y, z] x 3].
export function stalkerRig(J) {
  const feet = [[-1, 1], [1, -1], [1, 1], [-1, -1]], b = [['hips', null, 0, ...J.body], ['rump', 'hips', 0, ...J.rump], ['chest', 'hips', 0, ...J.chest], ['neck', 'chest', 0, ...J.neckAt], ['head', 'neck', 0, ...J.headAt], ['jaw', 'head', 0, J.headAt[0] + J.jaw[0], J.headAt[1] + J.jaw[1]]], far = (a, c) => Math.hypot(...a.map((v, i) => v - c[i])), T = J.tail; T.forEach(([y, z], i) => b.push(['tail' + (i + 1), i ? 'tail' + i : 'rump', 0, y, z]));
  const legs = feet.map(([s, e], i) => { const L = e > 0 ? J.front : J.rear; L.forEach(([x, y, z], q) => b.push([['up', 'low', 'paw'][q] + i, q ? ['up', 'low'][q - 1] + i : e > 0 ? 'chest' : 'rump', s * x, y, z])); return L; });
  const t1 = far(T[0], T[1]), t2 = t1 + far(T[1], T[2]), dy = J.headAt[0] - J.neckAt[0], dz = J.headAt[1] - J.neckAt[1], dl = Math.hypot(dy, dz), len = J.chest[1] - J.rump[1], mid = J.body[1], spine = (z, add, k) => along(z, ['rump', 'hips', 'chest'], [[(J.rump[1] + mid) / 2, len * 0.22], [(J.chest[1] + mid) / 2, len * 0.22]], add, k);
  const hold = (part, x, y, z, add) => {
    const n = part.at(-1); if (part === 'skull') return add('head', 1); if (part === 'jaw') return add('jaw', 1);
    if (part.startsWith('leg')) { const L = legs[n], q = S(L[0][1] + 0.12, L[0][1] - 0.12, y); add(feet[n][1] > 0 ? 'chest' : 'rump', (1 - q) * 0.6); return along(-y, ['up' + n, 'low' + n, 'paw' + n], [[-L[1][1], 0.05], [-L[2][1], 0.035]], add, 1 - (1 - q) * 0.6); }
    if (part === 'tail') return along(Math.hypot(y - T[0][0], z - T[0][1]), ['tail1', 'tail2', 'tail3'], [[t1, t1 * 0.45], [t2, t1 * 0.45]], add);
    const t = ((y - J.neckAt[0]) * dy + (z - J.neckAt[1]) * dz) / dl, f = S(-0.1, 0.1, t); if (f > 0.01) { const h = S(dl - 0.1, dl + 0.03, t); add('neck', f * (1 - h)); add('head', f * h); } if (f < 0.99) spine(z, add, 1 - f);
  };
  return new Rig('beast', b, feet.map(([, e], i) => ['up' + i, 'low' + i, 'paw' + i, [0, 0, e]]), { hold, h: J.front[0][1] - 0.12, y: J.body[0], feet, reach: Math.min(...[J.front, J.rear].map(L => far(L[0], L[1]) + far(L[1], L[2]))) });
}
// Monsters in the air: like the birds, with a jaw and a long tail that swings after them. span: where the wing bends.
export function drakeRig({ beats = 1.6, glide = 0.6, head = [0.1, 0.34], tail = [[0, -0.2], [-0.02, -0.48], [-0.05, -0.8]], jaw = [-0.02, 0.02] }) {
  const b = [['hips', null, 0, 0, 0], ['head', 'hips', 0, ...head], ['jaw', 'head', 0, head[0] + jaw[0], head[1] + jaw[1]], ['tail', 'hips', 0, ...tail[0]], ['tail2', 'tail', 0, ...tail[1]], ['tail3', 'tail2', 0, ...tail[2]]]; for (const i of [0, 1]) { const s = i * 2 - 1; b.push(['in' + i, 'hips', s * 0.1, 0.07, 0.1], ['out' + i, 'in' + i, s * 0.48, 0.12, 0.16], ['tip' + i, 'out' + i, s * 0.86, 0.1, 0.1]); }
  return new Rig('flyer', b, [], { beats, glide, hold: (part, x, y, z, add) => { const i = part.at(-1); if (part.startsWith('wing')) return along(Math.abs(x), ['in' + i, 'out' + i, 'tip' + i], [[0.48, 0.13], [0.86, 0.12]], add); if (part === 'skull') return add('head', 1); if (part === 'jaw') return add('jaw', 1); if (z < 0) return along(-z, ['hips', 'tail', 'tail2', 'tail3'], [[-tail[0][1], 0.08], [-tail[1][1], 0.12], [-tail[2][1], 0.12]], add); along(z, ['hips', 'head'], [[head[1] - 0.12, 0.12]], add); } });
}
// A serpent with several necks. necks: [root, bend, skull] of each, as points; jaws: [y, z] of each hinge below its skull.
export function hydraRig({ n = 11, gap = 0.26, necks, jaws }) {
  const b = []; for (let i = 0; i < n; i++) b.push(['s' + i, null, 0, 0.16, -i * gap]); necks.forEach(([a, c, d], i) => b.push(['root' + i, 's0', ...a], ['bend' + i, 'root' + i, ...c], ['head' + i, 'bend' + i, ...d], ['jaw' + i, 'head' + i, d[0], d[1] + jaws[i][0], d[2] + jaws[i][1]]));
  return new Rig('snake', b, [], { gap, long: n, necks: necks.length, root: 's0', hold: (part, x, y, z, add) => {
    const i = +part.at(-1); if (part.startsWith('skull')) return add('head' + i, 1); if (part.startsWith('jaw')) return add('jaw' + i, 1);
    if (part.startsWith('neck')) { const [a, c, d] = necks[i], far = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), u = far(a, c), w = far(c, d), t1 = ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1]) + (z - a[2]) * (c[2] - a[2])) / u, t2 = ((x - c[0]) * (d[0] - c[0]) + (y - c[1]) * (d[1] - c[1]) + (z - c[2]) * (d[2] - c[2])) / w; return along(t2 > 0 && t1 > u * 0.6 ? u + t2 : Math.min(t1, u), ['s0', 'root' + i, 'bend' + i, 'head' + i], [[0.02, 0.09], [u, 0.13], [u + w - 0.03, 0.06]], add); }
    const q = +part.slice(1), e = z + q * gap, o = 0.5 * S(0.02, 0.17, Math.abs(e)), j = e > 0 ? q - 1 : q + 1; if (j < 0 || j >= n) return add(part, 1); add(part, 1 - o); add('s' + j, o); } });
}
