// Every model is built from primitive shapes in code. No external assets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.02 });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.72, emissive: 0x334455 });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 7) => new THREE.ConeGeometry(r, h, n);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const ring = (r, t, n = 14, arc = 6.283) => new THREE.TorusGeometry(r, t, 5, n, arc);

// Collects coloured shapes, then merges them into one solid mesh and one glowing mesh.
class Kit {
  solid = []; glow = [];
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 3) { const k = glow ? 1 : 0.93 + ((i * 7919) % 13) / 90; for (let j = 0; j < 3; j++) a.set([c.r * k, c.g * k, c.b * k], (i + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    (glow ? this.glow : this.solid).push(g);
    return this;
  }
  lit(geo, color, p, r, s) { return this.add(geo, color, p, r, s, true); }
  mesh(mat = solidMat) {
    const g = new THREE.Group();
    if (this.solid.length) { const m = new THREE.Mesh(mergeGeometries(this.solid), mat); m.castShadow = m.receiveShadow = true; g.add(m); }
    if (this.glow.length) g.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat));
    return g;
  }
}
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const at = (o, x, y, z) => (o.position.set(x, y, z), o);

/* ---------- people: used by towers and by clan creeps ---------- */
// Returns { root, legs, arm }. Faces +Z, feet at y = 0, about 1.6 tall.
function person(o) {
  const k = new Kit(), w = o.wide || 1, skin = o.skin, cloth = o.cloth, trim = o.trim || '#caa85a';
  k.add(cyl(0.2 * w, 0.28 * w, 0.62, 7), cloth, [0, 0.82, 0]);
  k.add(cyl(0.29 * w, 0.29 * w, 0.08, 7), trim, [0, 0.6, 0]);
  if (o.belly) k.add(ball(0.36), skin, [0, 0.8, 0.12], [0, 0, 0], [w * 0.95, 0.9, 0.9]);
  if (o.cape) k.add(box(0.48 * w, 0.85, 0.05), o.cape, [0, 0.72, -0.26 * w], [0.14, 0, 0]);
  if (o.plate) for (const s of [-1, 1]) k.add(ball(0.17, 0), o.plate, [s * 0.32 * w, 1.1, 0]);
  const hy = 1.32;
  k.add(ball(0.21), skin, [0, hy, 0.02], [0, 0, 0], o.jaw ? [1.15, 1, 1.1] : [0.92, 1.08, 1]);
  if (o.hair) k.add(ball(0.22), o.hair, [0, hy + 0.06, -0.05], [0, 0, 0], [1, 1, 0.95]).add(box(0.3, 0.42, 0.09), o.hair, [0, hy - 0.2, -0.17]);
  if (o.hood) k.add(cone(0.29, 0.56, 7), o.hood, [0, hy + 0.13, -0.05], [-0.18, 0, 0]);
  if (o.helm) k.add(cyl(0.17, 0.245, 0.27, 8), o.helm, [0, hy + 0.09, 0]).add(box(0.05, 0.2, 0.05), o.helm, [0, hy - 0.02, 0.23]);
  if (o.plume) k.add(box(0.06, 0.24, 0.36), o.plume, [0, hy + 0.3, -0.05]);
  if (o.ears) for (const s of [-1, 1]) k.add(cone(0.06, 0.32, 4), skin, [s * 0.25, hy + 0.07, -0.03], [0, 0, -s * 1.05]);
  if (o.horns) for (const s of [-1, 1]) k.add(cone(0.065, 0.36, 5), o.horns, [s * 0.17, hy + 0.28, 0], [0, 0, -s * 0.45]);
  if (o.jaw) for (const s of [-1, 1]) k.add(cone(0.04, 0.15, 4), '#efe6cf', [s * 0.1, hy - 0.04, 0.23]);
  for (const s of [-1, 1]) (o.eyes ? k.lit : k.add).call(k, box(0.05, 0.04, 0.03), o.eyes || '#1c1a18', [s * 0.085, hy + 0.03, 0.215]);
  k.add(box(0.13 * w, 0.5, 0.14 * w), o.sleeve || cloth, [-0.34 * w, 0.88, 0.05], [-0.3, 0, -0.16]);
  const arm = new Kit();
  arm.add(box(0.13 * w, 0.5, 0.14 * w), o.sleeve || cloth, [0, -0.2, 0]).add(ball(0.09, 0), skin, [0, -0.46, 0]);
  o.hold?.(arm);
  const body = k.mesh(o.mat), a = at(arm.mesh(o.mat), 0.35 * w, 1.1, 0.04); a.rotation.x = -0.9;
  const legs = [-1, 1].map(s => at(new Kit().add(box(0.17 * w, 0.52, 0.19), o.boots || '#3b2c22', [0, -0.26, 0.02]).mesh(o.mat), s * 0.14 * w, 0.54, 0));
  return { root: group(body, a, ...legs), legs, arm: a };
}
const bow = k => k.add(ring(0.42, 0.028, 10, 3.1), '#e8dcc0', [0, -0.46, 0.04], [0, Math.PI / 2, -1.57 + Math.PI]).add(box(0.03, 0.03, 0.7), '#c9b27c', [0, -0.46, 0.1]);
const spear = (col, L = 1.7) => k => k.add(cyl(0.025, 0.03, L, 5), '#6b4a2f', [0, -0.46, 0.3], [1.57, 0, 0]).add(cone(0.075, 0.34, 4), col, [0, -0.46, 0.3 + L / 2], [1.57, 0, 0]);
const club = k => k.add(cyl(0.17, 0.06, 0.95, 6), '#6d4c30', [0, -0.46, 0.45], [1.57, 0, 0]).add(cone(0.05, 0.2, 4), '#d9d0bb', [0.17, -0.46, 0.75], [0, 0, -1.57]).add(cone(0.05, 0.2, 4), '#d9d0bb', [-0.17, -0.46, 0.65], [0, 0, 1.57]);
const scythe = k => k.add(cyl(0.03, 0.03, 1.8, 5), '#3a3040', [0, -0.46, 0.35], [1.57, 0, 0]).lit(ring(0.5, 0.045, 8, 1.5), '#c9a6ff', [0, -0.5, 1.2], [0, Math.PI / 2, 2.6]);
const sword = k => k.add(box(0.05, 0.1, 0.95), '#cdd3d8', [0, -0.46, 0.6]).add(box(0.26, 0.06, 0.06), '#caa85a', [0, -0.46, 0.13]);

