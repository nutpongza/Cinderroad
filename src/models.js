// Every model is built from primitive shapes in code. No external assets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// One shared material: each vertex says how metallic it is, and edges catch a soft rim of light.
function sculpted(o, rim) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, ...o });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMetal;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMetal * 0.8; roughnessFactor = mix(roughnessFactor, 0.34, vMetal);')
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * ${rim.toFixed(2)} * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sculpted' + rim;
  return m;
}
export const solidMat = sculpted({}, 0.55);
export const plantMat = sculpted({ roughness: 0.95 }, 0.2);
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const ghostMat = sculpted({ transparent: true, opacity: 0.74, emissive: 0x334455 }, 1.4);

const box = (w, h, d) => new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.22);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
const ball = (r, d = 2) => new THREE.IcosahedronGeometry(r, d);
const ring = (r, t, n = 26, arc = 6.283) => new THREE.TorusGeometry(r, t, 8, n, arc);
const cap = (r, l, n = 9) => new THREE.CapsuleGeometry(r, l, 4, n);
const gem = r => new THREE.OctahedronGeometry(r);
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n); // points run bottom to top
const METAL = new Set(['#a9b0b5', '#4b4e55', '#cdd3d8', '#dfe5e8', '#caa85a', '#e9b949', '#c79a45', '#d9c27a', '#54575f', '#3d3a46', '#6b6474', '#c9ced2', '#7d7f86', '#7f909b', '#5d6b75']);

// Collects coloured shapes, then merges them into one solid mesh and one glowing mesh.
class Kit {
  solid = []; glow = [];
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), q = geo.parameters || {};
    if (q.radialSegments <= 6 || q.detail === 0) g.computeVertexNormals(); // few-sided shapes keep crisp facets
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), N = g.attributes.normal;
    for (let i = 0; i < n; i++) { const k = glow ? 1 : 0.92 + N.getY(i) * 0.14; a.set([c.r * k, c.g * k, c.b * k], i * 3); } // undersides are darker
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.setAttribute('metal', new THREE.BufferAttribute(new Float32Array(n).fill(METAL.has(color) ? 1 : 0), 1));
    (glow ? this.glow : this.solid).push(g);
    return this;
  }
  lit(geo, color, p, r, s) { return this.add(geo, color, p, r, s, true); }
  // shade: height over which the model fades from contact shadow to full brightness
  mesh(mat = solidMat, shade = 0) {
    const g = new THREE.Group();
    if (this.solid.length) {
      const geo = mergeGeometries(this.solid), p = geo.attributes.position, c = geo.attributes.color;
      if (shade) for (let i = 0; i < p.count; i++) { const k = 0.6 + 0.4 * Math.min(1, Math.max(0, p.getY(i)) / shade); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    if (this.glow.length) g.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat));
    return g;
  }
}
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const SIDES = [-1, 1];

