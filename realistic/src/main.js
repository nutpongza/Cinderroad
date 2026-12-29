// Ties rules, graphics and interface together.
import { makeCreep } from './models.js';
import { loadPhotos } from './surface.js';
import { Game, MODES, getMap } from './sim.js';
import { View, QUALITY, EFFECTS } from './view.js';
import { air } from './surface.js';
import { itemIcon, towerIcon, creepIcon, attrIcon, coinIcon } from './icons.js';
import { KEEPER, say, tile, idOf, detail, shopHtml, dragging } from './shop.js';
import { play, unlock, setMuted, setEar, ambience, music, setMusic, silence } from './audio.js';
import { Show } from './home.js';
import { Pager } from './pager.js';
import { FACE, IDS } from './parade.js';
import { Profile } from './profile.js';
import { Net } from './net.js';
import { Match, Bot, SKILL, send, packWait, packOpen, arenaMap } from './arena.js';
import { ARENA, LEFT, PACKS, deckOf, packOf, swap, buyCard, canUse, claim, ready as claims, count, record, arcadePay, arenaPay, eloShift, rankOf, boardKey, flowOf } from './cards.js';
import { cardsHtml, questsHtml, rankHtml, rankKey, sendHtml, money, purse, glyph, esc } from './lobby.js';
import { hash } from './sim.js';
import { SURGE, MAPS, CLANS, TOWERS, GEAR, FAMILIES, ATTRS, CREEPS, WAVES, PATHS, POWERS, POWER_WAIT, SUMMON, TURNS, WEATHER, WEATHER_WAVES, weatherAt, MAX_RANK, LEVELS, MAX_TOWERS, EXTRA_SLOT, REST, COLS, ROWS, CELL, START_LIVES } from './data.js';

const $ = s => document.querySelector(s), SAVE = 'cinderroad-real-save-1', BEST = 'cinderroad-real-best-1', GFX = 'cinderroad-real-gfx-1', FXL = 'cinderroad-real-fx-1', TUNES = 'cinderroad-real-music-1', RUN = 'cinderroad-real-arcade-1', MODE = 'cinderroad-real-mode-1', DUEL = 'cinderroad-real-duel-1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const ICON = {
  tower: 'M6 3h3v2h2V3h2v2h2V3h3v6l-2 2v7h2v3H6v-3h2v-7L6 9z', sword: 'M19 3l2 2-10 11-3-3zM6 13l5 5-2 1-1-1-3 3-2-2 3-3-1-1z', bolt: 'M13 2L5 14h5l-1 8 9-13h-6z', eye: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z', star: 'M12 2l3 7 7 .6-5.400 4.700L18.300 22 12 18l-6.300 4 1.700-7.700L2 9.600 9 9z',
  heart: 'M12 21S3 15 3 8.500A4.500 4.500 0 0112 6a4.500 4.500 0 019 2.500C21 15 12 21 12 21z', coin: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 4l4 6-4 6-4-6z', play: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', sound: 'M3 9v6h4l6 5V4L7 9zM16 8q3 4 0 8l1.500 1.200q4-5.200 0-10.400z', mute: 'M3 9v6h4l6 5V4L7 9zM16 9l5 6 1-1-5-6zM21 8l-5 6 1 1 5-6z', close: 'M5 7l2-2 5 5 5-5 2 2-5 5 5 5-2 2-5-5-5 5-2-2 5-5z', plus: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', view: 'M4 4h6v3H7v3H4zM14 4h6v6h-3V7h-3zM4 14h3v3h3v3H4zM17 14h3v6h-6v-3h3z', help: 'M12 2a10 10 0 100 20 10 10 0 000-20zm-1.300 14h2.600v2.500h-2.600zM12 5.500c2.500 0 4 1.500 4 3.500 0 2.500-2.700 2.800-2.700 5h-2.600c0-3.300 2.600-3.500 2.600-4.900 0-.8-.5-1.200-1.300-1.200s-1.400.6-1.400 1.600H8c0-2.500 1.700-4 4-4z',
};
ICON.bag = 'M8 7V6a4 4 0 018 0v1h4l1 14H3L4 7zm2 0h4V6a2 2 0 00-4 0z';
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const price = (n, act = '') => `<span class="price" ${act}>${coinIcon}${n}</span>`;

let gfx = store.get(GFX), chosen = !!QUALITY[gfx]; if (!chosen) gfx = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high'; // until the player picks a level, slow devices step down by themselves
let fxl = store.get(FXL), fxChosen = !!EFFECTS[fxl]; if (!fxChosen) fxl = gfx; // effects start at the same level as the graphics, and can be set apart from them
const VOLUME = { off: ['Off', 0], soft: ['Soft', 0.26], full: ['Full', 0.5] }; let tunes = store.get(TUNES); if (!VOLUME[tunes]) tunes = 'full'; setMusic(VOLUME[tunes][1]);
const view = new View($('#scene'), gfx, fxl);
const photos = new Promise(done => addEventListener('load', () => loadPhotos().catch(() => {}).then(done))); // plain surfaces are fine if a browser cannot read them
let match = null, run = null; // the Arena match or the ranked run that is being played, if any
let game = null, clan = 'elf', map = 'vale', placing = null, picked = null, slotOpen = null, speed = 1, paused = false, rest = null, muted = false, acc = 0, rev = -1, hover = null;
let danger = 0; // 1 while a boss is on the road, 2 for the final boss
let shopping = false, armed = null, look = null, talk = '', face = null; // the shop: open or not, the item in hand, the item pointed at, what the peddler says

/* ---------- title screen ---------- */
const KINDS = { campaign: ['Campaign', 'Thirty waves and a final boss.', towerIcon('titan')], arcade: ['Arcade', 'One endless run for points.', itemIcon('crown')], arena: ['Arena', 'Send monsters at a rival. First to fall loses.', creepIcon('tormentor')] };
const show = new Show(view, $('#veil'));
const chose = { mode: 'campaign', board: 's', foe: 'live', ...store.get(MODE) }; if (!KINDS[chose.mode]) chose.mode = 'campaign'; if (!['s', 'c'].includes(chose.board)) chose.board = 's'; if (chose.foe !== 'live' && !SKILL[chose.foe]) chose.foe = 'live';
const profile = new Profile(() => refresh()), net = new Net(); let code = '', screen = null, cardsAt = { kind: 'tower', clan: 'elf', sel: null }, rankAt = { board: 's', map: 'vale', span: 'week' }, rows = null, why = null, offBoard = null;
const icons = { cards: 'M4 5l9-2 3 14-9 2zM15 4l5 1-2 14-2 .5z', quests: 'M6 2h12v20l-6-3-6 3zM9 7v2h6V7zm0 4v2h6v-2z', rank: 'M7 3h10v2h4v4a5 5 0 01-5 4.500A5 5 0 0113 16v2h4v3H7v-3h4v-2a5 5 0 01-3-2.500A5 5 0 013 9V5h4zM5 7v2a3 3 0 002 2.700V7zm14 0h-2v4.700A3 3 0 0019 9z' };
function showMode() { // the part of the title screen that depends on how you play
  const p = profile.p, m = chose.mode, n = claims(p); document.body.dataset.mode = m;
  const html = (el, h) => { if (el.dataset.was !== h) { const k = el.contains(document.activeElement) && document.activeElement.dataset.key; el.innerHTML = el.dataset.was = h; if (k) el.querySelector(`[data-key="${k}"]`)?.focus({ preventScroll: true }); } };
  const going = s => `Continue: ${CLANS[s.clan].name}, wave ${s.wave + 1}`, c0 = store.get(SAVE), a0 = store.get(RUN)?.save, top = Math.max(0, ...Object.values(p.best).map(b => b.score)), state = { campaign: c0 ? going(c0) : '', arcade: a0 ? going(a0) : top ? `Your best: ${top.toLocaleString('en')}` : '', arena: `Rating ${p.elo}, ${rankOf(p.elo)}` };
  html($('#modes'), Object.entries(KINDS).map(([k, [a, b, art]]) => `<button data-act="playMode" data-id="${k}" data-key="pm-${k}">${art}<b>${a}</b><span>${b}</span>${state[k] ? `<em>${state[k]}</em>` : ''}</button>`).join('')); $('#mode').textContent = KINDS[m][0];
  for (const el of document.querySelectorAll('.extras')) html(el, [['cards', 'Cards'], ['quests', 'Quests'], ['rank', 'Ranking']].map(([k, t]) => `<button data-act="screen" data-id="${k}" data-key="x-${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${icons[k]}"/></svg><b>${t}</b>${k === 'quests' && n ? `<i aria-label="${n} to collect">${n}</i>` : ''}</button>`).join('') + (el.parentElement.id === 'home' ? '<button data-act="help" data-key="x-help"><b>Settings and help</b></button>' : '') + `<span class="purse">${purse(p)}</span>`);
  const best = m === 'arcade' && p.best[boardKey(map, chose.board === 'c')], live = !!net.room, foe = live ? chose.foe : chose.foe === 'live' ? 'normal' : chose.foe;
  html($('#modenote'), m === 'arcade' ? `<div class="modes seg" role="group" aria-label="Board">${[['s', 'Standard'], ['c', 'With cards']].map(([k, t]) => `<button data-act="playBoard" data-id="${k}" data-key="pb-${k}" aria-pressed="${k === chose.board}">${t}</button>`).join('')}</div><p>${chose.board === 's' ? "Your clan's own six towers and no cards, so the chances are equal." : 'Your own deck, special towers and card levels.'} The run goes on until the gate falls, and later waves score more.${best ? ` <b>Your best here: ${best.score.toLocaleString('en')}, wave ${best.wave}.</b>` : ''}</p>`
    : m === 'arena' ? `<div class="modes foes" role="group" aria-label="Rival">${[['live', 'Live player'], ...Object.entries(SKILL).map(([k, s]) => [k, `Computer: ${s.name.toLowerCase()}`])].map(([k, t]) => `<button data-act="playFoe" data-id="${k}" data-key="pf-${k}" aria-pressed="${k === foe}" ${k === 'live' && !live ? 'disabled' : ''}>${t}</button>`).join('')}</div>${foe === 'live' ? `<label>Word shared with a friend <input id="code" data-key="code" maxlength="16" autocomplete="off" autocapitalize="off" placeholder="leave empty for anyone"></label>` : ''}<p>Both hold the same road. Send monsters with Souls, which gather by themselves; coins are only for towers. Whoever falls first loses.${live ? '' : ' Live matches need this page open on Claude, with you signed in.'} <b>Rating ${p.elo}, ${rankOf(p.elo)}.</b></p>` : '');
  if ($('#code') && $('#code').value !== code) $('#code').value = code;
  $('#begin').textContent = { campaign: 'Hold the road', arcade: 'Start ranked run', arena: foe === 'live' ? 'Find a rival' : 'Fight the computer' }[m];
  const b = $('#resume'), s = m === 'campaign' ? store.get(SAVE) : m === 'arcade' ? store.get(RUN)?.save : null; b.hidden = !s; if (s) b.textContent = `Continue ${CLANS[s.clan].name}, ${MAPS[s.map]?.name || MAPS.vale.name}, wave ${s.wave + 1}`;
}
addEventListener('input', e => { if (e.target.id === 'code') { code = e.target.value; } });
const refresh = () => { if (!game) { showMode(); if (screen) showScreen(); } };
function openScreen(id) { screen = id; offBoard?.(); offBoard = null; if (id === 'cards') cardsAt = { ...cardsAt, clan, sel: null }; if (id === 'rank') { rankAt = { ...rankAt, map, board: chose.mode === 'arena' ? 'elo' : chose.board }; follow(); } $('#lobby').hidden = !id; document.body.classList.toggle('lobby', !!id); if (id) { showScreen(); $('#lobby').scrollTop = 0; $('#lobby [data-act=leave]').focus({ preventScroll: true }); } }
function follow() { offBoard?.(); rows = why = null; offBoard = net.board(rankKey(rankAt, profile.p.wk), (r, w) => { if (r) { rows = r; why = null; } else if (!rows) why = w; if (screen === 'rank') showScreen(); }); }
function showScreen() { const q = $('#lobby'), y = q.scrollTop, k = q.contains(document.activeElement) && document.activeElement.dataset.key, p = profile.p; q.innerHTML = screen === 'cards' ? cardsHtml(p, cardsAt) : screen === 'quests' ? questsHtml(p) : rankHtml(p, rankAt, rows, why, net); q.scrollTop = y; if (k) q.querySelector(`[data-key="${k}"]`)?.focus({ preventScroll: true }); }

