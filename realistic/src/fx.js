// Visual effects engine: smoke, fire, light, ribbons, ground marks, debris and spikes.
// Each family is one batch, so any number of effects costs about six draw calls. battle.js decides what to play.
import * as THREE from 'three';
import { air } from './surface.js';

export const PUFF = { smoke: 0, flame: 1, glow: 2, star: 3, soul: 4, drop: 5, shade: 6, leaf: 7, orb: 8, portal: 9, rune: 10, flare: 11 };
export const MARK = { ring: 0, scorch: 1, crack: 2, sigil: 3, splat: 4, ripple: 5, slash: 6, roots: 7, glow: 8, wave: 9, moon: 10, sun: 11, splash: 12, elf: 13, human: 14, ogre: 15, veil: 16, mage: 17, dwarf: 18, vortex: 19, rime: 20, mire: 21, briar: 22, blight: 23 }; // elf to dwarf: each clan's own magic circle. rime to blight: the ground itself changes; they stay put in the world while whoever stands on them walks on
export const SHELL = { dome: 0, wall: 1, storm: 2, nova: 3, pillar: 4 };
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
  fragmentShader: `uniform sampler2D map; uniform float t; varying vec2 vUv; varying vec4 vC, vM; varying float vH;\nfloat sm(float a, float b, float x){ float d = b - a; x = clamp((x - a) / (abs(d) < 1e-4 ? 1e-4 : d), 0., 1.); return x * x * (3. - 2. * x); } // like smoothstep, but the edges may run backwards\n${body}\nvoid main(){ vec4 c = shade(); if (c.a < .004) discard; c.rgb = max(c.rgb, vec3(0.)); gl_FragColor = vec4(c.rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a * (1. - vM.w)); }` });