/* ---------- people: used by towers and by clan creeps ---------- */
function head(k, o, hy) {
  const skin = o.skin, trim = o.trim || '#caa85a';
  k.add(ball(0.19), skin, [0, hy + 0.02, 0], [0, 0, 0], o.jaw ? [1.12, 0.95, 1.05] : [0.9, 1.08, 1]).add(ball(0.125), skin, [0, hy - 0.09, 0.07], [0, 0, 0], o.jaw ? [1.5, 0.85, 1.1] : [0.95, 0.8, 0.95]);
  k.add(cone(o.jaw ? 0.055 : 0.032, 0.1, 6), skin, [0, hy, 0.205], [-0.35, 0, 0]).add(box(0.22, 0.035, 0.05), o.hair || skin, [0, hy + 0.075, 0.165]);
  for (const s of SIDES) (o.eyes ? k.lit : k.add).call(k, ball(0.026, 1), o.eyes || '#1c1a18', [s * 0.075, hy + 0.035, 0.172], [0, 0, 0], [1.2, 0.85, 0.7]);
  if (o.beard) k.add(cone(0.12, 0.3, 8), o.beard, [0, hy - 0.2, 0.1], [2.9, 0, 0], [1, 1, 0.7]);
  if (o.hair) {
    k.add(ball(0.205), o.hair, [0, hy + 0.06, -0.04], [0, 0, 0], [0.96, 1.02, 0.98]).add(cap(0.1, 0.3), o.hair, [0, hy - 0.17, -0.15], [0.12, 0, 0], [1.4, 1, 0.65]);
    for (const s of SIDES) k.add(cap(0.032, 0.26, 6), o.hair, [s * 0.165, hy - 0.12, 0.05]);
  }
  if (o.hood) k.add(lathe([[0.24, hy - 0.26], [0.245, hy - 0.05], [0.235, hy + 0.09], [0.15, hy + 0.23], [0.02, hy + 0.36]], 12), o.hood, [0, 0, -0.075], [-0.04, 0, 0], [1, 1, 0.9]);
  if (o.helm) {
    k.add(lathe([[0.215, hy - 0.02], [0.22, hy + 0.05], [0.185, hy + 0.17], [0.1, hy + 0.245], [0, hy + 0.27]]), o.helm, [0, 0, -0.005]).add(ring(0.216, 0.018), trim, [0, hy, -0.005], [1.571, 0, 0]);
    k.add(box(0.045, 0.19, 0.04), o.helm, [0, hy - 0.03, 0.215]);
    for (const s of SIDES) k.add(box(0.05, 0.2, 0.16), o.helm, [s * 0.18, hy - 0.1, 0.05], [0, s * 0.25, 0]);
  }
  if (o.plume) for (let i = 0; i < 6; i++) k.add(ball(0.075, 1), o.plume, [0, hy + 0.3 - Math.max(0, i - 2) ** 2 * 0.018, 0.12 - i * 0.085], [0, 0, 0], [0.6, 1.2, 1]);
  if (o.ears) for (const s of SIDES) k.add(cone(0.05, 0.27, 6), skin, [s * 0.255, hy + 0.06, -0.03], [-0.2, 0, -s * 1.08], [1, 1, 0.55]);
  if (o.horns) for (const s of SIDES) k.add(cone(0.06, 0.2, 7), o.horns, [s * 0.175, hy + 0.2, 0.02], [0, 0, -s * 0.85]).add(cone(0.042, 0.26, 7), o.horns, [s * 0.255, hy + 0.32, 0.02], [0, 0, -s * 0.1]);
  if (o.jaw) for (const s of SIDES) k.add(cone(0.032, 0.14, 6), '#efe6cf', [s * 0.095, hy - 0.03, 0.2], [0.15, 0, 0]);
}
// Returns { root, legs, arm }. Faces +Z, feet at y = 0, about 1.6 tall.
function person(o) {
  const k = new Kit(), w = o.wide || 1, skin = o.skin, cloth = o.cloth, trim = o.trim || '#caa85a', sleeve = o.sleeve || cloth, hy = 1.36;
  // torso, tunic skirt, belt, neck
  k.add(lathe([[0.17, 0.52], [0.205, 0.64], [0.2, 0.76], [0.25, 0.94], [0.265, 1.05], [0.2, 1.15], [0.09, 1.2], [0.08, 1.3]]), cloth, [0, 0, 0], [0, 0, 0], [w, 1, w * 0.8]);
  k.add(lathe([[0.3, 0.36], [0.31, 0.38], [0.245, 0.52], [0.205, 0.66]], 16), cloth, [0, 0, 0], [0, 0, 0], [w, 1, w * 0.85]);
  k.add(lathe([[0.312, 0.355], [0.318, 0.37], [0.3, 0.41]], 16), trim, [0, 0, 0], [0, 0, 0], [w, 1, w * 0.85]);
  k.add(ring(0.215, 0.032), '#4a3222', [0, 0.65, 0], [1.571, 0, 0], [w, w * 0.84, 1]).add(box(0.1, 0.09, 0.04), trim, [0, 0.65, 0.2 * w]);
  k.add(cyl(0.075, 0.095, 0.16, 8), skin, [0, 1.2, 0]);
  if (o.belly) k.add(ball(0.32), skin, [0, 0.84, 0.1], [0, 0, 0], [w * 0.86, 0.95, 0.95]).add(box(0.07, 0.62, 0.05), '#4a3222', [0, 0.92, 0.34], [-0.32, 0, 0.7]);
  if (o.cape) for (const line of [[[0.44, 0.16], [0.37, 0.5], [0.3, 0.9], [0.2, 1.18]], [[0.19, 1.18], [0.29, 0.9], [0.36, 0.5], [0.43, 0.16]]]) k.add(new THREE.LatheGeometry(line.map(p => new THREE.Vector2(...p)), 12, 1.75, 2.78), o.cape, [0, 0, -0.02], [0.1, 0, 0], [w, 1, w * 0.9]); // outside, then lining
  if (o.cape) k.add(ball(0.045, 1), trim, [0.16 * w, 1.14, 0.15]);
  if (o.plate) {
    k.add(lathe([[0.215, 0.7], [0.265, 0.9], [0.285, 1.04], [0.2, 1.16]]), o.plate, [0, 0, 0.012], [0, 0, 0], [w, 1, w * 0.83]);
    for (const s of SIDES) k.add(ball(0.155), o.plate, [s * 0.32 * w, 1.12, 0], [0, 0, -s * 0.35], [1.05, 0.72, 1]).add(ring(0.145, 0.018, 16), trim, [s * 0.335 * w, 1.08, 0], [1.571, -s * 0.35, 0]);
  }
  if (!o.twin) head(k, o, hy);
  // left arm is part of the body, right arm swings
  const limb = (m, x) => m.add(cap(0.075 * w, 0.17), sleeve, [x, -0.1, 0]).add(cap(0.06 * w, 0.16), o.bracer || '#4a3222', [x, -0.32, 0]).add(ball(0.07 * w, 1), skin, [x, -0.47, 0]);
  const left = new Kit(); limb(left, 0);
  const arm = new Kit(); limb(arm, 0); o.hold?.(arm);
  const body = k.mesh(o.mat), l = at(left.mesh(o.mat), -0.31 * w, 1.09, 0.02), a = at(arm.mesh(o.mat), 0.32 * w, 1.09, 0.02);
  l.rotation.set(-0.35, 0, -0.2); a.rotation.x = -0.9;
  const boots = o.boots || '#3b2c22', legs = SIDES.map(s => at(new Kit().add(cap(0.088 * w, 0.16), o.legs || boots, [0, -0.12, 0]).add(cap(0.075 * w, 0.18), boots, [0, -0.32, 0]).add(ring(0.082 * w, 0.02, 12), trim, [0, -0.2, 0], [1.571, 0, 0]).add(ball(0.1 * w), boots, [0, -0.47, 0.05], [0, 0, 0], [0.85, 0.65, 1.5]).mesh(o.mat), s * 0.12 * w, 0.54, 0));
  const extra = (o.twin ? SIDES : []).map(e => { const t = new Kit(); head(t, { ...o, horns: e > 0 ? o.horns : null, hair: e > 0 ? null : '#2a2320' }, 0.12); const m = at(t.mesh(o.mat), e * 0.25, 1.24, 0.02); m.rotation.set(0, e * 0.25, -e * 0.24); return m; });
  return { root: group(body, l, a, ...legs, ...extra), legs, arm: a };
}
const bow = k => {
  k.add(ring(0.42, 0.024, 18, 2.5), '#e8dcc0', [0, -0.46, -0.06], [0, Math.PI / 2, -1.25 + Math.PI]).add(cyl(0.032, 0.032, 0.16, 8), '#4a3222', [0, -0.88, -0.06], [1.571, 0, 0]);
  k.add(cyl(0.006, 0.006, 0.78, 5), '#fff8e0', [0, -0.59, -0.06], [1.571, 0, 0]).add(cyl(0.012, 0.012, 0.62, 5), '#c9b27c', [0, -0.75, -0.06]).add(cone(0.03, 0.09, 6), '#cdd3d8', [0, -1.08, -0.06], [Math.PI, 0, 0]);
};
const spear = (col, L = 1.7) => k => k.add(cyl(0.022, 0.028, L, 8), '#6b4a2f', [0, -0.46, 0.3], [1.571, 0, 0]).add(cone(0.075, 0.36, 4), col, [0, -0.46, 0.3 + L / 2], [1.571, 0, 0], [1, 1, 0.45]).add(ring(0.035, 0.015, 10), '#caa85a', [0, -0.46, 0.13 + L / 2]);
const club = k => { k.add(lathe([[0.045, -0.5], [0.055, -0.1], [0.15, 0.25], [0.18, 0.42], [0.1, 0.55], [0, 0.57]], 9), '#6d4c30', [0, -0.46, 0.42], [1.571, 0, 0]).add(ring(0.13, 0.025, 14), '#4b4e55', [0, -0.46, 0.6]); for (let i = 0; i < 6; i++) { const a = i * 2.1; k.add(cone(0.035, 0.17, 6), '#d9d0bb', [Math.cos(a) * 0.2, -0.46 + Math.sin(a) * 0.2, 0.66 + i * 0.04], [0, 0, a - 1.571]); } };
const scythe = k => k.add(cyl(0.028, 0.028, 1.8, 8), '#3a3040', [0, -0.46, 0.35], [1.571, 0, 0]).lit(ring(0.5, 0.045, 14, 1.5), '#c9a6ff', [0, -0.5, 1.2], [0, Math.PI / 2, 2.6], [1, 1, 0.5]).add(ball(0.07, 1), '#caa85a', [0, -0.46, 1.2]);
const sword = k => k.add(box(0.035, 0.1, 0.9), '#cdd3d8', [0, -0.46, 0.62]).add(cone(0.05, 0.16, 4), '#cdd3d8', [0, -0.46, 1.13], [1.571, 0, 0], [0.5, 1, 1]).add(box(0.06, 0.28, 0.05), '#caa85a', [0, -0.46, 0.15]).add(ball(0.04, 1), '#caa85a', [0, -0.46, -0.1]);
const axe = k => { k.add(cyl(0.03, 0.035, 1.5, 8), '#3a3040', [0, -0.46, 0.35], [1.571, 0, 0]); for (const s of SIDES) k.add(cyl(0.34, 0.34, 0.05, 18, 1), '#a9b0b5', [0, -0.46 + s * 0.16, 0.95], [0, 0, 1.571], [0.7, 1, 0.8]); k.lit(ring(0.1, 0.03, 12), '#ff6f9c', [0, -0.46, 0.95], [0, 1.571, 0]); };
const staff = col => k => k.add(cyl(0.025, 0.035, 1.5, 7), '#5c4327', [0, -0.46, 0.25], [1.571, 0, 0]).add(ring(0.13, 0.03, 14, 4.6), '#5c4327', [0, -0.46, 1.1], [1.571, 0, 1]).lit(ball(0.09, 1), col, [0, -0.46, 1.1]);

