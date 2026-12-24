// Digital clay: bodies are modelled as soft lumps that melt into each other, then skinned with one smooth mesh.
// That gives muscles, folds and creases that stacked balls and tubes cannot. Shadow in the creases is baked into the colour.
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const rgb = {}, col = c => rgb[c] ??= (q => [q.r, q.g, q.b])(new THREE.Color(c));
export const noise = (x, y, z) => Math.sin(x * 1.7 + Math.sin(y * 2.3 + z)) * Math.sin(y * 1.9 + Math.sin(z * 2.1 + x)) * Math.sin(z * 1.6 + Math.sin(x * 2.7 + y));

// Sculpting a whole body takes longer than one frame. bySteps() runs a builder until its time is up, and picks it up again on
// the next call: finished pieces are remembered in order, so the builder simply runs through them again. Returns null until done.
const LATER = Symbol('later'); let job = null;
export function bySteps(store, ms, make) {
  job = { list: store, i: 0, made: 0, until: performance.now() + ms };
  try { return make(); } catch (e) { if (e !== LATER) throw e; return null; } finally { job = null; }
}
function piece(make) {
  if (!job) return make(); if (job.i < job.list.length) return job.list[job.i++];
  if (job.made && performance.now() > job.until) throw LATER;
  job.made++; job.i++; const g = make(); job.list.push(g); return g;
}
// A larger part that may hold pieces of its own. Once it is finished only the result is kept, so later runs skip all of its work.
export function part(make) {
  if (!job) return make(); const list = job.list, i = job.i; let box = list[i];
  if (!box) { if (job.made && performance.now() > job.until) throw LATER; list.push(box = { steps: [], done: null }); }
  if (!box.done) { job.list = box.steps; job.i = 0; try { box.done = [make()]; box.steps = null; job.made++; } finally { job.list = list; } }
  job.i = i + 1; return box.done[0];
}