function home() { // the first page: choose how to play, in front of a battle
  leaveGame(); document.body.dataset.screen = 'home'; const s = show.open(); document.documentElement.style.setProperty('--clan', CLANS[s.clan].color); profile.tick(); showMode();
}
function title() { // the second page: clan, map and the rest of the chosen mode
  leaveGame(); show.close(); document.body.dataset.screen = 'title'; hero = FACE[clan]; profile.tick(); showMode(); openStep('clan');
}
function leaveGame() {
  if (match && !match.over) endMatch('lost', true); match?.rival.leave?.(); match = run = null; game = null; rest = null; placing = picked = slotOpen = null; openShop(false); $('#dialog').hidden = true;
}
const bestKey = () => map === 'vale' ? clan : `${map}:${clan}`; // draft 1 only had the vale, so its records keep their old key
const SIZE = `0 0 ${COLS * CELL} ${ROWS * CELL}`, line = pts => pts.map(([x, z]) => `${(x + COLS * CELL / 2).toFixed(1)},${(z + ROWS * CELL / 2).toFixed(1)}`).join(' ');
function miniMap(id) {
  const m = getMap(id), road = m.paths.map(p => `<polyline class="road" points="${line(p.pts)}"/>`).join(''), end = m.paths[0].pts.at(-1);
  return `<svg viewBox="${SIZE}" aria-hidden="true">${m.river ? `<polyline class="${m.river.kind}" points="${line(m.river.pts)}"/>` : ''}${road}${m.paths.map(p => `<circle class="cave" r="2.4" cx="1.5" cy="${p.pts[0][1] + ROWS * CELL / 2}"/>`).join('')}<rect class="end" x="${COLS * CELL - 3}" y="${end[1] + ROWS * CELL / 2 - 3}" width="3" height="6"/></svg>`;
}
/* ---------- the pages before a game: clan, then map (or rival) ---------- */
let step = 'clan', hero = FACE[clan]; // hero: the tower that is read about
const colour = () => document.documentElement.style.setProperty('--clan', CLANS[clan].color);
const pager = new Pager($('#pages'), {
  face: k => step === 'clan' ? { name: CLANS[k].name, color: CLANS[k].color } : { name: MAPS[k].name, art: miniMap(k) },
  near: k => { play({ t: 'pick' }); if (step === 'clan') { clan = k; hero = FACE[k]; view.pick(k, hero); colour(); } else { map = k; view.setWorld(clan, map); view.survey(); } fillStep(); }, // a map changes in the dark between two pages
  rest: () => { if (step === 'clan') { view.setWorld(clan, 'vale'); view.reset(clan); } else $('#veil').style.opacity = 0; },
  move: at => { if (step === 'clan') return view.page(at); const k = at - Math.round(at); view.slip(k); $('#veil').style.opacity = Math.min(1, Math.abs(k) * 2.3).toFixed(2); },
});
function showClan(id, mapId = map) { clan = id; map = mapId; colour(); view.setWorld(clan, map); } // the battlefield of a game
function openStep(to) {
  step = document.body.dataset.step = to; colour(); $('#veil').style.opacity = 0; $('#onward').hidden = to !== 'clan'; $('#begin').hidden = to === 'clan'; $('#onward').textContent = chose.mode === 'arena' ? 'Choose a rival' : 'Choose a map'; fillStep();
  if (to === 'map') { view.setWorld(clan, map); view.survey(); } else { view.setWorld(clan, 'vale'); view.pick(clan, hero); view.reset(clan); }
  pager.open(to === 'clan' ? IDS : to === 'map' ? Object.keys(MAPS) : [], to === 'clan' ? clan : map, to === 'clan' ? 'Choose your clan' : 'Choose your map'); pager.grip = view.grip; $(to === 'clan' ? '#onward' : '#begin').focus({ preventScroll: true });
}
function fillStep() { // the panel at the bottom
  const c = CLANS[clan], m = MAPS[map], best = (store.get(BEST) || {})[bestKey()], t = TOWERS[hero]; if (step !== 'clan') showMode();
  $('#who').innerHTML = step === 'clan' ? `<h2>${c.name}</h2><p>${c.style}</p><p class="perk">${c.perk}</p><p><b class="perk">${POWERS[clan].name}</b> ${POWERS[clan].note}</p>` : step === 'map' ? `<h2>${m.name}</h2><p class="perk">${m.level}</p>` : '<h2>Choose a rival</h2><p>The map is drawn at random when the match starts.</p>';
  $('#kit').innerHTML = step === 'clan' ? `<div class="six" role="group" aria-label="Towers of this clan">${c.towers.map(k => `<button data-look="${k}" aria-pressed="${k === hero}" aria-label="${TOWERS[k].name}">${towerIcon(k)}</button>`).join('')}</div><div class="read" aria-live="polite"><h3>${t.name} <span class="price">${coinIcon}${t.cost}</span></h3><p>${t.note}</p></div>` : step === 'map' ? `<p>${m.note}</p><p>Final boss: <b>${CREEPS[m.boss].name}</b>${best ? `. <span class="best">Best run: wave ${best}${best > WAVES.length ? ', endless' : ` of ${WAVES.length}`}</span>` : ''}</p>` : '';
}
$('#kit').onclick = e => { const b = e.target.closest('[data-look]'); if (!b) return; hero = b.dataset.look; view.pick(clan, hero); play({ t: 'pick' }); fillStep(); $(`[data-look=${hero}]`).focus({ preventScroll: true }); };
$('#title').addEventListener('click', e => { if (!e.target.closest('#pages')) pager.settle(); }, true);
$('#back').onclick = () => step === 'clan' ? ACT.home() : openStep('clan'); $('#onward').onclick = () => { play({ t: 'pick' }); openStep(chose.mode === 'arena' ? 'rival' : 'map'); };
addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || game || screen || !$('#dialog').hidden || document.body.dataset.screen !== 'title' || e.target.matches('input')) return; e.preventDefault(); pager.go(d); });
addEventListener('resize', () => { pager.grip = view.grip; });
$('#begin').onclick = () => ({ campaign: () => start(null), arcade: () => { const old = store.get(RUN); if (old && !old.sure) { store.set(RUN, { ...old, sure: true }); return dialog(`<h2>Start again?</h2><p>You have a run at wave ${old.save.wave + 1} that is not finished. Its points stay in the ranking, but it cannot be continued after this.</p><button data-act="newRun" class="main">Start a new run</button><button data-act="shutDialog">Go back</button>`); } startRun(null); }, arena: () => chose.foe === 'live' && net.room ? findRival() : meetBot(SKILL[chose.foe] ? chose.foe : 'normal') })[chose.mode]();
$('#resume').onclick = () => chose.mode === 'arcade' ? startRun(store.get(RUN)) : start(store.get(SAVE));