const P = {
  elf: { skin: '#e6c4a0', cloth: '#2f6d62', trim: '#cfe6d8', ears: true, hair: '#efe3b8', cape: '#1f4a47', boots: '#5a4632' },
  human: { skin: '#d6a27c', cloth: '#8e2f2b', trim: '#e9b949', helm: '#a9b0b5', plate: '#a9b0b5', boots: '#3b2c22' },
  ogre: { skin: '#8d9a55', cloth: '#6a4128', trim: '#d9d0bb', wide: 1.55, jaw: true, belly: true, sleeve: '#8d9a55', boots: '#7b874a' },
  veil: { skin: '#a8344a', cloth: '#3a2a4f', trim: '#c9a6ff', horns: '#1f1826', eyes: '#ffd75e', cape: '#231a31', boots: '#231a31' },
};

/* ---------- towers ---------- */
const BASE = {
  elf: k => k.add(cyl(0.72, 0.9, 0.3, 9), '#7e8f86', [0, 0.15, 0]).add(ring(0.74, 0.07), '#4f8c5d', [0, 0.32, 0], [1.57, 0, 0]),
  human: k => k.add(box(1.6, 0.34, 1.6), '#8c8678', [0, 0.17, 0]).add(box(1.35, 0.14, 1.35), '#a9a291', [0, 0.41, 0]),
  ogre: k => { k.add(cyl(0.8, 0.95, 0.34, 7), '#71563f', [0, 0.17, 0]); for (let i = 0; i < 7; i++) k.add(cone(0.08, 0.4, 4), '#d9d0bb', [Math.sin(i * 0.9) * 0.85, 0.34, Math.cos(i * 0.9) * 0.85], [Math.cos(i * 0.9) * 0.5, 0, -Math.sin(i * 0.9) * 0.5]); },
  veil: k => k.add(cyl(0.7, 0.92, 0.36, 6), '#453c54', [0, 0.18, 0]).lit(ring(0.78, 0.03, 6), '#b58cf0', [0, 0.37, 0], [1.57, 0, 0]),
};
const TRUNK = '#7a6048', STONE = '#9a9484', WOOD = '#7d5a3a', IRON = '#4b4e55', BONE = '#ddd5c0';
// Each returns [static kit work, turning head group, muzzle height]
const TOWER = {
  moonbow(k) {
    k.add(cyl(0.26, 0.42, 1.3, 7), TRUNK, [0, 0.9, 0]).add(cyl(0.66, 0.4, 0.18, 8), '#a88d64', [0, 1.6, 0]);
    for (let i = 0; i < 5; i++) k.add(ball(0.24, 0), i % 2 ? '#5fa36c' : '#4a8a66', [Math.sin(i * 1.26) * 0.62, 1.42, Math.cos(i * 1.26) * 0.62]);
    return [person({ ...P.elf, hold: bow }), 1.68];
  },
  thorn(k) {
    for (let i = 0; i < 6; i++) { const a = i * 1.047; k.add(cone(0.11, 1.5, 5), '#5c4a36', [Math.sin(a) * 0.55, 0.85, Math.cos(a) * 0.55], [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]).add(cone(0.05, 0.3, 4), '#c8dcae', [Math.sin(a) * 0.72, 1.1, Math.cos(a) * 0.72], [Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4]); }
    const h = new Kit().add(ball(0.42, 1), '#3f7f57', [0, 0, 0]).add(cone(0.3, 0.6, 6), '#579b63', [0, 0.42, 0]).lit(ball(0.13, 0), '#d6ff9c', [0, 0.05, 0.38]);
    return [{ root: h.mesh() }, 1.3];
  },
  star(k) {
    k.add(cyl(0.3, 0.5, 1.7, 6), '#a7b8b2', [0, 1.1, 0]).add(cyl(0.58, 0.32, 0.16, 6), '#cfe0d8', [0, 2, 0]);
    const h = new Kit().lit(new THREE.OctahedronGeometry(0.3), '#bff4ff', [0, 0.65, 0], [0, 0, 0], [0.8, 1.5, 0.8]).add(ring(0.55, 0.045, 18), '#d9c27a', [0, 0.65, 0], [1.2, 0, 0]).add(ring(0.68, 0.035, 18), '#d9c27a', [0, 0.65, 0], [0.3, 0.7, 0]);
    return [{ root: h.mesh(), spin: true }, 2.1];
  },
  longwatch(k) {
    k.add(cyl(0.2, 0.42, 2.7, 7), TRUNK, [0, 1.6, 0]).add(cyl(0.62, 0.3, 0.16, 8), '#a88d64', [0, 3, 0]).add(cone(0.7, 0.5, 8), '#2f6d62', [0, 0.95, 0]).add(cone(0.55, 0.45, 8), '#3b8073', [0, 1.6, 0]);
    return [person({ ...P.elf, cloth: '#5b6f9c', cape: '#33426b', hood: '#33426b', hair: null, hold: bow }), 3.08];
  },
  crossbow(k) {
    k.add(cyl(0.6, 0.68, 1.1, 8), STONE, [0, 1, 0]);
    for (let i = 0; i < 8; i++) k.add(box(0.26, 0.26, 0.16), '#b0a997', [Math.sin(i * 0.785) * 0.6, 1.66, Math.cos(i * 0.785) * 0.6], [0, i * 0.785, 0]);
    return [person({ ...P.human, hold: a => a.add(box(0.08, 0.09, 0.75), WOOD, [0, -0.46, 0.25]).add(box(0.85, 0.05, 0.07), IRON, [0, -0.44, 0.52]) }), 1.56];
  },
  lancer(k) {
    k.add(cyl(0.05, 0.05, 1.9, 5), WOOD, [-0.62, 1.3, -0.62]).add(box(0.03, 0.55, 0.6), '#b23a34', [-0.62, 1.95, -0.3]);
    return [person({ ...P.human, cloth: '#35507a', plume: '#d8453c', cape: '#b23a34', hold: spear('#dfe5e8', 1.9) }), 0.48];
  },
  chapel(k) {
    k.add(box(0.95, 1.25, 0.95), '#e2dac6', [0, 1.08, 0]).add(cone(0.86, 1, 4), '#8e3b2f', [0, 2.2, 0], [0, 0.785, 0]);
    for (const s of [0, 1, 2, 3]) k.lit(box(0.24, 0.6, 0.03), '#ffd98a', [Math.sin(s * 1.571) * 0.48, 1.1, Math.cos(s * 1.571) * 0.48], [0, s * 1.571, 0]);
    return [{ root: new Kit().lit(ball(0.2, 1), '#fff0b8').add(ring(0.38, 0.045, 16), '#e9b949').mesh(), spin: true }, 3.05];
  },
  mortar(k) {
    k.add(cyl(0.72, 0.76, 0.35, 10), WOOD, [0, 0.62, 0]);
    const h = new Kit().add(cyl(0.3, 0.38, 1.1, 9), IRON, [0, 0.35, 0.2], [0.65, 0, 0]).add(ring(0.31, 0.06), '#c79a45', [0, 0.78, 0.52], [0.65 - 1.57, 0, 0]);
    for (const s of [-1, 1]) h.add(cyl(0.32, 0.32, 0.12, 10), '#5e432b', [s * 0.45, 0.12, 0], [0, 0, 1.57]);
    return [{ root: h.mesh() }, 0.85];
  },
  hurler(k) {
    k.add(cyl(0.72, 0.8, 0.5, 7), '#8a6b4c', [0, 0.55, 0]);
    for (const [x, z] of [[0.6, -0.5], [0.42, -0.68], [0.55, -0.3]]) k.add(ball(0.19, 0), '#8d8a83', [x, 0.92, z]);
    return [person({ ...P.ogre, hold: a => a.add(ball(0.3, 0), '#9a968d', [0, -0.68, 0.05]) }), 0.8];
  },
  brute(k) { k.add(cyl(0.74, 0.78, 0.2, 7), '#8a6b4c', [0, 0.42, 0]); return [Object.assign(person({ ...P.ogre, skin: '#a3834e', sleeve: '#a3834e', cloth: '#4e3a4e', horns: BONE, hold: club }), { scale: 1.2 }), 0.52]; },
  drum(k) {
    k.add(cyl(0.68, 0.5, 0.85, 10), '#99402c', [0, 0.78, 0]).add(cyl(0.7, 0.7, 0.08, 10), '#e6d3a8', [0, 1.23, 0]);
    for (const s of [-1, 1]) k.add(cone(0.12, 1.3, 5), BONE, [s * 0.86, 1.1, -0.2], [0, 0, s * 0.25]);
    return [{ ...person({ ...P.ogre, hold: a => a.add(cyl(0.05, 0.05, 0.6, 5), WOOD, [0, -0.46, 0.25], [1.57, 0, 0]).add(ball(0.13, 0), BONE, [0, -0.46, 0.55]) }), scale: 0.75 }, 1.27];
  },
  furnace(k) {
    k.add(cyl(0.45, 0.78, 1.2, 8), '#5a4a45', [0, 0.9, 0]).add(cyl(0.2, 0.26, 0.8, 7), IRON, [-0.25, 1.75, -0.3]);
    const h = new Kit().add(ball(0.48, 1), '#6b5148', [0, 0.1, 0]).add(cyl(0.34, 0.2, 0.5, 8), IRON, [0, 0.12, 0.5], [1.57, 0, 0]).lit(cyl(0.26, 0.26, 0.04, 8), '#ff9a3d', [0, 0.12, 0.76], [1.57, 0, 0]);
    for (const s of [-1, 1]) h.add(cone(0.09, 0.45, 5), BONE, [s * 0.4, 0.5, 0], [0, 0, -s * 0.5]).lit(box(0.09, 0.07, 0.04), '#ffcf5a', [s * 0.2, 0.36, 0.4]);
    return [{ root: h.mesh() }, 1.5];
  },
  wisp(k) {
    k.add(cyl(0.07, 0.12, 2.1, 5), '#352c40', [-0.3, 1.35, 0]).add(box(0.75, 0.08, 0.08), '#352c40', [0, 2.38, 0]);
    const h = new Kit().add(cone(0.3, 0.24, 6), '#352c40', [0, 0.3, 0]).add(cyl(0.24, 0.18, 0.06, 6), '#352c40', [0, -0.28, 0]).lit(ball(0.2, 1), '#8ff0d8', [0, 0, 0], [0, 0, 0], [1, 1.2, 1]);
    for (let i = 0; i < 6; i++) h.add(box(0.025, 0.5, 0.025), '#352c40', [Math.sin(i * 1.047) * 0.23, 0, Math.cos(i * 1.047) * 0.23]);
    return [{ root: at(h.mesh(), 0.3, 0, 0), bob: true }, 1.95];
  },
  bone(k) {
    k.add(cyl(0.35, 0.55, 0.8, 6), '#5b5068', [0, 0.75, 0]);
    const h = new Kit().add(box(0.18, 0.16, 1.5), BONE, [0, 0.1, 0.1]).add(ball(0.24, 1), BONE, [0, 0.3, -0.45]).lit(cone(0.09, 0.4, 4), '#c9a6ff', [0, 0.24, 0.95], [1.57, 0, 0]);
    for (const s of [-1, 1]) { h.add(cone(0.08, 1, 5), BONE, [s * 0.5, 0.12, 0.45], [0, 0, -s * 1.9]).lit(box(0.07, 0.07, 0.04), '#c9a6ff', [s * 0.09, 0.33, -0.23]); for (const z of [-0.2, 0.05, 0.3]) h.add(cone(0.035, 0.32, 4), '#c8bfa8', [s * 0.17, 0.2, z], [0, 0, -s * 0.9]); }
    return [{ root: h.mesh() }, 1.2];
  },
  hex(k) {
    k.add(cyl(0.34, 0.5, 1.5, 5), '#54495f', [0, 1, 0]);
    const h = new Kit().add(box(0.75, 0.85, 0.6), '#6b5e7a', [0, 0.35, 0]).add(box(0.3, 0.07, 0.06), '#231a31', [0, 0.1, 0.31]);
    for (const s of [-1, 1]) h.lit(box(0.18, 0.1, 0.04), '#ff6f9c', [s * 0.18, 0.45, 0.31], [0, 0, s * 0.3]).add(cone(0.1, 0.6, 5), '#231a31', [s * 0.38, 0.95, 0], [0, 0, -s * 0.35]);
    return [{ root: h.mesh() }, 1.7];
  },
  reaper(k) { k.add(cyl(0.5, 0.65, 0.25, 6), '#54495f', [0, 0.45, 0]); return [{ ...person({ ...P.veil, hood: '#231a31', hold: scythe }), scale: 1.15 }, 0.56]; },
};
export function makeTower(type, clan) {
  const k = new Kit(); BASE[clan](k);
  const [h, y] = TOWER[type](k);
  const head = group(h.root); head.position.y = y; if (h.scale) head.scale.setScalar(h.scale);
  const root = group(k.mesh(), head);
  root.userData = { head, arm: h.arm, spin: h.spin, bob: h.bob, y, muzzle: y + (h.arm ? 1 : 0.4) };
  return root;
}
// Ring of crystals that shows a tower has ascended.
export function makeCrest(tier, color) {
  const k = new Kit(), n = tier * 4;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; k.lit(new THREE.OctahedronGeometry(0.1), color, [Math.sin(a) * 1.02, 0.35, Math.cos(a) * 1.02], [0, a, 0], [0.8, tier > 1 ? 2.4 : 1.5, 0.8]); }
  return k.mesh();
}

