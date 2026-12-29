// Turns pages left and right: swipe, tap the neighbour at the edge, the dots, or the arrow keys. What a page shows is up to the caller.
export class Pager {
  // near(id): another page has reached the middle. rest(id): it stopped there. move(at): the place between the pages, as a number. face(id): what a neighbour's button says.
  constructor(el, on) {
    this.el = el; this.on = on; this.ids = []; this.at = this.goal = this.speed = 0; this.grip = 300; this.calm = matchMedia('(prefers-reduced-motion: reduce)'); let hold = null, moved = false;
    el.addEventListener('click', e => {
      if (moved) { moved = false; return; } const b = e.target.closest('button'); if (b) return b.dataset.step ? this.go(+b.dataset.step) : this.to(b.dataset.page);
      const r = el.getBoundingClientRect(), k = (e.clientX - r.left) / r.width; if (k < 0.2) this.go(-1); else if (k > 0.8) this.go(1);
    });
    el.addEventListener('pointerdown', e => { if (e.button || this.ids.length < 2 || e.target.closest('button')) return; moved = false; hold = { id: e.pointerId, x: e.clientX, then: e.timeStamp, v: 0, from: Math.round(this.goal) }; });
    el.addEventListener('pointermove', e => {
      if (!hold || hold.id !== e.pointerId) return; if (!moved) { if (Math.abs(e.clientX - hold.x) < 7) return; moved = true; el.setPointerCapture(e.pointerId); this.held = true; hold.x = e.clientX; hold.then = e.timeStamp; return this.run(); }
      const d = (hold.x - e.clientX) / this.grip, t = Math.max(1, e.timeStamp - hold.then) / 1000; hold.x = e.clientX; hold.then = e.timeStamp; hold.v = hold.v * 0.6 + d / t * 0.4; this.at = Math.max(hold.from - 1, Math.min(hold.from + 1, this.at + d)); this.show();
    });
    const drop = e => { if (!hold || hold.id !== e.pointerId) return; const { from, then, v } = hold; hold = null; if (!moved) return; const flick = e.type === 'pointercancel' || e.timeStamp - then > 90 || Math.abs(v) < 0.7 ? 0 : Math.sign(v), gone = this.at - from; this.held = false; this.speed = flick ? v : 0; this.goal = from + (flick || (Math.abs(gone) > 0.35 ? Math.sign(gone) : 0)); if (this.calm.matches) this.settle(); setTimeout(() => { moved = false; }, 0); }; // one swipe, one page
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  }
  open(ids, id, name) { // a new set of pages
    this.ids = ids; this.name = name; this.busy = this.held = false; this.speed = 0; this.at = this.goal = Math.max(0, ids.indexOf(id)); this.id = id; this.el.classList.toggle('single', ids.length < 2);
    this.el.innerHTML = ids.length < 2 ? '' : `<button class="turn" data-step="-1"></button><button class="turn" data-step="1"></button><div class="dots" role="radiogroup" aria-label="${name}">${ids.map(k => `<button role="radio" data-page="${k}" aria-label="${this.on.face(k).name}" style="--c:${this.on.face(k).color || 'var(--clan)'}"><i></i></button>`).join('')}</div>`; this.mark();
  }
  index(at) { const n = this.ids.length; return ((Math.round(at) % n) + n) % n; }
  go(d) { if (this.ids.length < 2) return; this.goal += d; this.run(); }
  to(id) { const n = this.ids.length, d = this.ids.indexOf(id) - this.index(this.goal); this.goal += d > n / 2 ? d - n : d < -n / 2 ? d + n : d; this.run(); } // the short way round
  settle() { if (!this.busy) return; this.held = false; this.at = this.goal; this.speed = 0; this.show(); this.finish(); } // for whoever presses a button while a page still turns
  finish() { this.busy = false; this.at = this.goal = this.index(this.at); this.on.move(this.at); this.on.rest(this.id); }
  run() {
    if (this.busy) return; this.busy = true; if (this.calm.matches && !this.held) return this.settle(); let then = performance.now(); const mine = this.job = {};
    const tick = now => { if (!this.busy || this.job !== mine) return; let dt = Math.min(0.05, Math.max(0, now - then) / 1000); then = now; if (!this.held) { for (; dt > 0; dt -= 0.008) { const h = Math.min(dt, 0.008); this.speed += ((this.goal - this.at) * 110 - this.speed * 20) * h; this.at += this.speed * h; } if (Math.abs(this.goal - this.at) < 0.004 && Math.abs(this.speed) < 0.05) { this.at = this.goal; this.show(); return this.finish(); } this.show(); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  show() { const id = this.ids[this.index(this.at)], other = id !== this.id; this.id = id; if (other) { this.mark(); this.on.near(id); } this.on.move(this.at); }
  mark() {
    if (this.ids.length < 2) return; const i = this.ids.indexOf(this.id), n = this.ids.length;
    this.el.querySelectorAll('[data-page]').forEach((b, k) => { b.setAttribute('aria-checked', k === i); b.tabIndex = k === i ? 0 : -1; });
    for (const b of this.el.querySelectorAll('.turn')) { const d = +b.dataset.step, f = this.on.face(this.ids[(i + d + n) % n]); b.setAttribute('aria-label', `${d < 0 ? 'Previous' : 'Next'}: ${f.name}`); b.style.setProperty('--c', f.color || 'var(--bone)'); b.innerHTML = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M15 4L7 12l8 8' : 'M9 4l8 8-8 8'}"/></svg><span>${f.art || ''}<b>${f.name}</b></span>`; }
  }
}