export class Clay {
  // melt: how far lumps flow into each other. color: starting colour.
  constructor(color, melt = 0.04) { this.c = color; this.k = melt; this.list = []; this.rough = null; }
  limb(pts, o = {}) { this.list.push({ pts, ...o }); return this; } // rows of [x, y, z, radius]
  blob(p, r, o = {}) { this.list.push({ p, r: typeof r === 'number' ? [r, r, r] : r, m: o.rot && new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)).transpose()).elements, ...o }); return this; }
  cut(p, r, o) { return this.blob(p, r, { ...o, cut: true }); }
  stain(p, r, c, o) { return this.blob(p, r, { ...o, c, stain: true }); } // colour only
  both(fn) { fn(-1); fn(1); return this; }

  bake(h) {
    const pad = Math.max(0.1, h * 3.2), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const q of this.list) {
      const L = [1e9, 1e9, 1e9], H = [-1e9, -1e9, -1e9];
      if (q.pts) for (const p of q.pts) for (let i = 0; i < 3; i++) { L[i] = Math.min(L[i], p[i] - p[3]); H[i] = Math.max(H[i], p[i] + p[3]); }
      else { const R = q.m ? Math.max(...q.r) : 0; for (let i = 0; i < 3; i++) { L[i] = q.p[i] - (R || q.r[i]); H[i] = q.p[i] + (R || q.r[i]); } }
      q.lo = L; q.hi = H; if (!q.cut && !q.stain) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], L[i]); hi[i] = Math.max(hi[i], H[i]); }
    }
    const O = this.o = lo.map(v => v - h * 3), N = this.n = hi.map((v, i) => Math.ceil((v - O[i]) / h) + 4), [nx, ny, nz] = N, sx = nx, sy = nx * ny; this.h = h;
    const F = this.f = new Float32Array(nx * ny * nz).fill(1), C = this.cc = new Float32Array(F.length * 3), base = col(this.c); for (let i = 0; i < F.length; i++) C.set(base, i * 3);
    for (const q of this.list) {
      const k = q.k ?? this.k, c = q.c && col(q.c), m = pad + k, a = [0, 1, 2].map(i => clamp(Math.floor((q.lo[i] - m - O[i]) / h), 0, N[i] - 1)), b = [0, 1, 2].map(i => clamp(Math.ceil((q.hi[i] + m - O[i]) / h), 0, N[i] - 1));
      for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) {
        const X = O[0] + x * h, Y = O[1] + y * h, Z = O[2] + z * h, i = x + y * sx + z * sy; let d;
        if (q.pts) {
          d = 1e3; for (let j = 0; j < q.pts.length - 1; j++) { const A = q.pts[j], B = q.pts[j + 1], bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = X - A[0], py = Y - A[1], pz = Z - A[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9)), ex = px - bx * t, ey = py - by * t, ez = pz - bz * t; d = Math.min(d, Math.sqrt(ex * ex + ey * ey + ez * ez) - A[3] - (B[3] - A[3]) * t); }
        } else {
          let px = X - q.p[0], py = Y - q.p[1], pz = Z - q.p[2]; const e = q.m; if (e) { const u = e[0] * px + e[3] * py + e[6] * pz, v = e[1] * px + e[4] * py + e[7] * pz; pz = e[2] * px + e[5] * py + e[8] * pz; px = u; py = v; }
          const [rx, ry, rz] = q.r; px /= rx; py /= ry; pz /= rz; const k0 = Math.sqrt(px * px + py * py + pz * pz); px /= rx; py /= ry; pz /= rz; const k1 = Math.sqrt(px * px + py * py + pz * pz); d = k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
        }
        const f = F[i];
        if (q.stain) { const t = clamp(-d / (q.soft || 0.03) + 0.5) * (q.much ?? 1); for (let j = 0; j < 3; j++) C[i * 3 + j] += (c[j] - C[i * 3 + j]) * t; }
        else if (q.cut) { const t = clamp(0.5 - 0.5 * (f + d) / k); F[i] = f + (-d - f) * t + k * t * (1 - t); if (c) for (let j = 0; j < 3; j++) C[i * 3 + j] += (c[j] - C[i * 3 + j]) * t; }
        else { const t = clamp(0.5 + 0.5 * (f - d) / k); F[i] = f + (d - f) * t - k * t * (1 - t); if (c || q.pts || q.p) { const cc = c || base; for (let j = 0; j < 3; j++) C[i * 3 + j] += (cc[j] - C[i * 3 + j]) * t; } }
      }
    }
    if (this.rough) for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) if (Math.abs(F[i]) < h * 4) F[i] += this.rough(O[0] + x * h, O[1] + y * h, O[2] + z * h);
    return this;
  }
  at(x, y, z) { // distance to the surface, negative inside
    const { o, n, h, f } = this; x = clamp((x - o[0]) / h, 0, n[0] - 1.001); y = clamp((y - o[1]) / h, 0, n[1] - 1.001); z = clamp((z - o[2]) / h, 0, n[2] - 1.001);
    const X = x | 0, Y = y | 0, Z = z | 0, i = X + Y * n[0] + Z * n[0] * n[1], a = 1, b = n[0], c = n[0] * n[1], L = (p, q, t) => p + (q - p) * t; x -= X; y -= Y; z -= Z;
    return L(L(L(f[i], f[i + a], x), L(f[i + b], f[i + a + b], x), y), L(L(f[i + c], f[i + a + c], x), L(f[i + b + c], f[i + a + b + c], x), y), z);
  }
  slope(x, y, z) { const e = this.h * 0.8, a = this.at(x + e, y, z) - this.at(x - e, y, z), b = this.at(x, y + e, z) - this.at(x, y - e, z), c = this.at(x, y, z + e) - this.at(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }

  // h: size of one facet. dark: strength of the shadow in creases.
  geo(h, dark = 1) {
    // A facet wider than an arm would skip the arm, so the coarse far-away shapes stop near the size of their thickest part.
    let r = 0; for (const q of this.list) if (!q.cut && !q.stain) r = Math.max(r, q.pts ? Math.max(...q.pts.map(p => p[3])) : Math.min(...q.r)); h = Math.min(h, Math.max(r * 1.2, h * 0.55)); const done = piece(() => [this.skin(h, dark), this.f, this.n, this.o]); [, this.f, this.n, this.o] = done; this.h = h; return done[0]; }
  skin(h, dark) {
    this.bake(h); const { f: F, n: [nx, ny, nz], o: O, cc: C } = this, sx = nx, sy = nx * ny, cell = new Int32Array(F.length).fill(-1), pos = [], nor = [], paint = [], idx = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], off = [0, 1, sx, sx + 1, sy, sy + 1, sy + sx, sy + sx + 1];
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const i = x + y * sx + z * sy; let m = 0; for (let j = 0; j < 8; j++) if (F[i + off[j]] < 0) m |= 1 << j; if (!m || m === 255) continue;
      let px = 0, py = 0, pz = 0, n = 0; for (const [a, b] of E) { if ((m >> a & 1) === (m >> b & 1)) continue; const u = F[i + off[a]], t = u / (u - F[i + off[b]]), mix = s => (a >> s & 1) + ((b >> s & 1) - (a >> s & 1)) * t; px += mix(0); py += mix(1); pz += mix(2); n++; }
      px = O[0] + (x + px / n) * h; py = O[1] + (y + py / n) * h; pz = O[2] + (z + pz / n) * h; const N = this.slope(px, py, pz), d = clamp(this.at(px, py, pz), -h / 2, h / 2); px -= N[0] * d; py -= N[1] * d; pz -= N[2] * d;
      let shut = 0; for (const [s, w] of [[0.02, 9], [0.045, 5], [0.09, 2.6]]) shut += Math.max(0, s - this.at(px + N[0] * s, py + N[1] * s, pz + N[2] * s)) * w; const k = clamp(1.06 - shut * 1.15 * dark, 0.22, 1) * (0.93 + N[1] * 0.1) * (this.rough ? 1 - clamp(this.rough(px, py, pz) * 26, 0, 0.5) : 1);
      cell[i] = pos.length / 3; pos.push(px, py, pz); nor.push(...N); paint.push(C[i * 3] * k, C[i * 3 + 1] * k, C[i * 3 + 2] * k);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const i = x + y * sx + z * sy, a = F[i] < 0;
      if (a !== F[i + 1] < 0) quad(cell[i - sx - sy], cell[i - sy], cell[i], cell[i - sx], !a);
      if (a !== F[i + sx] < 0) quad(cell[i - 1 - sy], cell[i - 1], cell[i], cell[i - sy], !a);
      if (a !== F[i + sy] < 0) quad(cell[i - 1 - sx], cell[i - sx], cell[i], cell[i - 1], !a);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 3)); g.setIndex(idx); return g;
  }

  // A strap or belt that lies on the baked surface: the loop where a plane through p cuts the body.
  strap(p, normal, wide, color, o = {}) {
    const N = new THREE.Vector3(...normal).normalize(), A = new THREE.Vector3(1, 0, 0); if (Math.abs(N.x) > 0.9) A.set(0, 0, 1); A.addScaledVector(N, -A.dot(N)).normalize(); const B = N.clone().cross(A), n = o.n || 40, th = o.thick ?? 0.014, c = col(color), rows = [], q = new THREE.Vector3(), reach = o.reach || 0.7;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28319, dx = A.x * Math.cos(a) + B.x * Math.sin(a), dy = A.y * Math.cos(a) + B.y * Math.sin(a), dz = A.z * Math.cos(a) + B.z * Math.sin(a), side = []; for (const s of [-0.5, 0.5]) { let r = reach; for (let j = 0; j < 24; j++) { q.set(p[0] + dx * r + N.x * s * wide, p[1] + dy * r + N.y * s * wide, p[2] + dz * r + N.z * s * wide); const d = this.at(q.x, q.y, q.z); if (d < 0.003) break; r -= Math.max(0.004, d * 0.7); if (r < 0.01) break; } side.push(r); } rows.push([dx, dy, dz, Math.max(...side) * 0.6 + Math.min(...side) * 0.4]); }
    if (o.smooth !== 0) for (let j = 0; j < 2; j++) { const R = rows.map(r => r[3]); rows.forEach((r, i) => { r[3] = Math.max(R[i], (R[(i + n - 1) % n] + R[i] + R[(i + 1) % n]) / 3); }); }
    const pos = [], paint = [], idx = [], prof = [[-0.5, -0.01], [-0.5, th * 0.7], [-0.4, th], [0.4, th], [0.5, th * 0.7], [0.5, -0.01]];
    rows.forEach(([dx, dy, dz, r], i) => { for (const [s, t] of prof) { const e = r + t, w = s * wide, k = (t < 0 ? 0.35 : Math.abs(s) === 0.5 ? 0.6 : 1) * (0.88 + 0.12 * Math.sin(i * 2.3)); pos.push(p[0] + dx * e + N.x * w, p[1] + dy * e + N.y * w, p[2] + dz * e + N.z * w); paint.push(c[0] * k, c[1] * k, c[2] * k); } });
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const a = i * 6 + j, b = (i + 1) % n * 6 + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
}