/* ---------- arcade ---------- */
function startRun(old) { // the week and the map decide the luck, so everyone meets the same waves
  if (old && old.mid) { old.save.lives -= LEFT; if (old.save.lives <= 0) { store.set(RUN, null); showMode(); return dialog(`<h2>The gate has fallen</h2><p>The run was left in the middle of a wave, and that costs ${LEFT} gate strength. There was not enough left. Your points of ${old.save.score.toLocaleString('en')} stay in the ranking.</p><button data-act="shutDialog" class="main">Back</button>`); } }
  const p = profile.p, cards = old ? old.cards : chose.board === 'c'; run = { cards, week: old ? old.week : p.wk, paid: old?.paid || { mc: 0, tc: 0 }, mid: false };
  start(old?.save || null, { mode: 'arcade', seed: hash(`arcade:${run.week}:${map}`), ...(cards ? { deck: deckOf(p, clan), cards: { ...p.tower } } : {}) }); if (old?.mid) toast(`Left in the middle of a wave: ${LEFT} gate strength lost`, true); keepRun(false);
}
const keepRun = mid => { run.mid = mid; if (!mid) run.save = game.serialize(); store.set(RUN, run); };
/* ---------- arena ---------- */
let unseek = null, hunt = 0; const stopHunt = () => { hunt++; unseek?.(); unseek = null; };
function findRival() {
  unlock(); stopHunt(); const my = hunt, t0 = Date.now(); let others = 0; const word = code.trim().toLowerCase().slice(0, 16);
  dialog(`<h2>Looking for a rival</h2><p id="hunt" role="status"></p><p class="note">${word ? 'Your friend has to use the same word.' : 'This finds anyone who is looking right now.'} Your rival sees your name.</p><button data-act="shutDialog" class="main">Stop looking</button><button data-act="botInstead">Fight the computer instead</button>`);
  const say = () => { if (my !== hunt) return clearInterval(tick); const s = Math.floor((Date.now() - t0) / 1000), el = $('#hunt'); if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. ${others ? `${others} other${others > 1 ? 's' : ''} looking.` : s < 15 ? 'Nobody else is looking yet.' : 'Nobody else is looking. The computer is ready if you do not want to wait.'}`; }, tick = setInterval(say, 500); say();
  unseek = net.seek(word, async pair => {
    if (my !== hunt) return; clearInterval(tick); if ($('#hunt')) $('#hunt').textContent = 'Found one. Getting the road ready.'; const p = profile.p, seed = hash(pair.name); await new Promise(ok => setTimeout(ok, 60)); showClan(clan, arenaMap(seed)); await photos;
    const pack = packOf(p), r = await net.meet(pair, { ready: true, clan, elo: p.elo, levels: Object.fromEntries(pack.map(id => [id, p.monster[id]])), lives: START_LIVES, wave: 0, towers: 0 }).catch(() => null);
    if (my !== hunt) return void r?.leave(); if (!r) return findRival(); fight(r, seed);
  }, n => { others = n; });
}
function meetBot(skill) { stopHunt(); const seed = (Math.random() * 2 ** 31) | 0, m = arenaMap(seed); showClan(clan, m); fight(Object.assign(new Bot(seed, m, skill), { skillId: skill }), seed); }
function fight(rival, seed) {
  hunt++; unseek = null; const p = profile.p, pack = packOf(p), levels = { ...p.monster }; match = null; start(null, { mode: 'arena', seed, deck: deckOf(p, clan), cards: { ...p.tower } });
  if (rival.live) store.set(DUEL, { elo: rival.elo }); // closing the page in the middle of a live match is a defeat, counted at the next visit
  match = new Match(game, rival, levels); match.pack = pack; match.news = (id, d) => { const c = CREEPS[id], n = d * PACKS[id].n; toast(`${rival.name} sends ${n > 1 ? n + ' ' : ''}${c.name.split(',')[0]}`, true); play({ t: 'summon' }); };
  document.body.classList.add('duel'); speed = 1; rest = ARENA.rest + 3; $('#sends').innerHTML = sendHtml(pack, levels); $('#rival').innerHTML = `<b></b><span class="r1">${icon('heart')}<i></i></span><span class="r2"></span><span class="cash souls">${glyph('souls')}<i></i><em></em></span>`; $('#rival b').textContent = rival.name; for (const q of ['#sends', '#rival']) $(q).hidden = false; buttons(); render(); tick(); view.home();
  toast(`${rival.name} leads the ${CLANS[rival.clan].name}${rival.bot ? ', computer' : ''}. First wave in ${rest} seconds`);
}
function endMatch(how, left) { // left: given up by leaving
  const r = match.rival, p = profile.p, g = game; if (match.done) return; match.done = true; if (r.live) store.set(DUEL, null); match.over ||= how; const won = how === 'won', shift = r.bot || how === 'void' ? 0 : eloShift(p.elo, r.elo, how === 'draw' ? null : won), pay = how === 'void' ? { mc: 0, tc: 0 } : arenaPay(won, g.wave, r.bot); if (left && r.live) { g.fell = g.age; r.tell(g, true); }
  p.elo = Math.max(0, p.elo + shift); if (!r.bot && how !== 'void') { if (won) p.win++; else if (how === 'lost') p.lose++; } p.mc += pay.mc; p.tc += pay.tc; tally(); if (how !== 'void') { count(p, 'matches'); if (won) count(p, 'wins'); } count(p, 'sends', Object.values(g.sent || {}).reduce((a, b) => a + b, 0)); profile.save(); net.post(p); r.leave?.(); if (left) return;
  const T = { won: ['The road is yours', r.gone ? `${r.name} has left the match.` : `${r.name} fell in wave ${r.wave}. You were in wave ${g.wave}.`], lost: ['The gate has fallen', `${r.name} held longer: wave ${r.wave}, with ${r.lives} gate strength left.`], draw: ['Both gates fell', 'At the same moment. Nobody wins.'], void: ['Connection lost', 'The match does not count.'] }[how];
  play({ t: won ? 'won' : 'lost' }); dialog(`<h2>${T[0]}</h2><p>${esc(T[1])}</p>${shift ? `<p>Rating ${p.elo} (${shift > 0 ? '+' : ''}${shift}), ${rankOf(p.elo)}.</p>` : ''}${how === 'void' ? '' : `<p class="paid">Earned ${money('tc', pay.tc)} ${money('mc', pay.mc)}</p>`}<button data-act="rematch" class="main">${r.bot ? 'Fight again' : 'Find another rival'}</button><button data-act="menu">Home</button>`);
}
// Quest counters: what has happened since the last count.
const done = { kills: 0, casts: 0, bosses: 0, finals: 0 }; function tally() { const p = profile.p; if (!game) return; done.kills = game.kills - (game.told || 0); game.told = game.kills; for (const k in done) if (done[k]) { count(p, k, done[k]); done[k] = 0; } }

function start(save, how = {}) {
  if (match && !match.over) endMatch('lost', true); if (match) match.rival.leave?.(); match = null; if (how.mode !== 'arcade') run = null; document.body.classList.remove('duel'); $('#sends').hidden = $('#rival').hidden = true; openScreen(null); for (const k in done) done[k] = 0;
  unlock(); if (save) showClan(save.clan, MAPS[save.map] ? save.map : 'vale');
  view.reset(null); game = new Game(clan, { save, map, ...how }); game.told = game.kills; rev = -1; paused = false; acc = 0; danger = 0; rest = null; picked = placing = slotOpen = null; openShop(false);
  document.body.dataset.screen = 'game'; buttons(); $('#power b').textContent = POWERS[clan].name; $('#power').title = POWERS[clan].note; $('#dialog').hidden = true;
  $('#build').innerHTML = game.deck.map((t, i) => { const d = TOWERS[t]; return `<button data-act="place" data-id="${t}" aria-pressed="false" title="${d.note}${d.limit ? `. Limit ${d.limit}` : ''}"><kbd>${i + 1}</kbd>${towerIcon(t)}<b>${d.name}</b><span>${d.note}</span><i>${d.type === 'magic' ? 'Magic' : 'Physical'}${d.air ? '' : ', ground only'}${d.limit ? `, limit ${d.limit}` : ''}</i>${price(d.cost, `data-cost="${d.cost}"`)}</button>`; }).join('');
  render(); tick(); view.home(); // after the menus are filled in, because the board fills the space between them
  if (!save) toast(`Pick a tower below, then ${coarse.matches ? 'tap' : 'click'} a square beside the road`);
}

/* ---------- interface ---------- */
$('#next').addEventListener('click', () => $('#next').classList.toggle('open')); $('#next').addEventListener('keydown', e => { if (e.key === 'Enter') $('#next').classList.toggle('open'); });
const small = matchMedia('(max-width:760px),(max-height:480px)'); // phones, as in style.css
// Messages never cover the road. On a phone they lie over the wave list for a moment; on larger screens in the free middle of the top bar, over the boss bar if there is one.
function toast(msg, warn) { const t = $('#toast'); t.textContent = msg; t.className = warn ? 'on warn' : 'on'; settleToast(); clearTimeout(toastT); toastT = setTimeout(quiet, 3200); }
function settleToast() {
  const s = $('#toast').style, R = q => $(q).getBoundingClientRect(), box = (r, high) => { s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.minHeight = high + 'px'; s.maxWidth = 'none'; s.translate = 'none'; };
  if (small.matches && !(match && flat.matches && !placing)) { const r = R(placing ? '#tip' : '#next'); return box(r, Math.min(r.height, 46)); }
  if (!$('#boss').hidden) { const r = R('#boss'); return box({ left: r.left - 8, top: 5, width: r.width + 16 }, 46); }
  const a = R('#shopbtn').right, b = R('#top .tools').left; s.left = (a + b) / 2 + 'px'; s.top = '8px'; s.width = s.minHeight = ''; s.maxWidth = Math.max(180, b - a - 20) + 'px'; s.translate = '-50%';
}
let toastT; const quiet = () => { $('#toast').className = ''; };
function floatText(x, y, z, text, cls) { if ($('#floats').childElementCount > 40) return; const [l, t] = view.project(x, y, z), s = document.createElement('span'); s.textContent = text; s.className = cls; s.style.left = l + 'px'; s.style.top = t + 'px'; s.onanimationend = () => s.remove(); $('#floats').append(s); }
function traits(b) { return [b.from && CLANS[b.from].name, b.boss && 'Boss', b.air && 'Flying', b.armor >= 0.25 && 'Armoured', b.ward >= 0.25 && 'Warded', b.tag].filter(Boolean).join(', '); }
const coarse = matchMedia('(pointer:coarse)'), flat = matchMedia('(max-height:480px) and (orientation:landscape)');
let aim = null; // touch: the square chosen by the first tap. A second tap there, or the Build button, builds
function setPlacing(id) {
  aim = null; placing = placing === id ? null : id; if (placing) { openShop(false); picked = null; slotOpen = null; view.select(null); }
  view.setGhost(placing); play({ t: 'pick' }); if (placing && hover) ghostAt(...hover); rev = -1;
}
function openShop(on) {
  if (on && !shopping) { picked = placing = slotOpen = null; view.select(null); view.setGhost(null); talk = say('hello'); face = view.portrait(); play({ t: 'shop' }); quiet(); }
  shopping = on; arm(null); look = null; rev = -1;
}
function arm(src) { armed = src; const id = src && idOf(game, src); view.fits = id ? { ok: new Set(game.towers.filter(t => !game.whyNot(id, t)).map(t => t.id)), over: null } : null; rev = -1; }
// Puts an item from the shop, the bag or a tower slot onto a tower. Says why if it cannot.
function equip(src, t, slot) {
  const [from, k] = src.split(':'), id = idOf(game, src, picked); if (!id) return;
  const same = from === 'slot' && t === picked, why = !same && game.whyNot(id, t, slot), name = PATHS[t.type][t.path]?.name || TOWERS[t.type].name;
  if (why) return toast(`${GEAR[id].name}: ${why[0].toLowerCase()}${why.slice(1)}`, true);
  if (from === 'shop' && !game.gearUnlocked(id)) { talk = say('locked'); rev = -1; return toast(`${GEAR[id].name} is on sale after wave ${GEAR[id].wave}`, true); }
  if (from === 'shop' ? game.buyGear(id, t, slot) : from === 'bag' ? game.equipFromBag(+k, t, slot) : game.moveGear(picked, +k, t, slot)) { if (from === 'shop') talk = say('buy'); arm(null); if (!same) toast(`${GEAR[id].name} is on ${name}`); }
  else if (from === 'shop') { talk = say('poor'); rev = -1; toast('Not enough coins', true); }
}
function pick(t) { if (t) openShop(false); if (t) quiet(); picked = t; slotOpen = null; view.select(t); if (t && placing) setPlacing(placing); rev = -1; }

function render() { // full redraw of panels; runs only when the rules change
  rev = game.rev;
  const { n, mini } = game.round, w = game.roundList(), sky = WEATHER[game.weather], left = WEATHER_WAVES - (Math.max(1, n) - 1) % WEATHER_WAVES, then = WEATHER[weatherAt(n + left)], resting = game.phase === 'build';
  const label = $('#wave').textContent = run ? `${mini ? 'Mini boss' : `Wave ${n}`}, ${game.score.toLocaleString('en')} pts` : match ? `Wave ${n}` : mini ? 'Mini boss round' : n > WAVES.length ? `Endless wave ${n}` : `Wave ${n} / ${WAVES.length}`;
  $('#next').innerHTML = `<h2>${resting ? 'Coming next' : 'On the road'}<small>${label}</small></h2>` + w.map(([t, c]) => { const b = CREEPS[t], k = traits(b); return `<p class="${b.boss ? 'boss' : ''}"><b>${c > 1 ? c + ' ' : ''}${b.name.replace(/,.*/, '<em>$&</em>')}</b>${k ? `<span>${k}</span>` : ''}</p>`; }).join('') + (game.surge ? `<p class="surge"><b>+${game.surge}% creeps</b><span>Same total coins</span></p>` : '') + `<p class="sky"><b>${sky.name}</b><span>${sky.note}</span><i>${then.name} from wave ${n + left}</i></p>`;
  $('#go').disabled = !resting; $('#towers').textContent = `${game.towers.length}/${MAX_TOWERS}`; $('#count').classList.toggle('low', game.full());
  document.body.classList.toggle('placing', !!placing); $('#tip').innerHTML = placing ? tip(TOWERS[placing]) : '';
  for (const b of document.querySelectorAll('#build button')) b.setAttribute('aria-pressed', b.dataset.id === placing);
  const p = $('#panel'), key = document.activeElement?.closest?.('#panel') && document.activeElement.dataset.key; p.hidden = !picked; document.body.classList.toggle('picked', !!picked || shopping);
  const q = $('#shop'), hold = document.activeElement?.closest?.('#shop') && document.activeElement.dataset.key; q.hidden = !shopping; $('#shopbtn').setAttribute('aria-expanded', shopping); $('#shopbtn i').hidden = !game.bag.length; $('#shopbtn i').textContent = game.bag.length;
  if (shopping) { const y = q.scrollTop; q.innerHTML = shopHtml(game, { armed, look, line: talk, face, price, close: icon('close') }); q.scrollTop = y; if (hold) q.querySelector(`[data-key="${hold}"]`)?.focus({ preventScroll: true }); }
  if (picked) { const y = p.scrollTop; p.innerHTML = panel(picked); p.scrollTop = y; if (key) p.querySelector(`[data-key="${key}"]`)?.focus(); if (shown !== picked) { p.scrollTop = 0; view.reveal(picked, p.getBoundingClientRect().top - 24); } } else if (shown) view.reveal(null);
  shown = picked;
}
// Small screens have no room for descriptions on the build bar, so the chosen tower explains itself where the wave list was.
function tip(d) {
  const short = game.coins < d.cost, range = +(d.range * (1 + (CLANS[clan].mod.range || 0))).toFixed(1);
  return `<h2>${d.name}</h2><p>${d.note}</p><p class="how">${d.type === 'magic' ? 'Magic' : 'Physical'}, ${d.air ? 'hits flyers' : 'ground only'}${d.income ? '' : `, range ${range}`}${d.limit ? `, limit ${d.limit}` : ''}</p>` + (aim && !short ? '<button data-act="buildHere" class="main">Build here</button>' : `<p class="do">${short ? `${d.cost - game.coins} more coins needed` : coarse.matches ? 'Tap a square to see its range' : 'Click a square to build'}</p>`);
}
function panel(t) {
  const d = t.form, paths = PATHS[t.type], s = t.stats, cost = game.levelCost(t), up = LEVELS[t.level], now = LEVELS[t.level - 1];
  const extra = [s.slow && `slows ${Math.round(s.slow * 100)}%`, s.burn && `burns ${Math.round(s.burn * 100)}%`, s.pen && `ignores ${Math.round(s.pen * 100)}% armour`, s.greed && `+${Math.round(s.greed * 100)}% coins`, s.curse && `foes take +${Math.round(s.curse * 100)}% damage`, s.stun && `${Math.round(s.stun * 100)}% stun chance`, d.bossDmg && `+${Math.round(d.bossDmg * 100)}% to bosses`, d.volley && `${d.volley} targets`, d.pierce && `pierces ${d.pierce}`, d.chain && `jumps to ${d.chain}`, d.attack === 'splash' && 'area damage', d.airDmg && `+${Math.round(d.airDmg * 100)}% damage to flyers`, d.drain && d.attack === 'melee' && `+${Math.round(d.drain * 100)}% per hit on the same foe, up to +${Math.round(d.drain * 500)}%`, d.push && 'pushes foes back', d.execute && `finishes foes below ${Math.round(d.execute * 100)}% health`, d.echo && `${Math.round(d.echo * 100)}% chance to attack twice`, d.income && `pays ${d.income} coins each wave`, !d.air && 'cannot hit flyers'].filter(Boolean).join(', ');
  const attrs = Object.entries(ATTRS).map(([k, a]) => { const r = t.ranks[k], max = r >= MAX_RANK, c = game.rankCost(t, k); return `<button class="attr" data-act="enhance" data-id="${k}" data-key="a-${k}" ${max ? 'disabled' : ''}>${attrIcon(k)}<b>${a.name} <em>${r}</em></b><span>${a.gives}</span>${max ? '<span class="price">Max</span>' : price(c, `data-cost="${c}"`)}<u style="--r:${r / MAX_RANK}"></u></button>`; }).join('');
  const slots = t.gear.map((g, i) => `<button data-act="slot" data-id="${i}" data-key="s-${i}" data-slot="${i}" ${g ? `data-item="slot:${i}"` : ''} class="${g ? 'full' : ''}" aria-expanded="${slotOpen === i}">${g ? `${itemIcon(g)}<b>${GEAR[g].name}</b><span>${GEAR[g].text}</span><i>Remove</i>` : `${icon('plus')}<span>Empty slot</span>`}</button>`).join('');
  const wait = game.slotWait(t), more = wait === null ? '' : `<button data-act="openSlot" data-key="open-slot" class="more" ${wait ? 'disabled' : ''}>${icon('plus')}<b>Fourth slot</b>${wait ? `<span>${wait}</span>` : price(EXTRA_SLOT.cost, `data-cost="${EXTRA_SLOT.cost}"`)}</button>`;
  let shop = '';
  if (slotOpen !== null) {
    const can = id => !game.whyNot(id, t, slotOpen), row = (act, key, id, foot, off) => `<button data-act="${act}" data-id="${key}" data-key="${act}-${key}" ${off ? 'disabled' : ''}>${itemIcon(id)}<b>${GEAR[id].name}</b><span>${GEAR[id].text}</span>${foot}</button>`;
    shop = `<section class="choose"><h3>Choose gear <button data-act="slot" data-id="${slotOpen}" data-key="choose-back">Back</button></h3><div class="shop">${game.bag.map((g, i) => can(g) ? row('equip', i, g, '<span class="price">In bag</span>') : '').join('')}${Object.entries(GEAR).filter(([id]) => can(id)).map(([id, g]) => game.gearUnlocked(id) ? row('buy', id, id, price(g.cost, `data-cost="${g.cost}"`)) : row('buy', id, id, `<span class="price">After wave ${g.wave}</span>`, true)).join('')}</div></section>`;
  }
  const gain = up && `+${Math.round((up.dmg / now.dmg - 1) * 100)}% damage, +${Math.round((up.range - now.range) * 100)}% range${up.spd > now.spd ? `, +${Math.round((up.spd - now.spd) * 100)}% attack speed` : ''}`;
  const card = (name, note, i) => `<button data-act="level" data-id="${i}" data-key="p-${i}"><b>${name}</b><span>${note}</span>${price(cost, `data-cost="${cost}"`)}</button>`;
  const road = !up ? '' : `<section class="paths"><h3>Raise to level ${t.level + 1} <small>${gain}</small></h3>${t.path === null ? paths.map((q, i) => card(q.name, q.note, i)).join('') + '<p class="note">Pick one path. It is permanent.</p>' : card(`Final ${paths[t.path].name}`, 'The strongest and grandest form', t.path)}</section>`;
  return `<div class="side"><section class="info"><header>${towerIcon(t.type)}<h2>${t.path === null ? d.name : `${paths[t.path].name}<small>${d.name}</small>`}<small class="pips">Level ${t.level} of ${LEVELS.length} ${LEVELS.map((_, i) => `<i class="${i < t.level ? 'on' : ''}"></i>`).join('')}</small></h2><button data-act="close" data-key="close" aria-label="Close tower panel">${icon('close')}</button></header>
  <dl><div><dt>Damage</dt><dd>${Math.round(s.dmg)}</dd></div><div><dt>Attacks/s</dt><dd>${s.rate.toFixed(2)}</dd></div><div><dt>Range</dt><dd>${s.range.toFixed(1)}</dd></div><div><dt>Critical</dt><dd>${Math.round(s.crit * 100)}%</dd></div></dl>
  <p class="note">${d.type === 'magic' ? 'Magic' : 'Physical'} damage${extra ? ', ' + extra : ''}. <span id="tally"></span></p></section>
  <section class="ops"><div class="modes" role="group" aria-label="Which foe to attack first">${MODES.map((m, i) => `<button data-act="mode" data-id="${i}" data-key="m-${i}" aria-pressed="${t.mode === i}">${m}</button>`).join('')}</div><button class="sell" data-act="sell" data-key="sell">Sell for ${price(game.sellValue(t))}</button></section></div>
  ${shop || `${road}<section class="enh"><h3>Enhance <small>Small extra gains</small></h3><div class="attrs">${attrs}</div></section>`}
  <section class="gear"><h3>Gear <small>${FAMILIES[TOWERS[t.type].family].name}</small></h3><div class="slots">${slots}${more}</div>${game.bag.length ? `<div class="tiles bag">${game.bag.map((id, i) => tile(`bag:${i}`, id, '', { cls: game.whyNot(id, t) ? 'locked' : '' })).join('')}</div><p class="note">Drag an item to a slot, or tap it.</p>` : ''}</section>`;
}
let shown = null; // shown: the tower whose menu is open
let ticked = 0;
function tick() { ticked = 0; // text updates, about ten times a second
  const set = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  set($('#coins'), String(game.coins)); set($('#lives'), String(game.lives));
  $('#gate').classList.toggle('low', game.lives <= 5);
  for (const el of document.querySelectorAll('[data-cost]')) { const poor = +el.dataset.cost > game.coins, b = el.closest('button'); if (b.classList.contains('poor') !== poor) b.classList.toggle('poor', poor); }
  if (match) duel(set);
  const pw = $('#power'), wait = Math.ceil(game.powerCd), ready = game.phase === 'wave' && !wait; if (pw.disabled === ready) pw.disabled = !ready;
  set($('#power span'), wait ? `Ready in ${wait}s` : ready ? 'Ready' : 'Use during a wave'); pw.style.setProperty('--r', 1 - game.powerCd / POWER_WAIT);
  const clock = rest === null ? '' : ` (${Math.ceil(rest)})`, r = game.round; set($('#go'), game.phase !== 'build' ? (r.mini ? 'Mini boss on the road' : 'Wave in progress') : `${r.mini ? 'Fight mini boss' : `Start wave ${r.n}`}${clock}`);
  $('#go').style.setProperty('--r', rest === null || game.phase !== 'build' ? 0 : 1 - rest / REST);
  const boss = game.creeps.find(c => c.b.boss && !c.dead), bar = $('#boss'); if (bar.hidden === !!boss) { bar.hidden = !boss; document.body.classList.toggle('bossy', !!boss); }
  if (boss) { const home = small.matches ? $('#left') : $('#top'); if (bar.parentElement !== home) (small.matches ? $('#go') : $('#top .tools')).before(bar); // on a phone the bar takes the place of the start button, which has no use during a wave
    if (bar.dataset.name !== boss.b.name) { bar.dataset.name = boss.b.name; $('#boss b').innerHTML = boss.b.name.replace(/(,| the | [^ ]+-).*/, '<em>$&</em>'); settleToast(); }
    set($('#boss span'), `${Math.ceil(boss.hp / boss.max * 100)}%`); set($('#boss small'), boss.b.minion ? `Helpers in ${Math.ceil(boss.callT)}s` : ''); bar.style.setProperty('--r', boss.hp / boss.max); bar.style.setProperty('--s', boss.shield > 0 ? boss.shield / boss.shieldFull : 0);
    if (bar.dataset.of !== boss.type) { bar.dataset.of = boss.type; $('#boss i').innerHTML = (boss.b.turn?.at || []).map(k => `<u style="left:${k * 100}%"></u>`).join(''); } }
  if (picked) set($('#tally'), `${picked.kills} kills, ${Math.round(picked.dealt).toLocaleString('en')} damage dealt.`);
}
function duel(set) { // the rival's numbers, the Souls, and which packs can go
  const N = $('#next'), t = rest === null || game.phase !== 'build' ? '' : `Starts in ${Math.ceil(rest)} s`; if ((N.dataset.in || '') !== t) t ? N.dataset.in = t : delete N.dataset.in; if (flat.matches) set($('#wave'), `Wave ${game.phase === 'build' ? game.wave + 1 : game.wave}${t ? `, ${Math.ceil(rest)} s` : ''}`); // a phone on its side has no room for the wave panel
  const r = match.rival; set($('#rival .r1 i'), String(r.lives)); $('#rival').classList.toggle('low', r.lives <= 5); set($('#rival .r2'), `Wave ${r.wave}`); set($('#rival .souls i'), String(Math.floor(game.souls))); set($('#rival .souls em'), `+${flowOf(game.wave).toFixed(1)}/s`);
  for (const b of $('#sends').children) { const id = b.dataset.id, open = packOpen(game, id), w = Math.max(0, packWait(game, id)), off = !open || w > 0 || game.souls < PACKS[id].cost || !!match.over; if (b.disabled !== off) b.disabled = off; b.style.setProperty('--r', w / ARENA.cool); const t = open ? '' : `Wave ${PACKS[id].wave}`; if (b.dataset.wait !== t) { b.dataset.wait = t; b.classList.toggle('shut', !!t); } }
}
const ACT = {
  playMode: id => { chose.mode = id; store.set(MODE, chose); play({ t: 'pick' }); title(); }, home: () => { const k = chose.mode; home(); $(`#modes [data-id=${k}]`).focus({ preventScroll: true }); }, setup: () => title(), playBoard: id => { chose.board = id; store.set(MODE, chose); showMode(); }, playFoe: id => { chose.foe = id; store.set(MODE, chose); showMode(); },
  screen: id => { play({ t: 'pick' }); openScreen(id); }, leave: () => { const k = screen; openScreen(null); showMode(); $(`#${document.body.dataset.screen} .extras [data-id=${k}]`)?.focus({ preventScroll: true }); },
  cardKind: id => { cardsAt.kind = id; cardsAt.sel = null; showScreen(); }, cardClan: id => { cardsAt.clan = id; cardsAt.sel = null; showScreen(); }, card: id => { cardsAt.sel = cardsAt.sel === id ? null : id; play({ t: 'pick' }); showScreen(); $('#lobby .detail').scrollIntoView({ block: 'nearest' }); },
  slotCard: i => { const p = profile.p, { kind, clan: c, sel } = cardsAt, mon = kind === 'monster'; if (!sel) { cardsAt.sel = (mon ? packOf(p) : deckOf(p, c))[i]; return showScreen(); } if (!(mon ? p.monster[sel] : canUse(p, c, sel))) return toast('Get this card first', true); if (mon) p.pack = swap(packOf(p), +i, sel); else p.decks[c] = swap(deckOf(p, c), +i, sel); cardsAt.sel = null; play({ t: 'enhance' }); profile.save(); },
  buyCard: () => { const { kind, sel } = cardsAt, had = profile.p[kind][sel]; if (!buyCard(profile.p, kind, sel)) return toast('Not enough coins', true); play({ t: had ? 'level' : 'loot' }); profile.save(); toast(`${kind === 'tower' ? TOWERS[sel].name : CREEPS[sel].name.split(',')[0]} ${had ? `is now level ${had + 1}` : 'is yours'}`); },
  claim: k => { const [a, b] = k.split(':'), q = claim(profile.p, a, b); if (q) { play({ t: 'bought' }); toast(`Collected ${q.mc} Monster Coins and ${q.tc} Tower Coins`); profile.save(); } },
  toRank: () => { title(); openScreen('rank'); },
  board: id => { rankAt.board = id; follow(); showScreen(); }, boardMap: id => { rankAt.map = id; follow(); showScreen(); }, span: id => { rankAt.span = id; follow(); showScreen(); },
  newRun: () => { $('#dialog').hidden = true; startRun(null); }, shutDialog: () => { stopHunt(); $('#dialog').hidden = true; if (!game) $(step === 'clan' ? '#onward' : '#begin').focus({ preventScroll: true }); }, botInstead: () => { $('#dialog').hidden = true; meetBot('normal'); }, rematch: () => { const r = match?.rival; $('#dialog').hidden = true; if (r?.bot) return meetBot(r.skillId); title(); findRival(); },
  send: id => { if (match && !match.over && send(game, id)) { play({ t: 'pick' }); toast(`Sent: ${PACKS[id].n > 1 ? PACKS[id].n + ' ' : ''}${CREEPS[id].name.split(',')[0]}`); tick(); } },
  buildHere: () => { const at = aim, id = placing; if (at && game.build(id, ...at)) setPlacing(id); },
  place: id => setPlacing(id), close: () => pick(null),
  enhance: id => { if (!game.enhance(picked, id)) toast('Not enough coins', true); },
  slot: i => { i = +i; if (picked.gear[i]) { game.unequip(picked, i); slotOpen = i; } else slotOpen = slotOpen === i ? null : i; rev = -1; },
  buy: id => { if (game.buyGear(id, picked, slotOpen)) slotOpen = null; else toast('Not enough coins', true); },
  openSlot: () => { if (game.openSlot(picked)) toast('Fourth gear slot opened'); else toast('Not enough coins', true); },
  equip: i => { if (game.equipFromBag(+i, picked, slotOpen)) slotOpen = null; },
  shop: () => openShop(!shopping),
  item: src => { // tapping an item: on a tower's panel it goes straight on, in the shop it is picked up
    if (picked) return equip(src, picked);
    if (armed === src) return arm(null);
    look = null; if (src.startsWith('shop') && !game.gearUnlocked(src.slice(5))) talk = say('locked'); arm(src);
  },
  buyItem: id => { if (game.buyItem(id)) talk = say('buy'); else { talk = say('poor'); toast('Not enough coins', true); } rev = -1; },
  sellItem: i => { if (game.sellItem(+i)) { talk = say('sell'); arm(null); } },
  level: i => { if (!game.levelUp(picked, +i)) toast('Not enough coins', true); },
  quality: id => { gfx = id; chosen = true; store.set(GFX, id); view.sharp = 1; stuck = false; was = 0; view.setQuality(id); gfxButtons(); },
  effects: id => { fxl = id; fxChosen = true; store.set(FXL, id); stuck = false; was = 0; view.setEffects(id); gfxButtons(); },
  tunes: id => { tunes = id; store.set(TUNES, id); setMusic(VOLUME[id][1]); for (const b of document.querySelectorAll('[data-act=tunes]')) b.setAttribute('aria-pressed', b.dataset.id === id); },
  power: () => { game.usePower(); }, endless: () => { game.goEndless(); store.set(SAVE, game.serialize()); rest = REST; $('#dialog').hidden = true; toast('Endless mode: hold on as long as you can'); },
  mode: i => game.setMode(picked, +i), sell: () => { const t = picked; pick(null); game.sell(t); },
  go: () => { if (game.startWave()) { paused = false; rest = null; buttons(); } }, pause: () => { if (match) return; paused = !paused; buttons(); },
  speed: () => { if (match) return; speed = speed % 3 + 1; buttons(); }, mute: () => { muted = !muted; setMuted(muted); buttons(); },
  view: () => view.home(), help: () => help(), resumeGame: () => { $('#dialog').hidden = true; paused = false; buttons(); }, again: () => run ? startRun(null) : start(null), menu: () => title(),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && (game || ['help', 'quality', 'effects', 'tunes', 'resumeGame', 'mute', 'home', 'playMode', 'playBoard', 'playFoe', 'screen', 'leave', 'cardKind', 'cardClan', 'card', 'slotCard', 'buyCard', 'claim', 'board', 'boardMap', 'span', 'newRun', 'shutDialog', 'botInstead'].includes(b.dataset.act))) { unlock(); ACT[b.dataset.act](b.dataset.id); } });
