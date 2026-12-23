// Every model is built from primitive shapes in code. No external assets.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Clay, hair, noise, bySteps } from './sculpt.js';
import { solidMat, plantMat, ghostMat, glowMat, KIND } from './surface.js';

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
  const pos = [], idx = [], P = R.map(r => new V3(r[0], r[1], r[2])), m = R.length;
  R.forEach((r, i) => {
    const t = P[Math.min(i + 1, m - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(), a = new V3(1, 0, 0); a.addScaledVector(t, -a.dot(t)); if (a.lengthSq() < 0.01) a.set(0, 0, 1); a.normalize(); const u = t.clone().cross(a);
    for (let j = 0; j < n; j++) { const q = j / n * 6.28319, v = P[i].clone().addScaledVector(a, Math.cos(q) * r[3]).addScaledVector(u, Math.sin(q) * r[4]); pos.push(v.x, v.y, v.z); if (i < m - 1) { const k = i * n + j, l = i * n + (j + 1) % n; idx.push(k, l, k + n, l, l + n, k + n); } }
  });
  for (const [i, f] of [[0, 1], [m - 1, 0]]) { const c = pos.length / 3; pos.push(P[i].x, P[i].y, P[i].z); for (let j = 0; j < n; j++) { const k = i * n + j, l = i * n + (j + 1) % n; idx.push(...(f ? [c, l, k] : [c, k, l])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const hash = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
// Weathered boulder: a ball pushed in and out, with some flat faces.
function boulder(r, seed = 1, d = 3) {
  if (fine < 0.7 && d > 1) d--;
  let g = new THREE.IcosahedronGeometry(r, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, r * 1e-3); const p = g.attributes.position, v = new THREE.Vector3();
  const flats = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(hash(seed + i) - 0.5, hash(seed + i + 20) - 0.35, hash(seed + i + 40) - 0.5).normalize());
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).divideScalar(r); let k = 1 + 0.1 * Math.sin(v.x * 4 + seed) * Math.cos(v.z * 5 - seed * 2) + 0.05 * Math.sin(v.y * 11 + v.x * 7 + seed); for (const f of flats) { const t = v.dot(f); if (t > 0.74) k = Math.min(k, 0.8 / t); } p.setXYZ(i, v.x * k * r, v.y * k * r, v.z * k * r); }
  g.computeVertexNormals(); return g;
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
const METAL = new Set(['#a9b0b5', '#4b4e55', '#cdd3d8', '#dfe5e8', '#caa85a', '#e9b949', '#c79a45', '#d9c27a', '#54575f', '#3d3a46', '#6b6474', '#c9ced2', '#7d7f86', '#7d848a', '#8d949a', '#aeb6bb', '#aeb4b8', '#8d7a4a', '#6f7478', '#a8873e', '#8d6a34', '#2b2426', '#8f8a9c', '#55585c', '#55524e', '#8b8780', '#5d5a58']);

const SKIN = new Set(['#e8b98e', '#d6a27c', '#8d9a55', '#7b874a', '#a8344a', '#767454', '#8c6a54', '#c9b0a6', '#d0572f', '#8f2f42', '#7b8581', '#6c7b72', '#3a2226', '#dcebee']);
const ROCK = new Set(['#80634a', '#71563f', '#8a6b4c', '#453c54', '#54495f', '#51475e', '#57525a', '#66606a', '#4d4852', '#cfddd6', '#c3d2cb', '#b3c4bd', '#8fa39b', '#7e8f86', '#a9a291', '#b5ae9c', '#c9c0aa', '#a59e8e', '#e2dac6']);
const kinds = {};
function kindOf(color) { // guesses what a colour is made of; the sets above settle the unclear ones
  if (color in kinds) return kinds[color];
  const h = new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace);
  return kinds[color] = METAL.has(color) ? KIND.metal : SKIN.has(color) ? KIND.skin : ROCK.has(color) ? KIND.stone : ['#ddd5c0', '#d9d0bb', '#efe6cf', '#e8dcc0', '#e8e2d0'].includes(color) ? KIND.bone : h.h > 0.18 && h.h < 0.44 && h.s > 0.15 ? KIND.leaf : h.h > 0.03 && h.h < 0.13 && h.s > 0.14 && h.s < 0.52 && h.l < 0.62 ? KIND.wood : h.s < 0.15 && h.l > 0.3 ? KIND.stone : KIND.cloth;
}
const iron = c => (METAL.add(c), c); // a shade that should look like metal
const whole = g => { if (!g.index) { const n = g.attributes.position.count, a = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); } return g; };
// Collects coloured shapes, then merges them into one solid mesh and one glowing mesh.
class Kit {
  solid = []; glow = [];
  constructor(kind = null) { this.kind = kind; } // set to make every shape the same kind of surface
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false) {
    const q = geo.parameters || {}, crisp = q.radialSegments <= 6 || q.detail === 0, g = crisp && geo.index ? geo.toNonIndexed() : geo.clone(); // corners are shared between triangles, which is much less work to draw
    if (crisp) g.computeVertexNormals(); // few-sided shapes keep crisp facets
    whole(g);
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), N = g.attributes.normal, T = g.attributes.tint, tag = this.kind ?? kindOf(color);
    for (let i = 0; i < n; i++) { const k = glow ? 1 : (T ? T.getX(i) : 0.9 + N.getY(i) * 0.14); a.set([c.r * k, c.g * k, c.b * k], i * 3); } // undersides are darker
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(tag === KIND.bone || METAL.has(color) || SKIN.has(color) ? kindOf(color) : tag), 1)); g.deleteAttribute('tint');
    (glow ? this.glow : this.solid).push(g);
    return this;
  }
  lit(geo, color, p, r, s) { return this.add(geo, color, p, r, s, true); }
  // Sculpted shapes and hairs bring their own colours (paint).
  form(geo, kind, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = whole(geo.clone()), n = g.attributes.position.count; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    g.setAttribute('color', g.attributes.paint); g.deleteAttribute('paint'); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1)); this.solid.push(g); return this;
  }
  join(o, p = [0, 0, 0], s = 1, r = [0, 0, 0]) { // moves another kit's shapes into this one
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(s, s, s));
    for (const g of o.solid) this.solid.push(g.applyMatrix4(m)); for (const g of o.glow) this.glow.push(g.applyMatrix4(m)); return this;
  }
  // shade: height over which the model fades from contact shadow to full brightness
  mesh(mat = solidMat, shade = 0) {
    const g = new THREE.Group();
    if (this.solid.length) {
      const geo = mergeGeometries(this.solid), p = geo.attributes.position, c = geo.attributes.color;
      if (shade) for (let i = 0; i < p.count; i++) { const k = 0.5 + 0.5 * Math.min(1, Math.max(0, p.getY(i)) / shade); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    if (this.glow.length) g.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat));
    return g;
  }
}
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const SIDES = [-1, 1];
// Bakes the parts that never move on their own into one mesh per material, so there is less to draw.
function fuse(root, moving = []) {
  const by = new Map(); root.updateMatrixWorld(true);
  for (const kid of [...root.children]) { if (moving.includes(kid)) continue; kid.traverse(m => { if (m.isMesh) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld)); } }); kid.removeFromParent(); }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = mat !== glowMat; root.add(m); }
  return root;
}

/* ---------- shared by everything alive ---------- */
const dull = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), tinge = (c, d, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(d), k).getHexString();
const bulk = v => v * 1.42 / fine; // facet size for the current graphics level
const PLANT = n => Math.round(n * fine * fine);
// A hand closed around something that runs along z through [0, y, 0].
function fist(c, s, y, z, g) {
  c.blob([s * 0.03 * g, y + 0.055 * g, z], [0.036 * g, 0.055 * g, 0.066 * g], { k: 0.03 * g });
  for (let i = 0; i < 4; i++) { const q = z + (1.5 - i) * 0.032 * g, r = (0.0185 - Math.abs(i - 1.2) * 0.0012) * g; c.limb([[s * 0.046 * g, y + 0.045 * g, q, r * 1.12], [s * 0.05 * g, y - 0.012 * g, q, r], [s * 0.012 * g, y - 0.042 * g, q, r], [-s * 0.034 * g, y - 0.016 * g, q, r * 0.85]], { k: 0.008 * g }); }
  c.limb([[s * 0.01 * g, y + 0.06 * g, z + 0.05 * g, 0.022 * g], [-s * 0.034 * g, y + 0.04 * g, z + 0.05 * g, 0.019 * g], [-s * 0.045 * g, y - 0.004 * g, z + 0.035 * g, 0.015 * g]], { k: 0.012 * g });
}

/* ---------- people: used by towers and by clan creeps ---------- */
function head(k, o, hy) {
  const skin = o.skin, trim = o.trim || '#caa85a';
  if (skin === BONE) { bareSkull(k, o, hy); } else {
    const c = new Clay(skin, 0.028), red = tinge(skin, '#b04a3a', 0.35), dark = dull(skin, 0.6), fiend = !!o.horns, slim = o.ears || fiend ? 0.9 : 1, v = -0.015 * (slim < 1); // half-worked head in clay
    c.blob([0, 0.075, -0.03], [0.14 * slim, 0.15, 0.17]).blob([0, -0.055, 0.04], [0.104 * slim, 0.135, 0.108]).blob([0, -0.178 + v, 0.1], [0.036, 0.03, 0.034]);
    c.both(q => c.limb([[q * 0.108 * slim, -0.03, -0.01, 0.034], [q * 0.094 * slim, -0.115, 0.03, 0.03], [q * 0.03, -0.18 + v, 0.09, 0.026]]).blob([q * 0.084 * slim, -0.012, 0.102], [0.036, 0.022, 0.036], { k: 0.022 }).limb([[q * 0.02, fiend ? 0.05 : 0.062, 0.146, 0.017], [q * 0.06, 0.07, 0.136, 0.018], [q * 0.105 * slim, fiend ? 0.088 : 0.056, 0.088, 0.016]], { k: 0.018 }));
    c.both(q => c.cut([q * 0.058, 0.026, 0.166], [0.03, 0.017, 0.032], { k: 0.016, c: dull(skin, 0.7) }).limb([[q * 0.034, 0.006, 0.139, 0.006], [q * 0.06, 0.0, 0.138, 0.0075], [q * 0.088, 0.01, 0.116, 0.006]], { k: 0.01 }));
    c.limb([[0, 0.055, 0.142, 0.014], [0, 0.005, 0.166, 0.015], [0, -0.032, 0.184, 0.019]], { k: 0.016 }).both(q => c.blob([q * 0.02, -0.04, 0.166], [0.014, 0.012, 0.016], { k: 0.01, c: red }).cut([q * 0.011, -0.054, 0.18], [0.006, 0.006, 0.01], { k: 0.005, c: '#3a1c16' }));
    c.limb([[-0.034, -0.103, 0.13, 0.007], [-0.01, -0.092, 0.148, 0.0095], [0.01, -0.092, 0.148, 0.0095], [0.034, -0.103, 0.13, 0.007]], { k: 0.009, c: red }).limb([[-0.03, -0.112, 0.128, 0.007], [0, -0.118, 0.145, 0.0115], [0.03, -0.112, 0.128, 0.007]], { k: 0.009, c: red }).stain([0, -0.106, 0.15], [0.034, 0.0035, 0.03], '#3a1c18', { soft: 0.006 });
    if (o.ears) c.both(q => c.limb([[q * 0.13, -0.01, -0.01, 0.026], [q * 0.19, 0.045, -0.045, 0.021], [q * 0.275, 0.13, -0.09, 0.004]], { k: 0.016 }).cut([q * 0.18, 0.035, -0.02], [0.045, 0.014, 0.014], { k: 0.01, rot: [0, q * 0.5, q * 0.75], c: red }));
    else c.both(q => c.blob([q * 0.146 * slim, 0.0, -0.012], [0.016, 0.04, 0.026], { k: 0.012, rot: [0.15, q * 0.5, 0], c: red }));
    if (o.hair) c.stain([0, 0.17, -0.09], [0.2, 0.12, 0.2], dull(o.hair, 0.7), { soft: 0.02 }); c.both(q => c.stain([q * 0.062, 0.073, 0.15], [0.036, 0.009, 0.03], o.hair ? dull(o.hair, 0.55) : '#2f231c', { rot: [0, 0, q * -0.12], soft: 0.007, much: 0.85 }).stain([q * 0.08, -0.04, 0.12], 0.03, red, { soft: 0.06, much: 0.45 })).stain([0, -0.13, 0.08], [0.12, 0.07, 0.1], dark, { soft: 0.09, much: o.ears ? 0 : 0.35 });
    c.rough = (x, y, z) => noise(x * 40, y * 40, z * 40) * 0.0012;
    const g = c.geo(bulk(0.0125), 0.95); k.form(g, KIND.skin, [0, hy, 0]);
    for (const q of SIDES) { if (o.eyes) k.add(ball(0.0175, 1), dull(o.eyes, 0.75), [q * 0.057, hy + 0.026, 0.13]).lit(ring(0.009, 0.0035, 10), o.eyes, [q * 0.056, hy + 0.026, 0.1455]); else k.add(ball(0.0175, 1), '#b9ab96', [q * 0.057, hy + 0.022, 0.1245]).add(ball(0.0115, 1), '#2f2015', [q * 0.056, hy + 0.022, 0.1345]); }
    if (o.beard) k.form(hair(g, PLANT(700), 0.009, [o.beard, dull(o.beard, 0.8)], ([x, y, z]) => y < -0.1 && z > 0.01 ? [x * 0.5, -1, 0.3, 0.22] : null), KIND.fur, [0, hy, 0]);
    if (o.hair) k.form(hair(g, PLANT(2300), 0.0145, [o.hair, dull(o.hair, 0.72), tinge(o.hair, '#ffffff', 0.12)], ([x, y, z], n, r) => { const top = y > 0.1 && z < 0.12; return top || Math.abs(x) < 0.12 && (z < 0.0 && y > -0.03 && Math.abs(x) > 0.05 || z < -0.08 && y > -0.12) ? [x * (top ? 2.2 : 0.25) + (r - 0.5) * 0.1, top ? 0.05 - (0.2 - y) * 6 : -1, -0.35 - (top ? 0.55 : 0), (top ? 0.17 : 0.3) * (o.mane || 1)] : null; }), KIND.fur, [0, hy, 0]);
    if (o.horns) { const h = new Clay(o.horns, 0.01); h.both(q => h.limb([[q * 0.085, 0.165, 0.03, 0.034], [q * 0.15, 0.25, 0.0, 0.029], [q * 0.19, 0.35, -0.06, 0.019], [q * 0.175, 0.45, -0.1, 0.004]]).stain([q * 0.175, 0.43, -0.09], 0.07, tinge(o.horns, '#c8b894', 0.45), { soft: 0.09 })); h.rough = (x, y) => Math.sin((Math.abs(x) * 0.5 + y) * 190) * 0.0024; k.form(h.geo(bulk(0.0165)), KIND.bone, [0, hy, 0]); }
  }
  if (o.hood) {
    const c = new Clay(o.hood, 0.04).blob([0, hy + 0.06, -0.045], [0.2, 0.225, 0.225]).limb([[0, hy + 0.0, -0.04, 0.19], [0, hy - 0.18, -0.04, 0.165], [0, hy - 0.27, -0.02, 0.2]]).limb([[0, hy + 0.22, -0.12, 0.09], [0, hy + 0.23, -0.24, 0.035]]).blob([0, hy - 0.31, 0.0], [0.27, 0.07, 0.2], { k: 0.06 });
    c.cut([0, hy - 0.02, 0.17], [0.132, 0.2, 0.2], { k: 0.02 }).cut([0, hy + 0.0, 0.03], [0.158, 0.205, 0.17], { k: 0.01, c: dull(o.hood, 0.4) }); c.rough = (x, y, z) => Math.sin(Math.atan2(x, z) * 8 + y * 24 + noise(x * 6, y * 6, z * 6) * 4) * 0.0065; k.form(c.geo(bulk(0.0215), 1.15), KIND.cloth);
  }
  if (o.helm) {
    const c = new Clay(o.helm, 0.012).blob([0, hy + 0.065, -0.02], [0.178, 0.19, 0.208]).limb([[0, hy + 0.0, -0.05, 0.176], [0, hy - 0.13, -0.075, 0.16]], { k: 0.04 }).blob([0, hy - 0.19, -0.13], [0.17, 0.035, 0.12], { k: 0.05 }).limb([[0, hy + 0.265, 0.03, 0.014], [0, hy + 0.255, -0.06, 0.016], [0, hy + 0.12, -0.225, 0.014]]);
    c.cut([0, hy - 0.19, 0.0], [0.142, 0.2, 0.3], { k: 0.008, c: '#1a1614' }).cut([0, hy - 0.11, 0.17], [0.112, 0.145, 0.16], { k: 0.012 }).limb([[-0.125, hy + 0.036, 0.13, 0.013], [-0.06, hy + 0.05, 0.18, 0.014], [0, hy + 0.055, 0.194, 0.015], [0.06, hy + 0.05, 0.18, 0.014], [0.125, hy + 0.036, 0.13, 0.013]], { k: 0.008, c: tinge(o.helm, trim, 0.7) }).limb([[0, hy + 0.05, 0.195, 0.015], [0, hy - 0.05, 0.208, 0.012]], { k: 0.01 }).both(q => c.limb([[q * 0.152, hy - 0.01, 0.055, 0.028], [q * 0.142, hy - 0.11, 0.075, 0.026], [q * 0.112, hy - 0.175, 0.095, 0.017]], { k: 0.012 }));
    c.rough = (x, y, z) => noise(x * 26, y * 26, z * 26) * 0.0022; k.form(c.geo(bulk(0.0165), 1.1), KIND.metal); for (const q of SIDES) for (const y of [0.0, -0.1]) k.add(ball(0.0085, 1), trim, [q * 0.176, hy + y, 0.06]);
  }
  if (o.plume) { const c = new Clay(dull(o.plume, 0.6), 0.02).limb([[0, hy + 0.2, 0.17, 0.018], [0, hy + 0.285, 0.05, 0.02], [0, hy + 0.27, -0.09, 0.02], [0, hy + 0.13, -0.21, 0.018]]), g = c.geo(bulk(0.018)); k.form(g, KIND.cloth).form(hair(g, PLANT(900), 0.009, [o.plume, dull(o.plume, 0.7)], ([x, y, z], n) => n[1] * 0.7 - n[2] * 0.5 > -0.2 ? [n[0] * 0.25, y - hy + 0.1, z * 1.3 - 0.12, 0.15] : null), KIND.fur); }
}
function bareSkull(k, o, hy) {
  const c = new Clay('#cfc3a4', 0.022); c.blob([0, 0.08, -0.03], [0.142, 0.145, 0.17]).blob([0, -0.05, 0.06], [0.082, 0.07, 0.085]).both(q => c.limb([[q * 0.03, 0.07, 0.14, 0.018], [q * 0.105, 0.055, 0.09, 0.018], [q * 0.105, -0.02, 0.085, 0.018], [q * 0.06, -0.035, 0.12, 0.018]]).limb([[q * 0.115, -0.05, 0.0, 0.016], [q * 0.09, -0.15, 0.03, 0.018], [q * 0.025, -0.185, 0.1, 0.019]]));
  c.both(q => c.cut([q * 0.056, 0.02, 0.15], [0.036, 0.032, 0.055], { k: 0.012, c: '#1c1410' })).cut([0, -0.035, 0.15], [0.017, 0.026, 0.035], { k: 0.008, c: '#1c1410' }).cut([0, -0.112, 0.12], [0.06, 0.008, 0.05], { k: 0.008, c: '#2a1c12' });
  for (let i = -3; i <= 3; i++) c.limb([[i * 0.014, -0.078, 0.138 - i * i * 0.003, 0.0075], [i * 0.014, -0.102, 0.138 - i * i * 0.003, 0.006]], { k: 0.003 }).limb([[i * 0.013, -0.12, 0.13 - i * i * 0.003, 0.006], [i * 0.013, -0.145, 0.128 - i * i * 0.003, 0.0075]], { k: 0.003 });
  c.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.002; k.form(c.geo(bulk(0.0135), 1.2), KIND.bone, [0, hy, 0]); for (const q of SIDES) k.lit(ball(0.016, 1), o.eyes || '#ffcf5a', [q * 0.056, hy + 0.02, 0.105]);
}
// Returns { root, legs, arm }. Faces +Z, feet at y = 0, about 1.8 tall, with natural proportions.
function person(o) {
  if (o.jaw) return brute(o);
  const k = new Kit(), w = o.wide || 1, d = 1 + (w - 1) * 0.8, skin = o.skin, cloth = o.cloth, trim = o.trim || '#caa85a', sleeve = o.sleeve || cloth, leather = '#4a3222', big = w > 1.3;
  { const c = new Clay(cloth, 0.05); c.blob([0, 0.92, 0], [0.155 * w, 0.12, 0.118 * d]).limb([[0, 0.95, 0.004, 0.132 * w], [0, 1.12, 0.004, 0.14 * w]]).blob([0, 1.25, 0.0], [0.178 * w, 0.18, 0.125 * d]).both(q => c.blob([q * 0.055 * w, 1.29, 0.048 * d], [0.1 * w, 0.085, 0.062], { k: 0.07 }).limb([[q * 0.05 * w, 1.45, -0.02, 0.052], [q * 0.19 * w, 1.385, -0.012, 0.062]], { k: 0.05 }).blob([q * 0.1 * w, 1.33, -0.085], [0.075, 0.09, 0.035]));
    c.rough = (x, y, z) => (Math.sin(y * 44 + Math.abs(x) * 30 + noise(x * 7, y * 5, z * 7) * 3) * 0.0042 * Math.max(0, 1 - Math.abs(y - 1.05) * 5) + Math.sin(x * 60 + y * 22) * 0.0022 * Math.max(0, 1 - Math.abs(y - 1.3) * 6)); // cloth bunches at the waist
    const n = new Clay(skin, 0.03).limb([[0, 1.4, -0.015, 0.062], [0, 1.5, 0.0, 0.05 * (big ? 1.4 : 1)], [0, 1.6, 0.014, 0.052 * (big ? 1.3 : 1)]]); n.both(q => n.limb([[q * 0.045, 1.57, -0.005, 0.014], [q * 0.012, 1.44, 0.045, 0.014]], { k: 0.015 }));
    k.form(c.geo(bulk(0.026), 1.1), KIND.cloth).form(n.geo(bulk(0.02)), KIND.skin).add(ring(0.066 * (big ? 1.4 : 1), 0.014, 18), dull(cloth, 0.8), [0, 1.455, -0.006], [1.45, 0, 0], [1.1, 1, 1]); }
  // tunic skirt with folds, belt, buckle, pouch
  k.add(drape([[0.205, 0.55], [0.212, 0.56], [0.196, 0.72], [0.172, 0.88], [0.146, 1]], 8, 0.09, 36), cloth, [0, 0, 0], [0, 0, 0], [w, 1, d * 0.84]).add(drape([[0.216, 0.545], [0.22, 0.56], [0.211, 0.595]], 8, 0.09, 36), tinge(trim, cloth, 0.6), [0, 0, 0], [0, 0, 0], [w, 1, d * 0.84]);
  k.add(ring(0.158, 0.022, 28), leather, [0, 0.97, 0.004], [1.571, 0, 0], [w, d * 0.84, 1.3]).add(box(0.062, 0.058, 0.02), trim, [0, 0.97, 0.146 * d]).add(box(0.085, 0.095, 0.05), leather, [0.13 * w, 0.89, 0.1 * d], [0, 0.6, 0]);
  if (o.cape) { for (const f of [1, 0.965]) k.add(drape([[0.33 * f, 0.13], [0.3 * f, 0.42], [0.25 * f, 0.86], [0.215 * f, 1.2], [0.15 * f, 1.43]], 7, 0.13, 26, 1.75, 2.78), o.cape, [0, 0, -0.03], [0.06, 0, 0], [w * 1.1, 1, d * 0.95]); k.add(ring(0.15, 0.03, 22, 3.6), o.cape, [0, 1.43, -0.01], [1.571, 0, 2.9], [w, d * 0.8, 1.2]).add(ball(0.026, 1), trim, [0.09 * w, 1.4, 0.12 * d]); }
  if (o.plate) {
    const c = new Clay(o.plate, 0.05).blob([0, 1.225, 0.006], [0.19 * w, 0.21, 0.13 * d]).limb([[0, 0.99, 0.004, 0.142 * w], [0, 1.1, 0.006, 0.156 * w]]); c.blob([0, 1.27, 0.062 * d], [0.165 * w, 0.14, 0.092 * d], { k: 0.06 }).limb([[0, 1.36, 0.135 * d, 0.012], [0, 1.2, 0.166 * d, 0.014], [0, 1.02, 0.128 * d, 0.012]], { k: 0.03 }).cut([0, 1.47, 0.03], [0.12 * w, 0.075, 0.13], { k: 0.02 }).both(q => c.cut([q * 0.235 * w, 1.33, 0], [0.065, 0.11, 0.12], { k: 0.015 }).stain([q * 0.05 * w, 1.375, 0.13], [0.06 * w, 0.009, 0.05], trim, { rot: [0, 0, q * 0.35], soft: 0.006 }));
    for (let i = 0; i < 3; i++) c.blob([0, 0.985 - i * 0.048, 0.006], [(0.152 + i * 0.014) * w, 0.03, (0.12 + i * 0.014) * d], { k: 0.005, c: dull(o.plate, 1 - i * 0.06) }); c.rough = (x, y, z) => noise(x * 22, y * 22, z * 22) * 0.0028; k.form(c.geo(bulk(0.0225), 1.15), KIND.metal);
    for (const s of SIDES) { for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(0.105 - i * 0.006, 16, 8, 0, 6.283, 0, 1.45), o.plate, [s * (0.245 + i * 0.018) * w, 1.395 - i * 0.052, 0], [0, 0, -s * (0.5 + i * 0.22)], [1.05 * (big ? 1.25 : 1), 0.95, 1.05 * (big ? 1.25 : 1)]); k.add(loft([[s * 0.08 * w, 0.89, 0.128 * d, 0.056 * w, 0.014], [s * 0.088 * w, 0.8, 0.148 * d, 0.062 * w, 0.013], [s * 0.095 * w, 0.72, 0.164 * d, 0.04 * w, 0.008]], 8), iron(dull(o.plate, 0.9))); }
  }
  const hk = new Kit(); if (!o.twin) { head(hk, o, 0); k.join(hk, [0, 1.655, 0.012], big ? 0.84 : 0.735); }
  // left arm hangs ready, right arm swings with the weapon
  const limb = (m, s) => {
    const g = big ? 1.42 : 1, bare = sleeve === skin, c = new Clay(sleeve, 0.03); c.blob([0, -0.012, 0], [0.068 * g, 0.075 * g, 0.069 * g]).limb([[0, -0.06, 0, 0.056 * g], [0, -0.16, 0.008, 0.055 * g], [0, -0.285, -0.004, 0.043 * g]]).limb([[0, -0.285, -0.004, 0.044 * g], [0, -0.37, 0.008, 0.049 * g], [0, -0.52, 0.004, 0.035 * g]]);
    c.rough = bare ? (x, y, z) => noise(x * 20, y * 14, z * 20) * 0.002 : (x, y, z) => Math.sin(y * 95 + x * 40 + noise(x * 9, y * 9, z * 9) * 3) * (0.0014 + 0.0036 * Math.max(0, 1 - Math.abs(y + 0.27) * 9)); // creases at the elbow
    m.form(c.geo(bulk(0.02)), bare ? KIND.skin : KIND.cloth).add(loft([[0, -0.35, 0.006, 0.055 * g, 0.057 * g], [0, -0.42, 0.006, 0.055 * g, 0.057 * g], [0, -0.525, 0.004, 0.042 * g, 0.044 * g]], 12), o.bracer || leather); for (const y of [-0.375, -0.49]) m.add(ring((y < -0.4 ? 0.047 : 0.057) * g, 0.006, 14), dull(o.bracer || leather, 0.6), [0, y, 0.005], [1.571, 0, 0]);
    const f = new Clay(skin, 0.02).limb([[0, -0.5, 0.004, 0.03 * g], [s * 0.012, -0.56, 0.004, 0.03 * g]]); fist(f, s, -0.595, 0.004, 0.98 * g); if (s < 0) f.blob([0, -0.595, 0.004], [0.024 * g, 0.028 * g, 0.058 * g]); m.form(f.geo(bulk(0.0135)), KIND.skin);
  };
  const left = new Kit(), arm = new Kit(); limb(left, -1); limb(arm, 1); if (o.hold) { const t = new Kit(); o.hold(t); arm.join(t, [0, -0.135, 0]); }
  const body = k.mesh(o.mat), l = at(left.mesh(o.mat), -0.225 * w - 0.01, 1.375, 0), a = at(arm.mesh(o.mat), 0.225 * w + 0.01, 1.375, 0);
  l.rotation.set(-0.42, 0, -0.16); a.rotation.x = -0.9;
  const boots = o.boots || '#3b2c22', G = big ? 1.4 : 1, legs = SIDES.map(s => {
    const m = new Kit(), c = new Clay(o.legs || tinge(boots, '#6a6058', 0.35), 0.03).limb([[0, 0.02, 0, 0.088 * G], [0, -0.16, 0.012, 0.08 * G], [0, -0.36, 0.014, 0.056 * G]]).limb([[0, -0.37, 0.016, 0.056 * G], [0, -0.5, -0.008, 0.058 * G]]); c.rough = (x, y, z) => Math.sin(y * 80 + x * 30 + noise(x * 9, y * 9, z * 9) * 3) * (0.001 + 0.004 * Math.max(0, 1 - Math.abs(y + 0.38) * 9)); m.form(c.geo(bulk(0.024)), KIND.cloth);
    const b = new Clay(boots, 0.03).limb([[0, -0.46, 0, 0.066 * G], [0, -0.56, -0.012, 0.07 * G], [0, -0.7, -0.006, 0.05 * G], [0, -0.79, -0.012, 0.048 * G]]).limb([[0, -0.8, -0.045, 0.04 * G], [0, -0.8, 0.05, 0.043 * G], [0, -0.818, 0.125, 0.034 * G]]).blob([0, -0.848, 0.04], [0.05 * G, 0.014, 0.125], { k: 0.006, c: dull(boots, 0.45) }); b.rough = (x, y, z) => Math.sin(y * 110 + z * 40) * 0.0026 * Math.max(0, 1 - Math.abs(y + 0.72) * 9); m.form(b.geo(bulk(0.0205)), KIND.wood).add(ring(0.068 * G, 0.014, 16), dull(boots, 1.35), [0, -0.455, 0.0], [1.571, 0, 0]);
    if (o.plate) m.add(loft([[0, -0.4, 0.034, 0.05 * G, 0.045 * G], [0, -0.55, 0.02, 0.056 * G, 0.056 * G], [0, -0.74, 0.012, 0.042 * G, 0.045 * G]], 12), o.plate).add(ball(0.05 * G, 1), o.plate, [0, -0.385, 0.05], [0, 0, 0], [1, 1, 0.6]);
    return at(m.mesh(o.mat), s * 0.085 * w, 0.865, 0);
  });
  const extra = (o.twin ? SIDES : []).map(e => { const t = new Kit(); head(t, { ...o, horns: e > 0 ? o.horns : null, hair: e > 0 ? null : '#2a2320' }, 0); const u = new Kit().add(loft([[0, -0.3, 0, 0.09, 0.09], [0, -0.1, 0, 0.075, 0.08]], 12), skin).join(t, [0, 0, 0], 0.8), m = at(u.mesh(o.mat), e * 0.175, 1.7, 0.03); m.rotation.set(0, e * 0.25, -e * 0.22); return m; });
  return { root: group(body, l, a, ...legs, ...extra), legs, arm: a };
}

