// Draws the game: world, towers, creeps, effects. Reads the Game object, never changes rules.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COLS, ROWS, CELL, cellX, cellZ, CLANS } from './data.js';
import { getMap, pathAt, tierOf } from './sim.js';
import { solidMat, plantMat, makeTower, makeCrest, makeCreep, makeTree, makeRock, makePebble, makeTuft, makeFlower, makeGate, makeCave, makeBridge, makeHawkShot } from './models.js';

// Each clan's homeland gives the map its own light and plants.
const THEMES = {
  elf: { sky: '#8fc0c4', sun: '#fff2d0', sunI: 2.5, amb: '#a8d8d4', gnd: '#3c5a48', ambI: 1.5, grass: ['#4f8a5e', '#5f9a62', '#447a5a'], road: '#c9b88f', edge: '#8d9a88', leaf: '#2f7a5c', leaf2: '#49966a', trunk: '#6b5540', hill: '#5b9080', flower: '#f3e6ff' },
  human: { sky: '#e8c98f', sun: '#ffe0a0', sunI: 2.8, amb: '#ffe9c4', gnd: '#6a6a3c', ambI: 1.3, grass: ['#8fa04c', '#a3ad55', '#7f9447'], road: '#d3b483', edge: '#a89a80', leaf: '#8a9a3a', leaf2: '#c98f35', trunk: '#6b4a2f', round: true, hill: '#b89d5e', flower: '#e8553f' },
  ogre: { sky: '#c9764f', sun: '#ffb27a', sunI: 2.6, amb: '#e8a888', gnd: '#5a3428', ambI: 1.3, grass: ['#8f6a45', '#9c7549', '#7f5c3e'], road: '#5b4238', edge: '#77604f', leaf: '#6f6a35', leaf2: '#85793d', trunk: '#4a3528', hill: '#8a5038', flower: '#e0a040' },
  veil: { sky: '#4c4273', sun: '#c9c4ff', sunI: 2.3, amb: '#b3addb', gnd: '#2c2440', ambI: 1.7, grass: ['#5a586c', '#686478', '#4e4c60'], road: '#8d84a3', edge: '#6a6285', leaf: '#4b3f6b', leaf2: '#4b3f6b', trunk: '#302840', dead: true, hill: '#443a68', flower: '#9f7cf0' },
};
// Small tiling textures, painted in code. They only lighten and darken the colour underneath.
function paint(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), rand(7));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const blob = (g, x, y, r, color, w, h) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx < -r || x + dx > w + r || y + dy < -r || y + dy > h + r) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, color); q.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } };
const paintGrass = (g, r) => { g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 90; i++) blob(g, r() * 512, r() * 512, 30 + r() * 70, r() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(70,70,70,0.13)', 512, 512); for (let i = 0; i < 5200; i++) { const x = r() * 512, y = r() * 512; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(40,50,40,0.2)'; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 6 - 3, y - 4 - r() * 7); g.stroke(); } };
const paintRoad = (g, r) => { g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 60; i++) blob(g, r() * 256, r() * 512, 20 + r() * 50, r() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(60,50,40,0.14)', 256, 512); for (const x of [70, 186]) for (let y = 0; y < 512; y += 6) blob(g, x + Math.sin(y / 512 * 6.283 * 2) * 7, y, 24, 'rgba(60,45,35,0.075)', 256, 512); for (let i = 0; i < 420; i++) { const x = r() * 256, y = r() * 512, a = 1.5 + r() * 4; g.fillStyle = 'rgba(50,40,35,0.28)'; g.beginPath(); g.ellipse(x, y + 1.5, a, a * 0.8, 0, 0, 7); g.fill(); g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(185,180,170,0.6)'; g.beginPath(); g.ellipse(x, y, a, a * 0.75, 0, 0, 7); g.fill(); } };
const paintWater = (g, r) => { g.fillStyle = '#2f7f96'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 40; i++) blob(g, r() * 256, r() * 256, 20 + r() * 40, r() < 0.5 ? 'rgba(130,220,225,0.28)' : 'rgba(15,60,90,0.35)', 256, 256); g.strokeStyle = 'rgba(225,250,250,0.5)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 256, l = 10 + r() * 22; for (const d of [-256, 0, 256]) { g.beginPath(); g.moveTo(x, y + d); g.quadraticCurveTo(x + 4, y + d + l / 2, x, y + d + l); g.stroke(); } } };
const paintLava = (g, r) => { g.fillStyle = '#ff6a1c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 40; i++) blob(g, r() * 256, r() * 256, 18 + r() * 34, 'rgba(255,214,90,0.6)', 256, 256); for (let i = 0; i < 46; i++) blob(g, r() * 256, r() * 256, 9 + r() * 20, 'rgba(60,14,10,0.95)', 256, 256); };
const SHOT = { hurler: 'rock', mortar: 'rock', tar: 'rock', moonbow: 'arrow', crossbow: 'arrow', volley: 'arrow', toll: 'arrow', hawk: 'hawk' };
const SHOT_COLOR = { elf: '#dfffd0', human: '#ffe0a0', ogre: '#ff9a4d', veil: '#c9a6ff' };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), E = new THREE.Euler();
const noise = (x, z) => Math.sin(x * 0.21 + 1.7) * Math.cos(z * 0.17) + Math.sin(x * 0.09 - z * 0.13) * 1.4;
function rand(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.32; pm.dispose(); // gives metal something to reflect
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
    this.tiles.visible = false; for (let i = 0; i < COLS * ROWS; i++) this.tiles.setColorAt(i, C.set('#fff'));
    this.range = new THREE.Group(); this.range.visible = false;
    this.range.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.1, depthWrite: false })), new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 80).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.85, depthWrite: false })));
    this.range.position.y = 0.12; this.fx.add(this.range);
    this.shotGeo = { arrow: new THREE.BoxGeometry(0.07, 0.07, 0.9), rock: new THREE.IcosahedronGeometry(0.3, 1), orb: new THREE.IcosahedronGeometry(0.2, 2), hawk: makeHawkShot() };
    this.rockMat = new THREE.MeshStandardMaterial({ color: '#8d8a83', flatShading: true });
    this.tarMat = new THREE.MeshStandardMaterial({ color: '#2b1a14', roughness: 0.25 });
    const std = o => new THREE.MeshStandardMaterial({ roughness: 1, ...o }), grass = paint(512, 512, paintGrass), road = paint(256, 512, paintRoad);
    this.groundMat = std({ vertexColors: true, map: grass }); this.roadMat = std({ map: road, side: THREE.DoubleSide }); this.edgeMat = std({ map: grass, side: THREE.DoubleSide });
    this.liquid = { water: std({ map: paint(256, 256, paintWater), roughness: 0.12, metalness: 0.1 }), lava: new THREE.MeshBasicMaterial({ map: paint(256, 256, paintLava), toneMapped: false }) };
    this.beamGeo = new THREE.BoxGeometry(1, 1, 1);
    this.colorMats = {};
  }
  colorMat(c) { return this.colorMats[c] ??= new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); }

  /* ---------- world ---------- */
  setWorld(clan, mapId) {
    if (this.clan === clan && this.map?.id === mapId) return;
    this.clan = clan; const map = this.map = getMap(mapId), river = map.river, lava = river?.kind === 'lava';
    const t = THEMES[clan], rnd = rand(42);
    this.world.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); this.world.clear();
    this.scene.background = new THREE.Color(t.sky); this.scene.fog = new THREE.Fog(t.sky, 62, 135);
    this.hemi.color.set(t.amb); this.hemi.groundColor.set(t.gnd); this.hemi.intensity = t.ambI * 0.8; this.sun.color.set(t.sun); this.sun.intensity = t.sunI * 1.1;
    let n = 0; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (map.buildable(c, r)) this.tiles.setMatrixAt(n++, M.makeTranslation(cellX(c), 0.09, cellZ(r)));
    this.tiles.count = n; this.tiles.instanceMatrix.needsUpdate = true;
    // ground: flat under the board, rolling hills outside, carved where the river runs
    const smooth = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
    const lift = (x, z) => {
      const o = Math.max(Math.abs(x) - 25, Math.abs(z) - 16, 0), hill = o ? smooth(o / 14) * (2.2 + noise(x, z) * 1.6) + Math.max(0, o - 16) * 0.3 * (1 + 0.5 * noise(z * 1.3, x)) : 0;
      if (!river) return hill;
      const d = map.riverDist(x, z); return hill * smooth((d - river.width) / 9) - 0.95 * (1 - smooth((d - river.width * 0.55) / (river.width * 0.75)));
    };
    const g = new THREE.PlaneGeometry(200, 160, 200, 160).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
    const hill = new THREE.Color(t.hill), bank = new THREE.Color(lava ? '#2c2322' : t.road).lerp(new THREE.Color(t.grass[2]), lava ? 0 : 0.35), shades = t.grass.map(c => new THREE.Color(c));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = lift(x, z), v = Math.sin(x * 0.43 + Math.sin(z * 0.31) * 2) * Math.cos(z * 0.37 - x * 0.11);
      p.setY(i, y); uv.setXY(i, x / 9, z / 9);
      C.copy(shades[0]).lerp(shades[v > 0 ? 1 : 2], Math.abs(v)).lerp(hill, smooth(y / 7) * 0.9);
      if (river) C.lerp(bank, 1 - smooth((map.riverDist(x, z) - river.width - 0.1) / (lava ? 3 : 1.3)));
      C.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, this.groundMat); ground.receiveShadow = true; this.world.add(ground);
    this.flow = null;
    if (river) { // the liquid is a flat sheet that only shows where the ground is carved below it
      const v = [], u = [], R = river.width + 1.6;
      for (let x = -99; x < 99; x += 1.5) for (let z = -79; z < 79; z += 1.5) if (map.riverDist(x + 0.75, z + 0.75) < R) for (const [a, b] of [[0, 0], [0, 1.5], [1.5, 1.5], [0, 0], [1.5, 1.5], [1.5, 0]]) { v.push(x + a, -0.34, z + b); u.push((x + a) / 6, (z + b) / 6); }
      const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); w.computeVertexNormals();
      this.flow = this.liquid[river.kind]; const m = new THREE.Mesh(w, this.flow); m.receiveShadow = true; this.world.add(m);
    }
    // road ribbons with a darker verge
    const ribbon = ({ pts: P, len }, w, y, mat, color) => {
      const v = [], u = [];
      const side = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; };
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], m = side(i - 1), n = side(i), q = [[a[0] - m[0], a[1] - m[1]], [a[0] + m[0], a[1] + m[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]], s = [[0, len[i - 1]], [1, len[i - 1]], [1, len[i]], [0, len[i]]];
        for (const k of [0, 1, 2, 0, 2, 3]) { v.push(q[k][0], y, q[k][1]); u.push(s[k][0], s[k][1] / 3.4); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      mat.color.set(color); mat.side = THREE.FrontSide; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.world.add(m);
    };
    map.paths.forEach((path, i) => { ribbon(path, 1, 0.03 + i * 0.004, this.edgeMat, t.edge); ribbon(path, 0.84, 0.06 + i * 0.004, this.roadMat, t.road); });
    const seen = [];
    if (river) for (const path of map.paths) for (let d = 0, from = null; d < path.total; d += 0.2) { // a bridge wherever the road meets the river
      const q = pathAt(path, d), wet = map.riverDist(q.x, q.z) < river.width + 0.5;
      if (wet && from === null) from = d;
      if (!wet && from !== null) { const m = pathAt(path, (from + d) / 2), b = makeBridge(d - from); b.position.set(m.x, 0.02, m.z); b.rotation.y = Math.atan2(m.dx, m.dz); this.world.add(b); seen.push([m.x, m.z, (d - from) / 2]); from = null; }
    }
    const dry = (x, z, gap = 0.4) => !river || map.riverDist(x, z) > river.width + gap;
    const scatter = (geo, list, vary = 0, shadow = true) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, plantMat, list.length); list.forEach(([x, z, s, y = 0], i) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, rnd() * 6, 0)), S.set(s, s * (0.85 + rnd() * 0.35), s))); const k = 1 - vary / 2 + rnd() * vary; m.setColorAt(i, C.setRGB(k * (1 + rnd() * vary * 0.4), k, k * (1 - rnd() * vary * 0.3))); }); m.castShadow = shadow; m.receiveShadow = true; this.world.add(m); };
    const trees = [], rocks = [], tufts = [], flowers = [], pebbles = [];
    map.blocked.forEach(([c, r], i) => { if (i % 3 === 2) rocks.push([cellX(c), cellZ(r), 1.15]); else trees.push([cellX(c) - 0.3, cellZ(r), 0.95], [cellX(c) + 0.5, cellZ(r) + 0.45, 0.6]); });
    for (let i = 0; i < 520; i++) { const x = (rnd() - 0.5) * 130, z = (rnd() - 0.5) * 100; if (Math.abs(x) < 25 && Math.abs(z) < 16 || !dry(x, z, 1.6)) continue; if (z > 17 && z < 30 && rnd() < 0.6) continue; (rnd() < 0.86 ? trees : rocks).push([x, z, 1 + rnd() * 1.1, lift(x, z) - 0.1]); }
    for (const path of map.paths) for (let d = 1; d < path.total - 1; d += 0.5) { const q = pathAt(path, d), l = Math.hypot(q.dx, q.dz), s = rnd() < 0.5 ? -1 : 1, x = q.x - q.dz / l * s, z = q.z + q.dx / l * s; if (dry(x, z, 0.9) && !map.paths.some(o => { for (let e = 0; e < o.total; e += 0.7) { const w = pathAt(o, e); if (Math.hypot(w.x - x, w.z - z) < 0.8) return true; } return false; })) pebbles.push([x, z, 0.13 + rnd() * 0.17]); }
    for (let i = 0; i < 900; i++) { const x = (rnd() - 0.5) * 48, z = (rnd() - 0.5) * 31, c = Math.round(x / CELL + (COLS - 1) / 2), r = Math.round(z / CELL + (ROWS - 1) / 2); if (!map.isRoad(c, r) && dry(x, z, 0.5)) (i % 5 ? tufts : flowers).push([x, z, 0.6 + rnd() * 0.7]); }
    if (river) for (let i = 1; i < river.pts.length; i++) { const [a, b] = [river.pts[i - 1], river.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.8) for (const s of [-1, 1]) { const w = river.width * (0.98 + rnd() * 0.2) * s, x = a[0] + (b[0] - a[0]) * k / L - (b[1] - a[1]) / L * w, z = a[1] + (b[1] - a[1]) * k / L + (b[0] - a[0]) / L * w; if (rnd() < 0.75 && map.riverDist(x, z) > river.width * 0.8 && !seen.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7)) rocks.push([x, z, 0.25 + rnd() * 0.35, -0.2]); } }
    scatter(makeTree(t), trees, 0.28); scatter(makeRock(lava ? '#4a3f3f' : t.edge), rocks, 0.2); scatter(makePebble(t.edge), pebbles, 0.25, false); scatter(makeTuft(t), tufts, 0.3, false); scatter(makeFlower(t), flowers, 0.1, false);
    const gate = makeGate(CLANS[clan].color), e = this.gateAt = map.paths[0].pts.at(-1); gate.position.set(e[0] + 0.6, 0, e[1]); this.world.add(gate);
    for (const { pts: [s] } of map.paths) { const cave = makeCave(); cave.position.set(s[0] - 0.6, 0, s[1]); this.world.add(cave); }
  }
  // Clears all units; on the title screen the clan's towers are put on show.
  reset(show) {
    for (const m of [this.towers, this.creeps, this.shots]) { for (const o of m.values()) (o.root || o).removeFromParent(); m.clear(); }
    for (const b of this.beams) b.o.removeFromParent();
    this.beams = []; this.parts = []; this.select(null); this.setGhost(null);
    this.stage?.removeFromParent(); this.stage = null;
    if (show) {
      this.stage = new THREE.Group();
      CLANS[show].towers.forEach((t, i) => { const o = makeTower(t, show); o.position.set(i % 3 * 2.9 + (i < 3 ? 1.2 : 0), 0, i < 3 ? -2.7 : 0); this.stage.add(o); });
      this.scene.add(this.stage);
      const wide = this.camera.aspect > 1.05;
      const [x, z] = this.map.stage; this.stage.position.set(x, 0, z);
      if (wide) { this.controls.target.set(x + 1.5, 1.1, z - 1); this.camera.position.set(x + 1.5, 8.4, z + 14.5); }
      else { this.controls.target.set(x + 3.4, -4.6, z - 1); this.camera.position.set(x + 3.4, 11, z + 25); }
      this.controls.update();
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
      if (e.tower.form.attack === 'pulse') this.shock(e.tower.x, e.tower.z, e.tower.stats.range, col);
      if (e.tower.form.attack === 'melee') this.beam([e.tower.x, 1.3, e.tower.z], [e.x, 0.7, e.z], '#ffffff', 0.14, 0.12);
    }
    if (e.t === 'pierce' && v) this.beam([e.tower.x, v.root.userData.muzzle, e.tower.z], [e.x, 0.6, e.z], col, 0.11, 0.2);
    if (e.t === 'beam') for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i]; this.beam([a[0], a[2], a[1]], [b[0], b[2], b[1]], this.clan === 'ogre' ? '#8fe6ff' : '#bff4ff', 0.1, 0.18); }
    if (e.t === 'burst') { this.shock(e.x, e.z, e.r, col); this.burst(e.x, e.air ? 3 : 0.4, e.z, col, 12, 4, 1.3); }
    if (e.t === 'hit') { const c = this.creeps.get(e.creep.id); if (c) c.flinch = 1; }
    if (e.t === 'die') { const c = e.creep; this.burst(c.x, c.b.air ? 3 : 0.6, c.z, c.b.boss ? '#ffcf5a' : '#e9ddc8', c.b.boss ? 60 : 9, c.b.boss ? 8 : 3.2, c.b.boss ? 2 : 1); if (c.b.boss) this.shake = 0.5; }
    if (e.t === 'push') this.burst(e.creep.x, e.creep.b.air ? 3 : 0.6, e.creep.z, '#9cf5e0', 5, 3);
    if (e.t === 'execute') this.burst(e.creep.x, 0.9, e.creep.z, '#ff4a6a', 14, 4.5, 1.3);
    if (e.t === 'build' || e.t === 'sell') this.burst(e.tower.x, 0.3, e.tower.z, '#d8c7a3', 16, 3.5);
    if (e.t === 'enhance' || e.t === 'ascend' || e.t === 'path') this.burst(e.tower.x, 1.2, e.tower.z, CLANS[this.clan].color, e.t !== 'enhance' ? 50 : 12, e.t !== 'enhance' ? 7 : 4, 1.2);
    if (e.t === 'summon') { this.shock(e.creep.x, e.creep.z, 4.5, '#ff6a45'); this.burst(e.creep.x, 1, e.creep.z, '#ff6a45', 30, 6, 1.5); this.shake = 0.25; }
    if (e.t === 'power') {
      if (e.clan === 'ogre') { this.shake = 0.9; for (const r of [8, 16, 25]) this.shock(0, 0, r, '#ff9a4d'); }
      for (const c of this.creeps.values()) { const { x, y, z } = c.root.position; if (e.clan === 'elf') for (let i = 0; i < 2; i++) this.beam([x - 3 + i, 16, z - 2], [x + i * 0.4, y + 0.4, z], '#dfffd0', 0.1, 0.25 + i * 0.12); this.burst(x, y + 0.6, z, SHOT_COLOR[e.clan], 8, 4, 1.2); }
      for (const t of this.towers.values()) { const p = t.root.position; if (e.clan === 'human') { this.shock(p.x, p.z, 1.7, '#ffd98a'); this.burst(p.x, 1.5, p.z, '#ffd98a', 10, 4, 1.1); } }
      if (e.clan === 'veil') for (const r of [10, 20, 30]) this.shock(0, 0, r, '#b58cf0');
    }
    if (e.t === 'leak') { this.shake = Math.max(this.shake, 0.3); this.burst(this.gateAt[0], 1.5, this.gateAt[1], '#ff5a45', 20, 5, 1.4); }
  }

  /* ---------- every frame ---------- */
  draw(game, dt, live) {
    this.time += dt; const T = this.time;
    if (this.flow) this.flow.map.offset.set(Math.sin(T * 0.2) * 0.04, this.map.river.kind === 'lava' ? T * 0.03 : T * 0.09);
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
      const tier = tierOf(t); if (tier !== v.tier || t.path !== v.path) { v.crest?.removeFromParent(); v.crest = makeCrest(tier, CLANS[game.clan].color, t.path); v.root.add(v.crest); v.tier = tier; v.path = t.path; }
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
      let d = Math.atan2(c.dx, c.dz) + (c.fearT > 0 ? Math.PI : 0) - v.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.root.rotation.y += d * (live ? 0.2 : 0);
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
      const st = c.fearT > 0 ? '#b58cf0' : c.stunT > 0 ? '#ffffff' : c.burnT > 0 ? '#ff8a3d' : c.slowT > 0 ? '#7fe0ff' : c.curseT > 0 ? '#ff6fd0' : null;
      if (st && aura < 199) { this.auras.setMatrixAt(aura, M.compose(V.set(c.x, y + 0.12, c.z), Q.identity(), S.setScalar(c.b.size * 1.25))); this.auras.setColorAt(aura++, C.set(st)); }
      if (live && c.burnT > 0 && Math.random() < 0.12) this.burst(c.x, y + 0.6, c.z, '#ff8a3d', 1, 1.5, 0.9);
    }
    this.flush(this.barBack, bars); this.flush(this.barFill, bars); this.flush(this.auras, aura);
    for (const [id, v] of this.creeps) if (!seen.has(id)) { v.root.removeFromParent(); this.creeps.delete(id); }
  }
  syncShots(game) {
    const seen = new Set();
    for (const s of game.shots) {
      seen.add(s.id); let o = this.shots.get(s.id); const type = s.tower.type, splash = s.tower.form.attack === 'splash', kind = SHOT[type] || 'orb';
      if (!o) { o = new THREE.Mesh(this.shotGeo[kind], type === 'tar' ? this.tarMat : kind === 'rock' ? this.rockMat : kind === 'hawk' ? solidMat : this.colorMat(type === 'wisp' ? '#8ff0d8' : SHOT_COLOR[game.clan])); this.fx.add(o); this.shots.set(s.id, o); }
      const p = Math.min(1, s.p), y0 = this.towers.get(s.tower.id)?.root.userData.muzzle || 1.5, y1 = s.air ? 3 : 0.6;
      o.position.set(s.x, y0 + (y1 - y0) * p + Math.sin(p * Math.PI) * (splash ? 2.6 : 0.25), s.z);
      if (kind === 'arrow' || kind === 'hawk') o.lookAt(s.tx, y1, s.tz); else o.rotation.x += 0.2;
      if (kind === 'orb' && Math.random() < 0.4) this.burst(o.position.x, o.position.y, o.position.z, o.material.color.getStyle(), 1, 0.6, 0.7);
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