// Single hairs planted on a surface. grow(p, n) returns [x, y, z, length] for a hair, or nothing where it is bald.
export const hair = (...a) => piece(() => fur(...a));
function fur(geo, count, wide, color, grow, seed = 1, wild = 0.35) {
  const P = geo.attributes.position, M = geo.attributes.normal, pos = [], nor = [], paint = [], spots = [], rnd = i => { const v = Math.sin(i * 91.7 + seed * 13.1) * 43758.5453; return v - Math.floor(v); }, list = Array.isArray(color) ? color.map(col) : [col(color)];
  const even = geo.userData.even && evenly(geo);
  for (let i = 0; i < count; i++) {
    if (even) even(rnd(i), rnd(i + 0.8), rnd(i + 0.9)); const v = even ? 0 : Math.floor(rnd(i) * P.count), p = even ? even.p : [P.getX(v), P.getY(v), P.getZ(v)], n = even ? even.n : [M.getX(v), M.getY(v), M.getZ(v)], g = grow(p, n, rnd(i + 0.5)); if (!g) continue;
    let [x, y, z, L] = g; const l = Math.hypot(x, y, z) || 1, j = wild; x = x / l + (rnd(i + 0.1) - 0.5) * j; y = y / l + (rnd(i + 0.2) - 0.5) * j; z = z / l + (rnd(i + 0.3) - 0.5) * j; L *= 0.65 + rnd(i + 0.4) * 0.7;
    let a = y * n[2] - z * n[1], b = z * n[0] - x * n[2], c = x * n[1] - y * n[0]; const w = wide * (0.7 + rnd(i + 0.6) * 0.6) / (Math.hypot(a, b, c) || 1); a *= w; b *= w; c *= w; const s = 0.006, q = [p[0] - n[0] * s, p[1] - n[1] * s, p[2] - n[2] * s], L0 = list[i % list.length], C = even && geo.userData.even !== 'plain' ? L0.map((v, e) => v * even.c[e]) : L0, t = 0.75 + rnd(i + 0.7) * 0.4;
    pos.push(q[0] - a, q[1] - b, q[2] - c, q[0] + a, q[1] + b, q[2] + c, q[0] + x * L, q[1] + y * L, q[2] + z * L); for (let u = 0; u < 3; u++) { if (even) spots.push(...even.uv); nor.push(...n); const k = u < 2 ? 0.6 * t : 1.12 * t; paint.push(C[0] * k, C[1] * k, C[2] * k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 3)); if (even) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(spots), 2, true)); return g;
}
// Real animals have few, large triangles: this picks places evenly all over them, and where each place lies in the picture of the coat.
function evenly(geo) {
  const P = geo.attributes.position.array, M = geo.attributes.normal.array, U = geo.attributes.uv.array, K = geo.attributes.paint.array, I = geo.index.array, sum = new Float32Array(I.length / 3); let all = 0;
  for (let t = 0; t < sum.length; t++) { const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; all += Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u); sum[t] = all; }
  const pick = (r, s, q) => { let lo = 0, hi = sum.length - 1; const want = r * all; while (lo < hi) { const m = lo + hi >> 1; if (sum[m] < want) lo = m + 1; else hi = m; } if (s + q > 1) { s = 1 - s; q = 1 - q; } const k = [I[lo * 3], I[lo * 3 + 1], I[lo * 3 + 2]], w = [1 - s - q, s, q], mix = (A, n) => Array.from({ length: n }, (_, e) => A[k[0] * n + e] * w[0] + A[k[1] * n + e] * w[1] + A[k[2] * n + e] * w[2]); pick.p = mix(P, 3); pick.n = mix(M, 3); pick.uv = mix(U, 2); pick.c = mix(K, 3); };
  return pick;
}
