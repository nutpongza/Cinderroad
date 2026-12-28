// The screens beside the title: cards, quests and the ranking, and the panel for sending monsters in the Arena. Only makes the text; main.js shows it and listens.
import { TOWERS, CLANS, CREEPS, MAPS, PATHS, SPECIALS } from './data.js';
import { CARD, PACKS, TOWER_CARDS, towerPrice, monsterPrice, packHp, deckOf, packOf, canUse, questList, rankOf, dayEnds, weekEnds, boardKey } from './cards.js';
import { towerIcon, creepIcon } from './icons.js';

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const GLYPH = {
  mc: 'M12 2a10 10 0 100 20 10 10 0 000-20zM7.500 6.500l3 2.200h3l3-2.200.4 5.500c0 2-1 3.200-2.400 3.900V18h-5v-2.100C8.100 15.200 7.100 14 7.100 12zM9.300 11l2 1.400-1.900.7zM14.700 11l-2 1.400 1.900.7z', tc: 'M12 2a10 10 0 100 20 10 10 0 000-20zM7.500 6h2v1.500h1.500V6h2v1.500h1.500V6h2v4l-1.300 1.200V15h1.300v2.500h-9V15h1.300v-3.800L7.500 10z',
  souls: 'M12 2c1 4 6 6.500 6 12a6 6 0 01-12 0c0-2.500 1.200-4 2.300-5.300.3 1.700 1 2.500 1.700 2.800C9.700 8 10.500 5 12 2zm0 11c-1.500 1-2 2-2 3.200a2 2 0 004 0c0-1.200-.5-2.200-2-3.200z', lock: 'M7 10V7a5 5 0 0110 0v3h2v11H5V10zm2 0h6V7a3 3 0 00-6 0z', check: 'M9.500 18L3.500 12l2-2 4 4 9-9 2 2z',
};
export const glyph = n => `<svg viewBox="0 0 24 24" class="g-${n}" aria-hidden="true"><path fill-rule="evenodd" d="${GLYPH[n]}"/></svg>`;
export const money = (kind, n) => `<span class="cash ${kind}">${glyph(kind)}<span class="sr">${{ mc: 'Monster Coins', tc: 'Tower Coins', souls: 'Souls' }[kind]} </span>${n.toLocaleString('en')}</span>`;
export const purse = p => money('mc', p.mc) + money('tc', p.tc);
const pips = n => `<i class="pips" aria-label="Level ${n} of ${CARD.max}">${Array.from({ length: CARD.max }, (_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</i>`;
const seg = (act, list, on, label) => `<div class="modes seg" role="group" aria-label="${label}">${list.map(([id, t]) => `<button data-act="${act}" data-id="${id}" data-key="${act}-${id}" aria-pressed="${id === on}">${t}</button>`).join('')}</div>`;
const left = ms => { const h = Math.ceil(ms / 36e5); return h > 48 ? `${Math.ceil(h / 24)} days` : h > 1 ? `${h} hours` : 'less than an hour'; };
const bad = n => `<p class="note">${n}</p>`, head = (t, p) => `<header><h2>${t}</h2><span class="purse">${purse(p)}</span><button data-act="leave" data-key="leave" class="shut" aria-label="Back to the title">Back</button></header>`;

