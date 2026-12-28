// Everything that needs Claude: who is playing, the shared ranking, and finding and following a live rival. Without it (a saved copy, a viewer who is not signed in) the game goes on alone.
import { CLANS, MAPS } from './data.js';
import { ARENA, PACKS, CARD, scoreLine, readLine } from './cards.js';
import { hash } from './sim.js';

const wait = ms => new Promise(ok => setTimeout(ok, ms)), num = (v, lo, hi, or) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const use = async name => { try { return (await window.claude?.use(name)) || null; } catch { return null; } };

export class Net {
  constructor() { this.state = window.claude?.use ? 'opening' : 'alone'; this.db = this.user = this.room = null; this.uid = null; this.names = {}; this.lastLine = ''; }
  async open(profile, changed) {
    if (this.state === 'alone') return; this.changed = changed;
    use('room').then(r => { this.room = r; changed(); }); // each arrives in its own time
    const [db, user] = await Promise.all([use('db'), use('user')]); this.db = db; this.user = user; this.uid = user && await user.id?.().catch(() => null) || null; this.state = db && this.uid ? 'online' : 'alone'; changed(); if (this.state !== 'online') return;
    this.mayWrite = await Promise.resolve(user.can?.('data.write')).catch(() => null); this.linked = await profile.link(db, this.uid); changed(); if (this.linked) this.post(profile.p);
  }
  // The player's line in the ranking. Written only when it changed, one write at a time.
  async post(p) {
    if (!this.linked || this.mayWrite === false) return; this.line = scoreLine(p); if (this.posting) return; this.posting = true;
    for (let text; (text = JSON.stringify(this.line)) !== this.lastLine && Object.keys(this.line).length > 1;) { try { await this.db.doc('scores/' + this.uid).set(this.line); this.lastLine = text; this.refused = false; } catch (e) { this.refused = true; break; } } this.posting = false;
  }
  // Follows one board. done(rows | null, failed) is called again whenever somebody moves up; returns what stops it.
  board(key, done) {
    if (this.state !== 'online') { done(null, this.state === 'opening' ? 'opening' : 'alone'); return () => {}; }
    let off = () => {}, dead = false; const late = setTimeout(() => done(null, 'late'), 10000), stop = () => { dead = true; clearTimeout(late); off(); };
    off = this.db.collection('scores').orderBy(key, 'desc').limit(50).onSnapshot(async snap => {
      if (dead) return; clearTimeout(late); const rows = snap.docs.map(d => ({ id: d.id, ...readLine(d.data(), key) })).filter(r => r.score); done(this.named(rows), null); await this.learn(rows.map(r => r.id)); if (!dead) done(this.named(rows), null);
    }, () => { clearTimeout(late); if (!dead) done(null, 'error'); }); return stop;
  }
  named(rows) { return rows.map(r => ({ ...r, me: r.id === this.uid, name: this.names[r.id] || 'Someone' })); }
  async learn(ids) { const p = await this.user?.profiles?.([...new Set(ids)].slice(0, 60)).catch(() => null); for (const id of ids) if (p?.[id]) this.names[id] = p[id].name || 'Someone'; }

