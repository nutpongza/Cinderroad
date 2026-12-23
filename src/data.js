// All tunable game content lives here: map, clans, towers, creeps, waves, gear.

export const COLS = 22, ROWS = 14, CELL = 2;
export const cellX = c => (c - (COLS - 1) / 2) * CELL;
export const cellZ = r => (r - (ROWS - 1) / 2) * CELL;

// Road corners, in [column, row] cells. First point is the cave, last is the gate.
export const ROAD = [[-1, 2], [6, 2], [6, 6], [2, 6], [2, 11], [9, 11], [9, 3], [14, 3], [14, 10], [18, 10], [18, 5], [21, 5]];
// Cells that hold scenery and cannot be built on.
export const BLOCKED = [[0, 0], [3, 0], [12, 0], [20, 1], [21, 2], [0, 4], [4, 8], [0, 9], [0, 12], [12, 13], [6, 13], [16, 1], [11, 8], [16, 13], [20, 12], [21, 9], [17, 3], [12, 5]];

export const START_COINS = 220, START_LIVES = 20;

// Attribute enhancement: each rank costs more than the last.
export const MAX_RANK = 10;
export const ATTRS = {
  might: { name: 'Might', gives: '+18% damage', icon: 'sword' },
  swift: { name: 'Swiftness', gives: '+8% attack speed', icon: 'bolt' },
  sight: { name: 'Sight', gives: '+4% range', icon: 'eye' },
  fate: { name: 'Fate', gives: '+4% critical chance', icon: 'star' },
};
// Total ranks at which a tower ascends (bigger model, +25% damage each time).
export const ASCEND = [6, 14];

// attack: shot = homing projectile, splash = projectile that bursts, chain = jumping beam,
//         pierce = line shot, pulse = hits everything around the tower, melee = single close hit
export const TOWERS = {
  moonbow: { clan: 'elf', name: 'Moonbow Archer', cost: 70, dmg: 11, rate: 1.5, range: 8, type: 'physical', attack: 'shot', air: true, note: 'Fast arrows at one target' },
  thorn: { clan: 'elf', name: 'Thorn Grove', cost: 90, dmg: 8, rate: 0.9, range: 5.5, type: 'physical', attack: 'pulse', air: false, slow: 0.35, note: 'Roots slow everything nearby' },
  star: { clan: 'elf', name: 'Starcaller', cost: 140, dmg: 24, rate: 0.75, range: 7.5, type: 'magic', attack: 'chain', chain: 3, air: true, note: 'Starlight jumps between 3 foes' },
  longwatch: { clan: 'elf', name: 'Longwatch', cost: 190, dmg: 88, rate: 0.4, range: 13, type: 'physical', attack: 'pierce', pierce: 3, air: true, note: 'Huge range, pierces 3 foes' },

  crossbow: { clan: 'human', name: 'Crossbow Post', cost: 65, dmg: 21, rate: 1.05, range: 7.5, type: 'physical', attack: 'shot', air: true, note: 'Cheap and dependable' },
  lancer: { clan: 'human', name: 'Lancer Guard', cost: 120, dmg: 70, rate: 0.85, range: 4.2, type: 'physical', attack: 'melee', air: false, curse: 0.15, note: 'Hits hard, foes take +15% damage' },
  chapel: { clan: 'human', name: 'Dawn Chapel', cost: 130, dmg: 30, rate: 0.85, range: 7, type: 'magic', attack: 'shot', air: true, aura: { dmg: 0.18 }, note: 'Nearby towers deal +18% damage' },
  mortar: { clan: 'human', name: 'Siege Mortar', cost: 150, dmg: 60, rate: 0.45, range: 10, type: 'physical', attack: 'splash', splash: 2.6, air: false, note: 'Long-range blast' },

  hurler: { clan: 'ogre', name: 'Rock Hurler', cost: 80, dmg: 36, rate: 0.65, range: 7.5, type: 'physical', attack: 'splash', splash: 1.8, air: true, note: 'Boulders with a small blast' },
  brute: { clan: 'ogre', name: 'Club Brute', cost: 110, dmg: 55, rate: 0.7, range: 4, type: 'physical', attack: 'pulse', air: false, stun: 0.12, note: 'Slams the ground, can stun' },
  drum: { clan: 'ogre', name: 'War Drum', cost: 120, dmg: 20, rate: 0.8, range: 5.5, type: 'magic', attack: 'pulse', air: true, aura: { spd: 0.2 }, note: 'Nearby towers attack 20% faster' },
  furnace: { clan: 'ogre', name: 'Furnace Belcher', cost: 160, dmg: 43, rate: 0.9, range: 6.5, type: 'magic', attack: 'splash', splash: 1.7, air: true, burn: 0.6, note: 'Fireballs that keep burning' },

  wisp: { clan: 'veil', name: 'Wisp Lantern', cost: 75, dmg: 18, rate: 1.2, range: 7, type: 'magic', attack: 'shot', air: true, note: 'Quick soul bolts' },
  bone: { clan: 'veil', name: 'Bone Ballista', cost: 110, dmg: 46, rate: 0.5, range: 9.5, type: 'physical', attack: 'pierce', pierce: 3, air: true, note: 'Pierces 3 foes in a line' },
  hex: { clan: 'veil', name: 'Hex Idol', cost: 120, dmg: 16, rate: 0.7, range: 7, type: 'magic', attack: 'splash', splash: 2, air: true, slow: 0.2, curse: 0.2, note: 'Slows, foes take +20% damage' },
  reaper: { clan: 'veil', name: 'Soul Reaper', cost: 150, dmg: 35, rate: 0.8, range: 4.4, type: 'magic', attack: 'pulse', air: true, greed: 0.3, note: 'Sweeps all nearby, +30% coins' },
};

