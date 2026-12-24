// Realistic surfaces: light that follows the material (rough cloth, worn metal, thin skin), with grain, colour and relief taken from photographs.
// Models have no picture coordinates, so photographs are projected on them from three sides. All pictures sit in two stacks: colour, and relief + roughness.
import * as THREE from 'three';

// Shared by all materials; sky.js changes these with the weather.
export const air = { uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uDust: { value: 0 }, uCloud: { value: 0 }, uNoise: { value: null }, uNight: { value: 0 }, uPhoto: { value: null }, uRelief: { value: null }, uDustCol: { value: new THREE.Color('#b0946c') } };

const NOISE = `float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * .55 + vn(p * 2.3 + 7.1) * .3 + vn(p * 5.1 + 3.7) * .15; }
`;
const LIB = `
uniform float uTime, uWet, uRain, uDust, uCloud, uNight; uniform sampler2D uNoise; uniform vec3 uDustCol; uniform mediump sampler2DArray uPhoto, uRelief;
${NOISE}// Tilts a normal by the slope of a height value.
vec3 bump(vec3 n, vec3 vp, float h, float k){ vec3 dx = dFdx(vp), dy = dFdy(vp), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a);
  vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n - k * g + n * 1e-9); }
// Flat ground, water and cloud shadow: computed on the higher levels, read from one small picture on the low one.
#ifdef FINE
float gf(vec3 p){ return fbm(p); }
float gn(vec3 p){ return vn(p); }
#else
float gf(vec3 p){ return texture2D(uNoise, (p.xy + p.z * vec2(.37, .61)) / 16.).r; }
float gn(vec3 p){ return texture2D(uNoise, (p.xy + p.z * vec2(.37, .61)) / 16.).g; }
#endif
vec3 bump2(vec3 n, vec3 vp, float hx, float hy, float k){ vec3 dx = dFdx(vp), dy = dFdy(vp), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - k * sign(det) * (hx * a + hy * b) + n * 1e-9); }
// Photograph number i, seen from the three sides of the object. tone: colour around 1. slope: how the relief leans, in the object's own directions.
void photo(vec3 p, vec3 n, float i, float size, out vec3 tone, out vec3 slope, out float rough){
  vec3 q = p * size, w = abs(n); vec2 X = q.zy, Y = q.xz, Z = q.xy;
  #ifdef FINE
  w = pow(w, vec3(5.)); w /= w.x + w.y + w.z + 1e-5;
  tone = (texture(uPhoto, vec3(X, i)).rgb * w.x + texture(uPhoto, vec3(Y, i)).rgb * w.y + texture(uPhoto, vec3(Z, i)).rgb * w.z) * 2.;
  vec3 a = texture(uRelief, vec3(X, i)).rgb, b = texture(uRelief, vec3(Y, i)).rgb, c = texture(uRelief, vec3(Z, i)).rgb; rough = a.b * w.x + b.b * w.y + c.b * w.z;
  a.xy = (a.xy * 2. - 1.) * w.x; b.xy = (b.xy * 2. - 1.) * w.y; c.xy = (c.xy * 2. - 1.) * w.z; slope = -vec3(b.x + c.x, a.y + c.y, a.x + b.y);
  #else
  vec2 u = w.x > w.y && w.x > w.z ? X : w.y > w.z ? Y : Z, gx = dFdx(u), gy = dFdy(u); float e = max(length(fwidth(q)), 1e-4); vec2 E = vec2(e, 0.);
  tone = textureGrad(uPhoto, vec3(u, i), E, E.yx).rgb * 2.; slope = vec3(0.); rough = .5;
  #endif
}
float keep(float px, float freq){ return smoothstep(.55, .12, px * freq); } // fades detail smaller than a pixel
float pebble(vec2 p){ vec2 c = floor(p), f = fract(p) - .5; float r = h13(vec3(c, 5.)); vec2 o = vec2(h13(vec3(c, 1.)), h13(vec3(c, 2.))) - .5; f -= o * .5; f.x *= .75 + r * .6; return step(.76, r) * smoothstep(.1 + r * .16, r * .12, length(f)); }
#ifdef FINE
#define BIG fbm(p * 2.2)
#define GRIT vn(p * 22.) * keep(px, 22.)
#define PEBBLES true
#define dn(p) vn(p)
#else
#define BIG vBig
#define GRIT .5
#define PEBBLES false
#define dn(p) .5
#endif
float ripples(vec2 p){ float s = 0.; for (int i = 0; i < 2; i++) { vec2 q = p * (1.3 + float(i) * .7) + float(i) * 5.3, c = floor(q), f = fract(q) - .5; float r = h13(vec3(c, float(i))), t = fract(uTime * .9 + r * 7.);
  float d = length(f - vec2(r - .5, fract(r * 9.) - .5) * .4); s += sin((d - t * .5) * 42.) * smoothstep(.09, 0., abs(d - t * .5)) * (1. - t); } return s; }
`;
// The photographs arrive a moment after the game; until then every surface has a plain grey one.
export const LAYERS = 28;
const stack = (px, n, layers, mips = true) => { const t = new THREE.DataArrayTexture(px, n, n, layers); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.anisotropy = 4; t.needsUpdate = true; return t; };
{ const px = new Uint8Array(LAYERS * 4).map((_, i) => i % 4 === 3 ? 255 : 128); air.uPhoto.value = stack(px, 1, LAYERS, false); air.uRelief.value = stack(px.slice(), 1, LAYERS, false); }
export async function loadPhotos(find = id => document.getElementById(id)?.textContent.trim()) {
  const read = async id => { const data = find(id); if (!data) return null; const im = new Image(); im.src = 'data:image/webp;base64,' + data; await im.decode(); const n = im.naturalWidth, layers = im.naturalHeight / n, cv = document.createElement('canvas'); cv.width = n; cv.height = n * 4; const g = cv.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(n * n * 4 * layers);
    for (let i = 0; i < layers; i += 4) { const k = Math.min(4, layers - i); g.drawImage(im, 0, -i * n); out.set(g.getImageData(0, 0, n, n * k).data, i * n * n * 4); await new Promise(r => setTimeout(r)); } return stack(out, n, layers); };
  for (const [key, id] of [['uPhoto', 'photo-colour'], ['uRelief', 'photo-relief']]) { const t = await read(id); if (t) { air[key].value.dispose(); air[key].value = t; } }
}
// Tiling cloud (red) and single noise (green), 16 cells wide.
function noisePicture(n = 512) {
  const lattice = (cells, seed) => { const v = new Float32Array(cells * cells); for (let i = 0; i < v.length; i++) { const q = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; v[i] = q - Math.floor(q); } return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells, r = j * cells, q = j1 * cells; return (v[r + i] * (1 - u) + v[r + i1] * u) * (1 - w) + (v[q + i] * (1 - u) + v[q + i1] * u) * w; }; };
  const a = lattice(16, 1), b = lattice(36, 2), c = lattice(80, 3), px = new Uint8Array(n * n * 4);
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const u = x / n, w = y / n, g = a(u * 16, w * 16); px[o] = (g * 0.55 + b(u * 36, w * 36) * 0.3 + c(u * 80, w * 80) * 0.15) * 255; px[o + 1] = g * 255; px[o + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
air.uNoise.value = noisePicture();
const uniforms = s => Object.assign(s.uniforms, air);
// Skins bent by bones (rig.js). Every bone is two pixels of one picture: its turn, then its shift and size. Copies without bones have no "hold" and pass through unchanged.
export const BONES = 1024, boneRows = 16; const boneData = new Float32Array(BONES * boneRows * 4);
export const bones = new THREE.DataTexture(boneData, BONES, boneRows, THREE.RGBAFormat, THREE.FloatType); bones.needsUpdate = true;
const BEND = `attribute vec4 bone, hold; uniform highp sampler2D uBones;
void bend(inout vec3 p, inout vec3 n, float look){ if (hold.x <= 0.) return; int b = int(look + .5) / 8; vec3 P = vec3(0.), N = vec3(0.);
  for (int i = 0; i < 4; i++) { float w = hold[i]; if (w <= 0.) break; int t = b + int(bone[i] + .5) * 2; vec4 q = texelFetch(uBones, ivec2(t & ${BONES - 1}, t >> 10), 0), o = texelFetch(uBones, ivec2((t + 1) & ${BONES - 1}, t >> 10), 0);
    vec3 v = p * o.w; P += w * (v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v) + o.xyz); N += w * (n + 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n)); }
  p = P; n = N; }`;
const bending = s => { s.uniforms.uBones = { value: bones }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING_COLOR\n' + BEND + '\n#endif'); };
// Shadows bend too.
export const shadowMat = new THREE.MeshDepthMaterial(); shadowMat.onBeforeCompile = s => { bending(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING_COLOR\n{ vec3 n = vec3(0., 1., 0.); bend(transformed, n, instanceColor.x); }\n#endif'); }; shadowMat.customProgramCacheKey = () => 'bent-shadow';

// Materials that have a detailed and a light version of their shader.
const both = []; let detailed = true;
const tuned = m => { (m.defines ??= {}).FINE = ''; both.push(m); return m; };
export function setFine(on) { if (on === detailed) return; detailed = on; for (const m of both) { if (on) m.defines.FINE = ''; else delete m.defines.FINE; m.needsUpdate = true; } }
// Kinds of surface, stored per vertex.
export const KIND = { cloth: 0, metal: 1, stone: 2, wood: 3, skin: 4, leaf: 5, fur: 6, shell: 7, bone: 8, scale: 9, eye: 10, hair: 11, hide: 12, face: 16, wear: 17, frond: 18, coat: 19, brick: 22, slate: 23, plume: 24, petal: 25, wild: 26, small: 27 }; // hide: leather. Each number is also the number of its photograph

// Status looks for creeps. Same shader, different settings, so switching one is only a change of material.
export const MODE = { none: 0, hit: 1, burn: 2, frost: 3, curse: 4, stun: 5, die: 6, coat: 7 }; // frost and coat: second number = how far it has spread from the feet up, third = being hit (.5) plus, for coat, what it is: 0 mud, 1 roots, 2 dead hands, 3 fumes
// crowd: drawn in batches by crowd.js, which sends each copy's look as [mode, how far gone, edge colour]. dying: may dissolve. Only that one may drop pixels, because phones draw everything else much faster without it.
function sculpted(o, rim, sway = 0, crowd = false, dying = false, cut = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = s => {
    uniforms(s); if (crowd) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color; vLook = vec3(mod(instanceColor.x, 8.), instanceColor.yz);\n#endif').replace('#include <common>', '#include <common>\nvarying vec3 vLook;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 bent = position;\n#ifdef USE_INSTANCING_COLOR\nbend(bent, objectNormal, instanceColor.x);\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bent;'); if (crowd) bending(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying vec2 vSpot; varying float vKind, vBig; varying vec3 vObj, vObjN; uniform float uTime, uRain;\n' + NOISE)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind = kind; vSpot = uv; vObj = position; vObjN = normal; vBig = fbm(position * 2.2);${sway ? `
        #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * .4 + instanceMatrix[3].z * .3, hh = max(position.y, 0.), g = ${sway.toFixed(3)} * (1. + uRain * 1.6) * hh * min(hh, 2.);
          transformed.x += (sin(uTime * 1.3 + ph) + sin(uTime * 3.1 + ph * 2.7) * .35) * g; transformed.z += cos(uTime * 1.1 + ph) * g * .6; }
        #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot; varying float vKind, vBig; varying vec3 vObj, vObjN;' + (crowd ? 'varying vec3 vLook;' : '') + '\n' + LIB)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { int k = int(vKind + .5); bool face = k == 16, worn = k == 17, frond = k == 18; if (frond) k = 5; if (face) k = 4; if (worn) k = 0; bool coat = k > 18 && k < 22 || k > 23, brick = k == 22 || k == 23; int sheet = k; if (coat) sheet = k = 6; if (brick) k = 2; vec3 p = vObj, tone, slope; float px = length(fwidth(p)), big = BIG, v = big - .5, soak = 1., rough;
          // size of the photograph, how much of its colour, relief and roughness to use, and the plain roughness
          float size = k == 0 ? 3.1 : k == 1 ? 1.1 : k == 2 ? .62 : k == 3 ? 1.1 : k == 4 ? 2.6 : k == 5 ? 1.2 : k == 6 || k == 11 ? 2.2 : k == 7 ? 1.6 : k == 8 ? 1.4 : k == 9 ? 2.4 : 1.8;
          float much = k == 4 ? .35 : k == 0 ? .7 : k == 1 ? .34 : k == 5 ? .5 : k == 8 ? .6 : k == 10 ? 0. : k == 6 || k == 11 ? .6 : k == 2 ? 1.25 : .9, deep = k == 4 ? .35 : k == 1 ? .4 : k == 5 || k == 10 ? 0. : k == 2 ? 1.7 : k == 9 ? 1.1 : .9, dull = k == 1 ? .4 : k == 4 ? .52 : k == 7 ? .4 : k == 8 ? .52 : k == 9 ? .5 : k == 10 ? .06 : k == 12 ? .58 : k == 6 || k == 11 ? .68 : .88;
          photo(p, normalize(vObjN + 1e-5), float(sheet), brick ? (sheet == 22 ? .85 : 1.25) : size, tone, slope, rough);
          if (face) { tone = texture(uPhoto, vec3(vSpot, 16.)).rgb * 2.; much = 1.; }
          ${cut ? `if (frond) { float a = texture(uRelief, vec3(vSpot, 18.)).b; vec2 sz = fwidth(vSpot) * 512.; if (a < .5 - .32 * clamp(log2(max(max(sz.x, sz.y), 1.)) * .4, 0., 1.)) discard; tone = texture(uPhoto, vec3(vSpot, 18.)).rgb * 2.; much = 1.; dull = .62; }` : ''}
          if (coat) { tone = texture(uPhoto, vec3(vSpot, floor(vKind + .5))).rgb * 2.; tone = mix(tone, vec3(.62), clamp((vKind - floor(vKind + .5)) * 2.2, 0., 1.)); much = 1.; }
          if (brick) { diffuseColor.rgb *= 1.7; much = 1.; deep = 2.; dull = sheet == 22 ? .84 : .62; }
          if (worn) tone *= texture(uPhoto, vec3(vSpot, 17.)).rgb * 2.;
          if (k == 5) normal = normalize(vNormal);
          if (k == 6 || k == 11) normal = normalize(mix(normal, normalize(vNormal), .7));
          #ifdef FINE
          normal = bump2(normal, -vViewPosition, dot(slope, dFdx(p)), dot(slope, dFdy(p)), deep * .8);
          if (worn) { vec3 e = -vViewPosition, q0 = dFdx(e), q1 = dFdy(e); vec2 s0 = dFdx(vSpot), s1 = dFdy(vSpot); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = -(a * s0.y + b * s1.y); float m = max(dot(T, T), dot(B, B)); vec2 f = (texture(uRelief, vec3(vSpot, 17.)).xy * 2. - 1.) * 1.3 * (m > 0. ? inversesqrt(m) : 0.); normal = normalize(normal + (T * f.x + B * f.y) * (gl_FrontFacing ? 1. : -1.)); }
          if (face) normal = bump(normal, -vViewPosition, texture(uRelief, vec3(vSpot, 16.)).r, .0035 * keep(px, 90.));
          if (coat) { vec4 r = texture(uRelief, vec3(vSpot, floor(vKind + .5))); normal = bump(normal, -vViewPosition, r.r, .007 * keep(px, 90.)); rough = mix(.5, r.b, .8); }
          #endif
          diffuseColor.rgb *= max(mix(vec3(1.), tone, much), .05); roughnessFactor = clamp(dull + (rough - .5) * .7, .05, 1.);
          vec3 up = inverseTransformDirection(normal, viewMatrix); float top = clamp(up.y, 0., 1.);
          if (k == 1) { float worn = smoothstep(.5, .72, big); metalnessFactor = .88 - worn * .45; roughnessFactor = clamp(roughnessFactor + worn * .2, .16, 1.); diffuseColor.rgb = mix(diffuseColor.rgb * 1.25 + .02, diffuseColor.rgb * vec3(.66, .47, .34), worn * .35); diffuseColor.rgb *= mix(vec3(.5, .46, .42), vec3(1.), smoothstep(.22, .5, big + (GRIT - .5) * .25)); roughnessFactor = min(1., roughnessFactor + .22 * smoothstep(.5, .25, big)); soak = .1; } // tarnish
          else if (k == 2) { diffuseColor.rgb *= .92 + v * .6; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .76, .44), smoothstep(.52, .78, big) * .55 * clamp(up.y + .5, 0., 1.)); }
          else if (k == 3) diffuseColor.rgb *= .92 + v * .4;
          else if (k == 8) { float old = smoothstep(.62, .3, big) * .75 + .25 * GRIT; diffuseColor.rgb *= mix(vec3(1.), vec3(.56, .43, .29), old); } // old bone yellows and holds dirt
          else if (k == 4) { diffuseColor.rgb *= .97 + v * .25; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, .84, .78), smoothstep(.45, .7, big) * .4); soak = .4; }
          else if (k == 5) { diffuseColor.rgb *= .85 + v * .7; soak = .5; }
          else if (k == 7 || k == 9) { diffuseColor.rgb *= .95 + v * .5; soak = .2; }
          else if (k == 10) soak = 0.;
          else diffuseColor.rgb *= .95 + v * .4;
          { float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb *= min(1., (.58 + .06 * v) / max(hi, 1e-3)); } // nothing real is whiter than this
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .38 * top * (.5 + big));
          diffuseColor.rgb *= 1. - uWet * .32 * soak; roughnessFactor = mix(roughnessFactor, .2, uWet * (.35 + .4 * top) * (k == 6 || k == 11 ? .5 : 1.));
        }`)
      .replace('#include <opaque_fragment>', `int kd = int(vKind + .5); if (kd == 16) kd = 4; else if (kd == 17) kd = 0; else if (kd == 18) kd = 5; else if (kd == 25) kd = 5; else if (kd > 23) kd = 6; else if (kd > 21) kd = 2; else if (kd > 18) kd = 6; { float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
          if (kd == 4) outgoingLight += diffuseColor.rgb * vec3(.42, .13, .07) * (.25 + edge * edge * .5) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .35 + .04); // light that has gone through thin skin
          #if NUM_DIR_LIGHTS > 0
          if (kd == 5) { vec3 L = directionalLights[0].direction; outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(.9, 1., .35) * pow(max(dot(normalize(-vViewPosition), L), 0.), 3.) * .12; } // sun through leaves
          #endif
          if (kd != 5) { float f = edge * edge * edge; outgoingLight += diffuseColor.rgb * reflectedLight.indirectDiffuse * f * ${rim.toFixed(2)} + vec3(.34, .46, .72) * f * uNight * (kd == 2 || kd == 3 ? .22 : .55); } }