const GLYPH = `float hh(float n){ return fract(sin(n * 91.73) * 431.7); }
float bar(vec2 q, vec2 a, vec2 b){ vec2 d = b - a; return length(q - a - d * clamp(dot(q - a, d) / dot(d, d), 0., 1.)); }
float rune(vec2 q, float id){ float h = hh(id), g = hh(id + 7.), side = h < .5 ? -1. : 1., x = -.3 * side; float d = bar(q, vec2(x, -.8), vec2(x, .8)); d = min(d, bar(q, vec2(x, .75 - g * .5), vec2(x + .7 * side, .25 - g * .3))); if (g > .35) d = min(d, bar(q, vec2(x, -.1 - h * .4), vec2(x + .7 * side, .25 - g * .3))); if (h > .6) d = min(d, bar(q, vec2(x + .65 * side, -.7), vec2(x, -.2))); return sm(.17, .06, d); }
`;
const PUFFS = GLYPH + `vec4 shade(){ vec2 p = vUv; float d = length(p), age = vM.y, s = vM.z; int k = int(vM.x + .5); vec4 c = vC; float a = 0.;
  if (k == 0) { float n = texture2D(map, p * .28 + s * 7. + vec2(0., -age * .12)).r, m = texture2D(map, p * .6 - s * 3.).g; float body = 1. - d + (n - .5) * 1.15; a = sm(.12 + age * .5, .5 + age * .5, body) * sm(1., .75, d); c.rgb *= .55 + .6 * clamp(p.y * .45 + .45 + (m - .5) * .9, 0., 1.); }
  else if (k == 1) { float n = texture2D(map, vec2(p.x * .4 + s * 5., p.y * .3 - t * .9 - s)).r; vec2 q = vec2(p.x * (1.15 + max(p.y, -.2) * 1.1) + (n - .5) * .5 * (p.y + 1.), p.y * .92 + .08); float v = 1. - length(q) + (n - .5) * .85 - age * .55; a = sm(0., .3, v); c.rgb = mix(c.rgb * .55, c.rgb * 1.5 + vec3(.5, .34, .1) * vC.r, sm(.1, .75, v)); }
  else if (k == 2) { a = max(0., 1. - d); a *= a; }
  else if (k == 3) { vec2 q = abs(p); float ray = max(0., 1. - q.x) * sm(.09, 0., q.y * (1. + q.x * 3.)) + max(0., 1. - q.y) * sm(.09, 0., q.x * (1. + q.y * 3.)); a = min(1., ray * .8 + pow(max(0., 1. - d * 2.4), 2.) * 1.4); c.rgb += .5 * a; }
  else if (k == 4) { float w = sin(p.y * 5. + t * 7. + s * 20.) * .16 * (1. - p.y); vec2 q = vec2(p.x + w, p.y - .35); float head = sm(.5, .1, length(q)), tail = sm(.42 * (p.y + 1.) * .6, 0., abs(q.x)) * sm(-1., .1, p.y) * step(p.y, .4); a = max(head, tail * .75); float eye = sm(.1, .05, length(vec2(abs(q.x) - .15, q.y))); c.rgb = mix(c.rgb, vec3(.02), eye * .85); }
  else if (k == 6) { vec2 q = p * vec2(1.15, .95); q.x += sin(p.y * 4. + t * 3.) * .07 * (1. - p.y); float n = texture2D(map, vec2(p.x * .35 + s, p.y * .25 - t * .22)).r, head = sm(.62, .3, length((q - vec2(0., .3)) * vec2(1.15, 1.))), veil = sm(.62, .1, abs(q.x) + (n - .5) * .5) * sm(-1., -.05, p.y) * sm(.5, .2, p.y); a = max(head, veil * .8) * (.6 + n * .7);
    float gape = .1 + .2 * sm(0., .35, age), eye = sm(.15, .1, length(vec2(abs(q.x) - .2 - q.y * .06, (q.y - .38) * 1.25))), jaw = sm(.03, -.02, length((q - vec2(0., .06 - gape * .4)) * vec2(1.5, .7)) - gape * .75); c.rgb = mix(c.rgb * (.55 + n), vec3(.015, 0., .03), max(eye, jaw)); c.rgb += vec3(1.3, .5, 1.8) * sm(.05, .0, length(vec2(abs(q.x) - .2, q.y - .37))); a = max(a, max(eye, jaw) * head); }
  else if (k == 7) { float w = .34 * sin(clamp(p.y * .5 + .5, 0., 1.) * 3.1416); a = sm(w, w - .1, abs(p.x)); c.rgb *= .7 + .5 * sm(.0, .08, abs(p.x)); }
  else if (k == 8) { float an = atan(p.y, p.x), z = sqrt(max(0., 1. - d * d)); vec2 q = p / (1. + z) * .8; float n = texture2D(map, q + vec2(t * .22, s)).r, m = texture2D(map, q * 1.7 - vec2(s, t * .31)).g, vein = sm(.16, .0, abs(n - m)); a = sm(.8, .7, d) * .95 + sm(1., .6, d) * .35; float core = sm(.62, .0, d); c.rgb = c.rgb * (.35 + n * .8 + sm(.45, .78, d) * 1.3) + (c.rgb * 1.4 + .45) * vein * .9 + (c.rgb + 1.) * core * core * 1.2; }
  else if (k == 9) { float an = atan(p.y, p.x), sw = an + (1. - d) * 5. - t * 1.6; float n = texture2D(map, vec2(sw * .3183, d * .6 - t * .12 + s)).r, m = texture2D(map, vec2(sw * .6366, d * .9 - t * .2)).g, rim = .8 + (texture2D(map, vec2(an * .4775, t * .25 + s)).b - .5) * .28; a = sm(rim + .12, rim - .02, d); float edge = sm(.2, .0, abs(d - rim)), arm = sm(.42, .8, n * .7 + m * .5); c.rgb = mix(c.rgb * .05, c.rgb * 1.1, arm * sm(.05, .6, d)) + (c.rgb * 1.9 + .25) * edge; }
  else if (k == 10) { a = rune(p, floor(s * 97.)); float g = max(0., 1. - d); c.rgb = mix(c.rgb, c.rgb * 1.5 + .5, a); a = max(a, g * g * .4); }
  else if (k == 11) { float h = max(0., 1. - abs(p.x)), v = sm(.09 * h + .012, 0., abs(p.y)); a = min(1., v * h * h * 1.2 + pow(max(0., 1. - d * 1.9), 3.)); c.rgb = c.rgb * 1.2 + .4 * v * h * h; }
  else { a = sm(.8, .3, length(p * vec2(2.2, 1.))); c.rgb += .35 * sm(.4, 0., length(p - vec2(-.1, .3))); }
  c.a *= a * sm(-.12, .3, vH); return c; }`;