export const CLANS = {
  elf: { name: 'Elf', house: 'Court of Silverbough', perk: '+10% critical chance, +8% range', style: 'Precise and long-ranged', color: '#7fd6bd', mod: { crit: 0.10, range: 0.08 } },
  human: { name: 'Human', house: 'Free Holds of Marrowick', perk: '+15% coins from every kill', style: 'Balanced and wealthy', color: '#e9b949', mod: { coin: 0.15 } },
  ogre: { name: 'Ogre', house: 'Clan Mudtooth', perk: '+20% damage', style: 'Short reach, heavy blasts', color: '#e5733f', mod: { dmg: 0.2 } },
  veil: { name: 'Devil & Ghost', house: 'The Hollow Choir', perk: 'Ignores 30% of armour and ward', style: 'Curses and drains', color: '#b58cf0', mod: { pen: 0.3 } },
};
for (const id in CLANS) CLANS[id].towers = Object.keys(TOWERS).filter(t => TOWERS[t].clan === id);

// Gear: three slots per tower.
export const GEAR = {
  whetstone: { name: 'Whetstone', cost: 60, wave: 0, text: '+20% damage', dmg: 0.2 },
  cord: { name: 'Swift Cord', cost: 60, wave: 0, text: '+15% attack speed', spd: 0.15 },
  lens: { name: 'Glass Lens', cost: 50, wave: 0, text: '+12% range', range: 0.12 },
  tooth: { name: 'Lucky Tooth', cost: 70, wave: 0, text: '+10% critical chance', crit: 0.1 },
  frost: { name: 'Frost Shard', cost: 180, wave: 7, text: 'Hits slow by 25%', slow: 0.25 },
  ember: { name: 'Ember Core', cost: 200, wave: 7, text: 'Hits burn for 35% damage', burn: 0.35 },
  charm: { name: "Miner's Charm", cost: 160, wave: 7, text: '+40% coins from its kills', greed: 0.4 },
  awl: { name: 'Black Awl', cost: 190, wave: 7, text: 'Ignores half of armour and ward', pen: 0.5 },
  storm: { name: 'Storm Heart', cost: 480, wave: 15, text: '25% chance to arc to 3 foes', arc: 0.25 },
  knuckle: { name: "Giant's Knuckle", cost: 450, wave: 15, text: '+65% damage, -10% speed', dmg: 0.65, spd: -0.1 },
  glass: { name: 'Hasteglass', cost: 460, wave: 15, text: '+45% attack speed', spd: 0.45 },
  crown: { name: 'Cinder Crown', cost: 650, wave: 15, text: '+35% damage, +15% speed and critical chance', dmg: 0.35, spd: 0.15, crit: 0.15 },
};
export const SLOTS = 3;