function buttons() {
  document.body.classList.toggle('paused', paused); $('#paused span').textContent = coarse.matches ? 'Tap to resume' : 'Click or press Space to resume';
  $('[data-act=pause]').innerHTML = icon(paused ? 'play' : 'pause'); $('[data-act=pause]').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  $('[data-act=speed]').textContent = speed + 'x';
  $('[data-act=mute]').innerHTML = icon(muted ? 'mute' : 'sound'); $('[data-act=mute]').setAttribute('aria-label', soundText()); if ($('.sound')) $('.sound').textContent = soundText();
}
const gfxRow = () => `<div class="modes gfx" role="group" aria-label="Graphics quality">${Object.entries(QUALITY).map(([k, q]) => `<button data-act="quality" data-id="${k}" aria-pressed="${k === gfx}">${q.name}</button>`).join('')}</div>`;
const fxRow = () => `<div class="modes gfx" role="group" aria-label="Effects: smoke, sparks, mist and rain">${Object.entries(EFFECTS).map(([k, q]) => `<button data-act="effects" data-id="${k}" aria-pressed="${k === fxl}">${q.name}</button>`).join('')}</div>`;
const soundText = () => muted ? 'Turn sound on' : 'Turn sound off';
const tuneRow = () => `<div class="modes gfx" role="group" aria-label="Music">${Object.entries(VOLUME).map(([k, v]) => `<button data-act="tunes" data-id="${k}" aria-pressed="${k === tunes}">${v[0]}</button>`).join('')}</div>`;
function gfxButtons() { for (const b of document.querySelectorAll('[data-act=quality]')) b.setAttribute('aria-pressed', b.dataset.id === gfx); for (const b of document.querySelectorAll('[data-act=effects]')) b.setAttribute('aria-pressed', b.dataset.id === fxl); }
function dialog(html) { const d = $('#dialog'); d.innerHTML = `<div>${html}</div>`; d.hidden = false; d.querySelector('.main').focus({ preventScroll: true }); d.scrollTop = 0; }
function help() {
  paused = !!game && !match; buttons(); const choices = `<h3>Graphics</h3>${gfxRow()}<h3>Effects</h3>${fxRow()}<h3>Music</h3>${tuneRow()}<button data-act="mute" class="sound">${soundText()}</button>`; // away from a game the settings come first
  dialog(`${game ? '' : `<h2>Settings</h2>${choices}`}<h2>How to hold the road</h2><ul>${match ? '<li><b>Arena: the match goes on while you read.</b> Coins build towers. Souls send monsters to your rival, and gather by themselves.</li>' : run ? `<li><b>Arcade: later waves score more.</b> Points are safe after every wave. Leaving in the middle of one costs ${LEFT} gate strength.</li>` : ''}<li>Build towers on open squares. Creeps never leave the road.</li><li>Dead creeps drop coins. Sweep the pointer over them (or tap) for 20% extra; otherwise they collect themselves.</li><li>You can own ${MAX_TOWERS} towers, so raise them instead of spreading out. At level 2 a tower takes one of two paths; level 3 is its final form. Attributes and gear add to that.</li><li>${KEEPER.name}, the peddler by the gate, sells gear at any time. Drag an item onto a tower, or tap the item and then the tower. Special items fit one kind of weapon; beaten bosses drop them too. After wave ${EXTRA_SLOT.wave}, a level 3 tower can buy a fourth gear slot for ${EXTRA_SLOT.cost} coins.</li><li>After each round you have ${REST} seconds before the next one starts. Pausing stops the clock.</li><li>The weather turns every ${WEATHER_WAVES} waves and changes the fight a little. The panel on the left shows how.</li><li>Your clan power is free and recharges in ${POWER_WAIT} seconds of battle.</li><li>Armour weakens physical damage and wards weaken magic, so build both. Ash Runners and Ironhoof Rams are fast and shake off slows and roots: meet them with damage and reach.</li><li>Each creep that gets through costs 1 gate strength, a boss 5 and a mini boss 10.</li><li>From wave ${SURGE.from}, each wave brings a random ${SURGE.min * 100} to ${SURGE.max * 100}% more creeps. They share the usual coins of that wave.</li><li>Mini bosses come after waves 10 and 20, the final boss in wave ${WAVES.length}. They are slow but vast, and call helpers from the start of the road every ${SUMMON.every} seconds. If the final boss reaches the gate you lose. Slows, stuns and curses all work on them.</li><li>The second mini boss and the final bosses change the fight when their health falls to the marks on their health bar: ${Object.values(TURNS).map((t, i) => `${CREEPS[Object.keys(TURNS)[i]].name.split(',')[0]} ${t.text.toLowerCase().replace('. ', ' (')}${t.text.includes('. ') ? ')' : ''}`).join('; ')}.</li></ul><p class="keys"><kbd>1</kbd>-<kbd>6</kbd> pick tower <kbd>Q</kbd> clan power <kbd>S</kbd> shop <kbd>Space</kbd> start or pause <kbd>F</kbd> speed <kbd>Esc</kbd> cancel. Drag to pan, right-drag to turn, wheel to zoom.</p>${game ? choices : ''}<button data-act="resumeGame" class="main">${game ? 'Back to the road' : 'Close'}</button>${game ? `<button data-act="menu">${match && !match.over ? 'Give up the match' : 'Quit to Home'}</button>` : ''}`);
}
function finish(won) {
  if (match) return; if (run) { const p = profile.p, n = game.wave - 1, b = p.best[boardKey(map, run.cards)], best = b && b.score === game.score; store.set(RUN, null); return dialog(`<h2>The gate has fallen</h2><p class="score">${game.score.toLocaleString('en')} points</p><p>${n} wave${n === 1 ? '' : 's'} cleared on ${MAPS[map].name}, ${run.cards ? 'with cards' : 'Standard board'}.${best ? ' Your best run here.' : b ? ` Your best here is ${b.score.toLocaleString('en')}.` : ''}</p><p class="paid">Earned ${money('mc', run.paid.mc)} ${money('tc', run.paid.tc)}</p><button data-act="again" class="main">Run again</button><button data-act="toRank">See the ranking</button><button data-act="menu">Home</button>`); }
  store.set(SAVE, null); const best = store.get(BEST) || {}, reached = game.wave; best[bestKey()] = Math.max(best[bestKey()] || 0, reached); store.set(BEST, best);
  dialog(`<h2>${won ? 'The road is yours' : 'The gate has fallen'}</h2><p>${won ? `All ${WAVES.length} waves broken with ${game.lives} of ${START_LIVES} gate strength left.` : `You held until ${reached > WAVES.length ? `endless wave ${reached}` : `wave ${reached} of ${WAVES.length}`}.`}</p><p>${game.kills} creeps felled, ${game.earned.toLocaleString('en')} coins earned.</p>${won ? '<button data-act="endless" class="main">Keep going in endless mode</button>' : ''}<button data-act="again" ${won ? '' : 'class="main"'}>Play ${CLANS[clan].name} again</button><button data-act="setup">Choose another clan or map</button><button data-act="menu">Home</button>`);
}