/* ---------- creeps ---------- */
function beast(o) {
  const k = new Kit(), L = o.long || 1, h = o.leg || 0.5, y = h + 0.22, c = o.fur;
  k.add(ball(0.36), c, [0, y, -0.25 * L], [0, 0, 0], [0.8, 0.85, 1.25 * L]).add(ball(0.38), o.chest || c, [0, y + 0.05, 0.28 * L], [0, 0, 0], [0.85, 1, 0.95]);
  const hy = y + (o.neck || 0.2), hz = 0.62 * L + (o.neck ? 0.1 : 0.05);
  if (o.neck) k.add(cyl(0.13, 0.2, o.neck + 0.3, 6), c, [0, y + o.neck / 2 + 0.1, 0.52 * L], [0.5, 0, 0]);
  k.add(ball(0.24), c, [0, hy, hz], [0, 0, 0], [0.9, 0.9, 1.05]).add(cyl(0.08, 0.14, 0.32, 6), o.snout || c, [0, hy - 0.06, hz + 0.28], [1.57, 0, 0]);
  for (const s of [-1, 1]) {
    k.add(cone(0.08, o.ear || 0.2, 4), c, [s * 0.14, hy + 0.24, hz - 0.06], [0, 0, -s * 0.25]).lit(box(0.05, 0.05, 0.03), o.eye || '#ffcf5a', [s * 0.13, hy + 0.05, hz + 0.2]);
    if (o.tusk) k.add(cone(0.05, 0.26, 5), BONE, [s * 0.13, hy - 0.04, hz + 0.36], [0.5, 0, 0]);
    if (o.antler) antler(k, s, hy + 0.2, hz - 0.05, o.antler, 1);
  }
  if (o.mane) for (let i = 0; i < 6; i++) k.add(cone(0.09, 0.32, 4), o.mane, [0, y + 0.38 - i * 0.02, 0.4 * L - i * 0.18 * L], [-0.5, 0, 0]);
  k.add(cone(o.tailW || 0.08, o.tail || 0.6, 5), o.tailC || c, [0, y + 0.02, -0.7 * L - (o.tail || 0.6) * 0.3], [-1.9, 0, 0]);
  const legs = [[-1, 1], [1, -1], [1, 1], [-1, -1]].map(([s, f]) => at(new Kit().add(cyl(0.1, 0.06, h + 0.12, 5), o.legC || c, [0, -h / 2 - 0.05, 0]).mesh(), s * 0.2, h + 0.12, f * 0.36 * L));
  return { root: group(k.mesh(), ...legs), legs };
}
function antler(k, s, y, z, col, m) {
  k.add(cyl(0.02 * m, 0.04 * m, 0.6 * m, 4), col, [s * 0.24 * m, y + 0.25 * m, z], [0, 0, -s * 0.6]);
  for (const [t, a] of [[0.18, 0.2], [0.34, -0.1], [0.44, -1.2]]) k.add(cone(0.028 * m, 0.34 * m, 4), col, [s * (0.1 + t * 0.75) * m, y + (t + 0.14) * m, z + 0.04], [0.3, 0, -s * a]);
}
function flyer(o) {
  const k = new Kit().add(ball(0.24), o.fur, [0, 0, 0], [0, 0, 0], [0.8, 0.8, 1.6]).add(ball(0.17), o.fur, [0, 0.1, 0.42]);
  if (o.beak) k.add(cone(0.07, 0.28, 4), '#c9973f', [0, 0.08, 0.66], [1.57, 0, 0]).add(box(0.24, 0.03, 0.4), o.fur, [0, 0, -0.5]);
  for (const s of [-1, 1]) { k.lit(box(0.04, 0.04, 0.03), '#ff5d47', [s * 0.09, 0.15, 0.55]); if (!o.beak) k.add(cone(0.07, 0.26, 4), o.fur, [s * 0.1, 0.3, 0.4]); }
  const wings = [-1, 1].map(s => at(new Kit().add(box(0.6, 0.03, 0.42), o.wing, [s * 0.3, 0, 0], [0, s * 0.12, 0]).add(box(0.45, 0.025, 0.28), o.wing, [s * 0.76, 0, -0.08], [0, s * 0.4, 0]).mesh(), s * 0.13, 0.05, 0.05));
  return { root: group(k.mesh(), ...wings), wings };
}
function crawler(o) {
  const k = new Kit().add(ball(0.42), o.shell, [0, 0.5, -0.4], [0, 0, 0], [1, 0.8, 1.1]).add(ball(0.26), o.shell2 || o.shell, [0, 0.45, 0.15]);
  for (const s of [-1, 1]) for (const e of [0.06, 0.15]) k.lit(ball(0.035, 0), o.eye, [s * e, 0.56, 0.36]);
  if (o.mark) k.lit(new THREE.OctahedronGeometry(0.12), o.mark, [0, 0.82, -0.45], [0, 0, 0], [1, 0.4, 1.4]);
  if (o.sting) { for (let i = 0; i < 5; i++) k.add(ball(0.15 - i * 0.012, 0), o.shell, [0, 0.6 + Math.sin(i * 0.55) * 0.75, -0.8 - Math.sin(i * 0.8) * 0.3 + i * 0.09]); k.lit(cone(0.08, 0.3, 5), '#c4ff5e', [0, 1.3, -0.35], [1.9, 0, 0]); for (const s of [-1, 1]) k.add(box(0.12, 0.1, 0.45), o.shell2, [s * 0.36, 0.4, 0.5], [0, -s * 0.3, 0]).add(cone(0.14, 0.36, 4), o.shell, [s * 0.3, 0.42, 0.85], [1.57, 0, 0]); }
  const legs = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.5; legs.push(at(new Kit().add(box(0.5, 0.055, 0.055), o.legC || o.shell, [s * 0.24, 0.12, 0], [0, 0, s * 0.5]).add(box(0.055, 0.52, 0.055), o.legC || o.shell, [s * 0.47, 0, 0], [0, 0, s * 0.2]).mesh(), s * 0.18, 0.32, 0.05 - (i - 1) * 0.14)); legs.at(-1).rotation.y = s * a; }
  return { root: group(k.mesh(), ...legs), legs, crawl: true };
}
function snake(o) {
  const segs = []; for (let i = 0; i < 9; i++) { const k = new Kit(), r = 0.27 - i * 0.022; k.add(ball(r), i % 2 ? o.a : o.b, [0, r, 0], [0, 0, 0], [1, 0.9, 1.25]); if (o.fin) k.add(cone(0.08, 0.34, 4), o.fin, [0, r * 2 + 0.05, 0], [-0.4, 0, 0]); segs.push(at(k.mesh(), 0, 0, -i * 0.33)); }
  const h = new Kit().add(ball(0.26), o.b, [0, 0.62, 0.3], [0, 0, 0], [1, 0.75, 1.35]).add(cyl(0.17, 0.22, 0.6, 6), o.a, [0, 0.36, 0.14], [0.35, 0, 0]);
  for (const s of [-1, 1]) { h.lit(ball(0.05, 0), '#ffe45e', [s * 0.15, 0.7, 0.5]); if (o.fin) h.add(cone(0.1, 0.5, 4), o.fin, [s * 0.28, 0.72, 0.1], [-0.6, 0, -s * 1]); }
  segs[0].add(h.mesh());
  return { root: group(...segs), segs };
}
function spectre(o) {
  const k = new Kit().add(cone(0.42, 1.25, 8), o.robe, [0, 0.72, 0]).add(ball(0.25), o.robe, [0, 1.28, 0.03]).add(ball(0.18), '#141020', [0, 1.27, 0.12]);
  for (const s of [-1, 1]) { k.lit(ball(0.045, 0), o.eye, [s * 0.075, 1.31, 0.28]).add(box(0.1, 0.1, 0.5), o.robe, [s * 0.33, 0.98, 0.25], [0.2, 0, 0]); if (o.antler) antler(k, s, 1.42, 0, o.antler, 1.1); }
  if (o.heart) k.lit(new THREE.OctahedronGeometry(0.13), o.heart, [0, 0.9, 0.24]);
  return { root: group(k.mesh(o.antler ? solidMat : ghostMat)), float: true };
}
const CREEP = {
  rat: () => beast({ fur: '#7b6a5d', leg: 0.22, ear: 0.16, tail: 0.95, tailW: 0.05, tailC: '#c98f86', snout: '#c98f86', eye: '#ff6a4d' }),
  wolf: () => beast({ fur: '#6d747d', chest: '#8f969c', leg: 0.55, long: 1.1, tail: 0.75, tailW: 0.13, mane: '#4d535b' }),
  boar: () => beast({ fur: '#5d4333', chest: '#4a3428', leg: 0.32, tusk: true, mane: '#2f211a', snout: '#a5776a', tail: 0.3 }),
  stag: () => beast({ fur: '#77705a', chest: '#8f866c', leg: 0.8, neck: 0.55, antler: '#cfc6a8', tail: 0.2, eye: '#b7ff6a' }),
  greymaw: () => beast({ fur: '#5f5a58', chest: '#77706c', leg: 0.38, long: 1.05, mane: '#a7a19a', tusk: true, tail: 0.15, ear: 0.14, eye: '#ff5d47' }),
  raven: () => flyer({ fur: '#2a2c38', wing: '#393d4f', beak: true }),
  bat: () => flyer({ fur: '#5a3f4d', wing: '#7c5265' }),
  spider: () => crawler({ shell: '#3e3547', eye: '#ff5d47', mark: '#e8543f' }),
  spiderling: () => crawler({ shell: '#6a5b78', eye: '#ff5d47' }),
  skitter: () => crawler({ shell: '#4c2438', shell2: '#74344e', eye: '#ffe45e', mark: '#ff9a3d' }),
  scorpion: () => crawler({ shell: '#5d6b75', shell2: '#7f909b', eye: '#c4ff5e', sting: true }),
  serpent: () => snake({ a: '#5c7a4a', b: '#7f9c55' }),
  wyrm: () => snake({ a: '#2f6472', b: '#418896', fin: '#b9e0d2' }),
  raider: () => person({ ...P.ogre, skin: '#77834a', sleeve: '#77834a', cloth: '#3f2e2a', plate: '#5d5a58', hold: club }),
  gorrund: () => person({ ...P.ogre, skin: '#96694a', sleeve: '#96694a', cloth: '#2f2430', plate: '#4b4e55', horns: BONE, eyes: '#ff9a3d', cape: '#7a2a24', hold: club }),
  ghost: () => spectre({ robe: '#b9cfdb', eye: '#7ff5ff' }),
  outcast: () => person({ ...P.elf, cloth: '#5a2f3b', cape: '#2e1a24', hair: '#3a3340', skin: '#c9b0a6', eyes: '#ff6f9c', hold: spear('#c9ced2', 1.2) }),
  oathless: () => person({ ...P.human, cloth: '#2f3138', helm: '#54575f', plate: '#54575f', trim: '#7d7f86', eyes: '#ff5d47', skin: '#2a2a2e', hold: sword }),
  aldous: () => person({ ...P.human, cloth: '#241f2b', helm: '#3d3a46', plate: '#6b6474', plume: '#d8453c', cape: '#7a1f27', eyes: '#ff5d47', skin: '#1f1d23', hold: sword }),
  imp: () => person({ ...P.veil, skin: '#d0572f', cloth: '#6e2a22', cape: null, hold: k => k.lit(ball(0.12, 0), '#ffb84d', [0, -0.6, 0.05]) }),
  vorrakh: () => spectre({ robe: '#3b3a4c', eye: '#9cf5e0', antler: '#e8e2d0', heart: '#9cf5e0' }),
};
// Models are cloned from a cached original, so geometry is shared.
const cache = {};
export function makeCreep(type) {
  if (!cache[type]) cache[type] = CREEP[type]();
  const src = cache[type], root = src.root.clone(), find = list => list?.map(o => root.children[src.root.children.indexOf(o)]);
  return { root, legs: find(src.legs), wings: find(src.wings), segs: find(src.segs), crawl: src.crawl, float: src.float, arm: src.arm && root.children[src.root.children.indexOf(src.arm)] };
}