const MARKS = GLYPH + `varying vec2 vW; float rg(float r, float R, float w){ return sm(w * 1.7, w * .5, abs(r - R)); }
float star(vec2 u, float n, float D, float R, float w){ float d = 9.; for (int i = 0; i < 9; i++) { if (float(i) >= n) break; float b = float(i) * 6.28318 / n; d = min(d, abs(dot(u, vec2(cos(b), sin(b))) - D)); } return sm(w * 1.7, w * .5, d + max(0., length(u) - R)); }
vec2 spin(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
float runes(vec2 p, float R, float h, float n, float turn, float s){ float r = length(p), an = fract(atan(p.y, p.x) / 6.28318 + turn) * n; return rune(vec2((fract(an) - .5) * 2.5, (r - R) / h), floor(an) + s * 60.) * step(abs(r - R), h); }
vec4 shade(){ vec2 p = vUv; float r = length(p), age = vM.y, s = vM.z, an = atan(p.y, p.x) / 6.28318; int k = int(vM.x + .5); vec4 c = vC; float n = texture2D(map, p * .45 + s * 5.).r, m = texture2D(map, vec2(an * 2., r * .3 + s)).g, a = 0.;
  if (k == 0) { float w = .16 * (1. - age * .6); a = sm(1., .96, r) * sm(1. - w - .1, .97, r) * sm(age * .75, age * .75 + .3, m + .12); }
  else if (k == 1) { float b = 1. - r + (n - .5) * .8; a = sm(.05, .5, b) * .85; float hot = sm(.45, .8, n + .35 - age * 1.3) * sm(.1, .6, b); c.rgb = mix(vec3(.012, .009, .008), vC.rgb * 1.8, hot); }
  else if (k == 2) { float ang = an * 7. + (texture2D(map, vec2(r * .35 + s, s)).b - .5) * 1.5 + s * 5., f = abs(fract(ang) - .5) * r, f2 = abs(fract(an * 13. - s * 3. + n * 1.4) - .5) * r; float ln = max(sm(.085 * (1. - r * .8), .015, f), sm(.04, .008, f2) * step(.35, r) * .8); a = ln * sm(1., .55, r + (n - .5) * .5); c.rgb = mix(vec3(.02, .014, .01), vC.rgb * 2., max(0., 1. - age * 2.6)); }
  else if (k == 3) { float turn = an * 6.28318 + t * .7, q1 = sm(.03, .01, abs(r - .93)) + sm(.022, .006, abs(r - .74)); vec2 u = r * vec2(cos(turn), sin(turn)); float tri = 1.; for (int i = 0; i < 3; i++) { float b = float(i) * 2.0944; tri = min(tri, abs(dot(u, vec2(cos(b), sin(b))) - .37) + max(0., r - .74)); tri = min(tri, abs(dot(u, vec2(cos(b + 1.0472), sin(b + 1.0472))) - .37) + max(0., r - .74)); }
    float run = step(.45, fract(sin(floor(an * 28.) * 91.7) * 431.)) * sm(.055, .03, abs(r - .835)) * step(.25, fract(an * 28.)); a = min(1., q1 + sm(.024, .006, tri) + run); a += .16 * sm(1., .2, r); a *= sm(0., .12, age) * sm(1., .7, age); }
  else if (k == 4) { float b = .62 + (texture2D(map, vec2(an * 3. + s, .3)).r - .5) * 1.3; b *= sm(0., .1, age); a = sm(b, b - .1, r) * .92; c.rgb *= .75 + .8 * sm(.62, .75, n); }
  else if (k == 5) { float w = sin((r - age * .8) * 26.); a = sm(.2, 1., w) * sm(1., .5, r) * sm(.0, .25, r); }
  else if (k == 6) { float g = fract(an + .5), sweep = sm(0., .4, age), lead = g / max(sweep, .02); float th = .34 * sin(clamp(lead, 0., 1.) * 3.1416); a = step(lead, 1.) * sm(.985, .95, r) * sm(1. - th - .08, .97, r) * (.2 + .8 * lead) * sm(age * .9, age * .9 + .35, m + .25); float edge = sm(1. - th, .97, r); a *= .06 + .94 * edge * edge * edge * (.7 + .6 * m); c.rgb = mix(c.rgb, c.rgb * 1.2 + .35, sm(.9, .96, r)); }
  else if (k == 7) { float ang = an * 9. + sin(r * 9. + s * 20.) * .35, f = abs(fract(ang) - .5) * r; float grow = sm(0., .2, age); a = sm(.07 * (1.06 - r), .02 * (1.06 - r), f) * step(r, grow) * sm(1., .8, r); a = max(a, sm(.2, .05, r) * .8); }
  else if (k == 8) { a = max(0., 1. - r); a *= a; }
  else if (k == 10) { float cres = sm(.62, .59, r) * sm(.5, .54, length(p - vec2(.2, .1))), halo = sm(.03, .008, abs(r - .8)) + sm(.02, .005, abs(r - .9)), ph = fract(an * 12.), beads = sm(.05, .03, abs(length(vec2((ph - .5) * .42, r - .85)))) ; a = min(1., cres + halo + beads) + .14 * sm(1., .1, r); a *= sm(0., .15, age) * sm(1., .6, age); }
  else if (k == 11) { float q = abs(fract(an * 12. + t * .06) - .5), q2 = abs(fract(an * 24. + .25 - t * .04) - .5); float ray = sm(.3 * (1.05 - r), .1 * (1.05 - r), q) * sm(.24, .3, r) * sm(1., .75, r); a = min(1., ray + sm(.12 * (1. - r), 0., q2) * sm(.4, .5, r) * sm(.8, .6, r) * .5 + sm(.03, .01, abs(r - .24)) + sm(.02, .006, abs(r - .95)) * .8) + .2 * sm(.9, 0., r); a *= sm(0., .1, age) * sm(1., .6, age); }
  else if (k == 12) { float arm = texture2D(map, vec2(an * 4. + s, .7)).g, b = .3 + pow(max(arm, 0.), 2.) * .95; a = max(sm(b, b - .08, r), sm(.1, .05, abs(length(p - vec2(sin(s * 40.), cos(s * 40.)) * .72)))) * .9; c.rgb *= .6 + .7 * n; }
  else if (k >= 20) { vec2 w = vW; float n1 = texture2D(map, w * .16).r, n2 = texture2D(map, w * .47 + .3).g, n3 = texture2D(map, w * 1.3).b, soft = sm(0., .75, 1. - r + (n1 - .5) * .8 + (n2 - .5) * .35) * sm(1., .8, r);
    if (k == 20) { float vein = sm(.05, .0, abs(texture2D(map, w * .3 + n2 * .06).r - .5)), grain = sm(.45, .8, n3); a = soft * (.42 + .3 * grain + .3 * vein); c.rgb = c.rgb * (.62 + .3 * grain + .4 * vein) + .12 * vein; }
    else if (k == 21) { float wet = sm(.52, .72, texture2D(map, w * .35 + vec2(t * .012, 0.)).g), lip = sm(.1, .35, soft) * sm(.75, .4, soft); a = sm(.02, .7, soft) * .84; float film = sm(.3, .62, texture2D(map, w * .8 + .1).r) * wet; c.rgb = c.rgb * (.5 + .7 * n2 + .25 * lip) + (vec3(.12, .14, .16) + c.rgb * .5) * film * sm(.45, .9, soft) * .34; }
    else if (k == 22) { vec2 b = w * .2 + (texture2D(map, w * .11).rg - .5) * .25; float l1 = abs(texture2D(map, b).r - .5), l2 = abs(texture2D(map, b * 2.1 + .4).g - .5), th = .034 * soft + .003; float root = max(sm(th, th * .35, l1), sm(th * .8, th * .2, l2) * .9), moss = sm(.5, .75, n3) * .5; a = soft * max(root * .95, .34 + moss * .5); c.rgb = mix(mix(vec3(.016, .013, .008), vec3(.03, .052, .012), moss * 2.), c.rgb * (.5 + .8 * n3), root); }
    else { float l = abs(texture2D(map, w * .14 + (n2 - .5) * .07).r - .5), l2 = abs(texture2D(map, w * .33 + .2).g - .5); float crack = max(sm(.022, .004, l), sm(.016, .002, l2) * .7), core = sm(.25, .95, soft); a = max(soft * .55, crack * soft); c.rgb = mix(vec3(.02, .016, .014) + c.rgb * .06, mix(vec3(.01), c.rgb * 1.7, vM.y), crack * core); } } // age holds how brightly the cracks glow
  else if (k == 19) { float arm = an * 3. + log(max(r, .02)) * 1.1 + t * .5, w = abs(fract(arm) - .5) * 2.; a = sm(.45, .95, w + (n - .5) * .7) * sm(1., .55, r) * sm(.02, .2, r); a *= .8; a = max(a, sm(.16, .0, r) * .5); a *= sm(0., .1, age) * sm(1., .7, age); }
  else if (k >= 13) { float T = t * .16, A = an * 6.28318, open = sm(0., .16, age); a = rg(r, .955, .011);
    if (k == 13) { float q = .5 + .17 * abs(cos(A * 4. + T * 4.)) + .13 * pow(abs(cos(A * 4. + T * 4.)), 8.), q2 = .3 + .12 * abs(cos(A * 3. - T * 5.)); a += rg(r, q, .012) + rg(r, q2, .011) + rg(r, .16, .012) + rg(r, .8, .007) + sm(.035, .02, length(vec2((fract(an * 16. + T * .3) - .5) * .39 * r, (r - .875)) * vec2(2., 1.))) + sm(q, q2, r) * .22; }
    else if (k == 14) { float ray = abs(fract(an * 16. + T * .5) - .5) * 2.; a += rg(r, .72, .008) + rg(r, .8 + .1 * (1. - ray), .008) + star(spin(p, T), 8., .29, .72, .008) + rg(r, .27, .009); vec2 u = abs(spin(p, -T)); float cr = min(max(u.x - .035 - u.y * .16, u.y - .25), max(u.y - .035 - u.x * .16, u.x - .25)); a += sm(.012, 0., cr); }
    else if (k == 15) { float g = (n - .5) * .09, tooth = abs(fract(an * 12. - T * .4) - .5) * 2.; a = rg(r + g, .93, .022) + sm(.03, .0, abs(r + g - .74 - .13 * tooth) - .012) + sm(.03, 0., abs(fract(an * 5. + r * .5) - .5) * r - .02 * (1. - r)) * step(.25, r) * step(r, .7) + rg(r + g, .24, .03); c.rgb = mix(c.rgb * .8, c.rgb * 1.5 + vec3(.5, .3, .1), sm(.4, .8, m)); }
    else if (k == 16) { vec2 u = spin(p, T); a += rg(r, .74, .009) + star(u, 5., .2287, .74, .011) + runes(p, .85, .062, 26., -T * .3, s); vec2 e = p * vec2(1., 1.9); float lid = length(vec2(p.x, abs(p.y) + .16)) - .21; a += sm(.022, .004, abs(lid)) + sm(.05, .035, abs(p.x) + abs(p.y) * .35); }
    else if (k == 17) { vec2 u = spin(p, T * .7), w = abs(u); float sq = max(w.x, w.y); a += rg(r, .78, .008) + rg(sq, .551, .009) + rg(r, .551, .008) + star(spin(u, 1.5708), 3., .2755, .551, .009) + rg(r, .2755, .009) + runes(p, .87, .055, 30., T * .25, s) + sm(.07, .055, abs(length(w - .551) - .0)) * .8; }
    else { float g = fract(an * 18. + T * .7), th = sm(.18, .25, g) * sm(.82, .75, g), R = .83 + .1 * th; a = sm(.02, .005, abs(r - R)) + rg(r, .74, .009) + star(spin(p, -T), 8., .2247, .587, .01) + rg(r, .587, .009) + runes(p, .663, .052, 24., -T * .25, s) + rg(r, .16, .013); }
    a = min(1., a) * step(r, .99); float glow = .13 * sm(1., .1, r); c.rgb = mix(c.rgb, c.rgb * 1.35 + .06, a * .7); glow *= .5; a = max(a, glow) * sm(open + .02, open - .06, r) * sm(1., .72, age); }
  else { float w = abs(fract(r * 3. - age * 2.4) - .5) * 2.; a = sm(.55, .95, w + (n - .5) * .3) * sm(1., .65, r) * sm(.05, .3, r) * (.6 + .4 * sin(an * 50.)); }
  c.a *= min(1., a); return c; }`;