/* ---------- dragging items ---------- */
const towerNear = (x, y) => { // finds the tower under the pointer, with some room for fingers
  const c = cellAt(x, y), t = view.pickTower(x, y) || (c && game.towerAt(...c)); if (t) return t;
  let best = null, d = 44; for (const o of game.towers) { const [l, q] = view.project(o.x, 0.8, o.z), k = Math.hypot(l - x, q - y); if (k < d) { d = k; best = o; } } return best;
};
function dropAt(x, y) {
  const el = document.elementFromPoint(x, y), s = el?.closest('[data-slot]'); if (s && picked) return { t: picked, slot: +s.dataset.slot };
  if (el?.closest('.tiles.bag, #shop')) return { bag: true };
  if (el?.closest('#panel')) return { t: picked };
  const t = el?.id === 'scene' && towerNear(x, y); return t ? { t } : null;
}
const drag = dragging({
  start: src => { const id = idOf(game, src, picked); if (!id) return false; if (src.startsWith('shop') && !game.gearUnlocked(id)) { toast(`${GEAR[id].name} is on sale after wave ${GEAR[id].wave}`, true); return false; } arm(null); view.fits = { ok: new Set(game.towers.filter(t => !game.whyNot(id, t)).map(t => t.id)), over: null }; document.body.classList.add('dragging'); return true; },
  move: (x, y, src) => {
    const id = idOf(game, src, picked), d = dropAt(x, y), from = src.split(':')[0]; view.fits.over = d?.t?.id ?? null;
    if (d?.bag) return from === 'bag' ? { text: '' } : { ok: true, text: from === 'shop' ? 'Buy into bag' : 'Put in bag' };
    if (!d) return { text: '' };
    const why = from === 'slot' && d.t === picked ? null : game.whyNot(id, d.t, d.slot); return why ? { text: why } : { ok: true, text: PATHS[d.t.type][d.t.path]?.name || TOWERS[d.t.type].name };
  },
  drop: (x, y, src) => {
    const d = dropAt(x, y), [from, k] = src.split(':'); if (!d) return;
    if (d.t) equip(src, d.t, d.slot); else if (from === 'shop') { if (!document.elementFromPoint(x, y).closest(`[data-item="${src}"]`)) ACT.buyItem(k); } else if (from === 'slot') game.unequip(picked, +k);
  },
  end: () => { view.fits = null; document.body.classList.remove('dragging'); rev = -1; },
});
$('#shop').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || drag.active) return; const s = e.target.closest('[data-item]')?.dataset.item; if (s && s !== look) { look = s; $('#detail').innerHTML = detail(game, s, price); } });
$('#shop').addEventListener('pointerleave', () => { if (look && !drag.active) { look = null; $('#detail').innerHTML = detail(game, armed, price); } });

