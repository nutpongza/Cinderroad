// Last steps of the picture. On High the depth of the scene is known too, which gives: soft contact shadows, sunbeams and shadows standing in the mist, reflections in water and puddles, and hot air over lava.
// Every level with a composer gets the rest: air pushed aside by a blast, a touch of sharpness, and the colour grade.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { air } from './surface.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const AT = `uniform sampler2D tDepth; uniform mat4 inv, eye;
vec3 at(vec2 uv){ vec2 full = vec2(textureSize(tDepth, 0)); uv = (floor(uv * full) + .5) / full; vec4 p = inv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
float dither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
`;
// Half size. r: contact shadow. g: mist in sunlight. a: mist in shadow. b: distance, to keep edges clean when it is enlarged.
const SHADE = `varying vec2 vUv; uniform vec2 px; uniform float focal, reach, mist, uTime; uniform sampler2D uNoise; uniform highp sampler2DShadow tSun; uniform mat4 sunAt;
${AT}void main(){ vec3 p = at(vUv); float turn = dither(), lit = 0., dim = 0.;
  if (mist > .02) { // walk down through the lowest metres of air and ask at every step whether the sun gets there
    vec3 o = eye[3].xyz, W = (eye * vec4(p, 1.)).xyz, d = W - o; float H = 5.5, from = clamp((H - o.y) / min(d.y, -1e-3), 0., 1.); vec3 A = o + d * from, S = (W - A) / 7.;
    if (W.y < H) { for (int i = 0; i < 7; i++) { vec3 q = A + S * (float(i) + turn); float thick = smoothstep(H, 0., q.y) * (.35 + 1.3 * smoothstep(.36, .7, texture2D(uNoise, q.xz * .013 + vec2(uTime * .0026, uTime * .001) + q.y * .01).r)) * mix(.45, 1., smoothstep(0., 10., max(abs(q.x) - 19., abs(q.z) - 12.)));
        vec4 c = sunAt * vec4(q, 1.); vec3 u = c.xyz / c.w; float open = any(greaterThan(abs(u - .5), vec3(.499))) ? 1. : texture(tSun, vec3(u.xy, u.z - .002)); lit += thick * open; dim += thick * (1. - open); }
      lit *= mist / 7.; dim *= mist / 7.; } }
  if (-p.z > 110.) { gl_FragColor = vec4(1., lit, 1., dim); return; }
  vec3 r = at(vUv + vec2(px.x, 0.)) - p, l = p - at(vUv - vec2(px.x, 0.)), u = at(vUv + vec2(0., px.y)) - p, d = p - at(vUv - vec2(0., px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + vec3(0., 0., 1e-7));
  float R = min(reach * focal / -p.z, .09), sum = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4 + turn * 6.28318, q = sqrt((float(i) + .5) / 12.); vec3 v = at(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * q * R) - p;
    float vv = dot(v, v), f = max(0., 1. - vv / (reach * reach)); sum += f * f * max(0., dot(v, n) - .03 - .0012 * -p.z) / (sqrt(vv) + .05); }
  gl_FragColor = vec4(clamp(1. - sum / 12. * 4.2, 0., 1.), lit, -p.z / 260., dim); }`;
const GRADE = `varying vec2 vUv; uniform sampler2D tColor, tShade, uNoise; uniform vec2 px; uniform vec3 sun; uniform vec4 blast[3]; uniform float night, uTime, uRain, crisp;
#ifndef PLAIN
uniform sampler2D uPlan; uniform vec2 uRiver; uniform mat4 proj;
${AT}// What a level mirror at this spot shows: follow the reflected ray through the depth of the picture until it goes behind something.
vec4 mirror(vec3 P, vec3 N){ vec3 V = normalize(P), D = reflect(V, N); float t = .1 + .03 * dither(), step1 = .16;
  for (int i = 0; i < 30; i++) { vec3 q = P + D * t; vec4 h = proj * vec4(q, 1.); vec2 uv = h.xy / h.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break;
    float gap = at(uv).z - q.z; if (gap > .015 && gap < .5 + step1 * 1.6) { float a = t - step1, b = t; for (int k = 0; k < 4; k++) { float m = (a + b) * .5; vec3 e = P + D * m; vec4 g = proj * vec4(e, 1.); vec2 w = g.xy / g.w * .5 + .5; if (at(w).z > e.z) { b = m; uv = w; } else a = m; }
      vec2 rim = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv); return vec4(min(texture2D(tColor, uv).rgb, vec3(3.)), rim.x * rim.y * smoothstep(12., 5., t)); }
    t += step1; step1 *= 1.09; }
  return vec4(0.); }