const RIBBONS = `vec4 shade(){ float v = abs(vUv.y), u = vUv.x; int k = int(vM.x + .5); vec4 c = vC; float a;
  if (k == 0) { a = sm(1., .0, v); a *= a; c.rgb = mix(c.rgb, c.rgb * 1.15 + .3, sm(.35, 0., v)); }
  else if (k == 1) { float n = texture2D(map, vec2(u * .5 - t * .6, vUv.y * .3 + vM.z)).r; a = sm(1., .3, v + (n - .5) * 1.1) * .85; }
  else if (k == 2) { float n = texture2D(map, vec2(vUv.y * .5 + vM.z, u * .35 - t * .5)).r; a = sm(1., .1, v) * (.35 + n) * sm(1., .25, u); }
  else if (k == 6) { float n = texture2D(map, vec2(u * 1.3 + vM.z, vUv.y * .25)).g; a = sm(1., .8, v) * sm(1., .9, u); c.rgb *= (.45 + .9 * n) * (1.1 - .75 * v * v); } // a root or tendril: solid, darker at the sides
  else if (k == 4) { float n = texture2D(map, vec2(u * .9 - t * 1.7 + vM.z, vUv.y * .3 + vM.z)).r, e = v + (n - .5) * .95 * (1.15 - u * .6); a = sm(1., .25, e); c.rgb = mix(c.rgb * .75, c.rgb * 1.4 + .3, sm(.4, .0, e)); } // comet: ragged fire around a hot core
  else if (k == 5) { float w = u * 17. - t * 13. + vM.z * 6.28, y = vUv.y, p1 = sin(w) * .62, p2 = -p1, z = cos(w) * .5 + .5; a = sm(.3, .04, abs(y - p1)) * (.35 + .65 * z) + sm(.3, .04, abs(y - p2)) * (1. - .65 * z) + sm(.3, 0., v) * .55; a = min(1., a); c.rgb = c.rgb * 1.15 + .4 * a * a; } // two strands wound around each other
  else { a = sm(1., .75, v); c.rgb = mix(c.rgb, c.rgb + .4, sm(.5, 0., v)); }
  c.a *= a; return c; }`;

