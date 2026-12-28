// Pictures in the menus: photographs of the game's own towers and of items modelled for it, all on one sheet (see tools/icons.mjs).
import { GEAR, TOWERS } from './data.js';
import { COLS, ROWS, PICTURES } from './pictures.js';
const at = id => { const i = PICTURES.indexOf(id); return `--x:${(i % COLS / (COLS - 1) * 100).toFixed(3)}%;--y:${(Math.floor(i / COLS) / (ROWS - 1) * 100).toFixed(3)}%`; };
const pic = (id, cls) => `<x-art class="art ${cls}" style="${at(id)}" aria-hidden="true"></x-art>`;
export const itemIcon = id => pic(id, `t${GEAR[id].family ? 's' : { 0: 0, 7: 1, 15: 2 }[GEAR[id].wave] ?? 2}`);
export const towerIcon = id => pic(id, TOWERS[id].type);
export const creepIcon = id => pic(id, 'creep');
export const attrIcon = id => pic(id, 'attrib');
export const coinIcon = pic('coin', 'coin');
