// The controls of the clan wheel (turntable.js draws it): drag or flick, tap a clan, or use the arrows. The clan at the front is chosen.
import { CLANS } from './data.js';
import { IDS } from './turntable.js';

const STEP = 360 / IDS.length, RAD = Math.PI / 180;

export class Wheel {
  // near(id): another clan has come to the front. rest(id): the wheel has stopped there.
  constructor(el, view, near, rest) {
    this.el = el; this.view = view; this.near = near; this.rest = rest; this.turn = this.goal = this.speed = 0; this.id = IDS[0]; this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    const arrow = (d, name, path) => `<button class="step" data-step="${d}" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
    el.innerHTML = `<div role="radiogroup" aria-label="Choose your clan">${IDS.map(k => `<button role="radio" data-clan="${k}" aria-label="${CLANS[k].name}. ${CLANS[k].style}" style="--c:${CLANS[k].color}"><b>${CLANS[k].name}</b></button>`).join('')}</div><div class="plate">${arrow(-1, 'Previous clan', 'M15 4L7 12l8 8')}<p><b></b><span></span></p>${arrow(1, 'Next clan', 'M9 4l8 8-8 8')}</div>`;
    this.tags = [...el.querySelectorAll('[data-clan]')]; let hold = null, moved = false;
    el.addEventListener('click', e => { if (moved) { moved = false; return; } const b = e.target.closest('button'); if (!b) return; if (b.dataset.step) this.go(+b.dataset.step); else this.to(b.dataset.clan); });
    el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); this.go(d); this.tags[this.index(this.goal)].focus({ preventScroll: true }); });
    el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.step')) return; moved = false; hold = { id: e.pointerId, x: e.clientX, from: e.clientX, then: e.timeStamp, v: 0 }; });
    el.addEventListener('pointermove', e => {
      if (!hold || hold.id !== e.pointerId) return; if (!moved) { if (Math.abs(e.clientX - hold.from) < 7) return; moved = true; el.setPointerCapture(e.pointerId); this.speed = 0; this.held = true; hold.x = e.clientX; hold.then = e.timeStamp; return this.run(); }
      const d = (e.clientX - hold.x) / this.view.grip / RAD, t = Math.max(1, e.timeStamp - hold.then) / 1000; hold.x = e.clientX; hold.then = e.timeStamp; hold.v = hold.v * 0.6 + d / t * 0.4; this.turn += d; this.show(); // the front of the wheel stays under the finger
    });
    const drop = e => { if (!hold || hold.id !== e.pointerId) return; const v = e.timeStamp - hold.then > 90 || e.type === 'pointercancel' ? 0 : Math.max(-1200, Math.min(1200, hold.v)); hold = null; if (!moved) return; this.held = false; this.speed = v; this.goal = Math.round((this.turn + v * 0.22) / STEP) * STEP; if (this.calm.matches) { this.turn = this.goal; this.finish(); } setTimeout(() => { moved = false; }, 0); };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  }
  index(turn) { const n = IDS.length; return ((Math.round(-turn / STEP) % n) + n) % n; }
  go(d) { this.goal -= d * STEP; this.run(); }
  to(id) { this.goal += ((IDS.indexOf(id) * -STEP - this.goal) % 360 + 540) % 360 - 180; this.run(); } // the short way round
  set(id) { if (this.id !== id || this.busy) { this.turn = this.goal = IDS.indexOf(id) * -STEP; this.speed = 0; this.id = id; this.busy = this.held = false; } this.show(true); } // without turning
  settle() { if (!this.busy) return; this.held = false; this.turn = this.goal; this.speed = 0; this.finish(); } // stops at once, for whoever presses Start while it still turns
  finish() { this.busy = false; this.show(); this.rest(this.id); }
  run() {
    if (this.busy) return; if (this.calm.matches && !this.held) { this.turn = this.goal; return this.finish(); }
    this.busy = true; let then = performance.now(); const mine = this.job = {};
    const tick = now => { if (!this.busy || this.job !== mine) return; let dt = Math.min(0.05, Math.max(0, now - then) / 1000); then = now; if (!this.held) { for (; dt > 0; dt -= 0.008) { const h = Math.min(dt, 0.008); this.speed += ((this.goal - this.turn) * 60 - this.speed * 14) * h; this.turn += this.speed * h; } if (Math.abs(this.goal - this.turn) < 0.2 && Math.abs(this.speed) < 3) { this.turn = this.goal; return this.finish(); } this.show(); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  show(force) {
    const id = IDS[this.index(this.turn)], other = id !== this.id; this.view.turn(this.turn * RAD, id); this.place(); if (!other && !force) return; this.id = id;
    this.tags.forEach(b => { const on = b.dataset.clan === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); const [b, s] = this.el.querySelector('.plate p').children; b.textContent = CLANS[id].name; s.textContent = CLANS[id].style; if (other) this.near(id);
  }
  place() { const o = this.el.getBoundingClientRect(), at = this.view.standing(); if (at) this.tags.forEach((b, i) => { const { x, top, foot, w, near, back } = at[i]; b.classList.toggle('back', back); b.style.cssText = `--c:${CLANS[IDS[i]].color};left:${(x - o.left - w / 2).toFixed(1)}px;top:${(top - o.top).toFixed(1)}px;width:${w.toFixed(1)}px;height:${(foot - top + 24).toFixed(1)}px;z-index:${near}`; }); } // each tower on the wheel is a button, with the clan's name at its foot, or over its head at the back of the wheel
}