// Shells: one sheet bent into a dome, a wall of runes, a whirling storm, a bursting ball or a pillar of light.
const SHELLV = `attribute vec4 aP, aC, aM; attribute vec2 aR; varying vec2 vUv; varying vec4 vC, vM; varying float vH, vF; uniform float t;
void main(){ vUv = position.xy + .5; vC = aC; vM = aM; vH = 1.; float A = vUv.x * 6.28318, y = vUv.y; int k = int(aM.x + .5); vec3 p, n; vec2 d = vec2(cos(A), sin(A));
  if (k == 0 || k == 3) { float e = k == 0 ? y * 1.5708 : (y - .5) * 3.14159; n = p = vec3(d.x * cos(e), sin(e), d.y * cos(e)); p.y *= aR.y; }
  else if (k == 2) { float r = .16 + y * y * .84; vec2 sway = vec2(sin(t * 3. + y * 4.), cos(t * 2.6 + y * 3.4)) * .12 * y; p = vec3(d.x * r + sway.x, y * aR.y, d.y * r + sway.y); n = vec3(d.x, 0., d.y); }
  else { p = vec3(d.x, y * aR.y, d.y); n = vec3(d.x, 0., d.y); }
  vec4 mv = viewMatrix * vec4(aP.xyz + p * aP.w, 1.); vF = abs(dot(normalize(mat3(viewMatrix) * n), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`;
