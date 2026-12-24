// Time of day and tropical weather: light, sky, fog, rain, dust, mist, fireflies. Looks only; the rules live in data.js.
import * as THREE from 'three';
import { air } from './surface.js';

const c = s => new THREE.Color(s);
// near/far: fog. dir: where the sun (or moon) stands. mist: low fog banks. bugs: fireflies.
const LOOKS = {
  morning: { top: c('#6c9fce'), rim: c('#ffdcae'), sun: c('#ffca8c'), power: 3.1, dir: [-32, 17, 15], fill: c('#c9dcef'), fillI: 1.1, env: 0.5, near: 46, far: 132, wet: 0.18, rain: 0, dust: 0, cloud: 0.35, mist: 1, bugs: 0, expo: 1.02 },
  noon: { top: c('#2d7bd0'), rim: c('#c6e4f2'), sun: c('#fff4dc'), power: 3.6, dir: [-13, 38, 13], fill: c('#bfe0ff'), fillI: 1, env: 0.55, near: 74, far: 175, wet: 0, rain: 0, dust: 0, cloud: 0.6, mist: 0, bugs: 0, expo: 0.98 },
  dust: { top: c('#a08c6e'), rim: c('#d6bf98'), sun: c('#ffe0b2'), power: 2.5, dir: [-22, 26, 16], fill: c('#dccfb6'), fillI: 1.25, env: 0.45, near: 40, far: 112, wet: 0, rain: 0, dust: 1, cloud: 0.2, mist: 0.25, bugs: 0, expo: 1 },
  rain: { top: c('#46545f'), rim: c('#8796a0'), sun: c('#c9d8e4'), power: 1.25, dir: [-14, 34, 12], fill: c('#a9bcc9'), fillI: 1.35, env: 0.7, near: 44, far: 118, wet: 1, rain: 1, dust: 0, cloud: 0.15, mist: 0.45, bugs: 0, expo: 1.34 },
  dusk: { top: c('#41508e'), rim: c('#f7b184'), sun: c('#ffb676'), power: 3, dir: [33, 14, 11], fill: c('#b7b0cf'), fillI: 1.3, env: 0.5, near: 52, far: 135, wet: 0.12, rain: 0, dust: 0.15, cloud: 0.4, mist: 0.2, bugs: 0.35, expo: 1.16 },
  night: { top: c('#101a30'), rim: c('#34466a'), sun: c('#b9ccf5'), power: 1.9, dir: [18, 32, 14], fill: c('#8297c0'), fillI: 1.4, env: 0.45, near: 50, far: 130, wet: 0.1, rain: 0, dust: 0, cloud: 0.3, mist: 0.35, bugs: 1, expo: 1.32 },
};
const mix = (a, b, k) => a + (b - a) * k;

