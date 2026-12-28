// What the player owns: coins, cards, quests, best runs. Kept in this browser at once, and in the player's private store on Claude when there is one, so it follows them to other devices.
import { clean, fresh, turnPage } from './cards.js';

const KEY = 'cinderroad-real-profile-1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export class Profile {
  constructor(changed = () => {}) { const r = read(); this.p = r ? clean(r.p) : fresh(); this.uid = r?.uid || null; this.doc = null; this.busy = false; this.dirty = false; this.changed = () => {}; this.tick(); this.changed = changed; } // nothing to show yet while the page is still being set up
  // n counts the changes: of two copies, the one with more of them is the later one.
  save() { this.p.n++; this.keep(); this.changed(); this.send(); }
  keep() { try { localStorage.setItem(KEY, JSON.stringify({ uid: this.uid, p: this.p })); } catch { /* private mode */ } }
  tick() { if (turnPage(this.p)) { this.keep(); this.changed(); } }
  async link(db, uid) { // reads the stored copy first; nothing is written before that has worked
    if (this.uid && this.uid !== uid) this.p = fresh(); // someone else used this browser
    const doc = db.doc(`data/users/${uid}/profile`); let snap; for (let i = 0; i < 4; i++) { snap = await doc.get().catch(() => null); if (snap && (snap.exists || !snap.metadata?.fromCache)) break; snap = null; await new Promise(ok => setTimeout(ok, 4000 * (i + 1))); }
    if (!snap) return false; this.uid = uid; const far = snap.exists ? clean(snap.data()) : null; if (far && far.n >= this.p.n) this.p = far; this.doc = doc; turnPage(this.p); this.keep(); this.changed(); if (!far || far.n < this.p.n) this.send(); return true;
  }
  send() { if (!this.doc) return; this.dirty = true; clearTimeout(this.wait); this.wait = setTimeout(() => this.write(), 1500); }
  async write() { if (this.busy || !this.dirty) return; this.busy = true; this.dirty = false; try { await this.doc.set(JSON.parse(JSON.stringify(this.p))); this.failed = false; } catch { this.failed = true; } this.busy = false; if (this.dirty) this.write(); }
}