/* ---------- cards ---------- */
// s: { kind: 'tower' | 'monster', clan, sel: the chosen card }
export function cardsHtml(p, s) {
  const mon = s.kind === 'monster', own = mon ? p.monster : p.tower, deck = mon ? packOf(p) : deckOf(p, s.clan), art = mon ? creepIcon : towerIcon, name = id => mon ? CREEPS[id].name.split(',')[0] : TOWERS[id].name, usable = id => mon ? own[id] > 0 : canUse(p, s.clan, id);
  const slot = (id, i) => { const put = s.sel && usable(s.sel) && s.sel !== id; return `<button data-act="slotCard" data-id="${i}" data-key="slot-${i}" class="${put ? 'open' : ''}" aria-label="${put ? `Put ${name(s.sel)} in place of ${name(id)}` : name(id)}">${art(id)}<b>${name(id)}</b></button>`; };
  const card = id => { const l = own[id] || 0, home = !mon && TOWERS[id].clan === s.clan; return `<button data-act="card" data-id="${id}" data-key="card-${id}" class="card ${l || home ? '' : 'off'} ${!mon && TOWERS[id].special ? 'special' : ''}" aria-pressed="${s.sel === id}">${art(id)}<b>${name(id)}</b>${l ? pips(l) : `<small>${home ? 'Clan tower' : glyph('lock') + 'Locked'}</small>`}${deck.includes(id) ? '<em>In deck</em>' : ''}</button>`; };
  const groups = mon ? [['Monster cards', Object.keys(PACKS)]] : [['Special towers, of no clan', SPECIALS], ...[s.clan, ...Object.keys(CLANS).filter(c => c !== s.clan)].map(c => [CLANS[c].name + (c === s.clan ? ', always yours' : ''), CLANS[c].towers])];
  return head('Cards', p) + seg('cardKind', [['tower', 'Tower cards'], ['monster', 'Monster cards']], s.kind, 'Kind of card')
    + `<section class="deck"><h3>${mon ? 'What you send in the Arena' : `${CLANS[s.clan].name} deck`}<small>${mon ? 'Arena only' : 'Arena, and Arcade on the Cards board'}</small></h3>${mon ? '' : `<div class="clanrow" role="group" aria-label="Clan">${Object.entries(CLANS).map(([c, v]) => `<button data-act="cardClan" data-id="${c}" data-key="clan-${c}" aria-pressed="${c === s.clan}" style="--c:${v.color}">${v.name.split(' ')[0]}</button>`).join('')}</div>`}<div class="slots6 ${mon ? 'four' : ''}">${deck.map(slot).join('')}</div></section>`
    + `<section class="detail" aria-live="polite">${s.sel ? detail(p, s, own, deck, usable(s.sel), name(s.sel)) : bad(mon ? 'Choose a card to see what it does. Levels make the monsters tougher.' : 'Choose a card to see what it does. A card lets every clan build that tower, and each level adds 5% damage.')}</section>`
    + groups.map(([t, ids]) => `<section><h3>${t}</h3><div class="cards">${ids.map(card).join('')}</div></section>`).join('');
}
function detail(p, s, own, deck, usable, name) {
  const id = s.sel, mon = s.kind === 'monster', l = own[id] || 0, top = l >= CARD.max, cost = (mon ? monsterPrice : towerPrice)(id, l), kind = mon ? 'mc' : 'tc', d = mon ? PACKS[id] : TOWERS[id], c = CREEPS[id];
  const facts = mon ? `${d.n} at a time for ${money('souls', d.cost)}, from wave ${d.wave}.${c.air ? ' They fly.' : ''}${c.armor >= 0.25 ? ' Armoured.' : ''}${c.ward >= 0.25 ? ' Warded.' : ''}${c.boss ? ' A boss that calls helpers.' : ''}${c.split ? ' Splits when it dies.' : ''}` : `${d.note}. ${d.type === 'magic' ? 'Magic' : 'Physical'}, ${d.air ? 'hits flyers' : 'ground only'}, range ${d.range}, builds for ${d.cost} coins${d.limit ? `, limit ${d.limit}` : ''}. Paths: ${PATHS[id].map(q => q.name).join(' or ')}.`;
  const gain = n => mon ? `+${Math.round((packHp(n) - 1) * 100)}% health` : `+${Math.round(CARD.dmg * n * 100)}% damage`;
  return `<div class="what"><h3>${name}</h3><p>${facts}</p><p class="gain">${l ? `Level ${l}: ${gain(l)}` : mon || !usable ? 'Not yours yet' : 'No card yet: normal strength'}${top ? '. Highest level' : mon && !l ? '. Level 1 has normal health' : `. Next: ${gain(l + 1)}`}</p>${usable && !deck.includes(id) ? '<p class="do">Now choose the place in your deck.</p>' : ''}</div>${top ? '' : `<button data-act="buyCard" data-key="buy-card" class="main" ${p[kind] < cost ? 'disabled' : ''}>${l ? 'Upgrade' : 'Get card'}${money(kind, cost)}</button>`}`;
}

