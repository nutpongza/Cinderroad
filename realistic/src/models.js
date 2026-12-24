// Every model is built from primitive shapes in code. No external assets.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Clay, hair, noise, bySteps } from './sculpt.js';
import { flesh as real, Cast, joints as bonesOf } from './body.js';
import { Pose, skin, walkerRig, beastRig, animalRig, flyerRig, crawlerRig, snakeRig, shadeRig } from './rig.js';
import { solidMat, plantMat, ghostMat, glowMat, flameMat, KIND } from './surface.js';

let fine = 1; // graphics level: 1 is full detail
const few = n => fine < 1 && n > 7 ? Math.max(6, Math.round(n * fine)) : n;
const box = (w, h, d) => fine < 0.7 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.22);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, few(n));
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, few(n));
const ball = (r, d = 2) => new THREE.IcosahedronGeometry(r, fine < 0.7 ? Math.max(d > 1 ? 1 : 0, d - 1) : d);
const ring = (r, t, n = 26, arc = 6.283) => new THREE.TorusGeometry(r, t, fine < 0.7 ? 4 : 6, few(Math.round(n * 0.8)), arc);
const cap = (r, l, n = 9) => new THREE.CapsuleGeometry(r, l, fine < 0.7 ? 1 : 3, few(n));
const gem = r => new THREE.OctahedronGeometry(r);
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), few(n)); // points run bottom to top
// A smooth body drawn through cross-sections: each row is [x, y, z, half width, half depth].
export function setDetail(k) { fine = k; for (const c in cache) { cache[c].root.traverse(m => m.geometry?.dispose()); delete cache[c]; } parts.clear(); } // fewer sides on lower graphics levels
function loft(rows, n = 14, cuts = 3) {
  n = Math.max(4, Math.round(n * fine)); cuts = fine < 0.7 ? Math.min(2, cuts) : cuts;
  const R = [], V3 = THREE.Vector3, get = i => rows[Math.max(0, Math.min(rows.length - 1, i))];
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < cuts; k++) { const t = k / cuts, [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]; R.push(b.map((_, j) => { const v = 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); return j > 2 ? Math.max(0.004, v) : v; })); }
  R.push(get(rows.length - 1));
  const pos = [], idx = [], P = R.map(r => new V3(r[0], r[1], r[2])), m = R.length, was = new V3();
  R.forEach((r, i) => {
    const t = P[Math.min(i + 1, m - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(), a = new V3(1, 0, 0); a.addScaledVector(t, -a.dot(t)); if (a.lengthSq() < 0.01) a.set(0, 0, 1); a.normalize(); if (i) { was.addScaledVector(t, -was.dot(t)).normalize(); if (was.dot(a) < 0.5) a.copy(was); } was.copy(a); const u = t.clone().cross(a);
    for (let j = 0; j < n; j++) { const q = j / n * 6.28319, v = P[i].clone().addScaledVector(a, Math.cos(q) * r[3]).addScaledVector(u, Math.sin(q) * r[4]); pos.push(v.x, v.y, v.z); if (i < m - 1) { const k = i * n + j, l = i * n + (j + 1) % n; idx.push(k, l, k + n, l, l + n, k + n); } }
  });
  for (const [i, f] of [[0, 1], [m - 1, 0]]) { const c = pos.length / 3; pos.push(P[i].x, P[i].y, P[i].z); for (let j = 0; j < n; j++) { const k = i * n + j, l = i * n + (j + 1) % n; idx.push(...(f ? [c, l, k] : [c, k, l])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const hash = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
// Weathered boulder: a ball pushed in and out, with some flat faces.
let flesh = KIND.skin; // what bodies are made of; the brass golem changes it
function boulder(r, seed = 1, d = 3) { // a scanned rock, squeezed and turned a little differently each time
  const g = real('rock-' + Math.floor(hash(seed * 3.7) * 4) % 4, d > 2 && fine > 0.7 ? 1 : 2, '#ffffff'), p = g.attributes.position, N = g.attributes.normal, P = g.attributes.paint, a = seed * 2.4, c = Math.cos(a), s = Math.sin(a), k = [1, 1, 1].map((_, i) => 0.9 + hash(seed + i) * 0.25), t = new Float32Array(p.count), box = new THREE.Box3().setFromBufferAttribute(p), m = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3());
  for (let i = 0; i < p.count; i++) { const x = (p.getX(i) - m.x) / z.x * 2.1 * r * k[0], y = (p.getY(i) - m.y) / z.y * 1.8 * r * k[1], w = (p.getZ(i) - m.z) / z.z * 2.1 * r * k[2], u = N.getX(i), v = N.getZ(i); p.setXYZ(i, x * c + w * s, y, w * c - x * s); N.setXYZ(i, u * c + v * s, N.getY(i), v * c - u * s); t[i] = Math.min(1.5, (P.getX(i) + P.getY(i) + P.getZ(i)) / 3); }
  g.deleteAttribute('paint'); g.deleteAttribute('uv'); g.setAttribute('tint', new THREE.BufferAttribute(t, 1)); return g;
}
// Cloth that hangs in folds: a turned profile whose lower edge waves in and out.
function drape(pts, folds = 9, deep = 0.07, n = 40, from = 0, arc = 6.28319) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), few(n), from, arc), p = g.attributes.position, ys = pts.map(q => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), d = (hi - p.getY(i)) / (hi - lo), k = 1 + deep * d * (Math.sin(a * folds) + 0.4 * Math.sin(a * folds * 2 + 1.3)); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals(); return g;
}
// A cloud of single leaves, lit as if it were one soft round crown.
function leafage(r, count, size, seed = 1, flat = 0.75) {
  if (fine < 1) { count = Math.round(count * fine * fine); size /= fine; }
  const pos = [], nor = [], tint = [], c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + 0.5) / count, q = i * 2.39996 + seed, w = Math.sqrt(1 - y * y), k = r * (0.72 + 0.34 * hash(i + seed * 9)); up.set(Math.cos(q) * w, y, Math.sin(q) * w); c.copy(up).multiplyScalar(k); c.y *= flat;
    a.set(hash(i + 3 + seed) - 0.5, (hash(i + 5 + seed) - 0.75) * 0.9, hash(i + 7 + seed) - 0.5).addScaledVector(up, 0.35).normalize(); b.crossVectors(a, up).normalize().multiplyScalar(size * 0.34); a.multiplyScalar(size);
    const s = c.clone().addScaledVector(up, -size * 0.12), e = c.clone().add(a), l = c.clone().addScaledVector(a, 0.45).add(b), m = c.clone().addScaledVector(a, 0.45).sub(b), t = (0.62 + 0.38 * (y * 0.5 + 0.5)) * (0.8 + hash(i + seed * 3) * 0.4);
    for (const v of [s, l, e, s, e, m]) { pos.push(v.x, v.y, v.z); nor.push(up.x * 0.8, up.y * 0.8 + 0.35, up.z * 0.8); tint.push(t); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.normalizeNormals(); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1)); return g;
}
// Twigs cut out of a photograph, growing out of a round crown. which: quarter of the leaf picture. Each is folded along its middle, so it has body from every side.
const QUARTER = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]];
function twigs(r, count, size, which, seed = 1, flat = 0.75, rise = 0.25) {
  if (fine < 1) { count = Math.max(6, Math.round(count * (fine < 0.7 ? 0.5 : 0.75))); size *= fine < 0.7 ? 1.3 : 1.1; }
  const pos = [], nor = [], tint = [], uv = [], ix = [], up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - 1.75 * (i + 0.5) / count, q = i * 2.39996 + seed, w = Math.sqrt(Math.max(0, 1 - y * y)), k = r * (0.25 + 0.5 * hash(i + seed * 9)), z = size * (0.75 + hash(i + seed) * 0.5), [u0, v0] = QUARTER[Array.isArray(which) ? which[i % which.length] : which]; up.set(Math.cos(q) * w, y, Math.sin(q) * w);
    a.copy(up).add(b.set(hash(i + 3 + seed) - 0.5, hash(i + 5 + seed) - 0.5 + rise, hash(i + 7 + seed) - 0.5).multiplyScalar(0.9)).normalize(); b.set(hash(i + 11 + seed) - 0.5, hash(i + 13 + seed) - 0.5, hash(i + 17 + seed) - 0.5).cross(a).normalize(); n.crossVectors(a, b); if (n.y < 0) n.negate();
    const t = (0.75 + 0.6 * (y * 0.5 + 0.5)) * (0.82 + hash(i + seed * 3) * 0.36), o = pos.length / 3;
    for (const v of [0, 0.55, 1]) for (const s of [-1, 0, 1]) { p.copy(up).multiplyScalar(k).setY(up.y * k * flat).addScaledVector(a, v * z).addScaledVector(b, s * z * 0.46).addScaledVector(n, (s ? 0.13 : 0) * z - v * v * z * 0.16); pos.push(p.x, p.y, p.z); nor.push(up.x * 0.7 + n.x * 0.45 + b.x * s * 0.25, up.y * 0.7 + n.y * 0.45 + 0.35, up.z * 0.7 + n.z * 0.45 + b.z * s * 0.25); tint.push(t * (0.6 + 0.45 * v)); uv.push(u0 + 0.01 + (s + 1) * 0.24, v0 + 0.492 - v * 0.484); }
    for (const [c, e] of [[0, 1], [1, 2], [3, 4], [4, 5]]) ix.push(o + c, o + e, o + c + 3, o + e, o + e + 3, o + c + 3);
  }
  return sprig(pos, nor, tint, uv, ix);
}
const sprig = (pos, nor, tint, uv, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.normalizeNormals(); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(uv.map(v => v * 65535)), 2, true)); g.setIndex(ix); return g; };
// One long arching frond, for palms and ferns.
function plume(L, droop, wide, which = 2) {
  const pos = [], nor = [], tint = [], uv = [], ix = [], [u0, v0] = QUARTER[which], m = fine < 0.7 ? 3 : 6;
  for (let i = 0; i <= m; i++) { const t = i / m, y = Math.sin(t * 1.9) * L * 0.34 - t * t * L * droop, z = t * L * (1 - 0.18 * t), h = Math.cos(t * 1.9) * 0.65 - 2 * t * droop; for (const s of [-1, 0, 1]) { pos.push(s * wide * L, y - (s ? 0.3 * wide * L : 0), z); nor.push(s * 0.35, 1, -h * 0.5); tint.push(0.75 + t * 0.4); uv.push(u0 + 0.01 + (s + 1) * 0.24, v0 + 0.492 - t * 0.484); } if (i) { const o = i * 3 - 3; for (const c of [0, 1]) ix.push(o + c, o + c + 1, o + c + 3, o + c + 1, o + c + 4, o + c + 3); } }
  return sprig(pos, nor, tint, uv, ix);
}
// One arching frond with leaflets on both sides (palms), or one broad blade (banana).
function frond(L, droop, n = 11, wide = 0.42, blade = false) {
  const pos = [], tint = [], at2 = t => new THREE.Vector3(0, Math.sin(t * 1.9) * L * 0.34 - t * t * L * droop, t * L * (1 - 0.18 * t));
  const tri = (a, b, c, k) => { for (const v of [a, b, c]) pos.push(v.x, v.y, v.z), tint.push(k); };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4) / n, a = at2(t), e = at2(Math.min(1.02, t + (blade ? 1.02 / n : 0.5 / n))), w = wide * L * (blade ? Math.sin(Math.min(1, (t + 0.08)) * 2.9) : Math.sin(0.35 + t * 2.4)), k = 0.78 + hash(i) * 0.34;
    for (const s of [-1, 1]) { const tip = new THREE.Vector3(a.x + s * w, a.y - w * (blade ? -0.12 : 0.42), a.z + w * (blade ? 0.1 : 0.55)); if (blade) { const t2 = Math.min(1, t + 1 / n), w2 = wide * L * Math.sin(Math.min(1, t2 + 0.08) * 2.9), tip2 = new THREE.Vector3(s * w2, e.y + w2 * 0.12, e.z + w2 * 0.1); tri(a, tip, e, k); tri(tip, tip2, e, k * 0.92); } else tri(a, tip, e, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const f = N.getY(i) < 0 ? -1 : 1; N.setXYZ(i, N.getX(i) * f * 0.6, Math.abs(N.getY(i)) + 0.5, N.getZ(i) * f * 0.6); } g.normalizeNormals();
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1)); return g;
}
const HIDE = new Set(['#4a3222', '#3b2a1e', '#5a3f28', '#4a3626', '#3a2a1e', '#5e4430', '#6a4128', '#2f2a24']); // belts, boots, straps
const METAL = new Set(['#a9b0b5', '#4b4e55', '#cdd3d8', '#dfe5e8', '#caa85a', '#e9b949', '#c79a45', '#d9c27a', '#54575f', '#3d3a46', '#6b6474', '#c9ced2', '#7d7f86', '#7d848a', '#8d949a', '#aeb6bb', '#aeb4b8', '#8d7a4a', '#6f7478', '#a8873e', '#8d6a34', '#2b2426', '#8f8a9c', '#55585c', '#55524e', '#8b8780', '#5d5a58']);

const SKIN = new Set(['#e8b98e', '#d6a27c', '#8d9a55', '#7b874a', '#a8344a', '#767454', '#8c6a54', '#c9b0a6', '#d0572f', '#8f2f42', '#7b8581', '#6c7b72', '#3a2226', '#dcebee']);
const ROCK = new Set(['#80634a', '#71563f', '#8a6b4c', '#453c54', '#54495f', '#51475e', '#57525a', '#66606a', '#4d4852', '#cfddd6', '#c3d2cb', '#b3c4bd', '#8fa39b', '#7e8f86', '#a9a291', '#b5ae9c', '#c9c0aa', '#a59e8e', '#e2dac6']);
const WET = new Set(['#b9ab96', '#2f2015', '#c9ab62', '#1a0f08', '#120c08', '#0c0808', '#c4b8a2']); // eyeballs
const kinds = {};
const MASON = new Set(), ROOFS = new Set(['#33303c', '#3a3444']); // colours of walls and roofs: big pieces show their joints, small ones are single stones
const built = (geo, color, kind) => { if (kind !== KIND.stone && !ROOFS.has(color)) return kind; const p = geo.parameters || {}, h = p.height || 0, w = p.width || (p.radiusBottom ?? p.radius ?? 0) * 2; return ROOFS.has(color) ? (w > 0.35 || h > 0.8 || p.depth > 0.6 ? KIND.slate : KIND.stone) : MASON.has(color) && h > 0.3 && w > 0.24 ? KIND.brick : kind; };
function kindOf(color) { // guesses what a colour is made of; the sets above settle the unclear ones
  if (color in kinds) return kinds[color];
  const h = new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace);
  return kinds[color] = METAL.has(color) ? KIND.metal : HIDE.has(color) ? KIND.hide : WET.has(color) ? KIND.eye : SKIN.has(color) ? KIND.skin : ROCK.has(color) ? KIND.stone : ['#ddd5c0', '#d9d0bb', '#efe6cf', '#e8dcc0', '#e8e2d0'].includes(color) ? KIND.bone : h.h > 0.18 && h.h < 0.44 && h.s > 0.15 ? KIND.leaf : h.h > 0.03 && h.h < 0.13 && h.s > 0.14 && h.s < 0.52 && h.l < 0.62 ? KIND.wood : h.s < 0.15 && h.l > 0.3 ? KIND.stone : KIND.cloth;
}
const spot = (g, blank) => { if (blank || !g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(g.attributes.position.count * 2), 2, true)); return g; }; // place in the face photograph; only heads have one
const iron = c => (METAL.add(c), c); // a shade that should look like metal
const whole = g => { if (!g.index) { const n = g.attributes.position.count, a = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); } return g; };
// Drops triangles without any area (the poles of capsules and turned shapes): they cost work and never show.
const tidy = g => { const I = g.index.array, P = g.attributes.position.array, out = []; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2], i = y * w - z * v, j = z * u - x * w, k = x * v - y * u; if (i * i + j * j + k * k > 1e-15) out.push(I[t], I[t + 1], I[t + 2]); } if (out.length < I.length) g.setIndex(new THREE.BufferAttribute(new I.constructor(out), 1)); return g; };
// Collects coloured shapes, then merges them into one solid mesh and one glowing mesh.
class Kit {
  solid = []; glow = []; fire = [];
  constructor(kind = null) { this.kind = kind; } // set to make every shape the same kind of surface
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false) {
    const q = geo.parameters || {}, crisp = q.radialSegments <= 6 || q.detail === 0, g = crisp && geo.index ? geo.toNonIndexed() : geo.clone(); // corners are shared between triangles, which is much less work to draw
    if (crisp) g.computeVertexNormals(); // few-sided shapes keep crisp facets
    whole(g);
    spot(g, this.kind !== KIND.frond);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), N = g.attributes.normal, T = g.attributes.tint, tag = this.kind ?? built(geo, color, kindOf(color));
    for (let i = 0; i < n; i++) { const k = glow ? 1 : (T ? T.getX(i) : 0.9 + N.getY(i) * 0.14); a.set([c.r * k, c.g * k, c.b * k], i * 3); } // undersides are darker
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(tag === KIND.bone || METAL.has(color) || SKIN.has(color) || HIDE.has(color) || WET.has(color) ? kindOf(color) : tag), 1)); g.deleteAttribute('tint');
    tidy(g); (glow ? this.glow : this.solid).push(g);
    return this;
  }
  flame(color, x, y, z, w, h) { const g = new THREE.BufferGeometry(), c = new THREE.Color(color), A = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); A('position', [0, 1, 2, 3].flatMap(() => [x, y, z]), 3); A('normal', [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3); A('color', [0, 1, 2, 3].flatMap(() => [c.r, c.g, c.b]), 3); A('uv', [0, 0, 1, 0, 1, 1, 0, 1], 2); A('heat', [0, 1, 2, 3].flatMap(() => [w, h]), 2); g.setIndex([0, 1, 2, 0, 2, 3]); this.fire.push(g); return this; }
  lit(geo, color, p, r, s) { return this.add(geo, color, p, r, s, true); }
  // Sculpted shapes and hairs bring their own colours (paint).
  form(geo, kind, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = whole(geo.clone()), n = g.attributes.position.count; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    spot(g); g.setAttribute('color', g.attributes.paint); g.deleteAttribute('paint'); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1)); this.solid.push(tidy(g)); return this;
  }
  join(o, p = [0, 0, 0], s = 1, r = [0, 0, 0]) { // moves another kit's shapes into this one
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(s, s, s));
    for (const g of o.solid) this.solid.push(g.applyMatrix4(m)); for (const g of o.glow) this.glow.push(g.applyMatrix4(m)); for (const g of o.fire) { g.attributes.heat.array.forEach((v, i, a) => { a[i] = v * s; }); this.fire.push(g.applyMatrix4(m)); } return this;
  }
  // shade: height over which the model fades from contact shadow to full brightness
  mesh(mat = solidMat, shade = 0) {
    const g = new THREE.Group();
    if (this.solid.length) {
      const geo = mergeGeometries(this.solid), p = geo.attributes.position, c = geo.attributes.color;
      if (shade) for (let i = 0; i < p.count; i++) { const k = 0.5 + 0.5 * Math.min(1, Math.max(0, p.getY(i)) / shade); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    if (this.glow.length) g.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat)); if (this.fire.length) { const m = new THREE.Mesh(mergeGeometries(this.fire), flameMat); m.frustumCulled = false; g.add(m); }
    return g;
  }
}
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const named = (o, name) => (o.name = name, o); // tells rig.js which part of the body this is
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const SIDES = [-1, 1];
// Bakes the parts that never move on their own into one mesh per material, so there is less to draw.
function fuse(root, moving = []) {
  const by = new Map(); root.updateMatrixWorld(true);
  for (const kid of [...root.children]) { if (moving.includes(kid)) continue; kid.traverse(m => { if (m.isMesh) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld)); } }); kid.removeFromParent(); }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = mat !== glowMat && mat !== flameMat; root.add(m); }
  return root;
}

/* ---------- shared by everything alive ---------- */
const dull = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), tinge = (c, d, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(d), k).getHexString();
const bulk = v => v * (fine < 0.5 ? 2.15 : 1.75) / fine; // facet size for the current graphics level
const LOD = () => fine < 0.5 ? 2 : fine < 0.99 ? 1 : 0; // which version of the real heads and hands
const PLANT = n => Math.round(n * fine * fine);
// A hand closed around something that runs along z through [0, y, 0].
function fist(c, s, y, z, g) {
  c.blob([s * 0.03 * g, y + 0.055 * g, z], [0.036 * g, 0.055 * g, 0.066 * g], { k: 0.03 * g });
  for (let i = 0; i < 4; i++) { const q = z + (1.5 - i) * 0.032 * g, r = (0.0185 - Math.abs(i - 1.2) * 0.0012) * g; c.limb([[s * 0.046 * g, y + 0.045 * g, q, r * 1.12], [s * 0.05 * g, y - 0.012 * g, q, r], [s * 0.012 * g, y - 0.042 * g, q, r], [-s * 0.034 * g, y - 0.016 * g, q, r * 0.85]], { k: 0.008 * g }); }
  c.limb([[s * 0.01 * g, y + 0.06 * g, z + 0.05 * g, 0.022 * g], [-s * 0.034 * g, y + 0.04 * g, z + 0.05 * g, 0.019 * g], [-s * 0.045 * g, y - 0.004 * g, z + 0.035 * g, 0.015 * g]], { k: 0.012 * g });
}

/* ---------- people: used by towers and by clan creeps ---------- */
// Everyone is drawn like an anime character: large head, big flat-coloured eyes, hair in thick pointed locks.
// A curved lock of hair, horn or spike. pts: [x, y, z, half width] from root to tip.
const lock = (k, pts, color, flat = 0.55, n = 6) => k.add(loft(pts.map(([x, y, z, r]) => [x, y, z, r, r * flat]), n, 2), color);
// An eye in its socket: a wet ball with a dark iris. look 'angry' glows a little. Only for beings without a sculpted face of their own.
function eye(k, s, [x, y, z], w, h, a, color, look = 'calm', tilt = 0) {
  const r = Math.min(w, h) * 0.62, dx = Math.sin(a) * s, dz = Math.cos(a); k.add(ball(r * 1.28, 2), '#17120f', [x * s, y, z - r * 0.5], [0, 0, 0], [1, 0.8, 0.7]).add(ball(r, 2), look === 'angry' ? dull(color, 0.75) : '#c4b8a2', [x * s, y, z - r * 0.12]).add(ball(r * 0.52, 1), '#0c0808', [x * s + dx * r * 0.62, y, z - r * 0.12 + dz * r * 0.62], [0, 0, 0], [0.55, 1.1, 0.7]);
  if (look === 'angry') k.lit(ring(r * 0.56, r * 0.12, 12), color, [x * s + dx * r * 0.78, y, z - r * 0.12 + dz * r * 0.78], [0, a * s, 0]); return k;
}
// Hairs that lie along a surface: way(p) gives the direction they are combed in, or null where none grow.
const comb = (g, count, wide, colors, way, lift = 0.12, seed = 1) => hair(g, PLANT(count), wide, colors, (p, n, r) => { const d = way(p, n, r); if (!d) return null; const [x, y, z, L] = d, t = x * n[0] + y * n[1] + z * n[2]; return [x - n[0] * (t - lift), y - n[1] * (t - lift), z - n[2] * (t - lift), L]; }, seed, 0.1);
const BROW = { man: 0.066, elf: 0.074, elder: 0.066, dwarf: 0.062, fiend: 0.062, goblin: 0.07 }; // how high the eyebrows sit
const strands = c => [c, dull(c, 0.7), tinge(c, '#fff4e0', 0.14), dull(c, 0.85)];
function head(k, o, hy) {
  const skin = o.skin, trim = o.trim || '#caa85a', fiend = !!o.horns, elf = !!o.ears;
  if (skin === BONE) { bareSkull(k, o, hy); } else {
    const s = elf ? 0.93 : 1, face = o.face || (fiend ? 'fiend' : elf ? 'elf' : o.beard ? 'elder' : 'man'), g = real('head-' + face, LOD(), skin, { tone: (x, y, z, c) => { if (o.stubble !== 0 && !elf && !fiend && !o.beard && !o.plain) { const t = 0.4 * Math.max(0, 1 - Math.hypot(x * 7, (y + 0.15) * 11, (z - 0.09) * 6)); c[0] *= 1 - t; c[1] *= 1 - t * 0.9; c[2] *= 1 - t * 0.75; } } });
    k.form(g, flesh === KIND.metal ? flesh : KIND.face, [0, hy, 0]);
    const brow = o.hair || o.beard ? dull(o.hair || o.beard, 0.5) : skin === BONE ? skin : tinge(skin, '#1c120c', 0.78);
    if (flesh !== KIND.metal) k.form(hair(g, PLANT(5200), 0.0022, [brow, dull(brow, 0.7)], ([x, y, z], n) => { const q = Math.abs(x), t = (q - 0.02) / 0.085; if (t < 0 || t > 1 || z < 0.03) return null; const top = BROW[face] + Math.sin(t * 2.4) * 0.014 * (fiend ? 0.4 : 1) + (fiend ? t * 0.02 : 0); return Math.abs(y - top) < 0.011 * (1 - t * 0.6) ? [Math.sign(x), 0.25 - t * 0.5, 0.1, 0.02] : null; }, 7, 0.3), KIND.hair, [0, hy, 0]);
    for (const q of SIDES) { // eyeballs sit behind the real lids
      const x = q * 0.0535, y = hy + 0.027, white = o.eyes ? tinge(o.eyes, '#3a2418', 0.45) : '#cfc6b8', iris = o.eyes ? dull(o.eyes, 0.8) : o.iris || (elf ? '#4a7a5a' : '#5a4028');
      k.kind = KIND.eye; k.add(ball(0.0225, 2), white, [x, y, 0.13]).add(ball(0.0118, 1), iris, [x, y - 0.001, 0.1425]).add(ball(0.0058, 1), '#0c0808', [x, y - 0.001, 0.1498], [0, 0, 0], [1, 1, 0.8]); k.kind = null; if (o.eyes) k.lit(ring(0.0086, 0.0015, 12), o.eyes, [x, y - 0.001, 0.1525]);
    }
    if (o.beard) {
      const long = o.braids ? 0.3 : 0.17, b = new Clay(o.beard, 0.03).limb([[-0.122, -0.03, -0.005, 0.022], [-0.098, -0.13, 0.06, 0.04], [0, -0.185, 0.115, 0.05], [0.098, -0.13, 0.06, 0.04], [0.122, -0.03, -0.005, 0.022]]).limb([[0, -0.18, 0.11, 0.07], [0, -0.17 - long * 0.5, 0.125, 0.066], [0, -0.17 - long, 0.12, 0.018]]);
      b.both(q => b.limb([[q * 0.008, -0.076, 0.18, 0.013], [q * 0.045, -0.092, 0.163, 0.016], [q * 0.095, -0.145, 0.125, 0.007]], { k: 0.012 })); if (o.braids) b.both(q => { for (let i = 0; i < 5; i++) b.blob([q * (0.075 + i * 0.006), -0.24 - i * 0.055, 0.13 - i * 0.004], [0.032 - i * 0.002, 0.034, 0.03 - i * 0.002], { k: 0.008 }); });
      b.rough = (x, y, z) => Math.sin(x * 210 + noise(x * 14, y * 9, z * 14) * 5) * 0.0045; const bg = b.geo(bulk(0.012), 1.15); k.form(bg, KIND.hair, [0, hy, 0]).form(comb(bg, 2600, 0.0055, strands(o.beard), ([x], n) => n[2] > -0.4 ? [x * 0.5, -1, 0.05, 0.085] : null), KIND.hair, [0, hy, 0]);
      if (o.braids && fine > 0.5) for (const q of SIDES) k.add(ring(0.031, 0.0095, 14), '#caa85a', [q * 0.098, hy - 0.43, 0.115], [1.5, 0, 0]);
    }
    if (o.hair && !o.hood && !o.helm) { // a body of hair with grooves, and loose strands over it
      const h = new Clay(o.hair, 0.03).blob([0, 0.09, -0.05], [0.166 * s, 0.166, 0.192]).blob([0, -0.03, -0.11], [0.14 * s, 0.13, 0.1]); if (!elf) h.cut([0, -0.16, -0.12], [0.3, 0.075, 0.3], { k: 0.02 });
      h.cut([0, -0.06, 0.13], [0.125, 0.19, 0.16], { k: 0.022 }).both(q => h.cut([q * 0.19, -0.05, 0.06], [0.07, 0.095, 0.075], { k: 0.02 }).limb([[q * 0.012, 0.215, 0.07, 0.026], [q * 0.075, 0.175, 0.12, 0.024], [q * 0.128 * s, 0.09, 0.085, 0.017]], { k: 0.03 }));
      if (elf) h.limb([[0, -0.05, -0.15, 0.1], [0, -0.28, -0.16, 0.085], [0, -0.5, -0.17, 0.02]]).both(q => h.limb([[q * 0.1, 0.04, -0.09, 0.05], [q * 0.125, -0.12, -0.1, 0.046], [q * 0.112, -0.36, -0.12, 0.012]]).limb([[q * 0.125, 0.07, 0.06, 0.018], [q * 0.128, -0.06, 0.055, 0.014], [q * 0.13, -0.24, 0.06, 0.006]], { k: 0.015 }));
      h.rough = (x, y, z) => Math.sin((Math.abs(y) > 0.1 && z > -0.1 ? x * 230 : (x + z * 0.6) * 210) + noise(x * 10, y * 6, z * 10) * 6) * 0.0042; const hg = h.geo(bulk(0.0125), 1.1), L = (o.mane || 1) * (elf ? 0.12 : 0.075);
      k.form(hg, KIND.hair, [0, hy, 0]).form(comb(hg, 3600, 0.0058, strands(o.hair), ([x, y, z], n) => n[1] < -0.55 ? null : y > 0.06 ? [x * 7 + (x < 0 ? -0.2 : 0.2), -0.3 - Math.abs(x) * 6, z > 0.03 ? 0.25 : -0.9, L * 0.75] : [x * 0.4, -1, -0.1, L], 0.1), KIND.hair, [0, hy, 0]);
    }
    if (o.horns) { const h = new Clay(o.horns, 0.01); h.both(q => h.limb([[q * 0.085, 0.165, 0.03, 0.038], [q * 0.15, 0.25, 0.0, 0.031], [q * 0.19, 0.35, -0.06, 0.02], [q * 0.175, 0.45, -0.1, 0.004]]).stain([q * 0.175, 0.43, -0.09], 0.07, tinge(o.horns, '#c8b894', 0.45), { soft: 0.09 })); h.rough = (x, y) => Math.sin((Math.abs(x) * 0.5 + y) * 190) * 0.0024; k.form(h.geo(bulk(0.0145)), KIND.bone, [0, hy, 0]); }
  }
  if (o.hood) {
    const c = new Clay(o.hood, 0.04).blob([0, hy + 0.06, -0.045], [0.2, 0.225, 0.225]).limb([[0, hy + 0.0, -0.04, 0.19], [0, hy - 0.18, -0.04, 0.165], [0, hy - 0.27, -0.02, 0.2]]).limb([[0, hy + 0.22, -0.12, 0.09], [0, hy + 0.23, -0.24, 0.035]]).blob([0, hy - 0.31, 0.0], [0.27, 0.07, 0.2], { k: 0.06 });
    c.cut([0, hy - 0.02, 0.17], [0.132, 0.2, 0.2], { k: 0.02 }).cut([0, hy + 0.0, 0.03], [0.158, 0.205, 0.17], { k: 0.01, c: dull(o.hood, 0.4) }); c.rough = (x, y, z) => Math.sin(Math.atan2(x, z) * 8 + y * 24 + noise(x * 6, y * 6, z * 6) * 4) * 0.0065; k.form(c.geo(bulk(0.0215), 1.15), KIND.cloth);
  }
  if (o.helm) {
    const c = new Clay(o.helm, 0.012).blob([0, hy + 0.065, -0.02], [0.176, 0.19, 0.206]).limb([[0, hy + 0.0, -0.05, 0.174], [0, hy - 0.11, -0.07, 0.16]], { k: 0.04 }).blob([0, hy - 0.17, -0.12], [0.175, 0.03, 0.13], { k: 0.05 }).limb([[0, hy + 0.25, 0.08, 0.008], [0, hy + 0.262, -0.02, 0.009], [0, hy + 0.12, -0.226, 0.008]], { k: 0.02 });
    c.cut([0, hy - 0.2, 0.0], [0.142, 0.2, 0.3], { k: 0.008, c: '#1a1614' }).cut([0, hy - 0.13, 0.19], [0.116, 0.17, 0.19], { k: 0.01 }).both(q => c.limb([[q * 0.152, hy + 0.0, 0.04, 0.022], [q * 0.14, hy - 0.1, 0.07, 0.024], [q * 0.108, hy - 0.17, 0.1, 0.013]], { k: 0.014 }));
    c.rough = (x, y, z) => noise(x * 18, y * 18, z * 18) * 0.0028 + (noise(x * 47, y * 47, z * 47) > 0.55 ? 0.003 : 0); k.form(c.geo(bulk(0.0125), 1.1), KIND.metal);
    const band = [], edge = tinge(o.helm, trim, 0.55); for (let i = 0; i <= 12; i++) { const a = -1.35 + i / 12 * 2.7; band.push([Math.sin(a) * 0.184, hy + 0.045, -0.02 + Math.cos(a) * 0.213, 0.0085, 0.019]); } k.kind = KIND.metal; k.add(loft(band, 6, 2), edge).add(loft([[0, hy + 0.06, 0.196, 0.015, 0.006], [0, hy + 0.0, 0.204, 0.013, 0.006], [0, hy - 0.052, 0.21, 0.017, 0.006], [0, hy - 0.066, 0.208, 0.01, 0.004]], 7, 2), edge);
    if (fine > 0.5) for (let i = 1; i < 12; i++) { const a = -1.35 + i / 12 * 2.7; k.add(ball(0.0068, 0), trim, [Math.sin(a) * 0.19, hy + 0.045, -0.02 + Math.cos(a) * 0.22]); } k.kind = null;
  }
  if (o.plume) { const c = new Clay(dull(o.plume, 0.6), 0.02).limb([[0, hy + 0.2, 0.17, 0.018], [0, hy + 0.285, 0.05, 0.02], [0, hy + 0.27, -0.09, 0.02], [0, hy + 0.13, -0.21, 0.018]]), g = c.geo(bulk(0.018)); k.form(g, KIND.cloth).form(hair(g, PLANT(900), 0.009, [o.plume, dull(o.plume, 0.7)], ([x, y, z], n) => n[1] * 0.7 - n[2] * 0.5 > -0.2 ? [n[0] * 0.25, y - hy + 0.1, z * 1.3 - 0.12, 0.15] : null), KIND.fur); }
}
function bareSkull(k, o, hy) {
  const c = new Clay('#cfc3a4', 0.022); c.blob([0, 0.08, -0.03], [0.142, 0.145, 0.17]).blob([0, -0.05, 0.06], [0.082, 0.07, 0.085]).both(q => c.limb([[q * 0.03, 0.07, 0.14, 0.018], [q * 0.105, 0.055, 0.09, 0.018], [q * 0.105, -0.02, 0.085, 0.018], [q * 0.06, -0.035, 0.12, 0.018]]).limb([[q * 0.115, -0.05, 0.0, 0.016], [q * 0.09, -0.15, 0.03, 0.018], [q * 0.025, -0.185, 0.1, 0.019]]));
  c.both(q => c.cut([q * 0.056, 0.02, 0.15], [0.036, 0.032, 0.055], { k: 0.012, c: '#1c1410' })).cut([0, -0.035, 0.15], [0.017, 0.026, 0.035], { k: 0.008, c: '#1c1410' }).cut([0, -0.112, 0.12], [0.06, 0.008, 0.05], { k: 0.008, c: '#2a1c12' });
  for (let i = -3; i <= 3; i++) c.limb([[i * 0.014, -0.078, 0.138 - i * i * 0.003, 0.0075], [i * 0.014, -0.102, 0.138 - i * i * 0.003, 0.006]], { k: 0.003 }).limb([[i * 0.013, -0.12, 0.13 - i * i * 0.003, 0.006], [i * 0.013, -0.145, 0.128 - i * i * 0.003, 0.0075]], { k: 0.003 });
  c.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.002; k.form(c.geo(bulk(0.0135), 1.2), KIND.bone, [0, hy, 0]); for (const q of SIDES) k.lit(ball(0.016, 1), o.eyes || '#ffcf5a', [q * 0.056, hy + 0.02, 0.105]);
}
// Hats, masks and crowns were made for a bigger head: this brings whatever sits above the shoulders down to human size. drop: how much lower the head sits.
const fitHead = (k, drop = 0, s = 0.6) => { const m = new THREE.Matrix4().makeTranslation(0, 1.64 - drop, 0.012).scale(new THREE.Vector3(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(0, drop - 1.75, -0.02)); for (const g of [...k.solid, ...k.glow]) { g.computeBoundingBox(); if ((g.boundingBox.min.y + g.boundingBox.max.y) / 2 > 1.5 - drop) g.applyMatrix4(m); g.boundingBox = null; } return k; };
// Returns { root, legs, arm }. Faces +Z, feet at y = 0, about 1.8 tall, with natural proportions.
// Natural dyes: strong colours are calmed, so cloth looks woven and worn instead of printed.
const dye = c => { const q = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace); return '#' + new THREE.Color().setHSL(q.h, q.s * (q.s > 0.3 ? 0.66 : 0.9), q.l * 0.9, THREE.SRGBColorSpace).getHexString(); };
function person(o) {
  if (o.jaw) return brute(o);
  o = { ...o }; for (const q of ['cloth', 'sleeve', 'cape', 'hood', 'legs']) if (o[q] && o[q] !== o.skin) o[q] = dye(o[q]);
  if (o.skin !== BONE && (o.horns || o.ears)) { const raw = o.skin, calm = dye(raw); SKIN.add(calm); for (const q of ['skin', 'sleeve', 'cloth', 'legs', 'boots']) if (o[q] === raw) o[q] = calm; }
  const k = new Kit(), w = o.wide || 1, d = 1 + (w - 1) * 0.8, skin = o.skin, cloth = o.cloth, trim = o.trim || '#caa85a', sleeve = o.sleeve || cloth, leather = '#4a3222', big = w > 1.3;
  const armour = !!o.plate, bareChest = cloth === skin;
  if (skin === BONE) k.form(new Clay(skin, 0.03).limb([[0, 1.4, -0.015, 0.062], [0, 1.5, 0.0, 0.05], [0, 1.585, 0.012, 0.053]]).geo(bulk(0.017)), flesh);
  // the body and the clothes on it, as one skin from neck to feet
  const G1 = big ? 1.36 : 1, shx = 0.225 * w + 0.01, fit = (pad = 0) => (x, y, z, h) => { const s = x < 0 ? -1 : 1, a = (h[0] + h[1]) / 255, l = (h[2] + h[3]) / 255, t = Math.max(0, 1 - a - l); const under = (o.plate && y > 0.9 ? 1 - (y < 1.03 ? 0.28 : 0.27) * Math.min(1, t * 2.6) : 1) * (y > 1.41 && Math.abs(x) < 0.15 ? 0.8 : 1); let X = x * w * t * under + (s * shx + (x - s * 0.235) * G1) * a + (s * 0.085 * w + (x - s * 0.085) * G1) * l, Z = z * d * t * under + z * G1 * (a + l); if (pad && y < 0.5) { const q = 0.74 + 0.26 * Math.max(0, (y - 0.42) / 0.08); X = s * 0.085 * w + (X - s * 0.085 * w) * q; Z *= q; } if (o.plate && y > 1.2 && y < 1.41) y -= 0.05 * Math.min(1, t * 1.6) * Math.min(1, (y - 1.2) * 9); return [X, o.short ? (y - 0.3) * (1 - l) + (0.562 - (0.865 - y) * 0.65) * l : y, Z]; };
  const wk = new Kit(), bareArm = sleeve === skin, legTone = o.legs || tinge(o.boots || '#3b2c22', '#6a6058', 0.35), shades = [cloth, sleeve, legTone].map(c => new THREE.Color(c)), whole = [];
  if (!bareChest) { const g = real('shirt', LOD(), '#ffffff', { at: fit(1), keep: bareArm ? (h, i) => h[i] + h[i + 1] < 130 : null, tone: (x, y, z, c, h) => { const q = h[2] + h[3] > 90 || y < 0.94 ? 2 : h[0] + h[1] > 150 ? 1 : 0, u = shades[q]; c[0] *= u.r; c[1] *= u.g; c[2] *= u.b; } }); whole.push([g, flesh === KIND.metal ? KIND.cloth : KIND.wear]); }
  if (bareChest || bareArm) whole.push([real('man', LOD(), skin, { at: fit(), keep: bareChest ? null : (h, i) => h[i] + h[i + 1] > 100 }), flesh]);
  // round the neck: a rolled cowl for travellers, mail for those in armour, a stitched collar for the rest
  if (armour) { const m = new Clay('#767b80', 0.03).limb([[0, 1.38, -0.012, 0.12 * w], [0, 1.45, -0.008, 0.095 * w], [0, 1.525, 0.004, 0.074 * (big ? 1.35 : 1)]]); m.rough = (x, y, z) => Math.sin(Math.atan2(x, z) * 46) * Math.sin(y * 420) * 0.0016; k.form(m.geo(bulk(0.0135), 1.1), KIND.metal); }
  else if (!o.hood && !bareChest) {
    const m = new Clay(o.scarf || dull(tinge(cloth, trim, 0.1), 0.74), 0.035).limb([[-0.062, 1.485, -0.01, 0.026], [0, 1.45, 0.07, 0.03], [0.062, 1.485, -0.01, 0.026], [0, 1.505, -0.075, 0.028], [-0.062, 1.485, -0.01, 0.026]]).limb([[-0.085, 1.452, 0.0, 0.028], [0, 1.4, 0.088 * d, 0.03], [0.085, 1.452, 0.0, 0.028], [0, 1.475, -0.092, 0.03], [-0.085, 1.452, 0.0, 0.028]]);
    m.rough = (x, y, z) => Math.sin(y * 150 + Math.atan2(x, z) * 3 + noise(x * 16, y * 10, z * 16) * 4) * 0.004; k.form(m.geo(bulk(0.0145), 1.2), KIND.cloth);
  }
  // tunic skirt with folds, belt, buckle, pouch
  { const G = drape([[0.02, 0.6], [0.19, 0.57], [0.208, 0.545], [0.214, 0.56], [0.2, 0.7], [0.176, 0.87], [0.148, 1]], 9, 0.13, 54); k.add(G, cloth, [0, 0, 0], [0, 0.2, 0], [w, 1, d * 0.86]).add(drape([[0.2125, 0.542], [0.2185, 0.556], [0.2115, 0.6]], 9, 0.13, 54), tinge(trim, cloth, 0.6), [0, 0, 0], [0, 0.2, 0], [w, 1, d * 0.86]); }
  if (!armour && !bareChest) for (const f of [0, 3.1416]) k.add(drape([[0.226, 0.63], [0.222, 0.7], [0.19, 0.86], [0.16, 0.985]], 9, 0.1, 14, f - 0.62, 1.24), leather, [0, 0, 0], [0, 0, 0], [w, 1, d * 0.88]); // leather flaps over the skirt
  k.add(ring(0.158, 0.022, 28), leather, [0, 0.97, 0.004], [1.571, 0, 0], [w, d * 0.84, 1.3]).add(box(0.062, 0.058, 0.02), trim, [0, 0.97, 0.146 * d]).add(box(0.085, 0.095, 0.05), leather, [0.13 * w, 0.89, 0.1 * d], [0, 0.6, 0]);
  const ck = new Kit();
  if (o.cape) { for (const f of [1, 0.965]) ck.add(drape([[0.33 * f, 0.13], [0.3 * f, 0.42], [0.25 * f, 0.86], [0.215 * f, 1.2], [0.15 * f, 1.43]], 7, 0.13, 26, 1.75, 2.78), o.cape, [0, 0, -0.03], [0.06, 0, 0], [w * 1.1, 1, d * 0.95]); k.add(ring(0.15, 0.03, 22, 3.6), o.cape, [0, 1.43, -0.01], [1.571, 0, 2.9], [w, d * 0.8, 1.2]).add(ball(0.026, 1), trim, [0.09 * w, 1.4, 0.12 * d]); }
  if (o.plate) {
    const c = new Clay(o.plate, 0.05).blob([0, 1.225, 0.006], [0.19 * w, 0.21, 0.13 * d]).limb([[0, 0.99, 0.004, 0.142 * w], [0, 1.1, 0.006, 0.156 * w]]); c.blob([0, 1.27, 0.062 * d], [0.165 * w, 0.14, 0.092 * d], { k: 0.06 }).limb([[0, 1.36, 0.135 * d, 0.012], [0, 1.2, 0.166 * d, 0.014], [0, 1.02, 0.128 * d, 0.012]], { k: 0.03 }).cut([0, 1.47, 0.03], [0.12 * w, 0.075, 0.13], { k: 0.02 }).both(q => c.cut([q * 0.235 * w, 1.33, 0], [0.04, 0.075, 0.1], { k: 0.015 }).stain([q * 0.05 * w, 1.375, 0.13], [0.06 * w, 0.009, 0.05], trim, { rot: [0, 0, q * 0.35], soft: 0.006 }));
    for (let i = 0; i < 3; i++) c.blob([0, 0.985 - i * 0.048, 0.006], [(0.152 + i * 0.014) * w, 0.03, (0.12 + i * 0.014) * d], { k: 0.005, c: dull(o.plate, 1 - i * 0.06) }); c.rough = (x, y, z) => noise(x * 22, y * 22, z * 22) * 0.0028; k.form(c.geo(bulk(0.0225), 1.15), KIND.metal);
    for (const s of SIDES) { for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(0.105 - i * 0.006, 16, 8, 0, 6.283, 0, 1.45), o.plate, [s * (0.245 + i * 0.018) * w, 1.395 - i * 0.052, 0], [0, 0, -s * (0.5 + i * 0.22)], [1.05 * (big ? 1.25 : 1), 0.95, 1.05 * (big ? 1.25 : 1)]); k.add(loft([[s * 0.08 * w, 0.89, 0.128 * d, 0.056 * w, 0.014], [s * 0.088 * w, 0.8, 0.148 * d, 0.062 * w, 0.013], [s * 0.095 * w, 0.72, 0.164 * d, 0.04 * w, 0.008]], 8), iron(dull(o.plate, 0.9))); }
  }
  const hk = new Kit(); if (!o.twin) { head(hk, o, 0); k.join(hk, [0, 1.64, 0.012], (o.dome || 1) * (big ? 0.74 : 0.665)); }
  // left arm hangs ready, right arm swings with the weapon
  const limb = (m, s) => {
    const g = G1; m.add(loft([[0, -0.35, 0.006, 0.055 * g, 0.057 * g], [0, -0.42, 0.006, 0.055 * g, 0.057 * g], [0, -0.525, 0.004, 0.042 * g, 0.044 * g]], 12), o.bracer || leather); for (const y of [-0.375, -0.49]) m.add(ring((y < -0.4 ? 0.047 : 0.057) * g, 0.006, 14), dull(o.bracer || leather, 0.6), [0, y, 0.005], [1.571, 0, 0]);
    m.form(real('man-fist', LOD(), skin, { flip: s < 0, at: (x, y, z) => [x * g + s * 0.0, -0.53 + (y + 0.53) * g, z * g] }), flesh);
  };
  const left = new Kit(), arm = new Kit(); limb(left, -1); limb(arm, 1); let tool = null; if (o.hold) { const t = new Kit(); o.hold(t); tool = named(at(t.mesh(o.mat), 0, -0.135, 0), 'held'); }
  const body = k.mesh(o.mat), l = at(left.mesh(o.mat), -0.225 * w - 0.01, 1.375, 0), a = at(arm.mesh(o.mat), 0.225 * w + 0.01, 1.375, 0); if (tool) a.add(tool);
  l.rotation.set(-0.42, 0, -0.16); a.rotation.x = -0.9;
  const boots = o.boots || '#3b2c22', G = big ? 1.4 : 1, legs = SIDES.map(s => {
    const m = new Kit();
    const b = new Clay(boots, 0.03).limb([[0, -0.46, 0, 0.066 * G], [0, -0.56, -0.012, 0.07 * G], [0, -0.7, -0.006, 0.05 * G], [0, -0.79, -0.012, 0.048 * G]]).limb([[0, -0.8, -0.045, 0.04 * G], [0, -0.8, 0.05, 0.043 * G], [0, -0.818, 0.125, 0.034 * G]]).blob([0, -0.848, 0.04], [0.05 * G, 0.014, 0.125], { k: 0.006, c: dull(boots, 0.45) }); b.rough = (x, y, z) => (1 - Math.abs(Math.sin(y * 60 + z * 34 + noise(x * 14, y * 14, z * 14) * 2))) ** 2.6 * 0.014 * Math.max(0, 1 - Math.abs(y + 0.71) * 6); m.form(b.geo(bulk(0.016), 1.15), KIND.hide).add(ring(0.068 * G, 0.014, 16), dull(boots, 1.35), [0, -0.455, 0.0], [1.571, 0, 0]);
    if (o.plate) m.add(loft([[0, -0.4, 0.034, 0.05 * G, 0.045 * G], [0, -0.55, 0.02, 0.056 * G, 0.056 * G], [0, -0.74, 0.012, 0.042 * G, 0.045 * G]], 12), o.plate).add(ball(0.05 * G, 1), o.plate, [0, -0.385, 0.05], [0, 0, 0], [1, 1, 0.6]);
    return at(m.mesh(o.mat), s * 0.085 * w, 0.865, 0);
  });
  const extra = (o.twin ? SIDES : []).map(e => { const t = new Kit(); head(t, { ...o, horns: e > 0 ? o.horns : null, hair: e > 0 ? null : '#2a2320' }, 0); const u = new Kit().add(loft([[0, -0.3, 0, 0.09, 0.09], [0, -0.1, 0, 0.075, 0.08]], 12), skin).join(t, [0, 0, 0], 0.8), m = at(u.mesh(o.mat), e * 0.175, 1.7, 0.03); m.rotation.set(0, e * 0.25, -e * 0.22); return m; });
  named(l, 'arm0'); named(a, 'arm1'); legs.forEach((m, i) => named(m, 'leg' + i)); for (const m of extra) named(m, 'head');
  const joints = { hip: [0.085 * w, 0.865], knee: 0.493, ankle: 0.078, sh: [0.225 * w + 0.01, 1.375, 0], elbow: 0.285, wrist: 0.53, neck: 1.5, spine: 0.99, chest: 1.17, thick: big ? 0.125 : 0.1, carry: o.hold ? o.hold.carry || 'ready' : 'bare', cape: !!o.cape, heads: o.twin ? 2 : 1, apart: 0.175 };
  return { root: group(body, l, a, ...legs, ...extra, ...(o.cape ? [named(ck.mesh(o.mat), 'cape')] : []), ...whole.map(([g, kind]) => cover(g, kind, o.mat))), legs, arm: a, joints };
}
// A skin that follows all the bones: carries its own shares along for rig.js.
const cover = (g, kind, mat) => { const m = named(new Kit().form(g, kind).mesh(mat), 'whole'); m.userData.hold = g.userData.hold; return m; };

/* ---------- ogres: big-jawed brutes with small angry eyes and huge tusks ---------- */
function ogreHead(o) {
  const k = new Kit(), skin = o.skin, lip = new THREE.Color(tinge(skin, '#7a3a2c', 0.55)), top = new THREE.Color(dull(skin, 0.5)), g = real('head-ogre', LOD(), skin, { at: (x, y, z) => { const u = Math.max(0, y - 0.05), v = Math.max(0, -0.04 - y); return [x * (1 - u * 1.1 + v * 0.9), y - u * 0.24, z - u * 0.12 + v * 0.12]; }, tone: (x, y, z, c) => {
    const mix = (q, t) => { if (t > 0) { const v = (c[0] + c[1] + c[2]) / 3 / ((q.r + q.g + q.b) / 3 + 0.01); c[0] += (q.r * v - c[0]) * t; c[1] += (q.g * v - c[1]) * t; c[2] += (q.b * v - c[2]) * t; } };
    mix(lip, 0.7 * Math.max(0, 1 - Math.hypot(x * 9, (y + 0.1) * 24, (z - 0.16) * 9))); mix(lip, 0.45 * Math.max(0, 1 - Math.hypot(x * 14, (y + 0.03) * 16, (z - 0.19) * 12))); const t = Math.max(0, Math.min(1, (y - 0.09) * 9)) * 0.4; c[0] *= 1 - t; c[1] *= 1 - t; c[2] *= 1 - t; if (z > 0.02 && Math.abs(x - 0.07 - (y - 0.05) * 0.35) < 0.007 && Math.abs(y - 0.03) < 0.11) { c[0] = c[0] * 0.6 + 0.16; c[1] = c[1] * 0.6 + 0.09; c[2] = c[2] * 0.6 + 0.07; } } });
  k.form(g, KIND.face);
  const ivory = new Clay('#cdbf98', 0.006); ivory.both(s => ivory.limb([[s * 0.078, -0.118, 0.182, 0.02], [s * 0.094, -0.066, 0.212, 0.0165], [s * 0.1, -0.012, 0.208, 0.009], [s * 0.094, 0.022, 0.196, 0.003]], { c: s > 0 ? '#d6c9a4' : '#c4b488' }).stain([s * 0.078, -0.13, 0.18], 0.04, '#7a5a34', { soft: 0.05 })); for (let i = -2; i <= 2; i++) if (i !== 1) ivory.limb([[i * 0.024, -0.112, 0.2, 0.009], [i * 0.025, -0.088, 0.206, 0.006]]);
  k.form(ivory.geo(bulk(0.0115)), KIND.bone);
  for (const s of SIDES) { if (o.eyes) k.add(ball(0.019, 1), dull(o.eyes, 0.7), [s * 0.06, 0.033, 0.139]).lit(ring(0.0095, 0.0028, 12), o.eyes, [s * 0.0585, 0.032, 0.1568]).add(ball(0.0105, 1), '#120c08', [s * 0.0585, 0.032, 0.1535]); else k.add(ball(0.019, 1), '#c9ab62', [s * 0.06, 0.033, 0.139]).add(ball(0.0105, 1), '#1a0f08', [s * 0.0585, 0.032, 0.1535]); }
  if (o.horns) { const n = new Clay('#8a7c62', 0.01); n.both(s => n.limb([[s * 0.115, 0.15, -0.03, 0.04], [s * 0.2, 0.2, -0.03, 0.036], [s * 0.27, 0.28, 0.0, 0.026], [s * 0.28, 0.37, 0.05, 0.007]], { c: '#8a7c62' }).stain([s * 0.28, 0.36, 0.04], 0.09, '#e0d4b4', { soft: 0.1 })); n.rough = (x, y) => Math.sin((Math.abs(x) + y) * 170) * 0.0022; k.form(n.geo(bulk(0.018)), KIND.bone); }
  if (o.beard) k.form(hair(g, PLANT(900), 0.009, [o.beard, dull(o.beard, 0.8)], ([x, y, z]) => y < -0.12 && z > 0.02 ? [x * 0.6, -1, 0.35, 0.3 * (1 - Math.abs(x) * 3)] : null), KIND.fur);
  if (!o.bald) k.form(hair(g, PLANT(620), 0.008, o.mane || '#241a14', ([x, y, z]) => y > 0.12 && Math.abs(x) < 0.055 && z < 0.09 ? [x * 0.4, 0.75, -0.8, 0.17] : null, 3), KIND.fur); // crest of coarse hair
  if (!o.horns) for (const s of [1]) k.add(ring(0.024, 0.006, 14), '#c79a45', [s * 0.25, 0.012, -0.085], [0, 0.9, 0]);
  return k;
}
function brute(o) {
  const w = (o.wide || 1.5) / 1.5, skin = o.skin, dark = dull(skin, 0.62), pale = tinge(skin, '#d6c79a', 0.38), hide = o.cloth, leather = '#4a3323', k = new Kit(), X = v => v * w, tint = new THREE.Color(pale), dim = new THREE.Color(dark), scar = new THREE.Color(tinge(skin, '#e2ab92', 0.65));
  const mix = (c, q, t) => { c[0] += (q.r - c[0]) * t; c[1] += (q.g - c[1]) * t; c[2] += (q.b - c[2]) * t; }, inA = (h, i) => h[i] + h[i + 1] > 90, inL = (h, i) => h[i + 2] + h[i + 3] > 128, inT = (h, i) => h[i] + h[i + 1] < 140;
  const whole = real('ogre', LOD(), skin, { at: (x, y, z, h) => { const v = x < 0 ? -1 : 1, a = (h[0] + h[1]) / 255, l = (h[2] + h[3]) / 255; return [x * w * (1 - a - l) + (v * X(0.375) + x - v * 0.375) * a + (v * X(0.145) + x - v * 0.145) * l, y, z]; }, tone: (x, y, z, c, h) => {
    const n = noise(x * 9, y * 9, z * 9), limb = (h[0] + h[1] + h[2] + h[3]) / 255; if (z > 0.1 && limb < 0.5) mix(c, tint, 0.55 * Math.min(1, (z - 0.1) * 6)); mix(c, dim, Math.max(0, Math.min(0.6, (-z - 0.02) * 3 + n * 0.5 + (y > 1.42 ? 0.2 : 0)))); if (y < 0.2) mix(c, dim, 0.5);
    if (z > 0.12 && limb < 0.3) for (const e of [0, 0.055]) if (Math.abs((x + 0.12 + e) - (1.12 - y) * 0.8) < 0.012 && Math.abs(y - 1.12) < 0.11) mix(c, scar, 0.8); } });
  const g = whole, c = new Cast(whole, inT);
  k.form(hair(g, PLANT(700), 0.005, '#231a14', ([x, y, z], n) => Math.abs(x) < 0.17 && y > 1.2 && y < 1.5 && (z > 0.12 && Math.abs(x) < 0.12 || z < -0.16) ? [n[0], -0.9, n[2] * 0.6, 0.05] : null), KIND.fur);
  // hide loincloth: ragged layers, then a fur roll and a wide belt with a skull
  const rag = (y0, y1, r0, r1, from, arc, col, seed) => { const n = few(34), m = 6, pos = [], pt = [], ix = [], C = new THREE.Color(col); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = from + arc * i / n, e = 1 - 0.3 * hash(i * 1.7 + seed) - 0.12 * Math.sin(i * 0.9 + seed), t = j / m * e, r = (r0 + (r1 - r0) * t) * (1 + 0.05 * Math.sin(a * 9 + seed) * t), q = (0.55 + 0.45 * (1 - t)) * (0.85 + 0.3 * hash(i * 3 + j + seed)); pos.push(Math.sin(a) * r * w, y0 + (y1 - y0) * t, Math.cos(a) * r * 0.86 + 0.02); pt.push(C.r * q, C.g * q, C.b * q); if (i < n && j < m) { const u = j * (n + 1) + i; ix.push(u, u + n + 1, u + 1, u + 1, u + n + 1, u + n + 2); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('paint', new THREE.Float32BufferAttribute(pt, 3)); b.setIndex(ix); b.computeVertexNormals(); return b; };
  const under = rag(0.88, 0.52, 0.262, 0.31, 0, 6.2832, hide, 2), flap = rag(0.9, 0.36, 0.292, 0.32, -0.62, 1.24, tinge(hide, '#8a6a48', 0.35), 7), tail = rag(0.9, 0.42, 0.285, 0.325, 2.5, 1.28, dull(hide, 0.8), 4);
  k.form(under, KIND.cloth).form(flap, KIND.cloth).form(tail, KIND.cloth);
  k.form(hair(flap, PLANT(500), 0.007, ['#7a6248', '#594531'], ([x, y], n, r) => y < 0.6 || r > 0.6 ? [n[0] * 0.5, -1, 0.25, 0.075] : null, 5), KIND.fur);
  const belt = c.strap([0, 0.9, 0], [0, 1, 0.06], 0.085, leather, { thick: 0.022, n: few(44) }); k.form(hair(belt, PLANT(1000), 0.009, ['#6a5540', '#4f3e2e', '#86705a'], ([x, y, z], n, r) => y < 0.88 ? [n[0], -0.75, n[2], 0.1] : r > 0.6 ? [n[0], 0.7, n[2], 0.06] : null, 9), KIND.fur).form(belt, KIND.wood);
  const zb = 0.3; { const b = new Clay('#cfc2a0', 0.02).blob([0, 0.03, 0], [0.056, 0.05, 0.05]).blob([0, -0.03, 0.012], [0.036, 0.036, 0.034]); b.both(s => b.cut([s * 0.024, 0.014, 0.05], [0.017, 0.016, 0.024], { k: 0.008, c: '#2a1c12' })).cut([0, -0.018, 0.052], [0.008, 0.013, 0.016], { k: 0.006, c: '#2a1c12' }); for (let i = -2; i <= 2; i++) b.limb([[i * 0.011, -0.05, 0.036, 0.006], [i * 0.011, -0.07, 0.034, 0.005]], { k: 0.004 }); let z = zb; for (let q = 0.5; q > 0.1; q -= 0.005) if (c.at(0, 0.9, q) < 0.02) { z = q; break; } k.form(b.geo(bulk(0.012)), KIND.bone, [0, 0.905, z + 0.015], [-0.12, 0, 0], 1.25); }
  k.form(c.strap([0, 1.2, 0], [0.72, 0.7, -0.05], 0.062, leather, { thick: 0.016, n: few(46) }), KIND.hide);
  if (o.plate) k.form(c.strap([0, 1.2, 0], [-0.72, 0.7, -0.05], 0.062, dull(leather, 0.8), { thick: 0.012, n: few(46) }), KIND.wood);
  for (let i = 0; i < 5; i++) { const x = X(-0.17 + i * 0.07), y = 1.35 - i * 0.075; let z = 0.5; while (z > 0 && c.at(x, y, z) > 0.012) z -= 0.006; k.add(ball(0.013, 1), '#a9b0b5', [x, y - 0.02, z + 0.012]); }
  // necklace of teeth
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.24, x = Math.sin(a) * X(0.2), y = 1.44 - Math.cos(a) * 0.075; let z = 0.5; while (z > 0 && c.at(x, y, z) > 0.008) z -= 0.006; k.add(cone(0.014, 0.062 + (i % 2) * 0.02, 6), i % 3 ? '#d9d0bb' : '#b8a880', [x, y - 0.025, z + 0.012], [3.0, 0, a * 0.5]); }
  if (o.plate) for (const s of SIDES) { // hammered iron on both shoulders
    const p = new Kit(), m = new Clay(o.plate, 0.01).blob([0, 0, 0], [0.165, 0.13, 0.17]).cut([-s * 0.02, -0.1, 0], [0.2, 0.09, 0.2], { k: 0.012 }).limb([[s * 0.158, -0.012, -0.08, 0.016], [s * 0.168, -0.012, 0, 0.016], [s * 0.158, -0.012, 0.08, 0.016]]); m.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.004; p.form(m.geo(bulk(0.024)), KIND.metal);
    for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.48; p.add(ball(0.011, 1), '#c9b27c', [s * Math.cos(a) * 0.158, 0.012, Math.sin(a) * 0.163]); } if (s > 0 || o.horns) for (let i = 0; i < 3; i++) p.form(new Clay('#b9ab88', 0.01).limb([[0, 0, 0, 0.03], [0, 0.07, 0, 0.02], [0, 0.14, 0, 0.004]]).geo(bulk(0.02)), KIND.bone, [s * (0.05 + (i === 1 ? 0.02 : 0)), 0.105, (i - 1) * 0.085], [(i - 1) * 0.4, 0, -s * 0.45]);
    k.join(p, [s * (X(0.375) + 0.015), 1.45, -0.03], 1, [0, 0, -s * 0.42]);
  }
  const ck = new Kit();
  if (o.cape) { for (const f of [1, 0.965]) ck.add(drape([[0.33 * f, 0.13], [0.3 * f, 0.42], [0.27 * f, 0.86], [0.24 * f, 1.2], [0.17 * f, 1.46]], 7, 0.13, 26, 1.75, 2.78), o.cape, [0, 0, -0.06], [0.06, 0, 0], [w * 1.5, 1, 1.25]); const f = c.strap([0, 1.47, -0.03], [0, 1, 0.45], 0.06, '#5a4634', { thick: 0.03, n: few(40) }); k.form(hair(f, PLANT(1100), 0.01, ['#6a5540', '#4a3a2c', '#8a7660'], (p, n) => [n[0], n[1] * 0.5 - 0.35, n[2], 0.13], 4), KIND.fur); }
  // arms: heavy shoulders, thick forearms bound in leather
  let tool = null;
  const arms = [-1, 1].map(s => {
    const m = new Kit(), px = s * X(0.375), a = new Cast(whole, (h, i) => h[i + (s < 0 ? 0 : 1)] > 90, [px, 1.385, -0.02]);
    m.form(real('ogre-fist', LOD(), skin, { flip: s < 0 }), KIND.skin);
    for (let i = 0; i < 4; i++) m.form(a.strap([s * 0.03, -0.42 - i * 0.045, 0.012], [0.12 * (i % 2 ? 1 : -1), 1, 0.1], 0.05, i % 2 ? leather : dull(o.bracer || leather, 1.2), { reach: 0.16, thick: 0.011, n: few(22) }), KIND.wood);
    if (o.hold && s > 0) { const t = new Kit(); o.hold(t); tool = named(at(t.mesh(), 0, -0.22, 0), 'held'); }
    return m;
  });
  const legs = SIDES.map(s => {
    const m = new Kit(), a = new Cast(whole, (h, i) => h[i + (s < 0 ? 2 : 3)] > 90, [s * X(0.145), 0.8, 0]);
    for (let i = 0; i < 3; i++) m.form(a.strap([0, -0.52 - i * 0.055, -0.012], [0.16 * (i % 2 ? 1 : -1), 1, 0], 0.058, i % 2 ? '#6a5842' : '#57462f', { reach: 0.17, thick: 0.01, n: few(22) }), KIND.cloth);
    if (o.plate) { const q = new Clay(o.plate, 0.01).blob([0, 0, -0.02], [0.082, 0.095, 0.062]); m.form(q.geo(bulk(0.024)), KIND.metal, [0, -0.37, 0.075]).add(cone(0.02, 0.07, 7), '#b9ab88', [0, -0.37, 0.155], [1.5, 0, 0]); }
    return at(m.mesh(), s * X(0.145), 0.8, 0);
  });
  const l = at(arms[0].mesh(), -X(0.375), 1.385, -0.02), a = at(arms[1].mesh(), X(0.375), 1.385, -0.02); l.rotation.set(-0.3, 0, -0.2); a.rotation.x = -0.9; if (tool) a.add(tool);
  const heads = (o.twin ? SIDES : [0]).map(e => { const n = new Kit(); if (o.twin) n.form(new Clay(skin, 0.04).limb([[0, -0.36, -0.1, 0.12], [0, -0.2, -0.06, 0.115], [0, -0.05, -0.02, 0.1]]).geo(bulk(0.026)), KIND.skin); n.join(ogreHead({ ...o, horns: e >= 0 ? o.horns : null, mane: e < 0 ? '#5a2a18' : '#241a14' }), [0, 0, 0], 0.98); const m = at(n.mesh(), e * X(0.18), o.twin ? 1.66 : 1.645, 0.15); m.rotation.set(0.05, e * 0.3, -e * 0.24); return m; });
  named(l, 'arm0'); named(a, 'arm1'); legs.forEach((m, i) => named(m, 'leg' + i)); for (const m of heads) named(m, 'head');
  const joints = { hip: [X(0.145), 0.8], knee: 0.425, ankle: 0.1, sh: [X(0.375), 1.385, -0.02], elbow: 0.32, wrist: 0.61, neck: 1.48, spine: 0.95, chest: 1.14, thick: 0.15, carry: o.hold ? o.hold.carry || 'ready' : 'bare', cape: !!o.cape, heads: o.twin ? 2 : 1, apart: X(0.18), hz: 0.12 };
  return { root: group(k.mesh(), l, a, ...legs, ...heads, ...(o.cape ? [named(ck.mesh(), 'cape')] : []), cover(whole, KIND.skin)), legs, arm: a, joints };
}
const grip = (k, a, b, r, c = '#3b2a1e') => { k.add(cyl(r, r, b - a, 9), c, [0, -0.46, (a + b) / 2], [1.571, 0, 0]); for (let z = a + 0.02; z < b; z += 0.03) k.add(ring(r + 0.001, 0.0045, 9), dull(c, 1.5), [0, -0.46, z], [0.2, 0, 0]); }; // leather wound round a handle
const blade = (k, a, b, w, t, c, lit) => { const L = b - a, g = loft([[0, -0.46, a, t, w], [0, -0.46, a + L * 0.55, t * 0.9, w * 0.88], [0, -0.46, a + L * 0.86, t * 0.75, w * 0.68], [0, -0.46, b, 0.001, 0.003]], 4, 3); if (lit) k.lit(g, c); else k.add(g, c).add(box(t * 2.25, w * 0.34, L * 0.62), iron(dull(c, 0.62)), [0, -0.46, a + L * 0.33]); };
const bow = k => {
  const c = new Clay('#8a6238', 0.012).limb([[0, -0.46, 0.0, 0.021], [0, -0.38, 0.012, 0.019], [0, -0.2, -0.02, 0.016], [0, -0.05, -0.1, 0.013], [0, 0.02, -0.17, 0.01], [0, 0.07, -0.18, 0.008]]).limb([[0, -0.46, 0.0, 0.021], [0, -0.54, 0.012, 0.019], [0, -0.72, -0.02, 0.016], [0, -0.87, -0.1, 0.013], [0, -0.94, -0.17, 0.01], [0, -0.99, -0.18, 0.008]]); c.stain([0, -0.46, 0], [0.05, 0.075, 0.05], '#3b2a1e', { soft: 0.006 }).stain([0, 0.02, -0.15], 0.06, '#d9c27a', { soft: 0.01 }).stain([0, -0.94, -0.15], 0.06, '#d9c27a', { soft: 0.01 });
  const g = new Kit().form(c.geo(bulk(0.0125)), KIND.wood).add(cyl(0.0035, 0.0035, 0.97, 5), '#efe6cf', [0, -0.46, -0.172]).add(cyl(0.008, 0.008, 0.66, 6), '#c9a873', [0.012, -0.46, 0.08], [1.571, 0, 0]).add(cone(0.02, 0.07, 4), '#aeb4b8', [0.012, -0.46, 0.44], [1.571, 0, 0], [0.4, 1, 1]); for (let i = 0; i < 3; i++) g.add(box(0.003, 0.035, 0.09), '#e8e2d0', [0.012, -0.46, -0.2], [0, 0, i * 2.094]); k.join(g, [0, 0, 0], 1);
};
const spear = (col, L = 1.7) => held('pole', k => { grip(k, -0.12, 0.2, 0.027); k.add(cyl(0.021, 0.026, L, 9), '#6b4a2f', [0, -0.46, 0.3], [1.571, 0, 0]).add(lathe([[0.028, -0.09], [0.033, -0.07], [0.03, 0], [0.018, 0.08]], 10), '#8d7a4a', [0, -0.46, 0.27 + L / 2], [1.571, 0, 0]).add(cone(0.022, 0.1, 7), '#6f7478', [0, -0.46, 0.27 - L / 2], [-1.571, 0, 0]); const g = loft([[0, -0.46, 0.3 + L / 2, 0.012, 0.018], [0, -0.46, 0.38 + L / 2, 0.015, 0.062], [0, -0.46, 0.5 + L / 2, 0.011, 0.043], [0, -0.46, 0.66 + L / 2, 0.001, 0.002]], 4, 3); k.add(g, iron(dull(col, 0.85))); });
const club = k => { const c = new Clay('#5f452e', 0.03).limb([[0, -0.46, -0.12, 0.05], [0, -0.46, 0.2, 0.05], [0, -0.45, 0.5, 0.085], [0.02, -0.46, 0.78, 0.145], [0, -0.45, 0.98, 0.12]]).blob([0.1, -0.38, 0.62], [0.05, 0.05, 0.07]).blob([-0.09, -0.52, 0.86], [0.07, 0.06, 0.08]).blob([0.05, -0.56, 0.75], [0.05, 0.05, 0.06]).stain([0, -0.46, 0], [0.09, 0.09, 0.13], '#3a2a1e', { soft: 0.01 }).stain([0, -0.46, 1.05], 0.16, '#3f3026', { soft: 0.08 }); // a torn-off branch, knots and all
  c.rough = (x, y, z) => Math.sin(Math.atan2(y + 0.46, x) * 9 + noise(x * 6, y * 6, z * 5) * 5) * 0.007 + noise(x * 22, y * 22, z * 9) * 0.006; k.form(c.geo(bulk(0.021), 1.2), KIND.wood).add(ring(0.118, 0.018, 18), '#55524e', [0.01, -0.455, 0.6], [0, 0, 0], [1, 1, 1.8]); for (let i = 0; i < 8; i++) { const a = i * 2.1, r = 0.15; k.add(cone(0.024, 0.15, 7), '#8b8780', [Math.cos(a) * r, -0.46 + Math.sin(a) * r, 0.7 + i * 0.035], [0, 0, a - 1.571]); } };
const scythe = k => { const c = new Clay('#3a3040', 0.02).limb([[0, -0.5, -0.55, 0.024], [0, -0.44, -0.1, 0.027], [0, -0.47, 0.4, 0.026], [0, -0.44, 0.9, 0.028], [0, -0.46, 1.24, 0.034]]); c.rough = (x, y, z) => noise(x * 20, y * 20, z * 14) * 0.006; k.form(c.geo(bulk(0.0165)), KIND.wood).add(ring(0.036, 0.012, 12), '#caa85a', [0, -0.46, 1.14]).add(ball(0.045, 1), '#caa85a', [0, -0.46, 1.27]); const P = [], Q2 = []; for (let i = 0; i <= 7; i++) { const t = i / 7, a = t * 1.45, y = -0.46 - Math.sin(a) * 0.75, z = 1.2 - (1 - Math.cos(a)) * 0.62, w = 0.075 * (1 - t ** 1.6) + 0.003; P.push([0, y, z, 0.011 * (1 - t) + 0.002, w]); Q2.push([0, y - 0.0, z - w * 0.95, 0.004, 0.009]); } k.add(loft(P, 6, 2), '#8f8a9c').lit(loft(Q2, 5, 2), '#c9a6ff'); };
const sword = k => { k.form(real('sword', LOD(), '#b9bec2', { at: (x, y, z) => [x * 1.25, y * 1.12 - 0.46, z * (z > 0 ? 0.98 : 1)], tone: (x, y, z, c) => { if (z < 0.1 && z > -0.1 && Math.abs(y) < 0.03) { c[0] *= 0.42; c[1] *= 0.3; c[2] *= 0.22; } else if (z < 0.2) { c[0] *= 0.95; c[1] *= 0.74; c[2] *= 0.42; } } }), KIND.metal); };
const axe = k => { grip(k, -0.15, 0.25, 0.034); k.add(cyl(0.028, 0.034, 1.5, 9), '#3a3040', [0, -0.46, 0.35], [1.571, 0, 0]).add(cyl(0.05, 0.05, 0.2, 10), '#55585c', [0, -0.46, 0.95], [1.571, 0, 0]).add(cone(0.035, 0.18, 7), '#8d949a', [0, -0.46, 1.18], [1.571, 0, 0]); for (const s of SIDES) k.add(loft([[0, -0.46 + s * 0.03, 0.95, 0.03, 0.06], [0, -0.46 + s * 0.13, 0.95, 0.022, 0.075], [0, -0.46 + s * 0.25, 0.95, 0.014, 0.17], [0, -0.46 + s * 0.33, 0.95, 0.002, 0.235]], 14, 3), '#7d848a'); k.lit(ring(0.056, 0.012, 14), '#ff6f9c', [0, -0.46, 0.95]); };
const staff = col => held('pole', k => k.add(cyl(0.025, 0.035, 1.5, 7), '#5c4327', [0, -0.46, 0.25], [1.571, 0, 0]).add(ring(0.13, 0.03, 14, 4.6), '#5c4327', [0, -0.46, 1.1], [1.571, 0, 1]).lit(ball(0.09, 1), col, [0, -0.46, 1.1]));

// How each weapon is carried on the march.
for (const w of [club, axe]) w.carry = 'heavy'; bow.carry = 'bow';
const held = (how, f) => (f.carry = how, f);
const COPPER = iron('#b8683a'), VERD = iron('#4f9a86'), ACID = '#b8ff3a', TILE = ['#4d6462', '#415654', '#5a7370'], HALL = ['#76706a', '#645f5a', '#878078'], MOLTEN = '#ff7a22';
for (const c of [...TILE, ...HALL]) kinds[c] = KIND.stone; for (const c of ['#2a5a58', '#1f4644', '#3a4a46', '#4a4038', '#7a3a22', '#2c3a4a']) kinds[c] = KIND.cloth; for (const c of ['#9fbf82', '#8fb06a', '#a8d43a', '#8cc02e']) SKIN.add(c);
const P = {
  elf: { skin: '#e8b98e', cloth: '#2f6d62', trim: '#cfe6d8', ears: true, hair: '#d9a441', cape: '#1f4a47', boots: '#5a4632', bracer: '#6b5236' },
  human: { skin: '#d6a27c', cloth: '#8e2f2b', trim: '#e9b949', helm: '#a9b0b5', plate: '#a9b0b5', boots: '#3b2c22', bracer: '#a9b0b5' },
  ogre: { skin: '#8a8b60', cloth: '#6a4128', trim: '#d9d0bb', wide: 1.5, jaw: true, belly: true, sleeve: '#8d9a55', legs: '#7b874a', boots: '#5a3a26', bracer: '#5a3a26' },
  veil: { skin: '#a8344a', cloth: '#3a2a4f', trim: '#c9a6ff', horns: '#1f1826', eyes: '#ffd75e', cape: '#231a31', boots: '#231a31', bracer: '#231a31' },
  mage: { skin: '#d9b89a', cloth: '#2a5a58', trim: '#b8683a', cape: '#1f4644', boots: '#4a3626', bracer: '#5e4430', hair: '#7a5a3a' },
};
// Dwarves are people with short legs, broad shoulders and a big bearded head.
const dwarf = o => {
  const p = person({ skin: '#d6a27c', cloth: '#4a4038', trim: '#e9b949', wide: 1.42, dome: 1.14, short: true, face: 'dwarf', beard: '#b5562a', braids: true, iris: '#4a7f9a', boots: '#33261e', bracer: '#b8863a', ...o }), [body, left, arm, l0, l1] = p.root.children, cape = p.root.children.find(m => m.name === 'cape'), legs = [l0, l1], J = p.joints;
  for (const m of [body, left, arm, cape]) if (m) m.position.y -= 0.3; for (const k of ['neck', 'spine', 'chest']) J[k] -= 0.3; J.sh[1] -= 0.3; J.hip[1] = 0.562; J.knee = 0.32; J.ankle = 0.05; J.short = true;
  for (const l of legs) { l.position.y = 0.562; l.scale.set(1.06, 0.65, 1.06); } return p;
};
const rune = (k, c, p, s, ry = 0) => { const q = new Kit(); for (const x of SIDES) for (const y of SIDES) q.lit(box(0.42, 0.13, 0.05), c, [x * 0.16, y * 0.25, 0], [0, 0, -x * y * 1]); k.join(q.lit(box(0.13, 0.42, 0.05), c, [0, -0.72, 0]).lit(box(0.13, 0.42, 0.05), c, [0, 0.72, 0]), p, s, [0, ry, 0]); };
const maul = (w, L, c = '#6f7478', rune = '#ff8a2a') => held('heavy', k => { grip(k, -0.15, 0.28, 0.034); k.add(cyl(0.03, 0.035, L, 9), '#5c4030', [0, -0.46, L / 2 - 0.25], [1.571, 0, 0]).add(box(w, w * 2, w), iron(c), [0, -0.46, L - 0.3]); for (const s of SIDES) k.add(box(w * 1.14, w * 0.36, w * 1.14), '#caa85a', [0, -0.46 + s * w * 0.86, L - 0.3]).lit(box(0.012, w * 0.7, w * 0.16), rune, [s * w * 0.51, -0.46, L - 0.3]); });
const pick = k => { grip(k, -0.12, 0.2, 0.026); k.add(cyl(0.024, 0.03, 1.1, 8), '#5c4030', [0, -0.46, 0.35], [1.571, 0, 0]).add(box(0.09, 0.14, 0.1), '#54575f', [0, -0.46, 0.84]); for (const s of SIDES) k.add(loft([[0, -0.46 + s * 0.05, 0.84, 0.04, 0.035], [0, -0.46 + s * 0.25, 0.8, 0.032, 0.026], [0, -0.46 + s * 0.44, 0.68, 0.004, 0.004]], 6, 2), '#c9ced2'); };
// Alchemists hide behind a beaked mask with round glass eyes.
const mask = (p, o = {}) => {
  const k = new Kit(), c = o.color || '#5e4430'; k.add(loft([[0, 1.72, 0.13, 0.125, 0.12], [0, 1.69, 0.25, 0.08, 0.085], [0, 1.63, 0.4, 0.045, 0.05], [0, 1.54, 0.54, 0.006, 0.006]], 9, 2), c, [0, 0, 0]).add(ring(0.062, 0.012, 14), COPPER, [0, 1.655, 0.345], [0.4, 0, 0]);
  for (const s of SIDES) k.add(ring(0.058, 0.017, 16), COPPER, [s * 0.085, 1.755, 0.215], [0, s * 0.3, 0]).lit(cyl(0.054, 0.054, 0.02, 14), o.eyes || '#c8ff4a', [s * 0.085, 1.755, 0.213], [1.571, 0, -s * 0.3]);
  if (o.hat) k.add(cyl(0.37, 0.39, 0.03, 22), o.hat, [0, 1.935, -0.01], [-0.06, 0, 0]).add(lathe([[0.215, 0], [0.2, 0.16], [0.17, 0.3], [0.11, 0.33], [0, 0.335]], 16), o.hat, [0, 1.93, -0.02], [-0.08, 0, 0]).add(ring(0.215, 0.022, 22), COPPER, [0, 1.965, -0.02], [1.5, 0, 0]);
  fitHead(k); p.root.add(k.mesh()); return p;
};
const flask = (k, [x, y, z], s, c, a = 0) => k.join(fine < 0.7 ? new Kit().lit(lathe([[0, 0], [0.13, 0.05], [0.115, 0.13], [0.045, 0.2]], 9), c).add(cyl(0.045, 0.045, 0.09, 6), '#cfe6dc', [0, 0.23, 0]).add(cyl(0.032, 0.03, 0.06, 5), '#8a6a48', [0, 0.3, 0]).add(cyl(0.134, 0.134, 0.02, 9), '#b8683a', [0, 0.06, 0]) : new Kit().lit(lathe([[0, 0], [0.1, 0.01], [0.13, 0.07], [0.11, 0.14], [0.05, 0.2], [0.04, 0.21]], 12), c).add(cyl(0.04, 0.045, 0.08, 9), '#cfe6dc', [0, 0.23, 0]).add(ring(0.045, 0.012, 10), '#b8683a', [0, 0.27, 0], [1.571, 0, 0]).add(cyl(0.032, 0.026, 0.06, 7), '#8a6a48', [0, 0.3, 0]).add(ring(0.128, 0.01, 14), '#b8683a', [0, 0.075, 0], [1.571, 0, 0]), [x, y, z], s, [a, 0, 0]);
const vialInHand = c => held('orb', k => flask(k, [0, -0.6, 0.09], 0.95, c));

/* ---------- towers ---------- */
const TRUNK = '#7a6048', STONE = '#9a9484', WOOD = '#7d5a3a', IRON = '#4b4e55', BONE = '#ddd5c0', STEEL = '#a9b0b5', GOLD = '#e9b949';
const around = (n, f, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * 6.283; f(Math.sin(a), Math.cos(a), a, i); } };
// A ring of cut stones; odd rows are offset like real masonry.
const course = (k, r, y, h, n, cols, row = 0) => around(n, (x, z, a, i) => k.add(box(6.283 * r / n * 0.97, h * 0.96, 0.22), cols[(i * 7 + row * 3) % cols.length], [x * r, y + h / 2, z * r], [0, a, 0]), row % 2 * 3.1416 / n);
const wall = (k, r0, r1, y, rows, h, n, cols) => { k.add(cyl(r1, r0, rows * h, n), '#4f4a42', [0, y + rows * h / 2, 0]); for (let i = 0; i < rows; i++) course(k, r0 + (r1 - r0) * i / rows - 0.02, y + i * h, h, n, cols, i); };
const STONES = ['#9a9484', '#a8a292', '#8d8778', '#b0a997'], PALE = ['#c3d2cb', '#b3c4bd', '#cfddd6'], GRIM = ['#5b5068', '#51475e', '#665a75'], MUD = ['#80634a', '#71563f', '#8a6b4c'];
const planks = (k, r, y, col = '#a88d64') => { k.add(cyl(r, r * 0.92, 0.07, 14), '#6b5236', [0, y - 0.04, 0]); for (let i = -2; i <= 2; i++) { const x = i * r * 0.38, L = Math.sqrt(Math.max(0.05, r * r - x * x)) * 2; k.add(box(r * 0.36, 0.06, L), i % 2 ? col : '#96794f', [x, y + 0.02, 0]); } };
const roots = (k, r = 0.4) => around(6, (x, z, a) => k.add(cone(0.12, 0.62, 7), TRUNK, [x * r, 0.42, z * r], [z * 0.75, 0, -x * 0.75]));
const leaves = (k, x, y, z, r, a = '#3f7040', b = '#6a9448') => { const m = Math.max(1, Math.min(3.2, r / 0.42)), n = m * m; k.add(leafage(r * 1.15, Math.round(80 * n), r * 0.4 / m, x * 7 + z * 3), a, [x, y, z]).add(leafage(r * 0.95, Math.round(46 * n), r * 0.36 / m, x * 3 + 5), b, [x + r * 0.25, y + r * 0.3, z + r * 0.12]); }; // big crowns get more leaves, not bigger ones
const torch = (k, x, y, z) => k.add(cyl(0.025, 0.02, 0.26, 6), WOOD, [x, y, z]).add(cyl(0.05, 0.03, 0.08, 8), IRON, [x, y + 0.14, z]).flame('#ff9a35', x, y + 0.17, z, 0.09, 0.3);

const BASE = {
  elf: k => { k.add(cyl(0.74, 0.9, 0.24, 18), '#8fa394', [0, 0.12, 0]).add(ring(0.8, 0.05), '#3f5a4a', [0, 0.25, 0], [1.571, 0, 0]); around(9, (x, z, a, i) => { if (i % 2) k.add(boulder(0.13, i, 2), '#c2ccc0', [x * 0.84, 0.12, z * 0.84]); else leaves(k, x * 0.84, 0.2, z * 0.84, 0.13, '#4f9a6c', '#dff0dc'); }); around(4, (x, z) => k.lit(ball(0.035, 1), '#8dffb0', [x * 0.92, 0.3, z * 0.92]), 0.4); },
  human: k => { k.add(box(1.68, 0.24, 1.68), '#55525c', [0, 0.12, 0]); for (const x of SIDES) for (const z of SIDES) k.add(box(0.36, 0.34, 0.36), '#6d6a74', [x * 0.7, 0.18, z * 0.7]).add(cone(0.12, 0.32, 4), '#33303c', [x * 0.7, 0.5, z * 0.7], [0, 0.785, 0]); k.add(box(1.36, 0.16, 1.36), '#7a7680', [0, 0.36, 0]); for (let i = -1; i <= 1; i++) for (const s of SIDES) k.add(box(0.36, 0.17, 0.08), '#625f69', [i * 0.38, 0.27, s * 0.83]).add(box(0.08, 0.17, 0.36), '#625f69', [s * 0.83, 0.27, i * 0.38]); },
  ogre: k => { k.add(cyl(0.78, 0.96, 0.3, 11), '#4a382e', [0, 0.15, 0]); around(9, (x, z, a, i) => k.add(boulder(0.19 + i % 3 * 0.035, i + 2, 2), i % 2 ? '#625a58' : '#524a48', [x * 0.84, 0.13, z * 0.84], [a, i, 0])); around(6, (x, z) => k.add(cone(0.065, 0.46, 7), '#d9d0bb', [x * 0.88, 0.4, z * 0.88], [z * 0.5, 0, -x * 0.5]), 0.3); },
  mage: k => { k.add(cyl(0.78, 0.9, 0.2, 20), TILE[1], [0, 0.1, 0]).add(ring(0.8, 0.04), COPPER, [0, 0.21, 0], [1.571, 0, 0]).add(cyl(0.68, 0.74, 0.16, 20), TILE[2], [0, 0.27, 0]); around(8, (x, z, a, i) => i % 2 ? flask(k, [x * 0.8, 0.22, z * 0.8], 0.62 + i % 3 * 0.12, ['#ffb03a', ACID, '#5ff0c0', '#c86aff'][i >> 1]) : k.add(cyl(0.05, 0.05, 0.3, 8), VERD, [x * 0.83, 0.13, z * 0.83]).add(cyl(0.075, 0.075, 0.05, 8), COPPER, [x * 0.83, 0.28, z * 0.83])); },
  dwarf: k => { k.add(cyl(0.82, 0.92, 0.24, 8), HALL[1], [0, 0.12, 0], [0, 0.393, 0]).add(cyl(0.7, 0.76, 0.18, 8), HALL[0], [0, 0.32, 0], [0, 0.393, 0]); around(8, (x, z, a, i) => { if (i % 2) k.add(box(0.26, 0.3, 0.2), HALL[2], [x * 0.83, 0.15, z * 0.83], [0, a, 0]).add(box(0.28, 0.06, 0.22), BRASS, [x * 0.83, 0.31, z * 0.83], [0, a, 0]); else k.add(box(0.36, 0.17, 0.06), SOOT, [x * 0.85, 0.12, z * 0.85], [0, a, 0]).lit(box(0.26, 0.05, 0.03), MOLTEN, [x * 0.885, 0.12, z * 0.885], [0, a, 0]); }); },
  veil: k => { k.add(cyl(0.72, 0.94, 0.3, 6), '#453c54', [0, 0.15, 0]).add(cyl(0.62, 0.7, 0.1, 6), '#5b5068', [0, 0.35, 0]).lit(ring(0.76, 0.022, 6), '#b58cf0', [0, 0.32, 0], [1.571, 0, 0.524]); around(6, (x, z, a, i) => k.add(cone(0.07, 0.42 + i % 2 * 0.12, 5), '#2d2538', [x * 0.86, 0.38, z * 0.86], [z * 0.2, 0, -x * 0.2])); },
};
const curl = (k, pts, c, n = 6) => k.add(loft(pts.map(([x, y, z, r]) => [x, y, z, r, r]), n, 2), c); // a root, claw, rib or bent bar through the given points
const lancet = (k, x, y, z, a, w, h, c = '#d9c9ff') => k.lit(box(w, h, 0.05), c, [x, y, z], [0, a, 0]).lit(cone(w / 2, w * 1.1, 4), c, [x, y + h / 2 + w * 0.53, z], [0, a, 0], [1, 1, 0.12]); // pointed window
const pinnacle = (k, x, y, z, w, h, c, roof) => k.add(box(w, h, w), c, [x, y + h / 2, z]).add(cone(w * 0.85, w * 3, 4), roof, [x, y + h + w * 1.5, z], [0, 0.785, 0]);
const gear = (k, p, r, c, a = 0, n = 10) => { const g = new Kit().add(cyl(r * 0.8, r * 0.8, r * 0.28, 16), c, [0, 0, 0], [1.571, 0, 0]).add(cyl(r * 0.25, r * 0.25, r * 0.42, 10), '#caa85a', [0, 0, 0], [1.571, 0, 0]); around(n, (x, z, q) => g.add(box(r * 0.26, r * 0.3, r * 0.24), c, [x * r * 0.9, z * r * 0.9, 0], [0, 0, -q])); k.join(g, p, 1, [0, a, 0]); };
const flame3 = (k, x, y, z, s, [a, b, c]) => { for (const [u, v, h, w, q] of [[0, 0, 0.8, 0.25, b], [-0.13, 0.05, 0.55, 0.17, a], [0.14, -0.04, 0.5, 0.17, a], [0.02, 0.12, 0.45, 0.16, c]]) k.flame(q, x + u * s, y - 0.05 * s, z + v * s, w * s, h * s); };
const skull = (k, p, s, a = 0, eyes = '#ff8a3a') => { const q = new Kit(), was = fine; fine *= 0.6; bareSkull(q, { eyes }, 0); fine = was; k.join(q, p, s, [0, a, 0]); }; // small ones need less detail
for (const c of ['#c6d0c4', '#aebcae', '#dae2d6', '#e2e9de', '#8fa394', '#c2ccc0', '#46584c']) kinds[c] = KIND.stone; for (const c of ['#3a4c40', '#2c4436', '#3a5a46', '#4c6656', '#3f5a4a', '#3f6a52', '#5a6a56', '#7d8f78', '#46584a']) kinds[c] = KIND.wood; for (const c of ['#eef4ea', '#cfe0cc', '#7fcf9a', '#16382a', '#5fa67c', '#2f7a58', '#e4ece0', '#e6efe2', '#12261c', '#2f6a4c']) kinds[c] = KIND.cloth; // greens that are not leaves
for (const c of ['#8a8490', '#5a5250', '#4a4242', ...HALL, ...TILE, '#6d6a74', '#5c5963', '#7a7680', '#55525c', '#4f4a42', '#453c54', '#5b5068', '#c6d0c4', '#aebcae']) MASON.add(c);
const DUSK = ['#c6d0c4', '#aebcae', '#dae2d6'], GOTH = ['#6d6a74', '#5c5963', '#7a7680'], RUST = '#7a4630', SOOT = iron('#3a3638'), BARK = '#3a4c40', MARBLE = '#e2e9de', MOON = '#5fe08a', BRASS = iron('#b8863a');
// Each returns [head with the turning part, muzzle height]; fixed parts go straight into the kit.
const TOWER = {
  moonbow(k) { // Soul-Eater Blossom
    around(5, (x, z, a, i) => curl(k, [[x * 0.12, 0.8, z * 0.12, 0.09], [x * 0.4, 0.5 + i % 2 * 0.14, z * 0.4, 0.085], [x * 0.75, 0.3, z * 0.75, 0.05], [x * 0.98, 0.42, z * 0.98, 0.006]], BARK));
    around(4, (x, z, a, i) => k.add(loft([[0, 0, 0.1, 0.05, 0.02], [0, 0.2, 0.42, 0.17, 0.025], [0, 0.12, 0.74, 0.12, 0.02], [0, -0.1, 0.95, 0.005, 0.005]], 6, 2), i % 2 ? '#2f6a4c' : '#46905f', [0, 0.36, 0], [0, a + 0.4, 0]));
    curl(k, [[0, 0.25, 0, 0.2], [0.06, 0.7, -0.05, 0.12], [-0.05, 1.05, -0.08, 0.1], [0, 1.35, 0, 0.13]], '#3a5a46', 9);
    const h = new Kit(), f = new Kit(); around(7, (x, z, a) => f.add(loft([[0, 0, 0.1, 0.07, 0.03], [0, 0.03, 0.4, 0.2, 0.035], [0, 0.16, 0.7, 0.17, 0.025], [0, 0.42, 0.92, 0.006, 0.006]], 7, 3), '#eef4ea', [0, 0, 0], [0, a, 0])); around(6, (x, z, a) => f.add(loft([[0, 0.06, 0.08, 0.06, 0.03], [0, 0.18, 0.3, 0.16, 0.03], [0, 0.42, 0.45, 0.1, 0.02], [0, 0.66, 0.42, 0.005, 0.005]], 7, 2), '#7fcf9a', [0, 0, 0], [0, a, 0]), 0.45);
    f.add(ball(0.24, 2), '#16382a', [0, 0.1, 0], [0, 0, 0], [1, 0.7, 1]).lit(ball(0.15, 1), '#8dffb0', [0, 0.22, 0], [0, 0, 0], [1, 0.6, 1]); around(9, (x, z) => f.add(cone(0.024, 0.16, 5), '#efe6cf', [x * 0.19, 0.3, z * 0.19], [-z * 0.45, 0, x * 0.45])); around(5, (x, z, a) => { curl(f, [[x * 0.06, 0.25, z * 0.06, 0.018], [x * 0.14, 0.52, z * 0.14, 0.014], [x * 0.26, 0.7, z * 0.26, 0.01]], '#bfeccb', 4); f.lit(ball(0.036, 0), '#f2fff2', [x * 0.27, 0.72, z * 0.27]); }, 0.3);
    h.join(f, [0, 0.05, 0.06], 0.92, [0.72, 0, 0]); return [{ root: h.mesh() }, 1.38];
  },
  thorn(k) { // Cursed Root Snare
    k.add(boulder(0.62, 5, 2), '#46584c', [0, 0.12, 0], [0, 0, 0], [1.1, 0.5, 1.1]);
    around(7, (x, z, a, i) => { const t = 0.9 + i % 3 * 0.28, s = i % 2 ? 1 : -1, X = u => x * u + z * s * 0.18, Z = u => z * u - x * s * 0.18; curl(k, [[x * 0.3, 0.1, z * 0.3, 0.12], [x * 0.62, t * 0.5, z * 0.62, 0.095], [X(0.72), t, Z(0.72), 0.062], [X(0.42), t * 1.2, Z(0.42), 0.035], [X(0.3), t * 1.02, Z(0.3), 0.004]], i % 2 ? '#2c4436' : BARK, 7); for (let j = 0; j < 4; j++) { const u = (j - 0.6) / 2.6, A = [x * 0.62, t * 0.5, z * 0.62], B = [X(0.72), t, Z(0.72)], c = j ? A.map((v, i) => v + (B[i] - v) * u) : [x * 0.5, t * 0.34, z * 0.5]; k.add(cone(0.03, 0.17, 5), '#eef4e6', [c[0] + x * 0.12, c[1], c[2] + z * 0.12], [z * 1.4, 0, -x * 1.4]); } });
    around(5, (x, z, a) => curl(k, [[x * 0.7, 0.2, z * 0.7, 0.05], [x * 0.9, 0.55, z * 0.9, 0.035], [x * 1.05, 0.5, z * 1.05, 0.004]], '#2c4436', 5), 0.6);
    const h = new Kit(); around(6, (x, z, a) => h.add(loft([[0, -0.2, 0.05, 0.05, 0.03], [0, 0, 0.27, 0.15, 0.04], [0, 0.26, 0.24, 0.1, 0.03], [0, 0.44, 0.08, 0.005, 0.005]], 6, 2), a > 3 ? '#cfe0cc' : '#eef4ea', [0, 0, 0], [0, a, 0])); h.lit(ball(0.2, 2), MOON, [0, 0.08, 0]).lit(ball(0.1, 1), '#f0ffe8', [0, 0.13, 0.13]);
    return [{ root: h.mesh(), bob: true }, 0.82];
  },
  star(k) { // Wraith-Fae Shrine
    k.add(cyl(0.7, 0.78, 0.14, 12), DUSK[0], [0, 0.3, 0]).lit(ring(0.52, 0.028, 26), '#6fe0a0', [0, 0.38, 0], [1.571, 0, 0]).lit(ring(0.3, 0.018, 20), '#6fe0a0', [0, 0.38, 0], [1.571, 0, 0]);
    around(7, (x, z, a, i) => { const t = 0.75 + (i * 5 % 4) * 0.17; k.add(loft([[0, 0, 0, 0.15, 0.1], [0, t * 0.6, 0, 0.13, 0.085], [0.02, t, 0, 0.07, 0.05]], 5, 1), DUSK[i % 3], [x * 0.78, 0.26, z * 0.78], [0, a, 0]).lit(box(0.035, 0.24, 0.03), '#8fefb4', [x * 0.68, 0.26 + t * 0.55, z * 0.68], [0, a, i % 2 ? 0.5 : -0.4]).lit(box(0.1, 0.03, 0.03), '#8fefb4', [x * 0.68, 0.26 + t * 0.62, z * 0.68], [0, a, 0]); });
    k.add(lathe([[0.26, 0.36], [0.16, 0.5], [0.14, 0.8], [0.27, 0.95], [0.25, 1]], 8), DUSK[2]); flame3(k, 0, 1.02, 0, 0.62, ['#3fae74', '#8ff0b8', '#f0fff2']);
    const h = new Kit(); around(3, (x, z, a, i) => { const q = new Kit().add(ball(0.095, 2), '#eef5ea', [0, 0.16, 0]).add(loft([[0, 0.1, 0, 0.035, 0.03], [0, 0, 0, 0.07, 0.055], [0, -0.16, -0.03, 0.05, 0.04], [0, -0.34, -0.1, 0.004, 0.004]], 7, 2), '#5fa67c'); for (const s of SIDES) q.lit(ball(0.026, 0), '#d8ffe4', [s * 0.036, 0.165, 0.082], [0, 0, 0], [0.8, 1.3, 0.5]).lit(loft([[0, 0, 0, 0.02, 0.006], [s * 0.16, 0.16, -0.04, 0.075, 0.008], [s * 0.28, 0.3, -0.08, 0.004, 0.004]], 5, 1), '#c8ffdc', [0, 0.04, -0.05]).lit(loft([[0, 0, 0, 0.02, 0.006], [s * 0.14, -0.06, -0.04, 0.05, 0.008], [s * 0.22, -0.16, -0.07, 0.004, 0.004]], 5, 1), '#8fe8b4', [0, 0.02, -0.05]); lock(q, [[0, 0.24, 0, 0.06], [0, 0.32, -0.08, 0.045], [0, 0.3, -0.2, 0.004]], '#ffffff'); h.join(q, [x * 0.55, i * 0.16 - 0.1, z * 0.55], 1.15, [0, a + 1.571, 0]); });
    return [{ root: h.mesh(), spin: true, bob: true }, 1.72];
  },
  longwatch(k) { // Shadow-Bow Gazebo
    k.add(lathe([[0.5, 0.24], [0.3, 0.5], [0.17, 1.1], [0.15, 1.7], [0.3, 2.15], [0.66, 2.32], [0.7, 2.4], [0.4, 2.42], [0, 2.42]], 12), MARBLE).add(ring(0.69, 0.03, 26), '#6fae88', [0, 2.4, 0], [1.571, 0, 0]);
    around(5, (x, z, a) => { curl(k, [[x * 0.45, 0.25, z * 0.45, 0.05], [x * 0.24, 0.9, z * 0.24, 0.035], [x * 0.3, 1.7, z * 0.3, 0.03], [x * 0.62, 2.3, z * 0.62, 0.035]], '#3f6a52', 5); curl(k, [[x * 0.66, 2.36, z * 0.66, 0.045], [x * 0.84, 3.1, z * 0.84, 0.035], [x * 0.7, 3.95, z * 0.7, 0.03], [x * 0.2, 4.5, z * 0.2, 0.024], [0, 4.95, 0, 0.012]], '#3f6a52', 5); k.lit(gem(0.055), MOON, [x * 0.86, 3.1, z * 0.86], [0, 0, 0], [0.8, 1.8, 0.8]); }, 0.628);
    k.lit(ring(0.24, 0.035, 20, 4.3), '#e6fff0', [0, 4.72, 0], [0, 0, 2.6]);
    return [{ ...person({ ...P.elf, skin: '#e2c4b0', cloth: '#2f7a58', cape: '#e4ece0', hood: '#e4ece0', hair: null, iris: '#2fbf6a', trim: '#e6efe2', hold: bow }), scale: 0.86 }, 2.41];
  },
  moonwell(k) { // Eclipse Moon Spire
    k.add(lathe([[0.62, 0.24], [0.6, 0.42], [0.4, 0.55], [0.3, 1.1], [0.22, 1.75], [0.3, 1.88], [0.22, 1.95]], 6), MARBLE); around(4, (x, z, a) => { let y = 0.55; for (let i = 0; i < 6; i++) { const r = 0.41 - (y - 0.55) * 0.15; k.add(box(0.026, 0.28, 0.04), '#2f6a4c', [x * r, y + 0.1, z * r], [0, a, i % 2 ? 0.55 : -0.5]); y += 0.19; } }, 0.3);
    around(6, (x, z, a, i) => k.add(boulder(0.1 + i % 3 * 0.03, i, 1), MARBLE, [x * 0.76, 0.3, z * 0.76]).add(cone(0.05, 0.5 + i % 2 * 0.2, 4), '#3f6a52', [x * 0.58, 0.55, z * 0.58], [z * 0.25, 0, -x * 0.25]), 0.4);
    for (const s of SIDES) curl(k, [[s * 0.15, 1.85, 0, 0.09], [s * 0.5, 2.15, 0, 0.075], [s * 0.62, 2.6, 0, 0.05], [s * 0.42, 3.05, 0, 0.006]], MARBLE, 6);
    const h = new Kit().add(ball(0.3, 3), '#12261c').lit(ring(0.34, 0.04, 30), MOON).lit(ring(0.42, 0.014, 30), '#dfffe6'); around(9, (x, z, a, i) => h.lit(cone(0.03, i % 3 ? 0.14 : 0.26, 4), MOON, [x * 0.46, z * 0.46, 0], [0, 0, -a], [1, 1, 0.4]));
    return [{ root: h.mesh(), bob: true }, 2.52];
  },
  hawk(k) { // White-Hawk Roost
    curl(k, [[0, 0.2, 0, 0.34], [0.06, 0.8, 0.02, 0.17], [-0.06, 1.5, 0, 0.14], [0, 2.15, 0, 0.2]], BARK, 9); for (const [x, y, z, u, v, w] of [[0.05, 1.2, 0, 0.7, 1.75, 0.1], [-0.05, 1.5, 0, -0.68, 2, -0.2], [0, 1, 0.05, 0.1, 1.35, 0.62]]) curl(k, [[x, y, z, 0.075], [(x + u) / 2, y + 0.12, (z + w) / 2, 0.05], [u, v, w, 0.006]], BARK, 5);
    k.add(lathe([[0.08, 1.97], [0.26, 2], [0.54, 2.16], [0.6, 2.32], [0.46, 2.26], [0, 2.2]]), '#5a6a56'); around(13, (x, z, a) => k.add(cap(0.025, 0.42, 5), a % 1 > 0.5 ? '#7d8f78' : '#46584a', [x * 0.54, 2.2 + a % 0.13, z * 0.54], [1.571, 0, a + 1.2]));
    k.lit(ball(0.05, 1), MOON, [0.7, 1.66, 0.1]).lit(ball(0.05, 1), MOON, [-0.68, 1.9, -0.2]); skull(k, [0.12, 1.42, 0.66], 0.5, 0, MOON);
    return [{ root: at(hawkBody().mesh(), 0, 0.12, 0) }, 2.3];
  },
  crossbow(k) { // Clockwork Repeater
    wall(k, 0.6, 0.42, 0.4, 3, 0.26, 8, GOTH); k.add(cyl(0.64, 0.58, 0.12, 8), GOTH[0], [0, 1.24, 0]).add(cyl(0.2, 0.26, 0.24, 10), SOOT, [0, 1.38, 0]);
    gear(k, [0, 0.82, 0.66], 0.3, BRASS); gear(k, [0.36, 1.06, 0.56], 0.17, SOOT, 0.5, 8); gear(k, [-0.66, 0.8, 0], 0.27, BRASS, -1.571); gear(k, [0.66, 0.78, -0.05], 0.27, BRASS, 1.571); k.add(cyl(0.05, 0.05, 1.05, 7), SOOT, [-0.46, 1.4, -0.46]).add(cyl(0.075, 0.055, 0.16, 8), BRASS, [-0.46, 1.95, -0.46]);
    const h = new Kit().add(box(0.34, 0.3, 0.7), SOOT, [0, 0.2, -0.08]).add(box(0.42, 0.07, 0.5), BRASS, [0, 0.37, -0.1]).add(box(0.28, 0.42, 0.2), WOOD, [0, 0.58, -0.16]); gear(h, [0, 0.2, 0.32], 0.26, BRASS); around(6, (x, z) => h.add(cyl(0.04, 0.04, 0.72, 7), SOOT, [x * 0.13, 0.2 + z * 0.13, 0.66], [1.571, 0, 0]).add(cone(0.028, 0.12, 5), STEEL, [x * 0.13, 0.2 + z * 0.13, 1.06], [1.571, 0, 0])); h.add(ring(0.17, 0.03, 16), BRASS, [0, 0.2, 0.92]);
    for (const s of SIDES) { curl(h, [[s * 0.12, 0.22, 0.3, 0.05], [s * 0.45, 0.24, 0.42, 0.045], [s * 0.76, 0.25, 0.2, 0.02]], STEEL, 5); gear(h, [s * 0.22, 0.2, -0.2], 0.17, BRASS, 1.571, 8); h.add(cyl(0.008, 0.008, 0.84, 4), '#d9d0bb', [s * 0.37, 0.25, 0.02], [1.571, 0, -s * 1.12]); }
    return [{ root: h.mesh() }, 1.46];
  },
  lancer(k) { // Penitent Knights: the masked knight before the barracks door
    k.add(box(1.5, 1.25, 0.34), GOTH[1], [0, 0.98, -0.72]).add(box(1.6, 0.1, 0.42), GOTH[2], [0, 1.62, -0.72]); for (const s of SIDES) pinnacle(k, s * 0.72, 0.3, -0.62, 0.24, 1.55, GOTH[0], '#33303c'); k.add(cone(0.42, 0.8, 4), '#33303c', [0, 2.02, -0.72], [0, 0.785, 0], [1.4, 1, 0.5]).add(box(0.46, 0.72, 0.06), '#2c2224', [0, 0.76, -0.54]).add(cone(0.23, 0.4, 4), '#2c2224', [0, 1.3, -0.54], [0, 0, 0], [1, 1, 0.14]);
    for (const s of SIDES) { lancet(k, s * 0.46, 1.05, -0.54, 0, 0.13, 0.34, '#e8c48a'); k.add(box(0.03, 0.62, 0.3), '#6a1f2a', [s * 0.72, 1.35, -0.38]); }
    const h = person({ ...P.human, cloth: '#3a3844', sleeve: '#3a3844', cape: '#5a1a24', plume: '#7a1f2c', hold: spear('#c9ced2', 1.9) }), m = new Kit(), c = new Clay('#8d949a', 0.02).blob([0, 0, 0], [0.178, 0.2, 0.125]).blob([0, -0.13, 0.05], [0.07, 0.07, 0.07]).cut([0, 0, -0.1], [0.2, 0.3, 0.1]); c.both(s => c.stain([s * 0.065, 0.02, 0.11], [0.045, 0.012, 0.08], '#120c10', { soft: 0.004 })); for (let i = 0; i < 3; i++) c.both(s => c.stain([s * 0.035, -0.07 - i * 0.035, 0.12], [0.012, 0.007, 0.06], '#120c10', { soft: 0.004 })); m.form(c.geo(bulk(0.018)), KIND.metal, [0, 1.72, 0.12], [0, 0, 0], 1.12).add(box(0.022, 0.36, 0.03), '#caa85a', [0, 1.72, 0.27]); for (const s of SIDES) { m.add(box(0.105, 0.024, 0.03), '#0c080c', [s * 0.078, 1.735, 0.238], [0, s * 0.35, s * 0.12]).lit(ball(0.013, 1), '#ff4a3a', [s * 0.07, 1.735, 0.258]); for (let i = 0; i < 3; i++) m.add(box(0.03, 0.01, 0.02), '#0c080c', [s * 0.05, 1.645 - i * 0.032, 0.238]); } h.root.add(m.mesh());
    h.root.add(at(new Kit().add(loft([[0, 0.42, 0, 0.3, 0.03], [0, 0.1, 0.03, 0.3, 0.035], [0, -0.4, 0, 0.02, 0.02]], 8, 2), '#4b4e55').add(box(0.05, 0.6, 0.04), '#caa85a', [0, 0.06, 0.05]).add(box(0.36, 0.05, 0.04), '#caa85a', [0, 0.2, 0.05]).mesh(), -0.38, 0.84, 0.32));
    return [h, 0.42];
  },
  chapel(k) { // Inquisitor's Bell Tower
    k.add(box(0.86, 1.5, 0.86), GOTH[0], [0, 1.1, 0]).add(box(1, 0.1, 1), GOTH[2], [0, 0.95, 0]).add(box(1.02, 0.12, 1.02), GOTH[2], [0, 1.88, 0]); for (const x of SIDES) for (const z of SIDES) { k.add(box(0.2, 1.1, 0.2), GOTH[1], [x * 0.5, 0.9, z * 0.5]).add(cone(0.15, 0.5, 4), '#33303c', [x * 0.5, 1.68, z * 0.5], [0, 0.785, 0]).add(box(0.13, 0.95, 0.13), GOTH[0], [x * 0.4, 2.4, z * 0.4]); pinnacle(k, x * 0.47, 2.86, z * 0.47, 0.13, 0.12, GOTH[1], '#33303c'); }
    for (const s of [0, 1, 2, 3]) { const a = s * 1.571, x = Math.sin(a), z = Math.cos(a); lancet(k, x * 0.44, 1.35, z * 0.44, a, 0.17, 0.42, '#e8b86a'); lancet(k, x * 0.44, 0.62, z * 0.44, a, 0.13, 0.2, '#e8b86a'); }
    k.add(box(1, 0.1, 1), GOTH[2], [0, 2.9, 0]).add(cone(0.64, 1.5, 4), '#33303c', [0, 3.68, 0], [0, 0.785, 0]).add(box(0.03, 0.4, 0.03), GOLD, [0, 4.55, 0]).add(box(0.2, 0.03, 0.03), GOLD, [0, 4.62, 0]);
    const h = new Kit().add(lathe([[0.36, -0.36], [0.33, -0.3], [0.24, -0.12], [0.2, 0.1], [0.12, 0.22], [0, 0.25]], 16), BRASS).add(ring(0.345, 0.028, 24), '#e9b949', [0, -0.32, 0], [1.571, 0, 0]).add(ball(0.09, 1), SOOT, [0, -0.38, 0]).add(ring(0.07, 0.022, 12), SOOT, [0, 0.3, 0]).lit(ring(0.26, 0.012, 20), '#fff0b8', [0, -0.12, 0], [1.571, 0, 0]);
    return [{ root: h.mesh(), bob: true }, 2.44];
  },
  mortar(k) { // Purgatory Cannon
    k.add(cyl(0.66, 0.74, 0.86, 8), GOTH[0], [0, 0.72, 0]).add(cyl(0.78, 0.7, 0.16, 8), GOTH[2], [0, 1.2, 0]); around(4, (x, z, a) => { k.add(box(0.2, 0.75, 0.26), GOTH[1], [x * 0.76, 0.62, z * 0.76], [0, a, 0]).add(cone(0.15, 0.5, 4), '#33303c', [x * 0.78, 1.24, z * 0.78], [0, a + 0.785, 0]); }, 0.785); around(4, (x, z, a) => lancet(k, x * 0.68, 0.72, z * 0.68, a, 0.18, 0.36, '#ffb45a'));
    around(8, (x, z, a) => k.add(box(0.24, 0.18, 0.14), GOTH[1], [x * 0.7, 1.36, z * 0.7], [0, a, 0]), 0.39);
    const h = new Kit().add(lathe([[0, -0.52], [0.24, -0.46], [0.31, -0.26], [0.28, 0.1], [0.22, 0.62], [0.3, 0.7], [0.31, 0.82], [0.2, 0.84], [0.17, 0.5], [0, 0.45]], 18), BRASS, [0, 0.36, 0.12], [1.12, 0, 0]); for (const y of [-0.12, 0.2, 0.5]) h.add(ring(0.3 - y * 0.08, 0.03, 24), '#e9b949', [0, 0.36 + y * 0.436, 0.12 + y * 0.9], [1.12 - 1.571, 0, 0]); for (const y of [0.04, 0.34]) around(7, (x, z) => h.lit(box(0.03, 0.11, 0.02), '#ffe0a0', [x * (0.285 - y * 0.08), 0.36 + y * 0.436 + z * 0.9 * (0.285 - y * 0.08), 0.12 + y * 0.9 - z * 0.436 * (0.285 - y * 0.08)], [1.12, 0, 0]));
    for (const s of SIDES) h.add(box(0.1, 0.42, 0.75), SOOT, [s * 0.36, 0.2, 0]).add(cyl(0.1, 0.1, 0.12, 10), BRASS, [s * 0.4, 0.36, 0.12], [0, 0, 1.571]); h.lit(ball(0.12, 1), '#ffb050', [0, 0.72, 0.86], [0, 0, 0], [1, 1, 0.5]);
    return [{ root: h.mesh() }, 1.3];
  },
  volley(k) { // Pyre of Zealotry
    k.add(lathe([[0.5, 0.34], [0.44, 0.5], [0.2, 0.66], [0.16, 1], [0.3, 1.14]], 8), GOTH[0]); around(4, (x, z, a) => { pinnacle(k, x * 0.7, 0.3, z * 0.7, 0.18, 0.75, GOTH[1], '#33303c'); curl(k, [[x * 0.66, 0.92, z * 0.66, 0.035], [x * 0.5, 1.18, z * 0.5, 0.03], [x * 0.42, 1.24, z * 0.42, 0.03]], SOOT, 5); lancet(k, x * 0.79, 0.66, z * 0.79, a, 0.07, 0.22, '#fff0c8'); }, 0.785);
    k.add(lathe([[0.2, 1.08], [0.5, 1.22], [0.72, 1.5], [0.76, 1.62], [0.66, 1.6], [0.45, 1.36], [0, 1.3]], 16), SOOT).add(ring(0.74, 0.04, 30), BRASS, [0, 1.6, 0], [1.571, 0, 0]).lit(cyl(0.62, 0.62, 0.04, 18), '#ffe6b0', [0, 1.5, 0]); around(8, (x, z, a) => k.add(cone(0.04, 0.24, 5), BRASS, [x * 0.76, 1.74, z * 0.76], [z * 0.3, 0, -x * 0.3]));
    const h = new Kit(); flame3(h, 0, 0, 0, 1.45, ['#ffb45a', '#ffd08a', '#fff0cc']); around(4, (x, z) => flame3(h, x * 0.34, -0.05, z * 0.34, 0.7, ['#ffa040', '#ffc070', '#ffe4b0']));
    return [{ root: h.mesh(), spin: true }, 1.58];
  },
  toll(k) { // Tithe House
    k.add(box(1.1, 0.75, 1), '#8a8490', [0, 0.8, -0.1]); for (const x of SIDES) { for (const z of [-0.6, 0.4]) k.add(box(0.12, 0.8, 0.12), '#33262a', [x * 0.54, 0.82, z]); k.add(box(0.08, 0.95, 0.08), '#33262a', [x * 0.57, 0.8, -0.1], [0.75 * x, 0, 0]); }
    for (const s of SIDES) k.add(box(1.18, 0.09, 1.36), '#3a3444', [s * 0.33, 1.6, -0.1], [0, 0, -s * 0.98]); k.add(box(0.12, 0.12, 1.42), SOOT, [0, 2.1, -0.1]).add(cone(0.05, 0.5, 5), SOOT, [0, 2.36, 0.5]).add(cone(0.05, 0.5, 5), SOOT, [0, 2.36, -0.7]);
    k.add(box(0.72, 0.6, 0.96), '#8a8490', [0, 1.35, -0.1]).add(box(0.3, 0.5, 0.06), '#2c2024', [-0.24, 0.7, 0.42]); lancet(k, 0.24, 0.84, 0.41, 0, 0.2, 0.26, '#e8b86a'); lancet(k, 0, 1.42, 0.4, 0, 0.16, 0.2, '#e8b86a');
    k.add(box(0.4, 0.22, 0.28), '#4a3230', [0.42, 0.55, 0.66]).add(box(0.42, 0.06, 0.3), GOLD, [0.42, 0.63, 0.66]); around(5, (x, z) => k.add(cyl(0.05, 0.05, 0.03, 10), GOLD, [0.42 + x * 0.1, 0.69, 0.66 + z * 0.07], [x * 0.5, 0, 0]));
    const h = new Kit().add(cyl(0.28, 0.28, 0.07, 24), GOLD, [0, 0.25, 0], [1.571, 0, 0]).add(ring(0.28, 0.035, 26), '#8d6a34', [0, 0.25, 0]).add(box(0.05, 0.32, 0.1), '#fff0b8', [0, 0.25, 0]).add(box(0.2, 0.05, 0.1), '#fff0b8', [0, 0.31, 0]).add(cyl(0.03, 0.03, 0.3, 7), SOOT, [0, -0.08, 0]);
    return [{ root: h.mesh(), spin: true }, 2.35];
  },
  hurler(k) { // Carcass Catapult. The frame is built back to front so that the arm swings the right way.
    k.add(cyl(0.74, 0.82, 0.2, 12), '#4a382e', [0, 0.38, 0]); around(9, (x, z, a, i) => k.add(cap(0.07, 0.24, 6), i % 2 ? '#5e4634' : '#4a3628', [x * 0.76, 0.42, z * 0.76])); skull(k, [0.6, 0.62, 0.52], 0.6, 0.5); skull(k, [-0.57, 0.57, 0.45], 0.5, -0.6);
    const f = new Kit(); for (const s of SIDES) { f.add(box(0.13, 0.15, 1.6), '#5e4634', [s * 0.38, 0.12, 0]).add(cyl(0.05, 0.065, 1.25, 7), '#6d5038', [s * 0.38, 0.62, -0.16], [0.3, 0, 0]).add(cyl(0.05, 0.065, 1.2, 7), '#6d5038', [s * 0.38, 0.62, 0.22], [-0.3, 0, 0]).add(ring(0.24, 0.05, 16), RUST, [s * 0.5, 0.1, -0.5], [0, 1.571, 0]).add(ring(0.24, 0.05, 16), RUST, [s * 0.5, 0.1, 0.5], [0, 1.571, 0]); curl(f, [[s * 0.4, 1.12, 0, 0.07], [s * 0.6, 1.36, 0, 0.055], [s * 0.56, 1.7, 0, 0.005]], '#e8dcc0', 6); } f.add(cyl(0.075, 0.075, 1, 9), RUST, [0, 0.5, 0], [0, 0, 1.571]).add(cyl(0.06, 0.06, 0.9, 7), '#6d5038', [0, 1.16, 0], [0, 0, 1.571]).add(box(0.07, 0.17, 0.62), '#5e4634', [-0.38, 0.5, 0.02]).add(box(0.07, 0.17, 0.62), '#5e4634', [0.38, 0.5, 0.02]).add(ring(0.1, 0.04, 10), '#c8a878', [0, 0.5, 0], [0, 1.571, 0]);
    const A = new Kit().add(box(0.13, 1.25, 0.12), '#7a5a3c', [0, 0.58, 0]).add(ring(0.095, 0.03, 10), SOOT, [0, 0.85, 0], [1.571, 0, 0]).add(lathe([[0.1, -0.02], [0.26, 0.06], [0.33, 0.2], [0.28, 0.2], [0.18, 0.1], [0, 0.06]], 12), SOOT, [0, 1.24, -0.08], [-1.2, 0, 0]).add(boulder(0.25, 7, 2), '#6a4a3e', [0, 1.32, -0.24]); flame3(A, 0, 1.36, -0.36, 0.55, ['#ff6a1a', '#ff9a3a', '#ffe08a']); for (const s of SIDES) curl(A, [[s * 0.1, 1.3, -0.34, 0.03], [s * 0.26, 1.42, -0.42, 0.025], [s * 0.2, 1.55, -0.46, 0.004]], '#e8dcc0', 5);
    const arm = at(group(...new Kit().join(A, [0, 0, 0], 1, [1.95, 0, 0]).mesh().children), 0, 0.5, 0), root = group(f.mesh(), arm); root.rotation.y = Math.PI; return [{ root, arm }, 0.5];
  },
  brute(k) { // Frenzied Brute Cage
    k.add(cyl(0.8, 0.84, 0.16, 12), SOOT, [0, 0.36, 0]); around(10, (x, z, a, i) => { if (i > 8 || i < 1) curl(k, [[x * 0.82, 0.4, z * 0.82, 0.04], [x * 0.9, 0.8, z * 0.9, 0.038], [x * 1.12, 1.1, z * 1.12, 0.03]], RUST, 5); else k.add(cyl(0.038, 0.038, 1.95, 6), i % 2 ? RUST : SOOT, [x * 0.82, 1.38, z * 0.82]); if (i % 2) k.add(cone(0.05, 0.3, 5), SOOT, [x * 0.88, 2.44, z * 0.88], [z * 0.5, 0, -x * 0.5]); }, 0.314); k.add(ring(0.83, 0.055, 26), RUST, [0, 2.34, 0], [1.571, 0, 0]).add(ring(0.82, 0.04, 26, 4.9), SOOT, [0, 1.3, 0], [1.571, 0, -0.87]);
    for (const s of SIDES) { for (let i = 0; i < 5; i++) k.add(ring(0.055, 0.016, 8), SOOT, [s * 0.775, 2.24 - i * 0.1, 0.3], [0, i % 2 * 1.571, 0]); skull(k, [s * 0.71, 0.64, 0.516], 0.5, s * 0.94); }
    return [{ ...person({ ...P.ogre, skin: '#8a6a58', sleeve: '#8a6a58', legs: '#7d5f4e', cloth: '#4a2226', horns: BONE, plate: IRON, eyes: '#ff4a2a', mane: '#6a1f1a' }), scale: 0.98 }, 0.44];
  },
  drum(k) { // War-Drum Totem
    k.add(lathe([[0.5, 0.34], [0.62, 0.6], [0.7, 0.95], [0.68, 1.18]], 18), '#6a2620').add(cyl(0.66, 0.66, 0.06, 22), '#d8c39a', [0, 1.2, 0]).add(ring(0.69, 0.045, 30), SOOT, [0, 1.17, 0], [1.571, 0, 0]).add(ring(0.55, 0.035, 28), RUST, [0, 0.46, 0], [1.571, 0, 0]); around(9, (x, z, a) => k.add(cyl(0.015, 0.015, 0.72, 5), '#d8c39a', [x * 0.66, 0.82, z * 0.66], [z * 0.2, 0, -x * 0.2 + 0.25]));
    k.add(cyl(0.13, 0.17, 3.3, 8), '#5e4634', [0, 1.9, -0.86]); for (let i = 0; i < 3; i++) { skull(k, [0, 1.75 + i * 0.6, -0.74], 1.15 - i * 0.14); for (const s of SIDES) curl(k, [[s * 0.14, 1.85 + i * 0.6, -0.84, 0.06], [s * 0.42, 1.95 + i * 0.6, -0.84, 0.045], [s * 0.5, 2.25 + i * 0.6, -0.8, 0.005]], '#e8dcc0', 6); } k.add(drape([[0.3, 0], [0.26, 0.4], [0.2, 0.8]], 9, 0.1, 12, -0.8, 1.6), '#8a2420', [0, 0.72, -0.93], [0, 3.14, 0], [1, 1, 0.4]);
    return [{ ...person({ ...P.ogre, cloth: '#4a2226', hold: a => a.add(cyl(0.04, 0.045, 0.6, 8), WOOD, [0, -0.46, 0.25], [1.571, 0, 0]).add(ball(0.13), BONE, [0, -0.46, 0.55]) }), scale: 0.72 }, 1.23];
  },
  furnace(k) { // Slag-Iron Cauldron
    for (const s of SIDES) { k.add(box(0.16, 1.5, 0.2), RUST, [s * 0.8, 1.02, 0], [0, 0, s * 0.06]).add(box(0.2, 0.14, 1), SOOT, [s * 0.8, 0.36, 0]).add(cyl(0.12, 0.12, 0.2, 10), SOOT, [s * 0.76, 1.55, 0], [0, 0, 1.571]); curl(k, [[s * 0.78, 1.72, 0, 0.09], [s * 0.96, 2, 0, 0.07], [s * 0.82, 2.4, 0, 0.006]], '#e8dcc0', 6); }
    around(7, (x, z, a, i) => k.add(boulder(0.15, i, 1), i % 2 ? '#3a3130' : '#4a3d3a', [x * 0.42, 0.36, z * 0.42])); flame3(k, 0, 0.42, 0, 0.8, ['#ff5a14', '#ff8a2a', '#ffd070']); k.lit(cyl(0.34, 0.34, 0.03, 12), '#ff7a2a', [0, 0.35, 0]);
    const c = new Kit().add(lathe([[0, -0.5], [0.4, -0.42], [0.6, -0.12], [0.6, 0.18], [0.54, 0.32], [0.62, 0.4], [0.56, 0.44], [0.48, 0.3]], 18), SOOT).lit(cyl(0.52, 0.52, 0.03, 18), '#ff8a2a', [0, 0.32, 0]).add(ring(0.61, 0.04, 28), RUST, [0, 0.05, 0], [1.571, 0, 0]); around(10, (x, z) => c.add(ball(0.04, 1), RUST, [x * 0.63, 0.05, z * 0.63])); for (const [x, z, r] of [[0.16, 0.1, 0.12], [-0.2, 0.05, 0.09], [0.02, -0.24, 0.1], [-0.05, 0.3, 0.07]]) c.lit(ball(r, 1), '#ffd070', [x, 0.33, z], [0, 0, 0], [1, 0.6, 1]);
    c.add(lathe([[0.16, 0], [0.2, 0.26], [0.16, 0.26], [0.12, 0]], 10), SOOT, [0, 0.3, 0.5], [1.1, 0, 0]); c.lit(loft([[0, 0.34, 0.5, 0.1, 0.05], [0, 0.4, 0.78, 0.09, 0.04], [0, 0.22, 0.92, 0.06, 0.04], [0, -0.05, 0.95, 0.03, 0.03]], 6, 2), '#ffa03a'); for (const s of SIDES) c.lit(ball(0.075, 1), '#ffcf5a', [s * 0.24, 0.02, 0.54], [0, 0, s * 0.5], [1.3, 0.7, 0.6]);
    const h = new Kit().join(c, [0, 0, 0], 1, [0.2, 0, 0]); return [{ root: h.mesh() }, 1.5];
  },
  tar(k) { // Meat-Hook Ballista
    k.add(cyl(0.6, 0.72, 0.5, 10), '#4a382e', [0, 0.52, 0]).add(ring(0.66, 0.04, 26), RUST, [0, 0.62, 0], [1.571, 0, 0]).add(cyl(0.3, 0.36, 0.22, 10), SOOT, [0, 0.86, 0]); for (const s of SIDES) k.add(cyl(0.05, 0.06, 1.5, 7), '#5e4634', [s * 0.62, 0.98, -0.66]); k.add(cyl(0.045, 0.045, 1.4, 7), '#5e4634', [0, 1.7, -0.66], [0, 0, 1.571]);
    for (const x of [-0.36, 0.02, 0.38]) { k.add(cyl(0.012, 0.012, 0.3, 4), SOOT, [x, 1.54, -0.66]); curl(k, [[x, 1.4, -0.66, 0.025], [x, 1.24, -0.66, 0.022], [x + 0.09, 1.2, -0.66, 0.018], [x + 0.11, 1.32, -0.66, 0.004]], IRON, 5); } k.add(cap(0.11, 0.3, 8), '#a84438', [0.02, 1.1, -0.66]).add(ball(0.05, 1), '#efe6cf', [0.02, 0.88, -0.66]);
    const h = new Kit().add(box(0.24, 0.2, 1.5), '#5e4634', [0, 0.14, 0.1]).add(box(0.3, 0.07, 0.24), RUST, [0, 0.2, 0.6]).add(box(0.3, 0.07, 0.24), RUST, [0, 0.2, -0.3]).add(cyl(0.2, 0.2, 0.34, 12), SOOT, [0, 0.34, -0.42], [0, 0, 1.571]); for (let i = 0; i < 5; i++) h.add(ring(0.2, 0.035, 14), IRON, [-0.12 + i * 0.06, 0.34, -0.42], [0, 1.571, 0]).add(ring(0.045, 0.014, 8), IRON, [0, 0.32, -0.16 + i * 0.09], [0, i % 2 * 1.571, 0]);
    h.add(cyl(0.035, 0.035, 1.3, 7), IRON, [0, 0.3, 0.72], [1.571, 0, 0]).add(cone(0.1, 0.34, 4), STEEL, [0, 0.3, 1.5], [1.571, 0, 0]); for (const s of SIDES) { curl(h, [[s * 0.03, 0.3, 1.42, 0.035], [s * 0.2, 0.3, 1.3, 0.035], [s * 0.26, 0.3, 1.1, 0.004]], STEEL, 5); curl(h, [[s * 0.12, 0.2, 0.62, 0.08], [s * 0.55, 0.24, 0.66, 0.07], [s * 0.95, 0.28, 0.36, 0.05], [s * 1.02, 0.3, 0.16, 0.02]], RUST, 7); h.add(cyl(0.012, 0.012, 1.12, 4), '#d8c39a', [s * 0.51, 0.3, -0.08], [1.571, 0, -s * 1.12]); h.add(cone(0.05, 0.22, 5), '#e8dcc0', [s * 0.6, 0.38, 0.62]); }
    skull(h, [0, 0.42, 0.62], 0.62, 0); return [{ root: h.mesh() }, 1];
  },
  shaman(k) { // Bone-Storm Shaman
    k.add(lathe([[0.68, 0.32], [0.6, 0.6], [0.62, 0.72], [0, 0.73]], 12), '#4a4242'); course(k, 0.64, 0.32, 0.36, 7, ['#5a5250', '#4a4242', '#686060']); around(4, (x, z, a, i) => { curl(k, [[x * 0.86, 0.3, z * 0.86, 0.12], [x * 1.05, 0.95, z * 1.05, 0.09], [x * 0.98, 1.5 + i % 2 * 0.2, z * 0.98, 0.055], [x * 0.74, 1.9 + i % 2 * 0.2, z * 0.74, 0.006]], '#d8ccb0', 7); k.lit(gem(0.08), '#8fe6ff', [x * 0.7, 1.98 + i % 2 * 0.2, z * 0.7], [0, 0, 0], [1, 1.6, 1]); }, 0.785);
    return [{ ...person({ ...P.ogre, skin: '#5f7a78', sleeve: '#5f7a78', legs: '#52706c', cloth: '#3c2c50', cape: '#4a2a26', beard: '#d8d4c8', horns: BONE, eyes: '#8fe6ff', hold: staff('#8fe6ff') }), scale: 0.95 }, 0.72];
  },
  wisp(k) { // Soul-Siphon Obelisk
    k.add(lathe([[0.56, 0.36], [0.44, 0.5], [0.46, 0.6], [0.2, 0.56], [0, 0.5]], 6), '#332c40').lit(cyl(0.24, 0.24, 0.03, 12), '#58e87a', [0, 0.6, 0]); around(4, (x, z, a) => { curl(k, [[x * 0.6, 0.35, z * 0.6, 0.11], [x * 0.82, 0.8, z * 0.82, 0.08], [x * 0.7, 1.25, z * 0.7, 0.05], [x * 0.5, 1.5, z * 0.5, 0.006]], '#2a2433', 6); for (let i = 0; i < 4; i++) k.add(ring(0.045, 0.014, 8), SOOT, [x * (0.62 - i * 0.1), 1.36 - i * 0.03, z * (0.62 - i * 0.1)], [i % 2 * 1.571, a, 0]); }, 0.785);
    const h = new Kit().add(loft([[0, -0.75, 0, 0.01, 0.01], [0, -0.45, 0, 0.24, 0.24], [0, 0.6, 0, 0.17, 0.17], [0, 0.92, 0, 0.005, 0.005]], 4, 1), '#241e2e', [0, 0, 0], [0, 0.785, 0]); for (const s of [0, 1, 2, 3]) { const a = s * 1.571, x = Math.sin(a), z = Math.cos(a); for (const [y, u, r] of [[-0.25, 0, 0.6], [-0.05, 0, -0.6], [0.15, 0, 0.6], [0.35, 0, -0.6]]) h.lit(box(0.13, 0.03, 0.03), '#6aff8a', [x * (0.175 - y * 0.04), y, z * (0.175 - y * 0.04)], [0, a, r]); }
    h.lit(ball(0.085, 1), '#d0ffd8', [0, 0.55, 0.15]).lit(ring(0.42, 0.016, 26), '#58e87a', [0, 0, 0], [1.35, 0, 0]).lit(ring(0.34, 0.012, 24), '#58e87a', [0, 0.3, 0], [1.8, 0.2, 0]); around(3, (x, z, a) => h.add(gem(0.07), '#332c40', [x * 0.44, -0.1 + a * 0.06, z * 0.44], [a, a, 0], [0.8, 1.8, 0.8]));
    return [{ root: h.mesh(), bob: true }, 1.72];
  },
  bone(k) { // Lich's Phylactery Spire
    k.add(cyl(0.2, 0.3, 1.5, 7), '#2a2433', [0, 1, 0]); for (let i = 0; i < 7; i++) k.add(ball(0.2 - i * 0.008, 1), '#d8ccb0', [0, 0.45 + i * 0.2, 0], [0, i, 0], [1.25, 0.52, 1.1]); around(6, (x, z, a, i) => curl(k, [[x * 0.18, 0.5 + i % 2 * 0.5, z * 0.18, 0.05], [x * 0.56, 0.7 + i % 2 * 0.5, z * 0.56, 0.05], [x * 0.6, 1.15 + i % 2 * 0.5, z * 0.6, 0.035], [x * 0.36, 1.5 + i % 2 * 0.42, z * 0.36, 0.005]], '#d8ccb0', 6));
    around(5, (x, z, a, i) => skull(k, [x * 0.58, 0.485, z * 0.58], 0.62, a, '#6aff8a'), 0.3); k.add(cyl(0.44, 0.24, 0.12, 7), '#332c40', [0, 1.78, 0]);
    const h = new Kit(); h.lit(gem(0.17), '#6aff8a', [0, 0.24, 0.02], [0, 0, 0], [0.85, 1.5, 0.85]).lit(gem(0.08), '#e6ffe8', [0, 0.24, 0.1]); for (const s of SIDES) for (let i = 0; i < 3; i++) curl(h, [[s * 0.04, 0.06 + i * 0.15, -0.2, 0.026], [s * 0.3, 0.1 + i * 0.15, -0.04, 0.026], [s * 0.26, 0.08 + i * 0.15, 0.2, 0.02], [s * 0.08, 0.05 + i * 0.15, 0.27, 0.005]], '#d8ccb0', 5); h.add(cyl(0.035, 0.045, 0.6, 6), '#d8ccb0', [0, 0.25, -0.22]).add(cyl(0.05, 0.04, 0.34, 6), '#d8ccb0', [0, 0.6, -0.1], [0.62, 0, 0]);
    skull(h, [0, 0.82, 0], 1.25, 0, '#6aff8a'); around(6, (x, z) => h.add(cone(0.035, 0.28, 4), '#8d6a34', [x * 0.18, 1.12, z * 0.18 - 0.02], [z * 0.25, 0, -x * 0.25])); h.add(ring(0.185, 0.03, 18), '#8d6a34', [0, 1.02, -0.02], [1.571, 0, 0]); h.add(drape([[0.42, 0], [0.32, 0.4], [0.16, 0.62]], 11, 0.12, 18, 1.9, 2.5), '#3a2454', [0, 0.1, 0]);
    return [{ root: h.mesh(), bob: true }, 1.86];
  },
  hex(k) { // Eldritch Gaze Tower
    around(5, (x, z, a) => curl(k, [[x * 0.92, 0.32, z * 0.92, 0.02], [x * 0.6, 0.36, z * 0.6, 0.1], [x * 0.24, 0.7, z * 0.24, 0.13], [z * 0.2, 1.25, -x * 0.2, 0.11], [-x * 0.16, 1.75, -z * 0.16, 0.1]], a > 3 ? '#4a2f52' : '#3a2744', 7)); k.add(lathe([[0.3, 0.3], [0.2, 0.8], [0.18, 1.4], [0.34, 1.82]], 8), '#33243e'); around(4, (x, z, a, i) => k.lit(ball(0.055, 1), '#ff5ad0', [x * 0.3, 0.7 + i * 0.26, z * 0.3], [0, 0, 0], [1, 0.6, 1]), 0.5);
    const h = new Kit(KIND.scale), c = new Clay('#4a2f52', 0.05).blob([0, 0, -0.06], [0.53, 0.52, 0.48]).cut([0, 0, 0.42], [0.42, 0.34, 0.4], { k: 0.03, c: '#7a2f52' }); c.both(s => c.limb([[s * 0.2, 0.42, 0.1, 0.09], [s * 0.4, 0.66, 0, 0.07], [s * 0.44, 0.95, 0.08, 0.012]], { c: '#231a2c', k: 0.03 }).limb([[s * 0.4, 0, 0, 0.1], [s * 0.62, 0.05, -0.1, 0.06], [s * 0.78, 0.3, -0.12, 0.008]], { k: 0.04 })); h.form(c.geo(bulk(0.03)), KIND.scale);
    const e = new Kit(KIND.eye), cap2 = (r, z, col, sx = 1) => e.add(new THREE.SphereGeometry(r, few(16), few(9), 0, 6.283, 0, 1.571), col, [0, 0, z], [1.571, 0, 0], [sx, 0.5, 1]); cap2(0.41, 0.06, '#efe2d4'); cap2(0.25, 0.17, '#5a0f4a'); cap2(0.21, 0.195, '#e02a9a'); cap2(0.13, 0.225, '#ff9ae0'); cap2(0.15, 0.235, '#12060f', 0.36); cap2(0.05, 0.28, '#fffefc'); around(8, (x, z, a) => curl(e, [[x * 0.4, z * 0.33, 0.1, 0.012], [x * 0.33, z * 0.3, 0.17, 0.01], [x * 0.27, z * 0.23, 0.2, 0.003]], '#c23a5a', 4), 0.2); e.kind = KIND.scale; e.add(new THREE.SphereGeometry(0.5, few(16), few(7), 0, 6.283, 0, 1), '#3a2246', [0, 0, 0.02], [0.24, 0, 0], [1, 1, 0.8]); h.join(e, [0, 0, 0.1]);
    around(7, (x, z, a) => { if (Math.abs(z) > 0.3) h.add(cone(0.035, 0.18, 5), '#efe2d4', [x * 0.38, z * (z > 0 ? 0.4 : 0.36), z > 0 ? 0.4 : 0.36], [0.5 * z, 0, 0]); }); return [{ root: new Kit().join(h, [0, 0, 0], 1, [-0.42, 0, 0]).mesh(), bob: true }, 2.2]; // looks up, so that it can be seen from above
  },
  reaper(k) { // Grasping Graveyard
    k.add(boulder(0.72, 9, 2), '#3d3442', [0, 0.18, 0], [0, 0, 0], [1.1, 0.38, 1.1]); for (const [x, z, a, h, s] of [[-0.6, -0.42, 0.3, 0.62, 0.1], [0.56, -0.5, -0.35, 0.78, -0.12], [0.72, 0.28, -0.9, 0.5, 0.16], [-0.72, 0.3, 0.9, 0.46, -0.1]]) k.add(box(0.36, h, 0.12), '#5b5068', [x, 0.36 + h / 2, z], [0, a, s]).add(cyl(0.18, 0.18, 0.12, 14), '#5b5068', [x - Math.sin(s) * h * 0.5, 0.36 + h, z], [1.571, 0, -a]).lit(box(0.03, 0.2, 0.02), '#6aff8a', [x + Math.sin(a) * 0.07, 0.4 + h * 0.65, z + Math.cos(a) * 0.07], [0, a, s]).lit(box(0.12, 0.03, 0.02), '#6aff8a', [x + Math.sin(a) * 0.07, 0.45 + h * 0.65, z + Math.cos(a) * 0.07], [0, a, s]);
    curl(k, [[-0.1, 0.3, -0.7, 0.1], [-0.05, 1.1, -0.74, 0.07], [0.2, 1.7, -0.7, 0.045], [0.16, 2.2, -0.66, 0.006]], '#2a2433', 6); curl(k, [[-0.04, 1.2, -0.74, 0.05], [-0.36, 1.6, -0.7, 0.032], [-0.42, 1.95, -0.6, 0.004]], '#2a2433', 5);
    const hand = (q, s) => { q.add(cyl(0.05, 0.065, 0.62, 6), '#d8ccb0', [0.045, -0.12, 0]).add(cyl(0.045, 0.055, 0.62, 6), '#d8ccb0', [-0.055, -0.12, 0]).add(ball(0.13, 1), '#d8ccb0', [0, 0.24, 0], [0, 0, 0], [1.25, 0.9, 0.6]); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.085; curl(q, [[x, 0.28, 0, 0.036], [x * 1.7, 0.54, 0.02, 0.034], [x * 2, 0.7, 0.16, 0.028], [x * 1.7, 0.66, 0.32, 0.005]], '#efe2c8', 5); } curl(q, [[s * 0.12, 0.2, 0, 0.036], [s * 0.3, 0.34, 0.08, 0.032], [s * 0.28, 0.46, 0.22, 0.005]], '#efe2c8', 5); return q; };
    for (const [x, z, a, s] of [[0.4, 0.62, 0.6, 0.55], [-0.36, 0.68, -0.4, 0.62], [0.02, -0.2, 2.6, 0.5]]) k.join(hand(new Kit(), 1), [x, 0.42, z], s, [0.3, a, 0]); const h = hand(new Kit(), 1).lit(ball(0.08, 1), '#6aff8a', [0, 0.46, 0.14]); return [{ root: group(h.mesh()), scale: 1.45, bob: true }, 0.7];
  },
  banshee(k) { // Wailing Soul Furnace
    wall(k, 0.66, 0.5, 0.34, 3, 0.28, 7, GRIM); for (const s of SIDES) k.add(lathe([[0.15, 0.4], [0.12, 1.7], [0.18, 1.84], [0.17, 1.98], [0.1, 1.96]], 7), '#332c40', [s * 0.5, 0, -0.52]).lit(cyl(0.1, 0.1, 0.03, 8), '#c06aff', [s * 0.5, 1.96, -0.52]); lancet(k, 0, 0.6, 0.66, 0, 0.26, 0.26, '#b050ff');
    const h = new Kit(KIND.stone), c = new Clay('#5a4a6a', 0.04).blob([0, 0.42, -0.06], [0.46, 0.48, 0.42]).blob([0, 0.12, 0.16], [0.36, 0.24, 0.26]); c.both(s => c.limb([[s * 0.04, 0.6, 0.36, 0.06], [s * 0.2, 0.72, 0.34, 0.075], [s * 0.4, 0.76, 0.14, 0.05]], { k: 0.03 }).blob([s * 0.27, 0.36, 0.24], [0.11, 0.09, 0.1]).cut([s * 0.18, 0.54, 0.38], [0.115, 0.075, 0.13], { k: 0.02, c: '#1c1024', rot: [0, 0, s * 0.35] }).limb([[s * 0.32, 0.76, -0.04, 0.12], [s * 0.56, 0.96, -0.06, 0.09], [s * 0.66, 1.24, 0.02, 0.05], [s * 0.56, 1.5, 0.12, 0.012]], { c: '#231a2c', k: 0.02 })); c.cut([0, 0.12, 0.42], [0.26, 0.2, 0.28], { k: 0.02, c: '#1c1024' }); h.form(c.geo(bulk(0.03)), KIND.stone);
    h.lit(ball(0.2, 1), '#8a2ae0', [0, 0.1, 0.24], [0, 0, 0], [1.15, 0.8, 0.5]); flame3(h, 0, 0.02, 0.32, 0.5, ['#a040ff', '#c880ff', '#f6e0ff']); for (let i = -2; i <= 2; i++) h.add(cone(0.036, 0.15, 5), '#d8ccb0', [i * 0.09, 0.27 - i * i * 0.012, 0.42 - i * i * 0.02], [3.14, 0, 0]).add(cone(0.034, 0.13, 5), '#d8ccb0', [i * 0.085, -0.05 + i * i * 0.012, 0.42 - i * i * 0.02]); for (const s of SIDES) h.lit(ball(0.062, 1), '#e0a0ff', [s * 0.18, 0.54, 0.33], [0, 0, s * 0.35], [1.4, 0.75, 0.6]); flame3(h, 0, 0.86, -0.08, 0.75, ['#8a2ae0', '#b860ff', '#ecc8ff']);
    return [{ root: h.mesh() }, 1.29];
  },
  headsman(k) {
    k.add(cyl(0.6, 0.68, 0.16, 6), '#54495f', [0, 0.46, 0]).add(cyl(0.2, 0.23, 0.42, 12), '#5a3d3a', [-0.55, 0.62, 0.5]).add(cyl(0.18, 0.18, 0.03, 12), '#a8344a', [-0.55, 0.84, 0.5]);
    for (const s of SIDES) k.add(box(0.12, 2.25, 0.12), '#2d2538', [s * 0.62, 1.125, -0.62]).add(cone(0.1, 0.3, 4), '#2d2538', [s * 0.62, 2.38, -0.62]); k.add(box(1.4, 0.1, 0.1), '#2d2538', [0, 2.05, -0.62]); for (const x of [-0.3, 0.3]) { for (let i = 0; i < 4; i++) k.add(ring(0.04, 0.012, 10), IRON, [x, 1.96 - i * 0.08, -0.62], [0, i % 2 * 1.571, 0]); k.add(ring(0.1, 0.025, 14), IRON, [x, 1.58, -0.62]); }
    return [{ ...person({ ...P.veil, wide: 1.25, skin: '#8f2f42', cloth: '#2a2233', hood: '#4a1f2c', horns: '#1f1826', plate: '#3d3a46', cape: null, hold: axe }), scale: 1.15 }, 0.54];
  },
  vial(k) { // Acid Flask Sling: a masked alchemist before a rack of flasks
    k.add(cyl(0.6, 0.66, 0.3, 14), TILE[0], [0, 0.49, 0]).add(ring(0.62, 0.035, 26), COPPER, [0, 0.63, 0], [1.571, 0, 0]); for (const s of SIDES) k.add(box(0.07, 1.75, 0.08), '#5e4430', [s * 0.56, 1.2, -0.56]).add(ball(0.06, 1), COPPER, [s * 0.56, 2.11, -0.56]);
    for (const [i, y] of [1.05, 1.5, 1.95].entries()) { k.add(box(1.24, 0.05, 0.22), '#6b4a2f', [0, y, -0.56]); for (let j = 0; j < 4; j++) flask(k, [-0.4 + j * 0.27, y + 0.025, -0.56], 0.85 + (i + j) % 2 * 0.2, [ACID, '#ffb03a', '#5ff0c0', '#c86aff', ACID][(i * 2 + j) % 5]); }
    return [mask(person({ ...P.mage, hair: null, hood: '#1f4644', hold: vialInHand(ACID) }), { hat: '#2f3a38' }), 0.64];
  },
  censer(k) { // Plague Censer
    around(3, (x, z, a) => { curl(k, [[x * 0.62, 0.32, z * 0.62, 0.075], [x * 0.78, 1.1, z * 0.78, 0.06], [x * 0.6, 2, z * 0.6, 0.05], [0, 2.5, 0, 0.045]], VERD, 7); k.add(ball(0.09, 1), COPPER, [x * 0.77, 1.1, z * 0.77]); }); k.add(ring(0.755, 0.03, 26), COPPER, [0, 1.1, 0], [1.571, 0, 0]).add(ball(0.12, 1), COPPER, [0, 2.52, 0]).add(cone(0.06, 0.36, 7), COPPER, [0, 2.76, 0]); for (let i = 0; i < 5; i++) k.add(ring(0.055, 0.016, 8), IRON, [0, 2.38 - i * 0.085, 0], [0, i % 2 * 1.571, 0]);
    k.add(lathe([[0.3, 0.34], [0.34, 0.5], [0.24, 0.56], [0, 0.56]], 12), SOOT).lit(cyl(0.22, 0.22, 0.03, 12), '#9fe03a', [0, 0.565, 0]);
    const h = new Kit().add(lathe([[0, -0.42], [0.16, -0.4], [0.34, -0.2], [0.4, 0.02], [0.41, 0.07], [0.36, 0.07], [0, 0.05]], 16), COPPER).lit(lathe([[0.34, 0.05], [0.33, 0.16], [0.28, 0.27]], 14), ACID).add(lathe([[0.4, 0.22], [0.36, 0.32], [0.24, 0.46], [0.1, 0.54], [0.07, 0.62], [0, 0.63]], 16), COPPER).add(ring(0.4, 0.035, 26), VERD, [0, 0.04, 0], [1.571, 0, 0]).add(ring(0.4, 0.03, 26), VERD, [0, 0.23, 0], [1.571, 0, 0]).add(ring(0.07, 0.02, 12), IRON, [0, 0.68, 0]);
    around(8, (x, z) => h.add(cyl(0.022, 0.022, 0.24, 6), COPPER, [x * 0.375, 0.13, z * 0.375])); around(5, (x, z, a) => h.lit(ball(0.05, 1), '#dfff8a', [x * 0.3, 0.38, z * 0.3], [0, 0, 0], [1, 1.4, 1])); return [{ root: h.mesh(), bob: true }, 1.32];
  },
  needler(k) { // Quicksilver Needler: a syringe the size of a cannon
    k.add(lathe([[0.5, 0.34], [0.34, 0.5], [0.28, 0.8], [0.36, 1], [0.4, 1.06], [0, 1.07]], 14), TILE[0]).add(ring(0.38, 0.04, 22), COPPER, [0, 1.02, 0], [1.571, 0, 0]); for (const s of SIDES) k.add(lathe([[0.15, 0.34], [0.17, 0.5], [0.17, 0.9], [0.08, 1], [0, 1.01]], 12), COPPER, [s * 0.52, 0, -0.34]).lit(cyl(0.176, 0.176, 0.2, 12), '#dfe9f0', [s * 0.52, 0.68, -0.34]).add(cyl(0.03, 0.03, 0.2, 7), VERD, [s * 0.52, 1.02, -0.34]);
    const h = new Kit().add(box(0.26, 0.2, 0.7), '#5e4430', [0, 0.1, -0.1]).lit(cyl(0.155, 0.155, 0.78, 16), '#d8e6ee', [0, 0.34, 0.08], [1.571, 0, 0]); for (const z of [-0.34, -0.08, 0.2, 0.48]) h.add(ring(0.165, 0.03, 20), COPPER, [0, 0.34, z]); around(4, (x, z) => h.add(cyl(0.018, 0.018, 0.84, 6), COPPER, [x * 0.175, 0.34 + z * 0.175, 0.08], [1.571, 0, 0]), 0.785);
    h.add(lathe([[0.17, 0], [0.14, 0.08], [0.05, 0.16], [0.04, 0.26]], 12), COPPER, [0, 0.34, 0.47], [1.571, 0, 0]).add(cone(0.034, 0.62, 8), '#dfe5e8', [0, 0.34, 0.98], [1.571, 0, 0]).add(cyl(0.035, 0.035, 0.42, 8), '#c9ced2', [0, 0.34, -0.5], [1.571, 0, 0]).add(cyl(0.16, 0.16, 0.05, 14), COPPER, [0, 0.34, -0.7], [1.571, 0, 0]);
    for (const s of SIDES) { h.add(cyl(0.075, 0.075, 0.12, 12), VERD, [s * 0.21, 0.34, 0.08], [0, 0, 1.571]).add(cone(0.02, 0.36, 6), '#dfe5e8', [s * 0.09, 0.27, 0.72], [1.571, 0, 0]); curl(h, [[s * 0.1, 0.3, -0.34, 0.03], [s * 0.36, 0.2, -0.4, 0.03], [s * 0.34, 0, -0.3, 0.03]], VERD, 6); } gear(h, [0.27, 0.34, 0.08], 0.13, BRASS, 1.571, 8); return [{ root: h.mesh() }, 1.05];
  },
  vat(k) { // Homunculus Vat
    k.add(lathe([[0.56, 0.34], [0.62, 0.42], [0.58, 0.5], [0, 0.5]], 16), COPPER).lit(lathe([[0.52, 0.48], [0.54, 0.7], [0.54, 1.02], [0.52, 1.16], [0, 1.17]], 16), '#86d83a').add(ring(0.55, 0.05, 26), COPPER, [0, 1.17, 0], [1.571, 0, 0]).add(ring(0.55, 0.035, 26), VERD, [0, 0.76, 0], [1.571, 0, 0]); around(6, (x, z, a) => k.add(box(0.07, 0.72, 0.05), COPPER, [x * 0.555, 0.83, z * 0.555], [0, a, 0]));
    for (const s of SIDES) { k.add(cyl(0.13, 0.13, 0.9, 12), VERD, [s * 0.62, 0.78, -0.42]).add(ball(0.13, 1), COPPER, [s * 0.62, 1.24, -0.42]); curl(k, [[s * 0.62, 1.2, -0.42, 0.045], [s * 0.6, 1.6, -0.46, 0.045], [s * 0.42, 1.55, -0.4, 0.045], [s * 0.36, 1.12, -0.32, 0.045]], COPPER, 7); } around(5, (x, z, a, i) => k.lit(ball(0.05 + i % 2 * 0.03, 1), '#d8ff7a', [x * 0.4, 1.18, z * 0.4]));
    const claws = new Kit(); for (let i = -1; i <= 1; i++) curl(claws, [[i * 0.03, -0.6, 0.03, 0.022], [i * 0.05, -0.7, 0.1, 0.018], [i * 0.055, -0.76, 0.22, 0.003]], '#e8dcc0', 5);
    const p = person({ skin: '#9fbf82', sleeve: '#9fbf82', cloth: '#5a6a4a', trim: '#b8683a', legs: '#7f9a66', boots: '#7f9a66', ears: true, face: 'goblin', mad: true, wide: 1.28, dome: 1.1, eyes: '#d8ff4a', bracer: '#b8683a', hold: q => q.join(claws, [0, 0.135, 0]) }); return [{ ...p, scale: 1.02 }, 0.42];
  },
  still(k) { // Galvanic Still
    k.add(lathe([[0.42, 0.34], [0.52, 0.5], [0.54, 0.78], [0.42, 1.04], [0.2, 1.22], [0.13, 1.42], [0.17, 1.5], [0, 1.52]], 18), COPPER).add(ring(0.535, 0.035, 28), VERD, [0, 0.66, 0], [1.571, 0, 0]).add(ring(0.43, 0.03, 24), VERD, [0, 1.03, 0], [1.571, 0, 0]); k.lit(cyl(0.15, 0.15, 0.03, 14), '#ffb04a', [0, 0.62, 0.53], [1.571, 0, 0]).add(ring(0.16, 0.03, 18), VERD, [0, 0.62, 0.535]); around(10, (x, z) => k.add(ball(0.028, 1), BRASS, [x * 0.55, 0.78, z * 0.55]));
    around(3, (x, z, a) => { k.add(cyl(0.035, 0.05, 1.55, 8), VERD, [x * 0.72, 1.08, z * 0.72]); for (let i = 0; i < 6; i++) k.add(ring(0.07, 0.017, 12), COPPER, [x * 0.72, 1.2 + i * 0.075, z * 0.72], [1.571, 0, 0]); k.add(ball(0.12, 2), COPPER, [x * 0.72, 1.92, z * 0.72]).lit(ball(0.05, 1), '#a8fff0', [x * 0.72, 2.07, z * 0.72]); }, 1.047);
    const h = new Kit().add(cyl(0.05, 0.07, 0.5, 9), VERD, [0, 0.1, 0]); for (const [y, q] of [[0.05, 0.2], [0.16, 0.17], [0.27, 0.14]]) h.add(ring(q, 0.03, 20), COPPER, [0, y, 0], [1.571, 0, 0]).add(box(q * 2, 0.03, 0.03), COPPER, [0, y, 0]); h.add(ball(0.24, 2), COPPER, [0, 0.52, 0]).add(ring(0.25, 0.025, 24), VERD, [0, 0.52, 0], [1.571, 0, 0]).lit(gem(0.09), '#a8fff0', [0, 0.86, 0], [0, 0, 0], [0.8, 1.6, 0.8]); around(6, (x, z) => h.lit(ball(0.04, 1), '#7dffe0', [x * 0.215, 0.62, z * 0.215]));
    return [{ root: h.mesh(), spin: true }, 1.5];
  },
  crucible(k) { // Philosopher's Crucible: a glass egg in copper claws
    k.add(cyl(0.6, 0.7, 0.28, 14), TILE[0], [0, 0.48, 0]).add(cyl(0.5, 0.56, 0.2, 14), SOOT, [0, 0.7, 0]); around(6, (x, z, a) => k.lit(box(0.13, 0.1, 0.03), '#ff9a3a', [x * 0.535, 0.7, z * 0.535], [0, a, 0])); for (const s of SIDES) { k.add(box(0.14, 1.1, 0.3), '#5e4430', [s * 0.66, 1.05, 0]).add(cyl(0.14, 0.14, 0.18, 14), COPPER, [s * 0.64, 1.56, 0], [0, 0, 1.571]).add(box(0.2, 0.12, 0.42), VERD, [s * 0.66, 0.5, 0]); gear(k, [s * 0.76, 1.56, 0], 0.17, BRASS, 1.571, 9); }
    const e = new Kit().lit(lathe([[0, -0.52], [0.28, -0.44], [0.45, -0.16], [0.46, 0.08], [0.36, 0.36], [0.2, 0.56]], 18), '#ff8a4a').lit(lathe([[0.47, -0.2], [0.485, 0], [0.45, 0.16]], 18), ACID).add(lathe([[0.24, 0.5], [0.16, 0.66], [0.15, 0.86], [0.22, 0.96], [0.24, 1.02], [0.17, 1.02], [0.12, 0.84], [0, 0.8]], 14), COPPER).add(ring(0.49, 0.045, 28), COPPER, [0, -0.02, 0], [1.571, 0, 0]);
    around(6, (x, z) => curl(e, [[x * 0.1, -0.56, z * 0.1, 0.05], [x * 0.36, -0.42, z * 0.36, 0.045], [x * 0.51, -0.05, z * 0.51, 0.04], [x * 0.4, 0.36, z * 0.4, 0.03], [x * 0.2, 0.58, z * 0.2, 0.025]], VERD, 6)); for (const s of SIDES) e.add(cyl(0.07, 0.07, 0.2, 10), BRASS, [s * 0.56, -0.02, 0], [0, 0, 1.571]); return [{ root: new Kit().join(e, [0, 0, 0], 1, [0.95, 0, 0]).mesh() }, 1.58];
  },

  rivet(k) { // Rivet Gun
    wall(k, 0.6, 0.5, 0.4, 2, 0.3, 8, HALL); k.add(cyl(0.6, 0.58, 0.1, 8), HALL[2], [0, 1.04, 0], [0, 0.393, 0]).add(cyl(0.3, 0.36, 0.14, 12), BRASS, [0, 1.13, 0]); around(4, (x, z, a) => k.add(box(0.2, 0.2, 0.16), HALL[0], [x * 0.52, 1.17, z * 0.52], [0, a, 0]), 0.785); for (const s of SIDES) k.add(cyl(0.15, 0.15, 0.3, 12), '#7a4726', [s * 0.72, 0.4, 0.3]).add(ring(0.155, 0.015, 16), IRON, [s * 0.72, 0.46, 0.3], [1.571, 0, 0]).lit(cyl(0.12, 0.12, 0.02, 10), '#ff9a3a', [s * 0.72, 0.555, 0.3]);
    const h = new Kit().add(cyl(0.09, 0.12, 0.28, 10), SOOT, [0, 0.08, 0]).add(box(0.34, 0.3, 0.66), SOOT, [0, 0.34, -0.06]).add(box(0.38, 0.06, 0.7), BRASS, [0, 0.5, -0.06]).add(box(0.38, 0.06, 0.7), BRASS, [0, 0.2, -0.06]);
    for (const s of SIDES) { h.add(cyl(0.24, 0.24, 0.17, 18), IRON, [s * 0.27, 0.36, -0.1], [0, 0, 1.571]).add(ring(0.24, 0.03, 22), BRASS, [s * 0.35, 0.36, -0.1], [0, 1.571, 0]).add(cyl(0.07, 0.07, 0.06, 10), BRASS, [s * 0.37, 0.36, -0.1], [0, 0, 1.571]).add(cyl(0.065, 0.075, 0.78, 12), SOOT, [s * 0.09, 0.36, 0.62], [1.571, 0, 0]).add(lathe([[0.07, 0], [0.12, 0.06], [0.12, 0.16], [0.08, 0.17]], 12), BRASS, [s * 0.09, 0.36, 0.94], [1.571, 0, 0]).lit(cyl(0.055, 0.055, 0.02, 10), '#ff8a2a', [s * 0.09, 0.36, 1.095], [1.571, 0, 0]); around(6, (x, z) => h.lit(ball(0.024, 1), '#ffb04a', [s * 0.365, 0.36 + x * 0.15, -0.1 + z * 0.15])); for (let i = 0; i < 3; i++) h.add(ring(0.08, 0.02, 12), BRASS, [s * 0.09, 0.36, 0.42 + i * 0.17]); }
    h.add(box(0.05, 0.05, 0.36), '#5c4030', [0, 0.4, -0.5]).add(box(0.3, 0.05, 0.05), '#5c4030', [0, 0.4, -0.66]); return [{ root: h.mesh() }, 1.16];
  },
  hammer(k) { // Steam Hammer
    k.add(box(1, 0.2, 0.72), SOOT, [0, 0.48, 0]).lit(box(0.4, 0.05, 0.3), '#ffb04a', [0, 0.595, 0.08]); for (const s of SIDES) { k.add(box(0.24, 1.9, 0.34), HALL[0], [s * 0.6, 1.3, 0]).add(box(0.3, 0.3, 0.42), HALL[1], [s * 0.6, 0.52, 0]).add(box(0.29, 0.09, 0.4), BRASS, [s * 0.6, 1.1, 0]).add(box(0.29, 0.09, 0.4), BRASS, [s * 0.6, 1.9, 0]).add(cyl(0.03, 0.03, 1.5, 8), STEEL, [s * 0.42, 1.36, 0]); rune(k, MOLTEN, [s * 0.6, 1.5, 0.172], 0.27); }
    k.add(box(1.5, 0.26, 0.5), HALL[2], [0, 2.32, 0]).add(cyl(0.24, 0.24, 0.44, 16), BRASS, [0, 2.62, 0]).add(ball(0.24, 2), BRASS, [0, 2.84, 0], [0, 0, 0], [1, 0.5, 1]).add(ring(0.25, 0.03, 22), SOOT, [0, 2.56, 0], [1.571, 0, 0]); for (const s of SIDES) { curl(k, [[s * 0.2, 2.66, 0, 0.05], [s * 0.46, 2.72, 0, 0.05], [s * 0.52, 2.42, 0, 0.05]], BRASS, 7); k.add(cyl(0.07, 0.09, 0.44, 9), SOOT, [s * 0.34, 2.62, -0.14]); }
    const h = new Kit().add(cyl(0.085, 0.085, 1.05, 12), STEEL, [0, 0.72, 0]).add(box(0.74, 0.46, 0.6), IRON).add(box(0.8, 0.1, 0.66), BRASS, [0, 0.19, 0]).add(box(0.8, 0.12, 0.66), SOOT, [0, -0.22, 0]); for (const s of SIDES) { h.lit(box(0.08, 0.2, 0.02), MOLTEN, [s * 0.13, -0.01, 0.305], [0, 0, s * 0.5]).add(box(0.12, 0.16, 0.16), BRASS, [s * 0.42, 0, 0]); for (const z of SIDES) h.add(ball(0.035, 1), BRASS, [s * 0.3, 0.02, z * 0.31]); } h.lit(box(0.05, 0.26, 0.02), MOLTEN, [0, -0.01, 0.305]); return [{ root: at(h.mesh(), 0, 0, 0), still: true }, 1.18];
  },
  smith(k) { // Rune Smith at the anvil
    k.add(cyl(0.6, 0.66, 0.14, 8), HALL[2], [0, 0.46, 0], [0, 0.393, 0]); k.add(box(0.9, 1.35, 0.4), HALL[0], [0, 1.05, -0.62]).add(box(1.04, 0.16, 0.5), HALL[2], [0, 1.78, -0.62]).add(box(0.36, 0.7, 0.32), HALL[1], [0, 2.16, -0.64]).add(box(0.44, 0.1, 0.4), BRASS, [0, 2.54, -0.64]).add(cyl(0.3, 0.3, 0.1, 16), SOOT, [0, 1.12, -0.44], [1.571, 0, 0]).lit(cyl(0.24, 0.24, 0.03, 16), '#ff9a3a', [0, 1.12, -0.38], [1.571, 0, 0]).lit(box(0.24, 0.03, 0.2), '#ffcf6a', [0, 2.6, -0.64]);
    for (const s of SIDES) { k.add(cyl(0.05, 0.05, 1.05, 8), BRASS, [s * 0.52, 1, -0.5]); rune(k, '#7fd8ff', [s * 0.35, 1.5, -0.415], 0.18); }
    k.add(box(0.26, 0.34, 0.24), '#5c4030', [0, 0.68, 0.66]).add(box(0.22, 0.14, 0.18), SOOT, [0, 0.9, 0.66]).add(box(0.46, 0.13, 0.22), '#54575f', [0, 1.01, 0.66]).add(cone(0.085, 0.26, 8), '#54575f', [0.34, 1.02, 0.66], [0, 0, -1.571]).lit(box(0.28, 0.04, 0.08), '#ffb04a', [-0.02, 1.09, 0.66]);
    return [{ ...dwarf({ cloth: '#4a4038', sleeve: '#d6a27c', beard: '#d8d2c4', hair: '#d8d2c4', style: 'spiky', mane: 0.55, hold: maul(0.15, 0.85, '#6f7478', '#7fd8ff') }), scale: 0.98 }, 0.52];
  },
  pipe(k) { // Dragon Pipe
    wall(k, 0.56, 0.48, 0.4, 2, 0.24, 8, HALL); k.add(lathe([[0.4, 0.86], [0.46, 0.96], [0.42, 1.1], [0.2, 1.16], [0, 1.16]], 16), SOOT).add(cyl(0.24, 0.24, 1, 14), BRASS, [0, 0.92, -0.62]).add(ball(0.24, 2), BRASS, [0, 1.42, -0.62]).add(cyl(0.07, 0.09, 0.4, 9), SOOT, [0, 1.76, -0.62]); for (const y of [0.6, 0.95, 1.28]) k.add(ring(0.245, 0.028, 22), SOOT, [0, y, -0.62], [1.571, 0, 0]); k.lit(cyl(0.1, 0.1, 0.03, 12), '#ff8a2a', [0, 0.78, -0.86], [1.571, 0, 0]); around(4, (x, z, a) => k.lit(box(0.2, 0.1, 0.03), MOLTEN, [x * 0.675, 0.64, z * 0.675], [0, a, 0]), 0.785);
    const h = new Kit(KIND.metal), c = new Clay(BRASS, 0.04).limb([[0, 0.02, -0.34, 0.17], [0, 0.26, -0.2, 0.18], [0, 0.42, 0.08, 0.19], [0, 0.42, 0.3, 0.17]]).limb([[0, 0.5, 0.26, 0.17], [0, 0.48, 0.62, 0.115], [0, 0.47, 0.8, 0.1]]).limb([[0, 0.28, 0.26, 0.11], [0, 0.2, 0.56, 0.085], [0, 0.19, 0.76, 0.06]], { k: 0.025 }).cut([0, 0.33, 0.68], [0.15, 0.065, 0.32], { k: 0.02, c: '#3a1408' });
    c.both(s => c.limb([[s * 0.07, 0.62, 0.42, 0.04], [s * 0.14, 0.64, 0.26, 0.05], [s * 0.16, 0.58, 0.12, 0.04]], { k: 0.03 }).limb([[s * 0.13, 0.6, 0.08, 0.06], [s * 0.24, 0.78, -0.12, 0.045], [s * 0.26, 0.92, -0.34, 0.006]], { k: 0.02, c: '#8d6a34' }).cut([s * 0.045, 0.56, 0.84], [0.022, 0.018, 0.03], { k: 0.01, c: '#3a1408' })); c.rough = (x, y, z) => Math.sin(z * 42) * 0.006 * Math.max(0, 1 - Math.max(0, z - 0.1) * 6); h.form(c.geo(bulk(0.024), 1.1), KIND.metal);
    for (const s of SIDES) { h.lit(ball(0.036, 1), '#ffcf5a', [s * 0.145, 0.545, 0.4], [0, 0, 0], [0.7, 0.8, 1.5]); for (let i = 0; i < 4; i++) h.add(cone(0.02, 0.09, 5), '#efe6cf', [s * (0.1 - i * 0.008), 0.375, 0.5 + i * 0.09], [3.14, 0, 0]); } h.lit(ball(0.1, 1), '#ff8a2a', [0, 0.33, 0.45], [0, 0, 0], [0.9, 0.55, 1.6]); for (let i = 0; i < 5; i++) h.add(cone(0.045, 0.2 - i * 0.016, 4), SOOT, [0, 0.72 - Math.max(0, i - 1) * 0.085, 0.2 - i * 0.13], [-0.5 - i * 0.12, 0, 0], [0.6, 1, 1.2]); for (const s of SIDES) h.add(ring(0.2, 0.03, 20), SOOT, [0, 0.4, 0.02 + s * 0.02], [0.4, 0, 0]);
    return [{ root: h.mesh() }, 1.14];
  },
  bombard(k) { // Grand Bombard
    wall(k, 0.68, 0.62, 0.38, 2, 0.26, 8, HALL); k.add(cyl(0.76, 0.72, 0.12, 8), HALL[2], [0, 0.96, 0], [0, 0.393, 0]).add(ring(0.6, 0.05, 28), BRASS, [0, 1.03, 0], [1.571, 0, 0]); around(4, (x, z, a) => k.add(box(0.26, 0.86, 0.2), HALL[1], [x * 0.74, 0.7, z * 0.74], [0, a, 0]).add(box(0.3, 0.1, 0.24), BRASS, [x * 0.74, 1.15, z * 0.74], [0, a, 0]), 0.785); for (const [x, y, z] of [[0.62, 0.36, 0.62], [0.86, 0.32, 0.42], [0.74, 0.55, 0.52]]) k.add(ball(0.13, 2), SOOT, [x, y, z]);
    const h = new Kit(), b = new Kit().add(lathe([[0, -0.6], [0.1, -0.62], [0.12, -0.54], [0.3, -0.46], [0.38, -0.3], [0.37, 0.1], [0.31, 0.2], [0.29, 0.74], [0.36, 0.82], [0.38, 0.98], [0.33, 1.02], [0.23, 1.02], [0.21, 0.6], [0, 0.55]], 20), SOOT); for (const [y, q] of [[-0.3, 0.385], [0.08, 0.375], [0.46, 0.305], [0.9, 0.375]]) b.add(ring(q, 0.04, 26), BRASS, [0, y, 0], [1.571, 0, 0]); around(8, (x, z, a) => b.lit(box(0.035, 0.14, 0.02), MOLTEN, [x * 0.375, -0.1, z * 0.375], [0, a, 0])); b.lit(cyl(0.2, 0.2, 0.02, 14), '#ff8a2a', [0, 0.62, 0]); h.join(b, [0, 0.42, 0.02], 1, [0.98, 0, 0]);
    for (const s of SIDES) { h.add(box(0.13, 0.62, 0.86), '#5c4030', [s * 0.45, 0.22, -0.04]).add(box(0.15, 0.08, 0.9), BRASS, [s * 0.45, 0.5, -0.04]).add(cyl(0.13, 0.13, 0.16, 12), BRASS, [s * 0.47, 0.42, 0.02], [0, 0, 1.571]); for (const z of [-0.36, 0.3]) h.add(cyl(0.16, 0.16, 0.1, 14), IRON, [s * 0.54, 0.02, z], [0, 0, 1.571]).add(cyl(0.05, 0.05, 0.13, 8), BRASS, [s * 0.55, 0.02, z], [0, 0, 1.571]); } return [{ root: h.mesh() }, 1.16];
  },
  breaker(k) { // Ironbreaker before the hall door
    k.add(box(1.5, 0.3, 0.42), HALL[2], [0, 2.05, -0.64]).add(cone(0.62, 0.5, 4), HALL[0], [0, 2.44, -0.64], [0, 0.785, 0], [1.4, 1, 0.42]).add(box(0.8, 1.55, 0.12), SOOT, [0, 1.15, -0.68]); for (const s of SIDES) k.add(box(0.34, 1.6, 0.4), HALL[0], [s * 0.58, 1.12, -0.64]).add(box(0.4, 0.14, 0.46), BRASS, [s * 0.58, 0.62, -0.64]).add(box(0.4, 0.14, 0.46), BRASS, [s * 0.58, 1.86, -0.64]).add(box(0.05, 1.3, 0.05), BRASS, [s * 0.2, 1.15, -0.6]), rune(k, MOLTEN, [s * 0.58, 1.25, -0.435], 0.36); gear(k, [0, 2.42, -0.4], 0.2, BRASS);
    return [{ ...dwarf({ plate: '#8d949a', helm: '#caa85a', plume: '#d8453c', beard: '#c8642e', sleeve: '#4b4e55', cloth: '#7a3a22', fringe: '#c8642e', bracer: '#8d949a', hold: maul(0.27, 1.3) }), scale: 1.16 }, 0.42];
  },
};
const robe = (k, col, y = 0) => { k.add(lathe([[0.42, 0.28], [0.33, 0.45], [0.24, 0.7], [0.2, 0.85], [0.1, 0.96]], 16), col, [0, y, 0]); around(9, (x, z, a, i) => k.add(cone(0.13, 0.34 + i % 3 * 0.1, 6), col, [x * 0.35, y + 0.2, z * 0.35], [3.14 - z * 0.12, 0, x * 0.12])); };
function hawkBody() {
  const k = new Kit(KIND.fur), b = new Clay('#7d5836', 0.04).blob([0, 0.06, 0.02], [0.125, 0.2, 0.14], { rot: [0.5, 0, 0] }).limb([[0, 0.2, 0.12, 0.092], [0, 0.33, 0.18, 0.08]]).blob([0, 0.365, 0.2], [0.082, 0.075, 0.092]).stain([0, 0.1, 0.17], [0.09, 0.17, 0.07], '#dccaa4', { soft: 0.04 }).limb([[0, 0.355, 0.27, 0.036], [0, 0.345, 0.325, 0.025], [0, 0.305, 0.345, 0.004]], { k: 0.012, c: '#2a2622' }).stain([0, 0.36, 0.268], [0.035, 0.022, 0.016], '#d8a830', { soft: 0.01 });
  b.both(s => b.limb([[s * 0.03, 0.4, 0.27, 0.013], [s * 0.075, 0.395, 0.225, 0.013]], { k: 0.012 }).cut([s * 0.072, 0.373, 0.26], [0.018, 0.014, 0.018], { k: 0.008, c: '#120c08' }).limb([[s * 0.06, -0.06, 0.03, 0.055], [s * 0.07, -0.17, 0.04, 0.032]]).limb([[s * 0.07, -0.17, 0.04, 0.02], [s * 0.075, -0.28, 0.05, 0.016]], { c: '#d0a030' })); const g = b.geo(bulk(0.0165), 1.1); k.form(g, KIND.fur);
  k.form(hair(g, PLANT(1200), 0.02, ['#7d5836', '#5e4028', '#96714a'], ([x, y, z]) => y > -0.16 && !(z > 0.25 && y > 0.3) ? [x * 0.4, -1, -0.45, 0.06] : null), KIND.fur).form(hair(g, PLANT(260), 0.012, ['#efe0c0', '#6b4a2c'], ([x, y, z]) => z > 0.12 && y < 0.24 && y > -0.08 && Math.abs(x) < 0.07 ? [x, -1, 0.1, 0.05] : null, 8), KIND.fur);
  const quill = (L, w, c, p, r) => k.add(loft([[0, 0, 0, w * 0.4, 0.005], [0, 0, -L * 0.4, w, 0.006], [0, 0, -L, w * 0.25, 0.002]], 6, 2), c, p, r);
  for (const s of SIDES) { for (let i = 0; i < 9; i++) quill(0.44 - i * 0.02, 0.034, i % 2 ? '#5a3d26' : '#6b4a2e', [s * (0.125 + (i % 3) * 0.006), 0.17 - i * 0.021, 0.07 - i * 0.012], [-0.62 + i * 0.03, s * 0.06, s * 1.35]); for (let i = 0; i < 6; i++) quill(0.17, 0.03, i % 2 ? '#8a6440' : '#74522f', [s * 0.142, 0.2 - i * 0.03, 0.1 - i * 0.012], [-0.75, s * 0.08, s * 1.3]); k.add(ball(0.015, 1), '#e0a828', [s * 0.07, 0.373, 0.254]).add(ball(0.0085, 1), '#0c0806', [s * 0.077, 0.373, 0.262]); for (let i = -1; i <= 1; i++) k.add(cap(0.011, 0.05, 5), '#d0a030', [s * 0.075 + i * 0.02, -0.29, 0.08], [1.45, 0, 0]).add(cone(0.007, 0.036, 5), '#1a1410', [s * 0.075 + i * 0.022, -0.3, 0.12], [2.2, 0, 0]); }
  for (let i = -2; i <= 2; i++) quill(0.36, 0.036, i % 2 ? '#6b4a2e' : '#8a6440', [i * 0.022, -0.05 - Math.abs(i) * 0.004, -0.12], [-0.55, -i * 0.1, 0]);
  return k;
}
// Arrow (or heavy crossbow bolt) in flight, pointing along +Z.
export const makeArrow = heavy => { const L = heavy ? 0.62 : 0.9, w = heavy ? 0.03 : 0.017, k = new Kit().add(cyl(w, w, L, 6), '#7a5638', [0, 0, 0], [1.571, 0, 0]).add(cone(w * 2.6, 0.17, 4), '#cdd3d8', [0, 0, L / 2 + 0.07], [1.571, 0, 0], [1, 1, 0.5]); for (let i = 0; i < 3; i++) k.add(box(0.008, 0.09, 0.2), heavy ? '#b0452f' : '#e8e2d0', [Math.sin(i * 2.094) * 0.045, Math.cos(i * 2.094) * 0.045, -L / 2 + 0.1], [0, 0, -i * 2.094]); return k.mesh().children[0].geometry; };
export const makeFlask = () => { const k = new Kit(); k.add(lathe([[0, -0.2], [0.13, -0.18], [0.18, -0.08], [0.15, 0.04], [0.06, 0.12], [0.05, 0.22]], 12), '#a8d43a').add(ring(0.06, 0.018, 10), COPPER, [0, 0.21, 0], [1.571, 0, 0]).add(cyl(0.045, 0.035, 0.08, 7), '#8a6a48', [0, 0.26, 0]).add(ring(0.178, 0.016, 14), COPPER, [0, -0.07, 0], [1.571, 0, 0]); return k.mesh().children[0].geometry; };
// The hawk in flight, used as a projectile.
export const makeHawkShot = () => { const k = new Kit(KIND.fur), b = new Clay('#e8eee4', 0.04).blob([0, 0, 0], [0.105, 0.1, 0.24]).limb([[0, 0.02, 0.18, 0.08], [0, 0.04, 0.3, 0.07]]).limb([[0, 0.04, 0.36, 0.034], [0, 0.03, 0.42, 0.022], [0, 0.0, 0.44, 0.008]], { k: 0.012, c: '#c79a35' }).stain([0, -0.1, 0.05], [0.09, 0.07, 0.2], '#ffffff', { soft: 0.04 }); k.form(b.geo(bulk(0.024), 1.1), KIND.fur); const q = (L, w, c, p, r) => k.add(loft([[0, 0, 0, w * 0.4, 0.005], [0, 0, -L * 0.4, w, 0.006], [0, 0, -L, w * 0.25, 0.002]], 5, 1), c, p, r); for (let i = -2; i <= 2; i++) q(0.34, 0.036, i % 2 ? '#b8cbb8' : '#eef4ea', [i * 0.02, 0, -0.18], [0, -i * 0.14, 0]); for (const s of SIDES) { k.add(cap(0.028, 0.5, 6), '#c4d6c2', [s * 0.33, 0.09, 0.08], [0, 0, s * -1.35]); for (let i = 0; i < 11; i++) q(0.3 + Math.sin(i * 0.3) * 0.1, 0.038, i % 2 ? '#6fa884' : '#d6e4d2', [s * (0.08 + i * 0.05), 0.04 + i * 0.011, 0.1], [0, -s * (i / 10) ** 2 * 0.9, 0]); } return k.mesh().children[0].geometry; };
const rigged = c => c.rig ||= c.joints && walkerRig(c.joints);
// Gives a copy its own pose, shared by all its skins.
const posed = (rig, meshes) => { const p = new Pose(rig); meshes.forEach(m => { m.pose = p; }); return p; };
// Soot and shadow in the corners: a coarse grid notes where the model is solid, and points that face something close get darker.
function grime(root, much = 0.62) {
  root.updateMatrixWorld(true); const C = 0.085, full = new Set(), key = (x, y, z) => (Math.floor(x / C) + 200) * 160000 + (Math.floor(y / C) + 200) * 400 + Math.floor(z / C) + 200, list = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
  root.traverse(m => { if (m.isMesh && m.material === solidMat && !m.geometry.attributes.bone) list.push(m); });
  for (const m of list) { const P = m.geometry.attributes.position, I = m.geometry.index; for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, I.getX(i + 1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, I.getX(i + 2)).applyMatrix4(m.matrixWorld); const u = Math.min(24, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / C)); if (u < 2) { full.add(key((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3)); continue; } for (let s = 0; s <= u; s++) for (let t = 0; t <= u - s; t++) { q.copy(a).multiplyScalar(u - s - t).addScaledVector(b, s).addScaledVector(c, t).divideScalar(u); full.add(key(q.x, q.y, q.z)); } } }
  for (const m of list) { const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, K = g.attributes.color; for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(N, i).transformDirection(m.matrixWorld); let hit = 0; for (const [d, w] of [[1.7, 0.45], [2.9, 0.33], [4.4, 0.22]]) { for (const [x, y, z] of [[0, 0, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0.7, 0], [0, -0.7, 0], [0, 0, 0.7], [0, 0, -0.7]]) if (full.has(key(a.x + (n.x + x) * d * C, a.y + (n.y + y) * d * C, a.z + (n.z + z) * d * C))) hit += w / 7; } const v = 1 - much * Math.min(1, hit * 1.35); K.setXYZ(i, K.getX(i) * v, K.getY(i) * v, K.getZ(i) * v); } }
  return root;
}
const tower = (type, clan, near) => prime(`${clan}/${type}`, near, () => {
  const k = new Kit(); BASE[clan](k); const [h, y] = TOWER[type](k); rigged(h) ? skin(h.root, h.rig) : fuse(h.root, h.arm ? [h.arm] : []);
  const head = group(h.root); head.position.y = y; if (h.scale) head.scale.setScalar(h.scale); const base = grime(k.mesh(solidMat, 0.7)); if (!h.rig) grime(h.root); return ({ root: group(base, head), head, h, y, rig: h.rig });
});
export function makeTower(type, clan, near = true) { // copies share their shapes, so never dispose of them one by one
  const { root: src, h, y } = tower(type, clan, near), root = src.clone(), head = root.children[1], who = head.children[0], arm = h.arm && !h.rig && who.children[h.root.children.indexOf(h.arm)];
  root.userData = { head, arm, pose: h.rig && posed(h.rig, who.children), spin: h.spin, bob: h.bob, still: h.still, y, muzzle: y + (h.arm ? 1 : 0.4) }; return root;
}
// What a tower gains with each level: corner posts with lamps and banners, then a carved plinth, finials and a floating crown.
const POST = { elf: ['#3f5a4a', '#e6efe2'], human: ['#5c5963', '#caa85a'], ogre: ['#5e4634', '#d9d0bb'], veil: ['#352c40', '#6b6474'], mage: ['#415654', '#b8683a'], dwarf: ['#645f5a', '#caa85a'] };
export const makeCrest = (tier, color, path, clan) => { const o = prime(`crest/${tier}/${path}/${clan}`, false, () => ({ root: crest(tier, color, path, clan) })).root.clone(); o.traverse(m => { m.userData = { crest: true }; }); return o; };
function crest(tier, color, path, clan) {
  const k = new Kit(), n = tier > 1 ? 4 : 0, [post, cap2] = POST[clan], tall = tier > 1 ? 1.25 : 0.86;
  if (tier) around(4, (x, z, a, i) => {
    const X = x * 1.08, Z = z * 1.08; k.add(lathe([[0.12, 0], [0.12, 0.07], [0.07, 0.12], [0.055, tall - 0.1], [0.085, tall - 0.05], [0.085, tall]], 9), post, [X, 0, Z]).add(ring(0.066, 0.014, 14), cap2, [X, tall * 0.55, Z], [1.571, 0, 0]);
    k.lit(ball(0.05, 1), color, [X, tall + 0.09, Z], [0, 0, 0], [0.9, 1.3, 0.9]).add(cone(0.085, 0.1, 8), cap2, [X, tall + 0.2, Z]); around(3, (u, v) => k.add(cyl(0.007, 0.007, 0.16, 4), cap2, [X + u * 0.065, tall + 0.08, Z + v * 0.065]), a);
    if (i % 2 === 0) { k.add(cyl(0.014, 0.014, 0.36, 6), cap2, [X * 1.03, tall - 0.12, Z * 1.03], [0, a, 1.571]).add(drape([[0.24, 0], [0.23, 0.24], [0.22, 0.52]], 14, 0.1, 12, -0.8, 1.6), color, [X * 0.99, tall - 0.64, Z * 0.99], [0, a, 0], [1, 1, 0.55]); }
  }, 0.785);
  if (tier > 1) { k.add(ring(1.1, 0.055, 44), post, [0, 0.05, 0], [1.571, 0, 0]).add(ring(1.1, 0.02, 44), cap2, [0, 0.12, 0], [1.571, 0, 0]); around(12, (x, z, a) => k.add(box(0.2, 0.1, 0.1), cap2, [x * 1.1, 0.07, z * 1.1], [0, a, 0])); }
  if (path === 0) around(3, (x, z, a) => k.lit(ring(0.13, 0.025, 14), color, [x * 1.04, 0.72, z * 1.04], [0, a, 0])); // each path has its own mark
  if (path === 1) around(3, (x, z, a) => k.lit(cone(0.1, 0.34, 4), color, [x * 1.04, 0.74, z * 1.04], [0, a, 0], [1, 1, 0.35]).lit(cone(0.1, 0.12, 4), color, [x * 1.04, 0.51, z * 1.04], [3.1416, a, 0], [1, 1, 0.35]));
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; k.lit(gem(0.1), color, [Math.sin(a) * 1.1, 0.3, Math.cos(a) * 1.1], [0, a, 0], [0.7, 2.2, 0.7]); }
  return k.mesh();
}

/* ---------- creeps ---------- */
// Real animals (body.js), reshaped: size, bulk, legs (longer or shorter), muzzle [length, width], hump. Returns the usual parts plus "on", which dresses the body.
const EYE = { horse: [0.133, 0.4336, 0.02], deer: [0.07, 0.8477, 0.018], dog: [0.1055, 0.381, 0.0135], goat: [0.088, 0.922, 0.015], pig: [0.893, 0.2135, 0.013] };
const COAT = { horse: 19, deer: 19, dog: 20, goat: 20, pig: 21 };
function animal(like, o) {
  const B = bonesOf('beast-' + like), Z = o.size || 1, f = o.bulk || 1, lq = o.legs || 1, [ml, mw] = o.muzzle || [1, 1], top = (B.front[0][1] + B.rear[0][1]) / 2, ez = B.eye[2] + 0.03, hump = (o.hump || 0) * 0.09;
  const bend = (x, y, z, leg = 0) => { const s = x < 0 ? -1 : 1, jx = z > 0 ? B.front[1][0] : B.rear[1][0]; let X = x * f; if (leg) X = X * (1 - leg) + (s * jx * f + (x - s * jx) * (o.stout || 1)) * leg; if (z > ez) { const t = Math.min(1, (z - ez) * 8); z = ez + (z - ez) * ml; X *= 1 + (mw - 1) * t; } const up = Math.max(0, Math.min(1, (y - B.body[1] + 0.1) * 5)); return [X * Z, (y * (leg * lq + 1 - leg) + (1 - leg) * (lq - 1) * top + up * hump * Math.exp(-((z - B.front[0][2] + 0.12) ** 2) / 0.09)) * Z, z * Z]; };
  const g = real('beast-' + like, LOD(), o.fur, { at: (x, y, z, h) => bend(x, y, z, Math.min(1, (h[0] + h[1] + h[2] + h[3]) / 255)), tone: o.tone }), leg = L => L.map(p => bend(...p, 1)), T = B.tail.length ? B.tail : [[0, B.rump[1], B.rear[0][2] - 0.12]]; g.userData.even = true;
  if (o.drop) { const I = g.index.array, U = g.attributes.uv.array, out = []; for (let i = 0; i < I.length; i += 3) if (!o.drop(U[I[i] * 2] / 65535, U[I[i] * 2 + 1] / 65535)) out.push(I[i], I[i + 1], I[i + 2]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1)); }
  const J = { body: bend(...B.body), rump: bend(...B.rump), chest: bend(...B.chest), neck: bend(...B.neck), head: bend(...B.head), front: leg(B.front), rear: leg(B.rear), tail: [0, 1, 2].map(i => T[i] ? bend(...T[i]) : bend(0, T[0][1] - i * 0.04, T[0][2] - i * 0.09)) }, rig = animalRig(J, g), P = g.attributes.position.array, N = g.attributes.normal.array, k = new Kit(KIND.fur), kind = COAT[like] + (o.plain || 0) * 0.45, covers = [cover(g, kind)];
  const near = (x, y, z) => { const i = rig.near(x, y, z); return [P[i], P[i + 1], P[i + 2]]; }, crest = (z, w = 0.05) => { let y = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < w && Math.abs(P[i + 2] - z) < 0.06 && P[i + 1] > y) y = P[i + 1]; return y; }, tip = s => { let q = [0, 0, 0]; for (let i = 0; i < P.length; i += 3) if (P[i] * s > 0.03 && P[i + 2] > J.neck[2] && P[i + 1] > q[1]) q = [P[i], P[i + 1], P[i + 2]]; return q; };
  const on = (where, push, color, kind) => { const c = trim(g, where, push, color); covers.push(cover(c, kind)); return c; }; // cloth or metal cut to the shape of the body
  const coat = o.coat ?? 0.07, tints = ['#ffffff', '#d8d8d8', '#eeeeee'], N0 = J.neck, H0 = J.head, nose = bend(0, 0, B.eye[2])[2];
  if (coat) k.form(comb(g, o.hairs || 7600, 0.0075, tints, ([x, y, z], n) => { if (z > nose - 0.05 || y < J.front[1][1] * 1.15) return null; const neck = z > N0[2] - 0.12, low = y < J.front[0][1] - 0.05 && !neck, tail = z < J.tail[0][2] - 0.03; return [0, neck ? -0.75 : -0.42, -1, coat * (low ? 0.6 : tail ? o.brush || 1 : neck ? 1.25 : 0.95) * Math.min(1, (nose - z) * 4)]; }, 0.13), kind);
  if (o.mane) { const at = o.mane, ring = [at, dull(at, 0.65), tinge(at, o.fur, 0.35)], bare = g.clone(), from = o.back ? J.rump[2] : N0[2] - 0.22 * Z; bare.userData.even = 'plain'; k.form(hair(bare, PLANT(o.back ? 9000 : 12000), 0.0085, ring, ([x, y, z], n) => { if (z < from || z > H0[2] + 0.03 || Math.abs(x) > 0.045 * f || n[1] - n[2] * 0.6 < 0.45) return null; const L = o.maneL || 0.12; return o.flow ? [0.85 + x * 6, -0.15 + hash(z * 70) * 0.35, -0.4, L] : [x * 4, 0.7, -0.9, L]; }, 4, 0.25), o.flow ? KIND.hair : KIND.fur); }
  { const [eu, ev, er] = EYE[like], I = g.index.array, U = g.attributes.uv.array, u = eu * 65535, v = ev * 65535, seen = {}, eyes = new Kit(KIND.eye); // wet eyes, exactly where the photograph has them
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], ax = U[a * 2], ay = U[a * 2 + 1], bx = U[b * 2] - ax, by = U[b * 2 + 1] - ay, cx = U[c * 2] - ax, cy = U[c * 2 + 1] - ay, d = bx * cy - cx * by; if (!d) continue; const q = ((u - ax) * cy - cx * (v - ay)) / d, w = (bx * (v - ay) - (u - ax) * by) / d; if (q < -0.02 || w < -0.02 || q + w > 1.02) continue;
      const p = [0, 1, 2].map(e => P[a * 3 + e] * (1 - q - w) + P[b * 3 + e] * q + P[c * 3 + e] * w), n = [0, 1, 2].map(e => N[a * 3 + e] * (1 - q - w) + N[b * 3 + e] * q + N[c * 3 + e] * w), s = Math.sign(p[0]); if (seen[s]) continue; seen[s] = 1; const R = er * Z * (o.eyeW || 1), on = t => p.map((x, e) => x + n[e] * t);
      eyes.add(ball(R, 2), tinge(o.eye || '#3a2412', '#120a06', 0.45), on(-R * 0.55)).add(ball(R * 0.6, 2), '#070505', on(-R * 0.1)); if (o.eye) k.lit(ring(R * 0.52, R * 0.13, 14, 6.283), dull(o.eye, 0.55), on(R * 0.27), [Math.asin(-n[1]), Math.atan2(n[0], n[2]), 0]); } k.join(eyes); }
  if (o.antler) for (const s of SIDES) { const q = near(s * 0.03, H0[1] + 0.22, H0[2] + 0.06); antler(k, s, q[1] - 0.05, q[2] - 0.02, o.antler, 1); }
  return { root: group(k.mesh(), ...covers), rig, J, on, near, crest, tip, g, k: new Kit(), done(kit) { this.root.add(kit.mesh(), ...covers.slice(1)); return { root: this.root, legs: [], rig }; } };
}
// The part of a body where f(x, y, z) is above zero, lifted off the skin. Triangles near the border are split until they are small, then cut, so hems are clean.
function trim(g, f, push, color) {
  const T = g.userData.hold.tail, n0 = g.attributes.position.count, P = Array.from(g.attributes.position.array), N = Array.from(g.attributes.normal.array), H = Array.from(g.userData.hold), tl = T ? Array.from(T) : new Array(n0).fill(0), V = [], I = g.index.array, c = new THREE.Color(color), out = [], mids = new Map(); H.tail = tl;
  const value = i => V[i] ??= f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], H, i * 4), between = (a, b, t) => { const n = tl.length, m = (A, w, e) => A[a * w + e] * (1 - t) + A[b * w + e] * t; for (let e = 0; e < 3; e++) P.push(m(P, 3, e)); for (let e = 0; e < 3; e++) N.push(m(N, 3, e)); for (let e = 0; e < 4; e++) H.push(m(H, 4, e)); tl.push(m(tl, 1, 0)); return n; };
  const middle = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; if (!mids.has(k)) mids.set(k, between(a, b, 0.5)); return mids.get(k); }, far = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), cuts = new Map(), small = fine < 0.5 ? 0.05 : 0.026;
  const cut = (a, b) => { if (a > b) [a, b] = [b, a]; const k = a * 1e6 + b; if (!cuts.has(k)) { const n = between(a, b, V[a] / (V[a] - V[b])); V[n] = 0; cuts.set(k, n); } return cuts.get(k); };
  const work = (a, b, d, deep) => { const va = value(a), vb = value(b), vd = value(d), l = [far(a, b), far(b, d), far(d, a)], L = Math.max(...l); if (Math.max(va, vb, vd) < -L * 0.7) return; if (L > small && deep < 9 && Math.min(va, vb, vd) < L * 0.7) { const [p, q, r] = L === l[0] ? [a, b, d] : L === l[1] ? [b, d, a] : [d, a, b], m = middle(p, q); work(p, m, r, deep + 1); work(m, q, r, deep + 1); return; }
    const t = [a, b, d], poly = []; for (let e = 0; e < 3; e++) { const p = t[e], q = t[(e + 1) % 3]; if (V[p] > 0) poly.push(p); if ((V[p] > 0) !== (V[q] > 0) && V[p] !== V[q]) poly.push(cut(p, q)); } for (let e = 2; e < poly.length; e++) out.push(poly[0], poly[e - 1], poly[e]); };
  for (let i = 0; i < I.length; i += 3) work(I[i], I[i + 1], I[i + 2], 0);
  const used = new Map(), ix = out.map(i => { if (!used.has(i)) used.set(i, used.size); return used.get(i); }), n = used.size, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), paint = new Float32Array(n * 3), hold = new Uint8Array(n * 4); hold.tail = new Uint8Array(n);
  for (const [i, k] of used) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, v = [N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l], shade = 0.78 + 0.22 * v[1]; for (let e = 0; e < 3; e++) { pos[k * 3 + e] = P[i * 3 + e] + v[e] * push; nor[k * 3 + e] = v[e]; } paint[k * 3] = c.r * shade; paint[k * 3 + 1] = c.g * shade; paint[k * 3 + 2] = c.b * shade; for (let e = 0; e < 4; e++) hold[k * 4 + e] = Math.round(H[i * 4 + e]); hold.tail[k] = Math.round(tl[i]); }
  const r = new THREE.BufferGeometry(), A = (n, a) => r.setAttribute(n, new THREE.BufferAttribute(a, 3)); A('position', pos); A('normal', nor); A('paint', paint); r.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); r.userData.hold = hold; return r;
}
function beast(o) {
  const k = new Kit(KIND.fur), L = o.long || 1, h = o.leg || 0.5, y = h + 0.22, c = o.fur, chest = o.chest || c, hy = y + (o.neck || 0.2), hz = 0.62 * L + (o.neck ? 0.1 : 0.05), f = o.bulk || 1, [m, mw] = o.muzzle || [1, 1], coat = o.coat ?? 0.085, dark = dull(c, 0.6), b = new Clay(c, 0.055);
  b.blob([0, y + 0.02, 0.2 * L], [0.18 * f, 0.245 * f, 0.33 * L]).limb([[0, y + 0.05, 0.1 * L, 0.175 * f], [0, y + 0.07, -0.42 * L, 0.15 * f]]).both(s => b.blob([s * 0.095 * f, y + 0.0, -0.42 * L], [0.095, 0.19, 0.17]).blob([s * 0.115 * f, y + 0.0, 0.31 * L], [0.08, 0.22, 0.13], { k: 0.035 }).blob([s * 0.06, y + 0.21, 0.22 * L], [0.05, 0.06, 0.12]));
  // muscle and bone under the skin: shoulder blade, upper arm, ribs, tucked waist, haunch, hip bone, neck
  const lean = o.coat === 0 || o.horse || o.antler || coat < 0.07 ? 1 : 0.5; b.both(s => { const X = v => s * v * f;
    b.limb([[X(0.075), y + 0.2, 0.2 * L, 0.03], [X(0.15), y + 0.02, 0.36 * L, 0.045], [X(0.15), y - 0.1, 0.27 * L, 0.05]], { k: 0.022 }).blob([X(0.15), y + 0.03, 0.22 * L], [0.03, 0.12, 0.06], { k: 0.02, rot: [0.45, 0, 0] });
    b.limb([[X(0.07), y + 0.19, -0.36 * L, 0.035], [X(0.15), y + 0.08, -0.42 * L, 0.055], [X(0.15), y - 0.08, -0.36 * L, 0.055]], { k: 0.022 }).limb([[X(0.13), y + 0.06, -0.54 * L, 0.04], [X(0.13), y - 0.12, -0.5 * L, 0.04]], { k: 0.02 });
    b.cut([X(0.21), y - 0.16, -0.17 * L], [0.09, 0.1, 0.1 * L], { k: 0.05 }).limb([[X(0.1), y + 0.02, 0.42 * L, 0.03], [X(0.075), (y + hy) / 2 - 0.02, 0.55 * L, 0.028], [X(0.05), hy - 0.05, hz - 0.06, 0.02]], { k: 0.02 }); });
  const ribs = (x, q, z) => { const w = Math.max(0, 1 - Math.abs(z - 0.04 * L) / (0.17 * L)) * Math.max(0, 1 - Math.abs(q - y + 0.02) / 0.17); return Math.sin(z / L * 95 - q * 9) * 0.0055 * lean * w; };
  if (o.hump) b.blob([0, y + 0.2, 0.24 * L], [0.13, 0.15 * o.hump, 0.27]); b.stain([0, y - 0.24, 0], [0.26, 0.14, 0.8 * L], tinge(chest, '#ffffff', 0.12), { soft: 0.12, much: 0.8 }).stain([0, y + 0.3, -0.1], [0.12, 0.12, 0.7 * L], dark, { soft: 0.12, much: 0.7 });
  b.limb([[0, y + 0.08, 0.38 * L, 0.185 * (o.antler ? 0.8 : 1)], [0, (y + hy) / 2 + 0.05, 0.5 * L, 0.15 * (o.antler ? 0.72 : 1)], [0, hy + 0.0, hz - 0.08, 0.115 * (o.antler ? 0.8 : 1)]]);
  // head: skull, muzzle, jaw, cheeks, brow, ears
  if (o.horse) b.blob([0, hy + 0.03, hz], [0.1, 0.11, 0.14], { k: 0.04 }).limb([[0, hy + 0.01, hz + 0.05, 0.088], [0, hy - 0.12, hz + 0.24, 0.066], [0, hy - 0.205, hz + 0.36, 0.064]], { k: 0.04 }).both(s => b.blob([s * 0.05, hy - 0.07, hz + 0.03], [0.045, 0.1, 0.1], { k: 0.03 })).stain([0, hy - 0.23, hz + 0.42], [0.1, 0.09, 0.08], o.snout, { soft: 0.05 }).both(s => b.cut([s * 0.045, hy - 0.185, hz + 0.41], [0.014, 0.012, 0.022], { k: 0.008, c: '#0f0a08' }));
  else   b.blob([0, hy + 0.035, hz - 0.01], [0.105, 0.1, 0.135], { k: 0.04 }).limb([[0, hy + 0.0, hz + 0.08, 0.072 * mw], [0, hy - 0.035, hz + 0.08 + 0.24 * m, 0.05 * mw]], { k: 0.04 }).limb([[0, hy - 0.07, hz + 0.03, 0.055 * mw], [0, hy - 0.095, hz + 0.06 + 0.22 * m, 0.03 * mw]], { k: 0.02, c: tinge(c, o.snout || c, 0.6) });
  b.both(s => b.blob([s * 0.066, hy - 0.02, hz + 0.02], [0.05, 0.07, 0.085], { k: 0.03 }).limb([[s * 0.035, hy + 0.082, hz + 0.105, 0.02], [s * 0.088, hy + 0.076, hz + 0.055, 0.02]], { k: 0.02 }).cut([s * 0.085, hy + 0.043, hz + 0.115], [0.03, 0.02, 0.03], { k: 0.014, c: '#15100e' }).stain([s * 0.055 * mw, hy - 0.071, hz + 0.05 + 0.15 * m], o.horse ? [0.001, 0.001, 0.001] : [0.03, 0.006, 0.15 * m], '#1a1010', { soft: 0.01, rot: [0.1, 0, 0] }));
  const ear = o.ear || 0.2; b.both(s => b.blob([s * 0.09, hy + 0.09 + ear * 0.42, hz - 0.065], [0.04 + ear * 0.06, ear * 0.62, 0.024], { k: 0.022, rot: [-0.25, s * 0.5, -s * (o.tusk || o.antler ? 0.75 : 0.22)] }).cut([s * 0.092, hy + 0.1 + ear * 0.42, hz - 0.035], [0.022 + ear * 0.04, ear * 0.45, 0.016], { k: 0.012, c: tinge(c, '#6a3c38', 0.6), rot: [-0.25, s * 0.5, -s * (o.tusk || o.antler ? 0.75 : 0.22)] }));
  const nz = hz + 0.1 + 0.27 * m; if (o.tusk) b.blob([0, hy - 0.04, nz + 0.005], [0.06 * mw, 0.05 * mw, 0.022], { k: 0.012, c: o.snout || '#8a6458' }).both(s => b.cut([s * 0.022, hy - 0.04, nz + 0.03], [0.012, 0.015, 0.02], { k: 0.006, c: '#1a0e0c' })); else if (!o.horse) b.blob([0, hy - 0.022, nz], [0.03 * mw, 0.022 * mw, 0.022], { k: 0.012, c: '#141010' });
  { const T = o.tail || 0.6, W = (o.tailW || 0.07) * 0.62, z = -0.56 * L; b.limb([[0, y + 0.1, z, W], [0, y + 0.03, z - T * 0.32, W], [0, y - T * 0.2, z - T * 0.65, W * 0.8], [0, y - T * 0.3, z - T * 0.98, W * 0.35]], { c: o.tailC || c, k: 0.03 }); }
  b.rough = (x, q, z) => noise(x * 12, q * 12, z * 12) * 0.004 + ribs(x, q, z) - 0.004 * lean * Math.max(0, 1 - Math.abs(noise(x * 5 + 3, q * 7, z * 5)) * 7); const g = b.geo(bulk(0.0165), 1.1); k.form(g, KIND.fur);
  // coat: every hair lies back along the body
  const tints = [c, dull(c, 0.72), tinge(c, chest, 0.7), tinge(c, '#ffffff', 0.12)], front = hz + 0.12, tailZ = -0.62 * L;
  if (coat) k.form(comb(g, 6400, 0.0062, tints, ([x, q, z], n) => { if (z > front || o.tailC && z < tailZ || q > hy + 0.115 && z > hz - 0.16) return null; const neck = z > 0.2 * L && z < hz - 0.02, tail = z < tailZ; return [Math.sin(q * 30 + z * 9) * 0.12, -0.42, -1, coat * 0.8 * (z > hz - 0.02 ? 0.4 : tail ? ((o.tailW || 0) > 0.1 ? 2.1 : 0.7) : neck ? 1.35 : 1)]; }, 0.2), KIND.fur);
  if (o.mane) k.form(hair(g, PLANT(2600), 0.0075, [o.mane, dull(o.mane, 0.7), tinge(o.mane, c, 0.4)], ([x, q, z]) => q > y + 0.13 && Math.abs(x) < 0.075 && z < hz - (o.hump ? 0 : 0.13) && z > (o.hump ? -0.5 : 0) * L ? [x * 3, o.hump ? 0.75 : 0.4, -1, o.hump ? 0.15 : 0.12] : null, 4, 0.2), KIND.fur);
  if (o.horse) k.form(hair(g, PLANT(5200), 0.008, [o.mane || '#15100e', dull(o.mane || '#241a14', 0.7)], ([x, q, z], n) => { const t = (z - 0.34 * L) / (hz - 0.34 * L); return Math.abs(x) < 0.06 && t > -0.1 && t < 1.15 && n[1] - n[2] > 0.4 && q > y + 0.12 + t * 0.15 ? [(hash(z * 90) - 0.25) * 1.3, 0.2, -0.75, 0.17] : null; }, 6, 0.25), KIND.hair);
  for (const s of SIDES) {
    k.kind = KIND.eye; k.add(ball(0.0215, 2), tinge(o.eye || '#a8742c', '#1c0f08', 0.55), [s * 0.075, hy + 0.041, hz + 0.09]).add(ball(0.0125, 1), '#0c0808', [s * 0.0845, hy + 0.042, hz + 0.1005]); k.kind = KIND.fur;
    k.add(new THREE.SphereGeometry(0.0245, few(12), few(7), 0, 6.283, 0, 1.571), dark, [s * 0.075, hy + 0.041, hz + 0.09], [-0.12, 0, s * -0.42], [1.05, 1, 1.05]).add(new THREE.SphereGeometry(0.0238, few(12), few(7), 0, 6.283, 0, 1.571), dark, [s * 0.075, hy + 0.041, hz + 0.09], [3.5, 0, s * 0.42], [1.05, 1, 1.05]);
    if (o.tusk) { const t = new Clay('#d3c7a4', 0.008).limb([[s * 0.05 * mw, hy - 0.085, nz - 0.06, 0.018], [s * 0.095 * mw, hy - 0.06, nz - 0.02, 0.0155], [s * 0.11 * mw, hy + 0.01, nz + 0.005, 0.009], [s * 0.1 * mw, hy + 0.06, nz - 0.01, 0.002]]); k.form(t.geo(bulk(0.0115)), KIND.bone); }
    else if (!o.antler && !o.blunt) for (const [z, l] of [[nz - 0.045, 0.045], [nz - 0.085, 0.025], [nz - 0.115, 0.022]]) k.add(cone(0.007, l, 5), '#ddd2b4', [s * 0.036 * mw, hy - 0.075, z], [3.14, 0, 0]);
    if (o.antler) antler(k, s, hy + 0.12, hz - 0.03, o.antler, 1);
  }
  const lc = o.legC || c, legs = [[-1, 1], [1, -1], [1, 1], [-1, -1]].map(([s, e]) => {
    const n = new Kit(KIND.fur), q = new Clay(lc, 0.03), t = (o.antler ? 0.85 : 1) * Math.min(1.1, 0.8 + h * 0.4) * (o.stout || 1);
    if (e > 0) q.limb([[0, 0.04, 0, 0.082 * t], [0, -h * 0.4, -0.018, 0.05 * t], [0, -h * 0.56, 0.006, 0.036 * t], [0, -h * 0.94, 0.004, 0.029 * t], [0, -h - 0.04, 0.008, 0.03 * t]]).blob([0, -h * 0.56, 0.014], [0.034 * t, 0.038 * t, 0.034 * t]);
    else q.limb([[0, 0.04, 0.01, 0.1 * t], [0, -h * 0.34, 0.045, 0.064 * t], [0, -h * 0.62, -0.06, 0.034 * t], [0, -h * 0.94, -0.012, 0.029 * t], [0, -h - 0.04, 0.0, 0.03 * t]]).blob([0, -h * 0.61, -0.072], [0.024 * t, 0.036 * t, 0.026 * t]);
    if (o.hoof) q.both(d => q.limb([[d * 0.018, -h * 0.98, 0.01, 0.026 * t], [d * 0.021, -h - 0.075, 0.036, 0.028 * t]], { k: 0.006, c: o.hoof })); else { q.blob([0, -h - 0.055, 0.02], [0.046 * t, 0.034, 0.058], { k: 0.025 }); for (let i = -1.5; i <= 1.5; i++) { q.blob([i * 0.023 * t, -h - 0.072, 0.074 - Math.abs(i) * 0.007], [0.0145 * t, 0.018, 0.024], { k: 0.007 }); n.add(cone(0.0065, 0.032, 5), '#1c1614', [i * 0.024 * t, -h - 0.08, 0.104 - Math.abs(i) * 0.007], [1.95, 0, 0]); } }
    q.stain([0, -h, 0], [0.2, h * 0.4, 0.2], dull(lc, 0.55), { soft: h * 0.4, much: 0.7 }); const w = q.geo(bulk(0.0185), 1.1); n.form(w, KIND.fur); if (coat) n.form(comb(w, 1300, 0.0055, tints, ([x, v, z]) => v > -h * 0.92 ? [0, -1, -0.3, coat * (v > -h * 0.4 ? 0.7 : 0.35)] : null, 0.14, 7), KIND.fur);
    return at(n.mesh(), s * 0.125 * f, h + 0.12, e * 0.34 * L);
  }); legs.forEach((m, i) => named(m, 'leg' + i));
  return { root: group(k.mesh(), ...legs), legs, rig: beastRig({ L, h, y, f, hy, hz, tail: o.tail || 0.6 }) };
}
function antler(k, s, y, z, col, m) {
  const P = (x, q, d, r) => [s * x * m, y + q * m, z + d * m, r * m * 1.25, r * m * 1.25]; for (const pts of [[P(0.06, 0, 0, 0.032), P(0.15, 0.14, -0.05, 0.028), P(0.3, 0.32, -0.09, 0.023), P(0.35, 0.52, -0.05, 0.017), P(0.29, 0.7, 0.02, 0.003)], [P(0.1, 0.07, -0.02, 0.022), P(0.13, 0.13, 0.1, 0.019), P(0.12, 0.27, 0.17, 0.003)], [P(0.24, 0.25, -0.08, 0.022), P(0.3, 0.32, 0.06, 0.018), P(0.29, 0.46, 0.12, 0.003)], [P(0.32, 0.38, -0.09, 0.02), P(0.45, 0.5, -0.12, 0.016), P(0.5, 0.66, -0.1, 0.003)]]) k.add(loft(pts, 6, 2), col);
}
function flyer(o) {
  const k = new Kit(KIND.fur), b = new Clay(o.fur, 0.045), bird = o.beak; b.blob([0, 0, 0.02], [0.135, 0.14, 0.27]).blob([0, -0.03, 0.14], [0.115, 0.115, 0.13]).limb([[0, 0.03, 0.2, 0.1], [0, 0.085, 0.36, 0.085]]).blob([0, 0.1, 0.4], [0.092, 0.09, 0.11]);
  if (bird) b.limb([[0, 0.095, 0.47, 0.046], [0, 0.09, 0.57, 0.034], [0, 0.065, 0.66, 0.02], [0, 0.035, 0.7, 0.005]], { k: 0.014, c: o.bill || '#1c1a1a' }).limb([[0, 0.06, 0.47, 0.03], [0, 0.045, 0.62, 0.012]], { k: 0.008, c: dull(o.bill || '#1c1a1a', 0.75) });
  else b.limb([[0, 0.075, 0.44, 0.055], [0, 0.06, 0.53, 0.038]], { k: 0.03, c: '#6a4650' }).blob([0, 0.1, 0.545], [0.02, 0.032, 0.012], { k: 0.01, c: '#7c5058' }).both(s => b.blob([s * 0.085, 0.24, 0.37], [0.055, 0.12, 0.02], { k: 0.02, rot: [-0.1, s * 0.4, -s * 0.3] }).cut([s * 0.088, 0.25, 0.392], [0.036, 0.09, 0.016], { k: 0.01, c: '#8a5862', rot: [-0.1, s * 0.4, -s * 0.3] })).cut([0, 0.035, 0.55], [0.034, 0.018, 0.03], { k: 0.01, c: '#3a1218' });
  if (o.bald) b.stain([0, 0.1, 0.36], [0.14, 0.14, 0.13], o.bald, { soft: 0.03 }); b.both(s => b.cut([s * 0.075, 0.13, 0.47], [0.02, 0.016, 0.02], { k: 0.01, c: '#120c0c' })); const g = b.geo(bulk(0.018), 1.1); k.form(g, KIND.fur).form(hair(g, PLANT(2600), bird ? 0.015 : 0.0065, [o.fur, dull(o.fur, 0.65), tinge(o.fur, o.wing, 0.7)], ([x, y, z], n) => z < (o.bald ? 0.22 : bird ? 0.46 : 0.42) && y < 0.2 ? [n[0] * 0.4, n[1] * 0.4 - 0.1, -1, bird ? 0.075 : 0.055] : null, 1, 0.16), KIND.fur);
  for (const s of SIDES) { k.add(ball(0.016, 1), '#160e0c', [s * 0.074, 0.13, 0.463]).lit(ring(0.0095, 0.0036, 9), o.eye || '#ff5d47', [s * 0.081, 0.131, 0.473], [0, s * 0.8, 0]); if (!bird) k.add(cone(0.007, 0.036, 5), '#e6dcc0', [s * 0.016, 0.035, 0.56], [3.14, 0, 0]); k.add(cap(0.012, 0.08, 6), bird ? o.bill || '#1c1a1a' : o.fur, [s * 0.055, -0.14, -0.08], [0.9, 0, 0]); for (let i = -1; i <= 1; i++) k.add(cone(0.007, 0.06, 5), '#141010', [s * 0.055 + i * 0.016, -0.175, -0.03], [2.1, 0, i * 0.3]); }
  const quill = (w, L, wide, c, p, r) => w.add(loft([[0, 0, 0, wide * 0.4, 0.005], [0, -0.003, -L * 0.35, wide, 0.006], [0, -0.01, -L * 0.82, wide * 0.85, 0.004], [0, -0.014, -L, wide * 0.2, 0.002]], fine < 0.7 ? 4 : 6, fine < 0.7 ? 1 : 2), c, p, r);
  if (bird) for (let i = -3; i <= 3; i++) quill(k, 0.38 - Math.abs(i) * 0.025, 0.036, i % 2 ? o.fur : dull(o.fur, 0.7), [i * 0.02, 0.01 - Math.abs(i) * 0.004, -0.2], [0, -i * 0.12, 0]);
  const wings = SIDES.map(s => {
    const w = new Kit(KIND.fur), a = new Clay(o.fur, 0.025).limb([[0, 0, 0.1, 0.05], [s * 0.26, 0.05, 0.2, 0.038], [s * 0.56, 0.03, 0.17, 0.027], [s * 0.94, 0, 0.1, 0.01]]); w.form(a.geo(bulk(0.02)), KIND.fur);
    if (bird) { for (let i = 0; i < 19; i++) { const x = 0.06 + i * 0.049, d = 0.34 + Math.sin(i * 0.17) * 0.2, q = i / 18; quill(w, d, 0.04 - q * 0.008, i % 3 ? dull(o.fur, 0.8) : o.fur, [s * x, -0.004 * (i % 3) + 0.03 * Math.sin(q * 3), 0.17 - q * 0.08], [0, -s * q * q * 1.05, 0]); } for (const [n, L, z, c] of [[17, 0.2, 0.18, o.wing], [15, 0.12, 0.2, tinge(o.wing, '#ffffff', 0.06)]]) for (let i = 0; i < n; i++) { const q = i / n; quill(w, L, 0.032, i % 2 ? c : dull(c, 0.8), [s * (0.05 + q * 0.82), 0.022 + 0.03 * Math.sin(q * 3) + (L < 0.15 ? 0.012 : 0), z - q * 0.08], [0.06, -s * q * 0.7, 0]); } }
    else { const tip = [[0.98, 0.12], [0.86, -0.32], [0.6, -0.46], [0.3, -0.42], [0.05, -0.3]], R = [s * 0.5, 0.03, 0.17], B = new THREE.Color(o.wing), pos = [], pt = [], put = (p, q) => { pos.push(...p); pt.push(B.r * q, B.g * q, B.b * q); };
      for (let i = 0; i < 4; i++) { const [a1, a2] = [tip[i], tip[i + 1]], N = 6, at3 = (t, r) => { const e = 1 - Math.sin(t * 3.1416) * 0.2 * r, x = a1[0] + (a2[0] - a1[0]) * t, z = a1[1] + (a2[1] - a1[1]) * t; return [R[0] + (s * x - R[0]) * r * e, R[1] - r * r * 0.03 - Math.sin(t * 3.1416) * 0.035 * r, R[2] + (z - R[2]) * r * e]; }; for (let j = 0; j < N; j++) for (let r = 0; r < 3; r++) { const A = at3(j / N, r / 3), C = at3((j + 1) / N, r / 3), D = at3(j / N, (r + 1) / 3), E = at3((j + 1) / N, (r + 1) / 3), q = 0.65 + 0.35 * Math.abs(j / N - 0.5) * 2, u = 0.8 + r * 0.12; put(A, q * u); put(D, q * u); put(E, q * u); put(A, q * u); put(E, q * u); put(C, q * u); } }
      const M = (a, c) => { for (const v of [[0, 0, 0.1], R, a, [0, 0, 0.1], a, c]) put(v, 0.7); }; M([s * tip[3][0], 0, tip[3][1]], [s * tip[4][0], 0, tip[4][1]]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(pt, 3)); g.computeVertexNormals(); w.form(g, KIND.cloth);
      const f = new Clay(dull(o.fur, 0.9), 0.008); for (const [x, z] of tip.slice(0, 4)) f.limb([[...R, 0.014], [(R[0] + s * x) / 2, 0.035, (R[2] + z) / 2, 0.0115], [s * x, 0, z, 0.005]]); w.form(f.geo(bulk(0.0145)), KIND.skin).add(cone(0.01, 0.07, 5), '#1c1614', [s * 0.5, 0.05, 0.22], [1.2, 0, 0]); }
    return at(w.mesh(), s * 0.09, 0.05, 0.05);
  });
  wings.forEach((m, i) => named(m, 'wing' + i)); return { root: group(k.mesh(), ...wings), wings, rig: flyerRig({ beats: o.beats || (bird ? 1.9 : 3.2), glide: o.glide ?? (bird ? 1 : 0) }) };
}
function crawler(o) {
  const s2 = o.shell2 || tinge(o.shell, '#8a7a78', 0.25), dark = dull(o.shell, 0.45), k = new Kit(KIND.shell), b = new Clay(o.shell, 0.03), sting = o.sting;
  if (sting) { for (let i = 0; i < 6; i++) b.blob([0, 0.47 - i * 0.004, 0.2 - i * 0.145], [0.25 - Math.abs(i - 2) * 0.022, 0.125, 0.105], { k: 0.012, c: i % 2 ? s2 : o.shell }); b.blob([0, 0.46, 0.36], [0.2, 0.11, 0.14], { k: 0.02 }); }
  else b.blob([0, 0.53, -0.44], [0.34, 0.3, 0.4]).blob([0, 0.45, 0.13], [0.21, 0.15, 0.235], { k: 0.02, c: s2 }).blob([0, 0.47, 0.32], [0.115, 0.1, 0.09], { c: s2 }).cut([0, 0.63, 0.1], [0.02, 0.05, 0.1], { k: 0.04 });
  b.both(s => b.limb([[s * 0.055, 0.42, 0.38, 0.05], [s * 0.06, 0.34, 0.46, 0.046], [s * 0.045, 0.25, 0.45, 0.018], [s * 0.03, 0.2, 0.41, 0.003]], { k: 0.014, c: '#241a1c' }).limb([[s * 0.1, 0.4, 0.34, 0.026], [s * 0.15, 0.4, 0.5, 0.02], [s * 0.12, 0.27, 0.58, 0.012]], { k: 0.01, c: s2 }));
  if (!sting) { b.stain([0, 0.7, -0.4], [0.07, 0.16, 0.42], dark, { soft: 0.05 }); for (let i = 0; i < 4; i++) b.both(s => b.stain([s * 0.11, 0.78 - i * 0.025, -0.24 - i * 0.13], [0.11, 0.1, 0.022], tinge(o.shell, '#c8b090', 0.4), { rot: [0, s * 0.6, 0], soft: 0.03, much: 0.8 })); if (o.mark) b.stain([0, 0.84, -0.36], [0.05, 0.09, 0.085], o.mark, { soft: 0.02 }).stain([0, 0.82, -0.56], [0.055, 0.1, 0.085], o.mark, { soft: 0.02 }); b.limb([[0, 0.45, -0.8, 0.045], [0, 0.42, -0.87, 0.02]], { k: 0.02, c: dark }); }
  b.rough = (x, y, z) => noise(x * 26, y * 26, z * 26) * 0.003; const g = b.geo(bulk(0.0215), 1.15); k.form(g, KIND.shell); if (!sting) k.form(comb(g, 2800, 0.0038, [dark, s2, dull(o.shell, 0.7)], ([x, y, z]) => z < 0.3 ? [x, 0.1, -1, 0.07] : null, 0.55), KIND.fur);
  for (const s of SIDES) for (const [e, y, z, r] of sting ? [[0.03, 0.565, 0.4, 0.02], [0.12, 0.53, 0.45, 0.014]] : [[0.032, 0.535, 0.385, 0.026], [0.08, 0.53, 0.36, 0.02], [0.06, 0.572, 0.34, 0.015], [0.03, 0.49, 0.405, 0.014]]) k.add(ball(r, 1), '#120a0c', [s * e, y, z]).lit(ball(r * 0.45, 0), o.eye, [s * e, y + r * 0.3, z + r * 0.72]);
  if (sting) {
    const t = new Clay(o.shell, 0.012), Q = i => [0, 0.5 + Math.sin(i * 0.26) * 0.86, -0.66 - Math.sin(i * 0.5) * 0.3 + i * 0.055]; for (let i = 0; i < 6; i++) { const [, y, z] = Q(i), [, y2, z2] = Q(i + 0.75); t.limb([[0, y, z, 0.092 - i * 0.006], [0, y2, z2, 0.105 - i * 0.007]], { c: i % 2 ? s2 : o.shell }); } const [, ty, tz] = Q(6.3);
    t.blob([0, ty, tz + 0.05], [0.088, 0.09, 0.11], { c: '#6a5230' }).limb([[0, ty + 0.02, tz + 0.12, 0.05], [0, ty + 0.01, tz + 0.23, 0.032], [0, ty - 0.09, tz + 0.31, 0.014]], { k: 0.02, c: '#2a1a10' }); k.form(t.geo(bulk(0.021), 1.1), KIND.shell).lit(ball(0.02, 1), '#c4ff5e', [0, ty - 0.085, tz + 0.305]);
    const p = new Clay(o.shell, 0.018); p.both(s => p.limb([[s * 0.17, 0.42, 0.38, 0.05], [s * 0.38, 0.45, 0.5, 0.055], [s * 0.4, 0.42, 0.68, 0.058]], { c: s2 }).blob([s * 0.38, 0.42, 0.84], [0.12, 0.085, 0.14]).limb([[s * 0.46, 0.42, 0.93, 0.05], [s * 0.49, 0.42, 1.09, 0.036], [s * 0.4, 0.42, 1.24, 0.014]], { k: 0.02 }).limb([[s * 0.3, 0.42, 0.93, 0.042], [s * 0.25, 0.42, 1.08, 0.03], [s * 0.33, 0.42, 1.22, 0.013]], { k: 0.012, c: s2 })); p.rough = b.rough; k.form(p.geo(bulk(0.021), 1.1), KIND.shell);
  }
  const lc = o.legC || s2, legs = []; for (const s of SIDES) for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.5, m = new Kit(KIND.shell), c = new Clay(lc, 0.01).limb([[0, 0, 0, 0.036], [s * 0.2, 0.17, 0, 0.042], [s * 0.4, 0.265, 0, 0.026]]).limb([[s * 0.42, 0.27, 0, 0.031], [s * 0.52, 0.17, 0, 0.026], [s * 0.565, -0.02, 0, 0.02]], { c: tinge(lc, dark, 0.4) }).limb([[s * 0.567, -0.02, 0, 0.021], [s * 0.6, -0.2, 0, 0.02], [s * 0.625, -0.345, 0, 0.017]], { c: dark }), w = c.geo(bulk(0.0215)); m.form(w, KIND.shell);
    m.form(hair(w, PLANT(sting ? 60 : 170), 0.005, [dark, '#8a7a70'], (p, n) => p[1] > -0.25 ? [n[0], n[1], n[2], 0.05] : null, i), KIND.fur); legs.push(at(m.mesh(), s * 0.15, 0.36, 0.05 - (i - 1) * 0.14)); legs.at(-1).rotation.y = s * a;
  }
  legs.forEach((m, i) => named(m, 'leg' + i)); return { root: group(k.mesh(), ...legs), legs, crawl: true, rig: crawlerRig(legs.map(m => [m.position.x, m.position.y, m.position.z, m.rotation.y]), sting) };
}
// Azhgar: a winged fire lord with glowing cracks and a burning sword.
function tyrant() {
  const p = person({ ...P.veil, wide: 1.35, skin: '#3a2226', cloth: '#2a1a1c', sleeve: '#3a2226', trim: '#c79a45', horns: '#e8dcc0', eyes: '#ffcf5a', plate: '#3d3a46', cape: null, hold: k => { grip(k, -0.14, 0.14, 0.03); blade(k, 0.16, 1.5, 0.1, 0.03, '#2b2426'); blade(k, 0.2, 1.52, 0.075, 0.034, '#ff7a2a', true); k.add(loft([[0, -0.7, 0.24, 0.012, 0.012], [0, -0.58, 0.16, 0.024, 0.03], [0, -0.46, 0.15, 0.036, 0.042], [0, -0.34, 0.16, 0.024, 0.03], [0, -0.22, 0.24, 0.012, 0.012]], 8), '#8d6a34'); } });
  const k = new Kit();
  for (const s of SIDES) {
    const bone = new Clay('#2a1a1c', 0.02), J = [s * 0.92, 1.9, -0.36], tips = [[1.62, 1.72], [1.5, 1.05], [1.18, 0.72], [0.8, 0.62], [0.42, 0.74]]; bone.limb([[s * 0.12, 1.36, -0.14, 0.055], [s * 0.45, 1.62, -0.28, 0.05], [...J, 0.042]]).limb([[...J, 0.03], [J[0], 2.03, -0.34, 0.02], [J[0] + s * 0.03, 2.12, -0.28, 0.003]], { c: '#cfc0a0' }); for (const [x, y] of tips) bone.limb([[...J, 0.032], [(J[0] + s * x) / 2 + s * 0.05, (J[1] + y) / 2 + 0.05, -0.4, 0.024], [s * x, y, -0.34, 0.006]]); k.form(bone.geo(bulk(0.024)), KIND.skin);
    const pos = [], pt = [], A = new THREE.Color('#8a2a18'), B = new THREE.Color('#2e100c'), all = [...tips, [0.14, 0.95]]; for (let i = 0; i < 5; i++) { const N = 7, M = 4, P = (t, r) => { const e = 1 - Math.sin(t * 3.1416) * 0.2 * r, x = all[i][0] + (all[i + 1][0] - all[i][0]) * t, y = all[i][1] + (all[i + 1][1] - all[i][1]) * t; return [J[0] + (s * x - J[0]) * r * e, J[1] + (y - J[1]) * r * e, -0.36 - Math.sin(t * 3.1416) * 0.07 * r]; }; for (let a = 0; a < N; a++) for (let r = 0; r < M; r++) for (const [u, v] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const t = (a + u) / N, w = (r + v) / M, c = B.clone().lerp(A, Math.sin(t * 3.14) * (0.35 + w * 0.5)); pos.push(...P(t, w)); pt.push(c.r, c.g, c.b); } }
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(pt, 3)); g.computeVertexNormals(); k.form(g, KIND.skin); }
  }
  { let r = 7; const n = () => (r = r * 16807 % 2147483647) / 2147483647; for (const [x0, y0, z] of [[-0.12, 1.32, 0.19], [0.13, 1.28, 0.19], [-0.15, 0.66, 0.255], [0.14, 0.7, 0.255]]) { let x = x0, y = y0; for (let i = 0; i < 4; i++) { const a = (n() - 0.5) * 2.2, l = 0.05 + n() * 0.04, X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; k.lit(loft([[x, y, z, 0.011 - i * 0.002, 0.009], [X, Y, z, 0.009 - i * 0.002, 0.009]], 5, 1), i % 2 ? '#ffb04a' : '#ff6a1f'); x = X; y = Y; } } }
  for (let i = 0; i < 9; i++) { const t = i / 8; k.lit(cone(0.03, 0.2 + (i % 3) * 0.05, 6), i % 2 ? '#ffcf5a' : '#ff7a2a', [Math.sin(i * 2.4) * 0.035, 1.86 - t * t * 0.42, -0.02 - Math.sin(t * 1.9) * 0.2], [-0.5 - t * 1.1, 0, Math.sin(i * 2.4) * 0.3]); } // a mane of fire
  p.root.add(named(k.mesh(), 'wings')); p.joints.wings = 'great';
  return p;
}
function snake(o) {
  const belly = '#b5a878', dark = dull(o.a, 0.45), R = i => 0.27 * (1 - (Math.min(i, 12.3) / 12.6) ** 1.6), segs = []; for (let i = 0; i < 12; i++) {
    const k = new Kit(KIND.scale), r = R(i), r1 = R(i - 0.65), r2 = R(i + 0.65), c = new Clay(o.a, 0.03).limb([[0, r1 * 0.9, 0.17, r1 * 0.92], [0, r * 0.92, 0, r], [0, r2 * 0.9, -0.17, r2 * 0.92]]);
    c.stain([0, r * 1.95, 0], [r * 0.62, r * 0.6, 0.1], dark, { soft: 0.02 }).stain([0, r * 1.98, 0], [r * 0.4, r * 0.5, 0.062], o.b, { soft: 0.02 }).both(s => c.stain([s * r, r * 0.95, 0.13], [r * 0.3, r * 0.42, 0.055], dark, { soft: 0.02, much: 0.8 })).stain([0, 0, 0], [r * 0.95, r * 0.5, 0.5], belly, { soft: 0.03 }); k.form(c.geo(bulk(0.028), 1), KIND.scale);
    if (o.fin) k.form(new Clay(o.fin, 0.01).limb([[0, r * 1.75, 0.08, 0.03], [0, r * 1.9 + 0.13, -0.03, 0.018], [0, r * 1.9 + 0.26 - i * 0.012, -0.16, 0.003]]).geo(bulk(0.019)), KIND.leaf); segs.push(at(k.mesh(), 0, 0, -i * 0.26));
  }
  const h = new Kit(KIND.scale), c = new Clay(o.a, 0.045); c.limb([[0, 0.25, -0.1, 0.215], [0, 0.42, 0.08, 0.17], [0, 0.6, 0.13, 0.14], [0, 0.72, 0.22, 0.13]]).blob([0, 0.76, 0.33], [0.165, 0.105, 0.19]).limb([[0, 0.765, 0.42, 0.095], [0, 0.735, 0.62, 0.062]]).limb([[0, 0.625, 0.3, 0.075], [0, 0.6, 0.57, 0.042]], { k: 0.018, c: tinge(o.a, belly, 0.6) }).cut([0, 0.665, 0.56], [0.13, 0.026, 0.22], { k: 0.012, c: '#5a2026' });
  c.both(s => c.limb([[s * 0.055, 0.85, 0.5, 0.022], [s * 0.115, 0.855, 0.4, 0.03], [s * 0.13, 0.82, 0.28, 0.026]], { k: 0.02 }).cut([s * 0.125, 0.8, 0.475], [0.03, 0.024, 0.034], { k: 0.012, c: '#1a120c' }).cut([s * 0.03, 0.765, 0.685], 0.01, { k: 0.005, c: '#1a120c' }).blob([s * 0.11, 0.7, 0.25], [0.07, 0.08, 0.1])).stain([0, 0.89, 0.35], [0.07, 0.08, 0.16], dark, { soft: 0.03 }).stain([0, 0.4, 0.3], [0.13, 0.3, 0.13], belly, { soft: 0.04 });
  if (!o.fin) c.blob([0, 0.5, 0.1], [0.32, 0.24, 0.07], { k: 0.07 }).both(s => c.stain([s * 0.19, 0.52, 0.02], [0.05, 0.07, 0.12], dark, { soft: 0.02 })); c.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.002; h.form(c.geo(bulk(0.0195), 1.1), KIND.scale);
  for (const s of SIDES) { h.add(ball(0.026, 1), '#d8b030', [s * 0.118, 0.8, 0.463]).add(ball(0.013, 1), '#120c06', [s * 0.13, 0.8, 0.478], [0, 0, 0], [0.5, 1.4, 0.8]).lit(ring(0.018, 0.0035, 10), '#ffe45e', [s * 0.13, 0.801, 0.477], [0, s * 0.75, 0]).form(new Clay('#e6dcc0', 0.004).limb([[s * 0.045, 0.7, 0.62, 0.013], [s * 0.046, 0.63, 0.645, 0.009], [s * 0.043, 0.575, 0.625, 0.002]]).geo(bulk(0.0105)), KIND.bone).add(cap(0.006, 0.16, 5), '#8a2030', [s * 0.012, 0.63, 0.72], [1.45, 0, -s * 0.12]); if (o.fin) { h.form(new Clay(o.fin, 0.02).limb([[s * 0.15, 0.74, 0.22, 0.036], [s * 0.3, 0.84, 0.08, 0.026], [s * 0.42, 0.98, -0.1, 0.004]]).limb([[s * 0.15, 0.7, 0.2, 0.03], [s * 0.32, 0.7, 0.04, 0.02], [s * 0.45, 0.72, -0.12, 0.004]]).blob([s * 0.27, 0.76, 0.1], [0.12, 0.09, 0.02], { rot: [0, s * 0.8, 0] }).geo(bulk(0.02)), KIND.leaf).form(new Clay('#cfc3a0', 0.008).limb([[s * 0.075, 0.85, 0.27, 0.028], [s * 0.11, 0.96, 0.16, 0.021], [s * 0.12, 1.02, 0.0, 0.003]]).geo(bulk(0.016)), KIND.bone); } }
  if (o.crown) { h.lit(gem(0.055), o.crown, [0, 0.885, 0.44], [0, 0, 0], [0.8, 1.5, 0.8]); for (const s of SIDES) antler(h, s, 0.86, 0.24, '#d8e4d0', 0.8); around(7, (x, z) => h.form(new Clay(o.fin, 0.01).limb([[x * 0.16, 0.46, 0.08 + z * 0.14, 0.035], [x * 0.3, 0.4, 0.08 + z * 0.26, 0.02], [x * 0.42, 0.46, 0.08 + z * 0.36, 0.003]]).geo(bulk(0.022)), KIND.leaf)); }
  segs[0].add(h.mesh()); segs.forEach((m, i) => named(m, 's' + i));
  return { root: group(...segs), segs, rig: snakeRig() };
}
function spectre(o) {
  const k = new Kit(), stagLord = !!o.antler, b = new Clay(o.robe, 0.06), dark = dull(o.robe, 0.5); // a torn shroud with something long dead inside
  b.limb([[0, 0.3, -0.08, 0.2], [0, 0.6, -0.03, 0.19], [0, 0.9, 0, 0.175], [0, 1.08, -0.01, 0.17]]).both(s => b.limb([[s * 0.1, 1.12, -0.02, 0.1], [s * 0.25, 1.05, 0.02, 0.085], [s * 0.31, 0.86, 0.18, 0.07], [s * 0.3, 0.84, 0.32, 0.085]])).blob([0, 1.3, -0.02], [0.185, 0.24, 0.2]).limb([[0, 1.46, -0.06, 0.09], [0, 1.52, -0.2, 0.03]]).cut([0, 1.27, 0.15], [0.125, 0.165, 0.17], { k: 0.03, c: '#0c0a12' }).both(s => b.cut([s * 0.3, 0.83, 0.42], [0.055, 0.055, 0.08], { k: 0.02, c: '#0c0a12' }));
  b.stain([0, 0.15, 0], [0.5, 0.35, 0.5], dark, { soft: 0.3 }); b.rough = (x, y, z) => Math.sin(Math.atan2(x, z + 0.05) * 11 + noise(x * 5, y * 4, z * 5) * 3) * 0.011 * Math.min(1, Math.max(0, 1.15 - y)) + Math.sin(y * 30 + x * 20) * 0.003; const g = b.geo(bulk(0.03), 1.2); k.form(g, KIND.cloth);
  k.form(hair(g, PLANT(420), 0.032, [o.robe, dark, dull(o.robe, 0.75)], ([x, y, z], n) => y < 0.42 ? [n[0] * 0.4, -1, n[2] * 0.4 - 0.25, 0.34] : null), KIND.cloth).form(hair(g, PLANT(130), 0.022, [o.robe, dark], ([x, y, z], n) => y > 0.7 && y < 0.95 && Math.abs(x) > 0.2 ? [n[0] * 0.2, -1, -0.1, 0.26] : null, 6), KIND.cloth);
  if (stagLord) { const d = new Clay('#cfc4a6', 0.025).blob([0, 1.35, 0.06], [0.085, 0.08, 0.1]).limb([[0, 1.32, 0.12, 0.06], [0, 1.2, 0.27, 0.036], [0, 1.15, 0.33, 0.026]]); d.both(s => d.limb([[s * 0.05, 1.37, 0.13, 0.02], [s * 0.078, 1.32, 0.15, 0.018]]).cut([s * 0.062, 1.325, 0.165], [0.026, 0.026, 0.04], { k: 0.01, c: '#120c0a' }).cut([s * 0.014, 1.165, 0.335], [0.009, 0.022, 0.026], { k: 0.005, c: '#120c0a' })); k.form(d.geo(bulk(0.0135), 1.2), KIND.bone); for (const s of SIDES) k.lit(ball(0.015, 1), o.eye, [s * 0.06, 1.326, 0.15]); }
  else { const f = new Kit(); bareSkull(f, { eyes: o.eye }, 0); k.join(f, [0, 1.27, 0.03], 0.72); }
  for (const s of SIDES) { const h = new Clay('#c4b898', 0.008); for (let i = 0; i < 4; i++) { const x = s * 0.3 + (i - 1.5) * 0.024; h.limb([[s * 0.3 + (i - 1.5) * 0.012, 0.83, 0.38, 0.011], [x, 0.85, 0.47, 0.0095], [x, 0.81, 0.54, 0.0085], [x, 0.75, 0.56, 0.003]]); } h.limb([[s * 0.28, 0.82, 0.38, 0.011], [s * 0.25, 0.79, 0.45, 0.008], [s * 0.255, 0.75, 0.49, 0.003]]); k.form(h.geo(bulk(0.0115)), KIND.bone); if (stagLord) antler(k, s, 1.42, 0.03, o.antler, 1.15); }
  if (o.heart) { const r = new Clay('#cfc4a6', 0.01); for (let i = 0; i < 4; i++) r.both(s => r.limb([[s * 0.02, 1.06 - i * 0.075, 0.185, 0.012], [s * 0.1, 1.05 - i * 0.075, 0.165, 0.012], [s * 0.15, 1.02 - i * 0.075, 0.09, 0.009]])); r.limb([[0, 1.07, 0.185, 0.016], [0, 0.82, 0.19, 0.012]]); k.form(r.geo(bulk(0.0145)), KIND.bone).lit(ball(0.05, 1), o.heart, [0, 0.94, 0.165]); }
  return { root: group(k.mesh(stagLord ? solidMat : ghostMat)), float: true, rig: shadeRig() };
}
const leafWings = k => { for (const s of SIDES) for (const [a, L, y] of [[0.5, 0.62, 1.32], [-0.35, 0.44, 1.2]]) k.add(loft([[0, 0, 0, 0.02, 0.006], [s * L * 0.4, 0, -0.04, 0.012, 0.11], [s * L * 0.75, 0, -0.1, 0.012, 0.085], [s * L, 0, -0.18, 0.004, 0.006]], 6, 2), a > 0 ? '#7da84a' : '#5f8a3a', [s * 0.05, y, -0.15], [0, 0, s * a]); };
const bloom = (k, r, c) => { for (const [n, q, t] of [[7, 1, 0.5], [5, 0.62, 0.95]]) around(n, (x, z, a) => k.add(loft([[0, 0, 0, r * 0.1, 0.012], [0, 0, r * 0.7 * q, r * 0.36 * q, 0.014], [0, 0, r * 1.5 * q, r * 0.05, 0.005]], 6, 2), q < 1 ? tinge(c, '#ffffff', 0.3) : c, [0, 0.8, -0.44], [-t, a, 0].map((v, i) => i === 1 ? a : v)), q); k.lit(ball(r * 0.24, 1), '#ffe9a0', [0, 0.86, -0.44]); };
// A round shield on the left arm.
const shielded = (p, c, r) => { const k = new Kit().add(cyl(r, r, 0.045, 22), c, [0, 0, 0], [1.571, 0, 0]).add(ring(r, 0.026, 24), '#7d7f86').add(ball(r * 0.26, 1), '#7d7f86', [0, 0, 0.025]); for (let i = 0; i < 6; i++) k.add(ball(0.015, 0), '#c9ced2', [Math.cos(i * 1.047) * r * 0.75, Math.sin(i * 1.047) * r * 0.75, 0.03]); p.root.add(named(at(k.mesh(), -0.33, 0.9, 0.31), 'shield')); p.joints.shield = p.joints.short ? [-0.33, 0.6, 0.31] : [-0.33, 0.9, 0.31]; return p; };
const halberd = held('pole', k => { grip(k, -0.15, 0.25, 0.031); k.add(cyl(0.024, 0.03, 1.9, 9), '#5e432b', [0, -0.46, 0.4], [1.571, 0, 0]).add(cone(0.035, 0.34, 6), '#c9ced2', [0, -0.46, 1.5], [1.571, 0, 0]).add(cyl(0.042, 0.042, 0.24, 9), '#7f909b', [0, -0.46, 1.18], [1.571, 0, 0]).add(cone(0.035, 0.24, 6), '#a9b0b5', [0, -0.61, 1.18], [3.14, 0, 0]).add(loft([[0, -0.43, 1.18, 0.022, 0.06], [0, -0.3, 1.18, 0.014, 0.12], [0, -0.2, 1.18, 0.002, 0.2]], 12, 3), '#a9b0b5'); });
// War horse: the four-legged body with a long head, a saddle cloth and, for the heavy ones, plates.
const aim = (g, x, y, z) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize())));
function tusks(b, m = 1) { let q = [0, 0, 0]; const P = b.g.attributes.position.array; for (let i = 0; i < P.length; i += 3) if (P[i + 2] > q[2]) q = [P[i], P[i + 1], P[i + 2]]; for (const s of SIDES) { const p = b.near(s * 0.09, q[1] - 0.06, q[2] - 0.1), t = new Clay('#d3c7a4', 0.008).limb([[p[0] - s * 0.015, p[1], p[2], 0.015 * m], [p[0] + s * 0.035 * m, p[1] + 0.01, p[2] + 0.03 * m, 0.014 * m], [p[0] + s * 0.05 * m, p[1] + 0.07 * m, p[2] + 0.045 * m, 0.009 * m], [p[0] + s * 0.03 * m, p[1] + 0.13 * m, p[2] + 0.03 * m, 0.002]]); b.k.form(t.geo(bulk(0.0105)), KIND.bone); } }
const horse = ({ cloth, armor, ...o }) => {
  const b = animal('horse', { size: 0.97, coat: 0, maneL: 0.2, flow: true, ...o }), k = b.k, { J } = b, y = J.body[1], d = [J.head[1] - J.neck[1], J.head[2] - J.neck[2]], l = Math.hypot(...d), along = (y, z) => ((y - J.neck[1]) * d[0] + (z - J.neck[2]) * d[1]) / l;
  const sz = J.chest[2] - 0.12, free = (H, i) => (1 - (H[i] + H[i + 1] + H[i + 2] + H[i + 3]) / 170 - H.tail[i / 4] / 128) * 0.25;
  if (cloth) { const f = (x, q, z, H, i) => Math.min(J.neck[2] - 0.12 - z, z - J.rear[0][2] - 0.02, q - y + 0.2, free(H, i)); b.on(f, 0.012, cloth, KIND.cloth); b.on((...a) => Math.min(f(...a), 0.028 - f(...a)), 0.018, '#caa04a', KIND.cloth); }
  if (armor) { b.on((x, q, z, H, i) => Math.min(z - J.neck[2] + 0.1, 0.3 - along(q, z), free(H, i)), 0.026, armor, KIND.metal); b.on((x, q, z) => Math.min(z - J.head[2] - 0.06, q - J.head[1] + 0.02 + (z - J.head[2]) * 1.05), 0.014, armor, KIND.metal); k.add(cone(0.022, 0.2, 9), '#caa85a', [0, J.head[1] + 0.06, J.head[2] + 0.17], [0.9, 0, 0]); }
  else for (const [a, w] of [[0.03, 0.012], [0.2, 0.012]]) b.on((x, q, z) => Math.min(w - Math.abs(z - J.head[2] - a - (J.head[1] - q) * 0.35), q - J.neck[1] - 0.12), 0.007, '#3a261a', KIND.hide); // bridle
  b.on((x, q, z) => 0.028 - Math.abs(z - sz), 0.028, '#3f2a1c', KIND.hide); b.on((x, q, z) => Math.min(0.22 - Math.abs(z - sz + 0.02), q - y - 0.02 + (z - sz) * (z - sz) * 2), 0.036, '#5a3a26', KIND.hide); // girth and saddle
  const c = b.crest(sz), r = b.crest(sz - 0.2); k.kind = KIND.hide; k.add(loft([[0, c + 0.075, sz + 0.17, 0.05, 0.02], [0, c + 0.028, sz + 0.07, 0.085, 0.026], [0, c + 0.028, sz - 0.08, 0.115, 0.026], [0, r + 0.075, sz - 0.2, 0.12, 0.022]], few(14), 4), '#5a3a26'); return b.done(k); };
// A walking tree: bark all over, roots for toes, a face in the trunk and a crown of leaves.
function treant(old) {
  const bark = old ? '#4f463a' : '#64503a', dark = dull(bark, 0.5), leaf = old ? ['#8a7a34', '#a5682c', '#6b7a34'] : ['#5f8a3a', '#7da84a', '#4a6e30'], k = new Kit(), c = new Clay(bark, 0.07), grain = (x, y, z) => Math.sin(Math.atan2(x, z) * 13 + noise(x * 5, y * 3, z * 5) * 6) * 0.012 + noise(x * 16, y * 5, z * 16) * 0.012;
  c.limb([[0, 0.72, 0, 0.21], [0, 1.05, 0.01, 0.25], [0, 1.4, 0, 0.27], [0, 1.7, -0.03, 0.2]]).both(s => { c.limb([[s * 0.14, 1.5, 0, 0.15], [s * 0.33, 1.46, 0, 0.11]]).limb([[s * 0.08, 1.75, -0.04, 0.1], [s * 0.2, 1.98, -0.08, 0.06], [s * 0.36, 2.18, -0.05, 0.03]]).limb([[s * 0.02, 1.8, -0.05, 0.08], [s * 0.04, 2.1, -0.1, 0.05], [-s * 0.06, 2.32, -0.02, 0.022]]).limb([[s * 0.02, 1.56, 0.22, 0.035], [s * 0.13, 1.59, 0.2, 0.04], [s * 0.2, 1.55, 0.12, 0.03]], { k: 0.03 }).cut([s * 0.092, 1.49, 0.24], [0.05, 0.034, 0.07], { k: 0.015, c: '#1a120c' }); });
  c.limb([[0, 1.5, 0.25, 0.035], [0, 1.38, 0.3, 0.05]], { k: 0.03 }).cut([0, 1.24, 0.27], [0.12, 0.028, 0.09], { k: 0.015, c: '#1a120c' }).stain([0, 0.75, 0.1], [0.3, 0.12, 0.3], '#5f7a34', { soft: 0.12, much: 0.7 }).stain([-0.15, 1.65, 0], [0.18, 0.12, 0.3], '#5f7a34', { soft: 0.1, much: 0.7 }); c.rough = grain; const g = c.geo(bulk(0.032), 1.3); k.form(g, KIND.wood);
  for (const s of SIDES) k.lit(ball(0.02, 1), old ? '#ffb545' : '#d8ff8a', [s * 0.092, 1.488, 0.245]); k.form(hair(g, PLANT(old ? 1100 : 1700), 0.04, leaf, ([x, y, z], n) => y > 1.74 ? [n[0], n[1] * 0.6 + 0.2, n[2], 0.17] : null), KIND.leaf); for (const [x, y, z, r, i] of [[0, 2.25, -0.05, 0.36, 1], [0.34, 2.12, -0.02, 0.26, 2], [-0.34, 2.12, -0.04, 0.26, 3], [0.02, 2.05, -0.3, 0.27, 4]]) k.add(leafage(r, old ? 70 : 110, 0.15, i), leaf[i % 3], [x, y, z]); k.form(hair(g, PLANT(140), 0.02, ['#6f8a3c', '#8a9a4a'], ([x, y, z], n) => y > 0.8 && y < 1.2 && z > -0.1 ? [n[0] * 0.3, -1, n[2] * 0.3, 0.24] : null, 6), KIND.leaf);
  const limb = s => { const m = new Kit(), a = new Clay(bark, 0.04).limb([[0, 0.0, 0, 0.1], [s * 0.05, -0.3, 0.02, 0.075], [s * 0.02, -0.62, 0.1, 0.095]]).limb([[s * 0.03, -0.16, 0, 0.05], [s * 0.18, -0.02, -0.06, 0.018]]); for (let i = -1; i <= 1; i++) a.limb([[s * 0.02 + i * 0.045, -0.64, 0.12, 0.042], [s * 0.02 + i * 0.075, -0.78, 0.16, 0.03], [s * 0.02 + i * 0.07, -0.89, 0.1, 0.02]], { k: 0.02 }); a.rough = grain; const q = a.geo(bulk(0.028), 1.2); m.form(q, KIND.wood).form(hair(q, PLANT(60), 0.07, leaf, ([x, y], n) => y > -0.2 ? [n[0], n[1] + 0.3, n[2], 0.13] : null, 3), KIND.leaf); return at(m.mesh(), s * 0.42, 1.46, 0); };
  const l = limb(-1), arm = limb(1); l.rotation.set(-0.3, 0, -0.12); arm.rotation.x = -0.9;
  const legs = SIDES.map(s => { const m = new Kit(), a = new Clay(bark, 0.05).limb([[0, 0.1, 0, 0.13], [0, -0.3, 0.02, 0.1], [0, -0.6, 0, 0.12]]); for (const [x, z] of [[-0.12, 0.13], [0.02, 0.2], [0.14, 0.1], [-0.08, -0.14], [0.1, -0.13]]) a.limb([[x * 0.4, -0.58, z * 0.4, 0.06], [x, -0.71, z, 0.035], [x * 1.5, -0.74, z * 1.5, 0.018]], { k: 0.03 }); a.rough = grain; m.form(a.geo(bulk(0.03), 1.2), KIND.wood); return at(m.mesh(), s * 0.14, 0.76, 0); });
  named(l, 'arm0'); named(arm, 'arm1'); legs.forEach((m, i) => named(m, 'leg' + i));
  return { root: group(k.mesh(), l, arm, ...legs), legs, arm, joints: { hip: [0.14, 0.76], knee: 0.46, ankle: 0.14, sh: [0.42, 1.46, 0], elbow: 0.31, wrist: 0.62, neck: 1.74, spine: 0.95, chest: 1.2, thick: 0.5, carry: 'bare', tree: true } };
}
const CREEP = {
  rat: () => beast({ fur: '#6e5f54', muzzle: [0.85, 0.72], coat: 0.055, bulk: 1.05, stout: 0.8, leg: 0.22, ear: 0.16, tail: 0.95, tailW: 0.05, tailC: '#c98f86', snout: '#c98f86', eye: '#ff6a4d' }),
  wolf: () => { const b = animal('dog', { plain: 0.3, size: 1.06, fur: '#7d7c7a', coat: 0.1, brush: 1.5, mane: '#4d535b', maneL: 0.13, muzzle: [1.12, 1], eye: '#ffc860' }); return b.done(b.k); },
  boar: () => { const b = animal('pig', { size: 0.88, bulk: 1.02, hump: 1.1, fur: '#5e483a', coat: 0.09, mane: '#241a15', maneL: 0.17, back: true, muzzle: [1.35, 0.95] }); tusks(b); return b.done(b.k); },
  stag: () => { const b = animal('deer', { size: 1.06, fur: '#8a6a48', coat: 0.035, mane: '#5a4632', maneL: 0.09, antler: '#cfc6a8', eye: '#b7ff6a' }); return b.done(b.k); },
  runner: () => { // lean hound with an ember mane and wind-cut fins
const b = animal('dog', { size: 1.08, legs: 1.1, bulk: 0.88, fur: '#5a4640', coat: 0.04, brush: 1.6, mane: '#d8562a', maneL: 0.17, back: true, eye: '#ffd05a' }), k = b.k;
    for (const s of SIDES) for (let i = 0; i < 3; i++) { const q = b.near(s * 0.3, b.J.body[1] + 0.03, b.J.chest[2] + 0.1 - i * 0.2); k.lit(cone(0.022, 0.26 - i * 0.04, 4), '#ff8a3a', [q[0], q[1], q[2] - 0.08], [-1.95, 0, s * 0.25], [1, 1, 0.4]); }
    return b.done(k); },
  ram: () => { // iron-shod ram: curled horns, a brow plate and banded flanks
const b = animal('goat', { bulk: 1.18, fur: '#a39a8a', coat: 0.11, hairs: 9500, mane: '#6a6256', stout: 1.25, eye: '#7fe0ff', drop: (u, v) => u < 0.2 && v > 0.63 && v < 0.79 }), k = b.k, { J } = b, y = J.head[1] + 0.08, z = J.head[2] + 0.04;
    const horn = new Clay('#b8a478', 0.008); horn.both(q => { const P = []; for (let i = 0; i <= 14; i++) { const a = 1.15 + i * 0.4, r = 0.17 - i * 0.0072; P.push([q * (0.055 + i * 0.016), y - 0.05 + Math.sin(a) * r, z - 0.1 + Math.cos(a) * r, 0.044 - i * 0.0028]); } horn.limb(P); }); horn.rough = (a, b, c) => Math.sin(Math.atan2(b - y, c - z + 0.1) * 24) * 0.004; k.form(horn.geo(bulk(0.0155), 1.1), KIND.bone);
    for (const at of [J.chest[2] - 0.02, J.rump[2] + 0.1]) b.on((x, q, w) => 0.034 - Math.abs(w - at), 0.045, '#5d5a58', KIND.metal); for (const s of SIDES) { const q = b.near(s * 0.4, J.body[1], J.chest[2] - 0.02); k.lit(gem(0.03), '#7fe0ff', [q[0] + s * 0.05, q[1], q[2]], [0, 0, 0], [0.6, 1.5, 0.8]); }
    return b.done(k); },
  greymaw: () => { const b = animal('pig', { size: 1.06, bulk: 1.12, stout: 1.35, hump: 1.5, fur: '#6b6663', coat: 0.12, mane: '#a7a19a', maneL: 0.17, back: true, muzzle: [1.35, 1.1] }); tusks(b, 1.4); return b.done(b.k); },
  raven: () => flyer({ fur: '#2a2c38', wing: '#393d4f', beak: true }),
  bat: () => flyer({ fur: '#5a3f4d', wing: '#7c5265' }),
  spider: () => crawler({ shell: '#3e3547', eye: '#ff5d47', mark: '#e8543f' }),
  spiderling: () => crawler({ shell: '#6a5b78', eye: '#ff5d47' }),
  skitter: () => crawler({ shell: '#4c2438', shell2: '#74344e', eye: '#ffe45e', mark: '#ff9a3d' }),
  scorpion: () => crawler({ shell: '#4e4840', shell2: '#746a5c', eye: '#c4ff5e', sting: true }),
  serpent: () => snake({ a: '#5e6440', b: '#95935c' }),
  wyrm: () => snake({ a: '#2f6472', b: '#418896', fin: '#b9e0d2' }),
  raider: () => person({ ...P.ogre, skin: '#767454', sleeve: '#767454', cloth: '#3f2e2a', plate: '#5d5a58', hold: club }),
  gorrund: () => person({ ...P.ogre, skin: '#8c6a54', sleeve: '#8c6a54', cloth: '#2f2430', plate: '#4b4e55', horns: BONE, eyes: '#ff9a3d', cape: '#7a2a24', hold: club }),
  ghost: () => spectre({ robe: '#b9cfdb', eye: '#7ff5ff' }),
  outcast: () => person({ ...P.elf, cloth: '#5a2f3b', cape: '#2e1a24', hair: '#3a3340', skin: '#c9b0a6', eyes: '#ff6f9c', hold: spear('#c9ced2', 1.2) }),
  oathless: () => person({ ...P.human, cloth: '#2f3138', helm: '#54575f', plate: '#54575f', trim: '#7d7f86', eyes: '#ff5d47', skin: '#77706a', hold: sword }),
  aldous: () => person({ ...P.human, cloth: '#241f2b', helm: '#3d3a46', plate: '#6b6474', plume: '#d8453c', cape: '#7a1f27', eyes: '#ff5d47', skin: '#6d6663', hold: sword }),
  imp: () => person({ ...P.veil, face: 'goblin', skin: '#d0572f', cloth: '#6e2a22', cape: null, hold: k => k.lit(ball(0.085, 2), '#ffb84d', [0, -0.6, 0.06]).lit(cone(0.055, 0.17, 8), '#ff8a2a', [0, -0.6, 0.17], [1.571, 0, 0]) }),
  ithrune: () => snake({ a: '#4b3a78', b: '#6a56a0', fin: '#7fe0c8', crown: '#9cf5e0' }),
  grull: () => person({ ...P.ogre, twin: true, wide: 1.7, skin: '#7b8581', sleeve: '#7b8581', legs: '#6c7b72', cloth: '#5a2a24', plate: IRON, horns: BONE, eyes: '#ffcf5a', cape: '#3a2a22', hold: club }),
  azhgar: tyrant,
  // --- Elf foes
  sprite: () => { const p = person({ ...P.elf, skin: '#c9c79a', cloth: '#5d7a35', cape: null, hair: '#8a4a24', trim: '#d9c27a', legs: '#6a5a3a', hold: k => { grip(k, -0.08, 0.1, 0.02); blade(k, 0.1, 0.55, 0.035, 0.01, '#aeb6bb'); } }), k = new Kit(KIND.leaf); leafWings(k); p.root.add(named(k.mesh(), 'wings')); p.joints.wings = 'leaf'; return p; },
  hawk: () => flyer({ fur: '#7d5836', wing: '#b08a5a', beak: true, eye: '#ffe45e', bill: '#3a3226' }),
  lynx: () => { const b = animal('dog', { plain: 0.3, size: 0.98, fur: '#b4b1a4', coat: 0.075, muzzle: [0.5, 1.15], eye: '#8ff0d8', mane: '#d8d4c6', maneL: 0.07 }), k = b.k; for (const s of SIDES) { const [x, y, z] = b.tip(s); k.add(cone(0.011, 0.12, 5), '#1d1a18', [x, y + 0.04, z], [-0.2, 0, -s * 0.2]); } return b.done(k); },
  treant: () => treant(), elder: () => treant(true),
  dryad: () => spectre({ robe: '#7fb58c', eye: '#e6ff9a' }),
  moonling: () => person({ ...P.elf, skin: '#d9d4e6', hair: '#e8ecf4', cloth: '#3f4f8a', cape: '#25305e', trim: '#dfe5e8', eyes: '#9fe0ff', hold: k => k.lit(ball(0.095, 2), '#cfe8ff', [0, -0.62, 0.06]).add(ring(0.14, 0.01, 18), '#c9ced2', [0, -0.62, 0.06], [1.2, 0.4, 0]) }),
  thornling: () => { const c = crawler({ shell: '#54692f', shell2: '#7c7a3a', legC: '#5a4a2c', mark: '#d8577f', eye: '#ffe45e' }), k = new Kit(KIND.leaf); bloom(k, 0.17, '#d8577f'); c.root.add(k.mesh()); return c; },
  thornbud: () => crawler({ shell: '#6f8a3c', legC: '#5a4a2c', eye: '#ffe45e' }),
  thornqueen: () => { const c = crawler({ shell: '#3f5a2c', shell2: '#6a6a34', legC: '#4a3a24', mark: '#ffb0c8', eye: '#ffe45e' }), k = new Kit(KIND.leaf); bloom(k, 0.3, '#e0486f'); c.root.add(k.mesh()); return c; },
  ysmere: () => { const p = person({ ...P.elf, skin: '#e2c9b4', hair: '#e8e4da', cloth: '#2c4a48', cape: '#7fa89a', plate: '#a9b0b5', trim: '#caa85a', eyes: '#9cf5e0', hold: spear('#dfe5e8', 1.8) }), k = new Kit(); around(7, (x, z, a, i) => { if (z > -0.4) k.add(cone(0.017, 0.2 + (i % 2) * 0.09, 5), '#c9ced2', [x * 0.2, 2.03, z * 0.21 - 0.02], [z * 0.3, 0, -x * 0.3]); }); k.add(ring(0.2, 0.017, 24), '#caa85a', [0, 1.94, -0.01], [1.45, 0, 0]); p.root.add(fitHead(k).mesh()); return p; },
  // --- Human foes
  terrier: () => { const b = animal('dog', { size: 0.68, legs: 0.8, bulk: 1.05, fur: '#b88a58', coat: 0.05, muzzle: [0.85, 1.05] }); return b.done(b.k); },
  hound: () => { const b = animal('dog', { size: 1.08, fur: '#6a5442', coat: 0.022, muzzle: [1.1, 1.12] }), k = b.k, { J } = b, d = [J.head[1] - J.neck[1], J.head[2] - J.neck[2]], l = Math.hypot(...d), t = (y, z) => ((y - J.neck[1]) * d[0] + (z - J.neck[2]) * d[1]) / l, mid = [0, (J.head[1] + J.neck[1]) / 2, (J.head[2] + J.neck[2]) / 2]; const c = b.on((x, y, z) => 0.03 - Math.abs(t(y, z) - l * 0.42), 0.02, '#8e2f2b', KIND.hide).attributes, P = c.position.array, N = c.normal.array; for (let i = 0; i < 9; i++) { const a = i * 0.698, u = [Math.sin(a), Math.cos(a) * d[1] / l, -Math.cos(a) * d[0] / l]; let q = 0, m = -9; for (let e = 0; e < P.length; e += 3) { const w = (P[e] * u[0] + (P[e + 1] - mid[1]) * u[1] + (P[e + 2] - mid[2]) * u[2]) - Math.abs(t(P[e + 1], P[e + 2]) - l * 0.42) * 3; if (w > m) { m = w; q = e; } } k.add(aim(cone(0.013, 0.06, 7), N[q], N[q + 1], N[q + 2]), '#8d949a', [P[q], P[q + 1], P[q + 2]]); } for (const z of [J.chest[2] + 0.02]) b.on((x, y, q) => 0.022 - Math.abs(q - z), 0.022, '#4a3222', KIND.hide); return b.done(k); },
  falcon: () => flyer({ fur: '#5b5f6b', wing: '#8d8f98', beak: true, eye: '#ffcf5a', bill: '#c79a45' }),
  dove: () => flyer({ beats: 3.4, glide: 0.5, fur: '#a7abb5', wing: '#d9dce2', beak: true, eye: '#ff8a5a', bill: '#6a5a58' }),
  levy: () => shielded(person({ ...P.human, plate: null, cloth: '#7a5a34', sleeve: '#8a7a5c', trim: '#6a5236', helm: '#7f909b', boots: '#4a3626', bracer: '#5a3f28', eyes: null, hold: spear('#c9ced2', 1.4) }), '#8e2f2b', 0.34),
  halberd: () => person({ ...P.human, wide: 1.3, cloth: '#35507a', sleeve: '#35507a', trim: '#e9b949', plume: '#e9b949', hold: halberd }),
  bray: () => shielded(person({ ...P.human, wide: 1.25, cloth: '#2f5a3a', helm: '#7f909b', plate: '#7f909b', plume: '#dfe5e8', cape: '#2f5a3a', hold: sword }), '#2f5a3a', 0.36),
  odo: () => person({ ...P.human, wide: 1.28, cloth: '#7a1f27', helm: '#caa85a', plate: '#caa85a', trim: '#dfe5e8', plume: '#d8453c', cape: '#8e2f2b', hold: halberd }),
  charger: () => horse({ fur: '#6b4630', mane: '#2a1c14' }), courier: () => horse({ fur: '#c4b69e', mane: '#e8e2d0', legs: 1.06, bulk: 0.9, cloth: '#a87a2c' }),
  destrier: () => horse({ fur: '#4a4440', mane: '#1f1a18', bulk: 1.12, cloth: '#7a2622', armor: '#8d9092' }),
  cart: () => { // a roofed ram on wheels
    const k = new Kit(); for (const q of SIDES) { k.add(box(0.09, 0.1, 1.5), '#5e432b', [q * 0.32, 0.4, 0]); for (let i = 0; i < 6; i++) k.add(box(0.05, 0.52, 0.225), i % 2 ? '#8a6b4c' : '#74563a', [q * (0.36 - 0.0), 0.68, -0.6 + i * 0.24], [0, 0, q * 0.06]); for (let i = 0; i < 6; i++) k.add(box(0.5, 0.045, 0.25), i % 2 ? '#6b4a2f' : '#7d5a3a', [q * 0.2, 1.05, -0.625 + i * 0.25], [0, 0, -q * 0.62]); k.add(box(0.52, 0.05, 0.07), '#54575f', [q * 0.2, 1.075, 0.5], [0, 0, -q * 0.62]).add(box(0.52, 0.05, 0.07), '#54575f', [q * 0.2, 1.075, -0.5], [0, 0, -q * 0.62]); }
    k.add(cyl(0.1, 0.1, 1.7, 12), '#5e432b', [0, 0.62, 0.22], [1.571, 0, 0]).add(ring(0.105, 0.022, 14), '#54575f', [0, 0.62, 0.75]).add(lathe([[0.13, 0], [0.15, 0.08], [0.13, 0.2], [0.05, 0.34], [0, 0.36]], 12), '#54575f', [0, 0.62, 0.98], [1.571, 0, 0]).add(box(0.03, 0.42, 0.3), '#b23a34', [0, 1.42, -0.5]).add(cyl(0.018, 0.018, 0.5, 5), '#c9a873', [0, 0.93, -0.3]).add(cyl(0.018, 0.018, 0.5, 5), '#c9a873', [0, 0.93, 0.42]).add(cyl(0.018, 0.018, 0.6, 6), '#5e432b', [0, 1.4, -0.34]);
    const wheels = [[-1, 0.48], [1, 0.48], [-1, -0.48], [1, -0.48]].map(([q, z]) => { const w = new Kit(); w.add(ring(0.245, 0.04, 22), '#6b4a2f', [0, 0, 0], [0, 1.571, 0]).add(ring(0.28, 0.014, 22), '#54575f', [0, 0, 0], [0, 1.571, 0], [1, 1, 2.6]).add(cyl(0.065, 0.065, 0.13, 10), '#4a3222', [0, 0, 0], [0, 0, 1.571]); for (let i = 0; i < 4; i++) w.add(box(0.035, 0.48, 0.045), '#7d5a3a', [0, 0, 0], [i * 0.785, 0, 0]); return at(w.mesh(), q * 0.45, 0.3, z); });
    return { root: group(k.mesh(), ...wheels), wheels, roll: 1 / 0.33 }; },
  // --- Ogre foes
  runt: () => person({ ...P.ogre, skin: '#8f9a5a', sleeve: '#8f9a5a', cloth: '#6a4128', bald: true, hold: k => k.add(lathe([[0.035, -0.12], [0.04, 0.1], [0.075, 0.42], [0.06, 0.52], [0, 0.54]], 9), '#6d4c30', [0, -0.46, 0], [1.571, 0, 0]) }),
  vulture: () => flyer({ fur: '#352c28', wing: '#5a4a3e', beak: true, eye: '#ffb545', bill: '#cdbf98', bald: '#b57a6a' }),
  hyena: () => { const b = animal('dog', { plain: 0.25, size: 0.98, hump: 1, bulk: 1.05, fur: '#a58a60', coat: 0.05, muzzle: [0.9, 1.25], mane: '#3a2c20', maneL: 0.12, back: true, eye: '#ffb545', tone: (x, y, z, c) => { if (noise(x * 15 + 5, y * 15, z * 15) > 0.56 && y > 0.3 && z < 0.75) for (let i = 0; i < 3; i++) c[i] *= 0.35; } }); return b.done(b.k); },
  boulder: () => { // rolls down the road, iron-bound and spiked
    const k = new Kit(); k.add(boulder(0.54, 5, 3), '#77736b').add(ring(0.55, 0.045, 26), '#4b4e55').add(ring(0.55, 0.045, 26), '#4b4e55', [0, 0, 0], [0, 1.571, 0]); for (let i = 0; i < 16; i++) { const y = 1 - 2 * (i + 0.5) / 16, a = i * 2.4, r = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); k.add(cone(0.062, 0.26, 8), i % 3 ? '#7d848a' : BONE, v.clone().multiplyScalar(0.58).toArray(), [e.x, e.y, e.z]); }
    const w = at(k.mesh(), 0, 0.62, 0); return { root: group(w), wheels: [w], roll: 1 / 0.62 }; },
  bogshaman: () => person({ ...P.ogre, skin: '#5f7a5c', sleeve: '#5f7a5c', cloth: '#4a5a2c', cape: '#3a4a2a', beard: '#a8b07a', horns: BONE, eyes: '#c4ff5e', hold: staff('#b8ff6a') }),
  mire: () => person({ ...P.ogre, skin: '#6a7f74', sleeve: '#6a7f74', cloth: '#5a3a5a', cape: '#2f3f38', beard: '#d8d4b8', horns: '#c8bfa8', eyes: '#c4ff5e', plate: '#54575f', hold: staff('#b8ff6a') }),
  // --- Devil & Ghost foes
  lantern: () => { const h = new Kit().add(lathe([[0.36, 0.24], [0.26, 0.4], [0.06, 0.54]], 8), '#352c40').add(lathe([[0.1, -0.5], [0.29, -0.38], [0.32, -0.3]], 8), '#352c40').add(ring(0.08, 0.022, 12), '#caa85a', [0, 0.62, 0]); around(6, (x, z) => h.add(cyl(0.017, 0.017, 0.58, 5), '#352c40', [x * 0.3, -0.02, z * 0.3])); const q = new Kit(); bareSkull(q, { eyes: '#c9a6ff' }, 0); h.join(q, [0, 0.02, 0], 0.92); h.lit(ball(0.085, 1), '#b58cf0', [0, -0.27, 0]).form(hair(new Clay('#4a3a66', 0.02).blob([0, -0.42, 0], [0.24, 0.05, 0.24]).geo(Math.min(0.045, bulk(0.03))), PLANT(150), 0.035, ['#4a3a66', '#352c40'], (p, n) => [n[0] * 0.3, -1, n[2] * 0.3 - 0.5, 0.5]), KIND.cloth); return { root: group(h.mesh()) }; },
  acolyte: () => person({ ...P.veil, skin: '#b9a6b8', horns: null, cloth: '#4a2f66', hood: '#3a2452', cape: '#2a1a3e', eyes: '#d8b0ff', hold: k => k.add(cyl(0.03, 0.035, 0.22, 9), '#e8dfca', [0, -0.5, 0.06], [0.9, 0, 0]).lit(cone(0.035, 0.13, 8), '#c9a6ff', [0, -0.42, 0.2], [0.9, 0, 0]) }),
  boneguard: () => shielded(person({ ...P.human, skin: BONE, sleeve: '#3a3440', cloth: '#3a2a4f', trim: '#7d7f86', helm: '#5d5a58', plate: '#5d5a58', bracer: '#5d5a58', legs: '#4a4450', eyes: '#c9a6ff', hold: sword }), '#3a2a4f', 0.3),
  tormentor: () => person({ ...P.veil, wide: 1.3, skin: '#8f3a4a', sleeve: '#8f3a4a', cloth: '#2a2233', horns: '#1f1826', plate: '#3d3a46', cape: null, hold: axe }),
  // --- Alchemist foes
  slime: () => { // a wobbling heap of acid with its last meal inside
    const k = new Kit(KIND.eye), c = new Clay('#6f8f2a', 0.07).blob([0, 0.2, 0], [0.46, 0.2, 0.44]).blob([0, 0.44, 0.02], [0.34, 0.34, 0.33]).blob([0.04, 0.76, -0.02], [0.16, 0.15, 0.16]).blob([0.05, 0.93, -0.06], [0.05, 0.08, 0.05]); around(8, (x, z, a, i) => c.blob([x * 0.44, 0.09, z * 0.42], [0.12 + i % 3 * 0.025, 0.09, 0.12]));
    c.stain([0, 0.05, 0], [0.7, 0.12, 0.7], '#38500f', { soft: 0.1 }).stain([-0.1, 0.72, 0.2], [0.14, 0.1, 0.14], '#a8c04a', { soft: 0.04 }); k.form(c.geo(bulk(0.028), 1.2), KIND.eye); around(5, (x, z, a, i) => k.add(ball(0.035 + i % 2 * 0.018, 2), '#a9c25a', [x * (0.35 - i * 0.045), 0.42 + i * 0.09, z * (0.33 - i * 0.045)]), 1.9);
    k.kind = null; k.add(cap(0.03, 0.26, 6), '#e8dcc0', [0.3, 0.55, 0.06], [0.3, 0, -0.9]).add(ball(0.05, 1), '#e8dcc0', [0.44, 0.65, 0.1]); return { root: group(k.mesh()) };
  },
  droplet: () => { const k = new Kit(KIND.eye), c = new Clay('#64851f', 0.06).blob([0, 0.22, 0], [0.32, 0.22, 0.32]).blob([0, 0.42, 0], [0.17, 0.2, 0.17]).blob([0, 0.62, -0.03], [0.05, 0.09, 0.05]).stain([0, 0.05, 0], [0.5, 0.1, 0.5], '#38500f', { soft: 0.1 }); k.form(c.geo(bulk(0.026), 1.2), KIND.eye); return { root: group(k.mesh()) }; },
  moth: () => { const b = flyer({ beats: 4, fur: '#b8a878', wing: '#8fae4a', moth: true, eye: '#ffb03a' }), k = new Kit(); for (const s of SIDES) { curl(k, [[s * 0.05, 0.24, 0.42, 0.014], [s * 0.14, 0.42, 0.52, 0.011], [s * 0.26, 0.5, 0.6, 0.003]], '#d8c08a', 5); for (let i = 1; i < 4; i++) k.add(cone(0.012, 0.09, 4), '#d8c08a', [s * (0.05 + i * 0.045), 0.27 + i * 0.065, 0.43 + i * 0.04], [0.9, 0, -s * 1.2]); } k.lit(ball(0.085, 1), '#c8ff5a', [0, -0.06, -0.2], [0, 0, 0], [1, 0.9, 1.5]); b.root.add(k.mesh()); return b; },
  homunculus: () => { const p = person({ skin: '#8fb06a', sleeve: '#8fb06a', cloth: '#6a5a40', trim: '#b8683a', legs: '#7a9a58', boots: '#7a9a58', bracer: '#b8683a', ears: true, face: 'goblin', wide: 0.9, dome: 1.12, eyes: '#ffe04a', hold: k => { for (let i = -1; i <= 1; i++) curl(k, [[i * 0.025, -0.46, 0.03, 0.018], [i * 0.04, -0.55, 0.1, 0.014], [i * 0.045, -0.6, 0.2, 0.003]], '#e8dcc0', 5); } }), k = new Kit(); flask(k, [0, 1.02, -0.27], 1.9, ACID); k.add(ring(0.17, 0.02, 20), '#5e4430', [0, 1.16, -0.1], [1.571, 0, 0], [1, 1.25, 1]); p.root.add(k.mesh()); return p; },
  adept: () => mask(person({ ...P.mage, cloth: '#3a4a46', hood: '#2c3a38', cape: '#24302e', hair: null, hold: vialInHand('#c86aff') }), { eyes: '#ffb03a', color: '#d8ccb0' }),
  golem: () => { flesh = KIND.metal; const p = person({ skin: '#4f9a86', cloth: '#4f7a6c', sleeve: '#4f7a6c', trim: '#e9b949', helm: '#b8683a', plate: '#b8683a', bracer: '#b8683a', boots: '#7a4630', fringe: '#7a4630', eyes: '#d8ff4a', plain: true, wide: 1.4 }), k = new Kit(); flesh = KIND.skin; k.lit(ball(0.1, 2), ACID, [0, 1.24, 0.215], [0, 0, 0], [1, 1, 0.5]).add(ring(0.105, 0.025, 18), BRASS, [0, 1.24, 0.225]); for (const s of SIDES) { k.add(cyl(0.05, 0.06, 0.46, 9), '#b8683a', [s * 0.14, 1.52, -0.2]).add(ring(0.055, 0.016, 12), BRASS, [s * 0.14, 1.74, -0.2], [1.571, 0, 0]).lit(cyl(0.038, 0.038, 0.02, 8), '#ffb03a', [s * 0.14, 1.75, -0.2]); } p.root.add(k.mesh()); return p; },
  azoth: () => { const p = person({ ...P.mage, skin: '#c9b8a0', cloth: '#3a2a4a', cape: '#1f4644', plate: '#b8683a', trim: '#e9b949', beard: '#e4e0d2', hair: '#e4e0d2', eyes: '#d8ff4a', hold: k => { k.add(cyl(0.025, 0.035, 1.6, 8), VERD, [0, -0.46, 0.3], [1.571, 0, 0]).lit(ball(0.12, 2), ACID, [0, -0.46, 1.16]); around(4, (x, z) => curl(k, [[x * 0.03, -0.46 + z * 0.03, 1, 0.018], [x * 0.15, -0.46 + z * 0.15, 1.12, 0.016], [x * 0.09, -0.46 + z * 0.09, 1.32, 0.004]], '#caa85a', 5)); } }), k = new Kit(); k.add(cyl(0.38, 0.4, 0.03, 24), '#24302e', [0, 1.945, -0.02], [-0.08, 0, 0]).add(lathe([[0.22, 0], [0.19, 0.2], [0.12, 0.42], [0.1, 0.44], [0, 0.45]], 14), '#24302e', [0, 1.94, -0.03], [-0.14, 0, 0]).add(ring(0.22, 0.025, 22), '#caa85a', [0, 1.975, -0.03], [1.45, 0, 0]).lit(gem(0.055), ACID, [0, 2, 0.19]); for (const s of SIDES) flask(k, [s * 0.2, 0.68, 0.15], 0.75, s > 0 ? '#ffb03a' : '#c86aff'); p.root.add(fitHead(k).mesh()); return p; },
  // --- Dwarf foes
  badger: () => beast({ fur: '#5a5856', chest: '#34302f', coat: 0.07, leg: 0.26, long: 1.02, bulk: 1.14, stout: 1.05, muzzle: [0.75, 1.1], ear: 0.1, tail: 0.24, tailW: 0.09, mane: '#e8e4da', eye: '#ffb545' }),
  ornithopter: () => { // a flapping machine of canvas and brass with a goggled pilot
    const k = new Kit().add(loft([[0, 0, -0.62, 0.03, 0.03], [0, 0.02, -0.3, 0.12, 0.11], [0, 0, 0.1, 0.18, 0.17], [0, -0.02, 0.42, 0.13, 0.13], [0, -0.02, 0.54, 0.05, 0.05]], 10, 2), '#7d5a3a').add(ring(0.17, 0.022, 18), BRASS, [0, 0, 0.22]).add(ring(0.12, 0.02, 16), BRASS, [0, 0.02, -0.28]).add(lathe([[0.1, 0], [0.13, 0.05], [0.09, 0.14], [0, 0.17]], 12), BRASS, [0, -0.02, 0.48], [1.571, 0, 0]);
    k.add(box(0.44, 0.02, 0.24), '#d8c8a0', [0, 0.05, -0.62]).add(box(0.02, 0.26, 0.22), '#a83a2a', [0, 0.17, -0.62]).add(cyl(0.035, 0.045, 0.2, 8), SOOT, [0.1, 0.18, -0.16], [-0.4, 0, 0]).lit(ball(0.05, 1), '#ff8a2a', [0, -0.13, -0.08]);
    const o = new Kit(); head(o, { skin: '#d6a27c', helm: '#8d6a34', trim: '#e9b949', beard: '#c8642e', braids: true, eyes: '#ffcf5a', fringe: '#c8642e' }, 0); k.join(o, [0, 0.33, 0.1], 0.82).add(cyl(0.07, 0.1, 0.14, 9), '#4a4038', [0, 0.17, 0.08]);
    const wings = SIDES.map(s => { const w = new Kit(); for (let i = 0; i < 4; i++) curl(w, [[0, 0, 0.14 - i * 0.04, 0.02], [s * 0.4, 0.06, 0.2 - i * 0.14, 0.014], [s * 0.8, 0.0, 0.18 - i * 0.2, 0.004]], '#6b4a2f', 5); for (let i = 0; i < 3; i++) { const x = s * (0.14 + i * 0.25), y = 0.03 + (i % 2) * 0.028; w.add(loft([[x, y, 0.17, 0.12, 0.006], [x, y + 0.012, -0.02, 0.14, 0.012], [x * 1.04, y, -0.16 - i * 0.07, 0.12, 0.009], [x * 1.07, y - 0.012, -0.25 - i * 0.1, 0.03, 0.005]], 8, 2), i % 2 ? '#c9b68a' : '#e2d6b4'); } w.add(ball(0.045, 1), BRASS); return at(w.mesh(), s * 0.15, 0.08, 0.06); });
    wings.forEach((m, i) => named(m, 'wing' + i)); return { root: group(k.mesh(), ...wings), wings, rig: flyerRig({ head: false, beats: 2.6 }) };
  },
  minecart: () => { // an iron tub of glowing slag
    const k = new Kit(); k.add(lathe([[0.3, 0], [0.34, 0.03], [0.46, 0.46], [0.5, 0.5], [0.44, 0.5], [0.4, 0.4], [0, 0.38]], 4), SOOT, [0, 0.36, 0], [0, 0.785, 0], [1.06, 1, 1.4]).add(box(0.5, 0.09, 1.3), '#5c4030', [0, 0.33, 0]); for (const z of SIDES) k.add(box(0.14, 0.12, 0.16), IRON, [0, 0.33, z * 0.7]).add(box(0.62, 0.05, 0.06), BRASS, [0, 0.7, z * 0.49]);
    k.lit(ball(0.3, 1), '#ff7a22', [0, 0.8, 0], [0, 0, 0], [1.12, 0.42, 1.6]); for (const [i, [x, z, q]] of [[0.12, 0.2, 0.16], [-0.14, 0.05, 0.17], [0.08, -0.2, 0.18], [-0.1, -0.36, 0.13], [-0.08, 0.36, 0.13]].entries()) k.add(boulder(q, i + 3, 2), i % 2 ? '#3a3130' : '#4a3d3a', [x, 0.86, z]).lit(ball(0.05, 1), '#ffcf6a', [x * 0.4, 0.92, z * 0.9 + 0.06]);
    const wheels = [[-1, 0.4], [1, 0.4], [-1, -0.4], [1, -0.4]].map(([q, z]) => { const w = new Kit().add(cyl(0.2, 0.2, 0.06, 16), IRON, [0, 0, 0], [0, 0, 1.571]).add(cyl(0.24, 0.24, 0.025, 18), '#54575f', [-q * 0.035, 0, 0], [0, 0, 1.571]).add(cyl(0.05, 0.05, 0.2, 8), BRASS, [-q * 0.04, 0, 0], [0, 0, 1.571]); for (let i = 0; i < 3; i++) w.add(box(0.03, 0.32, 0.04), BRASS, [q * 0.03, 0, 0], [i * 1.047, 0, 0]); return at(w.mesh(), q * 0.33, 0.24, z); });
    return { root: group(k.mesh(), ...wheels), wheels, roll: 1 / 0.24 };
  },
  delver: () => { const p = dwarf({ cloth: '#6b5236', sleeve: '#5a5248', helm: '#8d7a4a', beard: '#4a3426', fringe: '#4a3426', plate: '#5d5a58', eyes: '#ffb545', trim: '#8d6a34', hold: pick }), k = new Kit(); k.add(cyl(0.05, 0.06, 0.07, 10), BRASS, [0, 1.71, 0.27], [1.45, 0, 0]).lit(ball(0.045, 1), '#fff0a8', [0, 1.71, 0.31]).add(cap(0.12, 0.3, 8), '#7a5a3a', [0, 0.98, -0.28], [0, 0, 1.571]); p.root.add(fitHead(k, 0.3).mesh()); return p; },
  ironclad: () => { const p = shielded(dwarf({ cloth: '#2c3a4a', sleeve: '#4b4e55', helm: '#7f909b', plate: '#7f909b', plume: '#e0a44c', beard: '#d8b26a', fringe: '#d8b26a', eyes: '#ffb545', bracer: '#7f909b', hold: maul(0.16, 0.9) }), '#2c3a4a', 0.32); p.root.children.at(-1).position.set(-0.42, 0.68, 0.36); return p; },
  brokk: () => { const p = dwarf({ wide: 1.62, dome: 1.1, cloth: '#7a3a22', sleeve: '#d6a27c', helm: '#caa85a', plate: '#54575f', trim: '#e9b949', beard: '#e0662a', fringe: '#e0662a', eyes: '#ffcf5a', bracer: '#caa85a', hold: maul(0.28, 1.3) }), k = new Kit(); around(7, (x, z) => k.add(cone(0.032, 0.17, 4), '#e9b949', [x * 0.24, 1.79, z * 0.25 - 0.02], [z * 0.2, 0, -x * 0.2])); k.add(ring(0.255, 0.028, 24), '#e9b949', [0, 1.71, -0.02], [1.571, 0, 0]).add(drape([[0.42, 0.2], [0.38, 0.6], [0.24, 1.12]], 8, 0.12, 24, 1.8, 2.7), '#5a2a1c', [0, 0, -0.06]); for (const s of SIDES) k.form(new Clay('#8a7a68', 0.03).blob([s * 0.34, 1.16, -0.06], [0.16, 0.075, 0.17]).geo(bulk(0.03)), KIND.fur); p.root.add(fitHead(k, 0.3).mesh()); return p; },
  vorrakh: () => spectre({ robe: '#3b3a4c', eye: '#9cf5e0', antler: '#e8e2d0', heart: '#9cf5e0' }),
};
// Models are cloned from a cached original, so geometry is shared.
const cache = {};
const parts = new Map(); // half-finished shapes
const FAR = 0.6; // a unit seen from the usual height needs far fewer facets than one seen up close
const prime = (key, near, make) => {
  if (!near) key += '~'; if (cache[key]) return cache[key];
  const keep = fine; if (!near) fine *= FAR; try { const list = parts.get(key), done = pace || list ? bySteps(list || [], pace || 1e9, make) : make(); if (done) { cache[key] = done; parts.delete(key); } return done; } finally { fine = keep; }
};
let hostile = false; // creeps glare, the player's own people look calm
const creep = (type, near) => prime(type, near, () => { hostile = true; let c; try { c = CREEP[type](); } finally { hostile = false; } if (rigged(c)) skin(c.root, c.rig); else fuse(c.root, c.wheels); return c; });
// Build ahead of time, for about ms milliseconds at a go; true once the shape is ready.
let pace = 0;
const ahead = (key, ms, make) => { if (cache[key]) return true; if (!parts.has(key)) parts.set(key, []); pace = ms; try { return !!make(); } finally { pace = 0; } };
export const warm = (type, near, ms = 3) => ahead(near ? type : type + '~', ms, () => creep(type, near));
export const warmTower = (type, clan, near, ms = 3) => ahead(`${clan}/${type}${near ? '' : '~'}`, ms, () => tower(type, clan, near));
export function makeCreep(type, near) {
  const src = creep(type, near), root = src.root.clone();
  return { root, near, pose: src.rig && posed(src.rig, root.children), wheels: src.wheels?.map(o => root.children[src.root.children.indexOf(o)]), roll: src.roll, float: src.float, wings: !!src.wings, arm: !!src.arm, tall: src.rig?.kind };
}
// Swaps a unit between its near and far shapes without disturbing its pose. clan is given for towers.
export function refine(v, type, near, clan) {
  const from = [], to = []; (clan ? tower(type, clan, near) : creep(type, near)).root.traverse(m => m.isMesh && from.push(m)); v.root.traverse(m => m.isMesh && !m.userData.crest && to.push(m)); if (from.length === to.length) to.forEach((m, i) => { m.geometry = from[i].geometry; }); v.near = near;
}

/* ---------- scenery ---------- */
const only = (k, shade) => k.mesh(plantMat, shade).children[0].geometry, cutout = g => { g.userData.cut = true; return g; };
const sown = (k, g, c, p, r, s) => { const was = k.kind; k.kind = KIND.frond; k.add(g, c, p, r, s); k.kind = was; return k; };
// Tropical trees. Each returns one geometry, drawn many times.
export const makeTree = (t, lite) => { // spreading rain tree, or a bare twisted one in the veil lands
  const k = new Kit(), bark = t.trunk;
  k.add(loft([[0, -0.1, 0, 0.2, 0.2], [0, 0.08, 0, 0.13, 0.13], [0.03, 0.5, 0.02, 0.095, 0.1], [-0.02, 0.95, 0, 0.09, 0.085], [0, 1.2, 0.02, 0.06, 0.06]], 9, 2), bark); if (!lite) around(4, (x, z) => k.add(loft([[x * 0.26, -0.06, z * 0.26, 0.02, 0.02], [x * 0.13, 0.03, z * 0.13, 0.04, 0.05], [x * 0.05, 0.22, z * 0.05, 0.03, 0.03]], 5, 2), bark));
  const top = [];
  around(5, (x, z, a, i) => { const r = 0.42 + hash(i + 3) * 0.3, y = 1.42 + hash(i + 8) * 0.4; k.add(loft([[0, 0.85 + i * 0.06, 0, 0.055, 0.055], [x * r * 0.5, 1.2 + i * 0.04, z * r * 0.5, 0.035, 0.035], [x * r, y, z * r, 0.014, 0.014]], lite ? 4 : 6, lite ? 1 : 2), bark); top.push([x * r, y, z * r]); }, 0.4);
  if (t.dead) top.forEach(([x, y, z], i) => { for (let j = 0; j < (fine < 0.7 ? 1 : 3); j++) { const a = i * 2 + j * 2.1; k.add(loft([[x * (0.6 + j * 0.15), y - 0.24 + j * 0.08, z * (0.6 + j * 0.15), 0.02, 0.02], [x + Math.sin(a) * 0.16, y + 0.1, z + Math.cos(a) * 0.16, 0.012, 0.012], [x + Math.sin(a) * 0.3, y + 0.36, z + Math.cos(a) * 0.28, 0.003, 0.003]], 4, 2), bark); } if (i % 2) sown(k, twigs(0.14, 6, 0.26, 3, i), t.leaf2, [x, y + 0.08, z]); });
  else { const kind = t.leafy ?? [0, 3]; top.forEach(([x, y, z], i) => sown(k, twigs(0.4 + hash(i) * 0.1, lite ? 9 : 22, lite ? 0.62 : 0.46, kind, i * 3 + 1, 0.6), i % 2 ? t.leaf2 : t.leaf, [x, y + 0.04, z])); sown(k, twigs(0.46, lite ? 12 : 26, lite ? 0.62 : 0.48, kind, 31, 0.6), t.leaf, [0, 1.8, 0]); }
  return cutout(only(k, 1));
};
export const makePalm = t => { // coconut palm
  const k = new Kit(), H = 2.35, bend = y => 0.42 * (y / H) ** 1.8; k.add(loft([[0, -0.1, 0, 0.15, 0.15], [0, 0.12, 0, 0.088, 0.088], [bend(1), 1, 0, 0.062, 0.062], [bend(1.8), 1.8, 0, 0.055, 0.055], [bend(H), H, 0, 0.062, 0.062]], 8, 3), '#7d6b55');
  for (let i = 0; i < 5; i++) { const y = 0.4 + i * 0.38; k.add(new THREE.TorusGeometry(0.066, 0.009, 3, 6), '#5d4d3c', [bend(y), y, 0], [1.571, 0, 0]); }
  around(12, (x, z, a, i) => sown(k, plume(1.2 + hash(i) * 0.25, 0.42 + (i % 3) * 0.24, 0.17), i % 3 === 2 ? t.leaf2 : t.leaf, [bend(H), H + 0.04, 0], [0, a, 0])); around(5, (x, z) => k.add(new THREE.IcosahedronGeometry(0.075, 0), '#6b7a35', [bend(H) + x * 0.1, H - 0.07, z * 0.1])); return cutout(only(k, 0.8));
};
export const makeBanana = t => { const k = new Kit().add(loft([[0, 0, 0, 0.07, 0.07], [0, 0.5, 0, 0.045, 0.045], [0, 0.8, 0, 0.02, 0.02]], 7, 2), '#8a8a4a'); around(7, (x, z, a, i) => k.add(frond(0.85 + hash(i) * 0.25, 0.3 + (i % 3) * 0.2, 6, 0.17, true), i % 2 ? t.leaf2 : t.leaf, [0, 0.62 + i * 0.02, 0], [0, a, 0])); return only(k, 0.5); };
const scan = (name, c, o = {}) => real(name, LOD(), c, o); // a scanned rock, stump or animal
export const makeRock = (c, i = 0) => only(new Kit(KIND.stone).form(scan('rock-' + i, tinge(c, '#8a8478', 0.35)), KIND.stone, [0, -0.08, 0]).form(scan('rock-' + (i + 1) % 4, tinge(c, '#8a8478', 0.35)), KIND.stone, [0.62, -0.05, 0.3], [0, 2, 0], 0.4), 0.5);
export const makeStump = t => only(new Kit(KIND.wood).form(scan('stump', tinge(t.trunk, '#8a7258', 0.5)), KIND.wood, [0, -0.05, 0]), 0.3);
export const makePebble = (c, d = 1) => only(new Kit(KIND.stone).add(boulder(0.6, 5, d), c, [0, 0.12, 0], [0.3, 0.5, 0], [1.1, 0.7, 0.9]), 0.4);
export const makeTuft = (t, n = 13) => { // a clump of soft grass: dark at the root like the ground, light at the tips
  const k = new Kit(KIND.leaf); around(n, (x, z, a, i) => {
    const h = 0.17 + hash(i) * 0.25, l = 0.06 + hash(i + 4) * 0.17, w = 0.021 + hash(i + 7) * 0.012, o = 0.05 + hash(i + 2) * 0.17, X = x * o, Z = z * o, g = new THREE.BufferGeometry();
    const A = [X - z * w, 0, Z + x * w], B = [X + z * w, 0, Z - x * w], m = [X + x * l * 0.35, h * 0.6, Z + z * l * 0.35], C1 = [m[0] - z * w * 0.75, m[1], m[2] + x * w * 0.75], D = [m[0] + z * w * 0.75, m[1], m[2] - x * w * 0.75], T = [X + x * l, h, Z + z * l];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...D, ...A, ...D, ...C1, ...C1, ...D, ...T], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([x * 0.18, 0.98, z * 0.18]).flat(), 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute([0.72, 0.72, 1.15, 0.72, 1.15, 1.15, 1.15, 1.15, 1.75], 1)); k.add(g, t.grass[i % 3]); }); return only(k);
};
export const makeBush = t => { // a low shrub with ferns at its foot
  const k = new Kit(KIND.leaf); for (const [x, z, r, i] of [[0, 0, 0.36, 1], [0.38, 0.12, 0.26, 5], [-0.3, 0.2, 0.28, 9]]) sown(k, twigs(r, t.dead ? 7 : 20, 0.36, i === 5 ? 1 : [0, 3], i, 0.8, 0.5), i % 4 === 1 ? t.leaf : t.leaf2, [x, r * 0.55, z]);
  if (!t.dead) for (const [x, z] of [[0.7, 0.5], [-0.65, -0.35]]) around(8, (a, b, q, i) => sown(k, plume(0.5 + hash(i) * 0.2, 0.3 + (i % 3) * 0.18, 0.13), i % 2 ? t.leaf : t.leaf2, [x, 0.02, z], [0, q, 0])); return cutout(only(k, 0.5));
};
export const makeLog = t => { // fallen trunk with shelf mushrooms
  const k = new Kit(KIND.wood).add(loft([[0, 0.2, -1.15, 0.2, 0.2], [0.05, 0.22, -0.4, 0.22, 0.2], [0, 0.2, 0.5, 0.18, 0.19], [0.04, 0.18, 1.2, 0.15, 0.16]], 10, 2), t.trunk).add(cyl(0.05, 0.075, 0.5, 6), t.trunk, [0.2, 0.42, 0.1], [0, 0, -0.7]);
  for (let i = 0; i < 6; i++) k.add(ball(0.09 + hash(i) * 0.07, 1), i % 2 ? '#d9b98a' : '#b98452', [(i % 2 ? 1 : -1) * 0.17, 0.22 + hash(i + 3) * 0.12, -0.9 + i * 0.34], [0, 0, 0], [1, 0.35, 0.9]); return only(k, 0.3);
};
export const makeRuin = c => { // broken columns and a stub of old wall
  const k = new Kit(KIND.stone); for (const [x, z, h, a] of [[-1.3, 0, 1.9, 0], [0, -0.2, 1.05, 0.06], [1.25, 0.1, 2.35, -0.04]]) { k.add(box(0.72, 0.2, 0.72), c, [x, 0.08, z]).add(cyl(0.23, 0.27, h, 12), c, [x, h / 2 + 0.15, z], [a, 0, a]).add(boulder(0.25, Math.round(h * 9), 2), c, [x + a, h + 0.12, z], [0, 0, 0], [1, 0.45, 1]); }
  k.add(box(1.5, 0.2, 0.42), c, [0.62, 0.14, 0.75], [0.1, 0.5, 0.12]).add(cyl(0.22, 0.22, 1, 12), c, [-0.75, 0.2, 0.95], [1.571, 0, 0.7]); for (let i = 0; i < 5; i++) k.add(boulder(0.13 + hash(i) * 0.13, i + 20, 1), c, [hash(i + 1) * 3 - 1.5, 0.06, hash(i + 6) * 1.6 - 0.2]); return only(k, 0.6);
};
export const makeCoin = () => { const g = new THREE.LatheGeometry([[0, 0.03], [0.14, 0.03], [0.165, 0.05], [0.21, 0.05], [0.235, 0.025], [0.235, -0.025], [0.21, -0.05], [0.165, -0.05], [0.14, -0.03], [0, -0.03]].reverse().map(p => new THREE.Vector2(...p)), 18).toNonIndexed(); g.computeVertexNormals(); return g; };
export const makeFlower = t => { const k = new Kit(KIND.leaf).add(cyl(0.008, 0.012, 0.26, 4), t.leaf2, [0, 0.13, 0]).add(ball(0.028, 1), '#e8c95a', [0, 0.275, 0]); around(5, (x, z, a) => k.add(ball(0.055, 0), t.flower, [x * 0.06, 0.27, z * 0.06], [z * 0.4, a, -x * 0.4], [0.75, 0.22, 1])); return only(k); };
export function makeGate(color, clan) { // the clan's core: the thing every creep walks towards. The road runs into it from -X.
  const k = new Kit(), set = { elf: DUSK, human: GOTH, ogre: ['#5a5250', '#4a4242', '#686060'], veil: GRIM, mage: TILE, dwarf: HALL }[clan];
  const dark = (w, h, x = -0.5, c = '#120c16') => k.add(box(0.5, h, w), c, [x, h / 2, 0]).add(cyl(w / 2, w / 2, 0.5, 14), c, [x, h, 0], [0, 0, 1.571]);
  for (const s of SIDES) for (const z of [3.8, 5.6, 7.4]) { // low walls on both sides
    k.add(box(0.8, 2, 1.82), set[1], [0.2, 1, s * z]); for (let y = 0; y < 4; y++) for (const q of SIDES) k.add(box(0.1, 0.44, 0.84), set[(y * 3 + z * 5 + q + 1 | 0) % 3], [-0.22, 0.26 + y * 0.48, s * z + q * 0.44 + (y % 2 - 0.5) * 0.1]);
    if (clan === 'elf') { curl(k, [[0, 0, s * (z - 0.7), 0.2], [-0.25, 1.4, s * (z - 0.3), 0.15], [0.2, 2.4, s * z, 0.11], [0.1, 2.2, s * (z + 0.7), 0.02]], BARK, 7); leaves(k, 0.1, 2.3, s * z, 0.3, '#e4f0e0', '#5fae7c'); } else if (clan === 'human') { pinnacle(k, 0.2, 1.9, s * z, 0.34, 0.5, set[0], '#33303c'); lancet(k, -0.29, 1.05, s * z, 1.571, 0.24, 0.6, '#a86a8a'); }
    else if (clan === 'mage') { k.lit(cyl(0.27, 0.27, 0.8, 14), z === 5.6 ? '#ffb03a' : ACID, [0.2, 2.5, s * z]).add(lathe([[0.36, 0], [0.38, 0.1], [0.28, 0.16]], 14), COPPER, [0.2, 1.98, s * z]).add(lathe([[0.3, 0], [0.34, 0.06], [0.2, 0.3], [0.07, 0.4], [0.05, 0.6], [0, 0.61]], 14), COPPER, [0.2, 2.86, s * z]).add(ring(0.28, 0.03, 20), VERD, [0.2, 2.5, s * z], [1.571, 0, 0]); curl(k, [[0.2, 3.36, s * z, 0.05], [0.1, 3.5, s * (z - 0.5), 0.05], [0.1, 2.9, s * (z - 0.92), 0.05], [0.1, 1.9, s * (z - 0.92), 0.05]], VERD, 7); }
    else if (clan === 'dwarf') { k.add(box(0.9, 2.7, 0.62), HALL[2], [0.16, 1.35, s * z]).add(box(1.02, 0.2, 0.74), BRASS, [0.16, 2.72, s * z]).add(cone(0.5, 0.5, 4), HALL[1], [0.16, 3.05, s * z], [0, 0.785, 0]).add(box(1.02, 0.18, 0.74), BRASS, [0.16, 0.5, s * z]); rune(k, MOLTEN, [-0.3, 1.6, s * z], 0.6, -1.571); }
    else if (clan === 'ogre') for (let i = -1; i <= 1; i++) k.add(cyl(0.17, 0.2, 2.7 + (i + z * 3) % 2 * 0.3, 7), i ? '#5e4634' : '#4a3628', [0.2, 1.3, s * z + i * 0.55]).add(cone(0.18, 0.6, 7), i ? '#5e4634' : '#4a3628', [0.2, 2.9 + (i + z * 3) % 2 * 0.15, s * z + i * 0.55]); else { curl(k, [[0.1, 1.8, s * z, 0.17], [-0.2, 2.7, s * z, 0.12], [-0.7, 3.2, s * z, 0.01]], '#d8ccb0', 6); skull(k, [-0.35, 1.5, s * z], 1.3, -1.571, '#6aff8a'); }
  }
  if (clan === 'elf') { // Weeping Elder Tree
    dark(1.5, 1.5, -0.62); k.lit(ring(0.8, 0.035, 24, 3.142), '#8ff0b0', [-0.92, 1.5, 0], [0, -1.571, 0]); for (const [r, c] of [[0.98, BARK], [1.22, '#4c6656']]) curl(k, [[-0.85, 0, -r - 0.1, 0.26], [-0.85, 1.2, -r, 0.2], [-0.8, 1.6 + r * 0.7, -r * 0.62, 0.17], [-0.75, 1.7 + r, 0, 0.16], [-0.8, 1.6 + r * 0.7, r * 0.62, 0.17], [-0.85, 1.2, r, 0.2], [-0.85, 0, r + 0.1, 0.26]], c, 8);
    k.add(loft([[0.5, 0, 0, 1.7, 1.5], [0.5, 1, 0, 1.25, 1.15], [0.6, 2.6, 0.1, 0.85, 0.8], [0.5, 4, -0.1, 0.75, 0.7], [0.5, 4.8, 0, 0.4, 0.4]], 12, 3), BARK); around(9, (x, z, a, i) => { if (x > -0.8) curl(k, [[0.5 + x * 0.9, 1.3, z * 0.9, 0.4], [0.5 + x * 1.6, 0.5, z * 1.6, 0.3], [0.5 + x * 2.5, 0.1, z * 2.4, 0.08]], i % 2 ? BARK : '#4c6656', 7); });
    around(8, (x, z, a, i) => { const r = 1.7 + i % 3 * 0.35, y = 5 + i % 2 * 0.7; curl(k, [[0.5, 3.7, 0, 0.32], [0.5 + x * r * 0.5, 4.6, z * r * 0.5, 0.2], [0.5 + x * r, y, z * r, 0.05]], BARK, 6); leaves(k, 0.5 + x * r, y + 0.2, z * r, 0.75, '#f2f7ee', '#8fd0a4'); leaves(k, 0.5 + x * r * 1.25, y - 0.5, z * r * 1.25, 0.5, '#d6ead4', '#5fae7c'); for (let j = 0; j < 3; j++) { const q = a + (j - 1) * 0.17, u = 0.5 + Math.sin(q) * r * 1.3, w = Math.cos(q) * r * 1.3, l = 1.3 + (i + j) % 3 * 0.45; k.add(loft([[u, y - 0.2, w, 0.09, 0.05], [u, y - l * 0.6, w, 0.07, 0.04], [u, y - l, w, 0.005, 0.005]], 5, 1), j % 2 ? '#e8f4e4' : '#8fd0a4'); } });
    leaves(k, 0.5, 6, 0, 0.95, '#ffffff', '#d6ead4'); for (const s of SIDES) k.lit(loft([[-0.52, 3.25, s * 0.42, 0.05, 0.05], [-0.42, 3.1, s * 0.28, 0.11, 0.09], [-0.42, 2.95, s * 0.12, 0.02, 0.02]], 6, 1), '#c8ffd8').lit(box(0.05, 0.7, 0.05), '#6fe0a0', [-0.52, 2.6, s * 0.27]); around(7, (x, z, a, i) => k.lit(ball(0.09, 1), i % 2 ? '#e8fff0' : '#8dffb0', [0.5 + x * 2.3, 2 + i * 0.4, z * 2.3]));
  } else if (clan === 'human') { // Ironclad Cathedral
    k.add(box(3, 4, 2.7), GOTH[0], [1.2, 2, 0]); for (const s of SIDES) k.add(box(3.1, 0.14, 2.1), '#33303c', [1.2, 4.75, s * 0.7], [s * 0.95, 0, 0]); k.add(cone(1.35, 1.75, 4), GOTH[1], [-0.32, 4.85, 0], [0, 0, 0], [0.12, 1, 1]);
    dark(1.4, 1.35, -0.12); for (let i = 0; i < 3; i++) k.add(ring(0.85 + i * 0.16, 0.08, 18, 3.142), GOTH[i], [-0.42 + i * 0.07, 1.35, 0], [0, -1.571, 0]).add(box(0.14, 1.4, 0.15), GOTH[i], [-0.42 + i * 0.07, 0.7, 0.86 + i * 0.16]).add(box(0.14, 1.4, 0.15), GOTH[i], [-0.42 + i * 0.07, 0.7, -0.86 - i * 0.16]);
    k.lit(cyl(0.62, 0.62, 0.06, 20), '#8a4a7a', [-0.36, 3.35, 0], [0, 0, 1.571]).add(ring(0.66, 0.09, 24), SOOT, [-0.4, 3.35, 0], [0, 1.571, 0]); around(8, (x, z, a, i) => k.add(box(0.06, 0.6, 0.05), SOOT, [-0.41, 3.35 + z * 0.32, x * 0.32], [a, 0, 0]).lit(ball(0.1, 1), ['#d8a04a', '#5a7ac0', '#c04a5a'][i % 3], [-0.4, 3.35 + Math.cos(a + 0.39) * 0.42, Math.sin(a + 0.39) * 0.42], [0, 0, 0], [0.3, 1, 1]));
    for (const s of SIDES) { k.add(box(1.25, 5, 1.2), GOTH[1], [0, 2.5, s * 1.95]).add(box(1.4, 0.16, 1.35), GOTH[2], [0, 2.4, s * 1.95]).add(box(1.4, 0.18, 1.35), GOTH[2], [0, 5, s * 1.95]).add(cone(0.92, 2.6, 4), '#33303c', [0, 6.35, s * 1.95], [0, 0.785, 0]).add(box(0.05, 0.6, 0.05), GOLD, [0, 7.8, s * 1.95]).add(box(0.05, 0.05, 0.32), GOLD, [0, 7.9, s * 1.95]); for (const x of SIDES) for (const z of SIDES) pinnacle(k, x * 0.58, 5, s * 1.95 + z * 0.55, 0.16, 0.2, GOTH[0], '#33303c'); for (const y of [1.3, 3.6]) { lancet(k, -0.64, y, s * 1.95, 1.571, 0.34, 0.95, y > 2 ? '#c89a5a' : '#8a5a9a'); lancet(k, 0, y, s * 2.56, s > 0 ? 0 : 3.142, 0.34, 0.95, '#c89a5a'); } for (const x of [1.1, 2.1]) curl(k, [[x, 0, s * 2.7, 0.16], [x, 2.2, s * 2.55, 0.14], [x, 3.4, s * 1.4, 0.1]], GOTH[2], 5); k.add(box(0.04, 1.8, 0.44), '#6a1f2a', [-0.72, 2.25, s * 1.32]).add(box(0.05, 0.9, 0.06), color, [-0.73, 2.35, s * 1.32]).add(box(0.05, 0.06, 0.28), color, [-0.73, 2.55, s * 1.32]); torch(k, -0.8, 1.4, s * 1.25); for (let y = 0; y < 4; y++) k.add(box(1.3, 0.1, 1.25), SOOT, [0, 0.4 + y * 0.6, s * 1.95]); }
  } else if (clan === 'ogre') { // Behemoth Skull Fortress
    const c = new Clay('#d8ccb0', 0.12).blob([0.9, 3.7, 0], [2, 1.75, 1.95]).blob([-0.35, 2.5, 0], [0.9, 0.75, 1.2]); c.both(s => c.limb([[0.6, 2.6, s * 1.5, 0.4], [-0.2, 2.35, s * 1.55, 0.3], [-0.5, 2.1, s * 1.1, 0.25]], { k: 0.15 }).limb([[-0.75, 4.2, s * 0.15, 0.2], [-0.72, 4.4, s * 0.85, 0.26], [-0.1, 4.2, s * 1.65, 0.22]], { k: 0.12 }));
    c.both(s => c.cut([-0.95, 3.55, s * 0.75], [0.75, 0.52, 0.5], { k: 0.06, c: '#1c1010' }).limb([[1.1, 0.1, s * 1.5, 0.45], [0.7, 1.4, s * 1.65, 0.36], [0.8, 2.6, s * 1.5, 0.34]], { k: 0.12 })); c.cut([-1.2, 2.72, 0], [0.4, 0.34, 0.2], { k: 0.04, c: '#1c1010' }).cut([-0.4, 0.8, 0], [2.4, 1.3, 1.1], { k: 0.08, c: '#2a1a18' }); k.form(c.geo(bulk(0.14), 0.8), KIND.bone); dark(2.1, 1.2, 0.5, '#1a0f10');
    for (const s of SIDES) { flame3(k, -0.55, 3.25, s * 0.75, 1.15, ['#ff5a14', '#ff8a2a', '#ffd070']); curl(k, [[0.7, 4.9, s * 1.2, 0.45], [0.5, 5.7, s * 2.1, 0.36], [0, 6.5, s * 2.5, 0.22], [-0.6, 7, s * 2.2, 0.02]], '#a89878', 9); k.add(ring(0.44, 0.1, 16), RUST, [0.62, 5.3, s * 1.6], [0.9 * s, 0, 0]); curl(k, [[-0.9, 2.2, s * 0.95, 0.2], [-1.25, 1.4, s * 1.1, 0.15], [-1.3, 0.7, s * 1, 0.02]], '#efe2c8', 7); k.add(cyl(0.12, 0.16, 3.6, 7), '#5e4634', [-0.4, 1.8, s * 2.65]).add(box(0.05, 1.3, 0.7), '#7a2a1c', [-0.55, 2.7, s * 2.65]).add(cone(0.35, 0.5, 4), '#7a2a1c', [-0.55, 1.85, s * 2.65], [3.142, 0, 0], [0.07, 1, 1]); flame3(k, -0.4, 3.7, s * 2.65, 0.9, ['#ff5a14', '#ff8a2a', '#ffd070']); }
    for (let i = -2; i <= 2; i++) if (i) k.add(cone(0.13, 0.5, 6), '#efe2c8', [-1.05 + Math.abs(i) * 0.05, 1.95, i * 0.32], [3.14, 0, 0]); k.add(box(0.12, 0.9, 1.5), SOOT, [-0.7, 4.85, 0], [0, 0, -0.6]); for (const z of [-0.55, 0, 0.55]) k.add(cone(0.12, 0.6, 5), SOOT, [-0.85, 5.15, z], [0, 0, 0.5]);
  } else if (clan === 'mage') { // The Great Athanor: a still as big as a house
    k.add(cyl(1.9, 2.05, 1.9, 16), TILE[1], [0.9, 0.95, 0]); for (let i = 0; i < 3; i++) course(k, 1.9, 0.1 + i * 0.6, 0.6, 13, TILE, i); for (const g of k.solid.splice(-39)) k.solid.push(g.translate(0.9, 0, 0)); dark(1.5, 1.3, -0.96); for (let i = 0; i < 2; i++) k.add(ring(0.86 + i * 0.16, 0.09, 20, 3.142), i ? VERD : COPPER, [-1.24 + i * 0.1, 1.3, 0], [0, -1.571, 0]).add(box(0.18, 1.3, 0.18), i ? VERD : COPPER, [-1.24 + i * 0.1, 0.65, 0.86 + i * 0.16]).add(box(0.18, 1.3, 0.18), i ? VERD : COPPER, [-1.24 + i * 0.1, 0.65, -0.86 - i * 0.16]); k.lit(ring(0.78, 0.035, 20, 3.142), ACID, [-1.26, 1.3, 0], [0, -1.571, 0]);
    k.add(ring(1.98, 0.12, 40), COPPER, [0.9, 1.95, 0], [1.571, 0, 0]).add(lathe([[1.7, 1.9], [1.95, 2.4], [1.92, 3], [1.5, 3.7], [0.85, 4.15], [0.5, 4.6], [0.46, 5.1], [0.66, 5.35], [0.6, 5.6], [0.3, 5.85], [0, 5.9]], 24), COPPER, [0.9, 0, 0]).add(ring(1.96, 0.08, 40), VERD, [0.9, 2.7, 0], [1.571, 0, 0]).add(ring(1.42, 0.07, 34), VERD, [0.9, 3.8, 0], [1.571, 0, 0]).add(ring(0.6, 0.08, 24), VERD, [0.9, 5.4, 0], [1.571, 0, 0]); around(few(18), (x, z) => k.add(ball(0.07, fine < 0.7 ? 0 : 1), BRASS, [0.9 + x * 1.97, 2.42, z * 1.97]));
    k.lit(cyl(0.55, 0.55, 0.1, 22), '#a8f03a', [-1.02, 2.95, 0], [0, 0, 1.571]).add(ring(0.58, 0.1, 26), VERD, [-1.03, 2.95, 0], [0, 1.571, 0]); around(5, (x, z, a, i) => k.lit(ball(0.08 + i % 2 * 0.04, 1), '#efffb0', [-1.08, 2.95 + x * 0.3, z * 0.3], [0, 0, 0], [0.4, 1, 1])); for (const a of [0, 1.571]) k.add(box(0.06, 1.12, 0.06), VERD, [-1.1, 2.95, 0], [a, 0, 0]);
    for (const s of SIDES) { k.add(lathe([[0.82, 0], [0.86, 0.3], [0.74, 0.4]], 16), COPPER, [0.1, 0, s * 2.35]).lit(cyl(0.7, 0.7, 2.3, 18), s > 0 ? '#ffa83a' : '#5fe8c0', [0.1, 1.5, s * 2.35]).add(lathe([[0.76, 2.6], [0.8, 2.75], [0.6, 3.15], [0.2, 3.4], [0.13, 3.8], [0, 3.82]], 16), COPPER, [0.1, 0, s * 2.35]); for (const y of [0.9, 1.75]) k.add(ring(0.71, 0.05, 28), VERD, [0.1, y, s * 2.35], [1.571, 0, 0]); around(6, (x, z, a) => k.add(box(0.12, 2.4, 0.06), COPPER, [0.1 + x * 0.71, 1.5, s * 2.35 + z * 0.71], [0, a, 0])); around(6, (x, z, a, i) => k.lit(ball(0.09, 1), '#fff6d0', [0.1 + x * 0.69, 0.7 + i * 0.3, s * 2.35 + z * 0.69], [0, 0, 0], [0.8, 1, 0.8]), 0.5);
      curl(k, [[0.1, 3.7, s * 2.35, 0.13], [0.2, 4.7, s * 2.2, 0.13], [0.6, 5.2, s * 1.2, 0.13], [0.9, 5.2, s * 0.4, 0.13]], VERD, 9); k.add(box(0.04, 1.3, 0.5), '#1f4644', [-1.02, 1.45, s * 1.45]).add(cyl(0.035, 0.035, 0.6, 8), COPPER, [-1.02, 2.1, s * 1.45], [1.571, 0, 0]).add(box(0.9, 0.06, 0.06), COPPER, [-0.6, 2.1, s * 1.45]).lit(cone(0.17, 0.3, 3), ACID, [-1.05, 1.55, s * 1.45], [0, -1.571, 0], [1, 1, 0.12]).add(cyl(0.2, 0.26, 3.4, 10), TILE[2], [2.3, 3.4, s * 1.3]).add(cyl(0.28, 0.24, 0.24, 10), COPPER, [2.3, 5.1, s * 1.3]); }
  } else if (clan === 'dwarf') { // The Forefather's Gate: the road runs in under his beard
    k.add(box(2.6, 4, 4.4), HALL[1], [1.35, 2, 0]); for (let i = 0; i < 3; i++) k.add(box(2.4 - i * 0.4, 0.6, 4 - i * 0.8), HALL[i], [1.45, 4.25 + i * 0.55, 0]); dark(1.5, 1.35, -0.2, '#2a120a'); k.lit(box(0.1, 0.12, 1.5), MOLTEN, [-0.42, 0.06, 0]);
    const c = new Clay(HALL[2], 0.09).blob([-0.1, 3.75, 0], [0.75, 0.85, 1.05]).blob([-0.78, 3.5, 0], [0.32, 0.26, 0.24], { k: 0.1 }).limb([[-0.72, 3.95, -0.95, 0.2], [-0.92, 4.08, -0.4, 0.24], [-0.88, 4, 0, 0.17], [-0.92, 4.08, 0.4, 0.24], [-0.72, 3.95, 0.95, 0.2]], { k: 0.08 });
    c.both(s => c.cut([-0.86, 3.74, s * 0.46], [0.28, 0.15, 0.27], { k: 0.04, c: '#2a1a14' }).limb([[-0.85, 3.22, s * 0.05, 0.2], [-0.95, 3.12, s * 0.6, 0.24], [-0.75, 2.9, s * 1.25, 0.1]], { k: 0.06, c: HALL[0] }).limb([[-0.5, 3.1, s * 0.95, 0.42], [-0.72, 2.2, s * 1.2, 0.42], [-0.75, 1.2, s * 1.18, 0.36], [-0.72, 0.3, s * 1.12, 0.3]], { k: 0.1, c: HALL[0] }).limb([[-0.35, 3.2, s * 1.35, 0.34], [-0.45, 2.3, s * 1.75, 0.34], [-0.5, 1.4, s * 1.7, 0.26], [-0.5, 0.75, s * 1.62, 0.1]], { k: 0.08, c: HALL[0] })); c.cut([-0.6, 0.8, 0], [0.9, 1.35, 0.76], { k: 0.06, c: '#3a2018' });
    c.rough = (x, y, z) => y < 3.15 ? Math.sin(z * 26 + Math.sin(y * 4) * 1.4) * 0.03 : 0; k.form(c.geo(bulk(0.1), 0.9), KIND.stone); for (const s of SIDES) { k.lit(ball(0.17, 1), '#ffb04a', [-0.72, 3.73, s * 0.46], [0, 0, 0], [0.6, 0.62, 1.1]); for (const y of [0.62, 1.7]) k.add(ring(0.4, 0.09, 22), BRASS, [-0.74, y, s * 1.16], [1.571, 0, 0]); }
    k.add(lathe([[1.24, 0], [1.28, 0.16], [1.18, 0.24], [1.05, 0.7], [0.66, 1.1], [0.2, 1.3], [0, 1.32]], 22), BRASS, [-0.02, 4.12, 0], [0, 0, 0], [0.86, 1, 1]).add(box(0.24, 1.1, 0.24), SOOT, [-0.92, 4.7, 0], [0, 0, -0.42]).add(ring(1.27, 0.07, 36), SOOT, [-0.02, 4.24, 0], [1.571, 0, 0], [0.86, 1, 1]); around(12, (x, z) => k.add(ball(0.075, 1), '#e9c46a', [-0.02 + x * 1.1, 4.4, z * 1.24]));
    k.add(box(0.7, 0.3, 0.8), SOOT, [0.1, 5.5, 0]).add(box(0.44, 0.3, 0.5), IRON, [0.1, 5.75, 0]).add(box(0.72, 0.32, 1.3), IRON, [0.1, 6.02, 0]).add(cone(0.24, 0.6, 8), IRON, [0.1, 6.04, 0.92], [1.571, 0, 0]).lit(box(0.4, 0.06, 0.5), '#ffcf6a', [0.1, 6.2, -0.1]);
    for (const s of SIDES) { k.add(box(1.1, 4.6, 1), HALL[0], [0.3, 2.3, s * 2.55]).add(box(1.26, 0.26, 1.16), BRASS, [0.3, 4.6, s * 2.55]).add(box(1.26, 0.26, 1.16), BRASS, [0.3, 0.9, s * 2.55]).add(cyl(0.34, 0.44, 1.5, 8), SOOT, [0.3, 5.4, s * 2.55]).add(ring(0.36, 0.07, 18), BRASS, [0.3, 6.1, s * 2.55], [1.571, 0, 0]).lit(cyl(0.3, 0.3, 0.04, 10), '#ff8a2a', [0.3, 6.16, s * 2.55]); rune(k, MOLTEN, [-0.26, 2.75, s * 2.55], 1, -1.571); }
  } else { // Throne of the Damned
    for (let i = 0; i < 3; i++) k.add(box(3.4 - i * 0.5, 0.5, 5 - i * 0.7), GRIM[i], [0.9 + i * 0.2, 0.25 + i * 0.5, 0]); dark(1.5, 1.2, -0.62); k.lit(ring(0.88, 0.06, 20, 3.142), '#58e87a', [-0.88, 1.2, 0], [0, -1.571, 0]); k.add(box(1.5, 0.35, 2.2), '#332c40', [1.1, 1.95, 0]).add(box(0.4, 3.4, 2), '#2a2433', [1.9, 3.5, 0]);
    for (let i = -4; i <= 4; i++) { const a = i * 0.2, L = 3.4 - Math.abs(i) * 0.26; curl(k, [[1.8, 3.2, i * 0.2, 0.15], [1.75, 3.2 + Math.cos(a) * L * 0.6, Math.sin(a) * L * 0.7 + i * 0.12, 0.12], [1.5, 3.2 + Math.cos(a) * L, Math.sin(a) * L + i * 0.12, 0.012]], i % 2 ? '#bfb294' : '#d8ccb0', 6); }
    for (const s of SIDES) { k.add(box(1.5, 0.22, 0.3), '#d8ccb0', [1, 2.75, s * 1.05]).add(cyl(0.14, 0.16, 0.8, 6), '#d8ccb0', [0.4, 2.4, s * 1.05]); skull(k, [0.2, 2.95, s * 1.05], 1.5, -1.571, '#6aff8a'); for (let i = 0; i < 4; i++) skull(k, [-0.1 + i * 0.1, 0.65 + i * 0.32, s * (2.35 - i * 0.18)], 1.35, -1.571, '#6aff8a'); k.lit(ball(0.2, 1), '#58e87a', [-0.5, 2.8, s * 2.5]).add(cyl(0.09, 0.13, 2.5, 6), '#2a2433', [-0.5, 1.25, s * 2.5]).add(box(0.04, 1.1, 0.55), '#4a3270', [-0.62, 1.7, s * 2.5]).add(cyl(0.03, 0.03, 0.6, 7), '#2a2433', [-0.6, 2.25, s * 2.5], [1.571, 0, 0]).add(box(0.16, 0.05, 0.05), '#2a2433', [-0.55, 2.25, s * 2.5]); flame3(k, -0.5, 2.7, s * 2.5, 1.1, ['#2fb85a', '#6aff8a', '#e0ffe8']); }
    const q = new Kit(); skull(q, [0, 1.85, 0.1], 1.7, 0, '#6aff8a'); around(7, (x, z) => q.add(cone(0.05, 0.42, 4), GOLD, [x * 0.26, 2.24, z * 0.26 + 0.06], [z * 0.2, 0, -x * 0.2])); q.add(ring(0.28, 0.045, 20), GOLD, [0, 2.08, 0.06], [1.571, 0, 0]).add(cyl(0.07, 0.08, 1.2, 6), '#d8ccb0', [0, 1, -0.05]).add(cyl(0.08, 0.07, 0.3, 6), '#d8ccb0', [0, 1.66, 0.02], [0.35, 0, 0]).add(drape([[0.85, 0], [0.62, 0.7], [0.4, 1.4]], 13, 0.12, 24, 1.7, 2.9), '#3a2454', [0, 0.1, 0]); for (const s of SIDES) { for (let i = 0; i < 4; i++) curl(q, [[s * 0.04, 0.7 + i * 0.2, -0.08, 0.045], [s * 0.36, 0.76 + i * 0.2, 0.04, 0.045], [s * 0.2, 0.66 + i * 0.2, 0.3, 0.01]], '#e6dabe', 5); curl(q, [[s * 0.45, 1.4, 0, 0.1], [s * 0.75, 0.85, 0.1, 0.07], [s * 0.72, 0.55, 0.7, 0.05]], '#e6dabe', 6); curl(q, [[s * 0.2, 0.15, 0, 0.1], [s * 0.35, 0.2, 0.75, 0.08], [s * 0.35, -0.65, 0.85, 0.06]], '#e6dabe', 6); q.add(ball(0.17, 1), '#8d6a34', [s * 0.46, 1.42, 0]); } k.join(q, [1.25, 2.1, 0], 1, [0, -1.571, 0]);
  }
  return group(grime(k.mesh(solidMat, 1.2)));
}
// The peddler's stall by the gate. Faces +Z.
export function makeShop(color) {
  const k = new Kit(); for (const [x, z, s] of [[-1.62, 0.1, 0.88], [-1.75, 0.85, 0.72]]) k.form(real('barrel', LOD(), '#7a5638'), KIND.wood, [x, 0, z], [0, x * 3, 0], s);
  k.add(box(2.3, 0.12, 0.85), '#8a6b4c', [0, 0.92, 0.35]).add(box(2.16, 0.86, 0.7), '#6b4a2f', [0, 0.45, 0.35]); for (let i = -4; i <= 4; i++) k.add(box(0.21, 0.78, 0.05), i % 2 ? '#7d5a3a' : '#8f6a45', [i * 0.24, 0.45, 0.72]);
  for (const s of SIDES) k.add(cyl(0.05, 0.06, 2.5, 8), '#5e432b', [s * 1.18, 1.25, 0.72]).add(cyl(0.05, 0.06, 2.9, 8), '#5e432b', [s * 1.18, 1.45, -0.85]).add(cap(0.035, 1.6, 6), '#5e432b', [s * 1.18, 2.66, -0.06], [1.32, 0, 0]);
  { const was = k.kind; k.kind = KIND.cloth; for (let i = 0; i < 8; i++) { const c = i % 2 ? '#efe3c8' : color, x = (i - 3.5) * 0.35; k.add(box(0.35, 0.05, 2.1), c, [x, 2.7, 0.02], [0.24, 0, 0]).add(cyl(0.175, 0.175, 0.05, 12), c, [x, 2.42, 1.05], [1.571, 0, 0]); } k.kind = was; }
  k.add(box(2.2, 1.4, 0.08), '#5e432b', [0, 1.55, -0.85]).add(box(2.2, 0.06, 0.34), '#8a6b4c', [0, 1.5, -0.68]).add(box(2.2, 0.06, 0.34), '#8a6b4c', [0, 2.02, -0.68]);
  const bottle = (x, y, z, c) => k.add(cyl(0.025, 0.03, 0.1, 7), '#dfe5e8', [x, y + 0.2, z]).lit(ball(0.075, 1), c, [x, y + 0.08, z]).add(cyl(0.028, 0.028, 0.04, 6), '#8a5a34', [x, y + 0.27, z]);
  ['#ff6a4a', '#6fd0ff', '#8fe07a', '#c78bff', '#ffcf5a'].forEach((c, i) => bottle(-0.8 + i * 0.4, 2.05, -0.66, c)); ['#c78bff', '#ff8a3a'].forEach((c, i) => bottle(-0.95 + i * 0.24, 0.98, 0.45, c));
  for (let i = 0; i < 3; i++) k.add(box(0.035, 0.44, 0.012), STEEL, [0.3 + i * 0.2, 1.32, -0.78], [0, 0, 0.12]).add(box(0.12, 0.03, 0.03), GOLD, [0.33 + i * 0.2, 1.1, -0.78], [0, 0, 0.12]);
  k.add(cap(0.09, 0.5, 9), '#8e2f2b', [-0.55, 1.62, -0.66], [0, 0, 1.571]).add(cap(0.09, 0.5, 9), '#35507a', [-0.35, 1.78, -0.68], [0, 0, 1.571]).add(boulder(0.16, 3, 2), '#c9a468', [0.72, 1.07, 0.4]).add(ball(0.07, 1), GOLD, [0.5, 1.03, 0.52]).add(ball(0.06, 1), GOLD, [0.42, 1.02, 0.4]);
  k.add(box(0.7, 0.55, 0.6), '#96794f', [1.65, 0.28, 0.1], [0, 0.3, 0]).add(box(0.74, 0.07, 0.64), '#6b4a2f', [1.65, 0.55, 0.1], [0, 0.3, 0]).add(box(0.5, 0.42, 0.45), '#8a6b4c', [1.62, 0.8, 0.08], [0, -0.2, 0]).add(lathe([[0.24, 0], [0.32, 0.2], [0.33, 0.45], [0.25, 0.7], [0.05, 0.7]], 12), '#7d5a3a', [-1.6, 0, 0.3]).add(ring(0.325, 0.025, 20), IRON, [-1.6, 0.22, 0.3], [1.571, 0, 0]).add(ring(0.32, 0.025, 20), IRON, [-1.6, 0.5, 0.3], [1.571, 0, 0]);
  k.add(cap(0.03, 0.7, 6), '#5e432b', [1.45, 2.4, 0.72], [0, 0, 1.571]).add(cyl(0.34, 0.34, 0.07, 20), '#5e432b', [1.62, 1.95, 0.74], [1.571, 0, 0]).add(cyl(0.012, 0.012, 0.22, 5), IRON, [1.48, 2.32, 0.74]).add(cyl(0.012, 0.012, 0.22, 5), IRON, [1.76, 2.32, 0.74]).lit(cyl(0.25, 0.25, 0.09, 20), '#ffc93d', [1.62, 1.95, 0.74], [1.571, 0, 0]).add(gem(0.13), '#8a5a10', [1.62, 1.95, 0.79], [0, 0, 0], [0.8, 1.2, 0.3]);
  for (const s of SIDES) k.add(cyl(0.012, 0.012, 0.2, 5), IRON, [s * 1, 2.36, 0.95]).add(cyl(0.09, 0.07, 0.03, 8), IRON, [s * 1, 2.26, 0.95]).lit(ball(0.095, 1), '#ffb545', [s * 1, 2.15, 0.95]).add(cyl(0.07, 0.09, 0.03, 8), IRON, [s * 1, 2.05, 0.95]);
  const who = person({ skin: '#b47c54', cloth: '#6b3f7a', sleeve: '#e6d6b4', trim: '#e9b949', cape: '#2f6d62', hair: '#2a2320', boots: '#4a3222', legs: '#3a4a5a', hold: h => h.add(cyl(0.012, 0.012, 0.2, 5), IRON, [0, -0.52, 0.12]).lit(ball(0.1, 1), '#ffc46a', [0, -0.68, 0.12]).add(cyl(0.085, 0.06, 0.03, 8), IRON, [0, -0.59, 0.12]) });
  const hat = new Kit().add(lathe([[0.36, 0], [0.37, 0.015], [0.24, 0.1], [0.12, 0.18], [0.02, 0.24], [0, 0.245]], 22), '#d9b877', [0, 1.92, -0.02], [-0.12, 0, 0], [1.4, 1.35, 1.4]).add(ring(0.235, 0.024, 22), '#8e2f2b', [0, 2.07, -0.04], [1.451, 0, 0]).add(box(0.36, 0.42, 0.2), '#8a5a34', [0, 1.2, -0.27]).add(cap(0.08, 0.34, 8), '#c9a468', [0, 1.46, -0.27], [0, 0, 1.571]);
  who.root.add(fitHead(hat).mesh()); who.joints.carry = 'lamp'; const rig = walkerRig(who.joints); skin(who.root, rig); posed(rig, who.root.children); at(who.root, -1.05, 0, 1.35); who.root.rotation.y = 0.25;
  const root = group(grime(k.mesh(solidMat, 0.7))); root.userData = { who: who.root }; return root; // the peddler is alive, so the view puts them among the units
}
export function makeCave() {
  const k = new Kit();
  for (let i = 0; i < 11; i++) { const a = i / 10 * Math.PI; k.add(boulder(0.98 + i % 3 * 0.13, i + 1, 4), i % 2 ? '#57525a' : '#66606a', [i % 2 * 0.2, Math.sin(a) * 2.35, Math.cos(a) * 2.2], [i, i * 2, 0], [1.1, 1, 0.9]); }
  for (const [y, z, l] of [[1.75, -0.7, 0.7], [1.95, 0, 0.9], [1.75, 0.7, 0.65], [1.5, 1.05, 0.4]]) k.add(cone(0.16, l, 7), '#57525a', [0.75, y - l * 0.3, z], [3.14, 0, 0]);
  k.add(boulder(2.4, 4, 5), '#4d4852', [-3.1, 0.7, 0], [0, 0, 0], [1.1, 1, 1.1]).add(boulder(1.2, 6), '#57525a', [-2, 0.3, 2.3]).add(boulder(1.1, 8), '#66606a', [-2.2, 0.3, -2.4]).lit(cyl(1.75, 1.75, 0.05, 24), '#d8453c', [0.35, 0.8, 0], [0, 0, 1.571]).add(cyl(1.5, 1.5, 0.05, 24), '#170f14', [0.42, 0.8, 0], [0, 0, 1.571]);
  for (const s of SIDES) { // bone-topped totems and stakes mark the mouth, so it can be read from above
    k.add(loft([[1.75, -0.1, s * 2.05, 0.15, 0.15], [1.8, 1.2, s * 2, 0.11, 0.11], [1.72, 2.5, s * 1.9, 0.07, 0.07]], 8, 2), '#4a3528').add(ball(0.24, 2), BONE, [1.74, 2.68, s * 1.88], [0, 0, 0], [1.1, 0.95, 0.85]).add(box(0.2, 0.12, 0.2), BONE, [1.92, 2.5, s * 1.88]);
    for (const e of SIDES) k.lit(ball(0.05, 1), '#ff6a3c', [1.95, 2.7, s * 1.88 + e * 0.09]).add(cone(0.05, 0.5, 6), BONE, [1.7, 2.95, s * 1.88 + e * 0.2], [e * 0.6, 0, 0]);
    k.add(box(0.05, 0.75, 0.4), '#7a2a22', [1.9, 1.75, s * 1.96]); for (let i = 0; i < 4; i++) k.add(cone(0.09, 1.1 + i % 2 * 0.4, 6), '#5e432b', [1.2 - i * 0.35, 0.4, s * (2.5 + i * 0.16)], [s * 0.4, 0, -0.5]);
  }
  for (const s of SIDES) { k.lit(ball(0.1, 1), '#ff6a4d', [0.5, 1.2, s * 0.35]); torch(k, 1.05, 0.9, s * 1.75); k.add(ball(0.16), BONE, [1, 0.14, s * 1.5]); }
  return k.mesh(solidMat, 1);
}
// A plank bridge section, one step of road long. Runs along +Z.
export function makeBridge(length) {
  const k = new Kit(), n = Math.round(length / 0.3);
  for (let i = 0; i < n; i++) k.add(box(1.86, 0.1, 0.27), ['#8a6b4c', '#96794f', '#7a5d41'][i * 5 % 3], [((i * 7) % 3 - 1) * 0.03, 0.06, (i + 0.5) * length / n - length / 2]);
  for (const s of SIDES) {
    k.add(box(0.12, 0.14, length), '#5e432b', [s * 0.86, -0.04, 0]).add(cap(0.035, length - 0.1, 7), '#6b4a2f', [s * 0.93, 0.56, 0], [1.571, 0, 0]);
    for (const z of [-0.5, 0, 0.5]) k.add(cyl(0.06, 0.07, 1.3, 8), '#5e432b', [s * 0.93, 0.02, z * (length - 0.2)]).add(ball(0.08, 1), '#7a5d41', [s * 0.93, 0.7, z * (length - 0.2)]);
  }
  return k.mesh();
}