  /* ---------- finding a rival ---------- */
  // Everyone who looks for a match says so in the room that all open pages share. Two seekers who point at each other are a pair. code: a word agreed with a friend, or ''.
  seek(code, found, seen) {
    const room = this.room; if (!room) return () => {}; const t = Date.now(), me = () => room.peers().find(p => p.sameTab); let mine = null, since = 0, over = false;
    const say = to => { mine = to; since = Date.now(); room.presence({ seek: { t, code, to } }).catch(() => {}); };
    const look = () => {
      if (over) return; const self = me(); if (!self) return; const open = room.peers().filter(p => p.kind === 'viewer' && !p.isMe).map(p => ({ peer: p.peer, by: p.by, ...obj(p.presence.seek) })).filter(s => Number.isFinite(s.t) && s.code === code); seen(open.length);
      const back = open.find(s => s.to === self.peer && (mine === s.peer || !mine)), hold = mine && open.find(s => s.peer === mine);
      if (back) { if (mine !== back.peer) say(back.peer); over = true; stop(6000); const pair = [[self.peer, t], [back.peer, back.t]].sort((a, b) => a[0] < b[0] ? -1 : 1); return found({ name: 'm-' + hash(pair.join()).toString(36) + hash(pair.join('/')).toString(36), peer: back.peer, by: back.by }); }
      if (hold && (!hold.to || hold.to === self.peer) && Date.now() - since < 4000) return; // give the other one time to answer
      const free = [...open.filter(s => !s.to || s.to === self.peer), { peer: self.peer, t }].sort((a, b) => a.t - b.t || (a.peer < b.peer ? -1 : 1)), i = free.findIndex(s => s.peer === self.peer), next = free[i ^ 1]; if ((next?.peer || null) !== mine) say(next?.peer || null);
    };
    const off = room.onPeers(look, () => {}), beat = setInterval(look, 1000); let quiet; const stop = (later = 0) => { over = true; off(); clearInterval(beat); clearTimeout(quiet); quiet = setTimeout(() => room.presence({ seek: null }).catch(() => {}), later); }; // the other page needs a moment to see our answer
    say(null); look(); return stop;
  }
  async meet(pair, mine) { // both step into a room of their own; resolves when the other is there and ready
    const room = await this.room.join(pair.name), r = new LiveRival(room, pair, this); await room.presence(mine);
    for (let i = 0; i < 60; i++) { r.look(); if (r.ready) { await this.learn([pair.by].filter(Boolean)); r.name = this.names[pair.by] || 'A stranger'; return r; } await wait(250); } room.leave().catch(() => {}); return null;
  }
}

// The other player, as far as their page tells us. All of it is checked: counts only grow, and nobody can have sent more than their Souls allow.
export class LiveRival {
  constructor(room, pair, net) { Object.assign(this, { room, peer: pair.peer, by: pair.by, net, live: true, name: 'Rival', clan: 'elf', lives: 20, wave: 0, towers: 0, sent: {}, levels: {}, elo: 1000, lost: false, gone: false, ready: false, away: 0, cut: 0, age: 0 }); }
  look() {
    const p = this.room.peers().find(p => p.peer === this.peer), q = p && obj(p.presence); if (!q || !q.ready) return !!p; this.ready = true; if (CLANS[q.clan]) this.clan = q.clan;
    this.lives = Math.round(num(q.lives, 0, 20, this.lives)); this.wave = Math.round(num(q.wave, 0, 200, this.wave)); this.towers = Math.round(num(q.towers, 0, 12, 0)); this.elo = num(q.elo, 0, 4000, 1000); if (Number.isFinite(q.lost)) this.lost = q.lost;
    const all = obj(q.sent), lv = obj(q.levels), most = ARENA.souls + (ARENA.flow + ARENA.more * 30) * this.age * 1.2 + 80; let spent = 0; const next = {}; for (const id in PACKS) { const n = Math.floor(num(all[id], 0, 300, 0)); spent += n * PACKS[id].cost; next[id] = Math.max(n, this.sent[id] || 0); this.levels[id] = Math.round(num(lv[id], 1, CARD.max, 1)); } if (spent <= most) this.sent = next;
    if (q.age !== this.told) { this.told = q.age; this.away = 0; } return true;
  }
  update(dt) {
    this.age += dt; const here = this.look(); if (!this.room.connected()) { this.cut += dt; return; } this.cut = 0; this.away += dt; if (this.lost === false && this.away > (here ? 75 : 15)) this.gone = true; // a page that is hidden for a moment comes back
  }
  tell(g, lost) { if (this.shut) return; const o = { lives: g.lives, wave: g.wave, towers: g.towers.length, sent: { ...g.sent }, age: Math.floor(g.age) }; if (lost) o.lost = Math.round(g.fell * 100) / 100; const text = JSON.stringify(o); if (text !== this.last) { this.last = text; this.room.presence(o).catch(() => {}); } }
  leave() { if (this.shut) return; this.shut = true; setTimeout(() => this.room.leave().catch(() => {}), 4000); }
}
