// Realistic surfaces without image files: every material computes its own grain, bumps, wear, wetness and dust in the shader.
import * as THREE from 'three';

// Shared by all materials; sky.js changes these with the weather.
export const air = { uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uDust: { value: 0 }, uCloud: { value: 0 }, uFine: { value: 1 }, uNight: { value: 0 }, uDustCol: { value: new THREE.Color('#b0946c') } };

const LIB = `
uniform float uTime, uWet, uRain, uDust, uCloud, uFine, uNight; uniform vec3 uDustCol;
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * .55 + vn(p * 2.3 + 7.1) * .3 + vn(p * 5.1 + 3.7) * .15; }
// Tilts a normal by the slope of a height value.
vec3 bump(vec3 n, vec3 vp, float h, float k){ vec3 dx = dFdx(vp), dy = dFdy(vp), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a);
  vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n - k * g + n * 1e-9); }
float keep(float px, float freq){ return smoothstep(.55, .12, px * freq); } // fades detail smaller than a pixel
float pebble(vec2 p){ vec2 c = floor(p), f = fract(p) - .5; float r = h13(vec3(c, 5.)); vec2 o = vec2(h13(vec3(c, 1.)), h13(vec3(c, 2.))) - .5; f -= o * .5; f.x *= .75 + r * .6; return step(.76, r) * smoothstep(.1 + r * .16, r * .12, length(f)); }
float ripples(vec2 p){ float s = 0.; for (int i = 0; i < 2; i++) { vec2 q = p * (1.3 + float(i) * .7) + float(i) * 5.3, c = floor(q), f = fract(q) - .5; float r = h13(vec3(c, float(i))), t = fract(uTime * .9 + r * 7.);
  float d = length(f - vec2(r - .5, fract(r * 9.) - .5) * .4); s += sin((d - t * .5) * 42.) * smoothstep(.09, 0., abs(d - t * .5)) * (1. - t); } return s; }
`;
const uniforms = s => Object.assign(s.uniforms, air);

// Kinds of surface, stored per vertex.
export const KIND = { cloth: 0, metal: 1, stone: 2, wood: 3, skin: 4, leaf: 5, fur: 6, shell: 7, bone: 8, scale: 9 };