/* ---------- ogres: sculpted in one piece, with hide, iron and trophies on top ---------- */
function ogreHead(o) {
  const k = new Kit(), skin = o.skin, red = tinge(skin, '#a8503c', 0.42), dark = dull(skin, 0.55), pale = tinge(skin, '#d8cda0', 0.3), c = new Clay(skin, 0.035);
  c.blob([0, 0.095, -0.05], [0.148, 0.125, 0.172]).blob([0, -0.07, 0.03], [0.15, 0.13, 0.15]).blob([0, -0.15, 0.115], [0.108, 0.066, 0.082]);
  c.both(s => c.limb([[s * 0.142, -0.01, -0.03, 0.05], [s * 0.128, -0.14, 0.05, 0.056], [s * 0.06, -0.185, 0.13, 0.045]]).blob([s * 0.108, 0.0, 0.112], [0.046, 0.034, 0.042], { k: 0.025 }).limb([[s * 0.012, 0.066, 0.168, 0.027], [s * 0.066, 0.09, 0.162, 0.032], [s * 0.132, 0.092, 0.085, 0.027]], { k: 0.018 }));
  c.both(s => c.cut([s * 0.062, 0.032, 0.19], [0.035, 0.021, 0.048], { k: 0.018, c: dull(skin, 0.5) }).limb([[s * 0.036, 0.008, 0.166, 0.009], [s * 0.068, 0.0, 0.16, 0.011], [s * 0.1, 0.012, 0.134, 0.008]], { k: 0.012 }));
  c.limb([[0, 0.075, 0.15, 0.026], [0, 0.02, 0.182, 0.032], [0, -0.022, 0.206, 0.038]], { k: 0.02, c: tinge(skin, red, 0.6) }).both(s => c.blob([s * 0.042, -0.034, 0.186], [0.029, 0.024, 0.03], { k: 0.016, c: red }).cut([s * 0.026, -0.058, 0.214], [0.014, 0.012, 0.02], { k: 0.008, c: '#2a1712' }));
  c.limb([[-0.092, -0.098, 0.142, 0.015], [-0.04, -0.07, 0.182, 0.016], [0, -0.076, 0.19, 0.015], [0.04, -0.07, 0.182, 0.016], [0.092, -0.098, 0.142, 0.015]], { k: 0.014, c: tinge(red, dark, 0.3) }); // upper lip
  c.limb([[-0.1, -0.112, 0.146, 0.018], [-0.045, -0.118, 0.2, 0.022], [0.045, -0.118, 0.2, 0.022], [0.1, -0.112, 0.146, 0.018]], { k: 0.016, c: red }); // jutting lower lip
  c.both(s => c.limb([[s * 0.142, 0.015, -0.03, 0.034], [s * 0.21, 0.05, -0.07, 0.03], [s * 0.285, 0.045, -0.11, 0.011]], { k: 0.02, c: tinge(skin, red, 0.35) }).cut([s * 0.215, 0.045, -0.035], [0.05, 0.02, 0.022], { k: 0.012, c: red, rot: [0, s * 0.45, s * 0.12] }));
  c.both(s => c.limb([[s * 0.05, -0.03, 0.17, 0.007], [s * 0.1, -0.075, 0.148, 0.009], [s * 0.118, -0.12, 0.11, 0.008]], { k: 0.012 })); // folds beside the mouth
  for (let i = 0; i < 9; i++) { const a = hash(i + 3) * 6.28, q = hash(i + 9) * 0.6; c.blob([Math.sin(a) * (0.1 + q * 0.06), 0.02 + Math.cos(a) * 0.12, 0.07 + hash(i + 5) * 0.08], 0.011 + hash(i) * 0.008, { k: 0.01, c: pale }); }
  c.stain([0, 0.2, -0.08], [0.16, 0.07, 0.17], dark, { soft: 0.12, much: 0.5 }).stain([0.07, 0.05, 0.17], [0.012, 0.11, 0.1], tinge(skin, '#e0a890', 0.6), { rot: [0, 0, 0.35], soft: 0.012, much: 0.8 }); // darker scalp, old scar
  c.rough = (x, y, z) => Math.sin(y * 150 + Math.sin(x * 26) * 1.2) * 0.0022 * Math.max(0, 1 - Math.abs(y - 0.145) * 14) * (z > 0 ? 1 : 0) + noise(x * 34, y * 34, z * 34) * 0.0022;
  const g = c.geo(bulk(0.0125), 1.1); k.form(g, KIND.skin);
  const mouth = new Clay('#3a1614', 0.01).limb([[-0.088, -0.106, 0.146, 0.011], [0, -0.097, 0.196, 0.012], [0.088, -0.106, 0.146, 0.011]]); k.form(mouth.geo(bulk(0.016)), KIND.cloth);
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
  const w = (o.wide || 1.5) / 1.5, skin = o.skin, dark = dull(skin, 0.62), pale = tinge(skin, '#d6c79a', 0.38), hide = o.cloth, leather = '#4a3323', k = new Kit(), c = new Clay(skin, 0.055), X = v => v * w;
  c.blob([0, 0.85, -0.02], [X(0.24), 0.15, 0.19]).blob([0, 1.03, 0.08], [X(0.285), 0.235, 0.24], { c: pale }).blob([0, 0.915, 0.12], [X(0.225), 0.115, 0.185], { k: 0.035, c: pale }).blob([0, 1.25, -0.03], [X(0.32), 0.25, 0.205]).blob([0, 1.4, -0.12], [X(0.25), 0.15, 0.14]);
  c.both(s => c.blob([X(s * 0.135), 1.305, 0.125], [X(0.145), 0.092, 0.085], { k: 0.03, rot: [0.15, s * 0.25, -s * 0.15] }).blob([X(s * 0.275), 1.16, -0.05], [0.075, 0.2, 0.11]).limb([[X(s * 0.08), 1.56, -0.02, 0.085], [X(s * 0.2), 1.49, -0.05, 0.095], [X(s * 0.35), 1.4, -0.03, 0.095]], { k: 0.05 }).limb([[X(s * 0.05), 1.42, 0.12, 0.022], [X(s * 0.3), 1.44, 0.07, 0.024]], { k: 0.03 }).blob([X(s * 0.2), 0.96, -0.02], [0.09, 0.075, 0.13], { k: 0.04 }).blob([X(s * 0.17), 1.36, -0.2], [0.1, 0.12, 0.05], { rot: [0, 0, s * 0.3] }));
  c.limb([[0, 1.42, -0.02, 0.13], [0, 1.52, 0.04, 0.118], [0, 1.6, 0.1, 0.1]]).cut([0, 1.0, 0.335], [0.022, 0.016, 0.03], { k: 0.02, c: dark });
  c.limb([[0, 1.5, -0.25, 0.006], [0, 1.3, -0.262, 0.012], [0, 1, -0.24, 0.012]], { cut: true, k: 0.05 });
  c.both(s => c.stain([X(s * 0.15), 1.275, 0.21], [0.026, 0.022, 0.05], tinge(skin, '#7a3c30', 0.6), { soft: 0.015 })).stain([0, 1.48, -0.2], [0.4, 0.2, 0.16], dark, { soft: 0.18, much: 0.7 }).stain([X(-0.12), 1.12, 0.27], [0.014, 0.13, 0.12], tinge(skin, '#e2ab92', 0.65), { rot: [0, 0, 0.7], soft: 0.014 }).stain([X(-0.17), 1.09, 0.26], [0.011, 0.1, 0.12], tinge(skin, '#e2ab92', 0.65), { rot: [0, 0, 0.8], soft: 0.012 });
  for (let i = 0; i < 12; i++) { const a = 1.9 + hash(i) * 2.5; c.blob([Math.sin(a) * X(0.3), 1.25 + hash(i + 4) * 0.25, Math.cos(a) * 0.24], 0.014 + hash(i + 8) * 0.012, { k: 0.014, c: dark }); }
  c.rough = (x, y, z) => noise(x * 13, y * 13, z * 13) * 0.004 + noise(x * 40, y * 40, z * 40) * 0.0018 + (z > 0.1 ? Math.sin(y * 62 + x * x * 26) * 0.0032 * Math.max(0, 1 - Math.abs(y - 0.9) * 8) : 0);
  const g = c.geo(bulk(0.029), 1.25); k.form(g, KIND.skin);
  k.form(hair(g, PLANT(420), 0.006, '#231a14', ([x, y, z], n) => y > 1.22 && (z > 0.12 && Math.abs(x) < 0.16 || z < -0.16 && Math.abs(x) < 0.12) ? [n[0], -0.9, n[2] * 0.6, 0.06] : null), KIND.fur);
  // hide loincloth: ragged layers, then a fur roll and a wide belt with a skull
  const rag = (y0, y1, r0, r1, from, arc, col, seed) => { const n = few(34), m = 6, pos = [], pt = [], ix = [], C = new THREE.Color(col); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = from + arc * i / n, e = 1 - 0.3 * hash(i * 1.7 + seed) - 0.12 * Math.sin(i * 0.9 + seed), t = j / m * e, r = (r0 + (r1 - r0) * t) * (1 + 0.05 * Math.sin(a * 9 + seed) * t), q = (0.55 + 0.45 * (1 - t)) * (0.85 + 0.3 * hash(i * 3 + j + seed)); pos.push(Math.sin(a) * r * w, y0 + (y1 - y0) * t, Math.cos(a) * r * 0.86 + 0.02); pt.push(C.r * q, C.g * q, C.b * q); if (i < n && j < m) { const u = j * (n + 1) + i; ix.push(u, u + n + 1, u + 1, u + 1, u + n + 1, u + n + 2); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('paint', new THREE.Float32BufferAttribute(pt, 3)); b.setIndex(ix); b.computeVertexNormals(); return b; };
  const under = rag(0.88, 0.52, 0.262, 0.31, 0, 6.2832, hide, 2), flap = rag(0.9, 0.36, 0.292, 0.32, -0.62, 1.24, tinge(hide, '#8a6a48', 0.35), 7), tail = rag(0.9, 0.42, 0.285, 0.325, 2.5, 1.28, dull(hide, 0.8), 4);
  k.form(under, KIND.cloth).form(flap, KIND.cloth).form(tail, KIND.cloth);
  k.form(hair(flap, PLANT(500), 0.007, ['#7a6248', '#594531'], ([x, y], n, r) => y < 0.6 || r > 0.6 ? [n[0] * 0.5, -1, 0.25, 0.075] : null, 5), KIND.fur);
  const belt = c.strap([0, 0.9, 0], [0, 1, 0.06], 0.085, leather, { thick: 0.022, n: few(44) }); k.form(hair(belt, PLANT(1000), 0.009, ['#6a5540', '#4f3e2e', '#86705a'], ([x, y, z], n, r) => y < 0.88 ? [n[0], -0.75, n[2], 0.1] : r > 0.6 ? [n[0], 0.7, n[2], 0.06] : null, 9), KIND.fur).form(belt, KIND.wood);
  const zb = 0.3; { const b = new Clay('#cfc2a0', 0.02).blob([0, 0.03, 0], [0.056, 0.05, 0.05]).blob([0, -0.03, 0.012], [0.036, 0.036, 0.034]); b.both(s => b.cut([s * 0.024, 0.014, 0.05], [0.017, 0.016, 0.024], { k: 0.008, c: '#2a1c12' })).cut([0, -0.018, 0.052], [0.008, 0.013, 0.016], { k: 0.006, c: '#2a1c12' }); for (let i = -2; i <= 2; i++) b.limb([[i * 0.011, -0.05, 0.036, 0.006], [i * 0.011, -0.07, 0.034, 0.005]], { k: 0.004 }); let z = zb; for (let q = 0.5; q > 0.1; q -= 0.005) if (c.at(0, 0.9, q) < 0.02) { z = q; break; } k.form(b.geo(bulk(0.012)), KIND.bone, [0, 0.905, z + 0.015], [-0.12, 0, 0], 1.25); }
  k.form(c.strap([0, 1.2, 0], [0.72, 0.7, -0.05], 0.062, leather, { thick: 0.016, n: few(46) }), KIND.wood);
  if (o.plate) k.form(c.strap([0, 1.2, 0], [-0.72, 0.7, -0.05], 0.062, dull(leather, 0.8), { thick: 0.012, n: few(46) }), KIND.wood);
  for (let i = 0; i < 5; i++) { const x = X(-0.17 + i * 0.07), y = 1.35 - i * 0.075; let z = 0.5; while (z > 0 && c.at(x, y, z) > 0.012) z -= 0.006; k.add(ball(0.013, 1), '#a9b0b5', [x, y - 0.02, z + 0.012]); }
  // necklace of teeth
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.24, x = Math.sin(a) * X(0.2), y = 1.44 - Math.cos(a) * 0.075; let z = 0.5; while (z > 0 && c.at(x, y, z) > 0.008) z -= 0.006; k.add(cone(0.014, 0.062 + (i % 2) * 0.02, 6), i % 3 ? '#d9d0bb' : '#b8a880', [x, y - 0.025, z + 0.012], [3.0, 0, a * 0.5]); }
  if (o.plate) for (const s of SIDES) { // hammered iron on both shoulders
    const p = new Kit(), m = new Clay(o.plate, 0.01).blob([0, 0, 0], [0.165, 0.13, 0.17]).cut([-s * 0.02, -0.1, 0], [0.2, 0.09, 0.2], { k: 0.012 }).limb([[s * 0.158, -0.012, -0.08, 0.016], [s * 0.168, -0.012, 0, 0.016], [s * 0.158, -0.012, 0.08, 0.016]]); m.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.004; p.form(m.geo(bulk(0.024)), KIND.metal);
    for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.48; p.add(ball(0.011, 1), '#c9b27c', [s * Math.cos(a) * 0.158, 0.012, Math.sin(a) * 0.163]); } if (s > 0 || o.horns) for (let i = 0; i < 3; i++) p.form(new Clay('#b9ab88', 0.01).limb([[0, 0, 0, 0.03], [0, 0.07, 0, 0.02], [0, 0.14, 0, 0.004]]).geo(bulk(0.02)), KIND.bone, [s * (0.05 + (i === 1 ? 0.02 : 0)), 0.105, (i - 1) * 0.085], [(i - 1) * 0.4, 0, -s * 0.45]);
    k.join(p, [s * (X(0.375) + 0.015), 1.45, -0.03], 1, [0, 0, -s * 0.42]);
  }
  if (o.cape) { for (const f of [1, 0.965]) k.add(drape([[0.33 * f, 0.13], [0.3 * f, 0.42], [0.27 * f, 0.86], [0.24 * f, 1.2], [0.17 * f, 1.46]], 7, 0.13, 26, 1.75, 2.78), o.cape, [0, 0, -0.06], [0.06, 0, 0], [w * 1.5, 1, 1.25]); const f = c.strap([0, 1.47, -0.03], [0, 1, 0.45], 0.06, '#5a4634', { thick: 0.03, n: few(40) }); k.form(hair(f, PLANT(1100), 0.01, ['#6a5540', '#4a3a2c', '#8a7660'], (p, n) => [n[0], n[1] * 0.5 - 0.35, n[2], 0.13], 4), KIND.fur); }
  // arms: heavy shoulders, thick forearms bound in leather
  const arms = [-1, 1].map(s => {
    const m = new Kit(), a = new Clay(skin, 0.04); a.blob([s * 0.02, -0.02, 0], [0.12, 0.13, 0.122]).limb([[s * 0.035, -0.08, 0.02, 0.082], [s * 0.04, -0.19, 0.03, 0.088], [s * 0.035, -0.31, 0.01, 0.062]]).limb([[s * 0.05, -0.1, -0.05, 0.05], [s * 0.05, -0.2, -0.05, 0.055], [s * 0.04, -0.32, -0.03, 0.045]], { k: 0.03 }).limb([[s * 0.035, -0.33, 0, 0.064], [s * 0.04, -0.42, 0.018, 0.08], [s * 0.022, -0.57, 0.008, 0.052], [s * 0.015, -0.62, 0, 0.05]]);
    fist(a, s, -0.68, 0, 1.42); if (s < 0) a.blob([0, -0.68, 0], [0.034, 0.04, 0.085]); a.stain([s * 0.09, -0.12, 0], [0.09, 0.28, 0.16], dark, { soft: 0.12, much: 0.55 }).stain([0, -0.7, 0], [0.12, 0.06, 0.12], tinge(skin, '#8a4a38', 0.35), { soft: 0.05, much: 0.8 }); a.rough = (x, y, z) => noise(x * 16, y * 11, z * 16) * 0.0035 + Math.max(0, 1 - Math.abs(noise(x * 9 + 2, y * 5, z * 9)) * 9) * -0.0035;
    const q = a.geo(bulk(0.024), 1.2); m.form(q, KIND.skin); m.form(hair(q, PLANT(240), 0.005, '#231a14', ([x, y], n) => y < -0.3 && y > -0.6 && n[0] * s > 0 ? [n[0], -0.8, n[2], 0.05] : null), KIND.fur);
    for (let i = 0; i < 4; i++) m.form(a.strap([s * 0.03, -0.42 - i * 0.045, 0.012], [0.12 * (i % 2 ? 1 : -1), 1, 0.1], 0.05, i % 2 ? leather : dull(o.bracer || leather, 1.2), { reach: 0.16, thick: 0.011, n: few(22) }), KIND.wood);
    if (o.hold && s > 0) { const t = new Kit(); o.hold(t); m.join(t, [0, -0.22, 0]); }
    return m;
  });
  const legs = SIDES.map(s => {
    const m = new Kit(), a = new Clay(skin, 0.045); a.limb([[0, 0, 0, 0.135], [s * 0.01, -0.16, 0.02, 0.122], [s * 0.005, -0.33, 0.025, 0.083]]).blob([0, -0.375, 0.05], [0.066, 0.062, 0.05], { k: 0.03 }).limb([[0, -0.4, 0, 0.075], [s * 0.01, -0.5, -0.025, 0.09], [0, -0.68, -0.005, 0.056]]).limb([[0, -0.7, -0.05, 0.062], [0, -0.715, 0.05, 0.066], [s * 0.012, -0.745, 0.13, 0.052]]);
    for (let i = 0; i < 4; i++) { const x = s * (0.066 - i * 0.041), r = 0.034 - i * -0.003 * 0 - (i < 3 ? (3 - i) * 0.003 : -0.005); a.limb([[x * 0.9, -0.755, 0.14, r], [x * 1.1, -0.768, 0.195 + (i === 3 ? 0.01 : 0) - (i ? 0 : 0.025), r * 0.95]], { k: 0.012 }); m.add(ball(0.017, 1), '#3a3022', [x * 1.12, -0.752, 0.22 + (i === 3 ? 0.012 : 0) - (i ? 0 : 0.025)], [0.4, 0, 0], [1, 0.45, 0.9]); }
    a.stain([0, -0.77, 0.08], [0.12, 0.09, 0.22], '#4a3a28', { soft: 0.09, much: 0.65 }); a.rough = (x, y, z) => noise(x * 15, y * 12, z * 15) * 0.0045 + (y < -0.65 ? 0 : Math.sin(y * 120) * 0.0016 * Math.max(0, 1 - Math.abs(y + 0.38) * 16));
    m.form(a.geo(bulk(0.026), 1.2), KIND.skin); for (let i = 0; i < 3; i++) m.form(a.strap([0, -0.52 - i * 0.055, -0.012], [0.16 * (i % 2 ? 1 : -1), 1, 0], 0.058, i % 2 ? '#6a5842' : '#57462f', { reach: 0.17, thick: 0.01, n: few(22) }), KIND.cloth);
    if (o.plate) { const q = new Clay(o.plate, 0.01).blob([0, 0, -0.02], [0.082, 0.095, 0.062]); m.form(q.geo(bulk(0.024)), KIND.metal, [0, -0.37, 0.075]).add(cone(0.02, 0.07, 7), '#b9ab88', [0, -0.37, 0.155], [1.5, 0, 0]); }
    return at(m.mesh(), s * X(0.145), 0.8, 0);
  });
  const l = at(arms[0].mesh(), -X(0.375), 1.385, -0.02), a = at(arms[1].mesh(), X(0.375), 1.385, -0.02); l.rotation.set(-0.3, 0, -0.2); a.rotation.x = -0.9;
  const heads = (o.twin ? SIDES : [0]).map(e => { const n = new Kit(); if (o.twin) n.form(new Clay(skin, 0.04).limb([[0, -0.36, -0.1, 0.12], [0, -0.2, -0.06, 0.115], [0, -0.05, -0.02, 0.1]]).geo(bulk(0.026)), KIND.skin); n.join(ogreHead({ ...o, horns: e >= 0 ? o.horns : null, mane: e < 0 ? '#5a2a18' : '#241a14' }), [0, 0, 0], 0.98); const m = at(n.mesh(), e * X(0.18), o.twin ? 1.66 : 1.645, 0.15); m.rotation.set(0.05, e * 0.3, -e * 0.24); return m; });
  return { root: group(k.mesh(), l, a, ...legs, ...heads), legs, arm: a };
}
const grip = (k, a, b, r, c = '#3b2a1e') => { k.add(cyl(r, r, b - a, 9), c, [0, -0.46, (a + b) / 2], [1.571, 0, 0]); for (let z = a + 0.02; z < b; z += 0.03) k.add(ring(r + 0.001, 0.0045, 9), dull(c, 1.5), [0, -0.46, z], [0.2, 0, 0]); }; // leather wound round a handle
const blade = (k, a, b, w, t, c, lit) => { const L = b - a, g = loft([[0, -0.46, a, t, w], [0, -0.46, a + L * 0.55, t * 0.9, w * 0.88], [0, -0.46, a + L * 0.86, t * 0.75, w * 0.68], [0, -0.46, b, 0.001, 0.003]], 4, 3); if (lit) k.lit(g, c); else k.add(g, c).add(box(t * 2.25, w * 0.34, L * 0.62), iron(dull(c, 0.62)), [0, -0.46, a + L * 0.33]); };
const bow = k => {
  const c = new Clay('#8a6238', 0.012).limb([[0, -0.46, 0.0, 0.021], [0, -0.38, 0.012, 0.019], [0, -0.2, -0.02, 0.016], [0, -0.05, -0.1, 0.013], [0, 0.02, -0.17, 0.01], [0, 0.07, -0.18, 0.008]]).limb([[0, -0.46, 0.0, 0.021], [0, -0.54, 0.012, 0.019], [0, -0.72, -0.02, 0.016], [0, -0.87, -0.1, 0.013], [0, -0.94, -0.17, 0.01], [0, -0.99, -0.18, 0.008]]); c.stain([0, -0.46, 0], [0.05, 0.075, 0.05], '#3b2a1e', { soft: 0.006 }).stain([0, 0.02, -0.15], 0.06, '#d9c27a', { soft: 0.01 }).stain([0, -0.94, -0.15], 0.06, '#d9c27a', { soft: 0.01 });
  const g = new Kit().form(c.geo(bulk(0.0125)), KIND.wood).add(cyl(0.0035, 0.0035, 0.97, 5), '#efe6cf', [0, -0.46, -0.172]).add(cyl(0.008, 0.008, 0.66, 6), '#c9a873', [0.012, -0.46, 0.08], [1.571, 0, 0]).add(cone(0.02, 0.07, 4), '#aeb4b8', [0.012, -0.46, 0.44], [1.571, 0, 0], [0.4, 1, 1]); for (let i = 0; i < 3; i++) g.add(box(0.003, 0.035, 0.09), '#e8e2d0', [0.012, -0.46, -0.2], [0, 0, i * 2.094]); k.join(g, [0, 0, 0], 1);
};
const spear = (col, L = 1.7) => k => { grip(k, -0.12, 0.2, 0.027); k.add(cyl(0.021, 0.026, L, 9), '#6b4a2f', [0, -0.46, 0.3], [1.571, 0, 0]).add(lathe([[0.028, -0.09], [0.033, -0.07], [0.03, 0], [0.018, 0.08]], 10), '#8d7a4a', [0, -0.46, 0.27 + L / 2], [1.571, 0, 0]).add(cone(0.022, 0.1, 7), '#6f7478', [0, -0.46, 0.27 - L / 2], [-1.571, 0, 0]); const g = loft([[0, -0.46, 0.3 + L / 2, 0.012, 0.018], [0, -0.46, 0.38 + L / 2, 0.015, 0.062], [0, -0.46, 0.5 + L / 2, 0.011, 0.043], [0, -0.46, 0.66 + L / 2, 0.001, 0.002]], 4, 3); k.add(g, iron(dull(col, 0.85))); };
const club = k => { const c = new Clay('#5f452e', 0.03).limb([[0, -0.46, -0.12, 0.05], [0, -0.46, 0.2, 0.05], [0, -0.45, 0.5, 0.085], [0.02, -0.46, 0.78, 0.145], [0, -0.45, 0.98, 0.12]]).blob([0.1, -0.38, 0.62], [0.05, 0.05, 0.07]).blob([-0.09, -0.52, 0.86], [0.07, 0.06, 0.08]).blob([0.05, -0.56, 0.75], [0.05, 0.05, 0.06]).stain([0, -0.46, 0], [0.09, 0.09, 0.13], '#3a2a1e', { soft: 0.01 }).stain([0, -0.46, 1.05], 0.16, '#3f3026', { soft: 0.08 }); // a torn-off branch, knots and all
  c.rough = (x, y, z) => Math.sin(Math.atan2(y + 0.46, x) * 9 + noise(x * 6, y * 6, z * 5) * 5) * 0.007 + noise(x * 22, y * 22, z * 9) * 0.006; k.form(c.geo(bulk(0.021), 1.2), KIND.wood).add(ring(0.118, 0.018, 18), '#55524e', [0.01, -0.455, 0.6], [0, 0, 0], [1, 1, 1.8]); for (let i = 0; i < 8; i++) { const a = i * 2.1, r = 0.15; k.add(cone(0.024, 0.15, 7), '#8b8780', [Math.cos(a) * r, -0.46 + Math.sin(a) * r, 0.7 + i * 0.035], [0, 0, a - 1.571]); } };
