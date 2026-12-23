// Surfaces without image files. Units and scenery are drawn like anime cels: flat colour, one hard shadow edge, small sharp highlights and
// a dark outline. Ground, road and water keep a painted grain, like the background of a film.
import * as THREE from 'three';

// Shared by all materials; sky.js changes these with the weather.
export const air = { uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uDust: { value: 0 }, uCloud: { value: 0 }, uNoise: { value: null }, uNight: { value: 0 }, uDustCol: { value: new THREE.Color('#b0946c') } };

const NOISE = `float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * .55 + vn(p * 2.3 + 7.1) * .3 + vn(p * 5.1 + 3.7) * .15; }
`;
const LIB = `
uniform float uTime, uWet, uRain, uDust, uCloud, uNight; uniform sampler2D uNoise; uniform vec3 uDustCol;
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
// Tiling cloud (red) and single noise (green), 16 cells wide.
function noisePicture(n = 512) {
  const lattice = (cells, seed) => { const v = new Float32Array(cells * cells); for (let i = 0; i < v.length; i++) { const q = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; v[i] = q - Math.floor(q); } return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells, r = j * cells, q = j1 * cells; return (v[r + i] * (1 - u) + v[r + i1] * u) * (1 - w) + (v[q + i] * (1 - u) + v[q + i1] * u) * w; }; };
  const a = lattice(16, 1), b = lattice(36, 2), c = lattice(80, 3), px = new Uint8Array(n * n * 4);
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const u = x / n, w = y / n, g = a(u * 16, w * 16); px[o] = (g * 0.55 + b(u * 36, w * 36) * 0.3 + c(u * 80, w * 80) * 0.15) * 255; px[o + 1] = g * 255; px[o + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
air.uNoise.value = noisePicture();
const uniforms = s => Object.assign(s.uniforms, air);

// Materials that have a detailed and a light version of their shader.
const both = []; let detailed = true;
const tuned = m => { (m.defines ??= {}).FINE = ''; both.push(m); return m; };
export function setFine(on) { if (on === detailed) return; detailed = on; for (const m of both) { if (on) m.defines.FINE = ''; else delete m.defines.FINE; m.needsUpdate = true; } }
// Kinds of surface, stored per vertex.
export const KIND = { cloth: 0, metal: 1, stone: 2, wood: 3, skin: 4, leaf: 5, fur: 6, shell: 7, bone: 8, scale: 9, eye: 10, hair: 11, ink: 12 }; // eye: flat colour, no shading. ink: the outline

// Status looks for creeps. Same shader, different settings, so switching one is only a change of material.
export const MODE = { none: 0, hit: 1, burn: 2, frost: 3, curse: 4, stun: 5, die: 6 };
// crowd: drawn in batches by crowd.js, which sends each copy's look as [mode, how far gone, edge colour]. dying: may dissolve. Only that one may drop pixels, because phones draw everything else much faster without it.
function sculpted(o, rim, sway = 0, crowd = false, dying = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = s => {
    uniforms(s); if (crowd) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color; vLook = instanceColor;\n#endif').replace('#include <common>', '#include <common>\nvarying vec3 vLook;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind, vBig; varying vec3 vObj; uniform float uTime, uRain;\n' + NOISE)
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (kind > 11.5) { float far = length(mvPosition.xyz); mvPosition.xy += normalize(transformedNormal).xy * clamp(far * .00125, .007, .042); mvPosition.xyz *= 1. + .16 / far; gl_Position = projectionMatrix * mvPosition; } // the outline: a slightly larger copy that stands just behind`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind = kind; vObj = position; vBig = fbm(position * 2.2);${sway ? `
        #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * .4 + instanceMatrix[3].z * .3, hh = max(position.y, 0.), g = ${sway.toFixed(3)} * (1. + uRain * 1.6) * hh * min(hh, 2.);
          transformed.x += (sin(uTime * 1.3 + ph) + sin(uTime * 3.1 + ph * 2.7) * .35) * g; transformed.z += cos(uTime * 1.1 + ph) * g * .6; }
        #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind, vBig; varying vec3 vObj;' + (crowd ? 'varying vec3 vLook;' : '') + '\n' + LIB)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { int k = int(vKind + .5); vec3 up = inverseTransformDirection(normal, viewMatrix); float top = clamp(up.y, 0., 1.);
          if (k == 2 || k == 3 || k == 5) diffuseColor.rgb *= .88 + .2 * smoothstep(.44, .56, vBig); // stone, wood and leaves get broad brush marks
          if (k < 10 || k == 11) { float g = dot(diffuseColor.rgb, vec3(.3, .55, .15)); diffuseColor.rgb = max(mix(vec3(g), diffuseColor.rgb, 1.1), 0.) * 1.2;
            diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .3 * top); diffuseColor.rgb *= 1. - uWet * .16; }
          metalnessFactor = 0.; roughnessFactor = 1.; }`)
      .replace('#include <opaque_fragment>', `int kd = int(vKind + .5); vec3 V = normalize(vViewPosition);
        if (kd == 12) outgoingLight = vColor.rgb * (.4 + .6 * (1. - uNight));
        else if (kd == 10) outgoingLight = vColor.rgb * mix(.82, .6, uNight);
        #if NUM_DIR_LIGHTS > 0
        else { vec3 sun = directionalLights[0].color, L = directionalLights[0].direction; const vec3 W = vec3(.3, .55, .15);
          float s = dot(reflectedLight.directDiffuse, W) / max(dot(diffuseColor.rgb * sun, W) * RECIPROCAL_PI, 1e-4), band = smoothstep(.2, .27, s) * (kd == 4 ? .55 : 1.) + (kd == 4 ? .45 : 0.), hot = dot(normal, normalize(V + L)), rimd = 1. - clamp(dot(normal, V), 0., 1.);
          vec3 key = diffuseColor.rgb * sun * RECIPROCAL_PI;
          outgoingLight = totalEmissiveRadiance + reflectedLight.indirectDiffuse * mix(vec3(1.3, 1.24, 1.6), vec3(1.15), band) * (1. + .5 * uWet + .35 * uNight) + key * (band * .74 + .1);
          if (kd == 1) outgoingLight += (key * .9 + .04) * band * (smoothstep(.9, .92, hot) + .5 * smoothstep(.08, .0, abs(hot - .8)));
          else if (kd == 11) outgoingLight += (key * .55 + .03) * band * smoothstep(.06, .03, abs(hot - .87));
          else if (kd == 7 || kd == 9) outgoingLight += key * .7 * band * smoothstep(.95, .965, hot);
          outgoingLight += (diffuseColor.rgb * .6 + .1) * (reflectedLight.indirectDiffuse * ${rim > 2 ? '3.' : '.9'} + vec3(.16, .2, .34) * uNight) * smoothstep(${rim > 2 ? '.45, .6' : '.66, .72'}, rimd) * step(kd == 5 ? 1. : 0., .5);
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); outgoingLight *= min(1., .98 / max(peak, .01)); } // white stays white instead of glowing
        #endif
${crowd ? `        if (vLook.x > .5 && kd == 12) { int k = int(vLook.x + .5); if (k < 6) outgoingLight = k == 1 ? vec3(1.6, 1.3, .9) : k == 2 ? (vLook.y < .5 ? vec3(1.8, .42, .05) : vLook.y < 1.5 ? vec3(1.7, 1.35, .85) : vec3(1., .25, 1.7)) : k == 3 ? vec3(.2, .7, 1.3) : k == 4 ? (vLook.y < .5 ? vec3(.75, .12, 1.2) : vec3(.12, .95, .32)) : vec3(1.5, 1.15, .2); }
        if (vLook.x > .5 && (kd != 12 || vLook.x > 5.5)) { int k = int(vLook.x + .5); float lum = dot(outgoingLight, vec3(.3, .55, .15)), fr = pow(max(1. - abs(dot(normal, normalize(vViewPosition))), 1e-4), 2.);
          if (k == 1) outgoingLight = outgoingLight * 1.25 + vec3(.1, .075, .05) + vec3(1., .72, .42) * fr * .85;
          else if (k == 2) { float n = vn(vObj * 7. + vec3(0., -uTime * 1.4, 0.)), c = 1. - smoothstep(0., .075, abs(n - .5)); vec3 hot = vLook.y < .5 ? vec3(2.1, .5, .06) : vLook.y < 1.5 ? vec3(1.9, 1.5, .95) : vec3(1.1, .28, 2.); outgoingLight = outgoingLight * .62 + hot * (c + fr * .42); } // fire, holy fire, hellfire
          else if (k == 3) { float ice = smoothstep(.35, .65, vn(vObj * 5.) * .6 + clamp(inverseTransformDirection(normal, viewMatrix).y, 0., 1.) * .5); outgoingLight = mix(mix(outgoingLight, lum * vec3(.6, 1., 1.45) + vec3(.02, .06, .1), .7), vec3(.75, .92, 1.05) * (.45 + lum), ice * .7) + vec3(.2, .5, .8) * fr * .6; }
          else if (k == 4) { float v = smoothstep(.06, 0., abs(vn(vObj * 6. + uTime * .3) - .5)); bool green = vLook.y > .5; outgoingLight = mix(outgoingLight, lum * (green ? vec3(.5, 1., .6) : vec3(.75, .45, 1.1)), .55) + (green ? vec3(.12, .8, .3) : vec3(.85, .12, 1.25)) * (fr * .9 + v * .7); } // curse or poison
          else if (k == 5) outgoingLight = mix(outgoingLight, vec3(lum) * vec3(1.2, 1.12, .7), .6) + vec3(1., .85, .35) * fr * (.4 + .3 * sin(uTime * 18.));
          ${dying ? 'if (k == 6)' : 'if (false)'} { float n = vn(vObj * 9.) * .6 + vn(vObj * 21.) * .4; ${dying ? 'if (n < vLook.y) discard;' : ''} vec3 rim = vLook.z < .5 ? vec3(1., .32, .07) : vLook.z < 1.5 ? vec3(.33, .91, .75) : vec3(.53, .26, 1.); outgoingLight = mix(outgoingLight, vec3(.02), vLook.y * .7) + rim * 2.6 * smoothstep(vLook.y + .11, vLook.y, n); }
        }
` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `sculpt${rim}/${sway}/${crowd}/${dying}`;
  return tuned(m);
}
export const solidMat = sculpted({}, 1.2);
export const plantMat = sculpted({}, 0.8, 0.012);
export const ghostMat = sculpted({ transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, 5);
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
glowMat.onBeforeCompile = s => { // hot in the middle, deeper colour towards the edge, so lamps and orbs look round
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp;').replace('#include <project_vertex>', '#include <project_vertex>\nvGn = normalMatrix * normal; vGp = -mvPosition.xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp;')
    .replace('#include <opaque_fragment>', `{ float f = abs(dot(normalize(vGn + vec3(1e-6)), normalize(vGp))); vec3 deep = outgoingLight * outgoingLight * .75; outgoingLight = mix(deep, outgoingLight * 1.2, smoothstep(.15, .95, f)); }\n#include <opaque_fragment>`);
};