// Status looks for creeps. Same shader, different settings, so switching one is only a change of material.
const MODE = { none: 0, hit: 1, burn: 2, frost: 3, curse: 4, stun: 5, die: 6 };
function sculpted(o, rim, sway = 0, look = 'none', die = 0, edge = '#ff9a4a') {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = s => {
    uniforms(s); s.uniforms.uMode = { value: MODE[look] }; s.uniforms.uDie = { value: die }; s.uniforms.uEdge = { value: new THREE.Color(edge) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind; varying vec3 vObj; uniform float uTime, uRain;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind = kind; vObj = position;${sway ? `
        #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * .4 + instanceMatrix[3].z * .3, hh = max(position.y, 0.), g = ${sway.toFixed(3)} * (1. + uRain * 1.6) * hh * min(hh, 2.);
          transformed.x += (sin(uTime * 1.3 + ph) + sin(uTime * 3.1 + ph * 2.7) * .35) * g; transformed.z += cos(uTime * 1.1 + ph) * g * .6; }
        #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind; varying vec3 vObj; uniform float uMode, uDie; uniform vec3 uEdge;\n' + LIB)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { int k = int(vKind + .5); vec3 p = vObj; float px = length(fwidth(p)), hgt = 0., amt = 0., big = fbm(p * 2.2), fine = 0., soak = 1.;
          if (k == 5) normal = normalize(vNormal);
          if (k == 6) normal = normalize(mix(normal, normalize(vNormal), .85));
          if (uFine > .5) {
            if (k == 1) { fine = vn(p * vec3(9., 60., 9.)) * keep(px, 40.); hgt = vn(p * 14.); amt = .01; }
            else if (k == 2) { float c = fbm(p * 6.); fine = vn(p * 34.) * keep(px, 34.); hgt = c + fine * .15; amt = .05; }
            else if (k == 3) { fine = vn(p * vec3(26., 3.2, 26.)) * keep(px, 26.); hgt = fine + vn(p * vec3(9., 1.2, 9.)); amt = .022; }
            else if (k == 4) { fine = vn(p * 95.) * keep(px, 95.); vec3 q = p + .035 * vec3(vn(p * 17.), vn(p * 15. + 4.), vn(p * 16. + 8.)); float crease = 1. - abs(vn(q * vec3(31., 47., 31.)) * 2. - 1.); hgt = vn(p * 9.) * .5 + fine * .2 - crease * crease * .1 * keep(px, 40.); amt = .013; }
            else if (k == 6) { fine = vn(p * vec3(46., 40., 46.)) * keep(px, 40.); hgt = fine * .6 + vn(p * 11.) * .5; amt = .012; }
            else if (k == 7) { fine = vn(p * 60.) * keep(px, 60.); hgt = vn(p * 13.) * .6 + fine * .3; amt = .016; }
            else if (k == 9) { vec3 a = abs(cross(dFdx(p), dFdy(p))); vec2 q = (a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.yz : p.xy) * 13.; q = vec2(q.x + q.y, q.x - q.y); vec2 f = abs(fract(q) - .5); fine = smoothstep(.5, .36, max(f.x, f.y)) * keep(px, 15.); hgt = fine; amt = .007; }
            else if (k == 0) { fine = vn(p * 52.) * keep(px, 52.); hgt = vn(p * vec3(11., 2.5, 11.)) + fine * .15; amt = .03; }
            else { fine = vn(p * vec3(30., 6., 30.)) * keep(px, 30.); }
            if (amt > 0.) normal = bump(normal, -vViewPosition, hgt, amt * keep(px, 9.));
          }
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          float v = (big - .5);
          if (k == 1) { float worn = smoothstep(.46, .7, big), nick = smoothstep(.74, .8, vn(p * vec3(70., 9., 40.))) * keep(px, 50.) * .35; metalnessFactor = .5 - worn * .35; roughnessFactor = .42 + worn * .3 + fine * .14; diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.45, 1.28, 1.05), diffuseColor.rgb * vec3(.72, .5, .36), worn * .6) + nick * .12; soak = .15; }
          else if (k == 2) { diffuseColor.rgb *= .84 + v * .75 + fine * .22; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .74, .46), smoothstep(.52, .78, big) * .55 * clamp(up.y + .5, 0., 1.)); roughnessFactor = .93; }
          else if (k == 3) { diffuseColor.rgb *= .72 + fine * .42 + v * .4; roughnessFactor = .84; }
          else if (k == 4) { diffuseColor.rgb *= .93 + v * .3 + fine * .08; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, .84, .78), smoothstep(.45, .7, big) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.72, .78, .62), smoothstep(.55, .8, vn(p * 5.3 + 11.)) * .6); diffuseColor.rgb *= 1. - .35 * smoothstep(.72, .9, vn(p * 27. + 3.)) * keep(px, 27.); roughnessFactor = .62 - fine * .14 - big * .12; soak = .4; }
          else if (k == 5) { diffuseColor.rgb *= .8 + v * .7; roughnessFactor = .88; soak = .5; }
          else if (k == 6) { diffuseColor.rgb *= .84 + fine * .3 + v * .4; roughnessFactor = .92; }
          else if (k == 7) { diffuseColor.rgb *= .82 + fine * .2 + v * .5; roughnessFactor = .38 + fine * .2; soak = .2; }
          else if (k == 9) { diffuseColor.rgb *= .8 + fine * .26 + v * .4; roughnessFactor = .62; soak = .2; }
          else if (k == 8) { diffuseColor.rgb *= .78 + fine * .2 + v * .5; roughnessFactor = .55; soak = .4; }
          else { diffuseColor.rgb *= .84 + v * .45 + fine * .12; roughnessFactor = .93; }
          float top = clamp(up.y, 0., 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .38 * top * (.5 + big));
          diffuseColor.rgb *= 1. - uWet * .32 * soak; roughnessFactor = mix(roughnessFactor, .2, uWet * (.35 + .4 * top) * (k == 6 ? .5 : 1.));
        }`)
      .replace('#include <opaque_fragment>', `if (vKind > 3.5 && vKind < 4.5) { float thin = pow(max(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1e-4), 2.); outgoingLight += diffuseColor.rgb * vec3(.42, .13, .07) * (.25 + thin * .5) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .35 + .06); }
        if (vKind < 4.5 || vKind > 5.5) { float f = pow(max(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1e-4), 3.); outgoingLight += diffuseColor.rgb * reflectedLight.indirectDiffuse * f * ${rim.toFixed(2)} + vec3(.34, .46, .72) * f * uNight * (vKind > 1.5 && vKind < 3.5 ? .22 : .55); }
        if (uMode > .5) { int k = int(uMode + .5); float lum = dot(outgoingLight, vec3(.3, .55, .15)), fr = pow(max(1. - abs(dot(normal, normalize(vViewPosition))), 1e-4), 2.);
          if (k == 1) outgoingLight = outgoingLight * 1.25 + vec3(.1, .075, .05) + vec3(1., .72, .42) * fr * .85;
          else if (k == 2) { float n = vn(vObj * 7. + vec3(0., -uTime * 1.4, 0.)), c = 1. - smoothstep(0., .075, abs(n - .5)); outgoingLight = outgoingLight * .62 + vec3(2.1, .5, .06) * c + vec3(1., .3, .05) * fr * .8; }
          else if (k == 3) { float ice = smoothstep(.35, .65, vn(vObj * 5.) * .6 + clamp(inverseTransformDirection(normal, viewMatrix).y, 0., 1.) * .5); outgoingLight = mix(mix(outgoingLight, lum * vec3(.6, 1., 1.45) + vec3(.02, .06, .1), .7), vec3(.75, .92, 1.05) * (.45 + lum), ice * .7) + vec3(.2, .5, .8) * fr * .6; }
          else if (k == 4) { float v = smoothstep(.06, 0., abs(vn(vObj * 6. + uTime * .3) - .5)); outgoingLight = mix(outgoingLight, lum * vec3(.75, .45, 1.1), .55) + vec3(.85, .12, 1.25) * (fr * .9 + v * .7); }
          else if (k == 5) outgoingLight = mix(outgoingLight, vec3(lum) * vec3(1.2, 1.12, .7), .6) + vec3(1., .85, .35) * fr * (.4 + .3 * sin(uTime * 18.));
          else { float n = vn(vObj * 9.) * .6 + vn(vObj * 21.) * .4; if (n < uDie) discard; outgoingLight = mix(outgoingLight, vec3(.02), uDie * .7) + uEdge * 2.6 * smoothstep(uDie + .11, uDie, n); }
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `sculpt${rim}/${sway}`;
  return m;
}
export const solidMat = sculpted({}, 1.2);
export const plantMat = sculpted({}, 0.8, 0.012);
export const ghostMat = sculpted({ transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, 5);
const DIE = 10, set = make => ({ ...Object.fromEntries(['hit', 'burn', 'frost', 'curse', 'stun'].map(k => [k, make(k, 0)])), die: Object.fromEntries(['#ff9a4a', '#9cf5e0', '#c08cff'].map(c => [c, Array.from({ length: DIE }, (_, i) => make('die', 0.12 + i / DIE * 0.8, c))])) });
export const LOOKS = new Map([[solidMat, set((k, d, c) => sculpted({}, 1.2, 0, k, d, c))], [ghostMat, set((k, d, c) => sculpted({ transparent: true, opacity: 0.68, emissive: 0x2c4450, side: THREE.FrontSide }, 5, 0, k, d, c))]]);
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
glowMat.onBeforeCompile = s => { // hot in the middle, deeper colour towards the edge, so lamps and orbs look round
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp;').replace('#include <project_vertex>', '#include <project_vertex>\nvGn = normalMatrix * normal; vGp = -mvPosition.xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn, vGp;')
    .replace('#include <opaque_fragment>', `{ float f = abs(dot(normalize(vGn + vec3(1e-6)), normalize(vGp))); vec3 deep = outgoingLight * outgoingLight * .75; outgoingLight = mix(deep, outgoingLight * 1.2, smoothstep(.15, .95, f)); }\n#include <opaque_fragment>`);
};

// Ground and road share one shader: patchy soil, blades, puddles with rain rings, drifting cloud shadow.
function earth(o, road) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, ...o }); m.userData.soil = { value: new THREE.Color('#7a5a3a') };
  m.onBeforeCompile = s => {
    uniforms(s); s.uniforms.uSoil = m.userData.soil;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vRd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vRd = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vRd; uniform vec3 uSoil;\n' + LIB)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float px = length(fwidth(vW.xz)); vec3 p = vec3(vW.xz, 0.); float a = fbm(p * .33), b = fbm(p * 1.7 + 9.), grit = uFine > .5 ? vn(p * 22.) * keep(px, 22.) : .5;
          ${road ? `
          float e = abs(vRd.x - .5) * 2., rut = smoothstep(.14, 0., abs(e - .42)) * .8; diffuseColor.a *= smoothstep(.98, .8, e + (b - .5) * .75 + (vn(p * 6.) - .5) * .3 + (grit - .5) * .2);
          diffuseColor.rgb *= .5 + b * .52 + grit * .26; diffuseColor.rgb = mix(diffuseColor.rgb, uSoil * (.75 + grit * .5), clamp(smoothstep(.35, .75, a) * .55 + smoothstep(.55, .95, e) * .45, 0., 1.)); diffuseColor.rgb *= 1. - rut * .26; float stone = uFine > .5 ? (pebble(vW.xz * 4.) + pebble(vW.xz * 7.3 + 3.) * .7) * keep(px, 5.) : 0.; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, min(stone, 1.) * .6); float hgt = b * .8 + grit * .12 - rut * .5 + stone * .08, low = 1. - b + rut * .22;`
        : `
          float bare = smoothstep(.56, .72, a * .62 + b * .4); diffuseColor.rgb *= .66 + b * .5 + grit * .22; diffuseColor.rgb = mix(diffuseColor.rgb, uSoil * (.7 + b * .45 + grit * .2), bare * .85);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1.16, 1.06, .72), smoothstep(.4, .75, vn(p * .21 + 4.)) * .6); float hgt = b + grit * .1, low = 1. - a;`}
          normal = bump(normal, -vViewPosition, hgt, .11 * keep(px, 5.));
          float flatness = smoothstep(.985, .999, vNormal.y * .0 + inverseTransformDirection(normalize(vNormal), viewMatrix).y);
          float pool = smoothstep(${road ? '.56, .66' : '.6, .68'}, low) * smoothstep(.35, .9, uWet) * flatness;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol, uDust * .32); diffuseColor.rgb *= 1. - uWet * .36; roughnessFactor = mix(.97, .55, uWet * .7);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .45, pool); roughnessFactor = mix(roughnessFactor, .05, pool);
          vec3 still = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(mix(normal, still, pool * .96));
          if (uRain > .05 && uFine > .5) normal = bump(normal, -vViewPosition, ripples(vW.xz) * pool * uRain * keep(px, 9.), .02);
        }`)
      .replace('#include <opaque_fragment>', `outgoingLight *= 1. - uCloud * .42 * smoothstep(.46, .66, fbm(vec3(vW.xz * .035 + vec2(uTime * .012, uTime * .005), uTime * .006)));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'earth' + road;
  return m;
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
      { vec3 p = vec3(vW.x, vW.z - uTime * .9, uTime * .35); float w = fbm(p * vec3(1.5, .7, 1.)) + vn(p * vec3(5., 2.4, 2.)) * .22, foam = smoothstep(.8, 1.06, vBank + (vn(p * vec3(3., 1.6, 1.)) - .5) * .5);
        float streak = smoothstep(.72, .86, vn(vec3(vW.x * 3.2, (vW.z - uTime * 1.6) * .55, 2.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .3, .17), smoothstep(.45, 1., vBank) * .6 + uWet * .25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .82), foam * .6 + streak * .16);
        diffuseColor.a = mix(.95, .62, smoothstep(.6, 1.05, vBank)) + foam * .2; roughnessFactor = mix(.07, .6, foam);
        normal = bump(normal, -vViewPosition, w + (uRain > .05 ? ripples(vW.xz) * .35 * uRain * keep(length(fwidth(vW.xz)), 9.) : 0.), .13); }`);
};
export const lavaMat = new THREE.MeshBasicMaterial({ toneMapped: false });
lavaMat.onBeforeCompile = s => {
  uniforms(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBank; varying float vBank; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = aBank; vW = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBank; varying vec3 vW;\n' + LIB)
    .replace('#include <color_fragment>', `{ vec3 p = vec3(vW.x, vW.z - uTime * .12, uTime * .05); float c = fbm(p * 1.1 + fbm(p * .7) * 1.6), v = smoothstep(.62, .3, c) * (1.05 - vBank * .35), g = vn(p * 9.);
      diffuseColor.rgb = mix(vec3(.035, .022, .02) * (.6 + g), vec3(1.1, .16, .015), smoothstep(.12, .5, v)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(2.4, 1.05, .22), smoothstep(.55, 1., v)); }`);
};
