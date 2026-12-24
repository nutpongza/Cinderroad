// Visual effects engine: smoke, fire, light, ribbons, ground marks, debris and spikes.
// Each family is one batch, so any number of effects costs about six draw calls. battle.js decides what to play.
import * as THREE from 'three';
import { air } from './surface.js';

// smoke, flame, glow (soft light), mote (a small hot grain or a speck that catches the light), soul (a wisp), drop, shade (a ghostly figure), leaf, spark (a grain that leaves a streak the way it flies), haze (mist lit from inside), blaze (a ball of fire that cools into smoke)
export const PUFF = { smoke: 0, flame: 1, glow: 2, mote: 3, soul: 4, drop: 5, shade: 6, leaf: 7, spark: 8, haze: 9, blaze: 10 };
// ring is only for pointing at a tower. blow: dust driven over the ground. rime to blight: the ground itself changes; they stay put in the world while whoever stands on them walks on
export const MARK = { ring: 0, scorch: 1, crack: 2, splat: 4, ripple: 5, roots: 7, glow: 8, blow: 9, splash: 12, rime: 20, mire: 21, briar: 22, blight: 23, rift: 24 };
const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), L = new THREE.Vector3();
const rgb = {}; const col = c => rgb[c] ??= new THREE.Color(c).toArray();
const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