// The batch versions of the three materials units are made of.
const spirit = { transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, glowing = glowMat.clone(); glowing.onBeforeCompile = s => { glowMat.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color;\n#endif'); }; glowing.customProgramCacheKey = () => 'glow-crowd';
const CROWD = new Map([[solidMat, { alive: sculpted({}, 1.2, 0, true), dying: sculpted({}, 1.2, 0, true, true) }], [ghostMat, { alive: sculpted(spirit, 5, 0, true), dying: sculpted(spirit, 5, 0, true, true) }], [glowMat, { alive: glowing, dying: glowing }]]);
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
        { float px = length(fwidth(vW.xz)); vec3 p = vec3(vW.xz, 0.); float a = gf(p * .33), b = gf(p * 1.7 + 9.), grit = GRIT;
          ${road ? `
          float e = abs(vRd.x - .5) * 2., rut = smoothstep(.14, 0., abs(e - .42)) * .8; diffuseColor.a *= smoothstep(.98, .8, e + (b - .5) * .75 + (gn(p * 6.) - .5) * .3 + (grit - .5) * .2);
          diffuseColor.rgb *= .5 + b * .52 + grit * .26; diffuseColor.rgb = mix(diffuseColor.rgb, uSoil * (.75 + grit * .5), clamp(smoothstep(.35, .75, a) * .55 + smoothstep(.55, .95, e) * .45, 0., 1.)); diffuseColor.rgb *= 1. - rut * .26; float stone = PEBBLES ? (pebble(vW.xz * 4.) + pebble(vW.xz * 7.3 + 3.) * .7) * keep(px, 5.) : 0.; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, min(stone, 1.) * .6); float hgt = b * .8 + grit * .12 - rut * .5 + stone * .08, low = 1. - b + rut * .22;`
        : `
          float bare = smoothstep(.56, .72, a * .62 + b * .4); diffuseColor.rgb *= .66 + b * .5 + grit * .22; diffuseColor.rgb = mix(diffuseColor.rgb, uSoil * (.7 + b * .45 + grit * .2), bare * .85);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1.16, 1.06, .72), smoothstep(.4, .75, gn(p * .21 + 4.)) * .6); float hgt = b + grit * .1, low = 1. - a;`}
          normal = bump(normal, -vViewPosition, hgt, .11 * keep(px, 5.));
          float flatness = smoothstep(.985, .999, vNormal.y * .0 + inverseTransformDirection(normalize(vNormal), viewMatrix).y);
          float pool = smoothstep(${road ? '.56, .66' : '.6, .68'}, low) * smoothstep(.35, .9, uWet) * flatness;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .32); diffuseColor.rgb *= 1. - uWet * .36; roughnessFactor = mix(.97, .55, uWet * .7);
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
      { vec3 p = vec3(vW.x, vW.z - uTime * .9, uTime * .35); float w = gf(p * vec3(1.5, .7, 1.)) + gn(p * vec3(5., 2.4, 2.)) * .22, foam = smoothstep(.8, 1.06, vBank + (gn(p * vec3(3., 1.6, 1.)) - .5) * .5);
        float streak = smoothstep(.72, .86, gn(vec3(vW.x * 3.2, (vW.z - uTime * 1.6) * .55, 2.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .3, .17), smoothstep(.45, 1., vBank) * .6 + uWet * .25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .82), foam * .6 + streak * .16);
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