${crowd ? `        if (vLook.x > .5) { int k = int(vLook.x + .5); float lum = dot(outgoingLight, vec3(.3, .55, .15)), fr = pow(max(1. - abs(dot(normal, normalize(vViewPosition))), 1e-4), 2.);
          if (k == 1) outgoingLight = outgoingLight * 1.06 + vec3(1., .72, .46) * fr * fr * .22;
          else if (k == 2) { float big = vn(vObj * 3.1), n = vn(vObj * 8.5), soot = smoothstep(.4, .62, big * .6 + n * .4), heat = vn(vObj * 4.6 + vec3(0., -uTime * .55, 0.)), live = soot * (1. - soot) * 3. * smoothstep(.4, .7, heat) + smoothstep(.62, .8, vn(vObj * 19.)) * smoothstep(.45, .7, heat) * .7; vec3 hot = vLook.y < .5 ? vec3(1.7, .36, .04) : vLook.y < 1.5 ? vec3(1.6, .95, .38) : vec3(.8, .2, 1.25);
            outgoingLight = outgoingLight * mix(vec3(1.), vec3(.2, .175, .16), soot * .85) + hot * (soot * live * (.42 + .12 * sin(uTime * 9. + big * 30.)) + .03 * fr); } // charred in patches, with embers glowing under the soot: fire, holy fire, hellfire
          else if (k == 3) { float cover = smoothstep(0., .5, vLook.y * 2.7 - vObj.y - .15 + (vn(vObj * 3.) - .5) * .9), up = clamp(inverseTransformDirection(normal, viewMatrix).y, 0., 1.), rime = smoothstep(.42, .72, vn(vObj * 9.) * .5 + up * .55), glint = pow(vn(vObj * 38.), 9.);
            vec3 iced = mix(mix(outgoingLight, lum * vec3(.88, 1.02, 1.16) + vec3(.012, .022, .034), .7), vec3(.66, .74, .8) * (.2 + lum * 1.25), rime * .85) + vec3(.16, .34, .5) * fr * .5 + vec3(.7, .9, 1.) * glint * lum * 3.; outgoingLight = mix(outgoingLight, iced, cover) + vec3(1., .85, .7) * fr * fr * vLook.z * .9; } // frost creeping up from the ground
          else if (k == 7) { int w = int(vLook.z + .01); float big = vn(vObj * 3.4), fine = vn(vObj * 11.), high = w == 0 ? 1.15 : w == 1 ? 1.5 : 1.3, cover = smoothstep(0., w == 0 ? .16 : .6, vLook.y * (high + .3) - .3 - vObj.y + (big - .5) * .8 + (fine - .5) * .25); vec3 c;
            if (w == 0) c = lum * vec3(.42, .31, .2) + vec3(.012, .009, .006) + vec3(.55, .6, .65) * (fr * .22 + smoothstep(.6, .8, fine) * .12) * (lum + .08); // wet mud
            else if (w == 3) c = mix(outgoingLight, lum * vec3(.75, 1.05, .35), .6) + vec3(.2, .34, .04) * fr * .5;
            else { float vine = smoothstep(.085, .03, abs(vn(vObj * vec3(4.6, 3., 4.6)) - .5)); vec3 base = mix(outgoingLight * .8, lum * (w == 1 ? vec3(.62, .85, .36) : vec3(.55, .95, .68)), .35 + .3 * smoothstep(.5, .75, fine)), line = w == 1 ? mix(vec3(.3, .2, .11), vec3(.24, .36, .1), fine) : vec3(.34, .62, .42); c = mix(base, line * (.12 + lum * 1.6) * (.7 + .6 * fine), vine); }
            outgoingLight = mix(outgoingLight, c, cover) + vec3(1., .75, .5) * fr * fr * max(vLook.z - float(w) - .02, 0.) * .9; } // mud, roots and so on climbing the legs
          else if (k == 4) { float blot = smoothstep(.46, .72, vn(vObj * 4.2) * .65 + vn(vObj * 13.) * .35), vein = smoothstep(.045, .01, abs(vn(vObj * 5.) - .5)); bool green = vLook.y > .5;
            outgoingLight = green ? mix(outgoingLight, lum * vec3(.66, .92, .36), .42 + .28 * blot) * (1. - .42 * blot) + vec3(.5, .62, .3) * fr * (.06 + lum * .5) : mix(outgoingLight, lum * vec3(.72, .64, .86), .68) * (1. - .5 * vein) * .82 + vec3(.3, .16, .42) * fr * .16; } // poisoned: sickly, blotched and sweating. cursed: drained of colour, the veins dark
          else if (k == 5) outgoingLight = mix(outgoingLight, vec3(lum) * vec3(1.12, 1.06, .86), .45) + vec3(1., .85, .5) * fr * .1;
          ${dying ? 'if (k == 6)' : 'if (false)'} { float n = vn(vObj * 9.) * .6 + vn(vObj * 21.) * .4; ${dying ? 'if (n < vLook.y) discard;' : ''} vec3 rim = vLook.z < .5 ? vec3(1., .32, .07) : vLook.z < 1.5 ? vec3(.2, .5, .42) : vec3(.13, .1, .075); float near = smoothstep(vLook.y + .09, vLook.y, n); outgoingLight = mix(outgoingLight, vec3(.02), min(1., vLook.y * .7 + near * .6)) + rim * (vLook.z < .5 ? .5 : 1.) * near * near; } // crumbles to ash, with only a last ember at the edge
        }
` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `sculpt${rim}/${sway}/${crowd}/${dying}/${cut}`;
  return tuned(m);
}
export const solidMat = sculpted({}, 1.2);
export const plantMat = sculpted({}, 0.8, 0.012);
export const leafMat = sculpted({}, 0.8, 0.012, false, false, true); // plants with leaves cut out of a photograph; apart from the rest because cutting costs phones speed
export const leafShadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); leafShadow.onBeforeCompile = s => { s.uniforms.uRelief = air.uRelief; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying vec3 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = vec3(uv, kind);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut; uniform mediump sampler2DArray uRelief;').replace('#include <map_fragment>', '#include <map_fragment>\nif (vCut.z > 17.5 && texture(uRelief, vec3(vCut.xy, 18.)).b < .4) discard;'); }; leafShadow.customProgramCacheKey = () => 'leaf-shadow';
export const ghostMat = sculpted({ transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, 5);
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
glowMat.onBeforeCompile = s => { // like hot glass or a lit brew: bright inside, dark towards the edge, slowly stirring, with a glint of the sky
  Object.assign(s.uniforms, { uNoise: air.uNoise, uTime: air.uTime });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp, vGo;').replace('#include <project_vertex>', '#include <project_vertex>\nvGn = normalMatrix * normal; vGp = -mvPosition.xyz; vGo = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp, vGo; uniform sampler2D uNoise; uniform float uTime;')
    .replace('#include <opaque_fragment>', `{ vec3 n = normalize(vGn + vec3(1e-6)), v = normalize(vGp); float f = abs(dot(n, v)); vec2 q = vGo.xy * .21 + vGo.zx * .13; float a = texture2D(uNoise, q + vec2(uTime * .006, -uTime * .011)).r, b = texture2D(uNoise, q * 2.3 - vec2(uTime * .009, uTime * .017) + a * .2).r, stir = clamp((a * .6 + b * .4 - .36) * 4.2, 0., 1.);
      vec3 deep = outgoingLight * outgoingLight * .42; outgoingLight = mix(deep, outgoingLight * 1.12, smoothstep(.1, 1., f) * (.3 + .7 * stir)); outgoingLight += vec3(.75, .85, 1.) * pow(max(dot(n, normalize(v + vec3(-.5, .9, .25))), 1e-4), 90.) * .8 + vec3(.35, .42, .5) * pow(1. - f, 4.) * .35; }\n#include <opaque_fragment>`);
};
// Fire: every flame is one card that turns to the eye and burns upwards. "uv" is the corner, "heat" its width and height.
export const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexColors: true, uniforms: { uNoise: air.uNoise, uTime: air.uTime },
  vertexShader: 'attribute vec2 heat; varying vec2 vUv; varying vec3 vC; varying float vS; void main(){ vUv = uv * 2. - 1.; vC = color; mat4 M = modelViewMatrix; float z = 1.;\n#ifdef USE_INSTANCING\nM = modelViewMatrix * instanceMatrix; z = length(instanceMatrix[1].xyz);\n#endif\nvec4 p = M * vec4(position, 1.); vS = fract(position.x * 7.3 + position.z * 3.1 + heat.y * 5.) * 9.; vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), side = normalize(cross(up, normalize(-p.xyz))); p.xyz += side * vUv.x * heat.x * 1.7 * z + up * uv.y * heat.y * 1.35 * z + normalize(-p.xyz) * .06; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vS; void main(){ float y = vUv.y * .5 + .5, t = uTime; float n = texture2D(uNoise, vec2(vUv.x * .055 + vS, y * .075 - t * .085)).r, m = texture2D(uNoise, vec2(vUv.x * .13 + vS * 2., y * .16 - t * .17)).r; float w = pow(max(1. - y, 1e-3), .75) * smoothstep(-.08, .22, y) * .85, x = vUv.x + (n - .5) * 1.5 * y + (m - .5) * .5 * y; float d = abs(x) / max(w, .02), body = 1. - d + (m - .5) * 1.1 * (.35 + y); float a = smoothstep(0., .45, body) * smoothstep(1., .72, y + (n - .5) * .6); if (a < .01) discard; float hot = clamp(body * 1.25 - y * .55, 0., 1.); vec3 c = mix(vC * vC * .6, vC * 1.15, smoothstep(.0, .5, hot)); c = mix(c, vec3(1.25, 1.15, .95) * (.3 + .7 * vC), smoothstep(.55, 1., hot)); gl_FragColor = vec4(c * a * .62, a * .5); }' });