/* ---------- pointer and keys ---------- */
const canvas = $('#scene'); let down = null;
const cellAt = (x, y) => { const g = view.ground(x, y); if (!g) return null; const c = Math.round(g.x / CELL + (COLS - 1) / 2), r = Math.round(g.z / CELL + (ROWS - 1) / 2); return c >= 0 && r >= 0 && c < COLS && r < ROWS ? [c, r] : null; };
function ghostAt(x, y) { const c = cellAt(x, y); if (!c) return view.moveGhost(null); const d = TOWERS[placing], b = TOWERS[placing].range * (1 + (CLANS[clan].mod.range || 0)); view.moveGhost(...c, game.canBuild(...c) && game.coins >= d.cost && !game.full() && !game.atLimit(placing), b); }
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; unlock(); });
canvas.addEventListener('pointermove', e => { const touch = e.pointerType === 'touch'; hover = touch ? null : [e.clientX, e.clientY]; if (!game) return; if (placing && !touch) ghostAt(...hover); const g = view.ground(e.clientX, e.clientY); if (g) game.collectNear(g.x, g.z, 1.3); });
canvas.addEventListener('pointerup', e => {
  if (!game || !down || e.button || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
  const g = view.ground(e.clientX, e.clientY); if (g) game.collectNear(g.x, g.z, 1.8);
  if (armed) { const t = towerNear(e.clientX, e.clientY); if (t) return equip(armed, t); }
  if (!placing && view.pickShop(e.clientX, e.clientY)) return openShop(true);
  if (placing) {
    const c = cellAt(e.clientX, e.clientY), cost = TOWERS[placing].cost; if (!c) return;
    if (e.pointerType === 'touch' && !(aim && aim[0] === c[0] && aim[1] === c[1])) { // first tap: show the tower and its range there
      const ok = game.canBuild(...c) && game.coins >= cost && !game.full() && !game.atLimit(placing); if (!game.towerAt(...c)) ghostAt(e.clientX, e.clientY); aim = ok ? c : null; rev = -1; if (ok) { quiet(); return play({ t: 'pick' }); }
    }
    if (game.build(placing, ...c)) { if (!e.shiftKey || game.coins < cost) setPlacing(placing); }
    else if (game.towerAt(...c)) pick(game.towerAt(...c)); else toast(!game.canBuild(...c) ? 'You cannot build there' : game.full() ? `You have all ${MAX_TOWERS} towers. Raise one, or sell one first` : game.atLimit(placing) ? `You can only have ${TOWERS[placing].limit} of these` : 'Not enough coins', true);
  } else { const c = cellAt(e.clientX, e.clientY); pick(view.pickTower(e.clientX, e.clientY) || (c && game.towerAt(...c)) || null); if (!picked && armed) arm(null); }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#dialog').hidden) { if (e.key === 'Escape' && (game.phase === 'build' || game.phase === 'wave')) ACT.resumeGame(); return; }
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '6') setPlacing(game.deck[k - 1]);
  else if (match && '7890'.includes(k)) ACT.send(match.pack['7890'.indexOf(k)]);
  else if (k === 'escape') armed ? arm(null) : shopping ? openShop(false) : placing ? setPlacing(placing) : pick(null);
  else if (k === 's') ACT.shop();
  else if (k === 'f') ACT.speed();
  else if (k === 'q') ACT.power();
  else if (k === ' ' && !e.target.closest('button')) { e.preventDefault(); game.phase === 'build' ? ACT.go() : ACT.pause(); }
});

