// Draws the game: world, towers, creeps, effects. Reads the Game object, never changes rules.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COLS, ROWS, CELL, cellX, cellZ, BLOCKED, TOWERS, CLANS } from './data.js';
import { PATH, pathAt, buildable, tierOf } from './sim.js';
import { solidMat, glowMat, makeTower, makeCrest, makeCreep, makeTree, makeRock, makeGate, makeCave } from './models.js';

// Each clan's homeland gives the map its own light and plants.
const THEMES = {
  elf: { sky: '#8fc0c4', sun: '#fff2d0', sunI: 2.5, amb: '#a8d8d4', gnd: '#3c5a48', ambI: 1.5, grass: ['#4f8a5e', '#5f9a62', '#447a5a'], road: '#c9b88f', edge: '#8d9a88', leaf: '#2f7a5c', leaf2: '#49966a', trunk: '#6b5540', hill: '#5b9080' },
  human: { sky: '#e8c98f', sun: '#ffe0a0', sunI: 2.8, amb: '#ffe9c4', gnd: '#6a6a3c', ambI: 1.3, grass: ['#8fa04c', '#a3ad55', '#7f9447'], road: '#d3b483', edge: '#a89a80', leaf: '#8a9a3a', leaf2: '#c98f35', trunk: '#6b4a2f', round: true, hill: '#b89d5e' },
  ogre: { sky: '#c9764f', sun: '#ffb27a', sunI: 2.6, amb: '#e8a888', gnd: '#5a3428', ambI: 1.3, grass: ['#8f6a45', '#9c7549', '#7f5c3e'], road: '#5b4238', edge: '#77604f', leaf: '#6f6a35', leaf2: '#85793d', trunk: '#4a3528', hill: '#8a5038' },
  veil: { sky: '#4c4273', sun: '#c9c4ff', sunI: 2.3, amb: '#9a8fd8', gnd: '#2c2440', ambI: 1.7, grass: ['#4d4a72', '#58527e', '#444268'], road: '#8d84a3', edge: '#6a6285', leaf: '#4b3f6b', leaf2: '#4b3f6b', trunk: '#302840', dead: true, hill: '#443a68' },
};
const SHOT_COLOR = { elf: '#dfffd0', human: '#ffe0a0', ogre: '#ff9a4d', veil: '#c9a6ff' };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), E = new THREE.Euler();
const noise = (x, z) => Math.sin(x * 0.21 + 1.7) * Math.cos(z * 0.17) + Math.sin(x * 0.09 - z * 0.13) * 1.4;
const rand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 260);
    const o = this.controls = new OrbitControls(this.camera, canvas);
    o.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    o.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    Object.assign(o, { enableDamping: true, dampingFactor: 0.12, minDistance: 14, maxDistance: 125, minPolarAngle: 0.25, maxPolarAngle: 1.2, screenSpacePanning: false });
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight();
    this.sun.position.set(-20, 34, 16); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -27, right: 27, top: 24, bottom: -24, near: 5, far: 90 });
    this.scene.add(this.hemi, this.sun);
    this.world = new THREE.Group(); this.units = new THREE.Group(); this.fx = new THREE.Group();
    this.scene.add(this.world, this.units, this.fx);
    this.towers = new Map(); this.creeps = new Map(); this.shots = new Map();
    this.beams = []; this.parts = []; this.time = 0; this.shake = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.makePools();
    addEventListener('resize', () => this.resize()); this.resize(); this.home();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  home() { // frame the whole board whatever the window shape
    const far = Math.max(0, 80 / this.camera.aspect - 60); if (this.scene.fog) { this.scene.fog.near = 62 + far; this.scene.fog.far = 135 + far; }
    const a = this.camera.aspect, d = Math.min(120, Math.max(48, 80 / a));
    this.controls.target.set(a > 1.05 ? -1.8 : 0, 0, 1.5); this.camera.position.set(a > 1.05 ? -1.8 : 0, d * 0.8, d * 0.62); this.controls.update();
  }

  /* ---------- pooled instances ---------- */
  makePools() {
    const pool = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.setColorAt(0, C.set('#fff')); this.fx.add(m); return m; };
    const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o });
    this.sparks = pool(new THREE.TetrahedronGeometry(0.13), flat('#fff'), 700);
    this.coins = pool(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 10), new THREE.MeshStandardMaterial({ color: '#ffc93d', metalness: 0.35, roughness: 0.35, emissive: '#a86400', emissiveIntensity: 0.7, flatShading: true }), 300);
    this.barBack = pool(new THREE.PlaneGeometry(1, 1), flat('#1b1512', { depthTest: false }), 200); this.barFill = pool(new THREE.PlaneGeometry(1, 1), flat('#fff', { depthTest: false }), 200);
    this.barBack.renderOrder = 8; this.barFill.renderOrder = 9;
    this.auras = pool(new THREE.RingGeometry(0.42, 0.56, 16).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.85, depthWrite: false }), 200);
    this.tiles = pool(new THREE.PlaneGeometry(CELL * 0.88, CELL * 0.88).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.2, depthWrite: false }), COLS * ROWS);
    let n = 0; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (buildable(c, r)) this.tiles.setMatrixAt(n++, M.makeTranslation(cellX(c), 0.09, cellZ(r)));
    this.tiles.count = n; this.tiles.visible = false; for (let i = 0; i < n; i++) this.tiles.setColorAt(i, C.set('#fff'));
    this.range = new THREE.Group(); this.range.visible = false;
    this.range.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.1, depthWrite: false })), new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 80).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.85, depthWrite: false })));
    this.range.position.y = 0.12; this.fx.add(this.range);
    this.shotGeo = { arrow: new THREE.BoxGeometry(0.07, 0.07, 0.9), rock: new THREE.IcosahedronGeometry(0.3, 0), orb: new THREE.IcosahedronGeometry(0.2, 1) };
    this.rockMat = new THREE.MeshStandardMaterial({ color: '#8d8a83', flatShading: true });
    this.beamGeo = new THREE.BoxGeometry(1, 1, 1);
    this.colorMats = {};
  }
  colorMat(c) { return this.colorMats[c] ??= new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); }

  /* ---------- world ---------- */
  setClan(clan) {
    if (this.clan === clan) return;
    this.clan = clan;
    const t = THEMES[clan], rnd = rand(42);
    this.world.traverse(o => o.isMesh && o.geometry.dispose()); this.world.clear();
    this.scene.background = new THREE.Color(t.sky); this.scene.fog = new THREE.Fog(t.sky, 62, 135);
    this.hemi.color.set(t.amb); this.hemi.groundColor.set(t.gnd); this.hemi.intensity = t.ambI; this.sun.color.set(t.sun); this.sun.intensity = t.sunI;
    // ground: flat under the board, rolling hills outside
    let g = new THREE.PlaneGeometry(200, 160, 100, 80).rotateX(-Math.PI / 2).toNonIndexed();
    const p = g.attributes.position, col = new Float32Array(p.count * 3), hill = new THREE.Color(t.hill);
    const lift = (x, z) => { const o = Math.max(Math.abs(x) - 25, Math.abs(z) - 16, 0); return o ? Math.min(1, o / 14) * (2.2 + noise(x, z) * 1.6) + Math.max(0, o - 16) * 0.3 * (1 + 0.5 * noise(z * 1.3, x)) : 0; };
    for (let i = 0; i < p.count; i++) p.setY(i, lift(p.getX(i), p.getZ(i)) - (Math.abs(p.getX(i)) > 21 && Math.abs(p.getZ(i)) < 16 ? 0 : 0));
    for (let i = 0; i < p.count; i += 3) { C.set(t.grass[Math.floor(rnd() * 3)]).lerp(hill, Math.min(1, Math.max(0, p.getY(i)) / 7)); for (let j = 0; j < 3; j++) C.toArray(col, (i + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, solidMat); ground.receiveShadow = true; this.world.add(ground);
    // road ribbon with a darker verge
    const ribbon = (w, y, color) => {
      const v = [], P = PATH.pts;
      const side = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; };
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = side(i - 1), n = side(i); const q = [[a[0] - m[0], a[1] - m[1]], [a[0] + m[0], a[1] + m[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(q[k][0], y, q[k][1]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; this.world.add(m);
    };
    ribbon(0.98, 0.03, t.edge); ribbon(0.8, 0.06, t.road);
    const scatter = (geo, list) => { const m = new THREE.InstancedMesh(geo, solidMat, list.length); list.forEach(([x, z, s, y = 0], i) => m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, rnd() * 6, 0)), S.set(s, s * (0.85 + rnd() * 0.35), s)))); m.castShadow = m.receiveShadow = true; this.world.add(m); };
    const trees = [], rocks = [], tufts = [], pebbles = [];
    BLOCKED.forEach(([c, r], i) => { if (i % 3 === 2) rocks.push([cellX(c), cellZ(r), 1.15]); else trees.push([cellX(c) - 0.3, cellZ(r), 1], [cellX(c) + 0.5, cellZ(r) + 0.45, 0.65]); });
    for (let i = 0; i < 520; i++) { const x = (rnd() - 0.5) * 130, z = (rnd() - 0.5) * 100; if (Math.abs(x) < 25 && Math.abs(z) < 16) continue; if (z > 17 && z < 30 && rnd() < 0.6) continue; (rnd() < 0.86 ? trees : rocks).push([x, z, 1 + rnd() * 1.1, lift(x, z) - 0.15]); }
    for (let d = 1; d < PATH.total - 1; d += 0.55) { const q = pathAt(d), l = Math.hypot(q.dx, q.dz), s = rnd() < 0.5 ? -1 : 1; pebbles.push([q.x - q.dz / l * s * 0.97, q.z + q.dx / l * s * 0.97, 0.14 + rnd() * 0.16]); }
    for (let i = 0; i < 420; i++) { const x = (rnd() - 0.5) * 48, z = (rnd() - 0.5) * 31, c = Math.round(x / CELL + (COLS - 1) / 2), r = Math.round(z / CELL + (ROWS - 1) / 2); if (buildable(c, r)) tufts.push([x, z, 0.5 + rnd() * 0.6]); }
    scatter(makeTree(t), trees); scatter(makeRock(t.edge), rocks); scatter(makeRock(t.edge), pebbles);
    const tuft = makeTree({ trunk: t.leaf, leaf: t.leaf, leaf2: t.leaf2, dead: true }); tuft.scale(0.3, 0.2, 0.3); tuft.translate(0, -0.05, 0); scatter(tuft, tufts);
    const gate = makeGate(CLANS[clan].color), e = PATH.pts.at(-1); gate.position.set(e[0] + 0.6, 0, e[1]); this.world.add(gate);
    const cave = makeCave(), s = PATH.pts[0]; cave.position.set(s[0] - 0.6, 0, s[1]); this.world.add(cave);
  }
  // Clears all units; on the title screen the clan's towers are put on show.
  reset(show) {
    for (const m of [this.towers, this.creeps, this.shots]) { for (const o of m.values()) (o.root || o).removeFromParent(); m.clear(); }
    for (const b of this.beams) b.o.removeFromParent();
    this.beams = []; this.parts = []; this.select(null); this.setGhost(null);
    this.stage?.removeFromParent(); this.stage = null;
    if (show) {
      this.stage = new THREE.Group();
      CLANS[show].towers.forEach((t, i) => { const o = makeTower(t, show); o.position.set(i * 2.5, 0, i % 2 * 0.9); this.stage.add(o); });
      this.scene.add(this.stage);
      const wide = this.camera.aspect > 1.05;
      this.stage.position.set(-14.6, 0, 4.6);
      this.controls.target.set(wide ? -13.2 : -10.8, wide ? 1.2 : -2.6, 4.8); this.camera.position.set(wide ? -13.2 : -10.8, wide ? 6.5 : 7, wide ? 19 : 26); this.controls.update();
    }
    this.controls.enabled = !show;
  }

  /* ---------- picking ---------- */
  ground(px, py, y = 0) {
    const r = this.ray ??= new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
  }
  pickTower(px, py) {
    this.ground(px, py);
    const hits = this.ray.intersectObjects([...this.towers.values()].map(v => v.root), true);
    for (let o = hits[0]?.object; o; o = o.parent) if (o.userData.tower) return o.userData.tower;
    return null;
  }
  setGhost(type) {
    this.ghost?.removeFromParent(); this.ghost = null; this.tiles.visible = !!type;
    if (type) { this.ghost = makeTower(type, this.clan); this.ghost.visible = false; this.fx.add(this.ghost); this.ghostType = type; }
    if (!type && !this.selected) this.range.visible = false;
  }
  moveGhost(c, r, ok, range) {
    if (!this.ghost) return;
    const show = c !== null; this.ghost.visible = show && ok; this.range.visible = show;
    if (show) { this.ghost.position.set(cellX(c), 0.05, cellZ(r)); this.showRange(cellX(c), cellZ(r), range, ok ? '#ffffff' : '#ff5a45'); }
  }
  showRange(x, z, r, color) { this.range.visible = true; this.range.position.x = x; this.range.position.z = z; this.range.scale.set(r, 1, r); for (const m of this.range.children) m.material.color.set(color); }
  select(t) { this.selected = t; this.range.visible = false; }

  /* ---------- events from the rules ---------- */
  burst(x, y, z, color, n, speed = 3, size = 1) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.parts.length < 690; i++) { const a = Math.random() * 6.283, u = Math.random(); this.parts.push({ x, y, z, vx: Math.cos(a) * speed * u, vy: speed * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * speed * u, life: 0.35 + Math.random() * 0.4, age: 0, size: size * (0.6 + Math.random() * 0.8), color }); }
  }
  beam(a, b, color, w = 0.09, life = 0.16) {
    const o = new THREE.Mesh(this.beamGeo, this.colorMat(color)); V.set(...b).sub(S.set(...a));
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.scale.set(w, w, V.length()); o.lookAt(...b);
    this.fx.add(o); this.beams.push({ o, life, max: life, w });
  }
  shock(x, z, r, color) { const o = new THREE.Mesh(this.ringGeo ??= new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false })); o.position.set(x, 0.16, z); this.fx.add(o); this.beams.push({ o, life: 0.35, max: 0.35, r }); }
  handle(e) {
    const col = SHOT_COLOR[this.clan], v = e.tower && this.towers.get(e.tower.id);
    if (e.t === 'fire' && v) {
      v.aim = Math.atan2(e.x - e.tower.x, e.z - e.tower.z); v.kick = 1;
      if (TOWERS[e.tower.type].attack === 'pulse') this.shock(e.tower.x, e.tower.z, e.tower.stats.range, col);
      if (TOWERS[e.tower.type].attack === 'melee') this.beam([e.tower.x, 1.3, e.tower.z], [e.x, 0.7, e.z], '#ffffff', 0.14, 0.12);
    }
    if (e.t === 'pierce' && v) this.beam([e.tower.x, v.root.userData.muzzle, e.tower.z], [e.x, 0.6, e.z], col, 0.11, 0.2);
    if (e.t === 'beam') for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i]; this.beam([a[0], a[2], a[1]], [b[0], b[2], b[1]], '#bff4ff', 0.1, 0.18); }
    if (e.t === 'burst') { this.shock(e.x, e.z, e.r, col); this.burst(e.x, e.air ? 3 : 0.4, e.z, col, 12, 4, 1.3); }
    if (e.t === 'hit') { const c = this.creeps.get(e.creep.id); if (c) c.flinch = 1; }
    if (e.t === 'die') { const c = e.creep; this.burst(c.x, c.b.air ? 3 : 0.6, c.z, c.b.boss ? '#ffcf5a' : '#e9ddc8', c.b.boss ? 60 : 9, c.b.boss ? 8 : 3.2, c.b.boss ? 2 : 1); if (c.b.boss) this.shake = 0.5; }
    if (e.t === 'build' || e.t === 'sell') this.burst(e.tower.x, 0.3, e.tower.z, '#d8c7a3', 16, 3.5);
    if (e.t === 'enhance' || e.t === 'ascend') this.burst(e.tower.x, 1.2, e.tower.z, CLANS[this.clan].color, e.t === 'ascend' ? 50 : 12, e.t === 'ascend' ? 7 : 4, 1.2);
    if (e.t === 'leak') { this.shake = Math.max(this.shake, 0.3); this.burst(PATH.pts.at(-1)[0], 1.5, PATH.pts.at(-1)[1], '#ff5a45', 20, 5, 1.4); }
  }

  /* ---------- every frame ---------- */
  draw(game, dt, live) {
    this.time += dt; const T = this.time;
    if (game) { this.syncTowers(game, dt); this.syncCreeps(game, live); this.syncShots(game); this.syncCoins(game); }
    else { this.coins.count = this.barBack.count = this.barFill.count = this.auras.count = 0; }
    if (this.stage) for (const o of this.stage.children) this.idle(o, T, dt);
    if (this.ghost?.visible) this.idle(this.ghost, T, dt);
    let n = 0;
    this.parts = this.parts.filter(p => (p.age += dt) < p.life);
    for (const p of this.parts) { p.vy -= 9 * dt; p.x += p.vx * dt; p.y = Math.max(0.1, p.y + p.vy * dt); p.z += p.vz * dt; const s = p.size * (1 - p.age / p.life); this.sparks.setMatrixAt(n, M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.age * 9, p.age * 7, 0)), S.set(s, s, s))); this.sparks.setColorAt(n++, C.set(p.color)); }
    this.flush(this.sparks, n);
    this.beams = this.beams.filter(b => { b.life -= dt; if (b.life <= 0) { b.o.removeFromParent(); if (b.r) b.o.material.dispose(); return false; } const k = b.life / b.max; if (b.r) { const s = b.r * (1 - k * k * 0.8); b.o.scale.set(s, 1, s); b.o.material.opacity = k * 0.7; } else b.o.scale.x = b.o.scale.y = b.w * k; return true; });
    const sel = this.selected; if (sel && !this.ghost) this.showRange(sel.x, sel.z, sel.stats.range, CLANS[this.clan].color);
    if (this.controls.enabled) { this.controls.update(); const g = this.controls.target; g.x = Math.max(-20, Math.min(20, g.x)); g.z = Math.max(-13, Math.min(14, g.z)); g.y = 0; }
    let sx = 0, sy = 0; this.shake = Math.max(0, this.shake - dt); if (this.shake && !this.calm) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; }
    this.camera.position.x += sx; this.camera.position.y += sy;
    this.renderer.render(this.scene, this.camera);
    this.camera.position.x -= sx; this.camera.position.y -= sy;
  }
  flush(m, n) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  idle(o, T, dt) { const u = o.userData; if (u.spin) u.head.rotation.y += dt * 0.9; else u.head.rotation.y += Math.sin(T * 0.8 + o.position.x) * 0.002; if (u.bob) u.head.position.y = u.y + Math.sin(T * 2) * 0.07; if (u.arm) u.arm.rotation.x = -0.9 + Math.sin(T * 1.6 + o.position.x) * 0.06; }
  syncTowers(game, dt) {
    const seen = new Set();
    for (const t of game.towers) {
      seen.add(t.id);
      let v = this.towers.get(t.id);
      if (!v) { v = { root: makeTower(t.type, game.clan), aim: 0, kick: 0, pop: 0, tier: 0 }; v.root.position.set(t.x, 0, t.z); v.root.userData.tower = t; this.units.add(v.root); this.towers.set(t.id, v); }
      const tier = tierOf(t); if (tier !== v.tier) { v.crest?.removeFromParent(); v.crest = makeCrest(tier, CLANS[game.clan].color); v.root.add(v.crest); v.tier = tier; }
      v.pop = Math.min(1, v.pop + dt * 4); v.kick = Math.max(0, v.kick - dt * 5);
      const u = v.root.userData, s = (1 + tier * 0.13) * (this.calm ? 1 : 1 - (1 - v.pop) ** 2 + Math.sin(v.pop * Math.PI) * 0.15);
      v.root.scale.setScalar(Math.max(0.01, s));
      this.idle(v.root, this.time, dt);
      if (!u.spin) { let d = v.aim - u.head.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.head.rotation.y += d * Math.min(1, dt * 14); }
      if (u.arm) u.arm.rotation.x = -0.9 - Math.sin(v.kick * Math.PI) * 1.1; else u.head.position.y = u.y - v.kick * 0.1 + (u.bob ? Math.sin(this.time * 2) * 0.07 : 0);
      if (v.crest) v.crest.rotation.y += dt * 0.4;
    }
    for (const [id, v] of this.towers) if (!seen.has(id)) { v.root.removeFromParent(); this.towers.delete(id); }
  }
  syncCreeps(game, live) {
    const seen = new Set(); let bars = 0, aura = 0; const T = game.time;
    for (const c of game.creeps) {
      if (c.dead) continue; seen.add(c.id);
      let v = this.creeps.get(c.id);
      if (!v) { v = makeCreep(c.type); v.flinch = 0; v.root.rotation.y = Math.atan2(c.dx, c.dz); v.root.scale.setScalar(c.b.size); this.units.add(v.root); this.creeps.set(c.id, v); }
      const moving = c.stunT > 0 ? 0 : 1, w = c.d * 3.4 / Math.sqrt(c.b.size), y = c.b.air ? 3 + Math.sin(T * 3 + c.id) * 0.2 : v.float ? 0.12 + Math.sin(T * 3 + c.id) * 0.1 : Math.abs(Math.sin(w)) * 0.06 * moving;
      v.root.position.set(c.x, y, c.z);
      let d = Math.atan2(c.dx, c.dz) - v.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.root.rotation.y += d * (live ? 0.2 : 0);
      v.flinch = Math.max(0, v.flinch - 0.12); const q = c.b.size * (1 + v.flinch * 0.08); v.root.scale.set(q, c.b.size * (1 - v.flinch * 0.08), q);
      v.legs?.forEach((l, i) => { if (v.crawl) l.rotation.z = Math.sin(w * 2 + i * 1.7) * 0.22; else l.rotation.x = Math.sin(w + (i % 2) * Math.PI) * 0.65; });
      v.wings?.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * Math.sin(T * 13 + c.id) * 0.65; });
      v.segs?.forEach((l, i) => { l.position.x = Math.sin(w * 0.8 - i * 0.75) * 0.2 * Math.min(1, i * 0.5 + 0.3); });
      const top = y + c.b.size * (v.wings ? 0.7 : v.float || v.arm ? 1.95 : 1.5) + 0.15, wide = c.b.boss ? 3 : 1.05, tall = c.b.boss ? 0.28 : 0.15, k = Math.max(0, c.hp / c.max);
      if ((k < 1 || c.b.boss) && bars < 199) {
        Q.copy(this.camera.quaternion);
        this.barBack.setMatrixAt(bars, M.compose(V.set(c.x, top, c.z), Q, S.set(wide + 0.1, tall + 0.1, 1)));
        V.set(-(1 - k) * wide / 2, 0, 0.01).applyQuaternion(Q); this.barFill.setMatrixAt(bars, M.compose(V.set(c.x + V.x, top + V.y, c.z + V.z), Q, S.set(Math.max(0.001, wide * k), tall, 1)));
        this.barFill.setColorAt(bars++, C.set(c.b.boss ? '#ff6a45' : k > 0.5 ? '#8fdc6a' : k > 0.25 ? '#ffc93d' : '#ff5a45'));
      }
      const st = c.stunT > 0 ? '#ffffff' : c.burnT > 0 ? '#ff8a3d' : c.slowT > 0 ? '#7fe0ff' : c.curseT > 0 ? '#ff6fd0' : null;
      if (st && aura < 199) { this.auras.setMatrixAt(aura, M.compose(V.set(c.x, y + 0.12, c.z), Q.identity(), S.setScalar(c.b.size * 1.25))); this.auras.setColorAt(aura++, C.set(st)); }
      if (live && c.burnT > 0 && Math.random() < 0.12) this.burst(c.x, y + 0.6, c.z, '#ff8a3d', 1, 1.5, 0.9);
    }
    this.flush(this.barBack, bars); this.flush(this.barFill, bars); this.flush(this.auras, aura);
    for (const [id, v] of this.creeps) if (!seen.has(id)) { v.root.removeFromParent(); this.creeps.delete(id); }
  }
  syncShots(game) {
    const seen = new Set();
    for (const s of game.shots) {
      seen.add(s.id); let o = this.shots.get(s.id); const type = s.tower.type, splash = TOWERS[type].attack === 'splash', rock = type === 'hurler' || type === 'mortar', arrow = type === 'moonbow' || type === 'crossbow';
      if (!o) { o = new THREE.Mesh(this.shotGeo[rock ? 'rock' : arrow ? 'arrow' : 'orb'], rock ? this.rockMat : this.colorMat(type === 'wisp' ? '#8ff0d8' : SHOT_COLOR[game.clan])); this.fx.add(o); this.shots.set(s.id, o); }
      const p = Math.min(1, s.p), y0 = this.towers.get(s.tower.id)?.root.userData.muzzle || 1.5, y1 = s.air ? 3 : 0.6;
      o.position.set(s.x, y0 + (y1 - y0) * p + Math.sin(p * Math.PI) * (splash ? 2.6 : 0.25), s.z);
      if (arrow) o.lookAt(s.tx, y1, s.tz); else o.rotation.x += 0.2;
      if (!rock && !arrow && Math.random() < 0.4) this.burst(o.position.x, o.position.y, o.position.z, o.material.color.getStyle(), 1, 0.6, 0.7);
    }
    for (const [id, o] of this.shots) if (!seen.has(id)) { o.removeFromParent(); this.shots.delete(id); }
  }
  syncCoins(game) {
    let n = 0;
    for (const d of game.drops) for (let i = 0; i < (d.big ? 12 : 1 + (d.val > 18) + (d.val > 35)) && n < 299; i++) {
      const t = Math.min(1, d.age * 2.4), a = i * 2.4 + d.id, r = (d.big ? 1.5 : 0.35) * t, y = 0.3 + Math.sin(t * Math.PI) * 1.7 + (t === 1 ? Math.sin(d.age * 5 + i) * 0.07 : 0);
      this.coins.setMatrixAt(n++, M.compose(V.set(d.x + Math.cos(a) * r, y, d.z + Math.sin(a) * r), Q.setFromEuler(E.set(1.57, 0, d.age * 4 + i, 'YXZ')), S.setScalar(1)));
    }
    this.flush(this.coins, n);
  }
  project(x, y, z) { V.set(x, y, z).project(this.camera); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight]; }
}