// The batch versions of the three materials units are made of.
const spirit = { transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, glowing = glowMat.clone(); glowing.onBeforeCompile = s => { glowMat.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 bentN = normal;\n#ifdef USE_INSTANCING_COLOR\nbend(transformed, bentN, instanceColor.x);\n#endif').replace('normalMatrix * normal', 'normalMatrix * bentN'); bending(s); }; glowing.customProgramCacheKey = () => 'glow-crowd';
const CROWD = new Map([[solidMat, { alive: sculpted({}, 1.2, 0, true), dying: sculpted({}, 1.2, 0, true, true) }], [ghostMat, { alive: sculpted(spirit, 5, 0, true), dying: sculpted(spirit, 5, 0, true, true) }], [glowMat, { alive: glowing, dying: glowing }], [leafMat, { alive: sculpted({}, 0.8, 0, true, false, true), dying: sculpted({}, 0.8, 0, true, true, true) }], [flameMat, { alive: flameMat, dying: flameMat }]]);
export const crowdOf = m => CROWD.get(m);
export const crowdMats = () => [...CROWD.values()].flatMap(c => [c.alive, c.dying]);

// Ground and road share one shader: patchy soil, blades, puddles with rain rings, drifting cloud shadow.
function earth(o, road) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, ...o }); m.userData.soil = { value: new THREE.Color('#7a5a3a') };
  m.onBeforeCompile = s => {
    uniforms(s); s.uniforms.uSoil = m.userData.soil;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vRd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vRd = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vRd; uniform vec3 uSoil;\n' + LIB)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float px = length(fwidth(vW.xz)); vec3 p = vec3(vW.xz, 0.); vec2 u1 = vW.xz * .23, u2 = mat2(.8, .6, -.6, .8) * vW.xz * .087 + .3; float a = gf(p * .33), b = gf(p * 1.7 + 9.), grit = GRIT;
          vec3 ga = texture(uPhoto, vec3(u1, ${road ? '15.' : '13.'})).rgb * 2., da = texture(uPhoto, vec3(u1 * 1.3, 14.)).rgb * 2.; ga = mix(ga, texture(uPhoto, vec3(u2, ${road ? '15.' : '13.'})).rgb * 2., .4); da = mix(da, texture(uPhoto, vec3(u2 * 1.3, 14.)).rgb * 2., .35);
          ga = max(ga * 1.45 - .45, .12); da = max(da * 1.3 - .3, .12); vec3 lean = vec3(0.);
          #ifdef FINE
          vec3 rg = texture(uRelief, vec3(u1, ${road ? '15.' : '13.'})).rgb, rd = texture(uRelief, vec3(u1 * 1.3, 14.)).rgb;
          #else
          vec3 rg = vec3(.5), rd = vec3(.5);
          #endif
          ${road ? `
          float e = abs(vRd.x - .5) * 2., rut = smoothstep(.14, 0., abs(e - .42)) * .8; diffuseColor.a *= smoothstep(.98, .8, e + (b - .5) * .75 + (gn(p * 6.) - .5) * .3 + (dot(da, vec3(.33)) - 1.) * .5);
          float soft = clamp(smoothstep(.35, .75, a) * .5 + smoothstep(.55, .95, e) * .5, 0., 1.); lean = mix(rg, rd, soft);
          diffuseColor.rgb = mix(diffuseColor.rgb * ga * (.72 + b * .4), uSoil * da * (.8 + b * .3), soft); diffuseColor.rgb *= 1. - rut * .26; float hgt = b * .8 + grit * .06 - rut * .5, low = 1. - b + rut * .22;`
        : `
          float bare = smoothstep(.54, .7, a * .62 + b * .4 + (dot(da, vec3(.33)) - 1.) * .12); lean = mix(rg, rd, bare); diffuseColor.rgb = mix(diffuseColor.rgb * ga * (.74 + b * .42), uSoil * da * (.72 + b * .45), bare * .92);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1.16, 1.06, .72), smoothstep(.4, .75, gn(p * .21 + 4.)) * .6); float hgt = b + grit * .06, low = 1. - a;`}
          normal = bump(normal, -vViewPosition, hgt, .11 * keep(px, 5.));
          #ifdef FINE
          { vec2 sl = -(lean.xy * 2. - 1.); normal = bump2(normal, -vViewPosition, dot(sl, dFdx(vW.xz)), dot(sl, dFdy(vW.xz)), ${road ? '1.4' : '1.3'}); }
          #endif
          float flatness = smoothstep(.985, .999, vNormal.y * .0 + inverseTransformDirection(normalize(vNormal), viewMatrix).y);
          float pool = smoothstep(${road ? '.56, .66' : '.6, .68'}, low) * smoothstep(.35, .9, uWet) * flatness;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .32); diffuseColor.rgb *= 1. - uWet * .36; roughnessFactor = mix(clamp(.95 + (lean.b - .5) * .4, .5, 1.), .55, uWet * .7);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .45, pool); roughnessFactor = mix(roughnessFactor, .05, pool);
          vec3 still = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(mix(normal, still, pool * .96));
          if (uRain > .05 && PEBBLES) normal = bump(normal, -vViewPosition, ripples(vW.xz) * pool * uRain * keep(px, 9.), .02);
        }`)
      .replace('#include <opaque_fragment>', `outgoingLight *= 1. - uCloud * .42 * smoothstep(.46, .66, gf(vec3(vW.xz * .035 + vec2(uTime * .012, uTime * .005), uTime * .006)));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'earth' + road;
  return tuned(m);
}
export const groundMat = earth({ vertexColors: true }, false);
export const roadMat = earth({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, true);

// Slow tropical river: depth tint, moving wavelets, foam against the banks. aBank runs from 0 (middle) to 1 (edge).
export const waterMat = new THREE.MeshStandardMaterial({ color: '#2d5a4e', roughness: 0.07, transparent: true });
waterMat.onBeforeCompile = s => {
  uniforms(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBank; varying float vBank; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = aBank; vW = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBank; varying vec3 vW;\n' + LIB)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 p = vec3(vW.x, vW.z - uTime * .9, uTime * .35); float w = gf(p * vec3(1.5, .7, 1.)) + gn(p * vec3(5., 2.4, 2.)) * .22, foam = .6 * smoothstep(.93, 1.12, vBank + (gn(p * vec3(3., 1.6, 1.)) - .5) * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .3, .17), smoothstep(.45, 1., vBank) * .6 + uWet * .25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .82), foam * .6);
        diffuseColor.a = mix(.95, .62, smoothstep(.6, 1.05, vBank)) + foam * .2; roughnessFactor = mix(.07, .6, foam);
        normal = bump(normal, -vViewPosition, w + (uRain > .05 ? ripples(vW.xz) * .35 * uRain * keep(length(fwidth(vW.xz)), 9.) : 0.), .13); }`);
};
export const lavaMat = new THREE.MeshBasicMaterial({ toneMapped: false });
lavaMat.onBeforeCompile = s => {
  uniforms(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBank; varying float vBank; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = aBank; vW = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBank; varying vec3 vW;\n' + LIB)
    .replace('#include <color_fragment>', `{ vec3 p = vec3(vW.x, vW.z - uTime * .12, uTime * .05); float c = gf(p * 1.1 + gf(p * .7) * 1.6), v = smoothstep(.62, .3, c) * (1.05 - vBank * .35), g = gn(p * 9.);
      diffuseColor.rgb = mix(vec3(.035, .022, .02) * (.6 + g), vec3(1.1, .16, .015), smoothstep(.12, .5, v)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(2.4, 1.05, .22), smoothstep(.55, 1., v)); }`);
};
tuned(waterMat); tuned(lavaMat);
