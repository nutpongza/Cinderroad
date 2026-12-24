// Real anatomy: heads, hands, arms, legs and trunks made from MakeHuman's human body (CC0) by tools/bodies.mjs. The models dress them and give them their colours.
import * as THREE from 'three';
import { Clay } from './sculpt.js';

let data = null, list = null; const made = new Map();
function open() { const s = atob(document.getElementById('bodies').textContent.trim()), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const start = new DataView(u.buffer).getUint32(0, true); list = Object.fromEntries(JSON.parse(new TextDecoder().decode(u.subarray(4, start)).trim()).map(p => [p.name, p])); data = [u.buffer, start]; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// name: which piece. far: 0 up close, 1 usual height, 2 plainest. Points carry their shading in "paint", heads also a place in the photograph (uv).
function raw(name, far) {
  if (!list) open(); const key = name + far; if (made.has(key)) return made.get(key);
  const [buf, start] = data, p = list[name], L = p.lod[far], A = (T, i, n) => new T(buf, start + L.at[i], n), P = A(Uint16Array, 0, L.n * 3), pos = new Float32Array(L.n * 3), nor = new Float32Array(L.n * 3), N = A(Int8Array, 1, L.n * 3), C = A(Uint8Array, 2, L.n * 3), col = new Float32Array(L.n * 3), uv = new Uint16Array(L.n * 2), T = p.uv ? A(Uint16Array, 3, L.n * 2) : null;
  for (let i = 0; i < pos.length; i++) { const a = i % 3; pos[i] = p.lo[a] + (p.hi[a] - p.lo[a]) * P[i] / 65535; nor[i] = N[i] / 127; col[i] = (C[i] / 255) ** 2 * 2; }
  if (T) for (let i = 0; i < L.n; i++) { if (!name.startsWith('head')) { uv[i * 2] = T[i * 2]; uv[i * 2 + 1] = 65535 - T[i * 2 + 1]; } else { uv[i * 2] = clamp((T[i * 2] / 65535 - 0.63) / 0.37, 0.002, 0.998) * 65535; uv[i * 2 + 1] = clamp(Math.abs(1 - T[i * 2 + 1] / 65535 - 0.5172) / 0.37, 0.002, 0.998) * 65535; } } // the photograph holds half a face
  const r = { hold: L.at[5] >= 0 ? A(Uint8Array, 5, L.n * 4).slice() : null, whole: !T || !name.startsWith('head'), pos, nor, col, uv, ix: A(Uint16Array, 4, L.i) }; if (L.at[6] >= 0) r.hold.tail = A(Uint8Array, 6, L.n); made.set(key, r); return r;
}
export const joints = name => { if (!list) open(); return list[name].joints; };
// skin: colour. o.flip: the other side of the body. o.at(x, y, z): moves a point. o.tone(x, y, z, c): changes its colour.
export function flesh(name, far, skin, o = {}) {
  const r = raw(name, far), n = r.pos.length / 3, c = new THREE.Color(skin), pos = r.pos.slice(), nor = r.nor.slice(), col = new Float32Array(n * 3), ix = r.ix.slice(), t = [0, 0, 0];
  for (let i = 0; i < n; i++) { const j = i * 3; if (o.flip) { pos[j] = -pos[j]; nor[j] = -nor[j]; } t[0] = c.r * r.col[j]; t[1] = c.g * r.col[j + 1]; t[2] = c.b * r.col[j + 2]; const h = r.hold ? r.hold.subarray(i * 4, i * 4 + 4) : null; o.tone?.(pos[j], pos[j + 1], pos[j + 2], t, h); col.set(t, j); if (o.at) { const q = o.at(pos[j], pos[j + 1], pos[j + 2], h); pos[j] = q[0]; pos[j + 1] = q[1]; pos[j + 2] = q[2]; } }
  if (o.flip) for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('paint', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(r.uv.slice(), 2, true)); g.setIndex(new THREE.BufferAttribute(o.keep && r.hold ? cutBy(ix, r.hold, o.keep) : ix, 1)); g.userData.hold = r.hold; return g;
}
const cutBy = (ix, hold, keep) => { const out = []; for (let i = 0; i < ix.length; i += 3) if (keep(hold, ix[i] * 4) && keep(hold, ix[i + 1] * 4) && keep(hold, ix[i + 2] * 4)) out.push(ix[i], ix[i + 1], ix[i + 2]); return new ix.constructor(out); };
// A finished shape that straps and hairs can be laid on, like clay.
export class Cast {
  constructor(geo, keep, [x, y, z] = [0, 0, 0]) { const P = geo.attributes.position.array, N = geo.attributes.normal.array, p = [], m = []; for (let i = 0; i < P.length; i += 3) if (!keep || keep(geo.userData.hold, i / 3 * 4)) { p.push(P[i] - x, P[i + 1] - y, P[i + 2] - z); m.push(N[i], N[i + 1], N[i + 2]); } this.p = new Float32Array(p); this.m = new Float32Array(m); }
  at(x, y, z) { const { p, m } = this; let b = 1e9, k = 0; for (let i = 0; i < p.length; i += 3) { const a = p[i] - x, c = p[i + 1] - y, e = p[i + 2] - z, d = a * a + c * c + e * e; if (d < b) { b = d; k = i; } } const d = (x - p[k]) * m[k] + (y - p[k + 1]) * m[k + 1] + (z - p[k + 2]) * m[k + 2]; return b > 0.01 ? Math.sign(d) * Math.sqrt(b) * 0.9 : d; }
}
Cast.prototype.strap = Clay.prototype.strap;
