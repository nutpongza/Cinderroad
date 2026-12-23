// Last step of the picture on High: soft contact shadows where things meet, then a colour grade.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const SHADE = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 inv; uniform vec2 px; uniform float focal, reach;
vec3 at(vec2 uv){ vec2 full = vec2(textureSize(tDepth, 0)); uv = (floor(uv * full) + .5) / full; vec4 p = inv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
void main(){ vec3 p = at(vUv);
  if (-p.z > 110.) { gl_FragColor = vec4(1., 1., 0., 1.); return; }
  vec3 r = at(vUv + vec2(px.x, 0.)) - p, l = p - at(vUv - vec2(px.x, 0.)), u = at(vUv + vec2(0., px.y)) - p, d = p - at(vUv - vec2(0., px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + vec3(0., 0., 1e-7));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.28318, R = min(reach * focal / -p.z, .09), sum = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4 + turn, q = sqrt((float(i) + .5) / 12.); vec3 v = at(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * q * R) - p;
    float vv = dot(v, v), f = max(0., 1. - vv / (reach * reach)); sum += f * f * max(0., dot(v, n) - .03 - .0012 * -p.z) / (sqrt(vv) + .05); }
  gl_FragColor = vec4(clamp(1. - sum / 12. * 4.2, 0., 1.), 1., -p.z / 260., 1.); }`;
const GRADE = `varying vec2 vUv; uniform sampler2D tColor, tShade; uniform vec2 px; uniform vec3 sun; uniform float night;
void main(){ vec4 s = texture2D(tColor, vUv); vec3 c = clamp(s.rgb, vec3(0.), vec3(5.)); float lum, ao = 1.;
  #ifndef PLAIN
  float z = texture2D(tShade, vUv).b, w = 0.; ao = 0.;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec4 t = texture2D(tShade, vUv + (vec2(float(x), float(y)) + .5) * px); float k = max(.001, 1. - abs(t.b - z) * 260.); ao += t.r * k; w += k; }
  lum = dot(c, vec3(.2126, .7152, .0722)); ao = mix(ao / w, 1., max(smoothstep(.8, 1.8, lum), smoothstep(.24, .4, z)));
  #endif
  c *= mix(vec3(.13, .12, .17), vec3(1.), ao);
  lum = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(lum), c, 1.14), vec3(0.));
  c = .18 * pow(max(c / .18, vec3(1e-4)), vec3(mix(1.2, 1.06, night)));
  c *= mix(vec3(.94, .98, 1.08), mix(vec3(1.), sun, .1), smoothstep(.02, .5, lum));
  vec2 v = vUv - .5; c *= 1. - dot(v, v) * .3;
  gl_FragColor = vec4(c, s.a); }`;

export class Finish extends Pass {
  constructor(camera, contact = true) { // contact: the soft shadows. Phones go without them and only get the colours
    super(); this.contact = contact; this.camera = camera; this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
    this.shade = mat({ tDepth: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, focal: { value: 1 }, reach: { value: 1.15 } }, SHADE);
    this.grade = mat({ tColor: { value: null }, tShade: { value: this.half.texture }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Color() }, night: { value: 0 } }, contact ? GRADE : GRADE.replace('void main', '#define PLAIN\nvoid main'));
    this.quad = new FullScreenQuad(this.shade);
  }
  setSize(w, h) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); this.half.setSize(w, h); for (const m of [this.shade, this.grade]) m.uniforms.px.value.set(1 / w, 1 / h); }
  render(renderer, out, src) {
    if (this.contact) { const s = this.shade.uniforms, cam = this.camera; s.tDepth.value = src.depthTexture; s.inv.value.copy(cam.projectionMatrixInverse); s.focal.value = cam.projectionMatrix.elements[5] / 2;
    this.quad.material = this.shade; renderer.setRenderTarget(this.half); this.quad.render(renderer); }
    this.grade.uniforms.tColor.value = src.texture; this.quad.material = this.grade; renderer.setRenderTarget(this.renderToScreen ? null : out); this.quad.render(renderer);
  }
  dispose() { this.half.dispose(); this.shade.dispose(); this.grade.dispose(); this.quad.dispose(); }
}
