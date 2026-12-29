// Draws the game: world, towers, creeps, effects. Reads the Game object, never changes rules.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { COLS, ROWS, CELL, cellX, cellZ, CLANS, CREEPS, comingUp } from './data.js';
import { getMap, pathAt } from './sim.js';
import { Crowd } from './crowd.js';
import { air, setFine, crowdMats, solidMat, plantMat, leafMat, leafShadow, groundMat, waterMat, lavaMat, drawPlan, bedAt } from './surface.js';
import { Sky } from './sky.js';
import { Fx } from './fx.js';
import { Arms } from './weapons.js';
import { operate } from './machines.js';
import { Mover, move, fight, topple } from './motion.js';
import { setDetail, makePalm, makeBanana, makeTower, makeCrest, makeCreep, refine, warm, warmTower, makeTree, makeRock, makeStump, makePebble, makeTuft, makeFlower, makeGate, makeCave, makeBridge, makeHawkShot, makeFlask, makeCoinShot, makeShot, makeArrow, makeShop, makeBush, makeLog, makeRuin, makeCoin } from './models.js';
import { Finish } from './finish.js';
import { Parade, IDS, FACE, SPOT } from './parade.js';

// Each clan's homeland gives the map its own soil and plants; sky.js handles light and weather.
const THEMES = {
  elf: { sky: '#6f8f9c', gnd: '#2c4042', grass: ['#3a5a42', '#466a48', '#31503f'], road: '#7d705e', stone: '#78818a', leaf: '#2c5a3c', leaf2: '#8fb898', trunk: '#4a4a42', hill: '#33524a', flower: '#f4faf0', look: 'morning', soil: '#564638' },
  human: { sky: '#b8a488', gnd: '#4c4c38', grass: ['#565e3c', '#686a42', '#4a5638'], road: '#8a7258', stone: '#8a8480', leaf: '#465a30', leaf2: '#6a6e38', trunk: '#4f3c30', hill: '#565e3e', flower: '#a83a34', look: 'noon', soil: '#64503a' },
  ogre: { sky: '#a0583e', gnd: '#46291f', grass: ['#5e5030', '#6a5836', '#50462c'], road: '#4a362e', stone: '#5f4e44', leaf: '#54502c', leaf2: '#665a32', trunk: '#382822', hill: '#6a3c2c', flower: '#c07a34', look: 'dusk', soil: '#5a3e28' },
  veil: { sky: '#4c4273', gnd: '#2c2440', grass: ['#5a586c', '#686478', '#4e4c60'], road: '#8e869e', stone: '#6a6285', leaf: '#4b3f6b', leaf2: '#4b3f6b', trunk: '#302840', dead: true, hill: '#443a68', flower: '#9f7cf0', look: 'night', soil: '#3f3648' },
  mage: { sky: '#8fa89a', gnd: '#38463c', grass: ['#5c6a46', '#6e7a4c', '#4c5a42'], road: '#86766a', stone: '#7c8a86', leaf: '#4c6a4a', leaf2: '#a8733a', trunk: '#4a382e', hill: '#566a5c', flower: '#e08a3a', look: 'morning', soil: '#5a4a3c' },
  dwarf: { sky: '#98a2b0', gnd: '#404248', grass: ['#5a6056', '#6a6e62', '#4c524c'], road: '#8f7d66', stone: '#74747a', leaf: '#344c40', leaf2: '#466050', trunk: '#3c3028', hill: '#64666e', flower: '#e0a44c', look: 'noon', soil: '#4c443e' },
};
// Graphics levels. dpr: sharpest pixel ratio used. plants: share of scenery drawn. glow: bloom around lights and lava.
export const QUALITY = {
  low: { name: 'Low', dpr: 1.4, shadow: 1024, plants: 0.35, fine: 0, detail: 0.6 },
  medium: { name: 'Medium', dpr: 1.7, shadow: 2048, plants: 0.55, fine: 1, glow: true, samples: 2, detail: 0.75 },
  high: { name: 'High', dpr: 2, shadow: 3072, plants: 1, fine: 2, glow: true, samples: 4, contact: true, lights: true, detail: 1 },
};
// Effects levels: how much smoke, sparks, mist, rain and loose light is drawn. They are separate from the graphics level, cost nothing to change in a fight, and never change the rules.
// puffs: most clouds and sparks at once. linger: how long smoke hangs. rich: 0 = only what the fight needs, 2 = everything. air: share of the weather's mist, dust and rain.
export const EFFECTS = {
  low: { name: 'Low', density: 0.4, puffs: 220, marks: 50, linger: 0.7, rich: 0, air: 0.25 },
  medium: { name: 'Medium', density: 0.7, puffs: 460, marks: 95, linger: 0.9, rich: 1, air: 0.6 },
  high: { name: 'High', density: 1, puffs: 860, marks: 150, linger: 1, rich: 2, air: 1, lights: true },
};
const LAMP = { elf: '#7dffb8', veil: '#8a62ff', mage: '#ffa850', dwarf: '#ff8a3a' }; // colour of each clan's lamplight; the others burn plain fire
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), E = new THREE.Euler();
const noise = (x, z) => Math.sin(x * 0.21 + 1.7) * Math.cos(z * 0.17) + Math.sin(x * 0.09 - z * 0.13) * 1.4;
function rand(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const drop = o => { if (!o) return; o.removeFromParent(); o.traverse(m => m.geometry?.dispose()); }; // takes a model away and frees its shapes

const CAVE = [[-3, 0, 2.8], [-3, 2.6, 2], [0, 3.8, 1.6], [1, 0, 3]], CORE = [[3, 0, 3.6], [-0.5, 0, 4], [1, 7.6, 2.8], [3, 5, 1.5]]; // corners of the cave and the core, from the end of the road: along it, up, and to both sides
export class View {
  constructor(canvas, quality, effects) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene(); this.sky = new Sky(this.renderer, this.scene);
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 260);
    const o = this.controls = new OrbitControls(this.camera, canvas);
    o.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    o.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    Object.assign(o, { enableDamping: true, dampingFactor: 0.12, minDistance: 14, maxDistance: 125, minPolarAngle: 0.25, maxPolarAngle: 1.2, screenSpacePanning: false });
    this.world = new THREE.Group(); this.crowd = new Crowd(); this.units = this.crowd.units; this.fx = new THREE.Group(); // units are drawn by the crowd, in batches
    this.scene.add(this.world, this.crowd.root, this.fx); this.tick = 0; this.sharp = 1;
    this.towers = new Map(); this.creeps = new Map(); this.shots = new Map();
    this.time = 0; this.shake = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.battle = new Arms(this, new Fx(this.scene)); this.battle.fx.calm = this.calm; this.effects = EFFECTS[effects]; this.makePools(); this.setQuality(quality); this.setEffects(effects);
    this.controls.addEventListener('start', () => { this.untouched = false; }); addEventListener('resize', () => this.resize()); this.resize(); this.home();
  }
  // Changing the level rebuilds the world, because scenery and models have fewer parts on the lower ones.
  setQuality(id) {
    const q = this.quality = QUALITY[id]; this.level = id; this.crowd.clear(); setDetail(q.detail); setFine(q.fine); this.prime(); this.battle.fx.setLevel(q, this.effects);
    const sh = this.sky.sun.shadow; sh.mapSize.set(q.shadow, q.shadow); sh.map?.dispose(); sh.map = null; this.tick = 0;
    this.composer?.passes.forEach(p => p.dispose?.()); this.composer?.dispose(); this.composer = this.finish = null;
    if (q.glow) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.samples, ...(q.contact && { depthTexture: new THREE.DepthTexture(1, 1) }) }));
      this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(this.finish = new Finish(this.camera, this.sky, q.contact)); this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.32, 1.1)); this.composer.addPass(new OutputPass());
    }
    this.resize();
    for (const m of [this.towers, this.creeps]) { for (const v of m.values()) v.root.removeFromParent(); m.clear(); } this.battle.clear(); // drawn again from the rules next frame
    if (this.clan) { const { clan, map, shown } = this; this.clan = null; this.setWorld(clan, map.id); this.table?.dispose(); this.table = null; if (shown) this.reset(shown); }
  }
  setEffects(id) { this.effects = EFFECTS[id]; this.battle.fx.setLevel(this.quality, this.effects); this.sky.amount(this.effects.air); }
  prime() { // draws one empty copy with every batch material, so their shaders are ready before the first fight
    this.primer?.removeFromParent(); const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['kind', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n));
    this.primer = new THREE.Group(); this.primed = 0; for (const mat of crowdMats()) { const m = new THREE.InstancedMesh(g, mat, 1); m.setMatrixAt(0, M.identity()); m.setColorAt(0, C.setRGB(0, 0, 0)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.primer.add(m); }
    for (const mat of [solidMat]) { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.primer.add(m); } this.scene.add(this.primer);
  }
  sharpness(k) { this.sharp = k; this.resize(); } // share of the level's resolution; lowered by main.js when a device cannot keep up
  slid = new THREE.Vector3(); slideTo = new THREE.Vector3();
  resize() {
    const w = innerWidth, h = innerHeight, r = Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio, this.quality?.dpr || 1) * this.sharp);
    this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); this.composer?.setPixelRatio(r); this.composer?.setSize(w, h);
    const tall = w < h * 0.85, turned = this.tall !== undefined && this.tall !== tall; this.tall = tall;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.map && (w !== this.wide || h !== this.high)) turned || this.untouched ? this.home() : this.frame(true); this.wide = w; this.high = h; this.face();
  }
  // The one size of the board: as near as possible while the whole road, the cave and the core fit between the menus. It is also the farthest anyone can zoom out.
  // The full size of the caves and the core counts (CAVE, CORE), and so do the places for towers beside the road and the head of a boss on it (5 high). The wave panel is at the top on an upright phone, at the lower left on tablets and computers. There the board may use the corner above it; below `hole` it stays to the right.
  home() { this.frame(); this.untouched = true; }
  frame(keep = false) { // keep = only work out the farthest distance, leave the camera where the player put it
    const c = this.camera, o = this.controls, tall = this.tall, was = keep && [c.position.clone(), o.target.clone()]; if (!keep) { this.slid.set(0, 0, 0); this.slideTo.set(0, 0, 0); }
    const box = q => { const b = document.querySelector(q)?.getBoundingClientRect(); return b?.width ? b : null; }, W = innerWidth, H = innerHeight, phone = matchMedia('(max-width:760px),(max-height:480px)').matches, left = box('#left'), top = box('#top')?.bottom || 56, low = box('#build')?.top || H - 100;
    const x0 = tall ? 8 : (left?.right || 210) + 4, x1 = W - 8, y0 = tall && phone ? Math.max(top, left?.bottom || 0, 164) + 2 : top + 4, y1 = (tall && !phone ? Math.min(low, box('#next')?.top || low) : low) - 4; // the free part of the screen
    const hole = tall ? 1e9 : phone ? -1e9 : Math.min(box('#next')?.top || H, H - 550) - 4; // the panel grows with the waves, up to 550 pixels
    const from = tall ? [0.66, 0.75, 0] : [0, 0.79, 0.613], P = []; // upright phones look along the road, from the core towards the cave
    if (this.map) { for (const p of this.map.paths) { for (const [x, z] of p.pts) { for (const s of [-1.3, 1.3]) P.push([x, 0, z + s]); if (!tall) P.push([x, 5, z]); } const [x, z] = p.pts[0]; P.push([x, 3, z]); } const [x, z] = this.map.paths[0].pts.at(-1); P.push([x, 3.5, z], [x + (tall ? 2 : 3), 0, z]);
      { const add = (list, [x, z]) => { for (const [a, h, b] of list) P.push([x + a, h, z - b], [x + a, h, z + b]); }; for (const p of this.map.paths) add(CAVE, p.pts[0]); add(CORE, this.gateAt || [x, z]);
        const spots = []; for (let q = 0; q < COLS; q++) for (let r = 0; r < ROWS; r++) if (this.map.buildable(q, r) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.map.isRoad(q + a, r + b))) spots.push([q, r]);
        for (const i of [0, 1]) for (let n = 0; n < COLS; n++) { const line = spots.filter(p => p[i] === n).sort((p, q) => p[1 - i] - q[1 - i]); if (line.length) for (const [q, r] of [line[0], line.at(-1)]) for (const s of [-0.7, 0.7]) P.push([cellX(q) + s, 0, cellZ(r) + s]); } } // and the places for towers beside the road: the outermost of every row and column
    } else P.push([-20, 0, -12], [20, 0, 12], [-20, 0, 12], [20, 0, -12]);
    let d = 60, x = 0, z = 0; const put = () => { o.target.set(x, 0, z); c.position.set(x + d * from[0], d * from[1], z + d * from[2]); c.lookAt(o.target); c.updateMatrixWorld(); }, Q = P.map(() => [0, 0]);
    const centre = t => { // moves the board to its place in the free part (t = 0.5 the middle, 0 the top); returns how much too large it is (1 = just fits)
      put(); let a = 1e9, b = -1e9, e = 1e9, g = -1e9, low = 1e9; M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); for (let i = 0; i < P.length; i++) { V.set(...P[i]).applyMatrix4(M); const u = Q[i][0] = (V.x + 1) * W / 2, v = Q[i][1] = (1 - V.y) * H / 2; a = Math.min(a, u); b = Math.max(b, u); e = Math.min(e, v); g = Math.max(g, v); }
      const dy = y0 - e + t * (y1 - y0 - g + e); for (const [u, v] of Q) if (v + dy > hole) low = Math.min(low, u); // the leftmost point beside the panel
      const unit = H / (2 * d * Math.tan(c.fov * Math.PI / 360)), sx = -(Math.max(8 - a, x0 - low) + x1 - b) / 2 / unit, sy = -dy / unit / from[1]; if (tall) { z -= sx * 0.9; x += sy * 0.9; } else { x += sx * 0.9; z += sy * 0.9; }
      return Math.max((b - a) / (x1 - 8), (b - low) / (x1 - x0), (g - e) / (y1 - y0));
    };
    const settle = t => { for (let n = 0; n < 6; n++) if (centre(t) > 1.002 && n > 4) return false; return true; }, nearest = t => { let near = 30, away = phone ? 150 : 130; for (let i = 0; i < 10; i++) { d = (near + away) / 2; settle(t) ? away = d : near = d; } return away; };
    const tries = (tall || phone ? [0.5] : [0.5, 0.4, 0.3, 0.2, 0.1, 0]).map(t => [t, nearest(t)]), best = Math.min(...tries.map(q => q[1])), [at, dist] = tries.find(q => q[1] <= best * 1.04); d = dist; settle(at); settle(at); // near the top more of the board clears the panel; the place nearest the middle that costs little size wins
    put(); this.far = d; this.grow = Math.min(1.35, Math.max(1, 13 * 2 * d * Math.tan(c.fov * Math.PI / 360) / H)); // on a small screen the creatures are drawn a little larger, or nobody could tell them apart
    this.rest = o.target.clone(); o.maxDistance = d; this.sky.reach = P.reduce((m, p) => Math.max(m, V.set(...p).applyMatrix4(c.matrixWorldInverse).z * -1), 0); this.sky.apply();
    if (keep) { c.position.copy(was[0]); o.target.copy(was[1]); } if (o.enabled) o.update();
  }

  /* ---------- pooled instances ---------- */
  makePools() {
    const pool = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.setColorAt(0, C.set('#fff')); this.fx.add(m); return m; };
    const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o });
    this.coins = pool(makeCoin(), new THREE.MeshStandardMaterial({ color: '#ffc23a', metalness: 0.8, roughness: 0.3, emissive: '#8a4a00', emissiveIntensity: 0.55 }), 300);
    this.barBack = pool(new THREE.PlaneGeometry(1, 1), flat('#1b1512', { depthTest: false, transparent: true, opacity: 0.8 }), 200); this.barFill = pool(new THREE.PlaneGeometry(1, 1), flat('#fff', { depthTest: false, transparent: true }), 200); // see-through ones are drawn last, so no limb covers a bar
    this.barBack.renderOrder = 12; this.barFill.renderOrder = 13;
    this.tiles = pool(new THREE.PlaneGeometry(CELL * 0.88, CELL * 0.88).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.2, depthWrite: false }), COLS * ROWS);
    this.tiles.visible = false; for (let i = 0; i < COLS * ROWS; i++) this.tiles.setColorAt(i, C.set('#fff'));
    this.range = new THREE.Group(); this.range.visible = false;
    this.range.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.1, depthWrite: false })), new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 80).rotateX(-Math.PI / 2), flat('#fff', { transparent: true, opacity: 0.85, depthWrite: false })));
    this.range.position.y = 0.12; this.fx.add(this.range);
    this.shotGeo = { arrow: makeArrow(), bolt: makeArrow(true), rock: makeShot(), ball: makeShot(true), hawk: makeHawkShot(), flask: makeFlask(), coin: makeCoinShot() };
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,255,255,0.5)'); q.addColorStop(0.65, 'rgba(255,255,255,0.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    this.lamps = pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false }), 60); // pools of lamplight after dark
    this.shades = pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0a0806', map: this.lamps.material.map, transparent: true, depthWrite: false, opacity: 0.62 }), 260); this.shades.renderOrder = -1; // soft dark patch where a unit stands
  }

  /* ---------- world ---------- */
  setWorld(clan, mapId) {
    if (this.clan === clan && this.map?.id === mapId) return;
    this.clan = clan; const map = this.map = getMap(mapId), river = map.river, lava = river?.kind === 'lava';
    const t = THEMES[clan], rnd = rand(42);
    this.world.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); this.world.clear();
    this.sky.home(t.sky, t.gnd); groundMat.userData.soil.value.set(t.soil); groundMat.userData.road.value.set(t.road); { const light = c => { C.set(c); return C.r * 0.21 + C.g * 0.72 + C.b * 0.07; }; groundMat.userData.lift.value = light(t.road) > light(t.grass[0]) ? 1 : -1; } drawPlan(map);
    let n = 0; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (map.buildable(c, r)) this.tiles.setMatrixAt(n++, M.makeTranslation(cellX(c), 0.09, cellZ(r)));
    this.tiles.count = n; this.tiles.instanceMatrix.needsUpdate = true;
    // ground: flat under the board, rolling hills outside, carved where the river runs
    const smooth = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
    const hills = (x, z) => { const o = Math.max(Math.abs(x) - 25, Math.abs(z) - 16, 0), hill = o ? smooth(o / 14) * (2.2 + noise(x, z) * 1.6) + Math.max(0, o - 16) * 0.3 * (1 + 0.5 * noise(z * 1.3, x)) : 0; return river ? hill * smooth((map.riverDist(x, z) - river.width) / 9) : hill; };
    const lift = (x, z) => hills(x, z) + (river ? bedAt(map.riverDist(x, z) / river.width) : 0);
    const shades = t.grass.map(c => new THREE.Color(c)), hill = new THREE.Color(t.hill);
    const land = (g, high, under = () => 0) => { // gives a flat sheet its height, slope and colours
      const p = g.attributes.position, col = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = high(x, z), v = Math.sin(x * 0.43 + Math.sin(z * 0.31) * 2) * Math.cos(z * 0.37 - x * 0.11);
        p.setY(i, y + under(x, z)); V.set(high(x - 0.2, z) - high(x + 0.2, z), 0.4, high(x, z - 0.2) - high(x, z + 0.2)).normalize().toArray(nor, i * 3);
        C.copy(shades[0]).lerp(shades[v > 0 ? 1 : 2], Math.abs(v)).lerp(hill, smooth(y / 7) * 0.9).toArray(col, i * 3);
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; this.world.add(m);
    };
    const field = new THREE.PlaneGeometry(200, 160, ...(this.quality.fine ? [200, 160] : [110, 88])).rotateX(-Math.PI / 2);
    if (river) { // where the river runs this sheet has a hole, and a finer one takes its place
      const p = field.attributes.position, wet = i => map.riverDist(p.getX(i), p.getZ(i)) < river.width * 1.5, ix = field.index.array, left = [];
      for (let i = 0; i < ix.length; i += 3) if (!(wet(ix[i]) && wet(ix[i + 1]) && wet(ix[i + 2]))) left.push(ix[i], ix[i + 1], ix[i + 2]);
      field.setIndex(left);
    }
    land(field, hills, (x, z) => river && map.riverDist(x, z) < river.width * 1.5 ? -4 : 0);
    if (river) {
      const patch = (N, reach, y) => { // squares of size N along the river
        const at = new Map(), v = [], idx = [], put = (i, j) => { const k = i * 4096 + j; if (!at.has(k)) { at.set(k, v.length / 3); v.push(i * N - 99, y, j * N - 79); } return at.get(k); };
        for (let i = 0; i * N < 198; i++) for (let j = 0; j * N < 158; j++) if (map.riverDist((i + 0.5) * N - 99, (j + 0.5) * N - 79) < reach) { const a = put(i, j), b = put(i, j + 1), c = put(i + 1, j + 1), d = put(i + 1, j); idx.push(a, b, c, a, c, d); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); return g;
      };
      land(patch(this.quality.fine ? 0.4 : 0.6, river.width * 1.5 + 1.6, 0), lift, () => 0.008);
      const w = patch(1.2, river.width * 1.15 + 1, -0.34); w.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from(w.attributes.position.array, (_, i) => +(i % 3 === 1)), 3));
      const m = new THREE.Mesh(w, lava ? lavaMat : waterMat); m.receiveShadow = !lava; m.renderOrder = -3; this.world.add(m);
    }
    const seen = [];
    if (river) for (const path of map.paths) for (let d = 0, from = null; d < path.total; d += 0.2) { // a bridge wherever the road meets the river
      const q = pathAt(path, d), wet = map.riverDist(q.x, q.z) < river.width + 0.55;
      if (wet && from === null) from = d;
      if (!wet && from !== null) { const m = pathAt(path, (from + d) / 2), b = makeBridge(d - from); b.position.set(m.x, 0.02, m.z); b.rotation.y = Math.atan2(m.dx, m.dz); this.world.add(b); seen.push([m.x, m.z, (d - from) / 2]); from = null; }
    }
    const dry = (x, z, gap = 0.4) => !river || map.riverDist(x, z) > river.width + gap;
    const scatter = (geo, list, vary = 0, shadow = true) => { if (!list.length) return; const cut = geo.userData.cut, m = new THREE.InstancedMesh(geo, cut ? leafMat : plantMat, list.length); if (cut) m.customDepthMaterial = leafShadow; list.forEach(([x, z, s, y = 0], i) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, rnd() * 6, 0)), S.set(s, s * (0.85 + rnd() * 0.35), s))); const k = 1 - vary / 2 + rnd() * vary; m.setColorAt(i, C.setRGB(k * (1 + rnd() * vary * 0.4), k, k * (1 - rnd() * vary * 0.3))); }); m.castShadow = shadow; m.receiveShadow = true; this.world.add(m); };
    const share = this.quality.plants, trees = [], far = [], palms = [], bananas = [], rocks = [], bank2 = [], tufts = [], flowers = [], pebbles = [];
    map.blocked.forEach(([c, r], i) => { if (i % 3 === 2) rocks.push([cellX(c), cellZ(r), 1.15]); else { trees.push([cellX(c) - 0.2, cellZ(r), 0.92]); (t.dead ? trees : i % 2 ? palms : bananas).push([cellX(c) + 0.6, cellZ(r) + 0.5, 0.62]); } });
    for (let i = 0; i < 560 * share; i++) { const x = (rnd() - 0.5) * 130, z = (rnd() - 0.5) * 100; if (Math.abs(x) < 25 && Math.abs(z) < 16 || !dry(x, z, 1.6)) continue; if (z > 17 && z < 30 && rnd() < 0.6) continue; const w = rnd(); (w < 0.12 ? rocks : t.dead || w < 0.62 ? far : w < 0.86 ? palms : bananas).push([x, z, 1.1 + rnd() * 1.1, lift(x, z) - 0.1]); }
    for (const path of map.paths) for (let d = 1; d < path.total - 1; d += 0.5 / share) { const q = pathAt(path, d), l = Math.hypot(q.dx, q.dz), s = rnd() < 0.5 ? -1 : 1, x = q.x - q.dz / l * s, z = q.z + q.dx / l * s; if (dry(x, z, 0.9) && !map.paths.some(o => { for (let e = 0; e < o.total; e += 0.7) { const w = pathAt(o, e); if (Math.hypot(w.x - x, w.z - z) < 0.8) return true; } return false; })) pebbles.push([x, z, 0.13 + rnd() * 0.17]); }
    const lush = (x, z) => Math.sin(x * 0.42 + Math.sin(z * 0.5) * 1.7) * Math.cos(z * 0.47 - x * 0.16) + Math.sin(x * 1.3 + z * 1.7) * 0.35; // meadows and bare patches
    for (let i = 0; i < 15000 * share; i++) {
      const x = (rnd() - 0.5) * 74, z = (rnd() - 0.5) * 52, L = lush(x, z), f = i % 16 === 0; if (rnd() > (f ? 0.42 : 0.4 + L * 0.42)) continue; if (!dry(x, z, 0.5)) continue;
      const c = Math.round(x / CELL + (COLS - 1) / 2), r = Math.round(z / CELL + (ROWS - 1) / 2); if (map.isRoad(c, r)) continue;
      if (f) for (let k = 0; k < (this.quality.fine ? 4 : 1); k++) flowers.push([x + (rnd() - 0.5) * 0.9, z + (rnd() - 0.5) * 0.9, 0.34 + rnd() * 0.22, lift(x, z) - 0.02]); else tufts.push([x, z, 0.65 + rnd() * 0.5 + Math.max(0, L) * 0.35, lift(x, z) - 0.02]);
    }
    const bushes = [], logs = [], ruins = [], ends = map.paths.flatMap(q => [q.pts[0], q.pts.at(-1)]); // a dressed edge around the board
    for (let i = 0; i < 90 * share; i++) { const x = (rnd() - 0.5) * 72, z = (rnd() - 0.5) * 50; if (Math.abs(x) < 23.6 && Math.abs(z) < 15 || !dry(x, z, 1.4) || x > 20 || ends.some(q => Math.hypot(q[0] - x, q[1] - z) < 5)) continue; const w = i % 12; (w === 3 ? ruins : w === 7 || w === 11 ? logs : bushes).push([x, z, w === 3 ? 1.1 + rnd() * 0.4 : 0.9 + rnd() * 0.7, lift(x, z) - 0.05]); }
    scatter(makeBush(t), bushes, 0.3); scatter(makeLog(t), logs, 0.2); scatter(makeRuin(t.stone), ruins, 0.15);
    if (river) for (let i = 1; i < river.pts.length; i++) { const [a, b] = [river.pts[i - 1], river.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L; k += 0.8) for (const s of [-1, 1]) { const w = river.width * (0.98 + rnd() * 0.2) * s, x = a[0] + (b[0] - a[0]) * k / L - (b[1] - a[1]) / L * w, z = a[1] + (b[1] - a[1]) * k / L + (b[0] - a[0]) / L * w; if (rnd() < 0.75 && map.riverDist(x, z) > river.width * 0.8 && !seen.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7)) bank2.push([x, z, 0.28 + rnd() * 0.42, -0.2]); } }
    scatter(makeTree(t), trees, 0.28); for (const [make, list] of [[makeTree(t, true), far], [makePalm(t), palms], [makeBanana(t), bananas]]) { const near = q => Math.abs(q[0]) < 32 && Math.abs(q[1]) < 23; scatter(make, list.filter(near), 0.3); scatter(make, list.filter(q => !near(q)), 0.3, false); } for (let i = 0; i < 4; i++) scatter(makeRock(lava ? '#4a3f3f' : t.stone, i), rocks.filter((_, j) => j % 4 === i), 0.2); scatter(makeStump(t), bushes.filter((_, j) => j % 7 === 2).map(([x, z, s, y]) => [x + 1.1, z + 0.5, s * 0.8, y]), 0.2); scatter(makePebble(lava ? '#4a3f3f' : t.stone, 2), bank2, 0.25); scatter(makePebble(t.stone), pebbles, 0.25, false); scatter(makeTuft(t, this.quality.fine ? 13 : 8), tufts, 0.3, false); scatter(makeFlower(t), flowers, 0.1, false);
    const gate = makeGate(CLANS[clan].color, clan), e = this.gateAt = map.paths[0].pts.at(-1); gate.position.set(e[0] + 0.6, 0, e[1]); this.world.add(gate);
    const shop = this.shop = makeShop(CLANS[clan].color); shop.position.set(e[0] + 0.9, 0, e[1] + (e[1] > 0 ? -10.8 : 10.8)); shop.rotation.y = -0.45; shop.scale.setScalar(1.3); this.world.add(shop); if (this.peddler) { this.peddler.removeFromParent(); this.peddler.traverse(m => m.geometry?.dispose()); } { const who = this.peddler = shop.userData.who; shop.updateMatrix(); who.updateMatrix(); who.applyMatrix4(shop.matrix); this.units.add(who); who.base = who.rotation.y; } // off the board, past the end of the wall
    for (const { pts: [s] } of map.paths) { const cave = makeCave(); cave.position.set(s[0] - 0.6, 0, s[1]); this.world.add(cave); }
  }
  // Clears all units; on the title screen the clan's towers are put on show.
  reset(show) {
    for (const m of [this.towers, this.creeps, this.shots]) { for (const o of m.values()) (o.root || o).removeFromParent(); m.clear(); }
    this.battle.clear(); this.select(null); this.setGhost(null);
    this.stage?.removeFromParent(); this.table?.hide(); this.stage = null; this.shown = show; if (show) this.sky.set(THEMES[show].look, true);
    this.camera.clearViewOffset(); this.wild(); this.over = false; if (show && !this.cast) {
      this.stage = (this.table ??= new Parade()).show(this.scene, this.units, show); this.wild(...SPOT); this.controls.enabled = false; this.face();
    } else if (show) { // tools/icons.mjs takes its pictures here
      this.stage = new THREE.Group();
      this.cast.forEach((t, i) => { const o = makeTower(t, show); o.position.set(i % 3 * 2.9 + (i < 3 ? 1.2 : 0), 0, i < 3 ? -2.7 : 0); this.stage.add(o); });
      this.units.add(this.stage);
      const wide = this.camera.aspect > 1.05;
      const [x, z] = SPOT; this.stage.position.set(x, 0, z);
      if (wide) { this.controls.target.set(x + 1.5, 1.1, z - 1); this.camera.position.set(x + 1.5, 8.4, z + 14.5); }
      else { this.controls.target.set(x + 3.4, -4.6, z - 1); this.camera.position.set(x + 3.4, 11, z + 25); }
      this.controls.update();
    }
    this.controls.enabled = !show;
  }
  // Takes away the trees that would stand among the clans or before the camera; without a place, everything grows back.
  wild(x, z) {
    for (const [m, i, a] of this.cut || []) { m.setMatrixAt(i, M.fromArray(a)); m.instanceMatrix.needsUpdate = true; } this.cut = []; if (x === undefined) return; const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const m of this.world.children) if (m.isInstancedMesh) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); const tall = m.geometry.boundingBox.max.y; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); const e = M.elements, dx = Math.abs(e[12] - x), dz = e[14] - z; if (dz > -8.5 && dz < 26 && dx < 14 && tall * e[5] > 0.9 || Math.hypot(dx, dz) < 1.6) { this.cut.push([m, i, e.slice()]); m.setMatrixAt(i, none); m.instanceMatrix.needsUpdate = true; } } }
  }
  survey() { this.reset(null); this.over = true; this.controls.enabled = false; this.face(); } // the whole map, for the page where it is chosen
  // Points the camera so that everything in the list just fills what the menu leaves free. The picture is slid into place, so it is seen straight from the front.
  face() {
    const pages = this.over || this.stage && !this.cast; if (!pages) return; const c = this.camera, W = innerWidth, H = innerHeight, box = q => { const b = document.querySelector(q)?.getBoundingClientRect(); return b?.height ? b : null; }, y0 = (box('#title header')?.bottom ?? 60) + 6, y1 = (box('#sheet')?.top ?? H * 0.7) - (this.over ? innerWidth > 760 ? 44 : 60 : 26), up = this.over ? 0.95 : 0.36, [x, z] = this.over ? [0, 0] : SPOT;
    const P = this.over ? this.map.paths.flatMap(p => p.pts).flatMap(([a, b]) => [[a - 1.5, 0, b - 1.5], [a + 1.5, 0, b + 1.5], [a, 3, b]]) : [[-2.7, 0, 0], [2.7, 0, 0], [0, 5.5, 0], [0, 0, 2.4], [0, 4.6, -4.4]].map(([a, h, b]) => [a + x, h, b + z]);
    c.clearViewOffset(); let near = 6, away = 220, b; for (let n = 0; n < 16; n++) { const d = n === 15 ? away : (near + away) / 2; c.position.set(x, d * Math.sin(up), z + d * Math.cos(up)); c.lookAt(x, 0, z); c.updateMatrixWorld(); b = [1e9, -1e9, 1e9, -1e9]; for (const p of P) { const [u, v] = this.project(...p); b = [Math.min(b[0], u), Math.max(b[1], u), Math.min(b[2], v), Math.max(b[3], v)]; } const ok = b[1] - b[0] < W - 16 && b[3] - b[2] < y1 - y0 && V.set(...P[0]).distanceTo(c.position) > 4; if (n < 15) ok ? away = d : near = d; }
    this.aside = [(b[0] + b[1] - W) / 2, (b[2] + b[3] - y0 - y1) / 2]; const unit = this.project(x + 1, 0, z)[0] - this.project(x, 0, z)[0]; this.controls.target.set(x, 0, z); this.sky.reach = c.position.length() + (this.over ? 30 : 14); this.sky.apply();
    if (this.over) this.grip = W * 0.6; else { const t = this.table; t.gap = Math.min(11, W / 2 / unit * 0.9 + 0.3); t.wide = Math.min(5.6, t.gap * 0.62); this.grip = t.gap * unit; } this.slip(0);
  }
  slip(k) { if (this.aside) this.camera.setViewOffset(innerWidth, innerHeight, this.aside[0] + k * innerWidth * 0.5, this.aside[1], innerWidth, innerHeight); } // moves the picture sideways while a map page turns
  page(at) { if (this.table) this.table.at = at; }
  pick(clan, type) { if (this.table) this.table.front[clan] = type; } // the tower that stands in front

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
  pickShop(px, py) { this.ground(px, py); return this.ray.intersectObject(this.shop, true).length > 0; }
  portrait(size = 144) { // a picture of the peddler, taken with the scene as it is now
    const r = this.renderer, d = r.getPixelRatio(), px = Math.min(size, innerWidth, innerHeight) / d, cam = new THREE.PerspectiveCamera(20, 1, 0.5, 60), who = this.shop.userData.who, at = who.localToWorld(new THREE.Vector3(0, 1.68, 0)), cv = document.createElement('canvas');
    cam.position.copy(who.localToWorld(new THREE.Vector3(0.55, 1.7, 2.6))); cam.lookAt(at); r.setViewport(0, 0, px, px); r.setScissor(0, 0, px, px); r.setScissorTest(true); air.uMirror.value = 0; r.render(this.scene, cam); air.uMirror.value = 1;
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); const n = Math.round(px * d); cv.width = cv.height = n; cv.getContext('2d').drawImage(r.domElement, 0, r.domElement.height - n, n, n, 0, 0, n, n); return cv.toDataURL('image/jpeg', 0.9);
  }
  setGhost(type) {
    this.ghost?.removeFromParent(); this.ghost = null; this.tiles.visible = !!type;
    if (type) { this.ghost = makeTower(type, this.clan, false); this.ghost.visible = false; this.units.add(this.ghost); this.ghostType = type; }
    if (!type && !this.selected) this.range.visible = false;
  }
  moveGhost(c, r, ok, range) {
    if (!this.ghost) return;
    const show = c !== null; this.ghost.visible = show && ok; this.range.visible = show;
    if (show) { this.ghost.position.set(cellX(c), 0.05, cellZ(r)); this.showRange(cellX(c), cellZ(r), range, ok ? '#ffffff' : '#ff5a45'); }
  }
  showRange(x, z, r, color) { this.range.visible = true; this.range.position.x = x; this.range.position.z = z; this.range.scale.set(r, 1, r); for (const m of this.range.children) m.material.color.set(color); }
  select(t) { this.selected = t; this.range.visible = false; }
  // The nearer the camera, the farther it may wander from the middle; fully zoomed out the board stays put.
  hold() {
    const g = this.controls.target, c = this.camera.position, r = this.rest || g, room = Math.max(0, 1 - c.distanceTo(g) / (this.far || 60)), lim = (v, m, s, k) => Math.max(m + s - 1 - k * room, Math.min(m + s + 1 + k * room, v));
    V.set(lim(g.x, r.x, this.slid.x, 34), 0, lim(g.z, r.z, this.slid.z, 24)).sub(g); g.add(V); c.add(V);
  }
  // Slides the camera back until tower t stands above screen height y, so the menu at the bottom does not hide it. null slides home again.
  reveal(t, y) {
    const c = this.camera, g = this.controls.target, back = c.position.clone().sub(g).setY(0).normalize(), from = c.position.clone(), at = g.clone(); this.slideTo.set(0, 0, 0); if (!t) return;
    for (let d = 0; d <= 16; d += 0.4) {
      this.slideTo.copy(back).multiplyScalar(d); c.position.copy(from).sub(this.slid).add(this.slideTo); g.copy(at).sub(this.slid).add(this.slideTo);
      c.updateMatrixWorld(); if (this.project(t.x, 0, t.z)[1] < y || Math.abs(g.x + back.x * 0.4) > 20 || g.z + back.z * 0.4 > 14 || g.z + back.z * 0.4 < -13) break;
    }
    c.position.copy(from); g.copy(at); c.updateMatrixWorld();
  }

  /* ---------- events from the rules ---------- */
  handle(e) {
    const v = e.tower && this.towers.get(e.tower.id), c = e.t === 'hit' && this.creeps.get(e.creep.id);
    if (e.t === 'fire' && v) { v.aim = Math.atan2(e.x - e.tower.x, e.z - e.tower.z); v.fired = 0; v.shotAt = e.foe; }
    if (c) { if (c.mover && e.tower) c.mover.knock(Math.atan2(e.creep.x - e.tower.x, e.creep.z - e.tower.z) + Math.PI - c.root.rotation.y, 1.1 / e.creep.b.size); c.flinch = 1; if (!(c.flash > 0)) c.flash = 0.6; } // a short glint, then a rest
    this.battle.event(e);
  }

  /* ---------- every frame ---------- */
  draw(game, dt, live) {
    this.time += dt; const T = this.time;
    if (game) this.sky.set(game.weather); this.thunder = this.sky.update(dt, this.calm, innerHeight * this.renderer.getPixelRatio()); this.lightLamps();
    if (game) { this.syncTowers(game, dt); this.syncCreeps(game, live, dt); this.syncShots(game, dt); this.syncCoins(game); }
    else { this.coins.count = this.barBack.count = this.barFill.count = 0; }
    if (this.stage) this.cast ? this.stage.children.forEach(o => this.idle(o, T, dt)) : this.table.update(dt, o => this.idle(o, T, dt), this.calm);
    if (this.ghost?.visible) this.idle(this.ghost, T, dt);
    if (this.peddler) { const p = this.peddler; p.rotation.y = p.base + Math.sin(T * 0.4) * 0.14; fight(p.children[0].pose, p.mover ??= new Mover(4), 0, 9, 1, dt); }
    if (this.fits && game) for (const t of game.towers) { const ok = this.fits.ok.has(t.id), over = this.fits.over === t.id; if (ok || over) this.battle.ringAt(t.x, t.z, over ? 1.75 : 1.4 + Math.sin(T * 5) * 0.06, ok ? '#a8ffb0' : '#ff5a45', over ? 1 : 0.75); }
    this.prepare(game); if (this.gateAt) this.battle.core(dt); { const L = this.sky.now, d = this.battle.fx.day.value; d.copy(L.fill).multiplyScalar(L.fillI * 0.3).add(C.copy(L.sun).multiplyScalar(L.power * 0.2)).addScalar(0.08); } this.battle.fx.height = this.renderer.domElement.height; this.battle.update(dt, this.camera); this.contacts();
    const sel = this.selected; if (sel && !this.ghost) this.showRange(sel.x, sel.z, sel.stats.range, CLANS[this.clan].color);
    if (this.slid.distanceToSquared(this.slideTo) > 1e-6) { V.copy(this.slideTo).sub(this.slid).multiplyScalar(1 - Math.exp(-Math.max(dt, 0.016) * 9)); this.slid.add(V); this.camera.position.add(V); this.controls.target.add(V); }
    if (this.controls.enabled) { this.controls.update(); this.hold(); }
    this.crowd.draw(); if (this.primer && this.primed++ > 3) { this.primer.removeFromParent(); this.primer = null; }
    if (this.primer && this.primed === 2 && !this.composer) this.renderer.compile(this.scene, this.camera); // effects too, which are still hidden
    const map = this.renderer.shadowMap; map.autoUpdate = !!this.quality.contact; if (!map.autoUpdate) map.needsUpdate = this.tick++ % 2 === 0; // shadows every other frame, except on High
    let sx = 0, sy = 0; this.shake = Math.max(0, this.shake - dt); if (this.shake && !this.calm) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; }
    this.camera.position.x += sx; this.camera.position.y += sy;
    if (this.composer) { const g = this.finish.grade.uniforms, L = this.sky.now; g.sun.value.copy(L.sun); g.night.value = L.bugs; this.composer.render(dt); } else this.renderer.render(this.scene, this.camera);
    this.camera.position.x -= sx; this.camera.position.y -= sy;
  }
  lightLamps() {
    const n = this.sky.now, k = Math.max(n.bugs, n.rain * 0.45); let i = 0;
    const put = (x, z, r, color) => { this.lamps.setMatrixAt(i, M.compose(V.set(x, 0.1, z), Q.identity(), S.set(r, 1, r))); this.lamps.setColorAt(i++, C.set(color).multiplyScalar(k * 0.42)); };
    if (k > 0.03 && this.map) { put(this.gateAt[0] - 0.8, this.gateAt[1], 10, LAMP[this.clan] || '#ff9a45'); put(this.shop.position.x - 1, this.shop.position.z + 1, 8, '#ffb050'); for (const { pts: [q] } of this.map.paths) put(q[0] + 1.2, q[1], 8, '#ff5a35'); for (const t of this.towers.values()) if (i < 58) put(t.root.position.x, t.root.position.z, 5 + t.tier, LAMP[this.clan] || '#ffa050'); }
    this.flush(this.lamps, i);
  }
  contacts() { // contact patches under towers and walkers
    let i = 0; const put = (p, r) => { if (i < 260) this.shades.setMatrixAt(i++, M.compose(V.set(p.x, 0.085, p.z), Q.identity(), S.set(r, 1, r))); };
    for (const t of this.towers.values()) put(t.root.position, 3.5 * t.root.scale.x); for (const c of this.creeps.values()) if (c.root.position.y < 2) put(c.root.position, 1.7 * c.root.scale.x); for (const d of this.battle.dead) if (d.t < d.life * 0.5 && !d.air) put(d.v.root.position, 1.9 * d.c.b.size);
    if (this.stage && !this.cast) this.table.each((x, z, s) => { if (s > 0.3) put(V.set(x, 0, z), 3.5 * s); });
    this.shades.count = i; this.shades.instanceMatrix.needsUpdate = true;
  }
  flush(m, n) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  idle(o, T, dt) { const u = o.userData; if (u.pose) fight(u.pose, u.mover ??= new Mover(o.position.x * 3 + o.position.z), 0, 9, 1, dt); else if (u.head) operate(u, u.rest ??= { fired: 9 }, null, null, T, dt); } // a tower that is only on show
  syncTowers(game, dt) {
    const eye = this.camera.position, close = this.quality.fine ? 1 : 0.6;
    const seen = new Set();
    for (const t of game.towers) {
      seen.add(t.id);
      let v = this.towers.get(t.id);
      if (!v) { v = { root: makeTower(t.type, game.clan, false), near: false, aim: 0, pop: 0, tier: 0 }; v.root.position.set(t.x, 0, t.z); v.root.userData.tower = t; this.units.add(v.root); this.towers.set(t.id, v); }
      const tier = t.level - 1; if (tier !== v.tier || t.path !== v.path) { v.crest?.removeFromParent(); v.crest = makeCrest(tier, CLANS[game.clan].color, t.path, game.clan); v.root.add(v.crest); v.tier = tier; v.path = t.path; }
      const far = eye.distanceTo(v.root.position) / close; if (v.near ? far > 23 : far < 19 && warmTower(t.type, game.clan, true)) refine(v, t.type, !v.near, game.clan);
      v.pop = Math.min(1, v.pop + dt * 2.4); const u = v.root.userData, up = 1 - (1 - v.pop) ** 3; v.root.scale.setScalar(1 + tier * 0.09); v.root.position.y = this.calm ? 0 : (up - 1) * 2.4; // walls go up out of the dust
      let foe = null, best = t.stats.range; for (const c of game.creeps) if (!c.dead) { const d = Math.hypot(c.x - t.x, c.z - t.z); if (d < best) { best = d; foe = c; if (t.cd <= 0) break; } }
      if (v.shotAt && !v.shotAt.dead && Math.hypot(v.shotAt.x - t.x, v.shotAt.z - t.z) < t.stats.range) foe = v.shotAt; // stays on the one it is fighting
      if (u.pose) { v.fired = (v.fired ?? 9) + dt; const m = u.mover ??= new Mover(t.id); if (foe) v.aim = Math.atan2(foe.x - t.x, foe.z - t.z); let d = v.aim - u.head.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.turn = ((v.turn || 0) + d * 130 * dt) / (1 + 20 * dt + 130 * dt * dt); u.head.rotation.y += v.turn * dt; fight(u.pose, m, foe ? 1 - Math.min(1, t.cd / 0.32) : 0, v.fired, t.stats.rate, dt, !!foe); } else operate(u, v, t, foe, this.time, dt);
      this.battle.towerIdle(t, v, dt);
    }
    for (const [id, v] of this.towers) if (!seen.has(id)) { v.root.removeFromParent(); this.towers.delete(id); }
  }
  // Makes shapes before they are needed, a few milliseconds per frame, so nothing has to be built in the middle of a fight.
  prepare(game) {
    if (!this.clan) return; if (game?.demo) for (const c of IDS) if (!warmTower(FACE[c], c, true)) return;
    for (const t of game?.deck || CLANS[this.clan].towers) if (!warmTower(t, this.clan)) return;
    if (game) for (const t of comingUp(game)) if (!warm(t)) return;
  }
  syncCreeps(game, live, dt) {
    let spare = 1; const eye = this.camera.position, close = this.quality.fine ? 1 : 0.6; // at most one new shape is built per frame
    const seen = new Set(); let bars = 0; const T = game.time;
    for (const c of game.creeps) {
      if (c.dead) continue; seen.add(c.id);
      let v = this.creeps.get(c.id);
      if (!v) { v = makeCreep(c.type); v.type = c.type; v.big = c.b.size * (c.b.boss ? Math.min(1.12, this.grow) : this.grow * (this.grow > 1 && c.b.size < 1 ? 1 + (1 - c.b.size) * 0.8 : 1)); v.flinch = 0; v.mover = new Mover(c.id); v.root.rotation.order = 'YXZ'; v.root.rotation.y = Math.atan2(c.dx, c.dz); v.root.scale.setScalar(v.big); this.units.add(v.root); this.creeps.set(c.id, v); }
      const m = v.mover, size = v.big, r = v.root, y = c.b.air ? 3 + Math.sin(T * 1.7 + c.id) * 0.16 : v.float ? 0.14 + Math.sin(T * 1.9 + c.id) * 0.09 : 0; r.position.set(c.x, y, c.z);
      const far = Math.hypot(eye.x - c.x, eye.y - y, eye.z - c.z) / Math.sqrt(size) / close; if (v.near ? far > 23 : far < 19 && spare > 0 && (warm(v.type, true) || spare-- < 0)) refine(v, v.type, !v.near);
      let d = Math.atan2(c.dx, c.dz) + (c.fearT > 0 ? Math.PI : 0) - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); const by = live ? d * (1 - Math.exp(-dt * (c.b.boss ? 4 : 8))) : 0; r.rotation.y += by; if (dt > 0) m.turn += (by / dt - m.turn) * Math.min(1, dt * 10); // big ones turn slowly
      v.flinch = Math.max(0, v.flinch - dt * 6); if (v.pose) move(v, c, dt); else this.roll(v, c, dt);
      const w = m.phase * Math.PI * 2;
      const top = y + size * (v.wings ? 0.7 : v.crown ? v.crown + (c.b.boss ? 0.65 : 0.45) : v.float || v.arm ? 1.95 : 1.5) + 0.15, wide = c.b.boss ? 3 : 1.05, tall = c.b.boss ? 0.28 : 0.15, k = Math.max(0, c.hp / c.max);
      if ((k < 1 || c.b.boss) && bars < 199) {
        Q.copy(this.camera.quaternion);
        this.barBack.setMatrixAt(bars, M.compose(V.set(c.x, top, c.z), Q, S.set(wide + 0.1, tall + 0.1, 1)));
        V.set(-(1 - k) * wide / 2, 0, 0.01).applyQuaternion(Q); this.barFill.setMatrixAt(bars, M.compose(V.set(c.x + V.x, top + V.y, c.z + V.z), Q, S.set(Math.max(0.001, wide * k), tall, 1)));
        this.barFill.setColorAt(bars++, C.set(c.b.boss ? '#ff6a45' : k > 0.5 ? '#8fdc6a' : k > 0.25 ? '#ffc93d' : '#ff5a45'));
      }
      this.battle.status(c, v, y, dt, w);
    }
    this.flush(this.barBack, bars); this.flush(this.barFill, bars);
    for (const [id, v] of this.creeps) if (!seen.has(id)) { v.root.removeFromParent(); this.creeps.delete(id); }
  }
  // Things without bones: slimes hop and wobble, wagons rattle, boulders bounce.
  roll(v, c, dt) {
    const m = v.mover, r = v.root, s = v.big, T = m.t += dt, on = c.stunT > 0 ? 0 : 1; m.go += (on - m.go) * Math.min(1, dt * 8); const gone = m.d === null ? 0 : c.d - m.d; m.d = c.d;
    if (v.wheels) { for (const l of v.wheels) l.rotation.x = c.d * v.roll / s; const rut = Math.sin(c.d * 5.1 + c.id) * 0.5 + Math.sin(c.d * 9.7) * 0.5, one = v.wheels.length === 1; r.position.y += Math.abs(rut) * (one ? 0.09 : 0.025) * s; r.rotation.z = m.spring('z', rut * (one ? 0.05 : 0.035) - m.turn * 0.05 + v.flinch * 0.05, 3, 0.25, dt); r.rotation.x = m.spring('x', Math.sin(c.d * 6.3 + 1) * 0.022 - v.flinch * 0.08, 3, 0.25, dt); return; }
    if (v.float) { r.rotation.x = m.spring('x', -0.12 * m.go + Math.sin(T * 1.3 + c.id) * 0.06 - v.flinch * 0.2, 0.9, 0.2, dt); r.rotation.z = m.spring('z', Math.sin(T * 1.7 + c.id) * 0.1 - m.turn * 0.15, 0.9, 0.2, dt); return; }
    m.phase += Math.min(Math.abs(gone) / s / 1.1, 3 * dt); const p = m.phase % 1, up = p > 0.35 ? Math.sin((p - 0.35) / 0.65 * Math.PI) : 0, k = m.spring('k', p < 0.35 ? -0.2 * Math.sin(p / 0.35 * Math.PI) : up * 0.16, 4, 0.3, dt) * m.go - v.flinch * 0.12 + Math.sin(T * 5 + c.id) * 0.015; r.position.y += up * 0.24 * s * m.go; r.scale.set(s * (1 - k * 0.55), s * (1 + k), s * (1 - k * 0.55)); r.rotation.x = (p - 0.6) * 0.16 * m.go * (up > 0 ? 1 : 0.3); // gathers, leaps, lands with a splat
  }
  // A body falling over: limbs give way first, then the weight goes down and settles.
  drop(d, dt, k) {
    const v = d.v, r = v.root, m = v.mover, c = d.c, s = v.big, kind = v.pose?.rig.kind, side = d.side; m.dir ||= side;
    { const f = Math.exp(-dt * (d.air ? 0.6 : 3.4)); d.pace = (d.pace ?? c.b.speed * (c.stunT > 0 ? 0 : c.slowT > 0 ? 1 - c.slow : 1) * (kind === 'walker' && m.dir < 0 ? -0.35 : 0.8)) * f; r.position.x += c.dx * d.pace * dt; r.position.z += c.dz * d.pace * dt; } // it was on its way somewhere
    if (d.air) { d.vy = (d.vy ?? 1) - 14 * dt; d.y += d.vy * dt; if (d.y < 0.2 * s) { d.y = 0.2 * s; d.vy *= -0.25; } else { r.rotation.z += dt * 3.4 * side; r.rotation.x += dt * 1.6; } r.position.y = d.y; m.fall = k; if (v.pose) move(v, c, dt); return; }
    if (!v.pose) { r.rotation.z = side * Math.min(1, k * 1.6) * (v.wheels ? 0.75 : 0); if (!v.wheels) { r.scale.set(s * (1 + k * 0.7), s * Math.max(0.12, 1 - k), s * (1 + k * 0.7)); } r.position.y = d.y - k * k * 0.2; return; }
    const time = kind === 'walker' ? 0.5 * Math.sqrt(s) : 0.34 * Math.sqrt(s), t = topple(d.t, time); m.fall = Math.min(1, d.t / time); move(v, c, dt); // taller ones take longer
    if (kind === 'walker') { r.rotation.x = d.lean + t * 1.5 * m.dir; r.rotation.z = t * 0.22 * side; r.position.y = d.y + (t * 0.1 - Math.max(0, k - 0.6) * 0.3) * s; }
    else if (kind === 'beast') { r.rotation.z = side * t * 1.38; r.rotation.y += side * dt * 0.5 * (1 - Math.min(1, d.t * 2)); r.position.y = d.y + (t * 0.1 - Math.max(0, k - 0.6) * 0.25) * s; }
    else if (kind === 'crawler') { r.position.y = d.y - t * 0.24 * s; r.rotation.z = side * t * 0.3; }
    else if (kind === 'shade') { r.position.y = d.y - k * 0.5 * s; r.scale.set(s * (1 - k * 0.35), s * (1 + k * 0.25), s * (1 - k * 0.35)); }
  }
  syncShots(game, dt) {
    const seen = new Set();
    for (const s of game.shots) {
      seen.add(s.id); let o = this.shots.get(s.id); const splash = s.tower.form.attack === 'splash', style = o?.style || this.battle.styleOf(s.tower), kind = style.shot;
      if (!o) { o = kind ? new THREE.Mesh(this.shotGeo[kind], solidMat) : new THREE.Object3D(); o.style = style; o.scale.setScalar(1 + (s.tower.level - 1) * 0.18); this.fx.add(o); this.shots.set(s.id, o); }
      const p = Math.min(1, s.p), y0 = this.towers.get(s.tower.id)?.root.userData.muzzle || 1.5, y1 = s.air ? 3 : 0.6;
      o.position.set(s.x, y0 + (y1 - y0) * p + Math.sin(p * Math.PI) * (splash ? 2.6 : 0.25), s.z);
      if (kind === 'arrow' || kind === 'bolt' || kind === 'hawk') o.lookAt(s.tx, y1 - (splash ? 1.5 : 0), s.tz); else if (kind) { o.rotation.y = Math.atan2(s.tx - s.x, s.tz - s.z); o.rotation.x += dt * (kind === 'flask' ? 11 : 7); }
      this.battle.flight(s, o);
    }
    for (const [id, o] of this.shots) if (!seen.has(id)) { this.battle.land(o); o.removeFromParent(); this.shots.delete(id); }
  }
  syncCoins(game) {
    let n = 0;
    for (const d of game.drops) for (let i = 0; i < (d.big ? 12 : 1 + (d.val > 18) + (d.val > 35)) && n < 299; i++) {
      // Thrown up, bounces twice, rattles down flat and lies there.
      const h = q => { const v = Math.sin((d.id * 7 + i) * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); }, a = (i + h(1) * 0.8) * 2.4 + d.id, far = (d.big ? 0.5 + h(2) * 1.3 : 0.2 + h(2) * 0.3), T0 = 0.5 + h(3) * 0.14, T1 = T0 + 0.24, T2 = T1 + 0.13, t = d.age;
      const arc = t < T0 ? Math.sin(t / T0 * Math.PI) * (1.3 + h(4) * 0.6) + 0.5 * (1 - t / T0) : t < T1 ? Math.sin((t - T0) / 0.24 * Math.PI) * 0.26 : t < T2 ? Math.sin((t - T1) / 0.13 * Math.PI) * 0.07 : 0, go = Math.min(1, t / T2), r = far * (1 - (1 - go) ** 1.6), rest = Math.max(0, 1 - Math.max(0, t - T0) / 0.55), wob = rest * rest;
      this.coins.setMatrixAt(n++, M.compose(V.set(d.x + Math.cos(a) * r, 0.13 + arc + (i % 3) * 0.012, d.z + Math.sin(a) * r), Q.setFromEuler(E.set(t < T0 ? t * (9 + h(5) * 6) : 0.16 * (h(6) - 0.2) + Math.sin(t * 34) * 0.42 * wob, a + t * 2.5 * wob, t < T0 ? t * 5 : 0.16 * (h(7) - 0.5) + Math.cos(t * 34) * 0.42 * wob, 'YXZ')), S.setScalar(1)));
    }
    this.flush(this.coins, n);
  }
  project(x, y, z) { V.set(x, y, z).project(this.camera); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight]; }
}