const P = {
  elf: { skin: '#e8b98e', cloth: '#2f6d62', trim: '#cfe6d8', ears: true, hair: '#d9a441', cape: '#1f4a47', boots: '#5a4632', bracer: '#6b5236' },
  human: { skin: '#d6a27c', cloth: '#8e2f2b', trim: '#e9b949', helm: '#a9b0b5', plate: '#a9b0b5', boots: '#3b2c22', bracer: '#a9b0b5' },
  ogre: { skin: '#8d9a55', cloth: '#6a4128', trim: '#d9d0bb', wide: 1.5, jaw: true, belly: true, sleeve: '#8d9a55', legs: '#7b874a', boots: '#5a3a26', bracer: '#5a3a26' },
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
const leaves = (k, x, y, z, r, a = '#4a8a66', b = '#5fa36c') => k.add(ball(r, 1), a, [x, y, z], [x, y, z]).add(ball(r * 0.72, 1), b, [x + r * 0.5, y + r * 0.35, z + r * 0.2], [z, x, y]).add(ball(r * 0.6, 1), a, [x - r * 0.55, y + r * 0.1, z - r * 0.3], [y, z, x]);
const torch = (k, x, y, z) => k.add(cyl(0.025, 0.02, 0.26, 6), WOOD, [x, y, z]).add(cyl(0.05, 0.03, 0.08, 8), IRON, [x, y + 0.14, z]).lit(cone(0.05, 0.18, 6), '#ffb545', [x, y + 0.26, z]);

const BASE = {
  elf: k => { k.add(cyl(0.74, 0.9, 0.24, 18), '#7e8f86', [0, 0.12, 0]).add(ring(0.8, 0.05), '#4f8c5d', [0, 0.25, 0], [1.571, 0, 0]); around(7, (x, z, a, i) => k.add(ball(0.11 + i % 3 * 0.03, 1), i % 2 ? '#5fa36c' : '#4a8a66', [x * 0.84, 0.18, z * 0.84], [a, 0, a], [1.2, 0.8, 1.2])); around(4, (x, z) => k.lit(ball(0.035, 1), '#eaffc4', [x * 0.92, 0.3, z * 0.92]), 0.4); },
  human: k => { k.add(box(1.68, 0.24, 1.68), '#857f70', [0, 0.12, 0]); for (const x of SIDES) for (const z of SIDES) k.add(box(0.4, 0.36, 0.4), '#a9a291', [x * 0.68, 0.19, z * 0.68]); k.add(box(1.36, 0.16, 1.36), '#b5ae9c', [0, 0.36, 0]); for (let i = -1; i <= 1; i++) for (const s of SIDES) k.add(box(0.36, 0.17, 0.08), '#9a9484', [i * 0.38, 0.27, s * 0.83]).add(box(0.08, 0.17, 0.36), '#9a9484', [s * 0.83, 0.27, i * 0.38]); },
  ogre: k => { k.add(cyl(0.78, 0.96, 0.3, 11), '#71563f', [0, 0.15, 0]); around(9, (x, z, a, i) => k.add(ball(0.17 + i % 3 * 0.035, 0), i % 2 ? '#8d8a83' : '#77736b', [x * 0.84, 0.13, z * 0.84], [a, i, 0])); around(6, (x, z) => k.add(cone(0.065, 0.46, 7), '#d9d0bb', [x * 0.88, 0.4, z * 0.88], [z * 0.5, 0, -x * 0.5]), 0.3); },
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
    k.add(cyl(0.72, 0.78, 0.18, 14), '#8a6b4c', [0, 0.38, 0]); around(3, (x, z) => k.add(cyl(0.04, 0.05, 1.05, 7), WOOD, [x * 0.82, 0.8, z * 0.82]).add(ball(0.15), BONE, [x * 0.82, 1.36, z * 0.82]).add(box(0.14, 0.08, 0.13), BONE, [x * 0.86, 1.25, z * 0.86]), 2.1);
    return [Object.assign(person({ ...P.ogre, skin: '#a3834e', sleeve: '#a3834e', legs: '#8f7244', cloth: '#4e3a4e', horns: BONE, plate: IRON, hold: club }), { scale: 1.2 }), 0.47];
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
    return [{ ...person({ ...P.ogre, skin: '#6f9a8a', sleeve: '#6f9a8a', legs: '#5f8577', cloth: '#54406a', cape: '#8a5a3a', beard: '#e8e2d0', horns: BONE, eyes: '#8fe6ff', hold: staff('#8fe6ff') }), scale: 0.95 }, 0.72];
  },
  wisp(k) {
    k.add(cap(0.075, 1.7, 7), '#352c40', [-0.36, 1.25, 0], [0, 0, 0.06]).add(ring(0.36, 0.05, 18, 2.6), '#352c40', [-0.06, 2.1, 0], [0, 0, 0.4]).add(cone(0.09, 0.4, 6), '#352c40', [-0.52, 1.8, 0], [0, 0, 1]).add(cone(0.07, 0.36, 6), '#352c40', [-0.36, 1.2, 0.18], [1, 0, 0]);
    around(3, (x, z, a, i) => k.add(box(0.26, 0.42 + i * 0.08, 0.1), '#665a75', [x * 0.5, 0.58, z * 0.5], [0.1, a, 0.1]).add(cyl(0.13, 0.13, 0.1, 14), '#665a75', [x * 0.5, 0.8 + i * 0.04, z * 0.5], [1.671, 0, -a]), 0.6);
    const h = new Kit().add(lathe([[0.28, 0.24], [0.2, 0.36], [0.05, 0.46]], 8), '#352c40').add(lathe([[0.1, -0.42], [0.23, -0.32], [0.25, -0.26]], 8), '#352c40').add(ring(0.06, 0.018, 12), '#caa85a', [0, 0.52, 0]).lit(ball(0.17), '#8ff0d8', [0, -0.03, 0], [0, 0, 0], [1, 1.25, 1]).lit(cone(0.09, 0.22, 8), '#d6fff4', [0, 0.15, 0]);
    around(6, (x, z) => h.add(cyl(0.014, 0.014, 0.52, 5), '#352c40', [x * 0.24, 0, z * 0.24]));
    return [{ root: at(h.mesh(), 0.22, 0, 0), bob: true }, 1.72];
  },
  bone(k) {
    wall(k, 0.56, 0.4, 0.38, 2, 0.3, 7, GRIM); around(4, (x, z) => k.add(ball(0.11), BONE, [x * 0.68, 0.44, z * 0.68]).lit(ball(0.024, 1), '#c9a6ff', [x * 0.78 - z * 0.04, 0.46, z * 0.78 + x * 0.04]).lit(ball(0.024, 1), '#c9a6ff', [x * 0.78 + z * 0.04, 0.46, z * 0.78 - x * 0.04]), 0.785);
    const h = new Kit(); for (let i = 0; i < 9; i++) h.add(ball(0.1 - i * 0.003, 1), i % 2 ? BONE : '#c8bfa8', [0, 0.1, -0.55 + i * 0.16], [0, 0, 0], [1, 0.9, 0.95]);
    h.add(ball(0.23), BONE, [0, 0.34, -0.45]).add(box(0.24, 0.12, 0.2), BONE, [0, 0.2, -0.3]).lit(cone(0.08, 0.36, 6), '#c9a6ff', [0, 0.24, 0.95], [1.571, 0, 0]).add(cyl(0.02, 0.02, 1.3, 6), '#352c40', [0, 0.24, 0.2], [1.571, 0, 0]);
    for (const s of SIDES) { h.add(cap(0.055, 0.45), BONE, [s * 0.3, 0.14, 0.58], [0, 0, -s * 1.7]).add(cone(0.05, 0.6, 8), BONE, [s * 0.74, 0.16, 0.42], [-0.95, 0, -s * 1.45]).add(cyl(0.008, 0.008, 1.05, 4), '#c9a6ff', [s * 0.48, 0.2, -0.05], [1.571, 0, -s * 0.9 * 1.05]).lit(ball(0.05, 1), '#c9a6ff', [s * 0.085, 0.37, -0.25]); for (const z of [-0.2, 0.02, 0.24, 0.42]) h.add(cone(0.028, 0.34, 6), '#c8bfa8', [s * 0.17, 0.22, z], [0, 0, -s * 0.8]); }
    return [{ root: h.mesh() }, 1.14];
  },
  hex(k) {
    wall(k, 0.5, 0.36, 0.38, 4, 0.3, 6, GRIM); around(4, (x, z, a) => k.lit(box(0.06, 0.34, 0.03), '#ff6f9c', [x * 0.52, 1, z * 0.52], [0, a, 0.3])); around(5, (x, z, a, i) => k.add(cyl(0.05, 0.06, 0.18 + i % 3 * 0.07, 9), '#e8dfca', [x * 0.62, 0.48, z * 0.62]).lit(cone(0.025, 0.09, 6), '#ffb545', [x * 0.62, 0.64 + i % 3 * 0.035, z * 0.62]), 0.4);
    const h = new Kit().add(ball(0.42), '#6b5e7a', [0, 0.4, 0], [0, 0, 0], [0.95, 1.1, 0.85]).add(box(0.6, 0.12, 0.2), '#54495f', [0, 0.6, 0.28]).add(ball(0.22), '#7b6d8c', [0, 0.14, 0.18], [0, 0, 0], [1.2, 0.8, 1]).lit(ring(0.13, 0.025, 14, 3.14), '#ff6f9c', [0, 0.14, 0.4]);
    for (const x of [-0.08, 0, 0.08]) h.add(cone(0.028, 0.09, 5), BONE, [x, 0.21, 0.42], [3.14, 0, 0]);
    for (const s of SIDES) h.lit(ball(0.085, 1), '#ff6f9c', [s * 0.16, 0.46, 0.33], [0, 0, s * 0.3], [1.3, 0.7, 0.5]).add(cone(0.11, 0.4, 8), '#231a31', [s * 0.36, 0.86, 0], [0, 0, -s * 0.75]).add(cone(0.075, 0.42, 8), '#231a31', [s * 0.5, 1.14, 0], [0, 0, s * 0.1]).add(ring(0.08, 0.018, 14), '#caa85a', [s * 0.42, 0.3, 0.05], [0, 1.571, 0]);
    return [{ root: h.mesh() }, 1.58];
  },
  reaper(k) {
    k.add(cyl(0.5, 0.64, 0.2, 6), '#54495f', [0, 0.46, 0]); around(3, (x, z, a) => k.add(lathe([[0.1, 0.36], [0.07, 0.9], [0.11, 1]], 6), '#453c54', [x * 0.76, 0, z * 0.76]).lit(ball(0.09, 1), '#c9a6ff', [x * 0.76, 1.13, z * 0.76]).lit(cone(0.05, 0.2, 6), '#e6d6ff', [x * 0.76, 1.25, z * 0.76]), 0.52);
    return [{ ...person({ ...P.veil, hood: '#231a31', horns: null, skin: BONE, eyes: '#c9a6ff', hold: scythe }), scale: 1.15 }, 0.56];
  },
  banshee(k) {
    k.add(lathe([[0.56, 0.36], [0.4, 0.6], [0.24, 1.2], [0.2, 1.75], [0.36, 1.92]], 8), '#51475e'); around(4, (x, z) => k.add(cone(0.08, 1, 6), '#2d2538', [x * 0.5, 0.85, z * 0.5], [z * -0.25, 0, x * 0.25]).add(cone(0.055, 0.42, 6), '#2d2538', [x * 0.38, 2.05, z * 0.38], [z * 0.3, 0, -x * 0.3])); around(3, (x, z) => k.lit(ring(0.09, 0.02, 14), '#9cf5e0', [x * 0.27, 1.3, z * 0.27], [0, Math.atan2(x, z), 0]), 0.6);
    const h = new Kit(); robe(h, '#b7d6dc'); h.add(ball(0.17), '#dcebee', [0, 1.02, 0.04], [0, 0, 0], [0.9, 1.15, 1]).lit(ball(0.05, 1), '#0f2a2a', [0, 0.94, 0.19], [0, 0, 0], [0.9, 1.7, 0.5]);
    for (let i = 0; i < 7; i++) h.add(cone(0.06, 0.8, 6), '#8fb6c0', [-0.18 + i * 0.06, 1.02 - Math.abs(i - 3) * 0.03, -0.24], [-1.15 - (i % 2) * 0.25, 0, (i - 3) * 0.12]);
    for (const s of SIDES) h.lit(ball(0.034, 1), '#9cf5e0', [s * 0.07, 1.06, 0.18]).add(cap(0.045, 0.42, 7), '#b7d6dc', [s * 0.3, 0.92, 0.12], [0.4, 0, -s * 2.2]).add(ball(0.055, 1), '#dcebee', [s * 0.47, 1.1, 0.03]);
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
  const k = new Kit().add(ball(0.2), '#8a5f38', [0, 0.05, 0], [0.5, 0, 0], [0.95, 1.05, 1.5]).add(ball(0.17), '#efe0c0', [0, 0.06, 0.1], [0, 0, 0], [0.9, 1.1, 0.9]).add(ball(0.13), '#6b4526', [0, 0.33, 0.2]).add(cone(0.05, 0.16, 7), '#e9b949', [0, 0.3, 0.36], [1.9, 0, 0]);
  for (const s of SIDES) k.add(ball(0.2), '#6b4526', [s * 0.19, 0.08, -0.08], [0.6, 0, s * 0.12], [0.35, 0.8, 1.7]).lit(ball(0.026, 1), '#ffe45e', [s * 0.09, 0.37, 0.29]).add(cyl(0.025, 0.03, 0.18, 6), '#e9b949', [s * 0.08, -0.2, 0.05]);
  for (let i = -1; i <= 1; i++) k.add(box(0.1, 0.025, 0.4), '#6b4526', [i * 0.07, -0.08, -0.42], [0.3, i * -0.2, 0]);
  return k;
}
// The hawk in flight, used as a projectile.
export const makeHawkShot = () => { const k = new Kit().add(ball(0.15), '#8a5f38', [0, 0, 0], [0, 0, 0], [0.8, 0.8, 1.9]).add(ball(0.1), '#6b4526', [0, 0.04, 0.3]).add(cone(0.04, 0.13, 6), '#e9b949', [0, 0.02, 0.43], [1.7, 0, 0]).add(box(0.2, 0.02, 0.3), '#6b4526', [0, 0, -0.38]); for (const s of SIDES) k.add(box(0.5, 0.025, 0.26), '#8a5f38', [s * 0.33, 0.08, 0.02], [0, s * 0.35, s * 0.35]).add(box(0.36, 0.02, 0.18), '#6b4526', [s * 0.68, 0.18, -0.12], [0, s * 0.8, s * 0.15]); return k.mesh().children[0].geometry; };
export function makeTower(type, clan) {
  const k = new Kit(); BASE[clan](k);
  const [h, y] = TOWER[type](k);
  const head = group(h.root); head.position.y = y; if (h.scale) head.scale.setScalar(h.scale);
  const root = group(k.mesh(solidMat, 0.7), head);
  root.userData = { head, arm: h.arm, spin: h.spin, bob: h.bob, y, muzzle: y + (h.arm ? 1 : 0.4) };
  return root;
}
// Ring of crystals that shows a tower has ascended.
export function makeCrest(tier, color, path) {
  const k = new Kit(), n = tier * 4;
  if (path === 0) around(3, (x, z, a) => k.lit(ring(0.13, 0.025, 14), color, [x * 1.04, 0.72, z * 1.04], [0, a, 0])); // each path has its own mark
  if (path === 1) around(3, (x, z, a) => k.lit(cone(0.1, 0.34, 4), color, [x * 1.04, 0.74, z * 1.04], [0, a, 0], [1, 1, 0.35]).lit(cone(0.1, 0.12, 4), color, [x * 1.04, 0.51, z * 1.04], [3.1416, a, 0], [1, 1, 0.35]));
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; k.lit(gem(0.1), color, [Math.sin(a) * 1.02, 0.35, Math.cos(a) * 1.02], [0, a, 0], [0.8, tier > 1 ? 2.4 : 1.5, 0.8]); }
  return k.mesh();
}