const scythe = k => { const c = new Clay('#3a3040', 0.02).limb([[0, -0.5, -0.55, 0.024], [0, -0.44, -0.1, 0.027], [0, -0.47, 0.4, 0.026], [0, -0.44, 0.9, 0.028], [0, -0.46, 1.24, 0.034]]); c.rough = (x, y, z) => noise(x * 20, y * 20, z * 14) * 0.006; k.form(c.geo(bulk(0.0165)), KIND.wood).add(ring(0.036, 0.012, 12), '#caa85a', [0, -0.46, 1.14]).add(ball(0.045, 1), '#caa85a', [0, -0.46, 1.27]); const P = [], Q2 = []; for (let i = 0; i <= 7; i++) { const t = i / 7, a = t * 1.45, y = -0.46 - Math.sin(a) * 0.75, z = 1.2 - (1 - Math.cos(a)) * 0.62, w = 0.075 * (1 - t ** 1.6) + 0.003; P.push([0, y, z, 0.011 * (1 - t) + 0.002, w]); Q2.push([0, y - 0.0, z - w * 0.95, 0.004, 0.009]); } k.add(loft(P, 6, 2), '#8f8a9c').lit(loft(Q2, 5, 2), '#c9a6ff'); };
const sword = k => { grip(k, -0.09, 0.12, 0.021); blade(k, 0.14, 1.2, 0.052, 0.013, '#aeb6bb'); k.add(loft([[0, -0.62, 0.155, 0.013, 0.013], [0, -0.54, 0.135, 0.017, 0.02], [0, -0.46, 0.13, 0.026, 0.03], [0, -0.38, 0.135, 0.017, 0.02], [0, -0.3, 0.155, 0.013, 0.013]], 8), '#a8873e').add(ball(0.033, 2), '#a8873e', [0, -0.46, -0.115], [0, 0, 0], [0.7, 1, 1]); };
const axe = k => { grip(k, -0.15, 0.25, 0.034); k.add(cyl(0.028, 0.034, 1.5, 9), '#3a3040', [0, -0.46, 0.35], [1.571, 0, 0]).add(cyl(0.05, 0.05, 0.2, 10), '#55585c', [0, -0.46, 0.95], [1.571, 0, 0]).add(cone(0.035, 0.18, 7), '#8d949a', [0, -0.46, 1.18], [1.571, 0, 0]); for (const s of SIDES) k.add(loft([[0, -0.46 + s * 0.03, 0.95, 0.03, 0.06], [0, -0.46 + s * 0.13, 0.95, 0.022, 0.075], [0, -0.46 + s * 0.25, 0.95, 0.014, 0.17], [0, -0.46 + s * 0.33, 0.95, 0.002, 0.235]], 14, 3), '#7d848a'); k.lit(ring(0.056, 0.012, 14), '#ff6f9c', [0, -0.46, 0.95]); };
const staff = col => k => k.add(cyl(0.025, 0.035, 1.5, 7), '#5c4327', [0, -0.46, 0.25], [1.571, 0, 0]).add(ring(0.13, 0.03, 14, 4.6), '#5c4327', [0, -0.46, 1.1], [1.571, 0, 1]).lit(ball(0.09, 1), col, [0, -0.46, 1.1]);

const P = {
  elf: { skin: '#e8b98e', cloth: '#2f6d62', trim: '#cfe6d8', ears: true, hair: '#d9a441', cape: '#1f4a47', boots: '#5a4632', bracer: '#6b5236' },
  human: { skin: '#d6a27c', cloth: '#8e2f2b', trim: '#e9b949', helm: '#a9b0b5', plate: '#a9b0b5', boots: '#3b2c22', bracer: '#a9b0b5' },
  ogre: { skin: '#8a8b60', cloth: '#6a4128', trim: '#d9d0bb', wide: 1.5, jaw: true, belly: true, sleeve: '#8d9a55', legs: '#7b874a', boots: '#5a3a26', bracer: '#5a3a26' },
  veil: { skin: '#a8344a', cloth: '#3a2a4f', trim: '#c9a6ff', horns: '#1f1826', eyes: '#ffd75e', cape: '#231a31', boots: '#231a31', bracer: '#231a31' },
};

/* ---------- towers ---------- */
const TRUNK = '#7a6048', STONE = '#9a9484', WOOD = '#7d5a3a', IRON = '#4b4e55', BONE = '#ddd5c0', STEEL = '#a9b0b5', GOLD = '#e9b949';
const around = (n, f, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * 6.283; f(Math.sin(a), Math.cos(a), a, i); } };
// A ring of cut stones; odd rows are offset like real masonry.
const course = (k, r, y, h, n, cols, row = 0) => around(n, (x, z, a, i) => k.add(box(6.283 * r / n * 0.97, h * 0.96, 0.22), cols[(i * 7 + row * 3) % cols.length], [x * r, y + h / 2, z * r], [0, a, 0]), row % 2 * 3.1416 / n);
const wall = (k, r0, r1, y, rows, h, n, cols) => { k.add(cyl(r1, r0, rows * h, n), '#4f4a42', [0, y + rows * h / 2, 0]); for (let i = 0; i < rows; i++) course(k, r0 + (r1 - r0) * i / rows - 0.02, y + i * h, h, n, cols, i); };
const STONES = ['#9a9484', '#a8a292', '#8d8778', '#b0a997'], PALE = ['#c3d2cb', '#b3c4bd', '#cfddd6'], GRIM = ['#5b5068', '#51475e', '#665a75'], MUD = ['#80634a', '#71563f', '#8a6b4c'];
const planks = (k, r, y, col = '#a88d64') => { k.add(cyl(r, r * 0.92, 0.07, 14), '#6b5236', [0, y - 0.04, 0]); for (let i = -2; i <= 2; i++) { const x = i * r * 0.38, L = Math.sqrt(Math.max(0.05, r * r - x * x)) * 2; k.add(box(r * 0.36, 0.06, L), i % 2 ? col : '#96794f', [x, y + 0.02, 0]); } };
const roots = (k, r = 0.4) => around(6, (x, z, a) => k.add(cone(0.12, 0.62, 7), TRUNK, [x * r, 0.42, z * r], [z * 0.75, 0, -x * 0.75]));
const leaves = (k, x, y, z, r, a = '#3f7040', b = '#6a9448') => k.add(leafage(r * 1.15, 46, r * 0.62, x * 7 + z * 3), a, [x, y, z]).add(leafage(r * 0.95, 26, r * 0.55, x * 3 + 5), b, [x + r * 0.25, y + r * 0.3, z + r * 0.12]);
const torch = (k, x, y, z) => k.add(cyl(0.025, 0.02, 0.26, 6), WOOD, [x, y, z]).add(cyl(0.05, 0.03, 0.08, 8), IRON, [x, y + 0.14, z]).lit(loft([[0, -0.08, 0, 0.02, 0.02], [0, -0.03, 0, 0.045, 0.045], [0, 0.05, 0.008, 0.024, 0.024], [0, 0.13, -0.004, 0.004, 0.004]], 7), '#ffb545', [x, y + 0.26, z]);

