// The peddler's shop panel, the bag, and dragging items. main.js supplies the game and decides what a drop means.
import { GEAR, FAMILIES, CLANS, TOWERS } from './data.js';
import { itemIcon } from './icons.js';

export const KEEPER = { name: 'Tamsin Quill', job: 'Peddler by the gate' };
const LINES = {
  hello: ['Roads end. Prices do not.', 'Buy it now, or read about it on your gravestone.', 'Everything here worked for the last owner. Mostly.', 'You hold the gate, I hold the stock. Fair split.'],
  buy: ['That one has teeth. Mind your fingers.', 'Sold. No returns once it is on fire.', 'A fine choice. I say that every time.'],
  sell: ['I will find it a new home.', 'Half price, since I like you.'],
  poor: ['Come back when that purse is heavier.', 'Coins first, friend.'],
  locked: ['Still on the cart. Survive a bit longer.'],
  loot: ['Where did you get that? Never mind, do not tell me.'],
};
export const say = kind => { const l = LINES[kind]; return l[Math.floor(Math.random() * l.length)]; };

export const clanFamilies = clan => Object.keys(FAMILIES).filter(f => CLANS[clan].towers.some(t => TOWERS[t].family === f));
const fits = id => GEAR[id].family ? `Only for ${FAMILIES[GEAR[id].family].name.toLowerCase()}` : 'Fits any weapon';
export function tile(src, id, foot, { cls = '', act = 'item', extra = '' } = {}) {
  return `<button class="tile ${cls}" data-act="${act}" data-id="${src}" data-item="${src}" data-key="i-${src}" aria-label="${GEAR[id].name}. ${GEAR[id].text}. ${fits(id)}" ${extra}>${itemIcon(id)}${foot}</button>`;
}
export const idOf = (game, src, picked) => { const [from, k] = src.split(':'); return from === 'shop' ? k : from === 'bag' ? game.bag[k] : picked?.gear[k]; };

export function detail(game, src, price) {
  const id = src && idOf(game, src); if (!id) return '<p class="note">Drag an item onto a tower. Or tap an item, then tap a tower.</p>';
  const g = GEAR[id], bag = src.startsWith('bag'), open = game.gearUnlocked(id), names = g.family && CLANS[game.clan].towers.filter(t => TOWERS[t].family === g.family).map(t => TOWERS[t].name).join(', ');
  return `<h3>${g.name}<small>${bag ? 'In your bag' : g.family ? 'Special item' : ''}</small></h3><p>${g.text}</p><p class="note">${fits(id)}${names ? `: ${names}` : ''}.</p>${bag ? `<button data-act="sellItem" data-id="${src.split(':')[1]}" data-key="do">Sell for ${price(game.itemValue(id))}</button>` : open ? `<button data-act="buyItem" data-id="${id}" data-key="do">Buy into bag ${price(g.cost, `data-cost="${g.cost}"`)}</button>` : `<p class="note">On sale after wave ${g.wave}.</p>`}`;
}
export function shopHtml(game, { armed, look, line, face, price, close }) {
  const fams = clanFamilies(game.clan), cost = id => game.gearUnlocked(id) ? price(GEAR[id].cost, `data-cost="${GEAR[id].cost}"`) : `<span class="price lock">Wave ${GEAR[id].wave}</span>`;
  const grid = ids => `<div class="tiles">${ids.map(id => tile(`shop:${id}`, id, cost(id), { cls: game.gearUnlocked(id) ? '' : 'locked', extra: `aria-pressed="${armed === `shop:${id}`}"` })).join('')}</div>`, all = Object.keys(GEAR);
  return `<section><header class="keeper">${face ? `<img src="${face}" alt="">` : ''}<div><h2>${KEEPER.name}<small>${KEEPER.job}</small></h2><p class="say">${line}</p></div><button data-act="shop" data-key="close" aria-label="Close shop">${close}</button></header>
  <div id="detail">${detail(game, look || armed, price)}</div></section>
  <section><div class="mybag${game.bag.length ? '' : ' none'}"><h3>Your bag <small>Drop items here to keep them</small></h3><div class="tiles bag">${game.bag.map((id, i) => tile(`bag:${i}`, id, '', { extra: `aria-pressed="${armed === `bag:${i}`}"` })).join('') || '<p class="note">Empty. Bosses you beat drop special items here.</p>'}</div></div>
  <div class="stock"><h3>Gear <small>Any weapon</small></h3>${grid(all.filter(id => !GEAR[id].family))}</div></section>
  <section><div class="stock"><h3>Special items <small>One kind of weapon each</small></h3><div class="fams">${fams.map(f => `<div><p>${FAMILIES[f].name}</p>${grid(all.filter(id => GEAR[id].family === f))}</div>`).join('')}</div></div></section>`;
}

// Turns any [data-item] tile into something you can drag with a mouse, pen or finger.
export function dragging({ start, move, drop, end }) {
  let from = null, ghost = null, on = false, skip = false;
  const stop = () => { if (on) end(); from = null; on = false; ghost?.remove(); ghost = null; };
  addEventListener('pointerdown', e => { skip = false; const b = e.target.closest?.('[data-item]'); if (!b || e.button || from) return; from = { src: b.dataset.item, id: e.pointerId, x: e.clientX, y: e.clientY, art: b.querySelector('.art') }; });
  addEventListener('pointermove', e => {
    if (!from || e.pointerId !== from.id) return;
    if (!on) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 7) return;
      skip = true; if (!start(from.src)) { from = null; return; }
      on = true; ghost = document.createElement('div'); ghost.id = 'drag'; ghost.append(from.art.cloneNode(true), document.createElement('span')); document.body.append(ghost);
    }
    ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; const m = move(e.clientX, e.clientY, from.src), t = ghost.lastChild; if (t.textContent !== m.text) t.textContent = m.text; ghost.className = m.ok ? 'ok' : m.text ? 'no' : '';
  });
  addEventListener('pointerup', e => { if (!from || e.pointerId !== from.id) return; const s = from.src, was = on; stop(); if (was) drop(e.clientX, e.clientY, s); setTimeout(() => { skip = false; }); });
  addEventListener('pointercancel', e => { if (from?.id === e.pointerId) stop(); });
  addEventListener('blur', stop); addEventListener('keydown', e => { if (e.key === 'Escape' && on) { e.stopImmediatePropagation(); stop(); } }, true);
  addEventListener('click', e => { if (skip) { skip = false; e.stopPropagation(); e.preventDefault(); } }, true); // the click that ends a drag is not a tap
  return { get active() { return on; } };
}