// hp and coin are multipliers on the wave's base values.
export const CREEPS = {
  rat: { name: 'Gutter Rats', hp: 0.55, speed: 3.6, coin: 0.6, armor: 0, ward: 0, size: 0.75 },
  wolf: { name: 'Grey Wolves', hp: 0.8, speed: 4.6, coin: 0.9, armor: 0, ward: 0, size: 1, tag: 'Fast' },
  boar: { name: 'Bristle Boars', hp: 1.7, speed: 2.7, coin: 1.5, armor: 0.25, ward: 0, size: 1.05 },
  raven: { name: 'Carrion Ravens', hp: 0.7, speed: 3.7, coin: 1, armor: 0, ward: 0, air: true, size: 1 },
  spider: { name: 'Brood Spiders', hp: 0.9, speed: 3.2, coin: 0.8, armor: 0, ward: 0.1, split: 2, size: 1, tag: 'Splits' },
  spiderling: { name: 'Spiderlings', hp: 0.25, speed: 4.2, coin: 0.15, armor: 0, ward: 0, size: 0.5 },
  bat: { name: 'Cave Bats', hp: 0.5, speed: 4.7, coin: 0.6, armor: 0, ward: 0, air: true, size: 0.8 },
  stag: { name: 'Blighted Stags', hp: 1.2, speed: 4.9, coin: 1.1, armor: 0.1, ward: 0.1, size: 1.1, tag: 'Fast' },
  scorpion: { name: 'Iron Scorpions', hp: 1.4, speed: 2.7, coin: 1.4, armor: 0.55, ward: 0, size: 1.1 },
  serpent: { name: 'Marsh Serpents', hp: 1.9, speed: 2.9, coin: 1.6, armor: 0.1, ward: 0.2, regen: 0.025, size: 1.1, tag: 'Heals' },
  raider: { name: 'Ogre Raiders', hp: 2.6, speed: 2.2, coin: 2.2, armor: 0.3, ward: 0, size: 1.3 },
  ghost: { name: 'Lost Ghosts', hp: 0.9, speed: 3, coin: 1.2, armor: 0.7, ward: 0, size: 1 },
  outcast: { name: 'Elf Outcasts', hp: 1, speed: 4, coin: 1.2, armor: 0, ward: 0.5, size: 1 },
  oathless: { name: 'Oathless Knights', hp: 1.8, speed: 2.6, coin: 1.7, armor: 0.55, ward: 0.1, size: 1.1 },
  imp: { name: 'Cinder Imps', hp: 0.9, speed: 3.9, coin: 1, armor: 0, ward: 0.6, size: 0.85 },
  // Bosses
  greymaw: { name: 'Old Greymaw', boss: true, hp: 16, speed: 2.1, coin: 14, armor: 0.1, ward: 0.1, size: 2 },
  gorrund: { name: 'Gorrund Twice-Fed', boss: true, hp: 19, speed: 1.9, coin: 16, armor: 0.35, ward: 0.1, size: 2.2 },
  skitter: { name: 'Queen Skitter', boss: true, hp: 18, speed: 2.2, coin: 16, armor: 0.2, ward: 0.2, split: 10, size: 2.3, tag: 'Splits' },
  aldous: { name: 'Ser Aldous the Oathless', boss: true, hp: 19, speed: 2, coin: 18, armor: 0.55, ward: 0.25, size: 2 },
  wyrm: { name: 'The Drowned Wyrm', boss: true, hp: 20, speed: 2, coin: 20, armor: 0.25, ward: 0.35, regen: 0.004, size: 2.4, tag: 'Heals' },
  vorrakh: { name: 'Vorrakh, the Pale Antler', boss: true, final: true, hp: 17, speed: 1.75, coin: 30, armor: 0.4, ward: 0.4, size: 2.8 },
};

// Each wave: groups of [creep, count, seconds between spawns]
export const WAVES = [
  [['rat', 10, 0.9]],
  [['wolf', 9, 0.9]],
  [['rat', 10, 0.6], ['boar', 4, 1.4]],
  [['raven', 9, 0.9]],
  [['wolf', 6, 0.8], ['greymaw', 1, 1]],
  [['spider', 10, 0.9]],
  [['raider', 7, 1.6]],
  [['ghost', 12, 0.9]],
  [['bat', 20, 0.45]],
  [['boar', 8, 0.9], ['gorrund', 1, 1]],
  [['stag', 13, 0.7]],
  [['outcast', 14, 0.7]],
  [['scorpion', 12, 1]],
  [['raven', 10, 0.6], ['ghost', 8, 0.8]],
  [['spider', 10, 0.7], ['skitter', 1, 1]],
  [['oathless', 13, 0.9]],
  [['imp', 20, 0.5]],
  [['serpent', 12, 1]],
  [['wolf', 14, 0.4], ['stag', 12, 0.5]],
  [['oathless', 8, 0.9], ['aldous', 1, 1]],
  [['bat', 24, 0.35], ['raven', 10, 0.5]],
  [['raider', 16, 0.9]],
  [['ghost', 14, 0.5], ['imp', 12, 0.5]],
  [['scorpion', 12, 0.7], ['outcast', 12, 0.5]],
  [['serpent', 8, 0.9], ['wyrm', 1, 1]],
  [['spider', 24, 0.45]],
  [['stag', 24, 0.4]],
  [['raider', 10, 0.8], ['oathless', 14, 0.7]],
  [['imp', 14, 0.4], ['ghost', 14, 0.4], ['raven', 12, 0.4]],
  [['oathless', 8, 0.7], ['raider', 6, 0.8], ['vorrakh', 1, 2]],
];

// Difficulty curve (n = 1..30)
export const waveHp = n => 19 * (1 + 0.18 * (n - 1) + 0.01 * (n - 1) ** 2) * 1.04 ** (n - 1);
export const waveCoin = n => 7 + 0.9 * n;
export const waveBonus = n => 20 + 5 * n;
