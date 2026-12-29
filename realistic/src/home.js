// The scene behind the home screen: a real battle, fought by the game itself, filmed from a handful of moving cameras.
import { Game, lucky } from './sim.js';
import { CLANS, TOWERS } from './data.js';
import { spend } from './arena.js';

// Which battles are shown. wave: where it starts (it decides who comes and what the weather is). Two special towers stand among the clan's own.
export const SCENES = [
  { clan: 'dwarf', map: 'pass', wave: 13, with: ['dragon', 'titan'] }, { clan: 'elf', map: 'bridges', wave: 7, with: ['sunbow', 'dragon'] }, { clan: 'human', map: 'vale', wave: 13, with: ['meteor', 'dragon'] },
  { clan: 'veil', map: 'twin', wave: 21, with: ['tempest', 'meteor'] }, { clan: 'ogre', map: 'pass', wave: 7, with: ['titan', 'meteor'] }, { clan: 'mage', map: 'bridges', wave: 21, with: ['tempest', 'dragon'] },
];
const STEP = 1 / 60, SHOT = 11, CUT = 0.45, LAPS = 5; // seconds a camera stays, seconds of fading at each end, waves before the show starts over
const ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;

export class Show {
  constructor(view, veil) { this.view = view; this.veil = veil; this.at = Math.floor(Math.random() * SCENES.length); this.game = null; }
  open() { // the next battle of the list
    const s = this.scene = SCENES[this.at++ % SCENES.length], v = this.view, own = CLANS[s.clan].towers; this.luck = 7; this.R = lucky(this);
    v.setWorld(s.clan, s.map); v.reset(null); v.controls.enabled = false; v.barBack.visible = v.barFill.visible = false;
    const g = this.game = new Game(s.clan, { map: s.map, mode: 'arcade', seed: this.at * 97, deck: [...own.slice(0, 4), ...s.with] }); g.demo = true; g.wave = s.wave; g.lives = 1e6; v.sky.set(g.weather, true);
    Object.assign(this, { t: 0, acc: 0, rest: 1.5, think: 0.3, shot: -1, left: 0, held: false }); this.next(); this.aim(0); return s;
  }
  close() { if (!this.game) return; this.game = null; const v = this.view; v.barBack.visible = v.barFill.visible = true; v.reset(null); this.veil.style.opacity = 0; }
  update(dt) {
    const g = this.game, v = this.view; if (this.held) return 0; this.t += dt; if (v.calm && this.t > 9) this.held = true; // with reduced motion the scene comes to rest as a picture
    if ((this.think -= dt) <= 0) { const few = g.towers.length < 10; this.think = few ? 0.55 : 4; g.coins = few ? 260 : 700; const deck = g.deck; const one = deck[[0, 4, 1, 5, 2, 3][g.towers.length % 6]]; if (few && !g.atLimit(one)) g.deck = [one]; spend(g, this.R); g.deck = deck; // one of each kind first, so that the picture is varied
    if (!few && g.creeps.length > 7 && g.powerCd <= 0) g.usePower(); }
    if (g.phase === 'build' && (this.rest -= dt) <= 0) { if (g.wave >= this.scene.wave + LAPS) g.wave = this.scene.wave; g.startWave(); this.rest = 2; }
    this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= STEP) { this.acc -= STEP; g.update(STEP); } for (const e of g.events) v.handle(e); g.events.length = 0; g.lives = 1e6; v.shake = 0;
    if ((this.left -= dt) <= 0) this.next(); this.aim(dt); return dt;
  }
  /* ---------- the cameras ---------- */
  next() { const a = document.querySelector('#home header')?.getBoundingClientRect(), b = document.querySelector('#modes')?.getBoundingClientRect(); this.mid = b?.height ? 1 - (a.bottom * (innerWidth < innerHeight ? 1 : 0.35) + b.top) / innerHeight : 0.16; // the middle of what the menu leaves free, as a share of half the screen
    this.shot = (this.shot + 1) % 5; this.left = SHOT; this.eye = null; this.hero = null; this.turn = this.R() < 0.5 ? -1 : 1; if (this.shot % 2) { const list = this.game.towers.filter(t => t !== this.last).sort((a, b) => (TOWERS[b.type].special ? 1 : 0) - (TOWERS[a.type].special ? 1 : 0) || b.spent - a.spent); this.hero = this.last = list[Math.floor(this.R() * Math.min(4, list.length))]; if (!this.hero) this.shot = 0; } }
  aim(dt) {
    const v = this.view, c = v.camera, g = this.game, k = 1 - this.left / SHOT, q = v.calm ? 0.5 : k, far = Math.min(1.75, Math.max(1, 1.25 / c.aspect)), road = g.map.paths[0].pts; let x = 0, y = 0, z = 0, d = 30, up = 0.5, a = 0;
    if (this.hero) { const t = this.hero; [x, y, z] = [t.x, 1.5, t.z]; d = mix(11.5, 8.5, ease(q)); up = 0.4; a = this.turn * mix(-0.55, 0.35, q); } // round one tower at work
    else if (this.shot === 2) { // walking ahead of the creeps
      if (!this.prey || this.prey.dead || !g.creeps.includes(this.prey)) this.prey = g.creeps.filter(c => !c.b.air).sort((a, b) => b.b.size - a.b.size || b.d - a.d)[0]; const p = this.prey; [x, y, z] = p ? [p.x, 1, p.z] : [road[1][0], 1, road[1][1]]; d = 13; up = 0.42; a = this.turn * 0.35;
    } else if (this.shot === 4) { const i = this.turn > 0 ? 0 : road.length - 1; [x, z] = road[i]; x *= 0.8; y = 2; d = mix(23, 16, ease(q)); up = 0.36; a = (i ? -1 : 1) * mix(0.5, 0.25, q); } // the cave, or the gate
    else { x = mix(-7, 7, ease(q)) * this.turn; z = 1; d = mix(33, 27, q); up = 0.58; a = mix(-0.3, 0.3, q) * this.turn; } // over the whole field
    if (!this.eye) this.eye = [x, y, z]; else { const e = this.eye, s = 1 - Math.exp(-dt * 2.2); e[0] += (x - e[0]) * s; e[1] += (y - e[1]) * s; e[2] += (z - e[2]) * s; } d *= far;
    const [ex, ey, ez] = this.eye, low = Math.tan(c.fov * Math.PI / 360) * d * this.mid / Math.cos(up), r = Math.cos(up) * d; // the menu covers the lower part, so the action is kept above the middle
    v.controls.target.set(ex, ey - low, ez); c.position.set(ex + Math.sin(a) * r, ey + Math.sin(up) * d, ez + Math.cos(a) * r); c.lookAt(v.controls.target);
    this.veil.style.opacity = v.calm ? 0 : Math.max(0, 1 - Math.min(this.left, SHOT - this.left) / CUT).toFixed(2);
  }
}
