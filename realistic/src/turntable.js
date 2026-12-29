// The wheel lying on the ground of the clan screen: iron tyre, oak rim, six spokes, a fire in the hub, and one tower of each clan between the spokes.
import * as THREE from 'three';
import { Kit, cyl, ring, lathe, ball, tinge, makeTower } from './models.js';
import { KIND, solidMat } from './surface.js';
import { CLANS } from './data.js';

export const IDS = Object.keys(CLANS), TURN = Math.PI * 2 / IDS.length, FACE = { elf: 'longwatch', human: 'lancer', ogre: 'shaman', veil: 'headsman', mage: 'vial', dwarf: 'smith' }, SIZE = { elf: 0.74 };
export const RIM = 6.5, STAND = 4.4, DECK = 0.36; // radius of the wheel, how far out the towers stand, height of the floor
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), polar = (r, a) => [Math.sin(a) * r, Math.cos(a) * r];

function wheel() {
  const k = new Kit(KIND.wood).add(lathe([[5.6, 0], [5.6, DECK + 0.1], [6.2, DECK + 0.1], [6.2, 0]], 64), '#7a5638').add(cyl(5.65, 5.65, 0.1, 64), '#2a1f1a', [0, 0.12, 0]);
  for (let i = 0; i < IDS.length; i++) {
    const a = i * TURN, b = a + TURN / 2, color = CLANS[IDS[i]].color;
    for (let n = 0; n < 9; n++) { const r = 1.75 + n * 0.43, w = 2 * (r - 0.1) * Math.tan(TURN / 2) - 0.75, [x, z] = polar(r, a); k.add(box(w, 0.1, 0.39), tinge(n % 2 ? '#6e4d35' : '#7d5a3e', color, 0.3), [x, DECK - 0.05 - (n * 7 % 3) * 0.008, z], [0, a, 0]); } // planks, stained in the clan's colour
    const [sx, sz] = polar(3.5, b); k.add(box(0.5, 0.26, 4.5), '#5b3e2a', [sx, DECK + 0.02, sz], [0, b, 0]);
    k.kind = KIND.metal; for (const r of [2, 5.3]) { const [x, z] = polar(r, b); k.add(box(0.58, 0.3, 0.3), '#4b4e55', [x, DECK + 0.03, z], [0, b, 0]); for (const s of [-0.18, 0.18]) k.add(ball(0.05, 1), '#8b8f94', [x + Math.cos(b) * s, DECK + 0.18, z - Math.sin(b) * s]); }
    for (let n = 0; n < 4; n++) { const [x, z] = polar(5.9, a + (n - 1.5) * TURN / 4); k.add(ball(0.075, 1), '#8b8f94', [x, DECK + 0.1, z]); } k.kind = KIND.wood;
  }
  k.kind = KIND.metal; k.add(lathe([[6.2, 0], [6.2, DECK + 0.16], [6.45, DECK + 0.16], [RIM, DECK + 0.08], [RIM, 0]], 64), '#4b4e55').add(ring(1.4, 0.09, 40), '#4b4e55', [0, DECK + 0.24, 0], [Math.PI / 2, 0, 0]);
  k.kind = KIND.wood; k.add(cyl(1.38, 1.45, DECK + 0.24, 32), '#6b4a2f', [0, (DECK + 0.24) / 2, 0]);
  k.kind = KIND.metal; k.add(lathe([[0.5, 0], [0.32, 0.25], [0.36, 0.5], [0.95, 0.85], [1, 0.95], [0.86, 0.93], [0.3, 0.7]], 28), '#3d3f45', [0, DECK + 0.2, 0]); k.kind = null;
  for (const [x, z, w, h, c] of [[0, 0, 0.75, 1.5, '#ff9a35'], [-0.35, 0.15, 0.5, 1, '#ff6a1e'], [0.36, -0.1, 0.46, 0.95, '#ff6a1e'], [0.05, 0.3, 0.42, 0.8, '#ffc45a']]) k.flame(c, x, DECK + 0.95, z, w, h);
  return k.mesh(solidMat, 0.4);
}

export class Turntable {
  constructor() {
    this.root = new THREE.Group(); this.marks = new THREE.Group(); this.spin = new THREE.Group(); this.root.add(this.spin); this.spin.add(wheel());
    this.members = IDS.map((id, i) => { const o = makeTower(FACE[id], id), [x, z] = polar(STAND, i * TURN); o.position.set(x, DECK, z); o.rotation.y = i * TURN; this.spin.add(o); return o; });
    const r0 = 1.55, r1 = 5.55, w = TURN / 2 - 0.09, g = new THREE.RingGeometry(r0, r1, 24, 1, -Math.PI / 2 - w, w * 2).rotateX(-Math.PI / 2); // the lit place at the front, which does not turn
    this.light = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.light.position.y = DECK + 0.02; this.marks.add(this.light);
    const arrow = new THREE.Shape([[-0.5, 0.62], [0.5, 0.62], [0, 0]].map(p => new THREE.Vector2(...p))); this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrow).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc93d', side: THREE.DoubleSide, fog: false })); this.arrow.position.set(0, 0.14, RIM + 0.3); this.marks.add(this.arrow); // points at the chosen clan
    this.set(0, 0);
  }
  set(turn, id) { // turn in radians; 0 has the first clan at the front
    this.turn = turn; this.spin.rotation.y = turn; const near = i => (1 + Math.cos(turn + i * TURN)) / 2; this.members.forEach((o, i) => o.scale.setScalar((0.92 + 0.42 * near(i) ** 6) * (SIZE[IDS[i]] || 1))); if (id) this.light.material.color.set(CLANS[id].color).multiplyScalar(0.8);
  }
  show(scene, units, x, z) { units.add(this.root); scene.add(this.marks); this.root.position.set(x, 0, z); this.marks.position.set(x, 0, z); return this.root; } // the marks shine, so they are not drawn with the units
  hide() { this.root.removeFromParent(); this.marks.removeFromParent(); }
  dispose() { this.hide(); this.spin.children[0].traverse(m => m.geometry?.dispose()); this.light.geometry.dispose(); this.arrow.geometry.dispose(); this.light.material.dispose(); this.arrow.material.dispose(); } // the towers share their shapes with the game
}
