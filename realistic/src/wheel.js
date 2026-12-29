// The clan wheel: a cartwheel with a clan between each pair of spokes. Drag or flick it, tap a clan, use the arrows; the clan at the top is chosen.
import { CLANS } from './data.js';
import { towerIcon } from './icons.js';

const IDS = Object.keys(CLANS), STEP = 360 / IDS.length, FACE = { elf: 'moonbow', human: 'lancer', ogre: 'shaman', veil: 'banshee', mage: 'still', dwarf: 'smith' };
const at = (r, a) => `${(Math.sin(a * Math.PI / 180) * r).toFixed(2)} ${(-Math.cos(a * Math.PI / 180) * r).toFixed(2)}`;
const wedge = (r, q, a, b) => `M${at(r, a)}A${r} ${r} 0 0 1 ${at(r, b)}L${at(q, b)}A${q} ${q} 0 0 0 ${at(q, a)}Z`;
const round = (n, make) => Array.from({ length: n }, (_, i) => make(i * 360 / n)).join('');
const WOOD = `<svg class="wood" viewBox="-100 -100 200 200" aria-hidden="true"><defs><linearGradient id="oak" x1="0" x2="1"><stop stop-color="#4a3022"/><stop offset=".45" stop-color="#8a5f3e"/><stop offset="1" stop-color="#3b261b"/></linearGradient></defs>
<circle r="99" fill="#1b1718"/><circle r="97" fill="none" stroke="#6d6668" stroke-width="3"/><circle r="91" fill="#5e3f2b"/><circle r="91" fill="none" stroke="#2a1b14"/>${round(12, a => `<path d="M${at(95, a + 15)}L${at(86, a + 15)}" stroke="#2a1b14"/><circle r="1.5" transform="rotate(${a})" cy="-97" fill="#c9bfb8"/>`)}<circle r="85" fill="#1d1617"/>
${round(IDS.length, a => `<g transform="rotate(${a + STEP / 2})"><path d="M-4.2-87L4.2-87L5.6-42L-5.6-42Z" fill="url(#oak)" stroke="#20140f" stroke-width=".8"/><path d="M-5.4-80h10.8v4h-10.8z" fill="#544d4f"/><circle cy="-78" r="1.1" fill="#c9bfb8"/></g>`)}</svg>`;

export class Wheel {
  // near(id): another clan has come to the top. rest(id): the wheel has stopped there.
  constructor(el, near, rest) {
    this.el = el; this.near = near; this.rest = rest; this.turn = this.goal = this.speed = 0; this.id = IDS[0]; this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    el.innerHTML = `<div class="disc">${WOOD}<svg class="lit" viewBox="-100 -100 200 200" aria-hidden="true"><path d="${wedge(85, 45, -STEP / 2 + 3.6, STEP / 2 - 3.6)}"/></svg><div role="radiogroup" aria-label="Choose your clan">${IDS.map((k, i) => `<button role="radio" data-clan="${k}" aria-label="${CLANS[k].name}. ${CLANS[k].style}" style="--c:${CLANS[k].color};--a:${i * STEP}deg">${towerIcon(FACE[k])}<b>${CLANS[k].name}</b></button>`).join('')}</div><div class="hub"><b></b><span></span></div><i class="pin"></i></div><button class="step" data-step="-1" aria-label="Previous clan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12l8 8"/></svg></button><button class="step" data-step="1" aria-label="Next clan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8"/></svg></button>`;
    this.disc = el.firstElementChild; let hold = null, moved = false; const angle = e => { const b = this.disc.getBoundingClientRect(); return Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) * 180 / Math.PI; };
    el.addEventListener('click', e => { if (moved) { moved = false; return; } const b = e.target.closest('button'); if (!b) return; if (b.dataset.step) this.go(+b.dataset.step); else this.to(b.dataset.clan); });
    el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); this.go(d); const k = IDS[this.index(this.goal)]; el.querySelector(`[data-clan=${k}]`).focus({ preventScroll: true }); });
    el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.step')) return; moved = false; hold = { id: e.pointerId, last: angle(e), sum: 0, x: e.clientX, y: e.clientY, then: e.timeStamp, v: 0 }; });
    el.addEventListener('pointermove', e => {
      if (!hold || hold.id !== e.pointerId) return; if (!moved) { if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 7) return; moved = true; el.setPointerCapture(e.pointerId); this.speed = 0; this.held = true; hold.last = angle(e); return this.run(); }
      const now = angle(e), d = ((now - hold.last + 540) % 360) - 180, t = Math.max(1, e.timeStamp - hold.then) / 1000; hold.last = now; hold.then = e.timeStamp; hold.v = hold.v * 0.6 + d / t * 0.4; this.turn += d; this.show();
    });
    const drop = e => { if (!hold || hold.id !== e.pointerId) return; const v = e.timeStamp - hold.then > 90 || e.type === 'pointercancel' ? 0 : Math.max(-1500, Math.min(1500, hold.v)); hold = null; if (!moved) return; this.held = false; this.speed = v; this.goal = Math.round((this.turn + v * 0.22) / STEP) * STEP; this.run(); setTimeout(() => { moved = false; }, 0); };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  }
  index(turn) { const n = IDS.length; return ((Math.round(-turn / STEP) % n) + n) % n; }
  go(d) { this.goal -= d * STEP; this.run(); }
  to(id) { const d = ((IDS.indexOf(id) * -STEP - this.goal) % 360 + 540) % 360 - 180; this.goal += d; this.run(); } // the short way round
  set(id) { if (this.id === id && !this.busy) return this.show(true); this.turn = this.goal = IDS.indexOf(id) * -STEP; this.speed = 0; this.id = id; this.busy = false; this.show(true); } // without turning
  settle() { if (!this.busy) return; this.held = false; this.turn = this.goal; this.speed = 0; this.finish(); } // stops at once, for whoever presses Start while it still turns
  finish() { this.busy = false; this.show(); this.el.classList.remove('turning'); this.rest(this.id); }
  run() {
    if (this.busy) return; if (this.calm.matches && !this.held) { this.turn = this.goal; return this.finish(); }
    this.busy = true; this.el.classList.add('turning'); let then = performance.now();
    const tick = now => { if (!this.busy) return; let dt = Math.min(0.05, Math.max(0, now - then) / 1000); then = now; if (!this.held) { for (; dt > 0; dt -= 0.008) { const h = Math.min(dt, 0.008); this.speed += ((this.goal - this.turn) * 90 - this.speed * 17) * h; this.turn += this.speed * h; } if (Math.abs(this.goal - this.turn) < 0.25 && Math.abs(this.speed) < 4) { this.turn = this.goal; return this.finish(); } this.show(); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  show(force) {
    this.disc.style.setProperty('--turn', `${this.turn.toFixed(2)}deg`); const id = IDS[this.index(this.turn)]; if (id === this.id && !force) return; const other = id !== this.id; this.id = id;
    for (const b of this.el.querySelectorAll('[data-clan]')) { const on = b.dataset.clan === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } const [b, s] = this.el.querySelector('.hub').children; b.textContent = CLANS[id].name; s.textContent = CLANS[id].style; if (other) this.near(id);
  }
}