export class Sky {
  constructor(renderer, scene) {
    Object.assign(this, { renderer, scene, envs: {}, flash: 0, nextFlash: 6, reach: 56, air: 1, tint: c('#fff'), ground: c('#443'), now: null });
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.045; Object.assign(this.sun.shadow.camera, { left: -28, right: 28, top: 25, bottom: -25, near: 4, far: 105 });
    scene.fog = new THREE.Fog('#fff', 50, 140); scene.background = new THREE.Color();
    this.u = { top: { value: c('#fff') }, rim: { value: c('#fff') }, sunC: { value: c('#fff') }, dir: { value: new THREE.Vector3(0, 1, 0) }, ground: { value: c('#443') }, hot: { value: 1 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, rim, sunC, dir, ground; uniform float hot; void main(){ vec3 n = normalize(d); float s = max(dot(n, normalize(dir)), 0.);
        vec3 col = mix(rim, top, pow(max(n.y, 1e-4), .5)); col += sunC * (pow(max(s, 1e-4), 260.) * 9. + pow(max(s, 1e-4), 9.) * .4) * hot; col = mix(col, ground * .5, smoothstep(.02, -.12, n.y)); gl_FragColor = vec4(col, 1.); }` }));
    const inner = new THREE.Scene(); inner.add(this.dome); this.inner = inner; this.pm = new THREE.PMREMGenerator(renderer);
    scene.add(this.hemi, this.sun); this.makeRain(); this.makeMotes();
    this.set('noon', true);
  }
  // The sky itself lights every shiny surface; one small map per look, made the first time it is needed.
  envFor(id) {
    if (this.envs[id]) return this.envs[id];
    const L = LOOKS[id], u = this.u; u.top.value.copy(L.top); u.rim.value.copy(L.rim); u.sunC.value.copy(L.sun); u.dir.value.set(...L.dir); u.ground.value.copy(this.ground); u.hot.value = L.power / 3;
    this.dome.scale.setScalar(10); return this.envs[id] = this.pm.fromScene(this.inner, 0.02, 0.1, 50).texture;
  }
  home(tint, ground) { this.tint.set(tint); this.ground.set(ground); for (const k in this.envs) this.envs[k].dispose(); this.envs = {}; this.scene.environment = this.envFor(this.id); this.apply(); }
  set(id, instant) {
    if (id === this.id && !instant) return;
    const L = LOOKS[id]; this.id = id; this.from = this.now; this.k = instant || !this.now ? 1 : 0; this.swapped = false;
    if (this.k) { this.now = { ...L, top: L.top.clone(), rim: L.rim.clone(), sun: L.sun.clone(), fill: L.fill.clone(), dir: [...L.dir] }; this.scene.environment = this.envFor(id); this.swapped = true; }
    this.apply();
  }
  blend(k) {
    const a = this.from, b = LOOKS[this.id], n = {};
    for (const key in b) n[key] = b[key].isColor ? a[key].clone().lerp(b[key], k) : key === 'dir' ? b.dir.map((v, i) => mix(a.dir[i], v, k)) : mix(a[key], b[key], k);
    this.now = n;
  }
  apply() {
    const n = this.now, fog = n.rim.clone().lerp(n.top, 0.25).lerp(this.tint, 0.1);
    this.sun.color.copy(n.sun); this.sun.intensity = n.power; this.sun.position.set(...n.dir).normalize().multiplyScalar(52);
    this.hemi.color.copy(n.fill); this.hemi.groundColor.copy(this.ground); this.hemi.intensity = n.fillI;
    this.scene.fog.color.copy(fog); this.scene.background.copy(fog); const push = Math.max(0, this.reach - n.near - 0.2 * (n.far - n.near)); this.scene.fog.near = n.near + push; this.scene.fog.far = n.far + push; // the whole board stays clear, however far back the camera has to stand
    this.scene.environmentIntensity = n.env; this.renderer.toneMappingExposure = n.expo;
    air.uWet.value = n.wet; air.uRain.value = n.rain; air.uDust.value = n.dust; air.uCloud.value = n.cloud; air.uNight.value = n.bugs; air.uMist.value = Math.max(n.mist, n.dust * 0.6) * (0.4 + 0.6 * this.air); air.uSkyCol.value.copy(n.top).lerp(n.rim, 0.28).multiplyScalar(0.55 + n.power * 0.12);
  }
  makeRain() { // streaks as short as a camera would catch them, and small crowns of water where drops land
    const N = this.drops = 4200, p = new Float32Array(N * 6), a = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(), s = 0.75 + Math.random() * 0.5; p.set([x, y, z, x, y, z], i * 6); a.set([0, s, 1, s], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(a, 2));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: air.uTime, k: air.uRain, at: { value: new THREE.Vector3() } },
      vertexShader: 'attribute vec2 aEnd; uniform float t; uniform vec3 at; varying float vA; void main(){ vec3 q = position; q.y = fract(q.y - t * 1.05 * aEnd.y); vec3 w = vec3((q.x - .5) * 62., q.y * 26., (q.z - .5) * 52.) + at; w += vec3(-.1, 1., .035) * aEnd.x * .78 * aEnd.y; vec4 m = viewMatrix * vec4(w, 1.); vA = (1. - aEnd.x * .75) * (.35 + .65 * fract(position.x * 91.7)) * smoothstep(8., 20., -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float k; varying float vA; void main(){ gl_FragColor = vec4(.74, .8, .86, vA * .26 * k); }' }));
    const M = this.crowns = 700, q = new Float32Array(M * 3); for (let i = 0; i < q.length; i++) q[i] = Math.random(); const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(q, 3)); this.splashU = { t: air.uTime, k: air.uRain, px: { value: 800 } };
    this.splash = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.splashU,
      vertexShader: 'uniform float t, px; varying float vK; void main(){ float u = t * 2.6 + position.z * 9., n = floor(u); vK = fract(u); vec2 w = fract(vec2(sin(n * 12.99 + position.x * 78.2), sin(n * 39.35 + position.y * 11.1)) * 43758.5); vec4 m = viewMatrix * vec4((w.x - .5) * 54., .1, (w.y - .5) * 40., 1.); gl_Position = projectionMatrix * m; gl_PointSize = px * (.1 + .24 * vK) / -m.z; }',
      fragmentShader: 'uniform float k; varying float vK; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float a; if (vK < .45) { vec2 q = vec2(p.x, p.y + .1); float fan = abs(atan(q.x, -q.y)); a = smoothstep(1.1, .5, fan) * smoothstep(.95, .3, length(q)) * (.45 + .55 * step(.4, fract(fan * 3.1 + .2))); } else { float r = length(p * vec2(1., 1.45)); a = smoothstep(.3, .0, abs(r - .75)) * .1; } a *= 1. - vK; if (a < .02) discard; gl_FragColor = vec4(.8, .86, .9, a * .5 * k); }' }));
    for (const o of [this.rain, this.splash]) { o.frustumCulled = false; o.renderOrder = 6; this.scene.add(o); }
  }
  makeMotes() { // one cloud of dots: grains in a dust haze, fireflies at night
    const N = 420, p = new Float32Array(N * 3), s = new Float32Array(N); for (let i = 0; i < N; i++) { p.set([(Math.random() - 0.5) * 60, 0.4 + Math.random() ** 2 * 11, (Math.random() - 0.5) * 44], i * 3); s[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    this.moteU = { t: air.uTime, dust: air.uDust, bugs: { value: 0 }, px: { value: 800 } };
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.moteU,
      vertexShader: 'attribute float seed; uniform float t, dust, bugs, px; varying float vA; varying float vB; void main(){ vec3 q = position; float b = step(.62, seed) * bugs; float wind = dust * t * (3. + seed * 4.); q.x = mod(q.x + 30. + wind, 60.) - 30.; q += vec3(sin(t * .5 + seed * 40.), sin(t * .9 + seed * 90.) * .5, cos(t * .4 + seed * 70.)) * (.6 + b); q.y = mix(q.y, .5 + q.y * .22, b); vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m; float pulse = smoothstep(.1, 1., sin(t * 1.6 + seed * 60.)); vB = b; vA = b * pulse + (1. - b) * dust * .3 * (.4 + seed); gl_PointSize = px * mix(.1 + seed * .1, .1, b) / -m.z; }',
      fragmentShader: 'varying float vA, vB; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., vB > .5 ? .0 : .3, d) * vA; if (a < .01) discard; gl_FragColor = vec4(mix(vec3(.8, .6, .36), vec3(1.7, 2.1, .6), vB), a); }' }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 6; this.scene.add(this.motes);
  }
  // How much of the weather is drawn (0 to 1). 
  amount(k) {
    this.air = k; this.rain.geometry.setDrawRange(0, Math.round(this.drops * Math.max(0.35, k)) * 2); this.splash.geometry.setDrawRange(0, Math.round(this.crowns * k)); this.motes.geometry.setDrawRange(0, Math.round(420 * Math.max(0.35, k)));
    if (this.now) this.apply();
  }
  update(dt, calm, height) {
    air.uTime.value += dt; if (this.k < 1) { this.k = Math.min(1, this.k + dt / 4); if (!this.swapped && this.k > 0.5) { this.scene.environment = this.envFor(this.id); this.swapped = true; } this.blend(this.k * this.k * (3 - 2 * this.k)); this.apply(); }
    const n = this.now; this.rain.visible = this.splash.visible = n.rain > 0.02; this.splashU.px.value = height * 1.4; this.motes.visible = n.dust > 0.05 || n.bugs > 0.02; this.moteU.bugs.value = n.bugs; this.moteU.px.value = height * 1.4;
    let thunder = false; this.flash = Math.max(0, this.flash - dt * 2.4);
    if (n.rain > 0.8 && (this.nextFlash -= dt) < 0) { this.nextFlash = 7 + Math.random() * 11; thunder = true; if (!calm) this.flash = 1; }
    const f = this.flash * (0.6 + 0.4 * Math.sin(this.flash * 34)); this.hemi.intensity = n.fillI + f * 2.2; return thunder;
  }
}