#endif
void main(){ vec2 uv = vUv; float wide = px.y / px.x;
  for (int i = 0; i < 3; i++) if (blast[i].w > .001) { vec2 d = (vUv - blast[i].xy) * vec2(wide, 1.); float r = length(d) + 1e-5, q = (r - blast[i].z) / (.18 * blast[i].z + .006); uv -= d / r * exp(-q * q) * blast[i].w / vec2(wide, 1.); } // a blast bends the light on its way out
  #ifndef PLAIN
  if (uRiver.y > .5) { vec3 W = (eye * vec4(at(vUv), 1.)).xyz; float hot = smoothstep(2.3, .7, texture2D(uPlan, (W.xz + vec2(0., W.y * .8)) / vec2(128., 112.) + .5).g / uRiver.x); if (hot > .01) uv += (vec2(texture2D(uNoise, vUv * vec2(wide, 1.) * .9 + vec2(0., -uTime * .06)).r, texture2D(uNoise, vUv * vec2(wide, 1.) * .9 + vec2(.4, -uTime * .07)).r) - .5) * .0045 * hot; }
  #endif
  vec4 s = texture2D(tColor, uv); vec3 c = clamp(s.rgb, vec3(0.), vec3(5.)); float lum, ao = 1.;
  { vec2 e = px * .5; vec3 a = min(texture2D(tColor, uv + vec2(e.x, 0.)).rgb, 5.), b = min(texture2D(tColor, uv - vec2(e.x, 0.)).rgb, 5.), d = min(texture2D(tColor, uv + vec2(0., e.y)).rgb, 5.), f = min(texture2D(tColor, uv - vec2(0., e.y)).rgb, 5.); vec3 lo = min(c, min(min(a, b), min(d, f))), hi = max(c, max(max(a, b), max(d, f))); c = clamp(c + (c - (a + b + d + f) * .25) * crisp, lo * .75, hi * 1.12 + .004); }
  #ifndef PLAIN
  if (s.a < .97) { vec3 P = at(uv), W = (eye * vec4(P, 1.)).xyz; vec2 w = W.xz; float big = 1. - uRain * .4; vec3 N = vec3((texture2D(uNoise, w * .19 + vec2(uTime * .006, -uTime * .07)).r - .5) * .16 * big, 1., (texture2D(uNoise, w * .17 + vec2(.4, -uTime * .06)).r - .5) * .16 * big);
    N = normalize((vec4(N, 0.) * eye).xyz); vec4 m = mirror(P, N); float f = 1. - clamp(dot(N, -normalize(P)), 0., 1.); c = mix(c, m.rgb * .92, m.a * (1. - s.a) * (.42 + .5 * f)); }
  float z = texture2D(tShade, vUv).b, w = 0.; vec3 g = vec3(0.);
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec4 t = texture2D(tShade, vUv + (vec2(float(x), float(y)) + .5) * px); float k = max(.001, 1. - abs(t.b - z) * 260.); g += t.rga * k; w += k; }
  g /= w; lum = dot(c, vec3(.2126, .7152, .0722)); ao = mix(g.x, 1., max(smoothstep(.8, 1.8, lum), smoothstep(.24, .4, z)));
  #endif
  c *= mix(vec3(.13, .12, .17), vec3(1.), ao);
  #ifndef PLAIN
  c = mix(c, sun * .5, clamp(g.y * .34, 0., .4)) * (1. - clamp(g.z * .55, 0., .35));
  #endif
  lum = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(lum), c, 1.14), vec3(0.));
  c = .18 * pow(max(c / .18, vec3(1e-4)), vec3(mix(1.2, 1.06, night)));
  c *= mix(vec3(.94, .98, 1.08), mix(vec3(1.), sun, .1), smoothstep(.02, .5, lum));
  vec2 v = vUv - .5; c *= 1. - dot(v, v) * .3;
  gl_FragColor = vec4(c, 1.); }`;

export class Finish extends Pass {
  constructor(camera, sky, contact = true) { // contact: everything that needs the depth of the scene. Phones go without it
    super(); this.contact = contact; this.camera = camera; this.sky = sky; this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.blasts = [];
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
    const depth = { tDepth: { value: null }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Matrix4() }, uTime: air.uTime, uNoise: air.uNoise };
    this.shade = mat({ ...depth, px: { value: new THREE.Vector2() }, focal: { value: 1 }, reach: { value: 1.15 }, mist: { value: 0 }, tSun: { value: null }, sunAt: { value: new THREE.Matrix4() } }, SHADE);
    this.grade = mat({ ...depth, tColor: { value: null }, tShade: { value: this.half.texture }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Color() }, night: { value: 0 }, crisp: { value: contact ? 0.3 : 0.42 }, blast: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uRain: air.uRain, uPlan: air.uPlan, uRiver: air.uRiver, proj: { value: null } }, contact ? GRADE : '#define PLAIN\n' + GRADE);
    this.quad = new FullScreenQuad(this.shade);
  }
  // Air pushed out from a place on the ground: at most three at once, the weakest gives way.
  blast(x, y, z, size, life = 0.42) { if (this.blasts.length > 2) this.blasts.shift(); this.blasts.push({ x, y, z, size, life, age: 0 }); }
  setSize(w, h) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); this.half.setSize(w, h); for (const m of [this.shade, this.grade]) m.uniforms.px.value.set(1 / w, 1 / h); }
  render(renderer, out, src, dt = 0) {
    const g = this.grade.uniforms, cam = this.camera, P = this.at ??= new THREE.Vector3(); this.blasts = this.blasts.filter(b => (b.age += dt) < b.life);
    g.blast.value.forEach((v, i) => { const b = this.blasts[i]; if (!b) return v.set(0, 0, 0, 0); const k = b.age / b.life, far = P.set(b.x, b.y, b.z).applyMatrix4(cam.matrixWorldInverse).z, unit = cam.projectionMatrix.elements[5] / 2 / -far; P.applyMatrix4(cam.projectionMatrix); v.set(P.x / 2 + 0.5, P.y / 2 + 0.5, b.size * unit * (0.15 + 0.85 * (1 - (1 - k) ** 2)), 0.16 * unit * Math.min(1, b.size / 2) * (1 - k) ** 1.5); });
    if (this.contact) { const s = this.shade.uniforms, sun = this.sky.sun.shadow; s.tDepth.value = src.depthTexture; s.inv.value.copy(cam.projectionMatrixInverse); s.eye.value.copy(cam.matrixWorld); g.proj.value = cam.projectionMatrix; s.focal.value = cam.projectionMatrix.elements[5] / 2;
      s.tSun.value = sun.map?.depthTexture || null; s.sunAt.value.copy(sun.matrix); s.mist.value = s.tSun.value ? air.uMist.value : 0;
      this.quad.material = this.shade; renderer.setRenderTarget(this.half); this.quad.render(renderer); }
    g.tColor.value = src.texture; this.quad.material = this.grade; renderer.setRenderTarget(this.renderToScreen ? null : out); this.quad.render(renderer);
  }
  dispose() { this.half.dispose(); this.shade.dispose(); this.grade.dispose(); this.quad.dispose(); }
}