/* ---------- loop ---------- */
function events() {
  for (const e of game.events) {
    view.handle(e); play(e); if (e.t === 'power' && !view.calm) { const k = $('#cast'); k.dataset.clan = e.clan; k.classList.remove('on'); void k.offsetWidth; k.classList.add('on'); }
    if (e.t === 'power') done.casts++; if (e.t === 'die' && e.creep.b.boss) done.bosses++; if (e.t === 'level' && e.tower.level === 3) done.finals++;
    if (run && e.t === 'wave') keepRun(true); if (run && e.t === 'cleared') cleared(e);
    if (e.t === 'coin') floatText(e.x, 1, e.z, '+' + e.val, e.byHand ? 'gold bonus' : 'gold');
    if (e.t === 'crit' && e.dmg > 60) floatText(e.x, e.air ? 4 : 1.8, e.z, Math.round(e.dmg) + '!', 'crit');
    if (e.t === 'level') toast(`${PATHS[e.tower.type][e.tower.path].name} reached level ${e.tower.level}`);
    if (e.t === 'loot') { talk = say('loot'); toast(`${e.creep.b.name} dropped ${GEAR[e.id].name}. It is in your bag`); }
    if (e.t === 'wave') danger = e.boss ? CREEPS[e.boss].final ? 2 : 1 : 0; else if (e.t === 'cleared' || e.t === 'won' || e.t === 'lost') danger = 0;
    if (e.t === 'turn') { const { b } = e.creep; toast(`${b.name.split(',')[0]} ${b.turn.text}`, true); }
    if (e.t === 'shatter') toast(`The shield breaks. ${e.creep.b.name.split(' the ')[0]} is stunned`);
    if (e.t === 'wave' && e.boss) toast(`${CREEPS[e.boss].name.split(',')[0]} approaches`, true);
    if (e.t === 'cleared') {
      const what = `${e.mini ? 'Mini boss beaten' : `Wave ${e.n} cleared`}, +${e.bonus} coins`, fresh = !e.mini && Object.values(GEAR).some(g => g.wave === e.n), g = game;
      toast(run ? `${what}, ${game.score.toLocaleString('en')} points` : what); if (run) keepRun(false); else if (!match) store.set(SAVE, game.serialize()); rest = match ? ARENA.rest : REST; if (!run && !match) { tally(); profile.save(); } if (fresh) setTimeout(() => { if (game === g) toast(`${KEEPER.name} has new items`); }, 1800);
    }
    if ((e.t === 'won' || e.t === 'lost') && !match) { if (run) store.set(RUN, null); tally(); profile.save(); const g = game; setTimeout(() => { if (game === g) finish(e.t === 'won'); }, 900); }
  }
  game.events.length = 0;
}
function cleared(e) { // points and coins are safe as soon as a wave is won
  const p = profile.p, one = arcadePay(e.mini ? 0 : 1, e.mini ? 1 : 0), top = !e.mini && e.n === WAVES.length ? { mc: 150, tc: 50 } : { mc: 0, tc: 0 }; for (const k of ['mc', 'tc']) { const n = one[k] + top[k]; p[k] += n; run.paid[k] += n; }
  tally(); if (!e.mini) count(p, 'waves'); count(p, 'reach', e.n); record(p, map, run.cards, { score: game.score, wave: e.n, clan }, run.week); profile.save(); net.post(p);
}
const STEP = 1 / 60;
// A match cannot be stopped: it runs in real time, also behind a dialog, and catches up when the page was hidden.
function duelStep() { if (match.over) return; match.update(STEP); if (game.phase !== 'lost') game.update(STEP); if (rest !== null && game.phase === 'build' && (rest -= STEP) <= 0) { rest = null; game.startWave(); } }
let hidAt = 0; document.addEventListener('visibilitychange', () => {
  if (!match || match.over) return; if (document.hidden) { hidAt = performance.now(); return; } if (!hidAt) return; const away = (performance.now() - hidAt) / 1000; hidAt = 0;
  if (away > 60) { game.events.length = 0; return endMatch('lost'); } for (let t = 0; t < away && !match.over; t += STEP) { duelStep(); if (game.phase === 'build' && rest === null) rest = ARENA.rest; } game.events = game.events.filter(e => ['cleared', 'lost', 'level', 'mail'].includes(e.t)); rev = -1;
});
function advance(dt) { if (!game) return; if (!paused) { acc = Math.min(acc + dt * speed, 0.25); while (acc >= STEP - 1e-6) { if (acc < STEP * 2 - 1e-6) remember(); match ? duelStep() : game.update(STEP); acc -= STEP; } } events();
  if (match?.over && !match.done) { const m = match; m.done = undefined; if (!m.ending) { m.ending = true; setTimeout(() => { if (match === m) endMatch(m.over); }, 900); } }
  if (!match && rest !== null && !paused && game.phase === 'build' && $('#dialog').hidden && (rest -= dt) <= 0) { rest = null; game.startWave(); events(); }
  if (game.rev !== rev && !drag.active) { render(); tick(); } else if ((ticked += dt) > 0.09) tick(); }
