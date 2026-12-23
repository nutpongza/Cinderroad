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
// Drops triangles without any area (the poles of capsules and turned shapes): they cost work and never show.
const tidy = g => { const I = g.index.array, P = g.attributes.position.array, out = []; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2], i = y * w - z * v, j = z * u - x * w, k = x * v - y * u; if (i * i + j * j + k * k > 1e-15) out.push(I[t], I[t + 1], I[t + 2]); } if (out.length < I.length) g.setIndex(new THREE.BufferAttribute(new I.constructor(out), 1)); return g; };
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
    tidy(g); (glow ? this.glow : this.solid).push(g);
    return this;
  }
  lit(geo, color, p, r, s) { return this.add(geo, color, p, r, s, true); }
  // Sculpted shapes and hairs bring their own colours (paint).
  form(geo, kind, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = whole(geo.clone()), n = g.attributes.position.count; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    g.setAttribute('color', g.attributes.paint); g.deleteAttribute('paint'); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1)); this.solid.push(tidy(g)); return this;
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
// Adds the outline: a second skin in a dark shade of the same colour, wound over the shape. The shader widens it and pushes it back.
function ink(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, K = geo.attributes.kind, I = geo.index.array, body = I.length, n0 = P.count, map = new Int32Array(n0).fill(-1), seen = new Map(), pos = [], nor = [], col = [], idx = [], n = [], cell = fine < 0.5 ? 1 / 15 : fine < 0.7 ? 1 / 20 : 1 / 28; // corners this close together merge, which keeps the outline cheap
  for (let t = 0; t < body; t += 3) {
    const k = K.getX(I[t]); if (k === KIND.leaf || k === KIND.eye) continue;
    for (let j = 0; j < 3; j++) {
      const v = I[t + j]; if (map[v] < 0) { // corners at the same spot share one direction, so the line stays closed
        const x = P.getX(v), y = P.getY(v), z = P.getZ(v), key = (Math.round(x / cell) + 4096) * 67108864 + (Math.round(y / cell) + 4096) * 8192 + Math.round(z / cell) + 4096; let u = seen.get(key);
        if (u === undefined) { u = pos.length / 3; seen.set(key, u); pos.push(0, 0, 0); n.push(0); nor.push(0, 0, 0); col.push(C.getX(v) * 0.16 + 0.004, C.getY(v) * 0.13 + 0.002, C.getZ(v) * 0.17 + 0.008); }
        nor[u * 3] += N.getX(v); nor[u * 3 + 1] += N.getY(v); nor[u * 3 + 2] += N.getZ(v); pos[u * 3] += x; pos[u * 3 + 1] += y; pos[u * 3 + 2] += z; n[u]++; map[v] = u;
      }
    }
    const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a + n0, b + n0, c + n0);
  }
  for (let i = 0; i < pos.length; i++) pos[i] /= n[i / 3 | 0];
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  const join = (a, b) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; }, m = pos.length / 3, all = new (n0 + m > 65535 ? Uint32Array : Uint16Array)(body + idx.length); all.set(I); all.set(idx, body);
  const g = new THREE.BufferGeometry(); for (const [name, a, b] of [['position', P, pos], ['normal', N, nor], ['color', C, col]]) g.setAttribute(name, new THREE.BufferAttribute(join(a.array, b), 3)); g.setAttribute('kind', new THREE.BufferAttribute(join(K.array, new Float32Array(m).fill(KIND.ink)), 1)); g.setIndex(new THREE.BufferAttribute(all, 1)); g.userData.body = body; return g;
}
const inked = o => { o.root.traverse(m => { if (m.isMesh && m.material === solidMat && !m.geometry.userData.body) m.geometry = ink(m.geometry); }); return o; };
// Bakes the parts that never move on their own into one mesh per material, so there is less to draw.
function fuse(root, moving = []) {
  const by = new Map(); root.updateMatrixWorld(true);
  for (const kid of [...root.children]) { if (moving.includes(kid)) continue; kid.traverse(m => { if (m.isMesh) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld)); } }); kid.removeFromParent(); }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = mat !== glowMat; root.add(m); }
  return root;
}

