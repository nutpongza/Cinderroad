// Draws towers and creeps in batches: every copy of the same shape goes to the graphics chip in one call.
// The units themselves are never drawn one by one; this only reads their positions each frame.
import * as THREE from 'three';
import { crowdOf, bones, BONES, boneRows, shadowMat } from './surface.js';

const MARK = new THREE.Color();

export class Crowd {
  constructor() { this.root = new THREE.Group(); this.units = new THREE.Group(); this.pools = new Map(); this.frame = 0; }
  pool(mesh, dying) {
    const mats = crowdOf(mesh.material), key = mesh.geometry.id * 4 + (dying ? 2 : 0) + (mesh.castShadow ? 1 : 0); let p = this.pools.get(key);
    if (!p || p.n === p.mesh.instanceMatrix.count) {
      const old = p?.mesh, m = new THREE.InstancedMesh(mesh.geometry, dying ? mats.dying : mats.alive, old ? old.instanceMatrix.count * 2 : 8);
      m.setColorAt(0, MARK.setRGB(0, 0, 0)); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.frustumCulled = false; m.renderOrder = mesh.renderOrder; m.customDepthMaterial = shadowMat;
      const g = mesh.geometry, body = g.userData.body; if (body) { m.onBeforeShadow = () => g.setDrawRange(0, body); m.onAfterShadow = () => g.setDrawRange(0, Infinity); } // outlines cast no shadow
      if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); old.removeFromParent(); old.dispose(); }
      p = { mesh: m, n: p?.n || 0, used: 0 }; this.pools.set(key, p); this.root.add(m);
    }
    return p;
  }
  // Called once per frame, after everything has moved. A unit's look (hit, burning, dying ...) is in userData.look.
  draw() {
    this.frame++; this.used = 0; for (const p of this.pools.values()) p.n = 0;
    this.units.updateMatrixWorld();
    for (const unit of this.units.children) this.add(unit, unit.userData.look);
    if (this.used) { bones.clearUpdateRanges(); bones.addUpdateRange(0, this.used * 4); bones.needsUpdate = true; }
    for (const [k, p] of this.pools) {
      const m = p.mesh; m.count = p.n; m.visible = p.n > 0;
      if (p.n) { p.used = this.frame; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, p.n * 16); m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, p.n * 3); }
      else if (this.frame - p.used > 1800) { m.removeFromParent(); m.dispose(); this.pools.delete(k); } // not seen for half a minute
    }
  }
  // Copies a pose into the picture of bones and returns the pixel where it starts.
  bones(p) { if (p.frame !== this.frame) { p.frame = this.frame; const need = p.rig.n * 2; if (this.used + need > BONES * boneRows) return p.base = 0; p.base = this.used; p.write(bones.image.data, this.used * 4); this.used += need; } return p.base; }
  add(o, look) {
    if (!o.visible) return;
    if (o.isMesh) { const p = this.pool(o, look && look[0] === 6), i = p.n++, c = p.mesh.instanceColor.array; o.matrixWorld.toArray(p.mesh.instanceMatrix.array, i * 16); c[i * 3] = (look ? look[0] : 0) + (o.pose ? this.bones(o.pose) * 8 : 0); c[i * 3 + 1] = look ? look[1] : 0; c[i * 3 + 2] = look ? look[2] : 0; }
    const kids = o.children; for (let i = 0; i < kids.length; i++) this.add(kids[i], look);
  }
  clear() { for (const p of this.pools.values()) { p.mesh.removeFromParent(); p.mesh.dispose(); } this.pools.clear(); }
}