/* ---------- creeps ---------- */
function beast(o) {
  const k = new Kit(), L = o.long || 1, h = o.leg || 0.5, y = h + 0.22, c = o.fur, chest = o.chest || c;
  k.add(ball(0.33), c, [0, y, -0.32 * L], [0, 0, 0], [0.82, 0.9, 1.05 * L]).add(cap(0.27, 0.5 * L, 12), c, [0, y + 0.02, 0], [1.571, 0, 0], [0.95, 1, 1]).add(ball(0.36), chest, [0, y + 0.04, 0.28 * L], [0, 0, 0], [0.85, 1, 0.95]);
  for (const s of SIDES) k.add(ball(0.2), c, [s * 0.17, y - 0.06, -0.36 * L], [0.3, 0, 0], [0.7, 1.25, 1]).add(ball(0.18), chest, [s * 0.18, y - 0.08, 0.32 * L], [0, 0, 0], [0.7, 1.25, 0.9]);
  const hy = y + (o.neck || 0.2), hz = 0.62 * L + (o.neck ? 0.1 : 0.05);
  k.add(cap(o.neck ? 0.14 : 0.2, (o.neck || 0) + 0.1), o.neck ? c : chest, [0, y + (o.neck || 0.16) / 2 + 0.06, 0.5 * L], [o.neck ? 0.5 : 0.9, 0, 0]);
  k.add(ball(0.215), c, [0, hy, hz], [0, 0, 0], [0.92, 0.92, 1.05]).add(cap(0.095, 0.2), o.snout || c, [0, hy - 0.05, hz + 0.22], [1.45, 0, 0], [1.05, 1, 0.9]).add(box(0.13, 0.05, 0.24), '#3a2320', [0, hy - 0.135, hz + 0.2], [0.18, 0, 0]).add(ball(0.045, 1), '#221a1a', [0, hy - 0.02, hz + 0.42]);
  for (const s of SIDES) {
    k.add(cone(0.075, o.ear || 0.2, 7), c, [s * 0.135, hy + 0.22, hz - 0.06], [-0.15, 0, -s * 0.3], [1, 1, 0.55]).lit(ball(0.034, 1), o.eye || '#ffcf5a', [s * 0.115, hy + 0.06, hz + 0.175]).add(box(0.1, 0.035, 0.08), c, [s * 0.11, hy + 0.11, hz + 0.165], [0.2, 0, -s * 0.35]);
    if (o.tusk) k.add(cone(0.042, 0.26, 7), BONE, [s * 0.125, hy - 0.02, hz + 0.33], [0.5, 0, -s * 0.25]); else if (!o.antler) k.add(cone(0.018, 0.07, 5), BONE, [s * 0.055, hy - 0.13, hz + 0.32], [3.14, 0, 0]);
    if (o.antler) antler(k, s, hy + 0.2, hz - 0.05, o.antler, 1);
  }
  if (o.mane) for (let i = 0; i < 8; i++) for (const s of [-1, 0, 1]) k.add(cone(0.075, 0.3, 6), o.mane, [s * 0.09, y + 0.33 - i * 0.015 - Math.abs(s) * 0.04, 0.5 * L - i * 0.14 * L], [-0.75, 0, -s * 0.4]);
  k.add(cap(o.tailW || 0.07, (o.tail || 0.6) * 0.7), o.tailC || c, [0, y + 0.04, -0.62 * L - (o.tail || 0.6) * 0.4], [-1.95, 0, 0]).add(cone((o.tailW || 0.07) * 0.98, (o.tail || 0.6) * 0.4, 8), o.tailC || c, [0, y - 0.1 * (o.tail || 0.6), -0.62 * L - (o.tail || 0.6) * 0.9], [-1.95, 0, 0]);
  const lc = o.legC || c, legs = [[-1, 1], [1, -1], [1, 1], [-1, -1]].map(([s, f]) => at(new Kit().add(lathe([[0.045, -h - 0.06], [0.045, -h * 0.55], [0.075, -h * 0.35], [0.1, 0.02]], 8), lc).add(ball(0.075, 1), o.hoof || lc, [0, -h - 0.07, 0.035], [0, 0, 0], [0.95, 0.65, 1.35]).mesh(), s * 0.19, h + 0.12, f * 0.36 * L));
  return { root: group(k.mesh(), ...legs), legs };
}
function antler(k, s, y, z, col, m) {
  k.add(cyl(0.022 * m, 0.04 * m, 0.6 * m, 7), col, [s * 0.24 * m, y + 0.25 * m, z], [0, 0, -s * 0.6]);
  for (const [t, a] of [[0.18, 0.2], [0.34, -0.1], [0.44, -1.2]]) k.add(cone(0.026 * m, 0.34 * m, 7), col, [s * (0.1 + t * 0.75) * m, y + (t + 0.14) * m, z + 0.04], [0.3, 0, -s * a]);
}
function flyer(o) {
  const k = new Kit().add(ball(0.22), o.fur, [0, 0, 0], [0, 0, 0], [0.85, 0.85, 1.6]).add(ball(0.17), o.fur, [0, 0.1, 0.38]).add(ball(0.16), o.wing, [0, -0.07, 0.12], [0, 0, 0], [0.8, 0.7, 1.2]);
  if (o.beak) { k.add(cone(0.065, 0.28, 7), '#c9973f', [0, 0.07, 0.62], [1.7, 0, 0]); for (let i = -2; i <= 2; i++) k.add(box(0.09, 0.022, 0.42), o.fur, [i * 0.06, 0, -0.52 + Math.abs(i) * 0.03], [0, -i * 0.13, 0]); }
  else k.add(ball(0.08, 1), '#8a5f70', [0, 0.05, 0.53]);
  for (const s of SIDES) { k.lit(ball(0.034, 1), '#ff5d47', [s * 0.085, 0.16, 0.5]); if (!o.beak) k.add(cone(0.075, 0.28, 7), o.fur, [s * 0.1, 0.3, 0.36], [0, 0, -s * 0.25], [1, 1, 0.5]).add(cone(0.016, 0.07, 5), BONE, [s * 0.035, -0.02, 0.57], [3.14, 0, 0]); }
  const wings = SIDES.map(s => {
    const w = new Kit().add(cap(0.035, 0.85, 7), o.fur, [s * 0.46, 0.02, 0.16], [0, s * 0.12, 1.571]);
    for (let i = 0; i < 6; i++) { const x = 0.12 + i * 0.165, d = o.beak ? 0.44 - i * 0.012 : 0.46 - (i % 2) * 0.1 - i * 0.025; w.add(box(0.2, 0.022, d), i % 2 ? o.wing : o.beak ? o.fur : o.wing, [s * x, -0.004 * i, 0.16 - d / 2 - i * 0.012], [0, -s * i * 0.07, 0]); }
    return at(w.mesh(), s * 0.12, 0.05, 0.05);
  });
  return { root: group(k.mesh(), ...wings), wings };
}
function crawler(o) {
  const s2 = o.shell2 || o.shell, k = new Kit().add(ball(0.4), o.shell, [0, 0.52, -0.42], [0.15, 0, 0], [1, 0.82, 1.12]).add(ball(0.25), s2, [0, 0.45, 0.13], [0, 0, 0], [1, 0.85, 1.05]).add(ball(0.13), s2, [0, 0.43, 0.34]);
  for (let i = 0; i < 3; i++) k.add(ring(0.36 - i * 0.05, 0.02, 20), s2, [0, 0.54 + i * 0.02, -0.38 - i * 0.16], [0.15, 0, 0], [1, 0.82, 1]);
  for (const s of SIDES) { for (const [e, y, z] of [[0.04, 0.53, 0.43], [0.1, 0.55, 0.38], [0.13, 0.49, 0.4]]) k.lit(ball(0.03, 1), o.eye, [s * e, y, z]); k.add(cone(0.035, 0.17, 6), '#221a22', [s * 0.06, 0.3, 0.45], [2.8, 0, s * 0.2]); }
  if (o.mark) k.lit(gem(0.12), o.mark, [0, 0.85, -0.45], [0, 0, 0], [1, 0.4, 1.4]);
  if (o.sting) {
    for (let i = 0; i < 7; i++) { const a = i * 0.42; k.add(ball(0.145 - i * 0.01, 1), i % 2 ? s2 : o.shell, [0, 0.62 + Math.sin(a * 0.62) * 0.82, -0.78 - Math.sin(a) * 0.3 + i * 0.045], [0, 0, 0], [1, 0.9, 1]); }
    k.lit(cone(0.07, 0.3, 8), '#c4ff5e', [0, 1.43, -0.52], [1.9, 0, 0]);
    for (const s of SIDES) k.add(cap(0.06, 0.4), s2, [s * 0.36, 0.4, 0.5], [1.571, 0, -s * 0.3]).add(ball(0.13), o.shell, [s * 0.32, 0.42, 0.8], [0, 0, 0], [0.9, 0.75, 1.2]).add(cone(0.055, 0.28, 7), o.shell, [s * 0.38, 0.42, 1.02], [1.571, 0, s * 0.2]).add(cone(0.04, 0.24, 7), s2, [s * 0.25, 0.42, 1], [1.571, 0, -s * 0.25]);
  }
  const lc = o.legC || s2, legs = []; for (const s of SIDES) for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.5; legs.push(at(new Kit().add(cap(0.04, 0.42, 7), lc, [s * 0.24, 0.14, 0], [0, 0, -s * 1.05]).add(ball(0.05, 1), lc, [s * 0.46, 0.26, 0]).add(cone(0.038, 0.62, 7), lc, [s * 0.52, -0.02, 0], [3.14, 0, -s * 0.2]).mesh(), s * 0.16, 0.34, 0.05 - (i - 1) * 0.14)); legs.at(-1).rotation.y = s * a; }
  return { root: group(k.mesh(), ...legs), legs, crawl: true };
}
// Azhgar: a winged fire lord with glowing cracks and a burning sword.
function tyrant() {
  const p = person({ ...P.veil, wide: 1.35, skin: '#3a2226', cloth: '#2a1a1c', sleeve: '#3a2226', trim: '#c79a45', horns: '#e8dcc0', eyes: '#ffcf5a', plate: '#3d3a46', cape: null, hold: k => k.add(box(0.06, 0.3, 0.08), '#c79a45', [0, -0.46, 0.15]).lit(box(0.05, 0.17, 1.15), '#ff7a2a', [0, -0.46, 0.75]).lit(cone(0.09, 0.3, 4), '#ffcf5a', [0, -0.46, 1.42], [1.571, 0, 0], [0.4, 1, 1]) });
  const k = new Kit();
  for (const s of SIDES) {
    k.add(cap(0.05, 0.9), '#2a1a1c', [s * 0.55, 1.5, -0.3], [-0.2, 0, -s * 0.95]).add(cap(0.035, 0.8), '#2a1a1c', [s * 1.15, 1.45, -0.38], [0, 0, s * 0.5]).add(cone(0.05, 0.22, 7), '#e8dcc0', [s * 0.97, 1.88, -0.34]);
    for (let i = 0; i < 5; i++) k.add(box(0.27, 0.85 - i * 0.05, 0.025), i % 2 ? '#7a2418' : '#94301c', [s * (0.3 + i * 0.22), 1.02 + i * 0.09, -0.32 - i * 0.015], [0.08, 0, s * 0.1]);
  }
  for (const [x, y, a] of [[-0.12, 0.98, 0.5], [0.1, 0.88, -0.6], [0, 1.06, 0.1], [-0.2, 0.5, 0.3], [0.22, 0.48, -0.3]]) k.lit(box(0.035, 0.2, 0.04), '#ff7a2a', [x, y, 0.285], [-0.1, 0, a]);
  around(5, (x, z, a, i) => k.lit(cone(0.05, 0.24 + i % 2 * 0.1, 6), i % 2 ? '#ffcf5a' : '#ff7a2a', [x * 0.13, 1.68, z * 0.13 - 0.03]));
  p.root.add(k.mesh());
  return p;
}
function snake(o) {
  const segs = []; for (let i = 0; i < 12; i++) { const k = new Kit(), r = 0.27 * (1 - (i / 12.5) ** 1.6); k.add(ball(r), i % 2 ? o.a : o.b, [0, r * 0.92, 0], [0, 0, 0], [1, 0.9, 1.3]).add(ball(r * 0.85), '#cfc79a', [0, r * 0.7, 0], [0, 0, 0], [0.9, 0.85, 1.2]); if (o.fin) k.add(cone(0.075, 0.36 - i * 0.015, 6), o.fin, [0, r * 1.8 + 0.08, 0], [-0.5, 0, 0], [0.4, 1, 1]); segs.push(at(k.mesh(), 0, 0, -i * 0.26)); }
  const h = new Kit().add(lathe([[0.22, 0], [0.19, 0.3], [0.17, 0.62]], 12), o.a, [0, 0.12, 0.05], [0.28, 0, 0]).add(ball(0.23), o.b, [0, 0.74, 0.32], [0.1, 0, 0], [1, 0.72, 1.3]).add(ball(0.16), o.b, [0, 0.7, 0.55], [0, 0, 0], [0.95, 0.6, 1.1]).add(box(0.2, 0.05, 0.36), '#5a2a30', [0, 0.6, 0.48], [0.12, 0, 0]);
  if (!o.fin) h.add(ball(0.24), o.a, [0, 0.52, 0.14], [0.2, 0, 0], [1.5, 1.25, 0.5]);
  for (const s of SIDES) { h.lit(ball(0.042, 1), '#ffe45e', [s * 0.15, 0.81, 0.47]).add(cone(0.024, 0.13, 6), BONE, [s * 0.09, 0.58, 0.66], [3.14, 0, 0]).lit(cyl(0.008, 0.008, 0.22, 4), '#ff5d6a', [s * 0.02, 0.62, 0.78], [1.571, 0, -s * 0.15]); if (o.fin) h.add(cone(0.1, 0.52, 7), o.fin, [s * 0.27, 0.82, 0.12], [-0.7, 0, -s * 1], [1, 1, 0.35]).add(cone(0.05, 0.34, 7), BONE, [s * 0.1, 0.96, 0.18], [-0.8, 0, -s * 0.2]); }
  if (o.crown) { h.lit(gem(0.09), o.crown, [0, 0.98, 0.42], [0, 0, 0], [0.8, 1.6, 0.8]); for (const s of SIDES) { antler(h, s, 0.92, 0.2, '#e8f4e4', 0.8); h.add(ball(0.05, 1), o.crown, [s * 0.2, 0.62, 0.4]); } around(7, (x, z) => h.add(cone(0.05, 0.3, 6), o.fin, [x * 0.24, 0.42, 0.1 + z * 0.2], [z * 1.1, 0, -x * 1.1], [1, 1, 0.5])); }
  segs[0].add(h.mesh());
  return { root: group(...segs), segs };
}
function spectre(o) {
  const k = new Kit(); robe(k, o.robe, 0.06);
  k.add(lathe([[0.3, 0.78], [0.25, 1], [0.16, 1.12]], 14), o.robe).add(lathe([[0.2, 1.02], [0.255, 1.18], [0.25, 1.32], [0.15, 1.5], [0.02, 1.62]], 12), o.robe, [0, 0, -0.05]).add(ball(0.18), '#141020', [0, 1.27, 0.09]);
  for (const s of SIDES) { k.lit(ball(0.038, 1), o.eye, [s * 0.07, 1.3, 0.255]).add(cap(0.07, 0.34), o.robe, [s * 0.29, 0.98, 0.18], [1.1, 0, s * 0.15]).add(cone(0.1, 0.36, 8), o.robe, [s * 0.32, 0.82, 0.34], [0.3, 0, 0]); for (let i = 0; i < 3; i++) k.add(cone(0.014, 0.14, 5), BONE, [s * 0.32 + (i - 1) * 0.04, 0.96, 0.46], [1.9, 0, 0]); if (o.antler) antler(k, s, 1.44, 0, o.antler, 1.1); }
  if (o.heart) k.lit(gem(0.13), o.heart, [0, 0.9, 0.24]).add(ring(0.2, 0.02, 20), BONE, [0, 0.9, 0.23]);
  return { root: group(k.mesh(o.antler ? solidMat : ghostMat)), float: true };
}
const CREEP = {
  rat: () => beast({ fur: '#7b6a5d', leg: 0.22, ear: 0.16, tail: 0.95, tailW: 0.05, tailC: '#c98f86', snout: '#c98f86', eye: '#ff6a4d' }),
  wolf: () => beast({ fur: '#6d747d', chest: '#8f969c', leg: 0.55, long: 1.1, tail: 0.75, tailW: 0.13, mane: '#4d535b' }),
  boar: () => beast({ fur: '#5d4333', chest: '#4a3428', leg: 0.32, tusk: true, mane: '#2f211a', snout: '#a5776a', tail: 0.3 }),
  stag: () => beast({ fur: '#77705a', chest: '#8f866c', leg: 0.8, neck: 0.55, antler: '#cfc6a8', tail: 0.2, hoof: '#2f2a24', eye: '#b7ff6a' }),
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
  ithrune: () => snake({ a: '#4b3a78', b: '#6a56a0', fin: '#7fe0c8', crown: '#9cf5e0' }),
  grull: () => person({ ...P.ogre, twin: true, wide: 1.7, skin: '#7f8f86', sleeve: '#7f8f86', legs: '#6c7b72', cloth: '#5a2a24', plate: IRON, horns: BONE, eyes: '#ffcf5a', cape: '#3a2a22', hold: club }),
  azhgar: tyrant,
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
const only = (k, shade) => k.mesh(plantMat, shade).children[0].geometry;
export const makeTree = t => {
  const k = new Kit().add(lathe([[0.24, 0], [0.13, 0.22], [0.09, 1]], 8), t.trunk);
  if (t.dead) { k.add(cap(0.075, 0.7, 7), t.trunk, [0.04, 1.2, 0], [0, 0, -0.1]); around(6, (x, z, a, i) => k.add(cone(0.055, 0.9, 6), t.trunk, [x * 0.32, 1.1 + i * 0.13, z * 0.32], [z * 0.85, 0, -x * 0.85]).add(cone(0.028, 0.45, 5), t.trunk, [x * 0.55, 1.42 + i * 0.13, z * 0.55], [z * 0.2, 0, -x * 0.2])); }
  else if (t.round) { k.add(ball(0.6, 1), t.leaf, [0, 1.45, 0]); around(6, (x, z, a, i) => k.add(ball(0.36 + i % 3 * 0.05, 1), i % 2 ? t.leaf2 : t.leaf, [x * 0.46, 1.25 + i % 3 * 0.24, z * 0.46], [a, i, 0])); k.add(ball(0.36, 1), t.leaf2, [0.05, 1.95, 0]); }
  else for (let i = 0; i < 5; i++) { const r = 0.86 - i * 0.15, y = 0.62 + i * 0.4; k.add(lathe([[r * 0.35, y + 0.06], [r, y - 0.04], [r * 0.62, y + 0.2], [0.03, y + 0.72 - i * 0.03]], 9), i % 2 ? t.leaf2 : t.leaf, [0, 0, 0], [0, i * 0.4, 0]); }
  return only(k, 1);
};
export const makeRock = c => only(new Kit().add(ball(0.6, 1), c, [0, 0.16, 0], [0.3, 0.5, 0], [1.05, 0.72, 0.9]).add(ball(0.34, 1), c, [0.5, 0.08, 0.25], [1, 0, 0], [1, 0.8, 1]).add(ball(0.26, 0), c, [-0.42, 0.06, 0.3], [0, 1, 0]), 0.5);
export const makePebble = c => only(new Kit().add(ball(0.6, 1), c, [0, 0.16, 0], [0.3, 0.5, 0], [1.1, 0.7, 0.9]), 0.4);
export const makeTuft = t => { const k = new Kit(); around(6, (x, z, a, i) => k.add(cone(0.035, 0.36 + i % 3 * 0.1, 4), i % 2 ? t.leaf2 : t.leaf, [x * 0.09, 0.17, z * 0.09], [z * 0.35, 0, -x * 0.35])); return only(k, 0.25); };
export const makeFlower = t => { const k = new Kit().add(cyl(0.015, 0.02, 0.26, 4), t.leaf2, [0, 0.13, 0]).add(ball(0.045, 0), '#fff2b0', [0, 0.29, 0]); around(5, (x, z) => k.add(ball(0.05, 0), t.flower, [x * 0.075, 0.27, z * 0.075], [0, 0, 0], [1, 0.5, 1])); return only(k); };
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
export function makeCave() {
  const k = new Kit();
  for (let i = 0; i < 11; i++) { const a = i / 10 * Math.PI; k.add(ball(0.95 + i % 3 * 0.13, 1), i % 2 ? '#57525a' : '#66606a', [i % 2 * 0.2, Math.sin(a) * 2.35, Math.cos(a) * 2.2], [i, i * 2, 0], [1.1, 1, 0.9]); }
  for (const [y, z, l] of [[1.75, -0.7, 0.7], [1.95, 0, 0.9], [1.75, 0.7, 0.65], [1.5, 1.05, 0.4]]) k.add(cone(0.16, l, 7), '#57525a', [0.75, y - l * 0.3, z], [3.14, 0, 0]);
  k.add(ball(2.4, 2), '#4d4852', [-3.1, 0.7, 0], [0, 0, 0], [1.1, 1, 1.1]).add(ball(1.2, 1), '#57525a', [-2, 0.3, 2.3]).add(ball(1.1, 1), '#66606a', [-2.2, 0.3, -2.4]).lit(cyl(1.75, 1.75, 0.05, 24), '#d8453c', [0.35, 0.8, 0], [0, 0, 1.571]).add(cyl(1.5, 1.5, 0.05, 24), '#170f14', [0.42, 0.8, 0], [0, 0, 1.571]);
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