let then = performance.now();
// The rules move in steps of 1/60 s, screens show 60, 90 or 120 pictures a second. Walkers and shots are drawn between the last two steps, so they glide instead of hopping.
function remember() { for (const c of game.creeps) { c.px = c.x; c.pz = c.z; c.pd = c.d; } for (const s of game.shots) { s.px = s.x; s.pz = s.z; s.pp = s.p; } }
const real = []; let kept = 0; const mid = (a, b, k) => a + (b - a) * k;
function between(k) { kept = 0; for (const c of game.creeps) if (c.px !== undefined && Math.abs(c.px - c.x) + Math.abs(c.pz - c.z) < 1.5) { const r = real[kept++] ??= {}; r.o = c; r.x = c.x; r.z = c.z; r.d = c.d; c.x = mid(c.px, c.x, k); c.z = mid(c.pz, c.z, k); c.d = mid(c.pd, c.d, k); }
  for (const s of game.shots) if (s.px !== undefined) { const r = real[kept++] ??= {}; r.o = s; r.x = s.x; r.z = s.z; r.d = undefined; r.p = s.p; s.x = mid(s.px, s.x, k); s.z = mid(s.pz, s.z, k); s.p = mid(s.pp, s.p, k); } }
function restore() { for (let i = 0; i < kept; i++) { const r = real[i], o = r.o; o.x = r.x; o.z = r.z; if (r.d === undefined) o.p = r.p; else o.d = r.d; r.o = null; } kept = 0; }
// Keeps the game smooth. First it lowers the resolution a little, and checks that this helped; then it steps the effects and the graphics down in turn, but never one that the player has set.
let slow = 0, seen = 0, sum = 0, was = 0, stuck = false;
function watch(ms) {
  if (stuck || document.hidden || ms > 400) return;
  seen++; sum += ms; if (ms > 21) slow++; if (seen < 90) return;
  const mean = sum / seen, late = slow > 40; slow = seen = sum = 0;
  if (was) { if (mean > was * 0.94) { view.sharpness(was0); stuck = !lower(); was = 0; return; } was = 0; } // no gain: the picture was not the problem (or the phone is saving power)
  if (!late) return;
  if (view.sharp > 0.75) { was = mean; was0 = view.sharp; view.sharpness(view.sharp * 0.87); } else stuck = !lower();
}
let was0 = 1;
const DOWN = ['low', 'low', 'medium'], rank = id => ['low', 'medium', 'high'].indexOf(id);
function lower() { // false when nothing is left to lower
  const fx = fxChosen ? 0 : rank(fxl), g = chosen ? 0 : rank(gfx); if (!fx && !g) return false;
  if (fx >= g) { fxl = DOWN[fx]; view.setEffects(fxl); } else { gfx = DOWN[g]; view.sharp = 1; view.setQuality(gfx); }
  gfxButtons(); return true;
}
// Screens tick at an even pace even when the clock says 16 then 17 ms; following the jitter would make walkers stutter.
const even = ms => { const n = Math.round(ms / (1000 / 60)); return n && Math.abs(ms - n * 1000 / 60) < 3.5 ? n * 1000 / 60 : ms; };
for (const t of ['pointerdown', 'click', 'keydown']) addEventListener(t, unlock, true); document.addEventListener('visibilitychange', () => silence(document.hidden)); // phones stop sound after a call or a lock
setEar((x, z) => { const p = view.project(x, 0, z)[0] / innerWidth * 2 - 1; return [Math.max(-0.8, Math.min(0.8, p * 0.8)), Math.abs(p) > 1.3 ? 0.5 : 1]; });
function score() { // which music fits: the dance on the title screen and every third stretch of rounds, the march otherwise, and the chase while a boss is on the road
  if (!game) return music('meadow', 0.8); if (game.phase === 'won' || game.phase === 'lost') return music(null);
  const calm = paused ? 0.45 : 1; danger ? music('boss', 1.4 * calm, danger > 1 ? 1.06 : 1) : music(game.wave % 9 > 5 ? 'meadow' : 'road', calm);
}
function frame(now) { watch(now - then); const dt = Math.min(0.1, even(now - then) / 1000); then = now; if (!game && show.game) { view.draw(show.game, show.update(dt), true); score(); return requestAnimationFrame(frame); } advance(dt); if (game) between(Math.min(1, acc / STEP)); try { view.draw(game, paused && game ? 0 : dt, !paused); } finally { restore(); } if (view.thunder && !paused) play({ t: 'thunder' }); ambience(game && !paused ? game.weather : null, air.uRain.value); score(); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (document.hidden && game && !match && (game.phase === 'wave' || rest !== null)) { paused = true; buttons(); } });

for (const [k, n] of [['help', 'help'], ['view', 'view']]) for (const b of document.querySelectorAll(`[data-act=${k}]`)) b.innerHTML = icon(n);
$('#gate').insertAdjacentHTML('afterbegin', icon('heart')); $('#shopbtn').insertAdjacentHTML('afterbegin', icon('bag')); $('#count').insertAdjacentHTML('afterbegin', icon('tower')); $('#purse').insertAdjacentHTML('afterbegin', coinIcon);
buttons(); home(); document.body.classList.remove('loading'); requestAnimationFrame(frame);
photos.then(() => net.open(profile, refresh)).then(() => { const d = store.get(DUEL), p = profile.p; if (!d || match) return; store.set(DUEL, null); p.elo = Math.max(0, p.elo + eloShift(p.elo, Number.isFinite(d.elo) ? d.elo : 1000, false)); p.lose++; profile.save(); net.post(p); toast('You left a live match, and it counts as a defeat', true); }); setInterval(() => { if (!game) profile.tick(); }, 60000);
addEventListener('keydown', e => { if (e.key !== 'Escape' || game || !$('#dialog').hidden) return; if (screen) ACT.leave(); else if (document.body.dataset.screen === 'title') $('#back').click(); });
window.cinderroad = { show, get match() { return match; }, get run() { return run; }, profile, net, get game() { return game; }, photos, view, advance, play, model: makeCreep }; // for testing in the console