const SHELLS = GLYPH + `varying float vF; vec4 shade(){ vec2 u = vUv; float age = vM.y, s = vM.z, a = 0., rim = pow(1. - clamp(vF, 0., 1.), 2.5); int k = int(vM.x + .5); vec4 c = vC; float n = texture2D(map, vec2(u.x * 3., u.y * .9 - t * .1 + s)).r, m = texture2D(map, vec2(u.x * 5. + t * .05, u.y * 1.6 + s)).g;
  if (k == 0) { vec2 q = vec2(u.x * 24., u.y * 7.); q.x += .5 * mod(floor(q.y), 2.); vec2 f = abs(fract(q) - .5); float cell = sm(.4, .5, max(f.x, f.y)); float ripple = sm(.12, 0., abs(u.y - fract(age * 1.4))); a = rim * .75 + cell * .22 * (n + .3) + ripple * .35 + .04; a *= sm(1., .93, u.y) * .6 + .4; c.rgb = c.rgb * (.9 + rim * .6) + .06 * rim; }
  else if (k == 1) { float N = 22., x = u.x * N + t * .8; float row = floor(u.y * 3.), g = rune(vec2((fract(x + row * .5) - .5) * 2.6, (fract(u.y * 3.) - .5) * 2.7), floor(x + row * .5) + row * 17. + s * 50.) * step(.35, hh(floor(x + row * .5) * 3.1 + row)); a = g * .95 * sm(1., .3, u.y) + sm(.5, 0., u.y) * .3 * (.5 + n) + sm(.03, .0, abs(u.y - .02)); c.rgb = c.rgb * 1.2 + .16 * g; }
  else if (k == 2) { float w = u.x * 2. + u.y * 1.1 - t * 1.5; float q = texture2D(map, vec2(w, u.y * .55 - t * .15 + s)).r, z = texture2D(map, vec2(w * 2. + .3, u.y * 1.1 - t * .3)).g; a = sm(.42, .85, q * .75 + z * .45) * sm(0., .12, u.y) * sm(1., .6, u.y); c.rgb = c.rgb * (.5 + z * 1.2) + .15 * sm(.75, .95, q); }
  else if (k == 3) { float e = n * .7 + m * .4; a = sm(age * .85, age * .85 + .3, e) * (.12 + rim * .85); float hot = sm(age * .85 + .3, age * .85 + .02, e); c.rgb = c.rgb * (.6 + rim) + (c.rgb * .9 + .1) * hot; }
  else { float q = texture2D(map, vec2(u.x * 4., u.y * .5 - t * .9 + s)).r; a = (.25 + q) * sm(1., .1, u.y) * sm(0., .02, u.y) * (.4 + rim); c.rgb = c.rgb * (.7 + .8 * q) + .14 * sm(.6, .9, q); a *= .62; }
  c.a *= clamp(a, 0., 1.) * sm(0., .08, age) * sm(1., .6, age); return c; }`;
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
    this.puffs = []; this.marks = []; this.lines = []; this.chunks = []; this.spikes = [];
    const u = { map: { value: noiseMap() }, t: air.uTime }, quad = new THREE.PlaneGeometry(2, 2), vary = 'attribute vec4 aP, aC, aM; attribute vec2 aR; varying vec2 vUv; varying vec4 vC, vM; varying float vH;';
    this.pb = new Batch(quad, mat(u, `${vary} void main(){ vUv = position.xy; vC = aC; vM = aM; float c = cos(aR.x), s = sin(aR.x); vec2 q = vec2(position.x, position.y * aR.y); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aP.w; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; vH = aP.y + q.y * up.y; mv.xy += q; gl_Position = projectionMatrix * mv; }`, PUFFS), 900);
    this.mb = new Batch(quad, mat(u, `${vary} varying vec2 vW; void main(){ vUv = position.xy; vC = aC; vM = aM; vH = 1.; float c = cos(aR.x), s = sin(aR.x); vec2 q = position.xy; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aP.w; vW = vec2(aP.x + q.x, aP.z - q.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, aP.y, vW.y, 1.); }`, MARKS, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 160);
    const max = this.maxV = 5200, g = new THREE.BufferGeometry(); this.lb = {}; for (const [n, k] of [['position', 3], ['aUv', 2], ['aC', 4], ['aM', 4]]) { this.lb[n] = new THREE.BufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, this.lb[n]); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(max * 3), 1).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Mesh(g, mat(u, 'attribute vec2 aUv; attribute vec4 aC, aM; varying vec2 vUv; varying vec4 vC, vM; varying float vH; void main(){ vUv = aUv; vC = aC; vM = aM; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', RIBBONS)); this.line.frustumCulled = false;
    const solid = (geo, n, o) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, ...o }), n); m.count = 0; m.frustumCulled = false; m.setColorAt(0, C.set('#fff')); return m; };
    this.chunkM = solid(new THREE.IcosahedronGeometry(1, 0), 260); this.spikeM = solid(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), 110, { roughness: 0.45 }); this.spikeM.castShadow = true;
    this.sb = new Batch(new THREE.PlaneGeometry(1, 1, 36, 10), mat(u, SHELLV, SHELLS), 26); this.shells = []; this.sb.mesh.renderOrder = 6; this.root.add(this.sb.mesh);
    this.mb.mesh.renderOrder = 1; this.line.renderOrder = 7; this.pb.mesh.renderOrder = 7; this.root.add(this.mb.mesh, this.line, this.pb.mesh, this.chunkM, this.spikeM); this.lights = [];
  }
  setLevel(q) { // short-lived lights only on the top graphics level
    this.density = q.lights ? 1 : q.fine ? 0.75 : 0.4; for (const l of this.lights) l.removeFromParent();
    this.lights = q.lights ? [0, 1].map(() => { const l = new THREE.PointLight('#fff', 0, 13, 1.6); this.root.add(l); return l; }) : [];
  }
  clear() { for (const k of ['puffs', 'marks', 'lines', 'chunks', 'spikes', 'shells', 'wait']) this[k].length = 0; for (const l of this.lights) l.intensity = 0; }
  many(n) { n *= this.density * (this.calm ? 0.5 : 1); return Math.floor(n) + (Math.random() < n % 1); }
  after(delay, fn) { this.wait.push({ delay, fn }); }
  // o: vx vy vz velocity, g gravity, drag, size, grow (size at the end), life, color, alpha, glow, spin, tall
  puff(kind, x, y, z, o) { if (this.puffs.length < 860) this.puffs.push({ kind: PUFF[kind], x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.4, grow: 1.6, life: 0.6, age: 0, alpha: 1, glow: 0, rot: kind === 'smoke' ? R(6.28) : 0, spin: 0, tall: 1, seed: Math.random(), ...o, c: col(o.color || '#fff') }); }
  now(kind, x, y, z, size, color, alpha = 1, glow = 1, seed = 0, rot = 0, tall = 1) { this.pb.put(x, y, z, size, col(color), alpha, PUFF[kind], 0, seed, glow, rot, tall); } // drawn for this frame only
  // A sheet of energy around a place. tall: height in sizes. from: size at the start.
  shell(kind, x, y, z, size, color, life, o = {}) { if (this.shells.length < 25) this.shells.push({ kind: SHELL[kind], x, y, z, size, c: col(color), life, age: 0, from: 1, alpha: 1, glow: 1, tall: 1, seed: Math.random(), vx: 0, vz: 0, ...o }); }
  mark(kind, x, z, size, color, life, o = {}) { if (this.marks.length < 150) this.marks.push({ kind: MARK[kind], x, z, size, c: col(color), life, age: 0, from: 1, alpha: 1, glow: 1, rot: R(6.28), seed: Math.random(), y: 0.13, ...o }); }
  // Ribbon through points. kind 0 light, 1 smoke, 2 upright shaft, 3 solid. jag makes lightning.
  ribbon(pts, color, w, life, o = {}) { const r = { pts, c: col(color), w, life, age: 0, kind: 0, glow: 1, alpha: 1, jag: 0, roll: 0, seed: Math.random(), taper: 0, ...o }; if (this.lines.length < 220) this.lines.push(r); return r; }
  bolt(a, b, color, w = 0.2, life = 0.26, jag = 0.5) {
    const n = 9, mid = []; for (let i = 0; i <= n; i++) mid.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n]);
    this.ribbon(mid, color, w * 3.2, life, { jag, alpha: 0.35 }).twin = this.ribbon(mid, '#ffffff', w * 0.75, life, { jag }); // soft halo around a white core
    if (this.density > 0.5) { const k = 3 + Math.floor(R(4)), p = mid[k], e = [p[0] + R(-1.5, 1.5), Math.max(0.2, p[1] - R(0.3, 1.4)), p[2] + R(-1.5, 1.5)]; this.ribbon([p, [(p[0] + e[0]) / 2 + R(-0.3, 0.3), (p[1] + e[1]) / 2, (p[2] + e[2]) / 2 + R(-0.3, 0.3)], e], color, w * 0.8, life * 0.7, { taper: 1 }); }
  }
  shaft(x, z, color, w, h, life) { this.ribbon([[x, 0.05, z], [x, h * 0.5, z], [x, h, z]], color, w, life, { kind: 2, y: 1 }); }
  chunk(x, y, z, color, size, speed, up, o = {}) { if (this.chunks.length < 255) { const a = R(6.28); this.chunks.push({ x, y, z, vx: Math.cos(a) * speed * R(0.4, 1), vy: up * R(0.6, 1.1), vz: Math.sin(a) * speed * R(0.4, 1), size: size * R(0.6, 1.3), c: col(color), r: R(6), s: R(-9, 9), age: 0, life: R(0.7, 1.3), flat: 1, g: 14, ...o }); } }
  spike(x, z, h, color, life, lean = 0.25) { if (this.spikes.length < 108) this.spikes.push({ x, z, h, c: col(color), life, age: 0, rx: R(-lean, lean), ry: R(6), rz: R(-lean, lean), w: h * R(0.13, 0.2) }); }
  light(x, y, z, color, power) { this.mark('glow', x, z, 1.4 + power * 0.045, color, 0.4, { alpha: 0.3 }); const l = this.lights.reduce((a, b) => !a || b.intensity < a.intensity ? b : a, null); if (l) { l.position.set(x, y, z); l.color.set(color); l.intensity = power; } }

  update(dt, camera) {
    if (this.wait.length) this.wait = this.wait.filter(w => (w.delay -= dt) > 0 || (w.fn(), false));
    const live = (list, fn) => { let n = 0; for (const p of list) { p.age += dt; if (p.age < p.life) { list[n++] = p; fn(p, p.age / p.life); } } list.length = n; };
    live(this.puffs, (p, k) => { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.rot += p.spin * dt; this.pb.put(p.x, p.y, p.z, p.size * (1 + (p.grow - 1) * (1 - (1 - k) ** 2)), p.c, p.alpha * Math.min(1, k * 12 + 0.3) * (1 - k * k * k), p.kind, k, p.seed, p.glow, p.rot, p.tall); });
    let i = 0; live(this.marks, (p, k) => { const e = 1 - (1 - k) ** 3; this.mb.put(p.x, p.y + (i++ % 40) * 0.0008, p.z, p.size * (p.from + (1 - p.from) * e), p.c, p.alpha * (1 - k ** 4), p.kind, k, p.seed, p.glow, p.rot); });
    live(this.shells, (p, k) => { p.x += p.vx * dt; p.z += p.vz * dt; this.sb.put(p.x, p.y, p.z, p.size * (p.from + (1 - p.from) * (1 - (1 - k) ** 3)), p.c, p.alpha, p.kind, k, p.seed, p.glow, 0, p.tall); });
    let n = 0; live(this.chunks, p => { p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.08 && p.vy < 0) { p.y = 0.08; p.vy *= -0.32; p.vx *= 0.55; p.vz *= 0.55; p.s *= 0.5; } p.r += p.s * dt; const s = p.size * Math.min(1, (p.life - p.age) * 5); this.chunkM.setMatrixAt(n, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r, p.r * 0.7, p.r * 0.3)), S.set(s, s * p.flat, s * (p.long || 1)))); this.chunkM.setColorAt(n++, C.setRGB(...p.c)); }); this.done(this.chunkM, n);
    n = 0; live(this.spikes, p => { const up = Math.min(1, p.age * 11), out = Math.min(1, (p.life - p.age) * 5), h = p.h * (1 - (1 - up) ** 2) * out; this.spikeM.setMatrixAt(n, M.compose(P.set(p.x, -0.05, p.z), Q.setFromEuler(E.set(p.rx, p.ry, p.rz)), S.set(p.w, Math.max(0.01, h), p.w))); this.spikeM.setColorAt(n++, C.setRGB(...p.c)); }); this.done(this.spikeM, n);
    this.ribbons(dt, camera, live); this.pb.flush(); this.mb.flush(); this.sb.flush();
    for (const l of this.lights) l.intensity = l.intensity < 0.5 ? 0 : l.intensity * Math.exp(-dt * 9);
  }
  done(m, n) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  ribbons(dt, camera, live) {
    const { position, aUv, aC, aM } = this.lb, idx = this.line.geometry.index; let v = 0, q = 0;
    live(this.lines, (r, k) => {
      const m = r.pts.length; if (m < 2 || v + m * 2 > this.maxV) return;
      if (r.jag && (r.roll -= dt) <= 0) { r.roll = 0.045; const off = r.pts.map((_, i) => { const e = Math.sin(i / (m - 1) * Math.PI); return [R(-1, 1) * r.jag * e, R(-0.6, 0.6) * r.jag * e, R(-1, 1) * r.jag * e]; }); r.off = off; if (r.twin) r.twin.off = off, r.twin.roll = 9; }
      const fade = r.alpha * (r.trail ? 1 : 1 - k * k);
      for (let i = 0; i < m; i++) {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(m - 1, i + 1)], p = r.pts[i], o = r.off?.[i]; P.set(p[0] + (o?.[0] || 0), p[1] + (o?.[1] || 0), p[2] + (o?.[2] || 0));
        T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L.copy(camera.position).sub(P); N.crossVectors(T, L); if (N.lengthSq() < 1e-8) N.set(1, 0, 0); N.normalize();
        const u = i / (m - 1), w = r.w * (r.trail ? u * (0.25 + 0.75 * u) : r.taper ? 1 - u * r.taper : r.kind === 2 ? 1 - k * 0.6 : 1 - k * 0.5), al = fade * (r.trail ? u * (1 - k) : 1);
        for (const s of [-1, 1]) { position.setXYZ(v, P.x + N.x * w * s, P.y + N.y * w * s, P.z + N.z * w * s); aUv.setXY(v, u, s); aC.setXYZW(v, ...r.c, al); aM.setXYZW(v, r.kind, k, r.seed, r.glow); v++; }
        if (i) { const e = v - 4; idx.array.set([e, e + 1, e + 2, e + 1, e + 3, e + 2], q); q += 6; }
      }
    });
    this.line.visible = q > 0; this.line.geometry.setDrawRange(0, q); idx.needsUpdate = true; for (const n in this.lb) { const b = this.lb[n]; b.clearUpdateRanges(); b.addUpdateRange(0, v * b.itemSize); b.needsUpdate = true; }
  }
}
