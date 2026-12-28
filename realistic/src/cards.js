// Arcade, Arena, cards and quests: numbers and rules only, no page and no network, so tools can test them.
import { TOWERS, CLANS, CREEPS, MAPS, SPECIALS, WAVES } from './data.js';

/* ---------- cards ---------- */
// A tower card at level 1 lets any clan build that tower; every level adds damage. Special towers can only be had as cards.
export const CARD = { max: 5, dmg: 0.05, hp: 0.06 };
const STEPS = [200, 300, 500, 800, 1200];
export const towerPrice = (id, level) => level >= CARD.max ? 0 : STEPS[level] * (TOWERS[id].special ? level ? 1.5 : 6 : 1); // in Tower Coins
export const TOWER_CARDS = [...SPECIALS, ...Object.keys(TOWERS).filter(t => !TOWERS[t].special)];

// Monster cards: what you can send in the Arena. n: how many in one pack, gap: seconds between them, cost: Souls, wave: from which wave,
// price: Monster Coins for level 1 (0 = yours from the start). Every level makes them tougher.
export const PACKS = {
  warg: { n: 5, gap: 0.45, cost: 40, wave: 1, price: 0 }, tusker: { n: 3, gap: 0.9, cost: 50, wave: 1, price: 0 }, gargoyle: { n: 6, gap: 0.4, cost: 60, wave: 3, price: 0 }, golem: { n: 3, gap: 0.8, cost: 75, wave: 5, price: 0 },
  thornling: { n: 4, gap: 0.7, cost: 60, wave: 2, price: 250 }, wyvern: { n: 5, gap: 0.55, cost: 65, wave: 3, price: 250 }, homunculus: { n: 5, gap: 0.45, cost: 70, wave: 4, price: 300 }, ghoul: { n: 4, gap: 0.6, cost: 60, wave: 3, price: 300 },
  nightmare: { n: 4, gap: 0.5, cost: 75, wave: 5, price: 400 }, bogtroll: { n: 3, gap: 0.9, cost: 85, wave: 5, price: 450 }, courier: { n: 5, gap: 0.4, cost: 90, wave: 6, price: 500 }, tormentor: { n: 2, gap: 1.2, cost: 85, wave: 6, price: 500 },
  elder: { n: 1, gap: 1, cost: 260, wave: 7, price: 900 }, thornqueen: { n: 1, gap: 1, cost: 320, wave: 9, price: 1200 },
};
export const monsterPrice = (id, level) => level >= CARD.max ? 0 : level ? Math.round(STEPS[level] * (CREEPS[id].boss ? 1.5 : 1)) : PACKS[id].price;
export const packHp = level => 1 + CARD.hp * (Math.max(1, level) - 1);
export const FREE_PACK = Object.keys(PACKS).filter(id => !PACKS[id].price);

/* ---------- arcade ---------- */
// Points for a finished wave: later waves count for more, and so does every bit of the gate that still stands.
export const scoreOf = (wave, lives, mini) => mini ? 500 + lives * 10 : wave * 100 + lives * 10 + (wave === WAVES.length ? 2000 : 0);
export const mostPoints = wave => { let n = 0; for (let i = 1; i <= wave; i++) n += scoreOf(i, 20); return n + (wave > 9 ? 700 : 0) + (wave > 19 ? 700 : 0); }; // nobody can have more after this many waves
export const LEFT = 5; // gate strength lost when a run is left in the middle of a wave, so that starting a wave again costs something

/* ---------- arena ---------- */
// Two purses: coins build and upgrade towers as always; Souls only send monsters. Souls gather by themselves, a little faster every wave.
export const ARENA = { coins: 320, rest: 9, share: 0.15, cool: 4, souls: 40, flow: 1.1, more: 0.16, most: 400, hp: 1.6 }; // share: coins of a sent monster for whoever kills it. flow: Souls a second, more: how much that grows with each wave, most: what the purse holds, hp: how much tougher a sent monster is than one of the wave
export const flowOf = wave => ARENA.flow + ARENA.more * wave;
export const arenaHp = n => 1.13 ** Math.max(0, n - 7); // matches must end
export const eloShift = (mine, theirs, won) => Math.round(32 * ((won === null ? 0.5 : won ? 1 : 0) - 1 / (1 + 10 ** ((theirs - mine) / 400))));
export const RANKS = [[0, 'Bronze'], [1050, 'Silver'], [1200, 'Gold'], [1350, 'Platinum'], [1500, 'Diamond']];
export const rankOf = elo => RANKS.reduce((a, r) => elo >= r[0] ? r[1] : a, 'Bronze');

/* ---------- rewards ---------- */
// mc: Monster Coins, tc: Tower Coins. Arcade pays mostly the first, the Arena mostly the second.
export const arcadePay = (cleared, minis) => ({ mc: cleared * 10 + minis * 40 + (cleared >= 30 ? 150 : 0), tc: cleared * 5 + minis * 20 + (cleared >= 30 ? 50 : 0) });
export const arenaPay = (won, wave, bot) => { const k = (bot ? 0.6 : 1) * Math.min(1, wave / 6); return { tc: Math.round((won ? 180 : 70) * k), mc: Math.round((won ? 70 : 30) * k) }; }; // giving up early pays little