function noiseMap() { // small repeating cloud pattern, shared by all effect shaders
  const n = 128, d = new Uint8Array(n * n * 4), h = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { let v = 0, a = 0.55; for (let f = 4 + c * 2; f <= 40; f *= 2) { const u = x / n * f, w = y / n * f, i = Math.floor(u), j = Math.floor(w), p = u - i, q = w - j, e = p * p * (3 - 2 * p), g = q * q * (3 - 2 * q), k = (a, b) => h(a % f, b % f, c + f); v += a * ((k(i, j) * (1 - e) + k(i + 1, j) * e) * (1 - g) + (k(i, j + 1) * (1 - e) + k(i + 1, j + 1) * e) * g); a *= 0.5; } d[(y * n + x) * 4 + c] = Math.min(255, v * 270); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// Colours leave the shaders premultiplied: glow 1 adds light, glow 0 covers like smoke. One blend mode serves both.
const mat = (uniforms, vertexShader, body, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...o,
  fragmentShader: `uniform sampler2D map; uniform float t; uniform vec3 day; varying vec2 vUv; varying vec4 vC, vM; varying float vH;\nfloat sm(float a, float b, float x){ float d = b - a; x = clamp((x - a) / (abs(d) < 1e-4 ? 1e-4 : d), 0., 1.); return x * x * (3. - 2. * x); } // like smoothstep, but the edges may run backwards\n${body}\nvoid main(){ vec4 c = shade(); if (c.a < .004) discard; c.rgb = max(c.rgb, vec3(0.)); gl_FragColor = vec4(c.rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a * (1. - vM.w)); }` });

const PUFFS = `vec4 shade(){ vec2 p = vUv; float d = length(p), age = vM.y, s = vM.z; int k = int(vM.x + .5); vec4 c = vC; float a = 0.;
  if (k == 0) { float n = texture2D(map, p * .28 + s * 7. + vec2(0., -age * .12)).r, m = texture2D(map, p * .6 - s * 3.).g; float body = 1. - d + (n - .5) * 1.15; a = sm(.12 + age * .5, .5 + age * .5, body) * sm(1., .75, d); float lit = clamp(p.y * .42 - p.x * .2 + .46 + (m - .5) * 1.1 + (n - .5) * .5, 0., 1.); c.rgb *= mix(vec3(.4, .43, .5), vec3(1.16, 1.1, 1.02), lit) * mix(day, vec3(1.), vM.w); }
  else if (k == 1) { float n = texture2D(map, vec2(p.x * .4 + s * 5., p.y * .28 - t * .9 - s)).r, m = texture2D(map, vec2(p.x * .85 - s * 3., p.y * .5 - t * 1.6)).g; vec2 q = vec2(p.x * (1. + max(p.y, -.2) * .8) + (n - .5) * .95 * (p.y + 1.), p.y * .9 + .1); float v = 1. - length(q) + (n - .5) * 1.1 + (m - .5) * .9 - age * .75; a = sm(.05, .42, v) * sm(1., .8, d) * .9; c.rgb = mix(c.rgb * c.rgb * .45, c.rgb * 1.2 + vec3(.3, .16, .04) * vC.r, sm(.1, .8, v)); } // torn tongues of fire, dark at the edges
  else if (k == 2) { a = max(0., 1. - d); a *= a; }
  else if (k == 3) { a = pow(max(0., 1. - d * 2.1), 1.5) + .3 * pow(max(0., 1. - d), 3.); a = min(1., a); c.rgb += .6 * pow(max(0., 1. - d * 3.), 2.); }
  else if (k == 4) { float w = sin(p.y * 5. + t * 7. + s * 20.) * .16 * (1. - p.y); vec2 q = vec2(p.x + w, p.y - .35); float head = sm(.5, .1, length(q)), tail = sm(.42 * (p.y + 1.) * .6, 0., abs(q.x)) * sm(-1., .1, p.y) * step(p.y, .4); a = max(head, tail * .75); float n = texture2D(map, p * .35 + vec2(s * 9., -t * .5)).r; a *= .45 + .9 * n; }
  else if (k == 6) { vec2 q = p * vec2(1.15, .95); q.x += sin(p.y * 4. + t * 3.) * .07 * (1. - p.y); float n = texture2D(map, vec2(p.x * .35 + s, p.y * .25 - t * .22)).r, head = sm(.62, .3, length((q - vec2(0., .3)) * vec2(1.15, 1.))), veil = sm(.62, .1, abs(q.x) + (n - .5) * .5) * sm(-1., -.05, p.y) * sm(.5, .2, p.y); a = max(head, veil * .8) * (.6 + n * .7);
    float gape = .1 + .2 * sm(0., .35, age), eye = sm(.15, .1, length(vec2(abs(q.x) - .2 - q.y * .06, (q.y - .38) * 1.25))), jaw = sm(.03, -.02, length((q - vec2(0., .06 - gape * .4)) * vec2(1.5, .7)) - gape * .75); c.rgb = mix(c.rgb * (.55 + n), vec3(.015, 0., .03), max(eye, jaw)); c.rgb += vec3(1.3, .5, 1.8) * sm(.05, .0, length(vec2(abs(q.x) - .2, q.y - .37))); a = max(a, max(eye, jaw) * head); }
  else if (k == 7) { float w = .34 * sin(clamp(p.y * .5 + .5, 0., 1.) * 3.1416); a = sm(w, w - .1, abs(p.x)); c.rgb *= .7 + .5 * sm(.0, .08, abs(p.x)); }
  else if (k == 8) { float y = p.y * .5 + .5; a = sm(1., .1, abs(p.x) / (.18 + .82 * y)) * sm(0., .25, y) * sm(1., .86, y); c.rgb = mix(c.rgb, c.rgb * 1.3 + .7, y * y * (1. - age)); }
  else if (k == 9) { float n = texture2D(map, p * .3 + s * 7. + vec2(age * .1, -age * .16)).r, m = texture2D(map, p * .7 - s * 3. - vec2(0., age * .2)).g; a = sm(.05 + age * .5, .62 + age * .45, 1. - d + (n - .5) * .95) * sm(1., .6, d); a *= .5 + .7 * m; c.rgb *= .5 + 1.1 * m * sm(1., .1, d); }
  else if (k == 10) { float n = texture2D(map, p * .26 + s * 7. + vec2(0., -age * .16)).r, m = texture2D(map, p * .62 - s * 3. + vec2(age * .1, -age * .3)).g, body = 1. - d + (n - .5) * 1.1; a = sm(.1 + age * .5, .42 + age * .55, body) * sm(1., .75, d);
    float heat = 1.02 - age * 1.8 + (m - .5) * 1.5 + (n - .5) * .7 - d * .35, lit = clamp(p.y * .42 - p.x * .2 + .46 + (m - .5) * 1.1, 0., 1.); vec3 fire = mix(vec3(.5, .045, .004), vec3(1.55, .42, .05), sm(.25, .75, heat)); fire = mix(fire, vec3(2., 1.05, .32), sm(.8, 1.35, heat)); if (vM.w > .005) fire = vec3(fire.r * .19 + fire.g * .13, fire.g * .27, fire.r * .42); // a trace of glow marks hellfire
    c.rgb = mix(c.rgb * mix(vec3(.35), vec3(1.1), lit) * day, fire, sm(.05, .42, heat)); }
  else { a = sm(.8, .3, length(p * vec2(2.2, 1.))); c.rgb += .35 * sm(.4, 0., length(p - vec2(-.1, .3))); }
  if (k < 3 || k == 4 || k == 6 || k > 8) a *= sm(.0, .4, vH * (.45 + 1.5 * texture2D(map, p * .45 + s * 4.).b)); c.a *= a; return c; }`;
const MARKS = `varying vec2 vW;
vec4 shade(){ vec2 p = vUv; float r = length(p), age = vM.y, s = vM.z, an = atan(p.y, p.x) / 6.28318; int k = int(vM.x + .5); vec4 c = vC; float n = texture2D(map, p * .45 + s * 5.).r, m = texture2D(map, vec2(an * 2., r * .3 + s)).g, a = 0.;
  if (k == 0) { float w = .16 * (1. - age * .6); a = sm(1., .96, r) * sm(1. - w - .1, .97, r) * sm(age * .75, age * .75 + .3, m + .12); }
  else if (k == 1) { float q = texture2D(map, vW * .55).b, g = texture2D(map, vW * 1.7).g, b = 1. - r + (n - .5) * .85 + (q - .5) * .35; a = sm(.05, .75, b) * (.62 + .3 * q); float ember = sm(.6, .74, q * .5 + texture2D(map, vW * 3.1).g * .55) * sm(.2, .7, b) * sm(.55, .02, age); c.rgb = mix(vec3(.022, .017, .013) * (.5 + q), vC.rgb * (.7 + g), ember * .8); } // burnt ground with a few embers left in it
  else if (k == 2) { vec2 q = vW * .13 + s + (n - .5) * .1, q2 = vW * .31 + s * 2.; float wide = max(0., 1. - r * 1.05), px = length(fwidth(vW)), fat = px * .012, l = abs(texture2D(map, q).r - .5), l2 = abs(texture2D(map, q2).g - .5), e = abs(texture2D(map, q + vec2(.009, .009)).r - .5), e2 = abs(texture2D(map, q2 + vec2(.018, .018)).g - .5), w1 = .006 + .042 * wide, w2 = .004 + .024 * wide, grow = sm(0., .06, age); float ln = max(sm(w1 + fat, w1 * .25, l) * w1 / (w1 + fat), sm(w2 + fat, w2 * .2, l2) * .7 * w2 / (w2 + fat)) * grow, lip = max(sm(w1, 0., e), sm(w2, 0., e2) * .7) * grow * (1. - ln); a = max(max(ln * .86, lip * .4), .2 * wide * wide) * sm(1., .3, r + (n - .5) * .7); c.rgb = mix(mix(vC.rgb * .5, vC.rgb * 1.5 * day, lip), vC.rgb * .16, ln); } // plates of broken ground, finer towards the middle
  else if (k == 4 || k == 12) { float q = texture2D(map, p * .8 + s * 3.).g, h = texture2D(map, vW * .7).r, b = 1. - r * 1.1 + (n - .5) * 1.25 + (q - .5) * .7, wet = k == 12 ? 1. : .35; a = sm(.3, .4, b) * (k == 12 ? .7 : .85); float lip = sm(.3, .37, b) * sm(.62, .4, b); c.rgb = c.rgb * (.3 + .5 * q + .3 * lip) + (vec3(.2, .22, .2) + c.rgb * .3) * sm(.52, .72, h) * wet * .42; } // a wet pool with a dark edge, light lying on it
  else if (k == 5) { float at = .15 + .75 * age, w = .05 + .07 * age; a = sm(w, 0., abs(r - at + (n - .5) * .08)) * (.35 + .9 * m) * sm(1., .8, r) + sm(w * .7, 0., abs(r - at * .6)) * .25; a *= .75; } // one ring running out, broken by the ground it runs over
  else if (k == 7) { float ang = an * 9. + sin(r * 9. + s * 20.) * .35, f = abs(fract(ang) - .5) * r; float grow = sm(0., .2, age); a = sm(.07 * (1.06 - r), .02 * (1.06 - r), f) * step(r, grow) * sm(1., .8, r); a = max(a, sm(.2, .05, r) * .8); }
  else if (k == 8) { a = max(0., 1. - r); a *= a; }
  else if (k >= 20) { vec2 w = vW; float n1 = texture2D(map, w * .16).r, n2 = texture2D(map, w * .47 + .3).g, n3 = texture2D(map, w * 1.3).b, soft = sm(0., .75, 1. - r + (n1 - .5) * .8 + (n2 - .5) * .35) * sm(1., .8, r);
    if (k == 20) { float grain = sm(.35, .8, n3 * .6 + texture2D(map, w * 3.7).g * .45), drift = sm(.35, .7, n2); float edge = texture2D(map, w * 1.9 + .6).r; a = sm(.2, .95, soft * (.4 + .6 * drift) + (edge - .5) * .3) * (.12 + .62 * grain); c.rgb = c.rgb * (.4 + .3 * grain + .2 * drift) * (.35 + .65 * day) + .5 * sm(.86, .97, grain * .6 + edge * .5); } // hoarfrost: grains that lie thicker where the wind left them
    else if (k == 21) { float wet = sm(.52, .72, texture2D(map, w * .35 + vec2(t * .012, 0.)).g), lip = sm(.1, .35, soft) * sm(.75, .4, soft); a = sm(.02, .7, soft) * .84; float film = sm(.3, .62, texture2D(map, w * .8 + .1).r) * wet; c.rgb = c.rgb * (.5 + .7 * n2 + .25 * lip) + (vec3(.12, .14, .16) + c.rgb * .5) * film * sm(.45, .9, soft) * .34; }
    else if (k == 22) { vec2 b = w * .2 + (texture2D(map, w * .11).rg - .5) * .25; float l1 = abs(texture2D(map, b).r - .5), l2 = abs(texture2D(map, b * 2.1 + .4).g - .5), th = .034 * soft + .003; float root = max(sm(th, th * .35, l1), sm(th * .8, th * .2, l2) * .9), moss = sm(.5, .75, n3) * .5; a = soft * max(root * .95, .34 + moss * .5); c.rgb = mix(mix(vec3(.016, .013, .008), vec3(.03, .052, .012), moss * 2.), c.rgb * (.5 + .8 * n3), root); }
    else if (k == 24) { float l = abs(texture2D(map, w * .1 + (n2 - .5) * .1).r - .5), l2 = abs(texture2D(map, w * .24 + .2).g - .5), open = sm(0., .12, age); float crack = max(sm(.05, .012, l) * open, sm(.026, .004, l2) * .85 * open), core = sm(.1, .8, soft); a = max(soft * .32, crack * soft) * sm(1., .7, age); c.rgb = mix(vec3(.03, .022, .017), vC.rgb * 2.4 * sm(.62, .05, age) * (.4 + .8 * sm(.03, .0, min(l, l2 * 1.6))) + vec3(.008), crack * core); } // the ground torn open, fire down below. Neighbouring patches share one web of cracks
    else { float l = abs(texture2D(map, w * .14 + (n2 - .5) * .07).r - .5), l2 = abs(texture2D(map, w * .33 + .2).g - .5); float crack = max(sm(.022, .004, l), sm(.016, .002, l2) * .7), core = sm(.25, .95, soft); a = max(soft * .55, crack * soft); c.rgb = mix(vec3(.02, .016, .014) + c.rgb * .06, mix(vec3(.01), c.rgb * 1.7, vM.y), crack * core); } } // age holds how brightly the cracks glow
  else { float o = texture2D(map, p * .8 - s * 3. - normalize(p + 1e-4) * age * .35).g, front = .72 + (n - .5) * .5; a = sm(.02, front, r) * sm(1., front, r + (o - .5) * .3) * sm(.25, .75, o * .6 + n * .5) * sm(1., .25, age); c.rgb *= (.75 + .5 * o) * day; } // dust: thickest at the front, torn, thinning as it runs out
  c.a *= min(1., a); return c; }`;
const RIBBONS = `vec4 shade(){ float v = abs(vUv.y), u = vUv.x; int k = int(vM.x + .5); vec4 c = vC; float a;
  if (k == 0) { a = sm(1., .0, v); a *= a; c.rgb = mix(c.rgb, c.rgb * 1.15 + .3, sm(.35, 0., v)); }
  else if (k == 1) { float n = texture2D(map, vec2(u * .5 - t * .6, vUv.y * .3 + vM.z)).r; a = sm(1., .3, v + (n - .5) * 1.1) * .85; }
  else if (k == 6) { float n = texture2D(map, vec2(u * 1.3 + vM.z, vUv.y * .25)).g; a = sm(1., .8, v) * sm(1., .9, u); c.rgb *= (.45 + .9 * n) * (1.1 - .75 * v * v); } // a root or tendril: solid, darker at the sides
  else if (k == 4) { float n = texture2D(map, vec2(u * .9 - t * 1.7 + vM.z, vUv.y * .3 + vM.z)).r, e = v + (n - .5) * .95 * (1.15 - u * .6); a = sm(1., .25, e); c.rgb = mix(c.rgb * .75, c.rgb * 1.4 + .3, sm(.4, .0, e)); } // comet: ragged fire around a hot core
  else { a = sm(1., .75, v); c.rgb = mix(c.rgb, c.rgb + .4, sm(.5, 0., v)); }
  c.a *= a; return c; }`;

// The shield of a boss: a thin dome that only shows where it curves away, with a slow shimmer in it.
const DOMEV = `attribute vec4 aP, aC, aM; attribute vec2 aR; varying vec2 vUv; varying vec4 vC, vM; varying float vH, vF;
void main(){ vUv = position.xy + .5; vC = aC; vM = aM; vH = 1.; float A = vUv.x * 6.28318, e = vUv.y * 1.5708; vec3 p = vec3(cos(A) * cos(e), sin(e), sin(A) * cos(e)), n = p; p.y *= aR.y; vec4 mv = viewMatrix * vec4(aP.xyz + p * aP.w, 1.); vF = abs(dot(normalize(mat3(viewMatrix) * n), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`;
const DOME = `varying float vF; vec4 shade(){ vec2 u = vUv; float rim = pow(1. - clamp(vF, 0., 1.), 2.5), n = texture2D(map, vec2(u.x * 3., u.y * .9 - t * .1)).r, m = texture2D(map, vec2(u.x * 5. + t * .05, u.y * 1.6 - t * .04)).g; vec4 c = vC; float a = rim * (.45 + .7 * n) + sm(.55, .85, n * .6 + m * .5) * .16 + .03; c.rgb = c.rgb * (.9 + rim * .6) + .06 * rim; c.a *= clamp(a, 0., 1.) * sm(0., .06, u.y); return c; }`;
class Batch { // instanced quads: aP = position and size, aC = colour, aM = kind, age, seed, glow
  constructor(geo, material, max) {
    this.max = max; const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position);
    this.a = ['aP', 'aC', 'aM', 'aR'].map((n, i) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * (i === 3 ? 2 : 4)), i === 3 ? 2 : 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.n = 0;
  }
  put(x, y, z, size, c, alpha, kind, age, seed, glow, rot = 0, tall = 1) {
    if (this.n >= this.max || alpha <= 0.003) return; const i = this.n++, [p, q, m, r] = this.a;
    p.setXYZW(i, x, y, z, size); q.setXYZW(i, c[0], c[1], c[2], alpha); m.setXYZW(i, kind, age, seed, glow); r.setXY(i, rot, tall);
  }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; } this.n = 0; }
}