const BASE = {
  elf: k => { k.add(cyl(0.74, 0.9, 0.24, 18), '#7e8f86', [0, 0.12, 0]).add(ring(0.8, 0.05), '#4f8c5d', [0, 0.25, 0], [1.571, 0, 0]); around(9, (x, z, a, i) => { if (i % 2) k.add(boulder(0.13, i, 2), '#7e8f86', [x * 0.84, 0.12, z * 0.84]); else leaves(k, x * 0.84, 0.2, z * 0.84, 0.13); }); around(4, (x, z) => k.lit(ball(0.035, 1), '#eaffc4', [x * 0.92, 0.3, z * 0.92]), 0.4); },
  human: k => { k.add(box(1.68, 0.24, 1.68), '#857f70', [0, 0.12, 0]); for (const x of SIDES) for (const z of SIDES) k.add(box(0.4, 0.36, 0.4), '#a9a291', [x * 0.68, 0.19, z * 0.68]); k.add(box(1.36, 0.16, 1.36), '#b5ae9c', [0, 0.36, 0]); for (let i = -1; i <= 1; i++) for (const s of SIDES) k.add(box(0.36, 0.17, 0.08), '#9a9484', [i * 0.38, 0.27, s * 0.83]).add(box(0.08, 0.17, 0.36), '#9a9484', [s * 0.83, 0.27, i * 0.38]); },
  ogre: k => { k.add(cyl(0.78, 0.96, 0.3, 11), '#71563f', [0, 0.15, 0]); around(9, (x, z, a, i) => k.add(boulder(0.19 + i % 3 * 0.035, i + 2, 2), i % 2 ? '#8d8a83' : '#77736b', [x * 0.84, 0.13, z * 0.84], [a, i, 0])); around(6, (x, z) => k.add(cone(0.065, 0.46, 7), '#d9d0bb', [x * 0.88, 0.4, z * 0.88], [z * 0.5, 0, -x * 0.5]), 0.3); },
  veil: k => { k.add(cyl(0.72, 0.94, 0.3, 6), '#453c54', [0, 0.15, 0]).add(cyl(0.62, 0.7, 0.1, 6), '#5b5068', [0, 0.35, 0]).lit(ring(0.76, 0.022, 6), '#b58cf0', [0, 0.32, 0], [1.571, 0, 0.524]); around(6, (x, z, a, i) => k.add(cone(0.07, 0.42 + i % 2 * 0.12, 5), '#2d2538', [x * 0.86, 0.38, z * 0.86], [z * 0.2, 0, -x * 0.2])); },
};
// Each returns [head with the turning part, muzzle height]; fixed parts go straight into the kit.
const TOWER = {
  moonbow(k) {
    roots(k); k.add(lathe([[0.42, 0.24], [0.27, 0.6], [0.24, 1.1], [0.34, 1.45], [0.5, 1.6]]), TRUNK); planks(k, 0.68, 1.62);
    around(5, (x, z, a, i) => leaves(k, x * 0.66, 1.42 + i % 2 * 0.07, z * 0.66, 0.19)); around(3, (x, z) => k.add(cyl(0.012, 0.012, 0.22, 5), GOLD, [x * 0.62, 1.44, z * 0.62]).lit(ball(0.055, 1), '#fff3b0', [x * 0.62, 1.29, z * 0.62]), 0.9);
    return [person({ ...P.elf, hold: bow }), 1.68];
  },
  thorn(k) {
    around(6, (x, z, a, i) => { k.add(cone(0.12, 0.9, 8), '#5c4a36', [x * 0.5, 0.6, z * 0.5], [z * 0.5, 0, -x * 0.5]).add(cone(0.075, 0.85, 8), '#6b573f', [x * 0.72, 1.22, z * 0.72], [z * -0.1, 0, x * 0.1]); for (let j = 0; j < 3; j++) k.add(cone(0.03, 0.17, 5), '#c8dcae', [x * (0.66 + j * 0.06), 0.65 + j * 0.27, z * (0.66 + j * 0.06)], [z * 1.4, 0, -x * 1.4]); leaves(k, x * 0.62, 0.34, z * 0.62, 0.12); });
    const h = new Kit().add(ball(0.36), '#3f7f57').lit(ball(0.17), '#d6ff9c', [0, 0.1, 0.24]);
    around(7, (x, z, a) => h.add(ball(0.23), a % 2 > 1 ? '#c8588a' : '#d8709c', [x * 0.32, 0.28, z * 0.32], [z * 0.6, 0, -x * 0.6], [0.6, 1.5, 0.6])); h.lit(ball(0.15, 1), '#f3ff9c', [0, 0.42, 0]);
    return [{ root: h.mesh() }, 0.98];
  },
  star(k) {
    k.add(lathe([[0.5, 0.24], [0.52, 0.36], [0.36, 0.46], [0.3, 0.6], [0.26, 1.6], [0.32, 1.78], [0.56, 1.92], [0.58, 2.02], [0.2, 2.06]], 10), '#cfddd6');
    around(5, (x, z, a) => k.add(cap(0.035, 1), PALE[1], [x * 0.3, 1.1, z * 0.3]).lit(gem(0.05), '#bff4ff', [x * 0.47, 2.1, z * 0.47]).add(cone(0.05, 0.34, 6), '#d9c27a', [x * 0.56, 2.06, z * 0.56], [z * 0.4, 0, -x * 0.4]));
    const h = new Kit().lit(gem(0.3), '#bff4ff', [0, 0.65, 0], [0, 0, 0], [0.7, 1.5, 0.7]).add(ring(0.55, 0.03, 36), '#d9c27a', [0, 0.65, 0], [1.2, 0, 0]).add(ring(0.68, 0.025, 40), '#d9c27a', [0, 0.65, 0], [0.3, 0.7, 0]).lit(ball(0.075, 1), '#fff', [0.55, 0.65, 0]).lit(ball(0.06, 1), '#8fdcff', [-0.52, 0.65, 0.44]);
    return [{ root: h.mesh(), spin: true }, 2.1];
  },
  longwatch(k) {
    roots(k, 0.36); k.add(lathe([[0.4, 0.24], [0.24, 0.7], [0.19, 1.8], [0.26, 2.7], [0.5, 2.96]]), TRUNK); planks(k, 0.64, 3);
    for (let i = 0; i < 13; i++) { const a = i * 0.62; k.add(box(0.34, 0.05, 0.16), '#a88d64', [Math.sin(a) * 0.36, 0.45 + i * 0.19, Math.cos(a) * 0.36], [0, a + 1.571, 0]); }
    around(4, (x, z, a, i) => leaves(k, x * 0.42, 2.3 + i * 0.14, z * 0.42, 0.21, '#2f7a6a', '#46917d')); around(3, (x, z, a, i) => leaves(k, x * 0.4, 1.3 + i * 0.1, z * 0.4, 0.16, '#2f7a6a', '#46917d'), 1);
    k.add(cyl(0.02, 0.02, 1.1, 6), GOLD, [-0.48, 3.5, -0.3]).add(box(0.02, 0.5, 0.36), '#33426b', [-0.48, 3.75, -0.5]);
    return [person({ ...P.elf, cloth: '#5b6f9c', cape: '#33426b', hood: '#33426b', hair: null, hold: bow }), 3.08];
  },
  moonwell(k) {
    k.add(cyl(0.62, 0.7, 0.5, 18), '#8fa39b', [0, 0.45, 0]); course(k, 0.62, 0.3, 0.42, 9, PALE); k.lit(cyl(0.52, 0.52, 0.04, 24), '#a8e8ff', [0, 0.7, 0]);
    around(3, (x, z, a) => { k.add(lathe([[0.1, 0.3], [0.07, 0.5], [0.06, 1.7], [0.1, 1.82]], 9), '#cfddd6', [x * 0.68, 0, z * 0.68]).lit(ball(0.07, 1), '#d8f6ff', [x * 0.68, 1.92, z * 0.68]); leaves(k, x * 0.8, 0.32, z * 0.8, 0.13); }, 0.5);
    k.add(ring(0.68, 0.045, 36), '#d9c27a', [0, 1.8, 0], [1.571, 0, 0]);
    const h = new Kit().lit(ball(0.3, 3), '#eefaff').add(ring(0.42, 0.028, 30, 4.4), '#d9c27a', [0, 0, 0], [0, 0, 2.5]).lit(gem(0.06), '#a8e8ff', [0.42, 0.2, 0]).lit(gem(0.06), '#a8e8ff', [-0.42, -0.2, 0]);
    return [{ root: h.mesh(), spin: true, bob: true }, 1.55];
  },
  hawk(k) {
    roots(k); k.add(lathe([[0.38, 0.24], [0.2, 0.7], [0.17, 1.9], [0.3, 2.1]]), TRUNK).add(cap(0.07, 0.6), TRUNK, [0.4, 1.35, 0], [0, 0, -0.9]);
    k.add(lathe([[0.3, 2], [0.56, 2.16], [0.6, 2.32], [0.46, 2.26], [0, 2.2]]), '#96794f'); around(14, (x, z, a) => k.add(cap(0.025, 0.42, 5), a % 1 > 0.5 ? '#b5995f' : '#7d6340', [x * 0.54, 2.2 + a % 0.13, z * 0.54], [1.571, 0, a + 1.2]));
    leaves(k, 0.72, 1.6, 0, 0.23); leaves(k, -0.24, 1.2, 0.18, 0.17); around(2, (x, z) => k.add(ball(0.09), '#efe9d8', [x * 0.2 - 0.2, 2.33, z * 0.16 - 0.2], [0, 0, 0], [0.8, 1.1, 0.8]));
    return [{ root: at(hawkBody().mesh(), 0, 0.32, 0) }, 2.3];
  },
  crossbow(k) {
    wall(k, 0.68, 0.6, 0.42, 4, 0.27, 9, STONES); k.add(cyl(0.72, 0.62, 0.12, 18), '#a9a291', [0, 1.52, 0]); course(k, 0.64, 1.55, 0.26, 7, STONES);
    k.add(box(0.26, 0.5, 0.08), '#3b2c22', [0, 0.7, 0.68]); k.add(box(0.34, 0.6, 0.04), '#8e2f2b', [0.0, 1.16, -0.75]); torch(k, 0.36, 0.95, 0.7);
    return [person({ ...P.human, hold: a => a.add(box(0.08, 0.1, 0.75), WOOD, [0, -0.46, 0.25]).add(ring(0.42, 0.03, 16, 1.9), IRON, [0, -0.43, 0.16], [1.571, 0, -2.52 + 3.14 + 0]).add(cyl(0.015, 0.015, 0.6, 6), STEEL, [0, -0.39, 0.4], [1.571, 0, 0]) }), 1.6];
  },
  lancer(k) {
    k.add(cyl(0.035, 0.04, 2, 8), WOOD, [-0.62, 1.35, -0.62]).add(ball(0.06, 1), GOLD, [-0.62, 2.38, -0.62]).add(box(0.03, 0.72, 0.5), '#b23a34', [-0.62, 1.95, -0.34]).add(box(0.036, 0.3, 0.14), GOLD, [-0.62, 1.98, -0.34]);
    for (const x of SIDES) k.add(cyl(0.035, 0.035, 0.5, 7), WOOD, [x * 0.62, 0.65, 0.62]).add(cone(0.05, 0.14, 6), IRON, [x * 0.62, 0.95, 0.62]); k.add(cyl(0.02, 0.02, 1.2, 6), '#caa85a', [0, 0.78, 0.62], [0, 0, 1.571]);
    const h = person({ ...P.human, cloth: '#35507a', plume: '#d8453c', cape: '#b23a34', hold: spear('#dfe5e8', 1.9) });
    h.root.add(at(new Kit().add(cyl(0.3, 0.3, 0.05, 22), '#35507a', [0, 0, 0], [1.571, 0, 0]).add(ring(0.3, 0.03, 26), GOLD).add(ball(0.09), GOLD, [0, 0, 0.03]).mesh(), -0.36, 0.86, 0.32));
    return [h, 0.46];
  },
  chapel(k) {
    k.add(box(0.98, 1.2, 0.98), '#e2dac6', [0, 1.02, 0]).add(box(1.12, 0.12, 1.12), '#c9c0aa', [0, 1.62, 0]).add(cone(0.86, 1.05, 4), '#8e3b2f', [0, 2.18, 0], [0, 0.785, 0]);
    for (let i = 1; i < 4; i++) k.add(cone(0.88 - i * 0.19, 0.12, 4), '#a5493a', [0, 1.7 + i * 0.235, 0], [0, 0.785, 0]);
    for (const x of SIDES) for (const z of SIDES) k.add(box(0.2, 1.3, 0.2), '#c9c0aa', [x * 0.5, 1.02, z * 0.5]).add(cone(0.13, 0.36, 4), '#8e3b2f', [x * 0.5, 1.85, z * 0.5], [0, 0.785, 0]);
    for (const s of [0, 1, 2, 3]) { const x = Math.sin(s * 1.571), z = Math.cos(s * 1.571); k.add(box(0.36, 0.72, 0.05), '#a59c86', [x * 0.48, 1.06, z * 0.48], [0, s * 1.571, 0]).lit(box(0.22, 0.46, 0.05), '#ffd98a', [x * 0.5, 0.98, z * 0.5], [0, s * 1.571, 0]).lit(cyl(0.11, 0.11, 0.05, 14), '#ffd98a', [x * 0.5, 1.21, z * 0.5], [1.571, 0, -s * 1.571]); }
    const h = new Kit().lit(ball(0.18), '#fff0b8').add(ring(0.36, 0.035, 28), GOLD); around(8, (x, z) => h.add(cone(0.035, 0.2, 6), GOLD, [x * 0.46, z * 0.46, 0], [0, 0, Math.atan2(-x, z)]));
    return [{ root: h.mesh(), spin: true }, 3.1];
  },
  mortar(k) {
    k.add(cyl(0.7, 0.74, 0.22, 18), WOOD, [0, 0.54, 0]).add(ring(0.71, 0.035, 30), IRON, [0, 0.6, 0], [1.571, 0, 0]);
    for (const [x, y, z] of [[-0.62, 0.52, -0.62], [-0.38, 0.52, -0.7], [-0.52, 0.68, -0.66]]) k.add(ball(0.12), IRON, [x, y, z]); k.add(cyl(0.14, 0.14, 0.34, 12), '#6b4a2f', [0.62, 0.6, -0.6]).add(ring(0.142, 0.015, 16), IRON, [0.62, 0.68, -0.6], [1.571, 0, 0]);
    const h = new Kit().add(lathe([[0, -0.5], [0.3, -0.42], [0.37, -0.2], [0.33, 0.1], [0.27, 0.5], [0.34, 0.56], [0.35, 0.66], [0.23, 0.68], [0.21, 0.4], [0, 0.35]], 18), IRON, [0, 0.4, 0.14], [0.65, 0, 0]);
    for (const y of [-0.05, 0.3]) h.add(ring(0.33 - y * 0.08, 0.035, 26), '#c79a45', [0, 0.4 + y * 0.8, 0.14 + y * 0.6], [0.65 - 1.571, 0, 0]);
    for (const s of SIDES) { h.add(ring(0.27, 0.05, 22), '#5e432b', [s * 0.46, 0.12, 0], [0, 1.571, 0]).add(cyl(0.07, 0.07, 0.12, 12), IRON, [s * 0.46, 0.12, 0], [0, 0, 1.571]).add(box(0.1, 0.3, 0.7), WOOD, [s * 0.35, 0.16, 0]); for (let i = 0; i < 4; i++) h.add(box(0.04, 0.5, 0.05), '#7d5a3a', [s * 0.46, 0.12, 0], [i * 0.785, 0, 0]); }
    return [{ root: h.mesh() }, 0.85];
  },
  volley(k) {
    for (const x of SIDES) for (const z of SIDES) k.add(box(0.15, 1.8, 0.15), WOOD, [x * 0.52, 1.3, z * 0.52], [z * -0.06, 0, x * 0.06]);
    for (const s of SIDES) for (const y of [0.9, 1.5]) k.add(box(1.1, 0.08, 0.06), '#6b4a2f', [0, y, s * 0.56], [0, 0, s * 0.45]).add(box(0.06, 0.08, 1.1), '#6b4a2f', [s * 0.56, y, 0], [s * 0.45, 0, 0]);
    k.add(box(1.36, 0.1, 1.36), '#96794f', [0, 2.2, 0]); for (const s of SIDES) k.add(box(1.36, 0.3, 0.07), '#8e2f2b', [0, 2.38, s * 0.65]).add(box(0.07, 0.3, 1.36), '#8e2f2b', [s * 0.65, 2.38, 0]).lit(ball(0.05, 1), '#ffd98a', [s * 0.68, 2.6, s * 0.68]);
    const h = new Kit().add(cyl(0.12, 0.2, 0.3, 10), IRON, [0, 0.12, 0]).add(box(0.85, 0.46, 0.7), WOOD, [0, 0.5, 0], [-0.2, 0, 0]); for (const s of SIDES) h.add(box(0.06, 0.54, 0.76), IRON, [s * 0.44, 0.5, 0], [-0.2, 0, 0]);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) h.add(cyl(0.065, 0.065, 0.1, 10), '#2a2320', [-0.3 + x * 0.2, 0.5 + y * 0.2, 0.36 - y * 0.03], [1.371, 0, 0]).add(cone(0.035, 0.16, 6), STEEL, [-0.3 + x * 0.2, 0.52 + y * 0.2, 0.44 - y * 0.03], [1.371, 0, 0]);
    return [{ root: h.mesh() }, 2.25];
  },
  toll(k) {
    k.add(box(1.1, 0.75, 1), '#e2d3ae', [0, 0.8, -0.1]); for (const x of SIDES) { for (const z of [-0.6, 0.4]) k.add(box(0.12, 0.8, 0.12), WOOD, [x * 0.54, 0.82, z]); k.add(box(0.08, 0.95, 0.08), WOOD, [x * 0.57, 0.8, -0.1], [0.75 * x, 0, 0]); }
    for (const s of SIDES) k.add(box(0.98, 0.09, 1.36), '#a5493a', [s * 0.36, 1.45, -0.1], [0, 0, -s * 0.72]).add(box(0.98, 0.04, 0.12), '#7d2f25', [s * 0.38, 1.51, 0.52], [0, 0, -s * 0.72]); k.add(box(0.12, 0.12, 1.42), WOOD, [0, 1.8, -0.1]);
    k.add(box(0.8, 0.5, 0.96), '#e2d3ae', [0, 1.3, -0.1]).add(box(0.3, 0.5, 0.06), '#5e432b', [-0.24, 0.7, 0.42]).lit(box(0.26, 0.24, 0.05), '#ffd98a', [0.24, 0.86, 0.41]).add(box(0.24, 0.6, 0.24), '#8d8778', [0.36, 1.75, -0.4]);
    k.add(box(0.4, 0.22, 0.28), '#6b4a2f', [0.42, 0.55, 0.66]).add(box(0.42, 0.06, 0.3), GOLD, [0.42, 0.63, 0.66]); around(5, (x, z) => k.add(cyl(0.05, 0.05, 0.03, 10), GOLD, [0.42 + x * 0.1, 0.69, 0.66 + z * 0.07], [x * 0.5, 0, 0]));
    const h = new Kit().add(cyl(0.3, 0.3, 0.07, 26), GOLD, [0, 0.25, 0], [1.571, 0, 0]).add(ring(0.3, 0.035, 28), '#caa85a', [0, 0.25, 0]).add(gem(0.14), '#fff0b8', [0, 0.25, 0], [0, 0, 0], [0.8, 1.2, 0.5]).add(cyl(0.03, 0.03, 0.3, 7), IRON, [0, -0.08, 0]);
    return [{ root: h.mesh(), spin: true }, 2.05];
  },
  hurler(k) {
    k.add(cyl(0.7, 0.78, 0.4, 14), '#5a4433', [0, 0.5, 0]); around(11, (x, z, a, i) => k.add(cap(0.085, 0.3, 7), i % 2 ? '#8a6b4c' : '#7a5d41', [x * 0.71, 0.5, z * 0.71])); k.add(ring(0.79, 0.025, 26), '#caa77a', [0, 0.58, 0], [1.571, 0, 0]);
    for (const [x, y, z] of [[0.52, 0.86, -0.4], [0.3, 0.86, -0.58], [0.6, 0.84, -0.12], [0.45, 1.08, -0.42]]) k.add(ball(0.19, 1), '#8d8a83', [x, y, z], [x * 9, y, z], [1.1, 0.9, 1]);
    return [person({ ...P.ogre, hold: a => a.add(ball(0.3, 1), '#9a968d', [0, -0.7, 0.05], [1, 2, 0], [1.1, 0.95, 1]) }), 0.72];
  },
  brute(k) {
    k.add(cyl(0.72, 0.78, 0.18, 14), '#8a6b4c', [0, 0.38, 0]); around(3, (x, z) => k.add(cyl(0.04, 0.05, 1.05, 7), WOOD, [x * 0.82, 0.8, z * 0.82]), 2.1); around(3, (x, z, a) => { const q = new Kit(); bareSkull(q, { eyes: '#ff8a3a' }, 0); k.join(q, [x * 0.82, 1.42, z * 0.82], 0.85, [0, a, 0]); }, 2.1);
    return [Object.assign(person({ ...P.ogre, skin: '#97805a', sleeve: '#97805a', legs: '#8f7244', cloth: '#4e3a4e', horns: BONE, plate: IRON, hold: club }), { scale: 1.2 }), 0.47];
  },
  drum(k) {
    k.add(lathe([[0.5, 0.34], [0.62, 0.6], [0.7, 0.95], [0.68, 1.18]], 18), '#99402c').add(cyl(0.66, 0.66, 0.06, 22), '#e6d3a8', [0, 1.2, 0]).add(ring(0.69, 0.045, 30), BONE, [0, 1.17, 0], [1.571, 0, 0]).add(ring(0.55, 0.035, 28), GOLD, [0, 0.46, 0], [1.571, 0, 0]);
    around(9, (x, z, a) => k.add(cyl(0.015, 0.015, 0.72, 5), '#e6d3a8', [x * 0.66, 0.82, z * 0.66], [z * 0.2, 0, -x * 0.2 + 0.25]));
    for (const s of SIDES) k.add(cone(0.12, 0.8, 9), BONE, [s * 0.88, 0.72, -0.2], [0, 0, -s * 0.3]).add(cone(0.085, 0.85, 9), BONE, [s * 0.94, 1.4, -0.2], [0, 0, s * 0.25]);
    return [{ ...person({ ...P.ogre, hold: a => a.add(cyl(0.04, 0.045, 0.6, 8), WOOD, [0, -0.46, 0.25], [1.571, 0, 0]).add(ball(0.13), BONE, [0, -0.46, 0.55]) }), scale: 0.75 }, 1.23];
  },
  furnace(k) {
    k.add(lathe([[0.76, 0.3], [0.72, 0.6], [0.56, 1.1], [0.46, 1.5]], 14), '#5a4a45'); course(k, 0.68, 0.32, 0.26, 9, ['#6b5148', '#5e4740', '#7a5c50']); course(k, 0.62, 0.58, 0.26, 9, ['#6b5148', '#5e4740', '#7a5c50'], 1);
    k.add(lathe([[0.22, 1.2], [0.2, 2], [0.26, 2.1], [0.26, 2.22], [0.17, 2.22]], 12), IRON, [-0.34, 0, -0.36]).lit(cyl(0.16, 0.16, 0.03, 12), '#ff7a2a', [-0.34, 2.2, -0.36]).lit(box(0.3, 0.2, 0.1), '#ff9a3d', [0, 0.62, 0.72]); for (const x of [-0.1, 0, 0.1]) k.add(box(0.03, 0.24, 0.05), IRON, [x, 0.62, 0.79]);
    const h = new Kit().add(ball(0.48), '#6b5148', [0, 0.1, 0]).add(ring(0.47, 0.04, 26), IRON, [0, 0.1, 0]).add(lathe([[0.2, 0], [0.24, 0.2], [0.36, 0.5], [0.37, 0.56], [0.3, 0.56]], 16), IRON, [0, 0.12, 0.26], [1.571, 0, 0]).lit(cyl(0.29, 0.29, 0.04, 16), '#ff9a3d', [0, 0.12, 0.78], [1.571, 0, 0]).lit(ball(0.14, 1), '#ffe07a', [0, 0.12, 0.76], [0, 0, 0], [1, 1, 0.4]);
    around(8, (x, z) => h.add(cone(0.035, 0.15, 6), BONE, [x * 0.33, 0.12 + z * 0.33, 0.86], [1.571, 0, 0]));
    for (const s of SIDES) h.add(cone(0.09, 0.3, 8), BONE, [s * 0.4, 0.46, 0], [0, 0, -s * 0.9]).add(cone(0.06, 0.34, 8), BONE, [s * 0.53, 0.68, 0], [0, 0, -s * 0.1]).lit(ball(0.055, 1), '#ffcf5a', [s * 0.2, 0.4, 0.36]);
    return [{ root: h.mesh() }, 1.5];
  },
  tar(k) {
    around(6, (x, z, a, i) => k.add(cap(0.07, 0.5, 7), i % 2 ? '#6d4c30' : '#5a3d27', [x * 0.35, 0.4, z * 0.35], [z * 1.2, 0, -x * 1.2]).lit(cone(0.09, 0.3, 6), i % 2 ? '#ff9a3d' : '#ffcf5a', [x * 0.24, 0.52, z * 0.24]));
    for (const s of SIDES) k.add(cap(0.06, 1.7, 8), WOOD, [s * 0.86, 1.15, 0.12], [0.12, 0, 0]).add(cap(0.06, 1.7, 8), WOOD, [s * 0.86, 1.15, -0.12], [-0.12, 0, 0]); k.add(cap(0.05, 1.75, 8), WOOD, [0, 1.95, 0], [0, 0, 1.571]);
    const h = new Kit().add(lathe([[0, -0.42], [0.34, -0.34], [0.54, -0.05], [0.52, 0.2], [0.44, 0.3], [0.52, 0.36], [0.46, 0.38], [0.4, 0.26]], 20), IRON).lit(cyl(0.42, 0.42, 0.03, 20), '#2b1a14', [0, 0.28, 0]).add(ring(0.2, 0.03, 16), '#c79a45', [0, 0.02, 0.54]);
    for (const [x, z, r] of [[0.1, 0.12, 0.11], [-0.18, 0.05, 0.08], [0.05, -0.2, 0.09]]) h.add(ball(r), '#3d2a20', [x, 0.3, z]); for (const s of SIDES) h.add(cyl(0.02, 0.02, 0.75, 6), IRON, [s * 0.34, 0.66, 0], [0, 0, s * 0.45]).add(ball(0.085), '#1b110d', [s * 0.3, 0.12, 0.42], [0, 0, 0], [0.8, 2.2, 0.8]);
    return [{ root: h.mesh() }, 1.05];
  },
  shaman(k) {
    k.add(lathe([[0.68, 0.32], [0.6, 0.6], [0.62, 0.72]], 12), '#77736b'); course(k, 0.64, 0.32, 0.36, 7, ['#8d8a83', '#77736b', '#9a968d']);
    around(4, (x, z, a, i) => k.add(lathe([[0.13, 0.3], [0.11, 1], [0.08, 1.5 + i % 2 * 0.2]], 7), '#77736b', [x * 0.86, 0, z * 0.86], [z * -0.06, 0, x * 0.06]).lit(gem(0.09), '#8fe6ff', [x * 0.82, 1.72 + i % 2 * 0.2, z * 0.82], [0, 0, 0], [1, 1.6, 1]).lit(box(0.05, 0.3, 0.05), '#8fe6ff', [x * 0.76, 1, z * 0.76], [0, a, 0.4]), 0.785);
    return [{ ...person({ ...P.ogre, skin: '#6c8a80', sleeve: '#6c8a80', legs: '#5f8577', cloth: '#54406a', cape: '#8a5a3a', beard: '#e8e2d0', horns: BONE, eyes: '#8fe6ff', hold: staff('#8fe6ff') }), scale: 0.95 }, 0.72];
  },
  wisp(k) {
    k.add(cap(0.075, 1.7, 7), '#352c40', [-0.36, 1.25, 0], [0, 0, 0.06]).add(ring(0.36, 0.05, 18, 2.6), '#352c40', [-0.06, 2.1, 0], [0, 0, 0.4]).add(cone(0.09, 0.4, 6), '#352c40', [-0.52, 1.8, 0], [0, 0, 1]).add(cone(0.07, 0.36, 6), '#352c40', [-0.36, 1.2, 0.18], [1, 0, 0]);
    around(3, (x, z, a, i) => k.add(box(0.26, 0.42 + i * 0.08, 0.1), '#665a75', [x * 0.5, 0.58, z * 0.5], [0.1, a, 0.1]).add(cyl(0.13, 0.13, 0.1, 14), '#665a75', [x * 0.5, 0.8 + i * 0.04, z * 0.5], [1.671, 0, -a]), 0.6);
    const h = new Kit().add(lathe([[0.28, 0.24], [0.2, 0.36], [0.05, 0.46]], 8), '#352c40').add(lathe([[0.1, -0.42], [0.23, -0.32], [0.25, -0.26]], 8), '#352c40').add(ring(0.06, 0.018, 12), '#caa85a', [0, 0.52, 0]).lit(ball(0.17), '#8ff0d8', [0, -0.03, 0], [0, 0, 0], [1, 1.25, 1]).lit(cone(0.09, 0.22, 8), '#d6fff4', [0, 0.15, 0]);
    around(6, (x, z) => h.add(cyl(0.014, 0.014, 0.52, 5), '#352c40', [x * 0.24, 0, z * 0.24]));
    return [{ root: at(h.mesh(), 0.22, 0, 0), bob: true }, 1.72];
  },
  bone(k) {
    wall(k, 0.56, 0.4, 0.38, 2, 0.3, 7, GRIM); around(4, (x, z, a) => { const q = new Kit(); bareSkull(q, { eyes: '#c9a6ff' }, 0); k.join(q, [x * 0.68, 0.46, z * 0.68], 0.72, [0, a, 0]); }, 0.785);
    const h = new Kit(), c = new Clay('#cabd9c', 0.016); for (let i = 0; i < 10; i++) { const z = -0.55 + i * 0.145; c.blob([0, 0.1, z], [0.066, 0.06, 0.05]).limb([[0, 0.14, z, 0.022], [0, 0.23, z - 0.05, 0.008]]).both(s => c.limb([[s * 0.05, 0.11, z, 0.02], [s * 0.12, 0.13, z - 0.02, 0.009]])); }
    c.both(s => { for (const z of [-0.28, -0.13, 0.02, 0.17]) c.limb([[s * 0.05, 0.1, z, 0.02], [s * 0.22, 0.12, z + 0.02, 0.018], [s * 0.29, 0.25, z + 0.05, 0.016], [s * 0.21, 0.4, z + 0.07, 0.008]]); c.limb([[s * 0.04, 0.13, 0.62, 0.045], [s * 0.12, 0.13, 0.66, 0.036], [s * 0.48, 0.15, 0.6, 0.034], [s * 0.55, 0.15, 0.56, 0.05]]).limb([[s * 0.56, 0.16, 0.55, 0.036], [s * 0.78, 0.16, 0.38, 0.028], [s * 0.95, 0.17, 0.14, 0.012]]); }); c.rough = (x, y, z) => noise(x * 26, y * 26, z * 26) * 0.003; h.form(c.geo(bulk(0.0205), 1.2), KIND.bone);
    const q = new Kit(); bareSkull(q, { eyes: '#c9a6ff' }, 0); h.join(q, [0, 0.43, -0.42], 1.15); h.lit(loft([[0, 0.24, 0.82, 0.03, 0.03], [0, 0.24, 0.88, 0.05, 0.016], [0, 0.24, 1.12, 0.002, 0.002]], 4, 2), '#c9a6ff').add(cyl(0.017, 0.017, 1.3, 7), '#352c40', [0, 0.24, 0.2], [1.571, 0, 0]);
    for (const s of SIDES) h.add(cyl(0.006, 0.006, Math.hypot(0.95, 0.5), 4), '#b9a6cf', [s * 0.475, 0.2, -0.11], [1.571, 0, -s * Math.atan2(0.95, 0.5)]);
    return [{ root: h.mesh() }, 1.14];
  },
  hex(k) {
    wall(k, 0.5, 0.36, 0.38, 4, 0.3, 6, GRIM); around(4, (x, z, a) => k.lit(box(0.06, 0.34, 0.03), '#ff6f9c', [x * 0.52, 1, z * 0.52], [0, a, 0.3])); around(5, (x, z, a, i) => k.add(cyl(0.05, 0.06, 0.18 + i % 3 * 0.07, 9), '#e8dfca', [x * 0.62, 0.48, z * 0.62]).lit(cone(0.025, 0.09, 6), '#ffb545', [x * 0.62, 0.64 + i % 3 * 0.035, z * 0.62]), 0.4);
    const h = new Kit(KIND.stone), c = new Clay('#6b5e7a', 0.04).blob([0, 0.46, -0.02], [0.37, 0.4, 0.33]).limb([[0, 0.1, 0.02, 0.27], [0, 0.0, 0.02, 0.3]]).blob([0, 0.16, 0.17], [0.27, 0.17, 0.2]); c.both(s => c.limb([[s * 0.03, 0.56, 0.36, 0.055], [s * 0.18, 0.66, 0.31, 0.06], [s * 0.33, 0.68, 0.16, 0.045]], { k: 0.03 }).blob([s * 0.23, 0.35, 0.22], [0.1, 0.075, 0.1]).cut([s * 0.16, 0.5, 0.33], [0.1, 0.06, 0.1], { k: 0.02, c: '#2a1722', rot: [0, 0, s * 0.3] }).limb([[s * 0.33, 0.48, 0, 0.05], [s * 0.42, 0.42, -0.02, 0.05], [s * 0.4, 0.28, 0, 0.035]]).limb([[s * 0.28, 0.76, -0.02, 0.1], [s * 0.46, 0.92, -0.04, 0.075], [s * 0.55, 1.14, 0.02, 0.045], [s * 0.5, 1.36, 0.1, 0.012]], { c: '#2c2438', k: 0.02 }));
    c.limb([[0, 0.58, 0.31, 0.045], [0, 0.42, 0.38, 0.055], [0, 0.34, 0.4, 0.065]], { k: 0.03 }).cut([0, 0.15, 0.36], [0.19, 0.08, 0.14], { k: 0.02, c: '#2a1018' }).cut([0, 0.8, 0.27], [0.018, 0.14, 0.05], { k: 0.01, c: '#33283f' }); c.rough = (x, y, z) => noise(x * 14, y * 14, z * 14) * 0.011 + noise(x * 34, y * 34, z * 34) * 0.004; h.form(c.geo(bulk(0.028), 1.25), KIND.stone);
    for (let i = -2; i <= 2; i++) h.add(cone(0.026, i % 2 ? 0.1 : 0.13, 7), '#b9ae92', [i * 0.066, 0.19, 0.335 - i * i * 0.012], [3.14, 0, 0]); h.lit(ball(0.1, 1), '#ff6f9c', [0, 0.11, 0.24], [0, 0, 0], [1.4, 0.4, 0.4]);
    for (const s of SIDES) h.lit(ball(0.05, 2), '#ff6f9c', [s * 0.16, 0.5, 0.265], [0, 0, s * 0.3], [1.3, 0.75, 0.6]).add(ring(0.07, 0.016, 16), '#a8873e', [s * 0.42, 0.21, 0.03], [0, 1.571, 0]);
    return [{ root: h.mesh() }, 1.58];
  },
  reaper(k) {
    k.add(cyl(0.5, 0.64, 0.2, 6), '#54495f', [0, 0.46, 0]); around(3, (x, z, a) => k.add(lathe([[0.1, 0.36], [0.07, 0.9], [0.11, 1]], 6), '#453c54', [x * 0.76, 0, z * 0.76]).lit(ball(0.09, 1), '#c9a6ff', [x * 0.76, 1.13, z * 0.76]).lit(cone(0.05, 0.2, 6), '#e6d6ff', [x * 0.76, 1.25, z * 0.76]), 0.52);
    return [{ ...person({ ...P.veil, hood: '#231a31', horns: null, skin: BONE, eyes: '#c9a6ff', hold: scythe }), scale: 1.15 }, 0.56];
  },
  banshee(k) {
    k.add(lathe([[0.56, 0.36], [0.4, 0.6], [0.24, 1.2], [0.2, 1.75], [0.36, 1.92]], 8), '#51475e'); around(4, (x, z) => k.add(cone(0.08, 1, 6), '#2d2538', [x * 0.5, 0.85, z * 0.5], [z * -0.25, 0, x * 0.25]).add(cone(0.055, 0.42, 6), '#2d2538', [x * 0.38, 2.05, z * 0.38], [z * 0.3, 0, -x * 0.3])); around(3, (x, z) => k.lit(ring(0.09, 0.02, 14), '#9cf5e0', [x * 0.27, 1.3, z * 0.27], [0, Math.atan2(x, z), 0]), 0.6);
    const h = new Kit(), b = new Clay('#b7d6dc', 0.05).limb([[0, 0.2, -0.1, 0.13], [0, 0.45, -0.04, 0.14], [0, 0.68, 0, 0.09], [0, 0.82, 0, 0.115]]); b.both(s => b.limb([[s * 0.07, 0.88, 0, 0.055], [s * 0.2, 0.86, 0.03, 0.042], [s * 0.34, 0.99, 0.08, 0.05]])); b.rough = (x, y, z) => Math.sin(Math.atan2(x, z) * 9 + y * 6) * 0.009 * Math.max(0, 0.85 - y); const g = b.geo(bulk(0.024), 1.2);
    h.form(g, KIND.cloth).form(hair(g, PLANT(300), 0.026, ['#b7d6dc', '#7fa4ae'], ([x, y, z], n) => y < 0.4 || Math.abs(x) > 0.27 ? [n[0] * 0.3, -1, n[2] * 0.3 - 0.35, 0.36] : null), KIND.cloth);
    const f = new Kit(); head(f, { skin: '#dcebee', hair: '#8fb6c0', eyes: '#9cf5e0', mane: 1.9 }, 0); f.add(ball(0.036, 1), '#0f2a2a', [0, -0.115, 0.125], [0, 0, 0], [0.8, 1.35, 0.7]); h.join(f, [0, 1.09, 0.03], 0.74); for (const s of SIDES) { const q = new Clay('#dcebee', 0.02); fist(q, s, 0, 0, 0.85); q.blob([0, 0, 0], [0.022, 0.026, 0.05]); h.form(q.geo(bulk(0.0145)), KIND.skin, [s * 0.36, 1.05, 0.1], [0, 0, -s * 2.4]); }
    return [{ root: h.mesh(ghostMat), bob: true }, 1.85];
  },
  headsman(k) {
    k.add(cyl(0.6, 0.68, 0.16, 6), '#54495f', [0, 0.46, 0]).add(cyl(0.2, 0.23, 0.42, 12), '#5a3d3a', [-0.55, 0.62, 0.5]).add(cyl(0.18, 0.18, 0.03, 12), '#a8344a', [-0.55, 0.84, 0.5]);
    for (const s of SIDES) k.add(box(0.12, 1.9, 0.12), '#2d2538', [s * 0.62, 1.3, -0.62]).add(cone(0.1, 0.3, 4), '#2d2538', [s * 0.62, 2.38, -0.62]); k.add(box(1.4, 0.1, 0.1), '#2d2538', [0, 2.05, -0.62]); for (const x of [-0.3, 0.3]) { for (let i = 0; i < 4; i++) k.add(ring(0.04, 0.012, 10), IRON, [x, 1.96 - i * 0.08, -0.62], [0, i % 2 * 1.571, 0]); k.add(ring(0.1, 0.025, 14), IRON, [x, 1.58, -0.62]); }
    return [{ ...person({ ...P.veil, wide: 1.25, skin: '#8f2f42', cloth: '#2a2233', hood: '#4a1f2c', horns: '#1f1826', plate: '#3d3a46', cape: null, hold: axe }), scale: 1.15 }, 0.54];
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
// The hawk in flight, used as a projectile.
export const makeHawkShot = () => { const k = new Kit(KIND.fur), b = new Clay('#7d5836', 0.04).blob([0, 0, 0], [0.105, 0.1, 0.24]).limb([[0, 0.02, 0.18, 0.08], [0, 0.04, 0.3, 0.07]]).limb([[0, 0.04, 0.36, 0.034], [0, 0.03, 0.42, 0.022], [0, 0.0, 0.44, 0.008]], { k: 0.012, c: '#c79a35' }).stain([0, -0.1, 0.05], [0.09, 0.07, 0.2], '#dccaa4', { soft: 0.04 }); k.form(b.geo(bulk(0.024), 1.1), KIND.fur); const q = (L, w, c, p, r) => k.add(loft([[0, 0, 0, w * 0.4, 0.005], [0, 0, -L * 0.4, w, 0.006], [0, 0, -L, w * 0.25, 0.002]], 5, 1), c, p, r); for (let i = -2; i <= 2; i++) q(0.34, 0.036, i % 2 ? '#5e4028' : '#8a6440', [i * 0.02, 0, -0.18], [0, -i * 0.14, 0]); for (const s of SIDES) { k.add(cap(0.028, 0.5, 6), '#6b4a2e', [s * 0.33, 0.09, 0.08], [0, 0, s * -1.35]); for (let i = 0; i < 11; i++) q(0.3 + Math.sin(i * 0.3) * 0.1, 0.038, i % 2 ? '#5a3d26' : '#74522f', [s * (0.08 + i * 0.05), 0.04 + i * 0.011, 0.1], [0, -s * (i / 10) ** 2 * 0.9, 0]); } return k.mesh().children[0].geometry; };
const tower = (type, clan, near) => prime(`${clan}/${type}`, near, () => {
  const k = new Kit(); BASE[clan](k); const [h, y] = TOWER[type](k); fuse(h.root, h.arm ? [h.arm] : []);
  const head = group(h.root); head.position.y = y; if (h.scale) head.scale.setScalar(h.scale); return { root: group(k.mesh(solidMat, 0.7), head), head, h, y };
});
export function makeTower(type, clan, near = true) { // copies share their shapes, so never dispose of them one by one
  const { root: src, h, y } = tower(type, clan, near), root = src.clone(), head = root.children[1], who = head.children[0], arm = h.arm && who.children[h.root.children.indexOf(h.arm)];
  root.userData = { head, arm, spin: h.spin, bob: h.bob, y, muzzle: y + (h.arm ? 1 : 0.4) }; return root;
}
// What a tower gains with each level: corner posts with lamps and banners, then a carved plinth, finials and a floating crown.
const POST = { elf: ['#7a6048', '#d9c27a'], human: ['#a9a291', '#e9b949'], ogre: ['#7d5a3a', '#d9d0bb'], veil: ['#453c54', '#6b6474'] };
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
function beast(o) {
  const k = new Kit(KIND.fur), L = o.long || 1, h = o.leg || 0.5, y = h + 0.22, c = o.fur, chest = o.chest || c, hy = y + (o.neck || 0.2), hz = 0.62 * L + (o.neck ? 0.1 : 0.05), f = o.bulk || 1, [m, mw] = o.muzzle || [1, 1], coat = o.coat ?? 0.085, dark = dull(c, 0.6), b = new Clay(c, 0.055);
  b.blob([0, y + 0.02, 0.2 * L], [0.18 * f, 0.245 * f, 0.33 * L]).limb([[0, y + 0.05, 0.1 * L, 0.175 * f], [0, y + 0.07, -0.42 * L, 0.15 * f]]).both(s => b.blob([s * 0.095 * f, y + 0.0, -0.42 * L], [0.095, 0.19, 0.17]).blob([s * 0.115 * f, y + 0.0, 0.31 * L], [0.08, 0.22, 0.13], { k: 0.035 }).blob([s * 0.06, y + 0.21, 0.22 * L], [0.05, 0.06, 0.12]));
  if (o.hump) b.blob([0, y + 0.2, 0.24 * L], [0.13, 0.15 * o.hump, 0.27]); b.stain([0, y - 0.24, 0], [0.26, 0.14, 0.8 * L], tinge(chest, '#ffffff', 0.12), { soft: 0.12, much: 0.8 }).stain([0, y + 0.3, -0.1], [0.12, 0.12, 0.7 * L], dark, { soft: 0.12, much: 0.7 });
  b.limb([[0, y + 0.08, 0.38 * L, 0.185 * (o.antler ? 0.8 : 1)], [0, (y + hy) / 2 + 0.05, 0.5 * L, 0.15 * (o.antler ? 0.72 : 1)], [0, hy + 0.0, hz - 0.08, 0.115 * (o.antler ? 0.8 : 1)]]);
  // head: skull, muzzle, jaw, cheeks, brow, ears
  if (o.horse) b.blob([0, hy + 0.03, hz], [0.1, 0.11, 0.14], { k: 0.04 }).limb([[0, hy + 0.01, hz + 0.05, 0.088], [0, hy - 0.12, hz + 0.24, 0.066], [0, hy - 0.205, hz + 0.36, 0.064]], { k: 0.04 }).both(s => b.blob([s * 0.05, hy - 0.07, hz + 0.03], [0.045, 0.1, 0.1], { k: 0.03 })).stain([0, hy - 0.23, hz + 0.42], [0.1, 0.09, 0.08], o.snout, { soft: 0.05 }).both(s => b.cut([s * 0.045, hy - 0.185, hz + 0.41], [0.014, 0.012, 0.022], { k: 0.008, c: '#0f0a08' }));
  else   b.blob([0, hy + 0.035, hz - 0.01], [0.105, 0.1, 0.135], { k: 0.04 }).limb([[0, hy + 0.0, hz + 0.08, 0.072 * mw], [0, hy - 0.035, hz + 0.08 + 0.24 * m, 0.05 * mw]], { k: 0.04 }).limb([[0, hy - 0.07, hz + 0.03, 0.055 * mw], [0, hy - 0.095, hz + 0.06 + 0.22 * m, 0.03 * mw]], { k: 0.02, c: tinge(c, o.snout || c, 0.6) });
  b.both(s => b.blob([s * 0.066, hy - 0.02, hz + 0.02], [0.05, 0.07, 0.085], { k: 0.03 }).limb([[s * 0.035, hy + 0.082, hz + 0.105, 0.02], [s * 0.088, hy + 0.076, hz + 0.055, 0.02]], { k: 0.02 }).cut([s * 0.085, hy + 0.043, hz + 0.115], [0.03, 0.02, 0.03], { k: 0.014, c: '#15100e' }).stain([s * 0.055 * mw, hy - 0.071, hz + 0.05 + 0.15 * m], o.horse ? [0.001, 0.001, 0.001] : [0.03, 0.006, 0.15 * m], '#1a1010', { soft: 0.01, rot: [0.1, 0, 0] }));
  const ear = o.ear || 0.2; b.both(s => b.blob([s * 0.09, hy + 0.09 + ear * 0.42, hz - 0.065], [0.04 + ear * 0.06, ear * 0.62, 0.024], { k: 0.022, rot: [-0.25, s * 0.5, -s * (o.tusk || o.antler ? 0.75 : 0.22)] }).cut([s * 0.092, hy + 0.1 + ear * 0.42, hz - 0.035], [0.022 + ear * 0.04, ear * 0.45, 0.016], { k: 0.012, c: tinge(c, '#6a3c38', 0.6), rot: [-0.25, s * 0.5, -s * (o.tusk || o.antler ? 0.75 : 0.22)] }));
  const nz = hz + 0.1 + 0.27 * m; if (o.tusk) b.blob([0, hy - 0.04, nz + 0.005], [0.06 * mw, 0.05 * mw, 0.022], { k: 0.012, c: o.snout || '#8a6458' }).both(s => b.cut([s * 0.022, hy - 0.04, nz + 0.03], [0.012, 0.015, 0.02], { k: 0.006, c: '#1a0e0c' })); else if (!o.horse) b.blob([0, hy - 0.022, nz], [0.03 * mw, 0.022 * mw, 0.022], { k: 0.012, c: '#141010' });
  { const T = o.tail || 0.6, W = (o.tailW || 0.07) * 0.62, z = -0.56 * L; b.limb([[0, y + 0.1, z, W], [0, y + 0.03, z - T * 0.32, W], [0, y - T * 0.2, z - T * 0.65, W * 0.8], [0, y - T * 0.3, z - T * 0.98, W * 0.35]], { c: o.tailC || c, k: 0.03 }); }
  b.rough = (x, q, z) => noise(x * 12, q * 12, z * 12) * 0.004; const g = b.geo(bulk(0.0215), 1.1); k.form(g, coat > 0.03 ? KIND.fur : KIND.fur);
  // coat: every hair lies back along the body
  const tints = [c, dull(c, 0.72), tinge(c, chest, 0.7), tinge(c, '#ffffff', 0.12)], front = hz + 0.12, tailZ = -0.62 * L;
  if (coat) k.form(hair(g, PLANT(3000), 0.0095, tints, ([x, q, z], n) => { if (z > front || o.tailC && z < tailZ) return null; const neck = z > 0.2 * L && z < hz - 0.02, tail = z < tailZ; return [n[0] * 0.45, n[1] * 0.35 - 0.3, n[2] * 0.2 - 1, coat * (z > hz - 0.02 ? 0.45 : tail ? ((o.tailW || 0) > 0.1 ? 2.1 : 0.7) : neck ? 1.5 : 1)]; }), KIND.fur);
  if (o.mane) k.form(hair(g, PLANT(1300), 0.012, [o.mane, dull(o.mane, 0.7), tinge(o.mane, c, 0.4)], ([x, q, z]) => q > y + 0.13 && Math.abs(x) < 0.075 && z < hz - (o.hump ? 0 : 0.13) && z > (o.hump ? -0.5 : 0) * L ? [x * 3, o.hump ? 0.75 : 0.4, -1, o.hump ? 0.17 : 0.14] : null, 4), KIND.fur);
  for (const s of SIDES) {
    k.form(new Clay('#ffffff', 0.004).blob([0, 0, 0], 0.024).stain([0, 0, 0], 0.05, dull(o.eye || '#d8a040', 0.62)).stain([s * 0.016, 0.001, 0.018], 0.0125, '#0c0806', { soft: 0.006 }).geo(0.0085), KIND.shell, [s * 0.078, hy + 0.043, hz + 0.093]).lit(ball(0.0038, 0), '#ffffff', [s * 0.09, hy + 0.055, hz + 0.1125]);
    if (o.tusk) { const t = new Clay('#d3c7a4', 0.008).limb([[s * 0.05 * mw, hy - 0.085, nz - 0.06, 0.018], [s * 0.095 * mw, hy - 0.06, nz - 0.02, 0.0155], [s * 0.11 * mw, hy + 0.01, nz + 0.005, 0.009], [s * 0.1 * mw, hy + 0.06, nz - 0.01, 0.002]]); k.form(t.geo(bulk(0.0115)), KIND.bone); }
    else if (!o.antler && !o.blunt) for (const [z, l] of [[nz - 0.045, 0.045], [nz - 0.085, 0.025], [nz - 0.115, 0.022]]) k.add(cone(0.007, l, 5), '#ddd2b4', [s * 0.036 * mw, hy - 0.075, z], [3.14, 0, 0]);
    if (o.antler) antler(k, s, hy + 0.12, hz - 0.03, o.antler, 1);
  }
  const lc = o.legC || c, legs = [[-1, 1], [1, -1], [1, 1], [-1, -1]].map(([s, e]) => {
    const n = new Kit(KIND.fur), q = new Clay(lc, 0.03), t = (o.antler ? 0.85 : 1) * Math.min(1.1, 0.8 + h * 0.4) * (o.stout || 1);
    if (e > 0) q.limb([[0, 0.04, 0, 0.082 * t], [0, -h * 0.4, -0.018, 0.05 * t], [0, -h * 0.56, 0.006, 0.036 * t], [0, -h * 0.94, 0.004, 0.029 * t], [0, -h - 0.04, 0.008, 0.03 * t]]).blob([0, -h * 0.56, 0.014], [0.034 * t, 0.038 * t, 0.034 * t]);
    else q.limb([[0, 0.04, 0.01, 0.1 * t], [0, -h * 0.34, 0.045, 0.064 * t], [0, -h * 0.62, -0.06, 0.034 * t], [0, -h * 0.94, -0.012, 0.029 * t], [0, -h - 0.04, 0.0, 0.03 * t]]).blob([0, -h * 0.61, -0.072], [0.024 * t, 0.036 * t, 0.026 * t]);
    if (o.hoof) q.both(d => q.limb([[d * 0.018, -h * 0.98, 0.01, 0.026 * t], [d * 0.021, -h - 0.075, 0.036, 0.028 * t]], { k: 0.006, c: o.hoof })); else { q.blob([0, -h - 0.055, 0.02], [0.046 * t, 0.034, 0.058], { k: 0.025 }); for (let i = -1.5; i <= 1.5; i++) { q.blob([i * 0.023 * t, -h - 0.072, 0.074 - Math.abs(i) * 0.007], [0.0145 * t, 0.018, 0.024], { k: 0.007 }); n.add(cone(0.0065, 0.032, 5), '#1c1614', [i * 0.024 * t, -h - 0.08, 0.104 - Math.abs(i) * 0.007], [1.95, 0, 0]); } }
    q.stain([0, -h, 0], [0.2, h * 0.4, 0.2], dull(lc, 0.55), { soft: h * 0.4, much: 0.7 }); const w = q.geo(bulk(0.0185), 1.1); n.form(w, KIND.fur); if (coat) n.form(hair(w, PLANT(420), 0.008, tints, ([x, v, z], u) => v > -h * 0.92 ? [u[0] * 0.4, -1, -0.5, coat * (v > -h * 0.4 ? 0.9 : 0.5)] : null, 7), KIND.fur);
    return at(n.mesh(), s * 0.125 * f, h + 0.12, e * 0.34 * L);
  });
  return { root: group(k.mesh(), ...legs), legs };
}
function antler(k, s, y, z, col, m) {
  const c = new Clay(col, 0.014 * m), P = (x, q, d, r) => [s * x * m, y + q * m, z + d * m, r * m]; c.limb([P(0.06, 0, 0, 0.032), P(0.15, 0.14, -0.05, 0.028), P(0.3, 0.32, -0.09, 0.023), P(0.35, 0.52, -0.05, 0.017), P(0.29, 0.7, 0.02, 0.0095)]);
  c.limb([P(0.1, 0.07, -0.02, 0.022), P(0.13, 0.13, 0.1, 0.017), P(0.12, 0.25, 0.17, 0.0095)]).limb([P(0.24, 0.25, -0.08, 0.02), P(0.3, 0.32, 0.06, 0.015), P(0.29, 0.44, 0.12, 0.0095)]).limb([P(0.32, 0.38, -0.09, 0.019), P(0.45, 0.5, -0.12, 0.013), P(0.5, 0.64, -0.1, 0.0095)]);
  c.stain(P(0.08, 0.02, 0, 0).slice(0, 3), 0.14 * m, dull(col, 0.45), { soft: 0.16 * m }); c.rough = (a, b, d) => noise(a * 50, b * 18, d * 50) * 0.003 * m; k.form(c.geo(bulk(0.0185 * m)), KIND.bone);
}
function flyer(o) {
  const k = new Kit(KIND.fur), b = new Clay(o.fur, 0.045), bird = o.beak; b.blob([0, 0, 0.02], [0.135, 0.14, 0.27]).blob([0, -0.03, 0.14], [0.115, 0.115, 0.13]).limb([[0, 0.03, 0.2, 0.1], [0, 0.085, 0.36, 0.085]]).blob([0, 0.1, 0.4], [0.092, 0.09, 0.11]);
  if (bird) b.limb([[0, 0.095, 0.47, 0.046], [0, 0.09, 0.57, 0.034], [0, 0.065, 0.66, 0.02], [0, 0.035, 0.7, 0.005]], { k: 0.014, c: o.bill || '#1c1a1a' }).limb([[0, 0.06, 0.47, 0.03], [0, 0.045, 0.62, 0.012]], { k: 0.008, c: dull(o.bill || '#1c1a1a', 0.75) });
  else b.limb([[0, 0.075, 0.44, 0.055], [0, 0.06, 0.53, 0.038]], { k: 0.03, c: '#6a4650' }).blob([0, 0.1, 0.545], [0.02, 0.032, 0.012], { k: 0.01, c: '#7c5058' }).both(s => b.blob([s * 0.085, 0.24, 0.37], [0.055, 0.12, 0.02], { k: 0.02, rot: [-0.1, s * 0.4, -s * 0.3] }).cut([s * 0.088, 0.25, 0.392], [0.036, 0.09, 0.016], { k: 0.01, c: '#8a5862', rot: [-0.1, s * 0.4, -s * 0.3] })).cut([0, 0.035, 0.55], [0.034, 0.018, 0.03], { k: 0.01, c: '#3a1218' });
  if (o.bald) b.stain([0, 0.1, 0.36], [0.14, 0.14, 0.13], o.bald, { soft: 0.03 }); b.both(s => b.cut([s * 0.075, 0.13, 0.47], [0.02, 0.016, 0.02], { k: 0.01, c: '#120c0c' })); const g = b.geo(bulk(0.018), 1.1); k.form(g, KIND.fur).form(hair(g, PLANT(1500), bird ? 0.02 : 0.009, [o.fur, dull(o.fur, 0.65), tinge(o.fur, o.wing, 0.7)], ([x, y, z], n) => z < (o.bald ? 0.22 : bird ? 0.46 : 0.42) && y < 0.2 ? [n[0] * 0.4, n[1] * 0.4 - 0.1, -1, bird ? 0.085 : 0.065] : null), KIND.fur);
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
  return { root: group(k.mesh(), ...wings), wings };
}
function crawler(o) {
  const s2 = o.shell2 || tinge(o.shell, '#8a7a78', 0.25), dark = dull(o.shell, 0.45), k = new Kit(KIND.shell), b = new Clay(o.shell, 0.03), sting = o.sting;
  if (sting) { for (let i = 0; i < 6; i++) b.blob([0, 0.47 - i * 0.004, 0.2 - i * 0.145], [0.25 - Math.abs(i - 2) * 0.022, 0.125, 0.105], { k: 0.012, c: i % 2 ? s2 : o.shell }); b.blob([0, 0.46, 0.36], [0.2, 0.11, 0.14], { k: 0.02 }); }
  else b.blob([0, 0.53, -0.44], [0.34, 0.3, 0.4]).blob([0, 0.45, 0.13], [0.21, 0.15, 0.235], { k: 0.02, c: s2 }).blob([0, 0.47, 0.32], [0.115, 0.1, 0.09], { c: s2 }).cut([0, 0.63, 0.1], [0.02, 0.05, 0.1], { k: 0.04 });
  b.both(s => b.limb([[s * 0.055, 0.42, 0.38, 0.05], [s * 0.06, 0.34, 0.46, 0.046], [s * 0.045, 0.25, 0.45, 0.018], [s * 0.03, 0.2, 0.41, 0.003]], { k: 0.014, c: '#241a1c' }).limb([[s * 0.1, 0.4, 0.34, 0.026], [s * 0.15, 0.4, 0.5, 0.02], [s * 0.12, 0.27, 0.58, 0.012]], { k: 0.01, c: s2 }));
  if (!sting) { b.stain([0, 0.7, -0.4], [0.07, 0.16, 0.42], dark, { soft: 0.05 }); for (let i = 0; i < 4; i++) b.both(s => b.stain([s * 0.11, 0.78 - i * 0.025, -0.24 - i * 0.13], [0.11, 0.1, 0.022], tinge(o.shell, '#c8b090', 0.4), { rot: [0, s * 0.6, 0], soft: 0.03, much: 0.8 })); if (o.mark) b.stain([0, 0.84, -0.36], [0.05, 0.09, 0.085], o.mark, { soft: 0.02 }).stain([0, 0.82, -0.56], [0.055, 0.1, 0.085], o.mark, { soft: 0.02 }); b.limb([[0, 0.45, -0.8, 0.045], [0, 0.42, -0.87, 0.02]], { k: 0.02, c: dark }); }
  b.rough = (x, y, z) => noise(x * 26, y * 26, z * 26) * 0.003; const g = b.geo(bulk(0.0215), 1.15); k.form(g, KIND.shell); if (!sting) k.form(hair(g, PLANT(1100), 0.006, [dark, s2, '#8a7a70'], ([x, y, z], n) => z < 0.3 ? [n[0], n[1] * 0.8, n[2] - 0.7, 0.085] : null), KIND.fur);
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
  return { root: group(k.mesh(), ...legs), legs, crawl: true };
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
  p.root.add(k.mesh());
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
  segs[0].add(h.mesh());
  return { root: group(...segs), segs };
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
  return { root: group(k.mesh(stagLord ? solidMat : ghostMat)), float: true };
}
const leafWings = k => { for (const s of SIDES) for (const [a, L, y] of [[0.5, 0.62, 1.32], [-0.35, 0.44, 1.2]]) k.add(loft([[0, 0, 0, 0.02, 0.006], [s * L * 0.4, 0, -0.04, 0.012, 0.11], [s * L * 0.75, 0, -0.1, 0.012, 0.085], [s * L, 0, -0.18, 0.004, 0.006]], 6, 2), a > 0 ? '#7da84a' : '#5f8a3a', [s * 0.05, y, -0.15], [0, 0, s * a]); };
const bloom = (k, r, c) => { for (const [n, q, t] of [[7, 1, 0.5], [5, 0.62, 0.95]]) around(n, (x, z, a) => k.add(loft([[0, 0, 0, r * 0.1, 0.012], [0, 0, r * 0.7 * q, r * 0.36 * q, 0.014], [0, 0, r * 1.5 * q, r * 0.05, 0.005]], 6, 2), q < 1 ? tinge(c, '#ffffff', 0.3) : c, [0, 0.8, -0.44], [-t, a, 0].map((v, i) => i === 1 ? a : v)), q); k.lit(ball(r * 0.24, 1), '#ffe9a0', [0, 0.86, -0.44]); };
// A round shield on the left arm.
const shielded = (p, c, r) => { const k = new Kit().add(cyl(r, r, 0.045, 22), c, [0, 0, 0], [1.571, 0, 0]).add(ring(r, 0.026, 24), '#7d7f86').add(ball(r * 0.26, 1), '#7d7f86', [0, 0, 0.025]); for (let i = 0; i < 6; i++) k.add(ball(0.015, 0), '#c9ced2', [Math.cos(i * 1.047) * r * 0.75, Math.sin(i * 1.047) * r * 0.75, 0.03]); p.root.add(at(k.mesh(), -0.33, 0.9, 0.31)); return p; };
const halberd = k => { grip(k, -0.15, 0.25, 0.031); k.add(cyl(0.024, 0.03, 1.9, 9), '#5e432b', [0, -0.46, 0.4], [1.571, 0, 0]).add(cone(0.035, 0.34, 6), '#c9ced2', [0, -0.46, 1.5], [1.571, 0, 0]).add(cyl(0.042, 0.042, 0.24, 9), '#7f909b', [0, -0.46, 1.18], [1.571, 0, 0]).add(cone(0.035, 0.24, 6), '#a9b0b5', [0, -0.61, 1.18], [3.14, 0, 0]).add(loft([[0, -0.43, 1.18, 0.022, 0.06], [0, -0.3, 1.18, 0.014, 0.12], [0, -0.2, 1.18, 0.002, 0.2]], 12, 3), '#a9b0b5'); };
// War horse: the four-legged body with a long head, a saddle cloth and, for the heavy ones, plates.
const horse = o => { const b = beast({ coat: 0.022, horse: true, neck: 0.5, leg: 0.74, long: 1.12, hoof: '#1f1814', blunt: true, ear: 0.13, tail: 0.75, tailW: 0.12, tailC: o.mane, eye: '#5a3a20', snout: dull(o.fur, 0.6), chest: tinge(o.fur, '#ffffff', 0.12), ...o }), k = new Kit(), L = 1.12, y = (o.leg || 0.74) + 0.22, f = o.bulk || 1, hz = 0.62 * L + 0.1, hy = y + 0.5;
  if (o.cloth) { const c = new Clay(o.cloth, 0.02).blob([0, y + 0.03, -0.08], [0.225 * f, 0.285 * f, 0.36]).limb([[0, y + 0.02, -0.42, 0.205 * f], [0, y + 0.02, -0.5, 0.18 * f]]).cut([0, y - 0.33, -0.1], [0.4, 0.2, 0.8], { k: 0.01 }).stain([0, y - 0.12, -0.1], [0.4, 0.028, 0.8], '#e9b949', { soft: 0.006 }); c.rough = (x, q, z) => Math.sin(z * 34 + q * 6) * 0.006; k.form(c.geo(bulk(0.028)), KIND.cloth); }
  if (o.armor) { const c = new Clay(o.armor, 0.02).limb([[0, hy + 0.05, hz + 0.05, 0.088], [0, hy - 0.08, hz + 0.24, 0.066], [0, hy - 0.12, hz + 0.3, 0.05]]).cut([0, hy - 0.14, hz + 0.1], [0.2, 0.13, 0.26], { k: 0.01, rot: [0.6, 0, 0] }).blob([0, y + 0.03, 0.42], [0.2 * f, 0.2, 0.2]).blob([0, y - 0.02, 0.3], [0.225 * f, 0.15, 0.2]); k.form(c.geo(bulk(0.024)), KIND.metal).add(cone(0.024, 0.2, 7), '#caa85a', [0, hy + 0.17, hz + 0.15], [0.9, 0, 0]); }
  else k.add(ring(0.075, 0.011, 16), '#4a3222', [0, hy - 0.125, hz + 0.25], [0.6, 0, 0]).add(ring(0.115, 0.011, 16), '#4a3222', [0, hy - 0.0, hz + 0.06], [0.5, 0, 0]);
  k.add(loft([[0, y + 0.29 * f, 0.1, 0.09, 0.03], [0, y + 0.255 * f, -0.08, 0.13, 0.03], [0, y + 0.31 * f, -0.26, 0.12, 0.035]], 10), '#5a3a26'); b.root.add(k.mesh()); return b; };
// A walking tree: bark all over, roots for toes, a face in the trunk and a crown of leaves.
function treant(old) {
  const bark = old ? '#4f463a' : '#64503a', dark = dull(bark, 0.5), leaf = old ? ['#8a7a34', '#a5682c', '#6b7a34'] : ['#5f8a3a', '#7da84a', '#4a6e30'], k = new Kit(), c = new Clay(bark, 0.07), grain = (x, y, z) => Math.sin(Math.atan2(x, z) * 13 + noise(x * 5, y * 3, z * 5) * 6) * 0.012 + noise(x * 16, y * 5, z * 16) * 0.012;
  c.limb([[0, 0.72, 0, 0.21], [0, 1.05, 0.01, 0.25], [0, 1.4, 0, 0.27], [0, 1.7, -0.03, 0.2]]).both(s => { c.limb([[s * 0.14, 1.5, 0, 0.15], [s * 0.33, 1.46, 0, 0.11]]).limb([[s * 0.08, 1.75, -0.04, 0.1], [s * 0.2, 1.98, -0.08, 0.06], [s * 0.36, 2.18, -0.05, 0.03]]).limb([[s * 0.02, 1.8, -0.05, 0.08], [s * 0.04, 2.1, -0.1, 0.05], [-s * 0.06, 2.32, -0.02, 0.022]]).limb([[s * 0.02, 1.56, 0.22, 0.035], [s * 0.13, 1.59, 0.2, 0.04], [s * 0.2, 1.55, 0.12, 0.03]], { k: 0.03 }).cut([s * 0.092, 1.49, 0.24], [0.05, 0.034, 0.07], { k: 0.015, c: '#1a120c' }); });
  c.limb([[0, 1.5, 0.25, 0.035], [0, 1.38, 0.3, 0.05]], { k: 0.03 }).cut([0, 1.24, 0.27], [0.12, 0.028, 0.09], { k: 0.015, c: '#1a120c' }).stain([0, 0.75, 0.1], [0.3, 0.12, 0.3], '#5f7a34', { soft: 0.12, much: 0.7 }).stain([-0.15, 1.65, 0], [0.18, 0.12, 0.3], '#5f7a34', { soft: 0.1, much: 0.7 }); c.rough = grain; const g = c.geo(bulk(0.032), 1.3); k.form(g, KIND.wood);
  for (const s of SIDES) k.lit(ball(0.02, 1), old ? '#ffb545' : '#d8ff8a', [s * 0.092, 1.488, 0.245]); k.form(hair(g, PLANT(old ? 420 : 640), 0.085, leaf, ([x, y, z], n) => y > 1.74 ? [n[0], n[1] * 0.6 + 0.2, n[2], 0.17] : null), KIND.leaf); for (const [x, y, z, r, i] of [[0, 2.25, -0.05, 0.36, 1], [0.34, 2.12, -0.02, 0.26, 2], [-0.34, 2.12, -0.04, 0.26, 3], [0.02, 2.05, -0.3, 0.27, 4]]) k.add(leafage(r, old ? 70 : 110, 0.15, i), leaf[i % 3], [x, y, z]); k.form(hair(g, PLANT(140), 0.02, ['#6f8a3c', '#8a9a4a'], ([x, y, z], n) => y > 0.8 && y < 1.2 && z > -0.1 ? [n[0] * 0.3, -1, n[2] * 0.3, 0.24] : null, 6), KIND.leaf);
  const limb = s => { const m = new Kit(), a = new Clay(bark, 0.04).limb([[0, 0.0, 0, 0.1], [s * 0.05, -0.3, 0.02, 0.075], [s * 0.02, -0.62, 0.1, 0.095]]).limb([[s * 0.03, -0.16, 0, 0.05], [s * 0.18, -0.02, -0.06, 0.018]]); for (let i = -1; i <= 1; i++) a.limb([[s * 0.02 + i * 0.045, -0.64, 0.12, 0.042], [s * 0.02 + i * 0.075, -0.78, 0.16, 0.03], [s * 0.02 + i * 0.07, -0.89, 0.1, 0.02]], { k: 0.02 }); a.rough = grain; const q = a.geo(bulk(0.028), 1.2); m.form(q, KIND.wood).form(hair(q, PLANT(60), 0.07, leaf, ([x, y], n) => y > -0.2 ? [n[0], n[1] + 0.3, n[2], 0.13] : null, 3), KIND.leaf); return at(m.mesh(), s * 0.42, 1.46, 0); };
  const l = limb(-1), arm = limb(1); l.rotation.set(-0.3, 0, -0.12); arm.rotation.x = -0.9;
  const legs = SIDES.map(s => { const m = new Kit(), a = new Clay(bark, 0.05).limb([[0, 0.1, 0, 0.13], [0, -0.3, 0.02, 0.1], [0, -0.6, 0, 0.12]]); for (const [x, z] of [[-0.12, 0.13], [0.02, 0.2], [0.14, 0.1], [-0.08, -0.14], [0.1, -0.13]]) a.limb([[x * 0.4, -0.58, z * 0.4, 0.06], [x, -0.71, z, 0.035], [x * 1.5, -0.74, z * 1.5, 0.018]], { k: 0.03 }); a.rough = grain; m.form(a.geo(bulk(0.03), 1.2), KIND.wood); return at(m.mesh(), s * 0.14, 0.76, 0); });
  return { root: group(k.mesh(), l, arm, ...legs), legs, arm };
}
const CREEP = {
  rat: () => beast({ fur: '#6e5f54', muzzle: [0.85, 0.72], coat: 0.055, bulk: 1.05, stout: 0.8, leg: 0.22, ear: 0.16, tail: 0.95, tailW: 0.05, tailC: '#c98f86', snout: '#c98f86', eye: '#ff6a4d' }),
  wolf: () => beast({ coat: 0.1, fur: '#6b6a68', chest: '#8f969c', leg: 0.55, long: 1.1, tail: 0.75, tailW: 0.13, mane: '#4d535b' }),
  boar: () => beast({ fur: '#54402f', chest: '#6a5240', muzzle: [1.15, 1.2], hump: 1, bulk: 1.2, coat: 0.11, hoof: '#1f1814', leg: 0.36, tusk: true, mane: '#2f211a', snout: '#a5776a', tail: 0.3 }),
  stag: () => beast({ fur: '#7a6248', coat: 0.05, chest: '#8f866c', leg: 0.8, neck: 0.55, antler: '#cfc6a8', tail: 0.2, hoof: '#2f2a24', eye: '#b7ff6a' }),
  runner: () => { // lean hound with an ember mane and wind-cut fins
    const b = beast({ coat: 0.045, bulk: 0.88, fur: '#4a3b38', chest: '#8a4a30', leg: 0.68, long: 1.2, neck: 0.12, ear: 0.3, mane: '#d8562a', tail: 1, tailW: 0.06, tailC: '#d8562a', snout: '#2f2523', eye: '#ffd05a' }), k = new Kit();
    for (const s of SIDES) for (let i = 0; i < 3; i++) k.lit(cone(0.03, 0.34 - i * 0.05, 4), '#ff8a3a', [s * 0.2, 1.02 - i * 0.05, 0.22 - i * 0.24], [-1.95, 0, s * 0.25], [1, 1, 0.4]);
    b.root.add(k.mesh()); return b; },
  ram: () => { // iron-shod ram: curled horns, a brow plate and banded flanks
    const b = beast({ coat: 0.12, bulk: 1.12, muzzle: [0.8, 1.15], fur: '#8f877a', chest: '#a69d8c', leg: 0.46, long: 1.1, neck: 0.14, mane: '#6a6256', tail: 0.18, hoof: '#2f2c2a', ear: 0.1, blunt: true, snout: '#4a443e', eye: '#7fe0ff' }), k = new Kit(), y = 1.0, z = 0.8;
    const horn = new Clay('#b8a478', 0.008); horn.both(q => { const P = []; for (let i = 0; i <= 14; i++) { const a = 1.15 + i * 0.4, r = 0.158 - i * 0.004; P.push([q * (0.055 + i * 0.0165), y + 0.0 + Math.sin(a) * r, z - 0.1 + Math.cos(a) * r, 0.06 - i * 0.0035]); } horn.limb(P); }); horn.rough = (a, b, c) => Math.sin(Math.atan2(b - y, c - z + 0.1) * 24) * 0.005; k.form(horn.geo(bulk(0.0175), 1.1), KIND.bone); for (const q of SIDES) k.lit(gem(0.035), '#7fe0ff', [q * 0.26, 0.78, 0.1], [0, 0, 0], [0.6, 1.5, 0.8]);
    k.add(ring(0.285, 0.022, 26), '#5d5a58', [0, 0.7, 0.1], [0, 0, 0], [0.86, 1.1, 2]).add(ring(0.25, 0.022, 26), '#5d5a58', [0, 0.73, -0.3], [0, 0, 0], [0.86, 1.05, 2]);
    b.root.add(k.mesh()); return b; },
  greymaw: () => beast({ muzzle: [1.1, 1.3], hump: 1.25, bulk: 1.3, coat: 0.13, stout: 1.3, fur: '#5f5a58', chest: '#77706c', leg: 0.38, long: 1.05, mane: '#a7a19a', tusk: true, tail: 0.15, ear: 0.14, eye: '#ff5d47' }),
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
  imp: () => person({ ...P.veil, skin: '#d0572f', cloth: '#6e2a22', cape: null, hold: k => k.lit(ball(0.085, 2), '#ffb84d', [0, -0.6, 0.06]).lit(cone(0.055, 0.17, 8), '#ff8a2a', [0, -0.6, 0.17], [1.571, 0, 0]) }),
  ithrune: () => snake({ a: '#4b3a78', b: '#6a56a0', fin: '#7fe0c8', crown: '#9cf5e0' }),
  grull: () => person({ ...P.ogre, twin: true, wide: 1.7, skin: '#7b8581', sleeve: '#7b8581', legs: '#6c7b72', cloth: '#5a2a24', plate: IRON, horns: BONE, eyes: '#ffcf5a', cape: '#3a2a22', hold: club }),
  azhgar: tyrant,
  // --- Elf foes
  sprite: () => { const p = person({ ...P.elf, skin: '#c9c79a', cloth: '#5d7a35', cape: null, hair: '#8a4a24', trim: '#d9c27a', legs: '#6a5a3a', hold: k => { grip(k, -0.08, 0.1, 0.02); blade(k, 0.1, 0.55, 0.035, 0.01, '#aeb6bb'); } }), k = new Kit(KIND.leaf); leafWings(k); p.root.add(k.mesh()); return p; },
  hawk: () => flyer({ fur: '#7d5836', wing: '#b08a5a', beak: true, eye: '#ffe45e', bill: '#3a3226' }),
  lynx: () => { const b = beast({ coat: 0.075, fur: '#a9a79c', chest: '#e8e4d6', leg: 0.56, long: 1.05, muzzle: [0.5, 1.05], ear: 0.24, tail: 0.22, tailW: 0.12, neck: 0.18, bulk: 0.95, eye: '#8ff0d8', mane: '#d8d4c6' }), k = new Kit(), y = 0.96, z = 0.72; for (const q of SIDES) k.add(cone(0.014, 0.13, 5), '#1d1a18', [q * 0.115, y + 0.27, z - 0.12], [-0.2, 0, -q * 0.25]); k.lit(ring(0.035, 0.009, 12, 4), '#9fe0ff', [0, y + 0.115, z + 0.04], [-0.9, 0, 0.9]); b.root.add(k.mesh()); return b; },
  treant: () => treant(), elder: () => treant(true),
  dryad: () => spectre({ robe: '#7fb58c', eye: '#e6ff9a' }),
  moonling: () => person({ ...P.elf, skin: '#d9d4e6', hair: '#e8ecf4', cloth: '#3f4f8a', cape: '#25305e', trim: '#dfe5e8', eyes: '#9fe0ff', hold: k => k.lit(ball(0.095, 2), '#cfe8ff', [0, -0.62, 0.06]).add(ring(0.14, 0.01, 18), '#c9ced2', [0, -0.62, 0.06], [1.2, 0.4, 0]) }),
  thornling: () => { const c = crawler({ shell: '#54692f', shell2: '#7c7a3a', legC: '#5a4a2c', mark: '#d8577f', eye: '#ffe45e' }), k = new Kit(KIND.leaf); bloom(k, 0.17, '#d8577f'); c.root.add(k.mesh()); return c; },
  thornbud: () => crawler({ shell: '#6f8a3c', legC: '#5a4a2c', eye: '#ffe45e' }),
  thornqueen: () => { const c = crawler({ shell: '#3f5a2c', shell2: '#6a6a34', legC: '#4a3a24', mark: '#ffb0c8', eye: '#ffe45e' }), k = new Kit(KIND.leaf); bloom(k, 0.3, '#e0486f'); c.root.add(k.mesh()); return c; },
  ysmere: () => { const p = person({ ...P.elf, skin: '#e2c9b4', hair: '#e8e4da', cloth: '#2c4a48', cape: '#7fa89a', plate: '#a9b0b5', trim: '#caa85a', eyes: '#9cf5e0', hold: spear('#dfe5e8', 1.8) }), k = new Kit(); around(7, (x, z, a, i) => { if (z > -0.4) k.add(cone(0.017, 0.2 + (i % 2) * 0.09, 5), '#c9ced2', [x * 0.125, 1.86, z * 0.135], [z * 0.3, 0, -x * 0.3]); }); k.add(ring(0.125, 0.013, 24), '#caa85a', [0, 1.775, 0.0], [1.45, 0, 0]); p.root.add(k.mesh()); return p; },
  // --- Human foes
  terrier: () => beast({ fur: '#a8794a', chest: '#e6dcc6', coat: 0.06, leg: 0.3, muzzle: [0.75, 0.95], ear: 0.15, tail: 0.32, tailW: 0.07, bulk: 0.95, eye: '#c98a3a' }),
  hound: () => { const b = beast({ fur: '#4f4238', chest: '#8a6a48', coat: 0.03, leg: 0.6, long: 1.08, muzzle: [1.05, 1.15], ear: 0.17, tail: 0.65, tailW: 0.05, bulk: 1.02, eye: '#d8a040' }), k = new Kit(); k.add(ring(0.165, 0.03, 20), '#8e2f2b', [0, 0.95, 0.52], [0.75, 0, 0]); around(9, (x, z) => k.add(cone(0.017, 0.075, 6), '#8d949a', [x * 0.19, 0.95 - z * 0.13, 0.52 + z * 0.14], [1.571 * z, 0, -1.571 * x])); k.add(ring(0.205, 0.02, 22), '#4a3222', [0, 0.82, 0.12], [0, 0, 0], [0.95, 1.22, 2.4]); b.root.add(k.mesh()); return b; },
  falcon: () => flyer({ fur: '#5b5f6b', wing: '#8d8f98', beak: true, eye: '#ffcf5a', bill: '#c79a45' }),
  dove: () => flyer({ fur: '#a7abb5', wing: '#d9dce2', beak: true, eye: '#ff8a5a', bill: '#6a5a58' }),
  levy: () => shielded(person({ ...P.human, plate: null, cloth: '#7a5a34', sleeve: '#8a7a5c', trim: '#6a5236', helm: '#7f909b', boots: '#4a3626', bracer: '#5a3f28', eyes: null, hold: spear('#c9ced2', 1.4) }), '#8e2f2b', 0.34),
  halberd: () => person({ ...P.human, wide: 1.3, cloth: '#35507a', sleeve: '#35507a', trim: '#e9b949', plume: '#e9b949', hold: halberd }),
  bray: () => shielded(person({ ...P.human, wide: 1.25, cloth: '#2f5a3a', helm: '#7f909b', plate: '#7f909b', plume: '#dfe5e8', cape: '#2f5a3a', hold: sword }), '#2f5a3a', 0.36),
  odo: () => person({ ...P.human, wide: 1.28, cloth: '#7a1f27', helm: '#caa85a', plate: '#caa85a', trim: '#dfe5e8', plume: '#d8453c', cape: '#8e2f2b', hold: halberd }),
  charger: () => horse({ fur: '#6b4630', mane: '#2a1c14' }), courier: () => horse({ fur: '#b8aa94', mane: '#e8e2d0', leg: 0.8, bulk: 0.86, cloth: '#e9b949' }),
  destrier: () => horse({ fur: '#4a4440', mane: '#1f1a18', bulk: 1.12, cloth: '#8e2f2b', armor: '#7f909b' }),
  cart: () => { // a roofed ram on wheels
    const k = new Kit(); for (const q of SIDES) { k.add(box(0.09, 0.1, 1.5), '#5e432b', [q * 0.32, 0.4, 0]); for (let i = 0; i < 6; i++) k.add(box(0.05, 0.52, 0.225), i % 2 ? '#8a6b4c' : '#74563a', [q * (0.36 - 0.0), 0.68, -0.6 + i * 0.24], [0, 0, q * 0.06]); for (let i = 0; i < 6; i++) k.add(box(0.5, 0.045, 0.25), i % 2 ? '#6b4a2f' : '#7d5a3a', [q * 0.2, 1.05, -0.625 + i * 0.25], [0, 0, -q * 0.62]); k.add(box(0.52, 0.05, 0.07), '#54575f', [q * 0.2, 1.075, 0.5], [0, 0, -q * 0.62]).add(box(0.52, 0.05, 0.07), '#54575f', [q * 0.2, 1.075, -0.5], [0, 0, -q * 0.62]); }
    k.add(cyl(0.1, 0.1, 1.7, 12), '#5e432b', [0, 0.62, 0.22], [1.571, 0, 0]).add(ring(0.105, 0.022, 14), '#54575f', [0, 0.62, 0.75]).add(lathe([[0.13, 0], [0.15, 0.08], [0.13, 0.2], [0.05, 0.34], [0, 0.36]], 12), '#54575f', [0, 0.62, 0.98], [1.571, 0, 0]).add(box(0.03, 0.42, 0.3), '#b23a34', [0, 1.42, -0.5]).add(cyl(0.018, 0.018, 0.6, 6), '#5e432b', [0, 1.4, -0.34]);
    const wheels = [[-1, 0.48], [1, 0.48], [-1, -0.48], [1, -0.48]].map(([q, z]) => { const w = new Kit(); w.add(ring(0.245, 0.04, 22), '#6b4a2f', [0, 0, 0], [0, 1.571, 0]).add(ring(0.28, 0.014, 22), '#54575f', [0, 0, 0], [0, 1.571, 0], [1, 1, 2.6]).add(cyl(0.065, 0.065, 0.13, 10), '#4a3222', [0, 0, 0], [0, 0, 1.571]); for (let i = 0; i < 4; i++) w.add(box(0.035, 0.48, 0.045), '#7d5a3a', [0, 0, 0], [i * 0.785, 0, 0]); return at(w.mesh(), q * 0.45, 0.3, z); });
    return { root: group(k.mesh(), ...wheels), wheels, roll: 1 / 0.33 }; },
  // --- Ogre foes
  runt: () => person({ ...P.ogre, skin: '#8f9a5a', sleeve: '#8f9a5a', cloth: '#6a4128', bald: true, hold: k => k.add(lathe([[0.035, -0.12], [0.04, 0.1], [0.075, 0.42], [0.06, 0.52], [0, 0.54]], 9), '#6d4c30', [0, -0.46, 0], [1.571, 0, 0]) }),
  vulture: () => flyer({ fur: '#352c28', wing: '#5a4a3e', beak: true, eye: '#ffb545', bill: '#cdbf98', bald: '#b57a6a' }),
  hyena: () => beast({ fur: '#8a7350', chest: '#5a4630', coat: 0.07, leg: 0.52, long: 0.98, muzzle: [0.85, 1.3], ear: 0.19, tail: 0.42, tailW: 0.09, mane: '#3a2c20', hump: 0.75, neck: 0.24, bulk: 1.02, eye: '#ffb545' }),
  boulder: () => { // rolls down the road, iron-bound and spiked
    const k = new Kit(); k.add(boulder(0.54, 5, 3), '#77736b').add(ring(0.55, 0.045, 26), '#4b4e55').add(ring(0.55, 0.045, 26), '#4b4e55', [0, 0, 0], [0, 1.571, 0]); for (let i = 0; i < 16; i++) { const y = 1 - 2 * (i + 0.5) / 16, a = i * 2.4, r = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); k.add(cone(0.062, 0.26, 8), i % 3 ? '#7d848a' : BONE, v.clone().multiplyScalar(0.62).toArray(), [e.x, e.y, e.z]); }
    const w = at(k.mesh(), 0, 0.62, 0); return { root: group(w), wheels: [w], roll: 1 / 0.62 }; },
  bogshaman: () => person({ ...P.ogre, skin: '#5f7a5c', sleeve: '#5f7a5c', cloth: '#4a5a2c', cape: '#3a4a2a', beard: '#a8b07a', horns: BONE, eyes: '#c4ff5e', hold: staff('#b8ff6a') }),
  mire: () => person({ ...P.ogre, skin: '#6a7f74', sleeve: '#6a7f74', cloth: '#5a3a5a', cape: '#2f3f38', beard: '#d8d4b8', horns: '#c8bfa8', eyes: '#c4ff5e', plate: '#54575f', hold: staff('#b8ff6a') }),
  // --- Devil & Ghost foes
  lantern: () => { const h = new Kit().add(lathe([[0.36, 0.24], [0.26, 0.4], [0.06, 0.54]], 8), '#352c40').add(lathe([[0.1, -0.5], [0.29, -0.38], [0.32, -0.3]], 8), '#352c40').add(ring(0.08, 0.022, 12), '#caa85a', [0, 0.62, 0]); around(6, (x, z) => h.add(cyl(0.017, 0.017, 0.58, 5), '#352c40', [x * 0.3, -0.02, z * 0.3])); const q = new Kit(); bareSkull(q, { eyes: '#c9a6ff' }, 0); h.join(q, [0, 0.02, 0], 0.92); h.lit(ball(0.085, 1), '#b58cf0', [0, -0.27, 0]).form(hair(new Clay('#4a3a66', 0.02).blob([0, -0.42, 0], [0.24, 0.05, 0.24]).geo(bulk(0.03)), PLANT(150), 0.035, ['#4a3a66', '#352c40'], (p, n) => [n[0] * 0.3, -1, n[2] * 0.3 - 0.5, 0.5]), KIND.cloth); return { root: group(h.mesh()) }; },
  acolyte: () => person({ ...P.veil, skin: '#b9a6b8', horns: null, cloth: '#4a2f66', hood: '#3a2452', cape: '#2a1a3e', eyes: '#d8b0ff', hold: k => k.add(cyl(0.03, 0.035, 0.22, 9), '#e8dfca', [0, -0.5, 0.06], [0.9, 0, 0]).lit(cone(0.035, 0.13, 8), '#c9a6ff', [0, -0.42, 0.2], [0.9, 0, 0]) }),
  boneguard: () => shielded(person({ ...P.human, skin: BONE, sleeve: '#3a3440', cloth: '#3a2a4f', trim: '#7d7f86', helm: '#5d5a58', plate: '#5d5a58', bracer: '#5d5a58', legs: '#4a4450', eyes: '#c9a6ff', hold: sword }), '#3a2a4f', 0.3),
  tormentor: () => person({ ...P.veil, wide: 1.3, skin: '#8f3a4a', sleeve: '#8f3a4a', cloth: '#2a2233', horns: '#1f1826', plate: '#3d3a46', cape: null, hold: axe }),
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
const creep = (type, near) => prime(type, near, () => { const c = CREEP[type](); fuse(c.root, [...(c.legs || []), ...(c.wings || []), ...(c.segs || []), ...(c.wheels || []), c.arm]); return c; });
// Build ahead of time, for about ms milliseconds at a go; true once the shape is ready.
let pace = 0;
const ahead = (key, ms, make) => { if (cache[key]) return true; if (!parts.has(key)) parts.set(key, []); pace = ms; try { return !!make(); } finally { pace = 0; } };
export const warm = (type, near, ms = 3) => ahead(near ? type : type + '~', ms, () => creep(type, near));
export const warmTower = (type, clan, near, ms = 3) => ahead(`${clan}/${type}${near ? '' : '~'}`, ms, () => tower(type, clan, near));
export function makeCreep(type, near) {
  const src = creep(type, near), root = src.root.clone(), find = list => list?.map(o => root.children[src.root.children.indexOf(o)]);
  return { root, near, legs: find(src.legs), wings: find(src.wings), segs: find(src.segs), wheels: find(src.wheels), roll: src.roll, crawl: src.crawl, float: src.float, arm: src.arm && root.children[src.root.children.indexOf(src.arm)] };
}
// Swaps a unit between its near and far shapes without disturbing its pose. clan is given for towers.
export function refine(v, type, near, clan) {
  const from = [], to = []; (clan ? tower(type, clan, near) : creep(type, near)).root.traverse(m => m.isMesh && from.push(m)); v.root.traverse(m => m.isMesh && !m.userData.crest && to.push(m)); if (from.length === to.length) to.forEach((m, i) => { m.geometry = from[i].geometry; }); v.near = near;
}

/* ---------- scenery ---------- */
const only = (k, shade) => k.mesh(plantMat, shade).children[0].geometry;
// Tropical trees. Each returns one geometry, drawn many times.
export const makeTree = (t, lite) => { // spreading rain tree, or a bare twisted one in the veil lands
  const k = new Kit(), bark = t.trunk;
  k.add(loft([[0, -0.1, 0, 0.2, 0.2], [0, 0.08, 0, 0.13, 0.13], [0.03, 0.5, 0.02, 0.095, 0.1], [-0.02, 0.95, 0, 0.09, 0.085], [0, 1.2, 0.02, 0.06, 0.06]], 9, 2), bark); if (!lite) around(4, (x, z) => k.add(loft([[x * 0.26, -0.06, z * 0.26, 0.02, 0.02], [x * 0.13, 0.03, z * 0.13, 0.04, 0.05], [x * 0.05, 0.22, z * 0.05, 0.03, 0.03]], 5, 2), bark));
  const top = [];
  around(5, (x, z, a, i) => { const r = 0.42 + hash(i + 3) * 0.3, y = 1.42 + hash(i + 8) * 0.4; k.add(loft([[0, 0.85 + i * 0.06, 0, 0.055, 0.055], [x * r * 0.5, 1.2 + i * 0.04, z * r * 0.5, 0.035, 0.035], [x * r, y, z * r, 0.014, 0.014]], lite ? 4 : 6, lite ? 1 : 2), bark); top.push([x * r, y, z * r]); }, 0.4);
  if (t.dead) top.forEach(([x, y, z], i) => { for (let j = 0; j < (fine < 0.7 ? 1 : 3); j++) { const a = i * 2 + j * 2.1; k.add(loft([[x * (0.6 + j * 0.15), y - 0.24 + j * 0.08, z * (0.6 + j * 0.15), 0.02, 0.02], [x + Math.sin(a) * 0.16, y + 0.1, z + Math.cos(a) * 0.16, 0.012, 0.012], [x + Math.sin(a) * 0.3, y + 0.36, z + Math.cos(a) * 0.28, 0.003, 0.003]], 4, 2), bark); } if (i % 2) k.add(leafage(0.2, 16, 0.13, i), t.leaf2, [x, y + 0.12, z]); });
  else { top.forEach(([x, y, z], i) => k.add(leafage(0.48 + hash(i) * 0.12, lite ? 26 : 90, lite ? 0.36 : 0.2, i * 3 + 1, 0.6), i % 2 ? t.leaf2 : t.leaf, [x, y + 0.08, z])); k.add(leafage(0.56, lite ? 30 : 110, lite ? 0.36 : 0.2, 31, 0.6), t.leaf, [0, 1.85, 0]); }
  return only(k, 1);
};
export const makePalm = t => { // coconut palm
  const k = new Kit(), H = 2.35, bend = y => 0.42 * (y / H) ** 1.8; k.add(loft([[0, -0.1, 0, 0.15, 0.15], [0, 0.12, 0, 0.088, 0.088], [bend(1), 1, 0, 0.062, 0.062], [bend(1.8), 1.8, 0, 0.055, 0.055], [bend(H), H, 0, 0.062, 0.062]], 8, 3), '#7d6b55');
  for (let i = 0; i < 5; i++) { const y = 0.4 + i * 0.38; k.add(new THREE.TorusGeometry(0.066, 0.009, 3, 6), '#5d4d3c', [bend(y), y, 0], [1.571, 0, 0]); }
  around(12, (x, z, a, i) => k.add(frond(1.12 + hash(i) * 0.2, 0.42 + (i % 3) * 0.24, 11, 0.26), i % 3 === 2 ? t.leaf2 : t.leaf, [bend(H), H + 0.04, 0], [0, a, 0])); around(5, (x, z) => k.add(new THREE.IcosahedronGeometry(0.075, 0), '#6b7a35', [bend(H) + x * 0.1, H - 0.07, z * 0.1])); return only(k, 0.8);
};
export const makeBanana = t => { const k = new Kit().add(loft([[0, 0, 0, 0.07, 0.07], [0, 0.5, 0, 0.045, 0.045], [0, 0.75, 0, 0.02, 0.02]], 7, 2), '#8a8a4a'); around(7, (x, z, a, i) => k.add(frond(0.85 + hash(i) * 0.25, 0.3 + (i % 3) * 0.2, 6, 0.17, true), i % 2 ? t.leaf2 : t.leaf, [0, 0.62 + i * 0.02, 0], [0, a, 0])); return only(k, 0.5); };
export const makeRock = c => { const k = new Kit(KIND.stone); return only(k.add(boulder(0.62, 3, 3), c, [0, 0.14, 0], [0.3, 0.5, 0], [1.05, 0.78, 0.9]).add(boulder(0.36, 7, 2), c, [0.5, 0.06, 0.25], [1, 0, 0]).add(boulder(0.24, 9, 2), c, [-0.42, 0.04, 0.3]), 0.5); };
export const makePebble = (c, d = 1) => only(new Kit(KIND.stone).add(boulder(0.6, 5, d), c, [0, 0.12, 0], [0.3, 0.5, 0], [1.1, 0.7, 0.9]), 0.4);
export const makeTuft = (t, n = 13) => { // a clump of soft grass: dark at the root like the ground, light at the tips
  const k = new Kit(KIND.leaf); around(n, (x, z, a, i) => {
    const h = 0.17 + hash(i) * 0.25, l = 0.06 + hash(i + 4) * 0.17, w = 0.021 + hash(i + 7) * 0.012, o = 0.05 + hash(i + 2) * 0.17, X = x * o, Z = z * o, g = new THREE.BufferGeometry();
    const A = [X - z * w, 0, Z + x * w], B = [X + z * w, 0, Z - x * w], m = [X + x * l * 0.35, h * 0.6, Z + z * l * 0.35], C1 = [m[0] - z * w * 0.75, m[1], m[2] + x * w * 0.75], D = [m[0] + z * w * 0.75, m[1], m[2] - x * w * 0.75], T = [X + x * l, h, Z + z * l];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...D, ...A, ...D, ...C1, ...C1, ...D, ...T], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([x * 0.18, 0.98, z * 0.18]).flat(), 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute([0.72, 0.72, 1.15, 0.72, 1.15, 1.15, 1.15, 1.15, 1.75], 1)); k.add(g, t.grass[i % 3]); }); return only(k);
};
export const makeBush = t => { const k = new Kit(KIND.leaf); for (const [x, z, r, i] of [[0, 0, 0.42, 1], [0.38, 0.12, 0.3, 5], [-0.3, 0.2, 0.32, 9]]) k.add(leafage(r, t.dead ? 26 : 60, 0.17, i, 0.75), i % 4 === 1 ? t.leaf : t.leaf2, [x, r * 0.62, z]); return only(k, 0.5); };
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
export function makeGate(color) {
  const k = new Kit();
  for (const s of SIDES) {
    k.add(box(1.5, 4.2, 1.7), '#77715f', [0, 2.1, s * 2]);
    for (let y = 0; y < 8; y++) for (let i = 0; i < 3; i++) { const w = 0.52, o = (y % 2 - 0.5) * 0.24, c = STONES[(y * 5 + i * 3 + (s > 0 ? 1 : 0)) % 4]; for (const f of SIDES) k.add(box(0.12, 0.47, w), c, [f * 0.76, 0.28 + y * 0.5, s * 2 + (i - 1) * 0.54 + o * 0.3], [0, 0, 0]).add(box(0.47, 0.47, 0.12), c, [(i - 1) * 0.5 + o * 0.3, 0.28 + y * 0.5, s * 2 + f * 0.86]); }
    k.add(box(1.9, 0.3, 2.1), '#a59e8e', [0, 4.3, s * 2]); for (const x of SIDES) for (const z of [-0.8, 0, 0.8]) k.add(box(0.3, 0.4, 0.42), '#b0a997', [x * 0.8, 4.6, s * 2 + z]);
    k.add(cone(1.12, 1.8, 4), color, [0, 5.4, s * 2], [0, 0.785, 0]).add(cyl(0.03, 0.03, 0.7, 6), '#caa85a', [0, 6.5, s * 2]).add(box(0.5, 0.26, 0.03), color, [-0.27, 6.68, s * 2]);
    for (const z of [3.8, 5.6, 7.4]) { k.add(box(0.8, 2.3, 1.82), '#857f72', [0.2, 1.15, s * z]); for (let y = 0; y < 4; y++) for (const q of SIDES) k.add(box(0.1, 0.5, 0.84), STONES[(y * 3 + z * 5 + q + 1 | 0) % 4], [-0.22, 0.3 + y * 0.55, s * z + q * 0.44 + (y % 2 - 0.5) * 0.1]); for (const q of SIDES) k.add(box(0.86, 0.42, 0.5), '#a59e8e', [0.2, 2.48, s * z + q * 0.45]); }
    k.add(box(0.06, 1.7, 0.8), color, [-0.88, 2.6, s * 2]).add(gem(0.2), '#caa85a', [-0.92, 2.7, s * 2], [0, 0, 0], [0.3, 1.3, 1]).add(box(0.09, 0.09, 0.96), '#caa85a', [-0.9, 3.48, s * 2]); torch(k, -1, 1.35, s * 1.3);
  }
  k.add(box(1.1, 0.8, 2.6), '#8f897b', [0, 3.7, 0]); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; k.add(box(1.3, 0.4, 0.42), STONES[i % 4], [0, 2.3 + Math.sin(a) * 1.05, Math.cos(a) * 1.12], [a, 0, 0]); }
  k.lit(box(0.1, 2.9, 2.2), '#ffcf7a', [0.5, 1.5, 0]); for (let i = -2; i <= 2; i++) k.add(cyl(0.04, 0.04, 1, 7), '#4b4e55', [-0.1, 2.95, i * 0.36]).add(cone(0.06, 0.2, 6), '#4b4e55', [-0.1, 2.37, i * 0.36], [3.14, 0, 0]);
  return k.mesh(solidMat, 1.2);
}
// The peddler's stall by the gate. Faces +Z.
export function makeShop(color) {
  const k = new Kit();
  k.add(box(2.3, 0.12, 0.85), '#8a6b4c', [0, 0.92, 0.35]).add(box(2.16, 0.86, 0.7), '#6b4a2f', [0, 0.45, 0.35]); for (let i = -4; i <= 4; i++) k.add(box(0.21, 0.78, 0.05), i % 2 ? '#7d5a3a' : '#8f6a45', [i * 0.24, 0.45, 0.72]);
  for (const s of SIDES) k.add(cyl(0.05, 0.06, 2.5, 8), '#5e432b', [s * 1.18, 1.25, 0.72]).add(cyl(0.05, 0.06, 2.9, 8), '#5e432b', [s * 1.18, 1.45, -0.85]).add(cap(0.035, 1.6, 6), '#5e432b', [s * 1.18, 2.66, -0.06], [1.32, 0, 0]);
  for (let i = 0; i < 8; i++) { const c = i % 2 ? '#efe3c8' : color, x = (i - 3.5) * 0.35; k.add(box(0.35, 0.05, 2.1), c, [x, 2.7, 0.02], [0.24, 0, 0]).add(cyl(0.175, 0.175, 0.05, 12), c, [x, 2.42, 1.05], [1.571, 0, 0]); }
  k.add(box(2.2, 1.4, 0.08), '#5e432b', [0, 1.55, -0.85]).add(box(2.2, 0.06, 0.34), '#8a6b4c', [0, 1.5, -0.68]).add(box(2.2, 0.06, 0.34), '#8a6b4c', [0, 2.02, -0.68]);
  const bottle = (x, y, z, c) => k.add(cyl(0.025, 0.03, 0.1, 7), '#dfe5e8', [x, y + 0.2, z]).lit(ball(0.075, 1), c, [x, y + 0.08, z]).add(cyl(0.028, 0.028, 0.04, 6), '#8a5a34', [x, y + 0.27, z]);
  ['#ff6a4a', '#6fd0ff', '#8fe07a', '#c78bff', '#ffcf5a'].forEach((c, i) => bottle(-0.8 + i * 0.4, 2.05, -0.66, c)); ['#c78bff', '#ff8a3a'].forEach((c, i) => bottle(-0.95 + i * 0.24, 0.98, 0.45, c));
  for (let i = 0; i < 3; i++) k.add(box(0.035, 0.44, 0.012), STEEL, [0.3 + i * 0.2, 1.32, -0.78], [0, 0, 0.12]).add(box(0.12, 0.03, 0.03), GOLD, [0.33 + i * 0.2, 1.1, -0.78], [0, 0, 0.12]);
  k.add(cap(0.09, 0.5, 9), '#8e2f2b', [-0.55, 1.62, -0.66], [0, 0, 1.571]).add(cap(0.09, 0.5, 9), '#35507a', [-0.35, 1.78, -0.68], [0, 0, 1.571]).add(boulder(0.16, 3, 2), '#c9a468', [0.72, 1.07, 0.4]).add(ball(0.07, 1), GOLD, [0.5, 1.03, 0.52]).add(ball(0.06, 1), GOLD, [0.42, 1.02, 0.4]);
  k.add(box(0.7, 0.55, 0.6), '#96794f', [1.65, 0.28, 0.1], [0, 0.3, 0]).add(box(0.74, 0.07, 0.64), '#6b4a2f', [1.65, 0.55, 0.1], [0, 0.3, 0]).add(box(0.5, 0.42, 0.45), '#8a6b4c', [1.62, 0.8, 0.08], [0, -0.2, 0]).add(lathe([[0.24, 0], [0.32, 0.2], [0.33, 0.45], [0.25, 0.7], [0.05, 0.7]], 12), '#7d5a3a', [-1.6, 0, 0.3]).add(ring(0.325, 0.025, 20), IRON, [-1.6, 0.22, 0.3], [1.571, 0, 0]).add(ring(0.32, 0.025, 20), IRON, [-1.6, 0.5, 0.3], [1.571, 0, 0]);
  k.add(cap(0.03, 0.7, 6), '#5e432b', [1.45, 2.4, 0.72], [0, 0, 1.571]).add(cyl(0.34, 0.34, 0.07, 20), '#5e432b', [1.62, 1.95, 0.74], [1.571, 0, 0]).lit(cyl(0.25, 0.25, 0.09, 20), '#ffc93d', [1.62, 1.95, 0.74], [1.571, 0, 0]).add(gem(0.13), '#8a5a10', [1.62, 1.95, 0.79], [0, 0, 0], [0.8, 1.2, 0.3]);
  for (const s of SIDES) k.add(cyl(0.012, 0.012, 0.2, 5), IRON, [s * 1, 2.36, 0.95]).add(cyl(0.09, 0.07, 0.03, 8), IRON, [s * 1, 2.26, 0.95]).lit(ball(0.095, 1), '#ffb545', [s * 1, 2.15, 0.95]).add(cyl(0.07, 0.09, 0.03, 8), IRON, [s * 1, 2.05, 0.95]);
  const who = person({ skin: '#b47c54', cloth: '#6b3f7a', sleeve: '#e6d6b4', trim: '#e9b949', cape: '#2f6d62', hair: '#2a2320', boots: '#4a3222', legs: '#3a4a5a', hold: h => h.add(cyl(0.012, 0.012, 0.2, 5), IRON, [0, -0.52, 0.12]).lit(ball(0.1, 1), '#ffc46a', [0, -0.68, 0.12]).add(cyl(0.085, 0.06, 0.03, 8), IRON, [0, -0.59, 0.12]) });
  const hat = new Kit().add(lathe([[0.36, 0], [0.37, 0.015], [0.24, 0.1], [0.12, 0.18], [0.02, 0.24], [0, 0.245]], 22), '#d9b877', [0, 1.76, 0.01], [-0.1, 0, 0]).add(ring(0.17, 0.018, 22), '#8e2f2b', [0, 1.885, -0.002], [1.471, 0, 0]).add(box(0.36, 0.42, 0.2), '#8a5a34', [0, 1.2, -0.27]).add(cap(0.08, 0.34, 8), '#c9a468', [0, 1.46, -0.27], [0, 0, 1.571]);
  who.root.add(hat.mesh()); fuse(who.root, [who.arm]); at(who.root, -1.05, 0, 1.35); who.root.rotation.y = 0.25;
  const root = group(k.mesh(solidMat, 0.7), who.root); root.userData = { who: who.root, arm: who.arm }; return root;
}
export function makeCave() {
  const k = new Kit();
  for (let i = 0; i < 11; i++) { const a = i / 10 * Math.PI; k.add(boulder(0.98 + i % 3 * 0.13, i + 1), i % 2 ? '#57525a' : '#66606a', [i % 2 * 0.2, Math.sin(a) * 2.35, Math.cos(a) * 2.2], [i, i * 2, 0], [1.1, 1, 0.9]); }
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