/* ---------- quests ---------- */
export function questsHtml(p) {
  const q = questList(p), row = x => `<li class="${x.got ? 'got' : x.done ? 'done' : ''}"><div><b>${x.text}</b><u style="--r:${x.have / x.goal}"></u><small>${x.have.toLocaleString('en')} of ${x.goal.toLocaleString('en')}</small></div><span>${money('mc', x.mc)}${money('tc', x.tc)}</span>${x.got ? `<i>${glyph('check')}Collected</i>` : `<button data-act="claim" data-id="${x.kind}:${x.id}" data-key="q-${x.kind}${x.id}" ${x.done ? '' : 'disabled'}>Collect</button>`}</li>`;
  return head('Quests', p) + `<section><h3>Today<small>New ones in ${left(dayEnds())}</small></h3><ul class="quests">${q.day.map(row).join('')}</ul></section><section><h3>This week<small>${left(weekEnds())} left</small></h3><ul class="quests">${q.week.map(row).join('')}</ul></section>
  <section><h3>How to earn coins</h3><ul class="plain"><li>${money('mc', 10)} ${money('tc', 5)} for every wave you clear in Arcade, more for mini bosses and wave 30.</li><li>Arena matches pay mostly Tower Coins: up to 180 for a win, 70 for a defeat. The computer pays less.</li><li>Monster Coins buy monster cards. Tower Coins buy tower cards.</li></ul></section>`;
}

/* ---------- ranking ---------- */
// s: { board: 's' | 'c' | 'elo', map, span: 'week' | 'all' }, rows: null while loading, why: what went wrong
export function rankHtml(p, s, rows, why, net) {
  const arena = s.board === 'elo', key = `${s.board}_${s.map}`, mine = arena ? (p.win + p.lose ? { score: p.elo, win: p.win, lose: p.lose } : null) : (s.span === 'week' ? p.wbest : p.best)[key], sub = r => arena ? `${rankOf(r.score)}, ${r.win} won, ${r.lose} lost` : `${CLANS[r.clan].name}, wave ${r.wave}`;
  const line = (r, i) => `<li class="${r.me ? 'me' : ''}"><i>${i}</i><div><b>${esc(r.name)}${r.me ? ' (you)' : ''}</b><small>${sub(r)}</small></div><span>${r.score.toLocaleString('en')}</span></li>`, listed = rows?.some(r => r.me);
  const say = { opening: 'Connecting to the ranking.', alone: 'The shared ranking works when this page is open on Claude and you are signed in. Your own best is kept here.', late: 'The ranking is taking long to answer. It will appear as soon as it does.', error: 'The ranking could not be read. Try again later.' }[why];
  return head('Ranking', p) + seg('board', [['s', 'Standard'], ['c', 'With cards'], ['elo', 'Arena']], s.board, 'Board') + (arena ? '' : `<div class="modes maps4" role="group" aria-label="Map">${Object.entries(MAPS).map(([id, m]) => `<button data-act="boardMap" data-id="${id}" data-key="bm-${id}" aria-pressed="${id === s.map}">${m.name}</button>`).join('')}</div>${seg('span', [['week', 'This week'], ['all', 'All time']], s.span, 'Period')}`)
    + `<p class="note">${arena ? 'Rating from live matches. Matches against the computer do not count.' : s.board === 's' ? 'Arcade runs with the clan\'s own six towers and no cards: the same chances for everyone.' : 'Arcade runs with your own deck and card levels.'}${!arena && s.span === 'week' ? ` Everyone meets the same waves this week. ${left(weekEnds())} left.` : ''}</p>`
    + (rows ? rows.length ? `<ol class="board">${rows.map((r, i) => line(r, i + 1)).join('')}</ol>` : bad('Nobody is on this board yet. Be the first.') : bad(say || 'Reading the ranking.'))
    + (mine && !listed ? `<ol class="board own">${line({ ...mine, name: 'Your best', me: false }, '')}</ol>` : '') + (net.mayWrite === false || net.refused ? bad('Your results are not shared: the owner of this page has to give you Contributor access.') : '') + bad('Everyone who can open this page sees the names here.');
}
export const rankKey = (s, week) => s.board === 'elo' ? 'elo' : boardKey(s.map, s.board === 'c', s.span === 'week' ? week : 0);

/* ---------- in a match ---------- */
export const sendHtml = (pack, levels) => pack.map((id, i) => `<button data-act="send" data-id="${id}" data-key="send-${id}" title="${CREEPS[id].name}, level ${levels[id] || 1}: ${PACKS[id].n} at a time"><kbd>${(7 + i) % 10}</kbd>${creepIcon(id)}<b>${CREEPS[id].name.split(',')[0]}</b><span class="cash souls">${glyph('souls')}${PACKS[id].cost}</span></button>`).join('');