export class Fx {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.renderOrder = 7; scene.add(this.root); this.density = 1; this.calm = false; this.wait = [];
    this.level = { density: 1, puffs: 860, linger: 1, rich: 2 }; this.spare = []; this.puffs = []; this.marks = []; this.lines = []; this.chunks = []; this.spikes = [];
    const u = { map: { value: noiseMap() }, t: air.uTime, day: this.day = { value: new THREE.Color(1, 1, 1) } }, // day: how bright the world is, so smoke is not grey-white at night
      quad = new THREE.PlaneGeometry(2, 2), vary = 'attribute vec4 aP, aC, aM; attribute vec2 aR; varying vec2 vUv; varying vec4 vC, vM; varying float vH;';
    this.pb = new Batch(quad, mat(u, `${vary} void main(){ vUv = position.xy; vC = aC; vM = aM; float c = cos(aR.x), s = sin(aR.x); vec2 q = vec2(position.x, position.y * aR.y); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aP.w; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; vH = (aP.y + q.y * up.y) / (.5 + aP.w); mv.xy += q; gl_Position = projectionMatrix * mv; }`, PUFFS), 900);
    this.mb = new Batch(quad, mat(u, `${vary} varying vec2 vW; void main(){ vUv = position.xy; vC = aC; vM = aM; vH = 1.; float c = cos(aR.x), s = sin(aR.x); vec2 q = position.xy; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aP.w; vW = vec2(aP.x + q.x, aP.z - q.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, aP.y, vW.y, 1.); }`, MARKS, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 160);
    const max = this.maxV = 5200, g = new THREE.BufferGeometry(); this.lb = {}; for (const [n, k] of [['position', 3], ['aUv', 2], ['aC', 4], ['aM', 4]]) { this.lb[n] = new THREE.BufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, this.lb[n]); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(max * 3), 1).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Mesh(g, mat(u, 'attribute vec2 aUv; attribute vec4 aC, aM; varying vec2 vUv; varying vec4 vC, vM; varying float vH; void main(){ vUv = aUv; vC = aC; vM = aM; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', RIBBONS)); this.line.frustumCulled = false;
    const solid = (geo, n, o) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, ...o }), n); m.count = 0; m.frustumCulled = false; m.setColorAt(0, C.set('#fff')); return m; };
    this.chunkM = solid(new THREE.IcosahedronGeometry(1, 0), 260); this.spikeM = solid(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), 110, { roughness: 0.45 }); this.spikeM.castShadow = true;
    this.sb = new Batch(new THREE.PlaneGeometry(1, 1, 36, 10), mat(u, DOMEV, DOME), 4); this.sb.mesh.renderOrder = 6; this.root.add(this.sb.mesh);
    this.mb.mesh.renderOrder = 1; this.line.renderOrder = 7; this.pb.mesh.renderOrder = 7; this.root.add(this.mb.mesh, this.line, this.pb.mesh, this.chunkM, this.spikeM); this.lights = [];
  }
  // e: the player's Effects level (see EFFECTS in view.js). Real lights are only added when the graphics level can pay for them too.
  setLevel(q, e) {
    this.level = e; this.density = e.density; for (const l of this.lights) l.removeFromParent();
    this.lights = q.lights && e.lights ? [0, 1].map(() => { const l = new THREE.PointLight('#fff', 0, 13, 1.6); this.root.add(l); return l; }) : [];
  }
  clear() { for (const k of ['puffs', 'marks', 'lines', 'chunks', 'spikes', 'wait']) this[k].length = 0; for (const l of this.lights) l.intensity = 0; }
  many(n) { n *= this.density * (this.calm ? 0.5 : 1); return Math.floor(n) + (Math.random() < n % 1); }
  after(delay, fn) { this.wait.push({ delay, fn }); }
  // o: vx vy vz velocity, g gravity, drag, size, grow (size at the end), life, color, alpha, glow, spin, tall
  puff(kind, x, y, z, o) { // the records are used again and again, so a long fight leaves nothing for the garbage collector
    if (this.puffs.length >= this.level.puffs) return; const p = this.spare.pop() || {}, soft = kind === 'smoke' || kind === 'haze' || kind === 'blaze';
    p.kind = PUFF[kind]; p.x = x; p.y = y; p.z = z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.g = o.g || 0; p.drag = o.drag || 0; p.size = o.size ?? 0.4; p.grow = o.grow ?? 1.6; p.life = (o.life ?? 0.6) * (soft ? this.level.linger : 1); p.age = 0; p.alpha = o.alpha ?? 1; p.glow = o.glow || 0;
    p.rot = o.rot ?? (soft ? R(6.28) : 0); p.spin = o.spin || 0; p.tall = o.tall || 1; p.seed = Math.random(); p.c = col(o.color || '#fff'); this.puffs.push(p);
  }
  // Hot grains thrown out: from a place, or along a direction (dx, dy, dz) within a cone.
  sparks(x, y, z, color, n, speed, o = {}) {
    for (let i = this.many(n); i-- > 0;) { const a = R(6.28), u = R(0.25, 1), w = o.wide ?? 1; this.puff('spark', x, y, z, { vx: (o.dx || 0) * speed * R(0.5, 1.1) + Math.cos(a) * speed * u * w, vy: (o.dy || 0) * speed * R(0.5, 1.1) + (o.up ?? 0.7) * speed * R(0.3, 1.1), vz: (o.dz || 0) * speed * R(0.5, 1.1) + Math.sin(a) * speed * u * w, g: 11, drag: 0.6, size: R(0.022, 0.042) * (o.size || 1), grow: 0.5, life: R(0.25, 0.65) * (o.life || 1), color, glow: 1 }); }
  }
  now(kind, x, y, z, size, color, alpha = 1, glow = 1, seed = 0, rot = 0, tall = 1) { this.pb.put(x, y, z, size, col(color), alpha, PUFF[kind], 0, seed, glow, rot, tall); } // drawn for this frame only
  dome(x, y, z, size, color, alpha, tall) { this.sb.put(x, y, z, size, col(color), alpha, 0, 0, 0, 1, 0, tall); } // for this frame only
  mark(kind, x, z, size, color, life, o = {}) { if (this.marks.length < this.level.marks) this.marks.push({ kind: MARK[kind], x, z, size, c: col(color), life, age: 0, from: 1, alpha: 1, glow: 1, rot: R(6.28), seed: Math.random(), y: 0.13, ...o }); }
  // Ribbon through points. kind 0 light, 1 smoke, 3 solid, 4 fire with a hot core, 6 root. jag makes lightning.
  ribbon(pts, color, w, life, o = {}) { const r = { pts, c: col(color), w, life, age: 0, kind: 0, glow: 1, alpha: 1, jag: 0, roll: 0, seed: Math.random(), taper: 0, ...o }; if (this.lines.length < 220) this.lines.push(r); return r; }
  bolt(a, b, color, w = 0.2, life = 0.26, jag = 0.5) {
    const n = 9, mid = []; for (let i = 0; i <= n; i++) mid.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n]);
    this.ribbon(mid, color, w * 3.4, life, { jag, alpha: 0.24 }).twin = this.ribbon(mid, '#ffffff', w * 0.75, life, { jag }); // soft halo around a white core
    if (this.density > 0.5) { const k = 3 + Math.floor(R(4)), p = mid[k], e = [p[0] + R(-1.5, 1.5), Math.max(0.2, p[1] - R(0.3, 1.4)), p[2] + R(-1.5, 1.5)]; this.ribbon([p, [(p[0] + e[0]) / 2 + R(-0.3, 0.3), (p[1] + e[1]) / 2, (p[2] + e[2]) / 2 + R(-0.3, 0.3)], e], color, w * 0.8, life * 0.7, { taper: 1 }); }
  }
  chunk(x, y, z, color, size, speed, up, o = {}) { if (this.chunks.length < 255) { const a = R(6.28); this.chunks.push({ x, y, z, vx: Math.cos(a) * speed * R(0.4, 1), vy: up * R(0.6, 1.1), vz: Math.sin(a) * speed * R(0.4, 1), size: size * R(0.6, 1.3), c: col(color), r: R(6), s: R(-9, 9), age: 0, life: R(0.7, 1.3), flat: 1, g: 14, ...o }); } }
  spike(x, z, h, color, life, lean = 0.25, w = h * R(0.13, 0.2)) { if (this.spikes.length < 108) this.spikes.push({ x, z, h, c: col(color), life, age: 0, rx: R(-lean, lean), ry: R(6), rz: R(-lean, lean), w }); }
  light(x, y, z, color, power) { this.mark('glow', x, z, 1.4 + power * 0.045, color, 0.4, { alpha: 0.2 }); const l = this.lights.reduce((a, b) => !a || b.intensity < a.intensity ? b : a, null); if (l) { l.position.set(x, y, z); l.color.set(color); l.intensity = power * 0.6; } }

  update(dt, camera) {
    if (this.wait.length) { const w = this.wait, m = w.length; let n = 0; for (let i = 0; i < m; i++) { const q = w[i]; if (!q) break; if ((q.delay -= dt) > 0) w[n++] = q; else q.fn(); } for (let i = m; i < w.length; i++) w[n++] = w[i]; w.length = Math.min(w.length, n); }
    const e = camera.matrixWorldInverse.elements, spare = this.spare, lost = this.puffs;
    const live = (list, fn) => { let n = 0; for (const p of list) { p.age += dt; if (p.age < p.life) { list[n++] = p; fn(p, p.age / p.life); } else if (list === lost && spare.length < 400) spare.push(p); } list.length = n; };
    live(this.puffs, (p, k) => { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.kind === 8) { if (p.y < 0.07 && p.vy < 0) { p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } const rx = e[0] * p.vx + e[4] * p.vy + e[8] * p.vz, ry = e[1] * p.vx + e[5] * p.vy + e[9] * p.vz, v = Math.sqrt(rx * rx + ry * ry); this.pb.put(p.x, p.y, p.z, p.size * (1 - k * 0.6), p.c, 1 - k * k, 8, k, p.seed, 1, Math.atan2(-rx, ry), 1.2 + v * 0.75); return; }
      this.pb.put(p.x, p.y, p.z, p.size * (1 + (p.grow - 1) * (1 - (1 - k) ** 2)), p.c, p.alpha * Math.min(1, k * 12 + 0.3) * (1 - k * k * k), p.kind, k, p.seed, p.glow, p.rot, p.tall); });
    let i = 0; live(this.marks, (p, k) => { const e = 1 - (1 - k) ** 3; this.mb.put(p.x, p.y + (i++ % 40) * 0.0008, p.z, p.size * (p.from + (1 - p.from) * e), p.c, p.alpha * (1 - k ** 4), p.kind, k, p.seed, p.glow, p.rot); });
    let n = 0; live(this.chunks, p => { p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.08 && p.vy < 0) { p.y = 0.08; p.vy *= -0.32; p.vx *= 0.55; p.vz *= 0.55; p.s *= 0.5; } p.r += p.s * dt; const s = p.size * Math.min(1, (p.life - p.age) * 5); this.chunkM.setMatrixAt(n, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r, p.r * 0.7, p.r * 0.3)), S.set(s, s * p.flat, s * (p.long || 1)))); this.chunkM.setColorAt(n++, C.setRGB(...p.c)); }); this.done(this.chunkM, n);
    n = 0; live(this.spikes, p => { const up = Math.min(1, p.age * 11), out = Math.min(1, (p.life - p.age) * 5), h = p.h * (1 - (1 - up) ** 2) * out; this.spikeM.setMatrixAt(n, M.compose(P.set(p.x, -0.05, p.z), Q.setFromEuler(E.set(p.rx, p.ry, p.rz)), S.set(p.w, Math.max(0.01, h), p.w))); this.spikeM.setColorAt(n++, C.setRGB(...p.c)); }); this.done(this.spikeM, n);
    this.ribbons(dt, camera, live); this.pb.flush(); this.mb.flush(); this.sb.flush();
    for (const l of this.lights) l.intensity = l.intensity < 0.5 ? 0 : l.intensity * Math.exp(-dt * 9);
  }
  done(m, n) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  ribbons(dt, camera, live) {
    const { position, aUv, aC, aM } = this.lb, idx = this.line.geometry.index, px = 1.7 * Math.tan(camera.fov * Math.PI / 360) / (this.height || 800); let v = 0, q = 0; // px: a line thinner than a pixel would break up into dashes, so it is drawn a pixel wide and fainter
    live(this.lines, (r, k) => {
      const m = r.pts.length; if (m < 2 || v + m * 2 > this.maxV) return;
      if (r.jag && (r.roll -= dt) <= 0) { r.roll = 0.045; const off = r.pts.map((_, i) => { const e = Math.sin(i / (m - 1) * Math.PI); return [R(-1, 1) * r.jag * e, R(-0.6, 0.6) * r.jag * e, R(-1, 1) * r.jag * e]; }); r.off = off; if (r.twin) r.twin.off = off, r.twin.roll = 9; }
      const h = r.pts[m >> 1], least = px * Math.hypot(camera.position.x - h[0], camera.position.y - h[1], camera.position.z - h[2]), W = Math.max(r.w, least), fade = r.alpha * (r.trail ? 1 : 1 - k * k) * Math.sqrt(r.w / W);
      for (let i = 0; i < m; i++) {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(m - 1, i + 1)], p = r.pts[i], o = r.off?.[i]; P.set(p[0] + (o?.[0] || 0), p[1] + (o?.[1] || 0), p[2] + (o?.[2] || 0));
        T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L.copy(camera.position).sub(P); N.crossVectors(T, L); if (N.lengthSq() < 1e-8) N.set(1, 0, 0); N.normalize();
        const u = i / (m - 1), w = W * (r.trail ? u * (0.25 + 0.75 * u) : r.taper ? 1 - u * r.taper : 1 - k * 0.5), al = fade * (r.trail ? u * (1 - k) : 1);
        for (const s of [-1, 1]) { position.setXYZ(v, P.x + N.x * w * s, P.y + N.y * w * s, P.z + N.z * w * s); aUv.setXY(v, u, s); aC.setXYZW(v, ...r.c, al); aM.setXYZW(v, r.kind, k, r.seed, r.glow); v++; }
        if (i) { const e = v - 4; idx.array.set([e, e + 1, e + 2, e + 1, e + 3, e + 2], q); q += 6; }
      }
    });
    this.line.visible = q > 0; this.line.geometry.setDrawRange(0, q); idx.needsUpdate = true; for (const n in this.lb) { const b = this.lb[n]; b.clearUpdateRanges(); b.addUpdateRange(0, v * b.itemSize); b.needsUpdate = true; }
  }
}