/* ---------- scenery ---------- */
export const makeTree = t => {
  const k = new Kit().add(cyl(0.1, 0.17, 0.8, 5), t.trunk, [0, 0.4, 0]);
  if (t.dead) { for (let i = 0; i < 5; i++) k.add(cone(0.06, 1.1, 4), t.trunk, [Math.sin(i * 1.3) * 0.3, 1.1 + i * 0.12, Math.cos(i * 1.3) * 0.3], [Math.cos(i * 1.3) * 0.7, 0, -Math.sin(i * 1.3) * 0.7]); }
  else if (t.round) k.add(ball(0.72), t.leaf, [0, 1.4, 0], [0, 0, 0], [1, 1.05, 1]).add(ball(0.45), t.leaf2, [0.42, 1.05, 0.2]);
  else for (let i = 0; i < 3; i++) k.add(cone(0.8 - i * 0.2, 1, 7), i % 2 ? t.leaf2 : t.leaf, [0, 1.05 + i * 0.58, 0], [0, i, 0]);
  return k.mesh().children[0].geometry;
};
export const makeRock = c => new Kit().add(ball(0.6, 0), c, [0, 0.2, 0], [0.3, 0.5, 0], [1, 0.8, 0.9]).add(ball(0.32, 0), c, [0.5, 0.1, 0.25]).mesh().children[0].geometry;
export function makeGate(color) {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.add(box(1.5, 4.2, 1.7), '#8f897b', [0, 2.1, s * 2]).add(box(1.8, 0.35, 2), '#a59e8e', [0, 4.3, s * 2]).add(cone(1.25, 1.6, 4), color, [0, 5.25, s * 2], [0, 0.785, 0]);
    for (const z of [3.8, 5.6, 7.4]) k.add(box(0.8, 2.3, 1.8), '#857f72', [0.2, 1.15, s * z]).add(box(0.85, 0.4, 0.7), '#a59e8e', [0.2, 2.45, s * z]);
    k.add(box(0.06, 1.7, 0.8), color, [-0.8, 2.6, s * 2]).lit(ball(0.2, 0), '#ffd98a', [-0.95, 1.35, s * 1.15]);
  }
  k.add(box(1.1, 0.8, 2.6), '#8f897b', [0, 3.6, 0]).lit(box(0.1, 2.9, 2.2), '#ffcf7a', [0.55, 1.5, 0]);
  return k.mesh();
}
export function makeCave() {
  const k = new Kit();
  for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; k.add(ball(1.1, 0), i % 2 ? '#57525a' : '#66606a', [0, Math.sin(a) * 2.4, Math.cos(a) * 2.2], [i, i * 2, 0]); }
  k.add(ball(2.4, 1), '#4d4852', [-3.3, 0.9, 0]).lit(cyl(1.7, 1.7, 0.05, 12), '#d8453c', [0.35, 0.95, 0], [0, 0, 1.57]).add(cyl(1.45, 1.45, 0.05, 12), '#170f14', [0.42, 0.95, 0], [0, 0, 1.57]);
  return k.mesh();
}
