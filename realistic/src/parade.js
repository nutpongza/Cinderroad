// The clans as pages: in the middle the chosen clan, one tower in front and the other five behind it; its neighbours show at the edges.
import * as THREE from 'three';
import { makeTower, warmTower } from './models.js';
import { CLANS } from './data.js';

export const IDS = Object.keys(CLANS), FACE = { elf: 'longwatch', human: 'lancer', ogre: 'shaman', veil: 'headsman', mage: 'vial', dwarf: 'smith' }, SPOT = [2, 3]; // where they stand on Winding Vale: open grass inside a bend of the road
const SIZE = { longwatch: 0.76 }, ROW = [[-1, -2.4], [-0.56, -4.4], [0.56, -4.4], [1, -2.4], [0.16, -7.2]]; // places behind: across (share of the width), depth
const smooth = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

export class Parade {
  constructor() {
    this.root = new THREE.Group(); this.marks = new THREE.Group(); this.at = 0; this.gap = 9; this.wide = 5; this.front = { ...FACE };
    this.sets = IDS.map(id => { const root = new THREE.Group(); this.root.add(root); return { id, root, men: new Map() }; });
    this.glow = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.3, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.glow.position.y = 0.1; this.marks.add(this.glow);
  }
  show(scene, units, id) { units.add(this.root); scene.add(this.marks); this.root.position.set(SPOT[0], 0, SPOT[1]); this.marks.position.copy(this.root.position); this.at = IDS.indexOf(id); this.add(this.sets[this.at], this.front[id]); this.update(0); return this.root; }
  hide() { this.root.removeFromParent(); this.marks.removeFromParent(); }
  off(i) { const n = IDS.length; return ((i - this.at + n / 2) % n + n) % n - n / 2; } // pages from the middle, the short way round
  add(set, type) { if (set.men.has(type)) return; const o = makeTower(type, set.id); o.scale.setScalar(0.001); set.root.add(o); set.men.set(type, { o, k: 0 }); }
  update(dt, idle, calm) {
    let made = false; const step = calm || !dt ? 1 : 1 - Math.exp(-dt * 7);
    this.sets.forEach((set, i) => {
      const off = this.off(i), far = Math.abs(off); set.root.visible = far < 1.7; if (!set.root.visible) return; const near = smooth(1 - far * 1.9), front = this.front[set.id]; set.root.position.set(off * this.gap, 0, -1.6 * smooth(far));
      if (!made) for (const t of [front, ...(far < 0.3 ? CLANS[set.id].towers : [])]) if (!set.men.has(t)) { if (warmTower(t, set.id, true)) this.add(set, t); made = true; break; } // built a few milliseconds a frame, so nothing stutters
      let n = 0; for (const t of CLANS[set.id].towers) {
        const m = set.men.get(t); const place = t === front ? null : ROW[n++]; if (!m) continue; const big = SIZE[t] || 1, x = place ? place[0] * this.wide : 0, z = place ? place[1] : 0, s = place ? 0.95 * near * big : (1.02 + 0.4 * near) * big, first = m.k === 0; m.k = 1;
        const p = m.o.position; if (first) { p.set(x, 0, z); } else { p.x += (x - p.x) * step; p.z += (z - p.z) * step; } m.s = first ? (dt ? 0.001 : s) : m.s + (s - m.s) * step; m.o.scale.setScalar(Math.max(0.001, m.s)); m.o.visible = m.s > 0.02; if (idle && m.o.visible) idle(m.o);
      }
      if (far < 0.5) { this.glow.material.color.set(CLANS[set.id].color).multiplyScalar(near); this.glow.position.x = set.root.position.x; this.glow.position.z = set.root.position.z; }
    });
  }
  each(f) { for (const s of this.sets) if (s.root.visible) for (const { o } of s.men.values()) if (o.visible) f(o.position.x + s.root.position.x + SPOT[0], o.position.z + s.root.position.z + SPOT[1], o.scale.x); }
  dispose() { this.hide(); this.glow.geometry.dispose(); this.glow.material.dispose(); } // the towers share their shapes with the game
}