/* ---------- shared by everything alive ---------- */
const dull = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), tinge = (c, d, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(d), k).getHexString();
const bulk = v => v * (fine < 0.5 ? 2.15 : 1.75) / fine; // facet size for the current graphics level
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
// An eye that lies on the face. a: how far it turns to the side, look: 'calm' | 'angry'. The colours are flat on purpose.
function eye(k, s, [x, y, z], w, h, a, color, look = 'calm', tilt = 0) {
  const e = new Kit(KIND.eye), dome = (r, q, c, X = 0, Y = 0, Z = 0) => e.add(new THREE.SphereGeometry(1, fine < 0.5 ? 7 : fine < 0.7 ? 9 : 12, fine < 0.5 ? 2 : fine < 0.7 ? 3 : 5, 0, 6.283, 0, 1.571), c, [X, Y, Z], [1.571, 0, 0], [r * w, w * 0.34 * q, r * h]), mad = look === 'angry', deep = dull(color, 0.45), light = tinge(color, '#ffffff', 0.35);
  dome(1, 1, mad ? '#fff3dc' : '#ffffff'); dome(0.84, 0.86, deep, 0, -h * 0.02, w * 0.1); dome(0.7, 0.78, tinge(color, deep, 0.2), 0, -h * 0.13, w * 0.17); dome(0.42, 0.5, light, 0, -h * 0.42, w * 0.25); dome(0.36, 0.6, '#140d18', 0, h * 0.02, w * 0.27); dome(0.23, 0.5, '#fffefc', -w * 0.3 * s, h * 0.36, w * 0.33); dome(0.11, 0.5, '#fffefd', w * 0.28 * s, -h * 0.34, w * 0.33);
  const lid = mad ? [[-1.12, 0.16], [-0.35, 0.62], [0.45, 0.86], [1.25, 0.95]] : [[-1.02, 0.42], [-0.45, 0.93], [0.35, 0.97], [1.3, 0.38]]; // upper lashes, thicker towards the outside
  e.add(loft(lid.map(([u, v], i) => [u * w * s, v * h, w * (0.3 - Math.abs(u) * 0.12), w * [0.07, 0.15, 0.2, 0.03][i], w * 0.12]), 6, 3), '#1a1118');
  if (mad) e.add(loft([[-0.95 * w * s, h * 0.55, w * 0.26, w * 0.08, w * 0.16], [0.1 * w * s, h * 0.98, w * 0.3, w * 0.1, w * 0.3], [1.15 * w * s, h * 1.18, w * 0.1, w * 0.06, w * 0.24]], 6, 2), '#1a1118');
  return k.join(e, [x * s, y, z], 1, [-0.06, a * s, tilt * s]);
}
function head(k, o, hy) {
  const skin = o.skin, trim = o.trim || '#caa85a', H = new Kit();
  if (skin === BONE) bareSkull(k, o, hy); else {
    const mad = hostile || o.mad, red = tinge(skin, '#e0503c', 0.42), c = new Clay(skin, 0.05), gloom = o.helm && mad;
    c.blob([0, 0.065, -0.015], [0.162, 0.17, 0.165]).blob([0, -0.055, 0.035], [0.13, 0.115, 0.115]).blob([0, -0.165, 0.085], [0.036, 0.026, 0.03], { k: 0.075 }).blob([0, -0.05, 0.158], [0.008, 0.012, 0.014], { k: 0.012 });
    if (o.ears || o.horns) c.both(q => c.limb([[q * 0.135, -0.01, -0.005, 0.03], [q * 0.23, 0.035, -0.04, 0.024], [q * 0.345, 0.1, -0.085, 0.004]], { k: 0.016 }).cut([q * 0.215, 0.036, -0.012], [0.06, 0.014, 0.014], { k: 0.008, rot: [0, q * 0.4, q * 0.45], c: red })); else c.both(q => c.blob([q * 0.158, -0.02, -0.01], [0.018, 0.038, 0.026], { k: 0.01 }));
    c.both(q => c.stain([q * 0.092, -0.072, 0.13], [0.03, 0.014, 0.05], red, { soft: 0.02, much: o.eyes && mad ? 0 : 0.8 })); if (gloom) c.stain([0, 0.12, 0.1], [0.2, 0.09, 0.2], dull(skin, 0.45), { soft: 0.03 });
    H.form(c.geo(bulk(0.0125), 0.7), KIND.skin);
    for (const s of SIDES) { eye(H, s, [0.071, -0.006, 0.127], 0.047, 0.064, 0.42, o.eyes || o.iris || '#4a7fc0', mad ? 'angry' : 'calm'); if (!o.helm) H.add(loft([[s * 0.03, mad ? 0.07 : 0.085, 0.158, 0.005, 0.006], [s * 0.075, 0.094, 0.146, 0.008, 0.007], [s * 0.118, mad ? 0.102 : 0.082, 0.118, 0.003, 0.005]], 5, 2), o.hair ? dull(o.hair, 0.6) : '#2a1c18'); if (o.eyes && mad) H.lit(ball(0.017, 1), o.eyes, [s * 0.074, -0.008, 0.142], [0, 0, 0], [0.8, 1.15, 0.55]); }
    { const m = new Kit(KIND.eye), grin = mad ? 0.012 : -0.008; m.add(loft([[-0.03, -0.112 + (mad ? 0 : 0.007), 0.144, 0.004, 0.006], [0, -0.112 + grin * 0.8, 0.152, mad ? 0.004 : 0.0075, 0.006], [0.03, -0.112 + (mad ? 0 : 0.007), 0.144, 0.004, 0.006]], 5, 2), '#5a2222'); H.join(m); if ((o.horns || o.mad) && !o.hood) for (const s of SIDES) H.add(cone(0.007, 0.026, 5), '#fff6e4', [s * 0.024, -0.12, 0.152], [3.14, 0, 0]); }
    if (o.hair) hairdo(H, o);
    if (o.beard) for (const [x, l, r] of (o.braids && fine < 0.5) ? [[0, 0.3, 0.075], [-0.06, 0.24, 0.06], [0.06, 0.24, 0.06]] : [[0, 0.3, 0.06], [-0.06, 0.24, 0.05], [0.06, 0.24, 0.05], [-0.11, 0.16, 0.04], [0.11, 0.16, 0.04]]) lock(H, [[x, -0.1, 0.12 - Math.abs(x) * 0.5, r], [x * 1.1, -0.14 - l * 0.5, 0.17 - Math.abs(x) * 0.5, r * 0.8], [x * 0.7, -0.14 - l, 0.15, 0.004]], Math.abs(x) === 0.06 ? dull(o.beard, 0.88) : o.beard);
    if (o.braids) for (const s of SIDES) { lock(H, [[s * 0.1, -0.1, 0.1, 0.05], [s * 0.15, -0.24, 0.15, 0.052], [s * 0.13, -0.38, 0.17, 0.034], [s * 0.12, -0.5, 0.15, 0.004]], dull(o.beard, 0.94), 0.8); lock(H, [[s * 0.02, -0.075, 0.15, 0.02], [s * 0.1, -0.1, 0.165, 0.028], [s * 0.19, -0.16, 0.13, 0.003]], o.beard, 0.7); if (fine > 0.5) H.add(ring(0.04, 0.013, 12), '#caa85a', [s * 0.132, -0.36, 0.168], [1.45, 0, 0]); }
    if (o.horns) for (const s of SIDES) H.add(loft([[s * 0.09, 0.19, 0.05, 0.038, 0.038], [s * 0.16, 0.28, 0.05, 0.034, 0.034], [s * 0.2, 0.38, 0.0, 0.022, 0.022], [s * 0.17, 0.48, -0.05, 0.004, 0.004]], 8, 3), o.horns).add(ring(0.036, 0.009, 12), trim, [s * 0.12, 0.225, 0.052], [1.2, 0, -s * 0.8]);
  }
  if (o.hood) {
    const c = new Clay(o.hood, 0.05).blob([0, 0.075, -0.045], [0.215, 0.235, 0.225]).limb([[0, 0.0, -0.05, 0.2], [0, -0.17, -0.05, 0.17], [0, -0.25, -0.03, 0.18]]).limb([[0, 0.24, -0.12, 0.09], [0, 0.27, -0.27, 0.03]]).blob([0, -0.27, 0.0], [0.24, 0.06, 0.18], { k: 0.06 });
    c.cut([0, -0.02, 0.19], [0.15, 0.21, 0.2], { k: 0.015 }).cut([0, -0.01, 0.03], [0.178, 0.215, 0.18], { k: 0.01, c: dull(o.hood, 0.45) }); H.form(c.geo(bulk(0.023), 1), KIND.cloth);
    if (!o.hair && skin !== BONE && !o.horns) for (const [x, y] of [[-0.09, 0.05], [-0.03, 0.03], [0.04, 0.045], [0.1, 0.06]]) lock(H, [[x * 0.8, 0.19, 0.1, 0.035], [x, 0.13, 0.17, 0.034], [x * 1.15, y, 0.165, 0.003]], '#d8d0e8');
  }
  if (o.helm) { // open-faced knight's helmet with a crest, fringe showing below
    const c = new Clay(o.helm, 0.02).blob([0, 0.085, -0.025], [0.198, 0.2, 0.208]).limb([[0, 0.0, -0.08, 0.17], [0, -0.13, -0.1, 0.13]], { k: 0.05 }); c.both(q => c.limb([[q * 0.17, 0.03, 0.03, 0.036], [q * 0.165, -0.1, 0.06, 0.032], [q * 0.12, -0.175, 0.09, 0.012]], { k: 0.02 }));
    c.cut([0, -0.1, 0.16], [0.148, 0.18, 0.21], { k: 0.01 }).cut([0, -0.02, 0.0], [0.166, 0.17, 0.166], { k: 0.01, c: dull(o.helm, 0.4) }).stain([0, 0.055, 0.17], [0.2, 0.014, 0.12], trim, { soft: 0.008 }); H.form(c.geo(bulk(0.019), 0.9), KIND.metal);
    if (o.braids || o.plain) { H.add(box(0.036, 0.13, 0.024), trim, [0, 0.045, 0.186], [-0.08, 0, 0]).add(ring(0.2, 0.017, 26), trim, [0, 0.1, -0.022], [1.5, 0, 0]); if (fine > 0.5) H.add(loft([[0, 0.12, 0.185, 0.022, 0.014], [0, 0.27, 0.09, 0.022, 0.016], [0, 0.29, -0.06, 0.02, 0.014], [0, 0.2, -0.2, 0.016, 0.01]], 6, 2), trim); if (fine > 0.5) for (const s of SIDES) H.add(ball(0.03, 1), trim, [s * 0.196, 0.06, 0]); }
    else for (const s of SIDES) H.add(loft([[s * 0.012, 0.1, 0.19, 0.022, 0.012], [s * 0.09, 0.2, 0.185, 0.02, 0.01], [s * 0.18, 0.32, 0.12, 0.003, 0.003]], 6, 2), trim).add(ball(0.026, 1), trim, [s * 0.185, 0.02, 0.0]);
    H.add(gem(0.032), o.plume || '#d8453c', [0, 0.115, 0.195]); const h = o.fringe || (hostile ? '#3a3440' : '#c98a3a'); if (skin !== BONE && (fine > 0.5 || !o.braids)) for (const [x, y] of [[-0.1, 0.01], [-0.045, 0.02], [0.02, 0.0], [0.085, 0.02]]) lock(H, [[x * 0.8, 0.09, 0.135, 0.03], [x, 0.06, 0.168, 0.028], [x * 1.12, y, 0.165, 0.003]], h);
  }
  if (o.plume) for (let i = 0; i < 7; i++) { const t = i / 6, z = 0.1 - t * 0.3, y = 0.27 - t * t * 0.12; lock(H, [[0, y, z, 0.034], [0, y + 0.12 - t * 0.05, z - 0.07, 0.042], [0, y + 0.13 - t * 0.2, z - 0.19 - t * 0.06, 0.004]], i % 2 ? dull(o.plume, 0.85) : o.plume, 0.8); }
  k.join(H, [0, hy, 0]);
}
// Hair: a cap over the skull and separate locks. style: 'long' (elves), 'spiky' or 'wild'.
function hairdo(k, o) {
  const c = o.hair, d = dull(c, 0.82), style = o.style || (o.ears ? 'long' : 'spiky'), h = new Kit(KIND.hair), cap3 = new Clay(c, 0.02).blob([0, 0.085, -0.03], [0.186, 0.182, 0.19]).cut([0, -0.045, 0.19], [0.2, 0.15, 0.165], { k: 0.012 }).cut([0, -0.16, 0.0], [0.3, 0.13, 0.3], { k: 0.03 });
  h.form(cap3.geo(bulk(0.02), 0.6), KIND.hair);
  for (const [x, y, r] of [[-0.125, -0.005, 0.034], [-0.075, 0.04, 0.036], [-0.015, 0.02, 0.04], [0.05, 0.045, 0.036], [0.11, 0.01, 0.036]]) lock(h, [[x * 0.45 + 0.02, 0.25, 0.05, r * 0.7], [x * 0.85, 0.17, 0.155, r], [x * 1.15, y, 0.172 - Math.abs(x) * 0.35, 0.003]], x === 0.05 || x === -0.075 ? d : c);
  for (const s of SIDES) lock(h, [[s * 0.15, 0.13, 0.05, 0.04], [s * 0.178, -0.02, 0.075, 0.036], [s * 0.168, style === 'long' ? -0.3 : -0.17, 0.09, 0.003]], c, 0.6);
  if (style === 'long') for (const [x, l, z] of [[0, 0.72, -0.2], [-0.09, 0.64, -0.17], [0.09, 0.64, -0.17], [-0.16, 0.5, -0.1], [0.16, 0.5, -0.1]]) lock(h, [[x * 0.8, 0.12, z * 0.8, 0.075], [x * 1.15, -0.12, z * 1.15, 0.085], [x * 1.3, -0.1 - l * 0.55, z * 1.35, 0.07], [x * 1.1, -0.1 - l, z * 1.2 - 0.06, 0.004]], Math.abs(x) === 0.09 ? d : c, 0.5);
  else for (const [x, y, z, u, v, w] of [[0, 0.24, 0.0, 0.05, 0.42, 0.03], [-0.08, 0.22, -0.02, -0.17, 0.38, -0.02], [0.09, 0.21, -0.03, 0.22, 0.34, -0.06], [0, 0.2, -0.12, -0.03, 0.34, -0.26], [-0.14, 0.12, -0.08, -0.29, 0.17, -0.16], [0.14, 0.11, -0.08, 0.3, 0.12, -0.17], [-0.06, 0.08, -0.18, -0.13, 0.08, -0.36], [0.07, 0.06, -0.18, 0.13, 0.03, -0.35], [0, -0.03, -0.16, 0, -0.16, -0.28], [-0.1, -0.02, -0.13, -0.18, -0.15, -0.2], [0.1, -0.02, -0.13, 0.18, -0.15, -0.2]]) { const m = o.mane || 1; lock(h, [[x, y, z, 0.068], [(x + u) / 2, (y + v) / 2 + 0.02, (z + w) / 2, 0.055], [x + (u - x) * m, y + (v - y) * m, z + (w - z) * m, 0.004]], x > 0.05 ? d : c, 0.8); }
  k.join(h);
}
function bareSkull(k, o, hy) { // a cartoon skull: big round cranium, big hollow eyes with a light inside
  const c = new Clay('#efe6cf', 0.03).blob([0, 0.075, -0.02], [0.175, 0.165, 0.172]).blob([0, -0.09, 0.05], [0.092, 0.07, 0.085], { k: 0.05 });
  c.both(q => c.cut([q * 0.07, 0.005, 0.16], [0.05, 0.056, 0.06], { k: 0.008, c: '#1b1120', rot: [0, 0, q * 0.25] })).cut([0, -0.055, 0.16], [0.013, 0.02, 0.04], { k: 0.005, c: '#1b1120' }).stain([0, -0.105, 0.13], [0.075, 0.005, 0.05], '#1b1120', { soft: 0.005 }); for (let i = -2; i <= 2; i++) c.stain([i * 0.026, -0.105, 0.13], [0.0035, 0.024, 0.05], '#1b1120', { soft: 0.004 });
  k.form(c.geo(bulk(0.0145), 0.6), KIND.bone, [0, hy, 0]); for (const q of SIDES) k.lit(ball(0.026, 1), o.eyes || '#ffcf5a', [q * 0.07, hy + 0.002, 0.122], [0, 0, 0], [1, 1.15, 0.7]);
}
// Returns { root, legs, arm }. Faces +Z, feet at y = 0, about 1.8 tall, with natural proportions.
function person(o) {
  if (o.jaw) return brute(o);
  const k = new Kit(), w = (o.wide || 1) * 0.94, d = 1 + (w - 1) * 0.8, skin = o.skin, cloth = o.cloth, trim = o.trim || '#caa85a', sleeve = o.sleeve || cloth, leather = '#4a3222', big = w > 1.3;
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
  const hk = new Kit(); if (!o.twin) { head(hk, o, 0); k.join(hk, [0, 1.75, 0.02], o.dome || (big ? 1.2 : 1.18)); }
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

/* ---------- ogres: big-jawed brutes with small angry eyes and huge tusks ---------- */
function ogreHead(o) {
  const k = new Kit(), skin = o.skin, red = tinge(skin, '#c2513c', 0.4), c = new Clay(skin, 0.05), mane = o.mane || '#3a2230';
  c.blob([0, 0.07, -0.03], [0.165, 0.15, 0.17]).blob([0, -0.09, 0.045], [0.185, 0.125, 0.15]).blob([0, -0.145, 0.115], [0.13, 0.065, 0.085]).both(s => c.limb([[s * 0.015, 0.066, 0.158, 0.024], [s * 0.075, 0.1, 0.15, 0.033], [s * 0.145, 0.115, 0.08, 0.024]], { k: 0.02 }));
  c.blob([0, -0.022, 0.185], [0.052, 0.036, 0.036], { k: 0.02, c: tinge(skin, red, 0.6) }).both(s => c.limb([[s * 0.15, 0.0, -0.02, 0.04], [s * 0.25, 0.04, -0.06, 0.034], [s * 0.355, 0.07, -0.1, 0.005]], { k: 0.02 }).cut([s * 0.245, 0.042, -0.025], [0.065, 0.02, 0.02], { k: 0.01, c: red, rot: [0, s * 0.4, s * 0.25] }).stain([s * 0.125, -0.06, 0.14], [0.035, 0.018, 0.05], red, { soft: 0.025, much: 0.8 }));
  c.limb([[-0.125, -0.115, 0.13, 0.017], [0, -0.13, 0.2, 0.022], [0.125, -0.115, 0.13, 0.017]], { k: 0.012 }).stain([0, -0.098, 0.18], [0.12, 0.009, 0.08], '#3a1420', { soft: 0.007 }); k.form(c.geo(bulk(0.0165), 0.8), KIND.skin);
  for (const s of SIDES) {
    eye(k, s, [0.075, 0.036, 0.143], 0.042, 0.042, 0.4, o.eyes || '#e8a020', 'angry'); k.add(loft([[s * 0.09, -0.125, 0.18, 0.026, 0.026], [s * 0.112, -0.05, 0.215, 0.022, 0.022], [s * 0.115, 0.045, 0.2, 0.003, 0.003]], 7, 3), '#fff2d6').add(cone(0.011, 0.034, 5), '#fff2d6', [s * 0.035, -0.09, 0.198]);
    k.add(loft([[s * 0.02, 0.092, 0.182, 0.012, 0.012], [s * 0.08, 0.128, 0.17, 0.018, 0.014], [s * 0.15, 0.158, 0.1, 0.004, 0.006]], 6, 2), mane);
    if (o.horns) k.add(loft([[s * 0.11, 0.15, 0.03, 0.05, 0.05], [s * 0.19, 0.235, 0.035, 0.042, 0.042], [s * 0.24, 0.35, 0.03, 0.026, 0.026], [s * 0.21, 0.45, 0.05, 0.004, 0.004]], 8, 3), '#efe0ba').add(ring(0.047, 0.012, 14), '#e8604c', [s * 0.15, 0.19, 0.033], [1.3, 0, -s * 0.75]); else k.add(ring(0.028, 0.008, 14), '#e9b949', [s * 0.31, 0.03, -0.085], [0, 0.9, 0]);
  }
  if (!o.bald) { const h = new Kit(KIND.hair); for (const [x, y, z, u, v, w] of [[0, 0.17, 0.07, 0, 0.36, 0.08], [0, 0.2, 0.0, 0.02, 0.42, -0.06], [0, 0.18, -0.08, -0.02, 0.4, -0.2], [0, 0.13, -0.15, 0.02, 0.27, -0.33], [0, 0.03, -0.18, 0, 0.06, -0.4], [0, -0.06, -0.17, 0, -0.18, -0.33]]) lock(h, [[x, y, z, 0.068], [(x + u) / 2, (y + v) / 2, (z + w) / 2, 0.06], [u, v, w, 0.004]], mane, 1.3); k.join(h); }
  if (o.beard) for (const [x, l, r] of [[0, 0.34, 0.07], [-0.08, 0.27, 0.06], [0.08, 0.27, 0.06], [-0.15, 0.18, 0.045], [0.15, 0.18, 0.045]]) lock(k, [[x, -0.16, 0.15 - Math.abs(x) * 0.5, r], [x * 1.1, -0.2 - l * 0.5, 0.2 - Math.abs(x) * 0.5, r * 0.8], [x * 0.7, -0.2 - l, 0.17, 0.004]], x ? dull(o.beard, 0.9) : o.beard);
  return k;
}
function brute(o) {
  const w = (o.wide || 1.5) / 1.5, skin = o.skin, dark = dull(skin, 0.62), pale = tinge(skin, '#d6c79a', 0.38), hide = o.cloth, leather = '#4a3323', k = new Kit(), c = new Clay(skin, 0.055), X = v => v * w;
  c.blob([0, 0.85, -0.02], [X(0.24), 0.15, 0.19]).blob([0, 1.03, 0.08], [X(0.285), 0.235, 0.24], { c: pale }).blob([0, 0.915, 0.12], [X(0.225), 0.115, 0.185], { k: 0.035, c: pale }).blob([0, 1.25, -0.03], [X(0.32), 0.25, 0.205]).blob([0, 1.4, -0.12], [X(0.25), 0.15, 0.14]);
  c.both(s => c.blob([X(s * 0.135), 1.305, 0.125], [X(0.145), 0.092, 0.085], { k: 0.03, rot: [0.15, s * 0.25, -s * 0.15] }).blob([X(s * 0.275), 1.16, -0.05], [0.075, 0.2, 0.11]).limb([[X(s * 0.08), 1.56, -0.02, 0.085], [X(s * 0.2), 1.49, -0.05, 0.095], [X(s * 0.35), 1.4, -0.03, 0.095]], { k: 0.05 }).limb([[X(s * 0.05), 1.42, 0.12, 0.022], [X(s * 0.3), 1.44, 0.07, 0.024]], { k: 0.03 }).blob([X(s * 0.2), 0.96, -0.02], [0.09, 0.075, 0.13], { k: 0.04 }).blob([X(s * 0.17), 1.36, -0.2], [0.1, 0.12, 0.05], { rot: [0, 0, s * 0.3] }));
  c.limb([[0, 1.42, -0.02, 0.13], [0, 1.52, 0.04, 0.118], [0, 1.6, 0.1, 0.1]]).cut([0, 1.0, 0.335], [0.022, 0.016, 0.03], { k: 0.02, c: dark });
  c.limb([[0, 1.5, -0.25, 0.006], [0, 1.3, -0.262, 0.012], [0, 1, -0.24, 0.012]], { cut: true, k: 0.05 });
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
  const heads = (o.twin ? SIDES : [0]).map(e => { const n = new Kit(); if (o.twin) n.form(new Clay(skin, 0.04).limb([[0, -0.36, -0.1, 0.12], [0, -0.2, -0.06, 0.115], [0, -0.05, -0.02, 0.1]]).geo(bulk(0.026)), KIND.skin); n.join(ogreHead({ ...o, horns: e >= 0 ? o.horns : null, mane: e < 0 ? '#a8432a' : o.mane }), [0, 0.03, 0], o.twin ? 1.15 : 1.3); const m = at(n.mesh(), e * X(0.18), o.twin ? 1.66 : 1.645, 0.15); m.rotation.set(0.05, e * 0.3, -e * 0.24); return m; });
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
  const p = person({ skin: '#d6a27c', cloth: '#4a4038', trim: '#e9b949', wide: 1.42, dome: 1.34, beard: '#b5562a', braids: true, iris: '#4a7f9a', boots: '#33261e', bracer: '#b8863a', ...o }), [body, left, arm, ...legs] = p.root.children;
  for (const m of [body, left, arm]) m.position.y -= 0.3; for (const l of legs) { l.position.y = 0.562; l.scale.set(1.06, 0.65, 1.06); } return p;
};
const rune = (k, c, p, s, ry = 0) => { const q = new Kit(); for (const x of SIDES) for (const y of SIDES) q.lit(box(0.42, 0.13, 0.05), c, [x * 0.16, y * 0.25, 0], [0, 0, -x * y * 1]); k.join(q.lit(box(0.13, 0.42, 0.05), c, [0, -0.72, 0]).lit(box(0.13, 0.42, 0.05), c, [0, 0.72, 0]), p, s, [0, ry, 0]); };
const maul = (w, L, c = '#6f7478', rune = '#ff8a2a') => k => { grip(k, -0.15, 0.28, 0.034); k.add(cyl(0.03, 0.035, L, 9), '#5c4030', [0, -0.46, L / 2 - 0.25], [1.571, 0, 0]).add(box(w, w * 2, w), iron(c), [0, -0.46, L - 0.3]); for (const s of SIDES) k.add(box(w * 1.14, w * 0.36, w * 1.14), '#caa85a', [0, -0.46 + s * w * 0.86, L - 0.3]).lit(box(0.012, w * 0.7, w * 0.16), rune, [s * w * 0.51, -0.46, L - 0.3]); };
const pick = k => { grip(k, -0.12, 0.2, 0.026); k.add(cyl(0.024, 0.03, 1.1, 8), '#5c4030', [0, -0.46, 0.35], [1.571, 0, 0]).add(box(0.09, 0.14, 0.1), '#54575f', [0, -0.46, 0.84]); for (const s of SIDES) k.add(loft([[0, -0.46 + s * 0.05, 0.84, 0.04, 0.035], [0, -0.46 + s * 0.25, 0.8, 0.032, 0.026], [0, -0.46 + s * 0.44, 0.68, 0.004, 0.004]], 6, 2), '#c9ced2'); };
// Alchemists hide behind a beaked mask with round glass eyes.
const mask = (p, o = {}) => {
  const k = new Kit(), c = o.color || '#5e4430'; k.add(loft([[0, 1.72, 0.13, 0.125, 0.12], [0, 1.69, 0.25, 0.08, 0.085], [0, 1.63, 0.4, 0.045, 0.05], [0, 1.54, 0.54, 0.006, 0.006]], 9, 2), c, [0, 0, 0]).add(ring(0.062, 0.012, 14), COPPER, [0, 1.655, 0.345], [0.4, 0, 0]);
  for (const s of SIDES) k.add(ring(0.058, 0.017, 16), COPPER, [s * 0.085, 1.755, 0.215], [0, s * 0.3, 0]).lit(cyl(0.054, 0.054, 0.02, 14), o.eyes || '#c8ff4a', [s * 0.085, 1.755, 0.213], [1.571, 0, -s * 0.3]);
  if (o.hat) k.add(cyl(0.37, 0.39, 0.03, 22), o.hat, [0, 1.935, -0.01], [-0.06, 0, 0]).add(lathe([[0.215, 0], [0.2, 0.16], [0.17, 0.3], [0.11, 0.33], [0, 0.335]], 16), o.hat, [0, 1.93, -0.02], [-0.08, 0, 0]).add(ring(0.215, 0.022, 22), COPPER, [0, 1.965, -0.02], [1.5, 0, 0]);
  p.root.add(k.mesh()); return p;
};
const flask = (k, [x, y, z], s, c, a = 0) => k.join(fine < 0.7 ? new Kit().lit(lathe([[0, 0], [0.13, 0.05], [0.115, 0.13], [0.045, 0.2]], 9), c).add(cyl(0.045, 0.045, 0.09, 6), '#cfe6dc', [0, 0.23, 0]).add(cyl(0.032, 0.03, 0.06, 5), '#8a6a48', [0, 0.3, 0]).add(cyl(0.134, 0.134, 0.02, 9), '#b8683a', [0, 0.06, 0]) : new Kit().lit(lathe([[0, 0], [0.1, 0.01], [0.13, 0.07], [0.11, 0.14], [0.05, 0.2], [0.04, 0.21]], 12), c).add(cyl(0.04, 0.045, 0.08, 9), '#cfe6dc', [0, 0.23, 0]).add(ring(0.045, 0.012, 10), '#b8683a', [0, 0.27, 0], [1.571, 0, 0]).add(cyl(0.032, 0.026, 0.06, 7), '#8a6a48', [0, 0.3, 0]).add(ring(0.128, 0.01, 14), '#b8683a', [0, 0.075, 0], [1.571, 0, 0]), [x, y, z], s, [a, 0, 0]);
const vialInHand = c => k => flask(k, [0, -0.6, 0.09], 0.95, c);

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
const flame3 = (k, x, y, z, s, [a, b, c]) => { for (const [u, v, h, w, q] of [[0, 0, 0.7, 0.2, a], [-0.13, 0.05, 0.48, 0.13, a], [0.14, -0.04, 0.42, 0.13, b], [0.02, 0.12, 0.4, 0.13, b], [0, 0.07, 0.34, 0.1, c]]) k.lit(loft([[0, -0.08, 0, 0.02, 0.02], [0, 0.06, 0, w, w], [0.03, h * 0.5, 0, w * 0.55, w * 0.55], [0, h, 0, 0.004, 0.004]], 6, 2), q, [x + u * s, y, z + v * s], [0, 0, 0], s); };
const skull = (k, p, s, a = 0, eyes = '#ff8a3a') => { const q = new Kit(), was = fine; fine *= 0.6; bareSkull(q, { eyes }, 0); fine = was; k.join(q, p, s, [0, a, 0]); }; // small ones need less detail
for (const c of ['#c6d0c4', '#aebcae', '#dae2d6', '#e2e9de', '#8fa394', '#c2ccc0', '#46584c']) kinds[c] = KIND.stone; for (const c of ['#3a4c40', '#2c4436', '#3a5a46', '#4c6656', '#3f5a4a', '#3f6a52', '#5a6a56', '#7d8f78', '#46584a']) kinds[c] = KIND.wood; for (const c of ['#eef4ea', '#cfe0cc', '#7fcf9a', '#16382a', '#5fa67c', '#2f7a58', '#e4ece0', '#e6efe2', '#12261c', '#2f6a4c']) kinds[c] = KIND.cloth; // greens that are not leaves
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
    const h = new Kit(); flame3(h, 0, 0, 0, 1.75, ['#ffe9c0', '#fff6e4', '#ffffff']); around(4, (x, z) => flame3(h, x * 0.36, -0.05, z * 0.36, 0.85, ['#ffdca0', '#fff2d8', '#ffffff']));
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
    const p = person({ skin: '#9fbf82', sleeve: '#9fbf82', cloth: '#5a6a4a', trim: '#b8683a', legs: '#7f9a66', boots: '#7f9a66', ears: true, mad: true, wide: 1.28, dome: 1.42, eyes: '#d8ff4a', bracer: '#b8683a', hold: q => q.join(claws, [0, 0.135, 0]) }); return [{ ...p, scale: 1.02 }, 0.42];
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
  const k = new Kit(KIND.fur), b = new Clay('#e8eee4', 0.04).blob([0, 0.06, 0.02], [0.125, 0.2, 0.14], { rot: [0.5, 0, 0] }).limb([[0, 0.2, 0.12, 0.092], [0, 0.33, 0.18, 0.08]]).blob([0, 0.38, 0.19], [0.105, 0.1, 0.105]).stain([0, 0.1, 0.17], [0.09, 0.17, 0.07], '#ffffff', { soft: 0.04 }).limb([[0, 0.355, 0.27, 0.036], [0, 0.345, 0.325, 0.025], [0, 0.305, 0.345, 0.004]], { k: 0.012, c: '#2a2622' }).stain([0, 0.36, 0.268], [0.035, 0.022, 0.016], '#d8b040', { soft: 0.01 });
  b.both(s => b.limb([[s * 0.03, 0.4, 0.27, 0.013], [s * 0.075, 0.395, 0.225, 0.013]], { k: 0.012 }).cut([s * 0.072, 0.373, 0.26], [0.018, 0.014, 0.018], { k: 0.008, c: '#120c08' }).limb([[s * 0.06, -0.06, 0.03, 0.055], [s * 0.07, -0.17, 0.04, 0.032]]).limb([[s * 0.07, -0.17, 0.04, 0.02], [s * 0.075, -0.28, 0.05, 0.016]], { c: '#d0a030' })); const g = b.geo(bulk(0.0165), 1.1); k.form(g, KIND.fur);
  k.form(hair(g, PLANT(1200), 0.02, ['#e8eee4', '#b8cbb8', '#f8fbf4'], ([x, y, z]) => y > -0.16 && !(z > 0.25 && y > 0.3) ? [x * 0.4, -1, -0.45, 0.06] : null), KIND.fur).form(hair(g, PLANT(260), 0.012, ['#ffffff', '#7fb492'], ([x, y, z]) => z > 0.12 && y < 0.24 && y > -0.08 && Math.abs(x) < 0.07 ? [x, -1, 0.1, 0.05] : null, 8), KIND.fur);
  const quill = (L, w, c, p, r) => k.add(loft([[0, 0, 0, w * 0.4, 0.005], [0, 0, -L * 0.4, w, 0.006], [0, 0, -L, w * 0.25, 0.002]], 6, 2), c, p, r);
  for (const s of SIDES) { for (let i = 0; i < 9; i++) quill(0.44 - i * 0.02, 0.034, i % 2 ? '#6fa884' : '#c4d6c2', [s * (0.125 + (i % 3) * 0.006), 0.17 - i * 0.021, 0.07 - i * 0.012], [-0.62 + i * 0.03, s * 0.06, s * 1.35]); for (let i = 0; i < 6; i++) quill(0.17, 0.03, i % 2 ? '#eef4ea' : '#d6e4d2', [s * 0.142, 0.2 - i * 0.03, 0.1 - i * 0.012], [-0.75, s * 0.08, s * 1.3]); eye(k, s, [0.052, 0.39, 0.262], 0.03, 0.034, 0.6, '#2fd070'); for (let i = -1; i <= 1; i++) k.add(cap(0.011, 0.05, 5), '#d0a030', [s * 0.075 + i * 0.02, -0.29, 0.08], [1.45, 0, 0]).add(cone(0.007, 0.036, 5), '#1a1410', [s * 0.075 + i * 0.022, -0.3, 0.12], [2.2, 0, 0]); }
  for (let i = -2; i <= 2; i++) quill(0.36, 0.036, i % 2 ? '#c4d6c2' : '#eef4ea', [i * 0.022, -0.05 - Math.abs(i) * 0.004, -0.12], [-0.55, -i * 0.1, 0]);
  return k;
}
// Arrow (or heavy crossbow bolt) in flight, pointing along +Z.
export const makeArrow = heavy => { const L = heavy ? 0.62 : 0.9, w = heavy ? 0.03 : 0.017, k = new Kit().add(cyl(w, w, L, 6), '#7a5638', [0, 0, 0], [1.571, 0, 0]).add(cone(w * 2.6, 0.17, 4), '#cdd3d8', [0, 0, L / 2 + 0.07], [1.571, 0, 0], [1, 1, 0.5]); for (let i = 0; i < 3; i++) k.add(box(0.008, 0.09, 0.2), heavy ? '#b0452f' : '#e8e2d0', [Math.sin(i * 2.094) * 0.045, Math.cos(i * 2.094) * 0.045, -L / 2 + 0.1], [0, 0, -i * 2.094]); return k.mesh().children[0].geometry; };
export const makeFlask = () => { const k = new Kit(); k.add(lathe([[0, -0.2], [0.13, -0.18], [0.18, -0.08], [0.15, 0.04], [0.06, 0.12], [0.05, 0.22]], 12), '#a8d43a').add(ring(0.06, 0.018, 10), COPPER, [0, 0.21, 0], [1.571, 0, 0]).add(cyl(0.045, 0.035, 0.08, 7), '#8a6a48', [0, 0.26, 0]).add(ring(0.178, 0.016, 14), COPPER, [0, -0.07, 0], [1.571, 0, 0]); return k.mesh().children[0].geometry; };
// The hawk in flight, used as a projectile.
export const makeHawkShot = () => { const k = new Kit(KIND.fur), b = new Clay('#e8eee4', 0.04).blob([0, 0, 0], [0.105, 0.1, 0.24]).limb([[0, 0.02, 0.18, 0.08], [0, 0.04, 0.3, 0.07]]).limb([[0, 0.04, 0.36, 0.034], [0, 0.03, 0.42, 0.022], [0, 0.0, 0.44, 0.008]], { k: 0.012, c: '#c79a35' }).stain([0, -0.1, 0.05], [0.09, 0.07, 0.2], '#ffffff', { soft: 0.04 }); k.form(b.geo(bulk(0.024), 1.1), KIND.fur); const q = (L, w, c, p, r) => k.add(loft([[0, 0, 0, w * 0.4, 0.005], [0, 0, -L * 0.4, w, 0.006], [0, 0, -L, w * 0.25, 0.002]], 5, 1), c, p, r); for (let i = -2; i <= 2; i++) q(0.34, 0.036, i % 2 ? '#b8cbb8' : '#eef4ea', [i * 0.02, 0, -0.18], [0, -i * 0.14, 0]); for (const s of SIDES) { k.add(cap(0.028, 0.5, 6), '#c4d6c2', [s * 0.33, 0.09, 0.08], [0, 0, s * -1.35]); for (let i = 0; i < 11; i++) q(0.3 + Math.sin(i * 0.3) * 0.1, 0.038, i % 2 ? '#6fa884' : '#d6e4d2', [s * (0.08 + i * 0.05), 0.04 + i * 0.011, 0.1], [0, -s * (i / 10) ** 2 * 0.9, 0]); } return k.mesh().children[0].geometry; };
const tower = (type, clan, near) => prime(`${clan}/${type}`, near, () => {
  const k = new Kit(); BASE[clan](k); const [h, y] = TOWER[type](k); fuse(h.root, h.arm ? [h.arm] : []);
  const head = group(h.root); head.position.y = y; if (h.scale) head.scale.setScalar(h.scale); return inked({ root: group(k.mesh(solidMat, 0.7), head), head, h, y });
});
export function makeTower(type, clan, near = true) { // copies share their shapes, so never dispose of them one by one
  const { root: src, h, y } = tower(type, clan, near), root = src.clone(), head = root.children[1], who = head.children[0], arm = h.arm && who.children[h.root.children.indexOf(h.arm)];
  root.userData = { head, arm, spin: h.spin, bob: h.bob, still: h.still, y, muzzle: y + (h.arm ? 1 : 0.4) }; return root;
}
// What a tower gains with each level: corner posts with lamps and banners, then a carved plinth, finials and a floating crown.
const POST = { elf: ['#3f5a4a', '#e6efe2'], human: ['#5c5963', '#caa85a'], ogre: ['#5e4634', '#d9d0bb'], veil: ['#352c40', '#6b6474'], mage: ['#415654', '#b8683a'], dwarf: ['#645f5a', '#caa85a'] };
export const makeCrest = (tier, color, path, clan) => { const o = prime(`crest/${tier}/${path}/${clan}`, false, () => inked({ root: crest(tier, color, path, clan) })).root.clone(); o.traverse(m => { m.userData = { crest: true }; }); return o; };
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
  const k = new Kit(KIND.fur), L = (o.long || 1) * 0.94, h = o.leg || 0.5, y = h + 0.22, c = o.fur, chest = o.chest || c, f = o.bulk || 1, slim = o.antler || o.horse, hy = y + (o.neck || 0.16) + 0.04, hz = 0.6 * L + (o.neck ? 0.08 : 0.06), [m, mw] = o.muzzle || [1, 1], coat = o.coat ?? 0.085, dark = dull(c, 0.72), pale = tinge(chest, '#ffffff', 0.3), b = new Clay(c, 0.06);
  b.blob([0, y + 0.03, 0.2 * L], [0.195 * f, 0.25 * f, 0.31 * L]).limb([[0, y + 0.05, 0.1 * L, 0.175 * f], [0, y + 0.06, -0.4 * L, 0.155 * f]]).both(s => b.blob([s * 0.1 * f, y, -0.4 * L], [0.095, 0.185, 0.165]).blob([s * 0.12 * f, y, 0.28 * L], [0.08, 0.2, 0.13], { k: 0.05 }));
  if (o.hump) b.blob([0, y + 0.18, 0.2 * L], [0.15, 0.16 * o.hump, 0.28]); b.stain([0, y - 0.22, 0], [0.2, 0.13, 0.7 * L], pale, { soft: 0.02 }).limb([[0, y + 0.08, 0.36 * L, slim ? 0.14 : 0.19], [0, (y + hy) / 2 + 0.04, 0.5 * L, slim ? 0.105 : 0.16], [0, hy, hz - 0.06, slim ? 0.09 : 0.13]]);
  if (!slim) b.stain([0, y + 0.02, 0.56 * L], [0.15, 0.2, 0.2], pale, { soft: 0.015 });
  { const T = o.tail || 0.6, W = (o.tailW || 0.07) * 0.75, z = -0.54 * L, t = o.tailC || c, puff = W > 0.06 && T > 0.3; b.limb([[0, y + 0.1, z, W], [0, y + 0.12, z - T * 0.3, W * (puff ? 1.5 : 1)], [0, y + 0.2, z - T * 0.62, W * (puff ? 1.45 : 0.8)], [0, y + 0.34, z - T * 0.92, 0.006]], { c: t, k: 0.03 }); if (puff) b.stain([0, y + 0.34, z - T * 0.92], [0.12, 0.15, 0.12], pale, { soft: 0.015 }); }
  const g = b.geo(bulk(0.0225), 0.7); k.form(g, KIND.fur);
  if (coat > 0.04) k.form(hair(g, PLANT(2600), 0.0125, [c, dark], ([x, q, z], n) => z > hz - 0.1 || q < y - 0.08 || z < -0.55 * L ? null : [n[0] * 0.5, n[1] * 0.4 - 0.1, -1, coat * (z > 0.15 * L ? 1.5 : 1)]), KIND.fur);
  if (!slim && coat > 0.04) for (const [x, q, l] of [[0, 0.12, 0.17], [-0.07, 0.06, 0.15], [0.07, 0.06, 0.15], [0, -0.02, 0.14]]) lock(k, [[x, y + q, 0.5 * L, 0.055], [x * 1.1, y + q - l * 0.5, 0.5 * L + 0.07, 0.045], [x * 0.8, y + q - l, 0.5 * L + 0.05, 0.003]], pale); // chest ruff
  // the head is half as large again as in nature, with a short muzzle
  const H = o.horse ? 1.2 : slim ? 1.35 : 1.5, q = new Kit(KIND.fur), d = new Clay(c, 0.035), ear = Math.min(o.ear || 0.2, 0.26), side = o.tusk || o.antler || o.horse;
  d.blob([0, 0.045, -0.01], [0.112, 0.105, 0.115]).both(s => d.blob([s * 0.062, -0.02, 0.02], [0.05, 0.052, 0.07]));
  const nose = o.horse ? 0.27 : 0.115 + 0.075 * m, drop = o.horse ? -0.15 : -0.028;
  if (o.horse) d.limb([[0, 0.01, 0.04, 0.085], [0, -0.09, 0.17, 0.062], [0, -0.15, 0.25, 0.062]], { k: 0.04 }).stain([0, -0.17, 0.3], [0.1, 0.075, 0.08], o.snout, { soft: 0.02 }).stain([0, -0.02, 0.17], [0.022, 0.14, 0.12], '#fff4e2', { soft: 0.01 });
  else d.limb([[0, -0.02, 0.07, 0.06 * mw], [0, -0.034, nose, 0.041 * mw]], { k: 0.035, c: o.snout && !o.tusk ? tinge(pale, o.snout, 0.25) : pale }).stain([0, -0.052, nose + 0.01], [0.06 * mw, 0.004, 0.06], '#2a1418', { soft: 0.004 });
  if (o.tusk) d.blob([0, -0.03, nose + 0.035], [0.058 * mw, 0.048 * mw, 0.02], { k: 0.01, c: o.snout || '#c98f86' }).both(s => d.stain([s * 0.021, -0.03, nose + 0.055], [0.009, 0.014, 0.014], '#2a1418', { soft: 0.004 })); else if (!o.horse) d.blob([0, -0.012, nose + 0.034 * mw], [0.021 * mw, 0.016 * mw, 0.014], { k: 0.006, c: '#1c1216' }); else d.both(s => d.stain([s * 0.032, -0.135, 0.305], 0.013, '#2a1418', { soft: 0.005 }));
  if (coat > 0.04 && !slim) d.both(s => d.limb([[s * 0.08, 0.0, -0.01, 0.045], [s * 0.15, -0.05, -0.045, 0.004]], { k: 0.02, c: pale }).limb([[s * 0.08, 0.045, -0.02, 0.04], [s * 0.155, 0.02, -0.07, 0.004]], { k: 0.02 })); // cheek tufts
  q.form(d.geo(bulk(0.0145) / H * 1.15, 0.7), KIND.fur);
  for (const s of SIDES) {
    const r = side ? -s * 1.05 : -s * 0.24, E = new Kit(KIND.fur); E.add(loft([[0, 0, 0, 0.035 + ear * 0.06, 0.02], [s * 0.01, ear * 0.42, 0, 0.034 + ear * 0.08, 0.017], [s * 0.012, ear * 0.95, -0.02, 0.003, 0.003]], 7, 3), c).add(loft([[0, 0.02, 0.012, 0.018 + ear * 0.05, 0.012], [s * 0.008, ear * 0.4, 0.012, 0.018 + ear * 0.06, 0.01], [s * 0.01, ear * 0.76, -0.002, 0.002, 0.002]], 6, 2), tinge(c, '#ff9a90', 0.6)); q.join(E, [s * 0.066, side ? 0.09 : 0.115, -0.035], 1, [-0.12, 0, r]);
    eye(q, s, o.horse ? [0.082, 0.04, 0.07] : [0.066, 0.036, 0.083], 0.031, 0.038, o.horse ? 1.05 : 0.62, o.eye || '#e8a020', o.dove ? 'calm' : 'angry');
    if (o.tusk) q.add(loft([[s * 0.05 * mw, -0.07, nose - 0.02, 0.016, 0.016], [s * 0.09 * mw, -0.045, nose + 0.025, 0.014, 0.014], [s * 0.098 * mw, 0.03, nose + 0.03, 0.002, 0.002]], 6, 3), '#fff2d6'); else if (!slim && !o.blunt) q.add(cone(0.008, 0.032, 5), '#fff6e4', [s * 0.027 * mw, -0.074, nose - 0.005], [3.14, 0, 0]);
    if (o.antler) antler(q, s, 0.1, -0.03, o.antler, 0.78);
  }
  if (o.mane) { const M = new Kit(KIND.hair); if (o.horse) for (let i = 0; i < 6; i++) { const t = i / 5; lock(M, [[0, 0.15 - t * 0.38, -0.03 - t * 0.12, 0.05], [0.06, 0.12 - t * 0.38, -0.13 - t * 0.1, 0.05], [0.07, -0.06 - t * 0.36, -0.17 - t * 0.08, 0.004]], i % 2 ? dull(o.mane, 0.85) : o.mane, 0.9); } else for (const [x, u, z, w] of [[0, 0.12, 0.03, 0.03], [-0.03, 0.14, -0.02, 0.04], [0.03, 0.13, -0.05, 0.04]]) lock(M, [[x, u, z, w], [x * 1.4, u + 0.055, z - 0.05, w * 0.9], [x * 2, u + 0.06, z - 0.15, 0.003]], x > 0 ? dull(o.mane, 0.85) : o.mane, 0.8); q.join(M);
    if (!o.horse) for (let i = 0; i < 6; i++) { const t = i / 5, z = hz - 0.16 - t * (o.hump ? 0.85 : 0.5) * L, Y = y + 0.24 * f + (1 - t) * (hy - y) * 0.45 + (o.hump ? 0.1 * Math.sin(t * 2.6) : 0); lock(k, [[0, Y - 0.05, z, 0.055], [0, Y + 0.045, z - 0.06, 0.05], [0, Y + 0.085, z - 0.17, 0.003]], i % 2 ? dull(o.mane, 0.85) : o.mane, 1); } }
  k.join(q, [0, hy, hz], H);
  const lc = o.legC || c, legs = [[-1, 1], [1, -1], [1, 1], [-1, -1]].map(([s, e]) => {
    const n = new Kit(KIND.fur), t = (slim ? 0.95 : 1.12) * Math.min(1.1, 0.8 + h * 0.4) * (o.stout || 1), p = new Clay(lc, 0.03), foot = o.hoof || (o.dove ? lc : tinge(lc, chest, 0.7));
    if (e > 0) p.limb([[0, 0.04, 0, 0.085 * t], [0, -h * 0.42, -0.012, 0.056 * t], [0, -h * 0.94, 0.004, 0.038 * t], [0, -h - 0.04, 0.008, 0.042 * t]]); else p.limb([[0, 0.04, 0.01, 0.105 * t], [0, -h * 0.34, 0.045, 0.07 * t], [0, -h * 0.62, -0.05, 0.043 * t], [0, -h * 0.94, -0.01, 0.038 * t], [0, -h - 0.04, 0, 0.042 * t]]);
    p.blob([0, -h - 0.052, o.hoof ? 0.014 : 0.03], [0.05 * t, 0.042, o.hoof ? 0.055 : 0.078], { k: 0.02, c: foot }).stain([0, -h - 0.07, 0], [0.2, h * (o.hoof ? 0.12 : 0.3), 0.2], foot, { soft: 0.012 }); if (!o.hoof) for (const x of [-0.018, 0.018]) p.stain([x * t, -h - 0.05, 0.1], [0.0035, 0.024, 0.03], dull(foot, 0.4), { soft: 0.004 });
    n.form(p.geo(bulk(0.0205), 0.7), KIND.fur); return at(n.mesh(), s * 0.125 * f, h + 0.12, e * 0.33 * L);
  });
  return { root: group(k.mesh(), ...legs), legs };
}
function antler(k, s, y, z, col, m) {
  const P = (x, q, d, r) => [s * x * m, y + q * m, z + d * m, r * m * 1.25, r * m * 1.25]; for (const pts of [[P(0.06, 0, 0, 0.032), P(0.15, 0.14, -0.05, 0.028), P(0.3, 0.32, -0.09, 0.023), P(0.35, 0.52, -0.05, 0.017), P(0.29, 0.7, 0.02, 0.003)], [P(0.1, 0.07, -0.02, 0.022), P(0.13, 0.13, 0.1, 0.019), P(0.12, 0.27, 0.17, 0.003)], [P(0.24, 0.25, -0.08, 0.022), P(0.3, 0.32, 0.06, 0.018), P(0.29, 0.46, 0.12, 0.003)], [P(0.32, 0.38, -0.09, 0.02), P(0.45, 0.5, -0.12, 0.016), P(0.5, 0.66, -0.1, 0.003)]]) k.add(loft(pts, 6, 2), col);
}
function flyer(o) {
  const k = new Kit(KIND.fur), b = new Clay(o.fur, 0.05), bird = o.beak, pale = tinge(o.wing, '#ffffff', 0.35); b.blob([0, 0, 0.02], [0.15, 0.15, 0.25]).blob([0, -0.02, 0.13], [0.135, 0.135, 0.13]).limb([[0, 0.05, 0.2, 0.11], [0, 0.11, 0.32, 0.1]]).blob([0, 0.15, 0.36], [0.145, 0.138, 0.14]).stain([0, -0.08, 0.18], [0.12, 0.13, 0.17], pale, { soft: 0.015 });
  if (o.bald) b.stain([0, 0.17, 0.4], [0.16, 0.12, 0.13], o.bald, { soft: 0.015 });
  if (bird) b.limb([[0, 0.125, 0.48, 0.05], [0, 0.12, 0.56, 0.036], [0, 0.085, 0.62, 0.016], [0, 0.055, 0.625, 0.004]], { k: 0.01, c: o.bill || '#e8a030' }); else b.blob([0, 0.115, 0.485], [0.05, 0.036, 0.03], { k: 0.02, c: pale }).blob([0, 0.135, 0.515], [0.019, 0.014, 0.012], { k: 0.005, c: '#2a1420' }).stain([0, 0.095, 0.51], [0.04, 0.0045, 0.04], '#2a1420', { soft: 0.004 });
  const g = b.geo(bulk(0.0185), 0.7); k.form(g, KIND.fur).form(hair(g, PLANT(1300), 0.012, [o.fur, dull(o.fur, 0.75)], ([x, y, z], n) => z < 0.24 && y < 0.16 && y > -0.1 ? [n[0] * 0.4, n[1] * 0.4, -1, 0.07] : null), KIND.fur);
  for (const s of SIDES) {
    eye(k, s, [0.083, 0.17, 0.462], 0.042, 0.05, 0.62, o.eye || '#e8503c', o.calm ? 'calm' : 'angry'); k.add(cap(0.014, 0.07, 6), bird ? '#e8a030' : o.fur, [s * 0.06, -0.15, -0.06], [0.9, 0, 0]); for (let i = -1; i <= 1; i++) k.add(cone(0.011, 0.055, 5), bird ? '#e8a030' : '#2a1c22', [s * 0.06 + i * 0.022, -0.185, -0.01], [2.1, 0, i * 0.35]);
    if (bird) { if (!o.bald) lock(k, [[s * 0.03, 0.26, 0.36, 0.036], [s * 0.05, 0.33, 0.28, 0.032], [s * 0.05, 0.35, 0.16, 0.003]], dull(o.fur, 0.8), 0.8); } else if (!o.moth) k.add(loft([[s * 0.075, 0.24, 0.35, 0.05, 0.022], [s * 0.115, 0.36, 0.34, 0.062, 0.02], [s * 0.16, 0.5, 0.31, 0.003, 0.003]], 7, 3), o.fur).add(loft([[s * 0.08, 0.26, 0.366, 0.028, 0.014], [s * 0.114, 0.35, 0.36, 0.036, 0.012], [s * 0.145, 0.44, 0.335, 0.002, 0.002]], 6, 2), '#e08a98').add(cone(0.009, 0.036, 5), '#fff6e4', [s * 0.024, 0.075, 0.51], [3.14, 0, 0]);
  }
  if (o.bald) around(9, (x, z) => lock(k, [[x * 0.1, 0.06 + z * 0.03, 0.27, 0.04], [x * 0.17, 0.07 + z * 0.08, 0.26, 0.036], [x * 0.2, 0.04 + z * 0.1, 0.16, 0.003]], '#efe6d6', 0.8));
  const quill = (w, L, wide, c, p, r) => w.add(loft([[0, 0, 0, wide * 0.4, 0.005], [0, -0.003, -L * 0.35, wide, 0.006], [0, -0.01, -L * 0.82, wide * 0.85, 0.004], [0, -0.014, -L, wide * 0.2, 0.002]], fine < 0.7 ? 4 : 6, fine < 0.7 ? 1 : 2), c, p, r);
  if (bird) for (let i = -2; i <= 2; i++) quill(k, 0.42 - Math.abs(i) * 0.04, 0.06, i % 2 ? o.fur : dull(o.fur, 0.7), [i * 0.03, 0.01 - Math.abs(i) * 0.004, -0.18], [0.1, -i * 0.2, 0]);
  const wings = SIDES.map(s => {
    const w = new Kit(KIND.fur), a = new Clay(o.fur, 0.025).limb([[0, 0, 0.1, 0.05], [s * 0.26, 0.05, 0.2, 0.038], [s * 0.56, 0.03, 0.17, 0.027], [s * 0.94, 0, 0.1, 0.01]]); w.form(a.geo(bulk(0.02)), KIND.fur);
    if (bird) { for (let i = 0; i < 9; i++) { const q = i / 8, x = 0.08 + q * 0.86, d = 0.36 + Math.sin(q * 3.06) * 0.2; quill(w, d, 0.082 - q * 0.02, i % 3 ? dull(o.fur, 0.8) : o.fur, [s * x, -0.004 * (i % 3) + 0.03 * Math.sin(q * 3), 0.17 - q * 0.08], [0, -s * q * q * 1.05, 0]); } for (const [n, L, z, c] of [[7, 0.23, 0.18, o.wing], [6, 0.12, 0.2, tinge(o.wing, '#ffffff', 0.25)]]) for (let i = 0; i < n; i++) { const q = i / n; quill(w, L, 0.075, i % 2 ? c : dull(c, 0.88), [s * (0.05 + q * 0.82), 0.022 + 0.03 * Math.sin(q * 3) + (L < 0.15 ? 0.012 : 0), z - q * 0.08], [0.06, -s * q * 0.7, 0]); } }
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
  b.rough = (x, y, z) => noise(x * 26, y * 26, z * 26) * 0.003; const g = b.geo(bulk(0.0215), 1.15); k.form(g, KIND.shell); if (!sting) k.form(hair(g, PLANT(900), 0.009, [o.shell, dark], ([x, y, z], n) => z < 0.3 ? [n[0], n[1] * 0.8, n[2] - 0.7, 0.085] : null), KIND.fur);
  for (const s of SIDES) for (const [e, y, z, r] of sting ? [[0.13, 0.56, 0.4, 0.016]] : [[0.05, 0.585, 0.335, 0.017], [0.115, 0.55, 0.3, 0.014]]) if (e > 0.1 || y > 0.56 && !sting) k.lit(ball(r * 1.1, 1), o.eye, [s * e, y + 0.01, z]); for (const s of SIDES) eye(k, s, sting ? [0.066, 0.53, 0.455] : [0.062, 0.51, 0.385], 0.055, 0.06, 0.45, o.eye, 'angry');
  if (sting) {
    const t = new Clay(o.shell, 0.012), Q = i => [0, 0.5 + Math.sin(i * 0.26) * 0.86, -0.66 - Math.sin(i * 0.5) * 0.3 + i * 0.055]; for (let i = 0; i < 6; i++) { const [, y, z] = Q(i), [, y2, z2] = Q(i + 0.75); t.limb([[0, y, z, 0.092 - i * 0.006], [0, y2, z2, 0.105 - i * 0.007]], { c: i % 2 ? s2 : o.shell }); } const [, ty, tz] = Q(6.3);
    t.blob([0, ty, tz + 0.05], [0.088, 0.09, 0.11], { c: '#6a5230' }).limb([[0, ty + 0.02, tz + 0.12, 0.05], [0, ty + 0.01, tz + 0.23, 0.032], [0, ty - 0.09, tz + 0.31, 0.014]], { k: 0.02, c: '#2a1a10' }); k.form(t.geo(bulk(0.021), 1.1), KIND.shell).lit(ball(0.02, 1), '#c4ff5e', [0, ty - 0.085, tz + 0.305]);
    const p = new Clay(o.shell, 0.018); p.both(s => p.limb([[s * 0.17, 0.42, 0.38, 0.05], [s * 0.38, 0.45, 0.5, 0.055], [s * 0.4, 0.42, 0.68, 0.058]], { c: s2 }).blob([s * 0.38, 0.42, 0.84], [0.12, 0.085, 0.14]).limb([[s * 0.46, 0.42, 0.93, 0.05], [s * 0.49, 0.42, 1.09, 0.036], [s * 0.4, 0.42, 1.24, 0.014]], { k: 0.02 }).limb([[s * 0.3, 0.42, 0.93, 0.042], [s * 0.25, 0.42, 1.08, 0.03], [s * 0.33, 0.42, 1.22, 0.013]], { k: 0.012, c: s2 })); p.rough = b.rough; k.form(p.geo(bulk(0.021), 1.1), KIND.shell);
  }
  const lc = o.legC || s2, legs = []; for (const s of SIDES) for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.5, m = new Kit(KIND.shell), c = new Clay(lc, 0.01).limb([[0, 0, 0, 0.036], [s * 0.2, 0.17, 0, 0.042], [s * 0.4, 0.265, 0, 0.026]]).limb([[s * 0.42, 0.27, 0, 0.031], [s * 0.52, 0.17, 0, 0.026], [s * 0.565, -0.02, 0, 0.02]], { c: tinge(lc, dark, 0.4) }).limb([[s * 0.567, -0.02, 0, 0.021], [s * 0.6, -0.2, 0, 0.02], [s * 0.625, -0.345, 0, 0.017]], { c: dark }), w = c.geo(bulk(0.0165)); m.form(w, KIND.shell);
    legs.push(at(m.mesh(), s * 0.15, 0.36, 0.05 - (i - 1) * 0.14)); legs.at(-1).rotation.y = s * a;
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
  const h = new Kit(KIND.scale), c = new Clay(o.a, 0.045); c.limb([[0, 0.25, -0.1, 0.215], [0, 0.42, 0.08, 0.17], [0, 0.6, 0.13, 0.14], [0, 0.72, 0.22, 0.13]]).blob([0, 0.78, 0.33], [0.185, 0.135, 0.19]).limb([[0, 0.765, 0.42, 0.11], [0, 0.735, 0.58, 0.075]]).limb([[0, 0.625, 0.3, 0.075], [0, 0.6, 0.57, 0.042]], { k: 0.018, c: tinge(o.a, belly, 0.6) }).cut([0, 0.665, 0.56], [0.13, 0.026, 0.22], { k: 0.012, c: '#5a2026' });
  c.both(s => c.limb([[s * 0.055, 0.85, 0.5, 0.022], [s * 0.115, 0.855, 0.4, 0.03], [s * 0.13, 0.82, 0.28, 0.026]], { k: 0.02 }).cut([s * 0.125, 0.8, 0.475], [0.03, 0.024, 0.034], { k: 0.012, c: '#1a120c' }).cut([s * 0.03, 0.765, 0.685], 0.01, { k: 0.005, c: '#1a120c' }).blob([s * 0.11, 0.7, 0.25], [0.07, 0.08, 0.1])).stain([0, 0.89, 0.35], [0.07, 0.08, 0.16], dark, { soft: 0.03 }).stain([0, 0.4, 0.3], [0.13, 0.3, 0.13], belly, { soft: 0.04 });
  if (!o.fin) c.blob([0, 0.5, 0.1], [0.32, 0.24, 0.07], { k: 0.07 }).both(s => c.stain([s * 0.19, 0.52, 0.02], [0.05, 0.07, 0.12], dark, { soft: 0.02 })); c.rough = (x, y, z) => noise(x * 30, y * 30, z * 30) * 0.002; h.form(c.geo(bulk(0.0195), 1.1), KIND.scale);
  for (const s of SIDES) { eye(h, s, [0.108, 0.815, 0.478], 0.055, 0.058, 0.62, o.crown ? '#30c8b0' : '#f0b020', 'angry'); h.form(new Clay('#e6dcc0', 0.004).limb([[s * 0.045, 0.7, 0.62, 0.013], [s * 0.046, 0.63, 0.645, 0.009], [s * 0.043, 0.575, 0.625, 0.002]]).geo(bulk(0.0105)), KIND.bone).add(cap(0.006, 0.16, 5), '#8a2030', [s * 0.012, 0.63, 0.72], [1.45, 0, -s * 0.12]); if (o.fin) { h.form(new Clay(o.fin, 0.02).limb([[s * 0.15, 0.74, 0.22, 0.036], [s * 0.3, 0.84, 0.08, 0.026], [s * 0.42, 0.98, -0.1, 0.004]]).limb([[s * 0.15, 0.7, 0.2, 0.03], [s * 0.32, 0.7, 0.04, 0.02], [s * 0.45, 0.72, -0.12, 0.004]]).blob([s * 0.27, 0.76, 0.1], [0.12, 0.09, 0.02], { rot: [0, s * 0.8, 0] }).geo(bulk(0.02)), KIND.leaf).form(new Clay('#cfc3a0', 0.008).limb([[s * 0.075, 0.85, 0.27, 0.028], [s * 0.11, 0.96, 0.16, 0.021], [s * 0.12, 1.02, 0.0, 0.003]]).geo(bulk(0.016)), KIND.bone); } }
  if (o.crown) { h.lit(gem(0.055), o.crown, [0, 0.885, 0.44], [0, 0, 0], [0.8, 1.5, 0.8]); for (const s of SIDES) antler(h, s, 0.86, 0.24, '#d8e4d0', 0.8); around(7, (x, z) => h.form(new Clay(o.fin, 0.01).limb([[x * 0.16, 0.46, 0.08 + z * 0.14, 0.035], [x * 0.3, 0.4, 0.08 + z * 0.26, 0.02], [x * 0.42, 0.46, 0.08 + z * 0.36, 0.003]]).geo(bulk(0.022)), KIND.leaf)); }
  segs[0].add(h.mesh());
  return { root: group(...segs), segs };
}
function spectre(o) {
  const k = new Kit(), stagLord = !!o.antler, b = new Clay(o.robe, 0.06), dark = dull(o.robe, 0.5); // a torn shroud with something long dead inside
  b.limb([...(stagLord ? [[0, 0.3, -0.08, 0.2]] : [[0, 0.16, -0.62, 0.012], [0, 0.16, -0.4, 0.07], [0, 0.28, -0.18, 0.15]]), [0, 0.6, -0.03, 0.19], [0, 0.9, 0, 0.175], [0, 1.08, -0.01, 0.17]]).both(s => b.limb([[s * 0.1, 1.12, -0.02, 0.1], [s * 0.25, 1.05, 0.02, 0.085], [s * 0.31, 0.86, 0.18, 0.07], [s * 0.3, 0.84, 0.32, 0.085]])).blob([0, 1.31, -0.02], [0.23, 0.26, 0.23]).limb([[0, 1.46, -0.06, 0.09], [0, 1.52, -0.2, 0.03]]).cut([0, 1.27, 0.19], [0.15, 0.165, 0.16], { k: 0.025, c: '#1a1428' }).both(s => b.cut([s * 0.3, 0.83, 0.42], [0.055, 0.055, 0.08], { k: 0.02, c: '#0c0a12' }));
  b.stain([0, 0.15, 0], [0.5, 0.35, 0.5], dark, { soft: 0.3 }); b.rough = (x, y, z) => Math.sin(Math.atan2(x, z + 0.05) * 11 + noise(x * 5, y * 4, z * 5) * 3) * 0.011 * Math.min(1, Math.max(0, 1.15 - y)) + Math.sin(y * 30 + x * 20) * 0.003; const g = b.geo(bulk(0.03), 1.2); k.form(g, KIND.cloth);
  if (stagLord) k.form(hair(g, PLANT(420), 0.032, [o.robe, dark, dull(o.robe, 0.75)], ([x, y, z], n) => y < 0.42 ? [n[0] * 0.4, -1, n[2] * 0.4 - 0.25, 0.34] : null), KIND.cloth).form(hair(g, PLANT(130), 0.022, [o.robe, dark], ([x, y, z], n) => y > 0.7 && y < 0.95 && Math.abs(x) > 0.2 ? [n[0] * 0.2, -1, -0.1, 0.26] : null, 6), KIND.cloth);
  if (stagLord) { const d = new Clay('#cfc4a6', 0.025).blob([0, 1.35, 0.06], [0.085, 0.08, 0.1]).limb([[0, 1.32, 0.12, 0.06], [0, 1.2, 0.27, 0.036], [0, 1.15, 0.33, 0.026]]); d.both(s => d.limb([[s * 0.05, 1.37, 0.13, 0.02], [s * 0.078, 1.32, 0.15, 0.018]]).cut([s * 0.062, 1.325, 0.165], [0.026, 0.026, 0.04], { k: 0.01, c: '#120c0a' }).cut([s * 0.014, 1.165, 0.335], [0.009, 0.022, 0.026], { k: 0.005, c: '#120c0a' })); k.form(d.geo(bulk(0.0135), 1.2), KIND.bone); for (const s of SIDES) k.lit(ball(0.024, 1), o.eye, [s * 0.062, 1.326, 0.15]); }
  else { for (const s of SIDES) k.lit(ball(0.04, 1), o.eye, [s * 0.062, 1.29, 0.13], [0, s * 0.3, s * 0.35], [0.85, 1.35, 0.4]); k.lit(loft([[-0.06, 1.2, 0.13, 0.004, 0.004], [-0.02, 1.185, 0.145, 0.012, 0.01], [0.02, 1.185, 0.145, 0.012, 0.01], [0.06, 1.2, 0.13, 0.004, 0.004]], 5, 2), o.eye); }
  for (const s of SIDES) { for (let i = 0; i < 4; i++) { const x = s * 0.3 + (i - 1.5) * 0.03; k.add(loft([[s * 0.3 + (i - 1.5) * 0.02, 0.83, 0.36, 0.017, 0.017], [x, 0.855, 0.47, 0.015, 0.015], [x, 0.79, 0.57, 0.003, 0.003]], 5, 2), stagLord ? '#efe6cf' : o.robe); } if (stagLord) antler(k, s, 1.42, 0.03, o.antler, 1.15); }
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
  for (const s of SIDES) k.lit(ball(0.046, 1), old ? '#ffb545' : '#d8ff8a', [s * 0.095, 1.488, 0.235], [0, 0, s * 0.35], [1, 1.3, 0.6]); k.form(hair(g, PLANT(old ? 420 : 640), 0.085, leaf, ([x, y, z], n) => y > 1.74 ? [n[0], n[1] * 0.6 + 0.2, n[2], 0.17] : null), KIND.leaf); for (const [x, y, z, r, i] of [[0, 2.25, -0.05, 0.36, 1], [0.34, 2.12, -0.02, 0.26, 2], [-0.34, 2.12, -0.04, 0.26, 3], [0.02, 2.05, -0.3, 0.27, 4]]) k.add(leafage(r, old ? 70 : 110, 0.15, i), leaf[i % 3], [x, y, z]); k.form(hair(g, PLANT(140), 0.02, ['#6f8a3c', '#8a9a4a'], ([x, y, z], n) => y > 0.8 && y < 1.2 && z > -0.1 ? [n[0] * 0.3, -1, n[2] * 0.3, 0.24] : null, 6), KIND.leaf);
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
  ysmere: () => { const p = person({ ...P.elf, skin: '#e2c9b4', hair: '#e8e4da', cloth: '#2c4a48', cape: '#7fa89a', plate: '#a9b0b5', trim: '#caa85a', eyes: '#9cf5e0', hold: spear('#dfe5e8', 1.8) }), k = new Kit(); around(7, (x, z, a, i) => { if (z > -0.4) k.add(cone(0.017, 0.2 + (i % 2) * 0.09, 5), '#c9ced2', [x * 0.2, 2.03, z * 0.21 - 0.02], [z * 0.3, 0, -x * 0.3]); }); k.add(ring(0.2, 0.017, 24), '#caa85a', [0, 1.94, -0.01], [1.45, 0, 0]); p.root.add(k.mesh()); return p; },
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
    k.add(cyl(0.1, 0.1, 1.7, 12), '#5e432b', [0, 0.62, 0.22], [1.571, 0, 0]).add(ring(0.105, 0.022, 14), '#54575f', [0, 0.62, 0.75]).add(lathe([[0.13, 0], [0.15, 0.08], [0.13, 0.2], [0.05, 0.34], [0, 0.36]], 12), '#54575f', [0, 0.62, 0.98], [1.571, 0, 0]).add(box(0.03, 0.42, 0.3), '#b23a34', [0, 1.42, -0.5]).add(cyl(0.018, 0.018, 0.5, 5), '#c9a873', [0, 0.93, -0.3]).add(cyl(0.018, 0.018, 0.5, 5), '#c9a873', [0, 0.93, 0.42]).add(cyl(0.018, 0.018, 0.6, 6), '#5e432b', [0, 1.4, -0.34]);
    const wheels = [[-1, 0.48], [1, 0.48], [-1, -0.48], [1, -0.48]].map(([q, z]) => { const w = new Kit(); w.add(ring(0.245, 0.04, 22), '#6b4a2f', [0, 0, 0], [0, 1.571, 0]).add(ring(0.28, 0.014, 22), '#54575f', [0, 0, 0], [0, 1.571, 0], [1, 1, 2.6]).add(cyl(0.065, 0.065, 0.13, 10), '#4a3222', [0, 0, 0], [0, 0, 1.571]); for (let i = 0; i < 4; i++) w.add(box(0.035, 0.48, 0.045), '#7d5a3a', [0, 0, 0], [i * 0.785, 0, 0]); return at(w.mesh(), q * 0.45, 0.3, z); });
    return { root: group(k.mesh(), ...wheels), wheels, roll: 1 / 0.33 }; },
  // --- Ogre foes
  runt: () => person({ ...P.ogre, skin: '#8f9a5a', sleeve: '#8f9a5a', cloth: '#6a4128', bald: true, hold: k => k.add(lathe([[0.035, -0.12], [0.04, 0.1], [0.075, 0.42], [0.06, 0.52], [0, 0.54]], 9), '#6d4c30', [0, -0.46, 0], [1.571, 0, 0]) }),
  vulture: () => flyer({ fur: '#352c28', wing: '#5a4a3e', beak: true, eye: '#ffb545', bill: '#cdbf98', bald: '#b57a6a' }),
  hyena: () => beast({ fur: '#8a7350', chest: '#5a4630', coat: 0.07, leg: 0.52, long: 0.98, muzzle: [0.85, 1.3], ear: 0.19, tail: 0.42, tailW: 0.09, mane: '#3a2c20', hump: 0.75, neck: 0.24, bulk: 1.02, eye: '#ffb545' }),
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
    const k = new Kit(KIND.scale), c = new Clay('#a8d43a', 0.07).blob([0, 0.2, 0], [0.46, 0.2, 0.44]).blob([0, 0.44, 0.02], [0.34, 0.34, 0.33]).blob([0.04, 0.76, -0.02], [0.16, 0.15, 0.16]).blob([0.05, 0.93, -0.06], [0.05, 0.08, 0.05]); around(8, (x, z, a, i) => c.blob([x * 0.44, 0.09, z * 0.42], [0.12 + i % 3 * 0.025, 0.09, 0.12]));
    c.stain([0, 0.05, 0], [0.7, 0.12, 0.7], '#6a9a1f', { soft: 0.1 }).stain([-0.1, 0.72, 0.2], [0.14, 0.1, 0.14], '#e0ff8a', { soft: 0.04 }).cut([0, 0.36, 0.38], [0.13, 0.05, 0.12], { k: 0.03, c: '#3a5a10' }); k.form(c.geo(bulk(0.028), 1.2), KIND.scale); for (const s of SIDES) eye(k, s, [0.115, 0.53, 0.31], 0.075, 0.085, 0.3, '#ffe04a', 'angry'); around(5, (x, z, a, i) => k.lit(ball(0.035 + i % 2 * 0.018, 1), '#efffb0', [x * (0.35 - i * 0.045), 0.42 + i * 0.09, z * (0.33 - i * 0.045)]), 1.9);
    k.kind = null; k.add(cap(0.03, 0.26, 6), '#e8dcc0', [0.3, 0.55, 0.06], [0.3, 0, -0.9]).add(ball(0.05, 1), '#e8dcc0', [0.44, 0.65, 0.1]); return { root: group(k.mesh()) };
  },
  droplet: () => { const k = new Kit(KIND.scale), c = new Clay('#8cc02e', 0.06).blob([0, 0.22, 0], [0.32, 0.22, 0.32]).blob([0, 0.42, 0], [0.17, 0.2, 0.17]).blob([0, 0.62, -0.03], [0.05, 0.09, 0.05]).stain([0, 0.05, 0], [0.5, 0.1, 0.5], '#6a9a1f', { soft: 0.1 }); k.form(c.geo(bulk(0.026), 1.2), KIND.scale); for (const s of SIDES) eye(k, s, [0.09, 0.33, 0.24], 0.07, 0.08, 0.3, '#ffe04a', 'angry'); return { root: group(k.mesh()) }; },
  moth: () => { const b = flyer({ fur: '#b8a878', wing: '#8fae4a', moth: true, eye: '#ffb03a' }), k = new Kit(); for (const s of SIDES) { curl(k, [[s * 0.05, 0.24, 0.42, 0.014], [s * 0.14, 0.42, 0.52, 0.011], [s * 0.26, 0.5, 0.6, 0.003]], '#d8c08a', 5); for (let i = 1; i < 4; i++) k.add(cone(0.012, 0.09, 4), '#d8c08a', [s * (0.05 + i * 0.045), 0.27 + i * 0.065, 0.43 + i * 0.04], [0.9, 0, -s * 1.2]); } k.lit(ball(0.085, 1), '#c8ff5a', [0, -0.06, -0.2], [0, 0, 0], [1, 0.9, 1.5]); b.root.add(k.mesh()); return b; },
  homunculus: () => { const p = person({ skin: '#8fb06a', sleeve: '#8fb06a', cloth: '#6a5a40', trim: '#b8683a', legs: '#7a9a58', boots: '#7a9a58', bracer: '#b8683a', ears: true, wide: 0.9, dome: 1.5, eyes: '#ffe04a', hold: k => { for (let i = -1; i <= 1; i++) curl(k, [[i * 0.025, -0.46, 0.03, 0.018], [i * 0.04, -0.55, 0.1, 0.014], [i * 0.045, -0.6, 0.2, 0.003]], '#e8dcc0', 5); } }), k = new Kit(); flask(k, [0, 1.02, -0.27], 1.9, ACID); k.add(ring(0.17, 0.02, 20), '#5e4430', [0, 1.16, -0.1], [1.571, 0, 0], [1, 1.25, 1]); p.root.add(k.mesh()); return p; },
  adept: () => mask(person({ ...P.mage, cloth: '#3a4a46', hood: '#2c3a38', cape: '#24302e', hair: null, hold: vialInHand('#c86aff') }), { eyes: '#ffb03a', color: '#d8ccb0' }),
  golem: () => { const p = person({ skin: '#4f9a86', cloth: '#4f7a6c', sleeve: '#4f7a6c', trim: '#e9b949', helm: '#b8683a', plate: '#b8683a', bracer: '#b8683a', boots: '#7a4630', fringe: '#7a4630', eyes: '#d8ff4a', plain: true, wide: 1.4 }), k = new Kit(); k.lit(ball(0.1, 2), ACID, [0, 1.24, 0.17], [0, 0, 0], [1, 1, 0.5]).add(ring(0.105, 0.025, 18), BRASS, [0, 1.24, 0.185]); for (const s of SIDES) { k.add(cyl(0.05, 0.06, 0.46, 9), '#b8683a', [s * 0.14, 1.52, -0.2]).add(ring(0.055, 0.016, 12), BRASS, [s * 0.14, 1.74, -0.2], [1.571, 0, 0]).lit(cyl(0.038, 0.038, 0.02, 8), '#ffb03a', [s * 0.14, 1.75, -0.2]); } p.root.add(k.mesh()); return p; },
  azoth: () => { const p = person({ ...P.mage, skin: '#c9b8a0', cloth: '#3a2a4a', cape: '#1f4644', plate: '#b8683a', trim: '#e9b949', beard: '#e4e0d2', hair: '#e4e0d2', eyes: '#d8ff4a', hold: k => { k.add(cyl(0.025, 0.035, 1.6, 8), VERD, [0, -0.46, 0.3], [1.571, 0, 0]).lit(ball(0.12, 2), ACID, [0, -0.46, 1.16]); around(4, (x, z) => curl(k, [[x * 0.03, -0.46 + z * 0.03, 1, 0.018], [x * 0.15, -0.46 + z * 0.15, 1.12, 0.016], [x * 0.09, -0.46 + z * 0.09, 1.32, 0.004]], '#caa85a', 5)); } }), k = new Kit(); k.add(cyl(0.38, 0.4, 0.03, 24), '#24302e', [0, 1.945, -0.02], [-0.08, 0, 0]).add(lathe([[0.22, 0], [0.19, 0.2], [0.12, 0.42], [0.1, 0.44], [0, 0.45]], 14), '#24302e', [0, 1.94, -0.03], [-0.14, 0, 0]).add(ring(0.22, 0.025, 22), '#caa85a', [0, 1.975, -0.03], [1.45, 0, 0]).lit(gem(0.055), ACID, [0, 2, 0.19]); for (const s of SIDES) flask(k, [s * 0.2, 0.68, 0.15], 0.75, s > 0 ? '#ffb03a' : '#c86aff'); p.root.add(k.mesh()); return p; },
  // --- Dwarf foes
  badger: () => beast({ fur: '#5a5856', chest: '#34302f', coat: 0.07, leg: 0.26, long: 1.02, bulk: 1.14, stout: 1.05, muzzle: [0.75, 1.1], ear: 0.1, tail: 0.24, tailW: 0.09, mane: '#e8e4da', eye: '#ffb545' }),
  ornithopter: () => { // a flapping machine of canvas and brass with a goggled pilot
    const k = new Kit().add(loft([[0, 0, -0.62, 0.03, 0.03], [0, 0.02, -0.3, 0.12, 0.11], [0, 0, 0.1, 0.18, 0.17], [0, -0.02, 0.42, 0.13, 0.13], [0, -0.02, 0.54, 0.05, 0.05]], 10, 2), '#7d5a3a').add(ring(0.17, 0.022, 18), BRASS, [0, 0, 0.22]).add(ring(0.12, 0.02, 16), BRASS, [0, 0.02, -0.28]).add(lathe([[0.1, 0], [0.13, 0.05], [0.09, 0.14], [0, 0.17]], 12), BRASS, [0, -0.02, 0.48], [1.571, 0, 0]);
    k.add(box(0.44, 0.02, 0.24), '#d8c8a0', [0, 0.05, -0.62]).add(box(0.02, 0.26, 0.22), '#a83a2a', [0, 0.17, -0.62]).add(cyl(0.035, 0.045, 0.2, 8), SOOT, [0.1, 0.18, -0.16], [-0.4, 0, 0]).lit(ball(0.05, 1), '#ff8a2a', [0, -0.13, -0.08]);
    const o = new Kit(); head(o, { skin: '#d6a27c', helm: '#8d6a34', trim: '#e9b949', beard: '#c8642e', braids: true, eyes: '#ffcf5a', fringe: '#c8642e' }, 0); k.join(o, [0, 0.33, 0.1], 0.82).add(cyl(0.07, 0.1, 0.14, 9), '#4a4038', [0, 0.17, 0.08]);
    const wings = SIDES.map(s => { const w = new Kit(); for (let i = 0; i < 4; i++) curl(w, [[0, 0, 0.14 - i * 0.04, 0.02], [s * 0.4, 0.06, 0.2 - i * 0.14, 0.014], [s * 0.8, 0.0, 0.18 - i * 0.2, 0.004]], '#6b4a2f', 5); for (let i = 0; i < 3; i++) { const x = s * (0.14 + i * 0.25), y = 0.03 + (i % 2) * 0.028; w.add(loft([[x, y, 0.17, 0.12, 0.006], [x, y + 0.012, -0.02, 0.14, 0.012], [x * 1.04, y, -0.16 - i * 0.07, 0.12, 0.009], [x * 1.07, y - 0.012, -0.25 - i * 0.1, 0.03, 0.005]], 8, 2), i % 2 ? '#c9b68a' : '#e2d6b4'); } w.add(ball(0.045, 1), BRASS); return at(w.mesh(), s * 0.15, 0.08, 0.06); });
    return { root: group(k.mesh(), ...wings), wings };
  },
  minecart: () => { // an iron tub of glowing slag
    const k = new Kit(); k.add(lathe([[0.3, 0], [0.34, 0.03], [0.46, 0.46], [0.5, 0.5], [0.44, 0.5], [0.4, 0.4], [0, 0.38]], 4), SOOT, [0, 0.36, 0], [0, 0.785, 0], [1.06, 1, 1.4]).add(box(0.5, 0.09, 1.3), '#5c4030', [0, 0.33, 0]); for (const z of SIDES) k.add(box(0.14, 0.12, 0.16), IRON, [0, 0.33, z * 0.7]).add(box(0.62, 0.05, 0.06), BRASS, [0, 0.7, z * 0.49]);
    k.lit(ball(0.3, 1), '#ff7a22', [0, 0.8, 0], [0, 0, 0], [1.12, 0.42, 1.6]); for (const [i, [x, z, q]] of [[0.12, 0.2, 0.16], [-0.14, 0.05, 0.17], [0.08, -0.2, 0.18], [-0.1, -0.36, 0.13], [-0.08, 0.36, 0.13]].entries()) k.add(boulder(q, i + 3, 2), i % 2 ? '#3a3130' : '#4a3d3a', [x, 0.86, z]).lit(ball(0.05, 1), '#ffcf6a', [x * 0.4, 0.92, z * 0.9 + 0.06]);
    const wheels = [[-1, 0.4], [1, 0.4], [-1, -0.4], [1, -0.4]].map(([q, z]) => { const w = new Kit().add(cyl(0.2, 0.2, 0.06, 16), IRON, [0, 0, 0], [0, 0, 1.571]).add(cyl(0.24, 0.24, 0.025, 18), '#54575f', [-q * 0.035, 0, 0], [0, 0, 1.571]).add(cyl(0.05, 0.05, 0.2, 8), BRASS, [-q * 0.04, 0, 0], [0, 0, 1.571]); for (let i = 0; i < 3; i++) w.add(box(0.03, 0.32, 0.04), BRASS, [q * 0.03, 0, 0], [i * 1.047, 0, 0]); return at(w.mesh(), q * 0.33, 0.24, z); });
    return { root: group(k.mesh(), ...wheels), wheels, roll: 1 / 0.24 };
  },
  delver: () => { const p = dwarf({ cloth: '#6b5236', sleeve: '#5a5248', helm: '#8d7a4a', beard: '#4a3426', fringe: '#4a3426', plate: '#5d5a58', eyes: '#ffb545', trim: '#8d6a34', hold: pick }), k = new Kit(); k.add(cyl(0.05, 0.06, 0.07, 10), BRASS, [0, 1.71, 0.27], [1.45, 0, 0]).lit(ball(0.045, 1), '#fff0a8', [0, 1.71, 0.31]).add(cap(0.12, 0.3, 8), '#7a5a3a', [0, 0.98, -0.28], [0, 0, 1.571]); p.root.add(k.mesh()); return p; },
  ironclad: () => { const p = shielded(dwarf({ cloth: '#2c3a4a', sleeve: '#4b4e55', helm: '#7f909b', plate: '#7f909b', plume: '#e0a44c', beard: '#d8b26a', fringe: '#d8b26a', eyes: '#ffb545', bracer: '#7f909b', hold: maul(0.16, 0.9) }), '#2c3a4a', 0.32); p.root.children.at(-1).position.set(-0.42, 0.68, 0.36); return p; },
  brokk: () => { const p = dwarf({ wide: 1.62, dome: 1.42, cloth: '#7a3a22', sleeve: '#d6a27c', helm: '#caa85a', plate: '#54575f', trim: '#e9b949', beard: '#e0662a', fringe: '#e0662a', eyes: '#ffcf5a', bracer: '#caa85a', hold: maul(0.28, 1.3) }), k = new Kit(); around(7, (x, z) => k.add(cone(0.032, 0.17, 4), '#e9b949', [x * 0.24, 1.79, z * 0.25 - 0.02], [z * 0.2, 0, -x * 0.2])); k.add(ring(0.255, 0.028, 24), '#e9b949', [0, 1.71, -0.02], [1.571, 0, 0]).add(drape([[0.42, 0.2], [0.38, 0.6], [0.24, 1.12]], 8, 0.12, 24, 1.8, 2.7), '#5a2a1c', [0, 0, -0.06]); for (const s of SIDES) k.form(new Clay('#8a7a68', 0.03).blob([s * 0.34, 1.16, -0.06], [0.16, 0.075, 0.17]).geo(bulk(0.03)), KIND.fur); p.root.add(k.mesh()); return p; },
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
const creep = (type, near) => prime(type, near, () => { hostile = true; let c; try { c = CREEP[type](); } finally { hostile = false; } fuse(c.root, [...(c.legs || []), ...(c.wings || []), ...(c.segs || []), ...(c.wheels || []), c.arm]); return inked(c); });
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
export const makeBanana = t => { const k = new Kit().add(loft([[0, 0, 0, 0.07, 0.07], [0, 0.5, 0, 0.045, 0.045], [0, 0.8, 0, 0.02, 0.02]], 7, 2), '#8a8a4a'); around(7, (x, z, a, i) => k.add(frond(0.85 + hash(i) * 0.25, 0.3 + (i % 3) * 0.2, 6, 0.17, true), i % 2 ? t.leaf2 : t.leaf, [0, 0.62 + i * 0.02, 0], [0, a, 0])); return only(k, 0.5); };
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
  return inked({ root: group(k.mesh(solidMat, 1.2)) }).root;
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
  k.add(cap(0.03, 0.7, 6), '#5e432b', [1.45, 2.4, 0.72], [0, 0, 1.571]).add(cyl(0.34, 0.34, 0.07, 20), '#5e432b', [1.62, 1.95, 0.74], [1.571, 0, 0]).add(cyl(0.012, 0.012, 0.22, 5), IRON, [1.48, 2.32, 0.74]).add(cyl(0.012, 0.012, 0.22, 5), IRON, [1.76, 2.32, 0.74]).lit(cyl(0.25, 0.25, 0.09, 20), '#ffc93d', [1.62, 1.95, 0.74], [1.571, 0, 0]).add(gem(0.13), '#8a5a10', [1.62, 1.95, 0.79], [0, 0, 0], [0.8, 1.2, 0.3]);
  for (const s of SIDES) k.add(cyl(0.012, 0.012, 0.2, 5), IRON, [s * 1, 2.36, 0.95]).add(cyl(0.09, 0.07, 0.03, 8), IRON, [s * 1, 2.26, 0.95]).lit(ball(0.095, 1), '#ffb545', [s * 1, 2.15, 0.95]).add(cyl(0.07, 0.09, 0.03, 8), IRON, [s * 1, 2.05, 0.95]);
  const who = person({ skin: '#b47c54', cloth: '#6b3f7a', sleeve: '#e6d6b4', trim: '#e9b949', cape: '#2f6d62', hair: '#2a2320', boots: '#4a3222', legs: '#3a4a5a', hold: h => h.add(cyl(0.012, 0.012, 0.2, 5), IRON, [0, -0.52, 0.12]).lit(ball(0.1, 1), '#ffc46a', [0, -0.68, 0.12]).add(cyl(0.085, 0.06, 0.03, 8), IRON, [0, -0.59, 0.12]) });
  const hat = new Kit().add(lathe([[0.36, 0], [0.37, 0.015], [0.24, 0.1], [0.12, 0.18], [0.02, 0.24], [0, 0.245]], 22), '#d9b877', [0, 1.92, -0.02], [-0.12, 0, 0], [1.4, 1.35, 1.4]).add(ring(0.235, 0.024, 22), '#8e2f2b', [0, 2.07, -0.04], [1.451, 0, 0]).add(box(0.36, 0.42, 0.2), '#8a5a34', [0, 1.2, -0.27]).add(cap(0.08, 0.34, 8), '#c9a468', [0, 1.46, -0.27], [0, 0, 1.571]);
  who.root.add(hat.mesh()); fuse(who.root, [who.arm]); at(who.root, -1.05, 0, 1.35); who.root.rotation.y = 0.25;
  const root = group(k.mesh(solidMat, 0.7), who.root); inked({ root }); root.userData = { who: who.root, arm: who.arm }; return root;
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