/* ---------- days and weeks ---------- */
// Everybody's day changes at midnight in Thailand (UTC+7), weeks on Monday.
export const dayOf = (t = Date.now()) => Math.floor((t + 7 * 36e5) / 864e5);
export const weekOf = (t = Date.now()) => Math.floor((dayOf(t) + 3) / 7);
export const dayEnds = (t = Date.now()) => (dayOf(t) + 1) * 864e5 - 7 * 36e5 - t;
export const weekEnds = (t = Date.now()) => ((weekOf(t) + 1) * 7 - 3) * 864e5 - 7 * 36e5 - t;

/* ---------- quests ---------- */
// what: the counter a quest watches. best: it wants the best single value, not a sum.
export const DAILY = {
  fell: { what: 'kills', goal: 250, text: 'Fell 250 monsters', mc: 80, tc: 40 }, waves: { what: 'waves', goal: 15, text: 'Clear 15 waves in Arcade', mc: 90, tc: 40 }, boss: { what: 'bosses', goal: 2, text: 'Beat 2 bosses', mc: 80, tc: 60 },
  power: { what: 'casts', goal: 8, text: "Use your clan's power 8 times", mc: 50, tc: 70 }, raise: { what: 'finals', goal: 4, text: 'Raise 4 towers to level 3', mc: 40, tc: 90 }, fight: { what: 'matches', goal: 2, text: 'Finish 2 Arena matches', mc: 50, tc: 90 },
  send: { what: 'sends', goal: 12, text: 'Send 12 monster packs in the Arena', mc: 100, tc: 40 }, far: { what: 'reach', best: true, goal: 12, text: 'Clear wave 12 in one Arcade run', mc: 80, tc: 60 },
};
export const WEEKLY = {
  far: { what: 'reach', best: true, goal: 25, text: 'Clear wave 25 in one Arcade run', mc: 300, tc: 150 }, wins: { what: 'wins', goal: 5, text: 'Win 5 Arena matches', mc: 150, tc: 300 }, fell: { what: 'kills', goal: 2500, text: 'Fell 2,500 monsters', mc: 200, tc: 200 },
};
export const DAILY_ALL = { mc: 100, tc: 100 }; // for finishing all three of a day
const mix = n => { let h = Math.imul(n ^ 0x9E3779B9, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
export function dailies(day) { const all = Object.keys(DAILY), out = []; let h = mix(day); while (out.length < 3) { h = mix(h + 1); out.push(...all.splice(h % all.length, 1)); } return out; }

/* ---------- what a player owns ---------- */
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, num = (v, lo, hi, or) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or;
export const fresh = () => ({ v: 1, n: 0, mc: 300, tc: 300, tower: {}, monster: Object.fromEntries(FREE_PACK.map(id => [id, 1])), decks: {}, pack: [...FREE_PACK], day: 0, dq: {}, dc: [], week: 0, wq: {}, wc: [], best: {}, wk: 0, wbest: {}, elo: 1000, win: 0, lose: 0 });
// Whatever comes from storage is checked piece by piece, so an old or broken save never breaks the game.
export function clean(raw) {
  const p = fresh(), q = obj(raw); for (const k of ['n', 'mc', 'tc', 'day', 'week', 'wk', 'win', 'lose']) p[k] = num(q[k], 0, 1e9, p[k]); p.elo = num(q.elo, 0, 4000, 1000);
  for (const id of TOWER_CARDS) { const l = num(obj(q.tower)[id], 0, CARD.max, 0); if (l) p.tower[id] = l; } for (const id in PACKS) { const l = num(obj(q.monster)[id], PACKS[id].price ? 0 : 1, CARD.max, PACKS[id].price ? 0 : 1); if (l) p.monster[id] = l; }
  for (const c in CLANS) { const d = obj(q.decks)[c]; if (Array.isArray(d)) p.decks[c] = d; } if (Array.isArray(q.pack)) p.pack = q.pack;
  for (const k of ['dq', 'wq']) for (const [id, v] of Object.entries(obj(q[k]))) p[k][id] = num(v, 0, 1e9, 0); for (const k of ['dc', 'wc']) if (Array.isArray(q[k])) p[k] = q[k].filter(x => typeof x === 'string').slice(0, 9);
  for (const k of ['best', 'wbest']) for (const [id, v] of Object.entries(obj(q[k]))) { const b = entry(v); if (b && /^[sc]_\w+$/.test(id)) p[k][id] = b; } return p;
}
// One line of a ranking: { score, wave, clan }, or null when it cannot be true.
export function entry(v) { const e = obj(v), wave = num(e.wave, 0, 500, -1), score = num(e.score, 0, 1e9, -1); return wave < 1 || score < 1 || score > mostPoints(wave) || !CLANS[e.clan] ? null : { score, wave, clan: e.clan }; }
export const owns = (p, id) => (p.tower[id] || 0) > 0;
export const canUse = (p, clan, id) => TOWERS[id]?.clan === clan || owns(p, id);
export function deckOf(p, clan) { const own = CLANS[clan].towers, d = [...new Set((p.decks[clan] || []).filter(id => TOWERS[id] && canUse(p, clan, id)))].slice(0, 6); for (const id of own) if (d.length < 6 && !d.includes(id)) d.push(id); return d; }
export function packOf(p) { const d = [...new Set(p.pack.filter(id => PACKS[id] && p.monster[id]))].slice(0, 4); for (const id of FREE_PACK) if (d.length < 4 && !d.includes(id)) d.push(id); return d; }
export function swap(list, slot, id) { const d = [...list], at = d.indexOf(id); if (at >= 0) d[at] = d[slot]; d[slot] = id; return d; }
export function buyCard(p, kind, id) { // kind: 'tower' or 'monster'. Returns true when it was paid for
  const own = p[kind], level = own[id] || 0, price = (kind === 'tower' ? towerPrice : monsterPrice)(id, level), purse = kind === 'tower' ? 'tc' : 'mc'; if (level >= CARD.max || p[purse] < price) return false; p[purse] -= price; own[id] = level + 1; return true;
}
export function turnPage(p, t = Date.now()) { // a new day or week clears the old quests and the week's best scores
  const d = dayOf(t), w = weekOf(t); let changed = false; if (p.day !== d) { p.day = d; p.dq = {}; p.dc = []; changed = true; } if (p.week !== w) { p.week = w; p.wq = {}; p.wc = []; changed = true; } if (p.wk !== w) { p.wk = w; p.wbest = {}; changed = true; } return changed;
}
export function count(p, what, n = 1) { // moves every quest that watches this
  for (const id of dailies(p.day)) if (DAILY[id].what === what) p.dq[id] = DAILY[id].best ? Math.max(p.dq[id] || 0, n) : (p.dq[id] || 0) + n;
  for (const id in WEEKLY) if (WEEKLY[id].what === what) p.wq[id] = WEEKLY[id].best ? Math.max(p.wq[id] || 0, n) : (p.wq[id] || 0) + n;
}
export function questList(p) {
  const row = (id, q, have, got, kind) => ({ id, kind, text: q.text, goal: q.goal, have: Math.min(q.goal, have || 0), done: (have || 0) >= q.goal, got, mc: q.mc, tc: q.tc }), day = dailies(p.day).map(id => row(id, DAILY[id], p.dq[id], p.dc.includes(id), 'd')), n = day.filter(q => q.got).length;
  day.push({ id: 'all', kind: 'd', text: 'Collect all three daily rewards', goal: 3, have: n, done: n === 3, got: p.dc.includes('all'), ...DAILY_ALL }); return { day, week: Object.keys(WEEKLY).map(id => row(id, WEEKLY[id], p.wq[id], p.wc.includes(id), 'w')) };
}
export function claim(p, kind, id) { const q = questList(p)[kind === 'd' ? 'day' : 'week'].find(q => q.id === id); if (!q || !q.done || q.got) return null; p[kind === 'd' ? 'dc' : 'wc'].push(id); p.mc += q.mc; p.tc += q.tc; return q; }
export const ready = p => { const q = questList(p); return [...q.day, ...q.week].filter(x => x.done && !x.got).length; };
// Keeps a run if it beats the old one. cards: whether tower cards were allowed. week: when the run was started; a run from last week is no longer in this week's race.
export function record(p, map, cards, run, week = p.wk) { const k = `${cards ? 'c' : 's'}_${map}`, e = entry(run); if (!e || !MAPS[map]) return false; let better = false; for (const b of week === p.wk ? [p.best, p.wbest] : [p.best]) if (!b[k] || e.score > b[k].score) { b[k] = e; better = true; } return better; }

/* ---------- the shared ranking ---------- */
// Every player has one line in it, with a field for each board, so that a board is simply sorted by its field.
export const boardKey = (map, cards, week) => `${week ? `k${week}_` : ''}${cards ? 'c' : 's'}_${map}`;
export function scoreLine(p) { const o = { v: 1 }, put = (k, e) => { o[k] = e.score; o[k + '_w'] = e.wave; o[k + '_c'] = e.clan; }; for (const k in p.best) put(k, p.best[k]); for (const k in p.wbest) put(`k${p.wk}_${k}`, p.wbest[k]); if (p.win + p.lose) Object.assign(o, { elo: p.elo, win: p.win, lose: p.lose }); return o; }
export function readLine(d, key) { const o = obj(d); return key === 'elo' ? (Number.isFinite(o.elo) && o.elo > 0 && o.elo < 4000 ? { score: Math.round(o.elo), win: num(o.win, 0, 1e6, 0), lose: num(o.lose, 0, 1e6, 0) } : null) : entry({ score: o[key], wave: o[key + '_w'], clan: o[key + '_c'] }); }
