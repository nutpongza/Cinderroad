// All tunable game content lives here: map, clans, towers, creeps, waves, gear.

export const COLS = 22, ROWS = 14, CELL = 2;
export const cellX = c => (c - (COLS - 1) / 2) * CELL;
export const cellZ = r => (r - (ROWS - 1) / 2) * CELL;

// Roads are lists of corners in [column, row] cells, from cave to gate. Two roads means two caves.
// blocked: cells that hold scenery. river: a stream (water or lava) that cannot be built on; the road bridges it.
// hp scales creep health so that short or forked roads stay fair. stage: where the title screen shows the towers.
export const MAPS = {
  vale: {
    name: 'Winding Vale', boss: 'vorrakh', level: 'Normal', note: 'One long road with plenty of bends to cover.', hp: 1.6, crowd: 0.8, stage: [-14.2, 5.6],
    roads: [[[-1, 2], [6, 2], [6, 6], [2, 6], [2, 11], [9, 11], [9, 3], [14, 3], [14, 10], [18, 10], [18, 5], [21, 5]]],
    blocked: [[0, 0], [3, 0], [12, 0], [20, 1], [21, 2], [0, 4], [8, 10], [0, 9], [0, 12], [12, 13], [6, 13], [16, 1], [11, 8], [16, 13], [20, 12], [21, 9], [17, 3], [12, 5]],
  },
  bridges: {
    name: 'Three Bridges', boss: 'ithrune', level: 'Easy', note: 'The longest road. A river splits your building ground.', hp: 1.35, crowd: 1.5, stage: [-15.4, 5.4],
    roads: [[[-1, 2], [19, 2], [19, 6], [2, 6], [2, 11], [21, 11]]],
    blocked: [[0, 0], [5, 0], [15, 0], [21, 0], [0, 4], [21, 4], [0, 8], [21, 8], [16, 13], [4, 13], [7, 4], [16, 9]],
    river: { kind: 'water', width: 1.7, pts: [[9, -22], [11, -6], [10, 0], [11, 4], [10, 8], [11, 13], [10, 18], [12, 32]] },
  },
  twin: {
    name: 'Twin Caves', boss: 'grull', level: 'Hard', note: 'Creeps pour from two caves and meet near the gate.', hp: 1.5, crowd: 0.1, early: 0.8, stage: [-0.6, 1.4],
    roads: [[[-1, 2], [4, 2], [4, 5], [9, 5], [9, 1], [14, 1], [14, 6], [18, 6], [18, 10], [21, 10]], [[-1, 11], [4, 11], [4, 8], [9, 8], [9, 12], [14, 12], [14, 6], [18, 6], [18, 10], [21, 10]]],
    blocked: [[0, 0], [6, 0], [17, 0], [21, 1], [0, 6], [1, 7], [21, 7], [0, 13], [6, 13], [17, 13], [21, 13], [16, 3], [16, 9], [20, 4], [6, 3], [6, 10]],
  },
  pass: {
    name: 'Cinder Pass', boss: 'azhgar', level: 'Brutal', note: 'The road crosses itself beside a river of fire. Little room to build.', hp: 2.0, crowd: 1, stage: [-18.4, 5],
    roads: [[[-1, 4], [13, 4], [13, 10], [6, 10], [6, 1], [18, 1], [18, 7], [21, 7]]],
    blocked: [[0, 0], [3, 1], [0, 2], [2, 6], [21, 1], [20, 3], [21, 10], [0, 12], [4, 12], [20, 13], [9, 12], [10, 2], [15, 3], [8, 8], [12, 13], [19, 10], [16, 5], [4, 8]],
    river: { kind: 'lava', width: 1.7, pts: [[20, 34], [17, 19], [16, 13], [16, 9], [14.5, 7], [11.5, 7], [9.6, 6.4]] },
  },
};

export const START_COINS = 220, START_LIVES = 20;

// Attribute enhancement: each rank costs more than the last.
export const MAX_RANK = 10;
export const ATTRS = {
  might: { name: 'Might', gives: '+18% damage', icon: 'sword' },
  swift: { name: 'Swiftness', gives: '+8% attack speed', icon: 'bolt' },
  sight: { name: 'Sight', gives: '+4% range', icon: 'eye' },
  fate: { name: 'Fate', gives: '+4% critical chance', icon: 'star' },
};
// Tower levels. cost is a share of the tower's own price; dmg multiplies its damage. Level 2 also picks a path.
export const LEVELS = [{ cost: 0, dmg: 1, spd: 0, range: 0 }, { cost: 1.2, dmg: 1.7, spd: 0, range: 0.04 }, { cost: 2.6, dmg: 2.9, spd: 0.15, range: 0.08 }];
export const MAX_TOWERS = 12;
export const REST = 20; // seconds between rounds before the next one starts by itself

// attack: shot = homing projectile, splash = projectile that bursts, chain = jumping beam,
//         volley = arrows at several foes at once, pierce = line shot, pulse = hits everything around the tower, melee = single close hit
// Specials: airDmg = bonus against flyers, income = coins after each wave, limit = most you can own,
//           push = knocks foes back along the road, execute = finishes foes below this share of health
export const TOWERS = {
  moonbow: { clan: 'elf', family: 'bow', name: 'Moonbow Archer', cost: 70, dmg: 11, rate: 1.5, range: 8, type: 'physical', attack: 'shot', air: true, note: 'Fast arrows at one target' },
  thorn: { clan: 'elf', family: 'wild', name: 'Thorn Grove', cost: 90, dmg: 12, rate: 0.9, range: 5.5, type: 'physical', attack: 'pulse', air: false, slow: 0.35, note: 'Roots slow everything nearby' },
  star: { clan: 'elf', family: 'magic', name: 'Starcaller', cost: 140, dmg: 24, rate: 0.75, range: 7.5, type: 'magic', attack: 'chain', chain: 3, air: true, note: 'Starlight jumps between 3 foes' },
  longwatch: { clan: 'elf', family: 'bow', name: 'Longwatch', cost: 190, dmg: 88, rate: 0.4, range: 13, type: 'physical', attack: 'pierce', pierce: 3, air: true, note: 'Huge range, pierces 3 foes' },
  moonwell: { clan: 'elf', family: 'wild', name: 'Moonwell', cost: 125, dmg: 20, rate: 0.85, range: 5.5, type: 'magic', attack: 'pulse', air: true, aura: { crit: 0.12 }, note: 'Nearby towers gain +12% critical chance' },
  hawk: { clan: 'elf', family: 'wild', name: 'Hawk Roost', cost: 155, dmg: 56, rate: 0.85, range: 10, type: 'physical', attack: 'shot', air: true, airDmg: 1, note: 'Double damage to flyers' },

  crossbow: { clan: 'human', family: 'bow', name: 'Crossbow Post', cost: 65, dmg: 21, rate: 1.05, range: 7.5, type: 'physical', attack: 'shot', air: true, note: 'Cheap and dependable' },
  lancer: { clan: 'human', family: 'blade', name: 'Lancer Guard', cost: 120, dmg: 70, rate: 0.85, range: 4.2, type: 'physical', attack: 'melee', air: false, curse: 0.15, note: 'Hits hard, foes take +15% damage' },
  chapel: { clan: 'human', family: 'magic', name: 'Dawn Chapel', cost: 130, dmg: 30, rate: 0.85, range: 7, type: 'magic', attack: 'shot', air: true, aura: { dmg: 0.18 }, note: 'Nearby towers deal +18% damage' },
  mortar: { clan: 'human', family: 'siege', name: 'Siege Mortar', cost: 150, dmg: 60, rate: 0.45, range: 10, type: 'physical', attack: 'splash', splash: 2.6, air: false, note: 'Long-range blast' },
  volley: { clan: 'human', family: 'bow', name: 'Volley Tower', cost: 145, dmg: 23, rate: 0.95, range: 8, type: 'physical', attack: 'volley', volley: 4, air: true, note: 'Shoots 4 foes at once' },
  toll: { clan: 'human', family: 'wild', name: 'Toll House', cost: 120, dmg: 10, rate: 0.9, range: 6, type: 'physical', attack: 'shot', air: true, income: 25, limit: 3, note: 'Pays 25 coins after each wave' },

  hurler: { clan: 'ogre', family: 'siege', name: 'Rock Hurler', cost: 80, dmg: 36, rate: 0.65, range: 7.5, type: 'physical', attack: 'splash', splash: 1.8, air: true, note: 'Boulders with a small blast' },
  brute: { clan: 'ogre', family: 'blade', name: 'Club Brute', cost: 110, dmg: 55, rate: 0.7, range: 4, type: 'physical', attack: 'pulse', air: false, stun: 0.12, note: 'Slams the ground, can stun' },
  drum: { clan: 'ogre', family: 'wild', name: 'War Drum', cost: 120, dmg: 20, rate: 0.8, range: 5.5, type: 'magic', attack: 'pulse', air: true, aura: { spd: 0.2 }, note: 'Nearby towers attack 20% faster' },
  furnace: { clan: 'ogre', family: 'siege', name: 'Furnace Belcher', cost: 160, dmg: 43, rate: 0.9, range: 6.5, type: 'magic', attack: 'splash', splash: 1.7, air: true, burn: 0.6, note: 'Fireballs that keep burning' },
  tar: { clan: 'ogre', family: 'siege', name: 'Tar Kettle', cost: 95, dmg: 17, rate: 0.6, range: 7, type: 'physical', attack: 'splash', splash: 2.5, air: false, slow: 0.4, note: 'Sticky blast slows by 40%' },
  shaman: { clan: 'ogre', family: 'magic', name: 'Storm Shaman', cost: 170, dmg: 38, rate: 0.7, range: 7, type: 'magic', attack: 'chain', chain: 4, air: true, stun: 0.1, note: 'Lightning jumps 4 times, can stun' },

  wisp: { clan: 'veil', family: 'magic', name: 'Wisp Lantern', cost: 75, dmg: 18, rate: 1.2, range: 7, type: 'magic', attack: 'shot', air: true, note: 'Quick soul bolts' },
  bone: { clan: 'veil', family: 'bow', name: 'Bone Ballista', cost: 110, dmg: 46, rate: 0.5, range: 9.5, type: 'physical', attack: 'pierce', pierce: 3, air: true, note: 'Pierces 3 foes in a line' },
  hex: { clan: 'veil', family: 'magic', name: 'Hex Idol', cost: 120, dmg: 16, rate: 0.7, range: 7, type: 'magic', attack: 'splash', splash: 2, air: true, slow: 0.2, curse: 0.2, note: 'Slows, foes take +20% damage' },
  reaper: { clan: 'veil', family: 'blade', name: 'Soul Reaper', cost: 150, dmg: 35, rate: 0.8, range: 4.4, type: 'magic', attack: 'pulse', air: true, greed: 0.3, note: 'Sweeps all nearby, +30% coins' },
  banshee: { clan: 'veil', family: 'wild', name: 'Banshee Spire', cost: 145, dmg: 34, rate: 0.6, range: 5.2, type: 'magic', attack: 'pulse', air: true, push: 2, note: 'Screams foes back down the road' },
  headsman: { clan: 'veil', family: 'blade', name: 'Headsman', cost: 170, dmg: 125, rate: 0.75, range: 4.2, type: 'physical', attack: 'melee', air: false, execute: 0.15, note: 'Finishes foes below 15% health' },
};

// At level 2 a tower takes one of two paths, for good.
// x multiplies the tower's own numbers; everything else replaces or adds the effect of that name.
// bossDmg = bonus against bosses, crit and pen add to the tower's own.
export const PATHS = {
  moonbow: [{ name: 'Moonhail', note: 'Shoots 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.8 } }, { name: 'Deadeye', note: 'Slow, huge, far shots, +20% critical', crit: 0.2, x: { dmg: 2.7, rate: 0.5, range: 1.3 } }],
  thorn: [{ name: 'Strangleroot', note: 'Slows by 55%, can stun', slow: 0.55, stun: 0.1 }, { name: 'Venom Briar', note: 'More damage, poison keeps hurting', burn: 0.9, x: { dmg: 1.3 } }],
  star: [{ name: 'Constellation', note: 'Jumps between 6 foes', chain: 6 }, { name: 'Falling Star', note: 'Heavy blasts instead of beams', attack: 'splash', splash: 2.2, x: { dmg: 1.7 } }],
  longwatch: [{ name: 'Boltpiercer', note: 'Pierces 7 foes, shoots faster', pierce: 7, x: { rate: 1.2 } }, { name: 'Kingslayer', note: '+80% damage to bosses', bossDmg: 0.8, x: { dmg: 1.3 } }],
  moonwell: [{ name: 'Full Moon', note: 'Nearby towers gain +22% critical', aura: { crit: 0.22 } }, { name: 'Tidecaller', note: 'Double damage, slows by 35%', slow: 0.35, x: { dmg: 2 } }],
  hawk: [{ name: 'Eagle Eyrie', note: 'Triple damage to flyers, more range', airDmg: 2, x: { range: 1.3, dmg: 1.25 } }, { name: 'Talon Flock', note: 'Sends 3 hawks at once', attack: 'volley', volley: 3, x: { dmg: 0.75 } }],

  crossbow: [{ name: 'Arbalest', note: 'Heavy bolts ignore 40% of armour', pen: 0.4, x: { dmg: 1.6 } }, { name: 'Repeater', note: 'Shoots 75% faster', x: { rate: 1.75 } }],
  lancer: [{ name: 'Dragoon', note: 'Foes take +30% damage', curse: 0.3, x: { dmg: 1.3 } }, { name: 'Shield Captain', note: 'Stuns; nearby towers deal +15%', stun: 0.18, aura: { dmg: 0.15 } }],
  chapel: [{ name: 'Cathedral', note: 'Nearby towers deal +30% damage', aura: { dmg: 0.3 } }, { name: 'Sunfire Altar', note: 'Double damage that burns', burn: 0.5, x: { dmg: 2.1 } }],
  mortar: [{ name: 'Earthshaker', note: 'Wider blast that can stun', splash: 3.5, stun: 0.15 }, { name: 'Skyburst', note: 'Hits flyers, fires 50% faster', air: true, x: { rate: 1.5 } }],
  volley: [{ name: 'Arrow Storm', note: 'Shoots 8 foes at once', volley: 8 }, { name: 'Fire Arrows', note: 'Every arrow burns', burn: 0.8 }],
  toll: [{ name: 'Merchant Bank', note: 'Pays 45 coins after each wave', income: 45 }, { name: 'Bounty Office', note: 'Triple damage, double coins from kills', greed: 1, x: { dmg: 3 } }],

  hurler: [{ name: 'Boulder Lord', note: 'Bigger rocks, bigger blast', splash: 2.7, x: { dmg: 1.3 } }, { name: 'Skullcracker', note: 'Throws faster, often stuns', stun: 0.22, x: { rate: 1.3 } }],
  brute: [{ name: 'Quake Maker', note: 'Reaches further, stuns more', stun: 0.2, x: { range: 1.35 } }, { name: 'Berserker', note: 'Slams 75% faster', x: { rate: 1.75 } }],
  drum: [{ name: 'War Anthem', note: 'Nearby towers attack 35% faster', aura: { spd: 0.35 } }, { name: 'Thunder Drum', note: 'Far more damage, slows by 25%', slow: 0.25, x: { dmg: 2.4 } }],
  furnace: [{ name: 'Dragon Maw', note: 'Burns more than twice as hot', burn: 1.4 }, { name: 'Magma Lobber', note: 'Longer range, wider blast', splash: 2.6, x: { range: 1.25 } }],
  tar: [{ name: 'Black Mire', note: 'Slows by 60% over a wide area', slow: 0.6, splash: 3.2 }, { name: 'Fire Pitch', note: 'Tar that burns fiercely', burn: 1.6, x: { dmg: 1.6 } }],
  shaman: [{ name: 'Stormcaller', note: 'Lightning jumps 8 times', chain: 8 }, { name: 'Thunderlord', note: 'Harder bolts that often stun', stun: 0.22, x: { dmg: 1.6 } }],

  wisp: [{ name: 'Soul Swarm', note: 'Bolts at 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.8 } }, { name: 'Haunting', note: 'Foes take +25% damage', curse: 0.25, x: { dmg: 1.4 } }],
  bone: [{ name: 'Marrow Lance', note: 'Pierces 8 foes, more range', pierce: 8, x: { range: 1.2 } }, { name: "Giant's Rib", note: 'Double damage, +50% to bosses', bossDmg: 0.5, x: { dmg: 2, rate: 0.85 } }],
  hex: [{ name: 'Deep Curse', note: 'Foes take +40% damage', curse: 0.4 }, { name: 'Frozen Idol', note: 'Slows by 45%, can stun', slow: 0.45, stun: 0.1, x: { dmg: 1.3 } }],
  reaper: [{ name: 'Grave Robber', note: '+90% coins from its kills', greed: 0.9, x: { dmg: 1.2 } }, { name: 'Harvester', note: 'Wider, deadlier sweep', x: { range: 1.25, dmg: 1.4 } }],
  banshee: [{ name: 'Wailing Queen', note: 'Pushes foes much further back', push: 3.5, x: { range: 1.2 } }, { name: 'Dread Choir', note: 'Double damage, foes take +15%', curse: 0.15, x: { dmg: 2.1 } }],
  headsman: [{ name: 'Executioner', note: 'Finishes foes below 30% health', execute: 0.3 }, { name: 'Butcher', note: 'Swings hit everything nearby', attack: 'pulse', x: { dmg: 0.75, range: 1.15 } }],
};

// One free power per clan. It recharges only while a wave is running.
export const POWER_WAIT = 60;
export const POWERS = {
  elf: { name: 'Moonlit Volley', note: 'Arrows rain on every foe', hurt: 1 },
  human: { name: 'Rally', note: 'All towers attack 70% faster for 9 seconds', rally: 0.7, time: 9 },
  ogre: { name: 'Earthquake', note: 'Hurts and stuns every foe on the ground', hurt: 0.35, stun: 2.5 },
  veil: { name: 'Night Terror', note: 'Foes flee back down the road and take +25% damage', fear: 2.6, curse: 0.25, time: 6 },
};

export const CLANS = {
  elf: { name: 'Elf', house: 'Court of Silverbough', perk: '+10% critical chance, +8% range', style: 'Precise and long-ranged', color: '#7fd6bd', mod: { crit: 0.10, range: 0.08 } },
  human: { name: 'Human', house: 'Free Holds of Marrowick', perk: '+30% coins from every kill', style: 'Balanced and wealthy', color: '#e9b949', mod: { coin: 0.3 } },
  ogre: { name: 'Ogre', house: 'Clan Mudtooth', perk: '+20% damage', style: 'Short reach, heavy blasts', color: '#e5733f', mod: { dmg: 0.2 } },
  veil: { name: 'Devil & Ghost', house: 'The Hollow Choir', perk: 'Ignores 30% of armour and ward', style: 'Curses and drains', color: '#b58cf0', mod: { pen: 0.3 } },
};
for (const id in CLANS) CLANS[id].towers = Object.keys(TOWERS).filter(t => TOWERS[t].clan === id);

// Weapon families. Special items fit only one of them.
export const FAMILIES = {
  bow: { name: 'Bows and crossbows' }, blade: { name: 'Blades and clubs' }, siege: { name: 'Siege weapons' }, magic: { name: 'Magic weapons' }, wild: { name: 'Nature and sound' },
};
// Gear: three slots per tower, and a fourth to buy late in the game. wave: on sale after this wave. Items with a family are special: one of each per tower.
// multi = extra foes, splash = wider blasts, echo = chance to attack again at once. The rest work like the tower specials above.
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

  twin: { family: 'bow', name: 'Twinstring', cost: 620, wave: 10, text: 'Hits 1 more foe, or 2 more if it already hits several', multi: 1 },
  fletching: { family: 'bow', name: "Hunter's Fletching", cost: 520, wave: 10, text: '+60% damage to bosses and flyers', bossDmg: 0.6, airDmg: 0.6 },
  headtaker: { family: 'blade', name: 'Headtaker Edge', cost: 580, wave: 10, text: '+20% damage, finishes foes below 12% health', dmg: 0.2, execute: 0.12 },
  haft: { family: 'blade', name: 'Long Haft', cost: 540, wave: 10, text: '+30% range and +30% damage', range: 0.3, dmg: 0.3 },
  keg: { family: 'siege', name: 'Blackpowder Keg', cost: 600, wave: 10, text: 'Blasts 35% wider, +25% damage', splash: 0.35, dmg: 0.25 },
  tremor: { family: 'siege', name: 'Tremor Shell', cost: 540, wave: 10, text: '18% chance to stun everything in the blast', stun: 0.18 },
  ink: { family: 'magic', name: 'Hex Ink', cost: 560, wave: 10, text: 'Foes it hits take +25% damage', curse: 0.25 },
  prism: { family: 'magic', name: 'Soul Prism', cost: 580, wave: 10, text: '+40% damage, ignores 40% of wards', dmg: 0.4, pen: 0.4 },
  echo: { family: 'wild', name: 'Echo Bell', cost: 580, wave: 10, text: '35% chance to attack again at once', echo: 0.35 },
  heartseed: { family: 'wild', name: 'Heartseed', cost: 540, wave: 10, text: '+20% range and +35% damage', range: 0.2, dmg: 0.35 },
};
export const SLOTS = 3;
// A fourth slot can be opened on a level 3 tower once this wave is over.
export const EXTRA_SLOT = { wave: 20, cost: 500 };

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
  // resist: the share of every slow, root and stun they shake off. Slowing towers will not hold these; damage and reach will.
  runner: { name: 'Ash Runners', hp: 0.8, speed: 5.9, coin: 1, armor: 0, ward: 0.1, resist: 0.85, size: 0.95, tag: 'Very fast, resists slows and roots' },
  ram: { name: 'Ironhoof Rams', hp: 1.5, speed: 4.6, coin: 1.5, armor: 0.3, ward: 0, resist: 0.85, size: 1.15, tag: 'Fast, resists slows and roots' },
  // Bosses
  greymaw: { name: 'Old Greymaw', boss: true, hp: 16, speed: 2.1, coin: 14, armor: 0.1, ward: 0.1, size: 2 },
  skitter: { name: 'Queen Skitter', boss: true, hp: 18, speed: 2.2, coin: 16, armor: 0.2, ward: 0.2, split: 10, size: 2.3, tag: 'Splits' },
  wyrm: { name: 'The Drowned Wyrm', boss: true, hp: 20, speed: 2, coin: 20, armor: 0.25, ward: 0.35, regen: 0.004, size: 2.4, tag: 'Heals' },
  // Mini bosses: a round of their own after waves 10 and 20. They call helpers like the final bosses do.
  gorrund: { name: 'Gorrund Twice-Fed', boss: true, mini: true, minion: 'boar', hp: 40, speed: 1.35, coin: 22, armor: 0.3, ward: 0.1, size: 2.3, tag: 'Calls helpers' },
  aldous: { name: 'Ser Aldous the Oathless', boss: true, mini: true, minion: 'outcast', hp: 45, speed: 1.3, coin: 24, armor: 0.45, ward: 0.25, size: 2.2, tag: 'Calls helpers' },
  // Final bosses, one per map: vast health, slow walk, no resistance to slows or stuns, and helpers every few seconds.
  vorrakh: { name: 'Vorrakh, the Pale Antler', boss: true, final: true, minion: 'stag', hp: 70, speed: 1.05, coin: 30, armor: 0.25, ward: 0.25, size: 2.8, tag: 'Calls helpers' },
  ithrune: { name: 'Ithrune, the River Mother', boss: true, final: true, minion: 'serpent', hp: 80, speed: 1.1, coin: 30, armor: 0.15, ward: 0.35, size: 2.9, tag: 'Calls helpers' },
  grull: { name: 'Grull Two-Skulls', boss: true, final: true, minion: 'wolf', hp: 85, speed: 0.8, coin: 30, armor: 0.25, ward: 0.15, size: 2.8, tag: 'Calls helpers' },
  azhgar: { name: 'Azhgar, the Ember Tyrant', boss: true, final: true, minion: 'imp', hp: 90, speed: 1, coin: 30, armor: 0.25, ward: 0.3, size: 2.8, tag: 'Calls helpers' },
};

// Each clan is attacked by the other three. A foe fills the role of one of the creeps above ('as': same health, speed and
// resistances, so every line-up is equally hard) but belongs to a clan and looks the part. 'look' picks its trail and how it dies.
const HOME = { boar: 'ogre', raider: 'ogre', ram: 'ogre', greymaw: 'ogre', gorrund: 'ogre', outcast: 'elf', stag: 'elf', serpent: 'elf', oathless: 'human', aldous: 'human', spider: 'veil', spiderling: 'veil', skitter: 'veil', bat: 'veil', ghost: 'veil', imp: 'veil', runner: 'veil' };
for (const id in HOME) CREEPS[id].from = HOME[id];
const foe = (id, as, from, name, look, more) => { CREEPS[id] = { ...CREEPS[as], name, as, from, look, ...more }; };
// Elf
foe('sprite', 'rat', 'elf', 'Thorn Sprites', 'sprite'); foe('hawk', 'raven', 'elf', 'Silverbough Hawks', 'hawk'); foe('lynx', 'wolf', 'elf', 'Moon Lynxes', 'wolf');
foe('treant', 'raider', 'elf', 'Bark Wardens', 'treant'); foe('dryad', 'ghost', 'elf', 'Grove Spirits', 'ghost'); foe('moonling', 'imp', 'elf', 'Moonfire Adepts', 'moonling');
foe('thornbud', 'spiderling', 'elf', 'Thornbuds', 'spiderling'); foe('thornling', 'spider', 'elf', 'Thorn Crawlers', 'spider', { brood: 'thornbud' });
foe('thornqueen', 'skitter', 'elf', 'The Briar Mother', 'skitter', { brood: 'thornbud' }); foe('elder', 'greymaw', 'elf', 'Old Hollowroot', 'treant');
foe('ysmere', 'aldous', 'elf', 'Ysmere of the Silver Thorn', 'outcast');
// Human
foe('terrier', 'rat', 'human', 'Camp Terriers', 'rat'); foe('levy', 'boar', 'human', 'Shield Levies', 'levy'); foe('falcon', 'raven', 'human', 'Hunting Falcons', 'hawk');
foe('dove', 'bat', 'human', 'War Pigeons', 'hawk'); foe('hound', 'wolf', 'human', 'War Hounds', 'wolf'); foe('halberd', 'raider', 'human', 'Hold Halberdiers', 'oathless'); foe('charger', 'stag', 'human', 'Riderless Chargers', 'charger');
foe('courier', 'runner', 'human', 'Courier Steeds', 'courier'); foe('destrier', 'ram', 'human', 'Barded Destriers', 'ram'); foe('cart', 'scorpion', 'human', 'Siege Carts', 'cart');
foe('bray', 'greymaw', 'human', 'Ser Bray of the Ford', 'oathless'); foe('odo', 'gorrund', 'human', 'Marshal Odo Hartwell', 'aldous');
// Ogre
foe('runt', 'rat', 'ogre', 'Mudtooth Runts', 'runt'); foe('vulture', 'raven', 'ogre', 'Bone Vultures', 'raven'); foe('hyena', 'wolf', 'ogre', 'Camp Hyenas', 'wolf');
foe('boulder', 'scorpion', 'ogre', 'Spiked Boulders', 'boulder'); foe('bogshaman', 'serpent', 'ogre', 'Bog Shamans', 'bogshaman'); foe('mire', 'wyrm', 'ogre', 'Old Mother Mire', 'bogshaman');
// Devil & Ghost
foe('lantern', 'raven', 'veil', 'Grave Lanterns', 'lantern'); foe('acolyte', 'outcast', 'veil', 'Hollow Acolytes', 'acolyte'); foe('boneguard', 'oathless', 'veil', 'Bone Guards', 'boneguard');
foe('tormentor', 'raider', 'veil', 'Chain Tormentors', 'boneguard');

// Who comes instead of whom, by the clan that is defending. Used from this wave on; the first waves are the wild animals of the road.
export const RIVALS_FROM = 3;
export const RIVALS = {
  elf: { rat: 'runt', raven: 'lantern', wolf: 'hound', stag: 'charger', outcast: 'acolyte', scorpion: 'boulder', serpent: 'bogshaman', wyrm: 'mire' },
  human: { rat: 'sprite', raven: 'hawk', wolf: 'lynx', greymaw: 'elder', spider: 'thornling', raider: 'treant', oathless: 'boneguard', scorpion: 'boulder', aldous: 'ysmere' },
  ogre: { rat: 'terrier', boar: 'levy', raven: 'falcon', wolf: 'hound', greymaw: 'bray', raider: 'tormentor', scorpion: 'cart', ram: 'destrier', gorrund: 'odo' },
  veil: { rat: 'runt', boar: 'levy', raven: 'vulture', wolf: 'hyena', spider: 'thornling', raider: 'halberd', ghost: 'dryad', bat: 'dove', imp: 'moonling', runner: 'courier', scorpion: 'cart', skitter: 'thornqueen', serpent: 'bogshaman' },
};
export const rivalOf = (clan, type) => RIVALS[clan]?.[type] || type;

// The final boss calls this many groups of helpers, this often (seconds). They enter at the start of the road
// (gap seconds apart, with pause seconds between groups) and move this much faster than usual.
export const SUMMON = { groups: 2, size: 5, miniSize: 3, gap: 0.45, pause: 2, every: 20, haste: 1.45 };

// Each wave: groups of [creep, count, seconds between spawns]. 'final' is the map's own last boss.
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
  [['boar', 14, 0.8]],
  // From here each wave asks two things at once: tanks in front with runners behind, armour with flyers, and so on.
  [['stag', 9, 0.7], ['boar', 6, 0.9]],
  [['outcast', 10, 0.7], ['raven', 7, 0.6]],
  [['runner', 14, 0.6]],
  [['raven', 10, 0.6], ['ghost', 9, 0.8]],
  [['spider', 10, 0.7], ['skitter', 1, 1]],
  [['oathless', 9, 0.9], ['bat', 14, 0.35]],
  [['imp', 14, 0.5], ['scorpion', 6, 1]],
  [['serpent', 9, 1], ['stag', 8, 0.5]],
  [['ram', 10, 0.8], ['wolf', 10, 0.4]],
  [['oathless', 10, 0.8], ['outcast', 9, 0.6]],
  [['bat', 20, 0.35], ['raven', 12, 0.5]],
  [['raider', 11, 0.9], ['imp', 10, 0.45]],
  [['ghost', 12, 0.5], ['runner', 12, 0.45]],
  [['scorpion', 11, 0.7], ['outcast', 12, 0.5]],
  [['serpent', 8, 0.9], ['wyrm', 1, 1]],
  [['spider', 16, 0.45], ['raven', 10, 0.4]],
  [['ram', 11, 0.6], ['runner', 11, 0.4]],
  [['oathless', 12, 0.7], ['bat', 20, 0.3], ['raider', 6, 0.8]],
  [['imp', 14, 0.4], ['ghost', 12, 0.4], ['raven', 10, 0.4], ['stag', 6, 0.4]],
  [['oathless', 8, 0.7], ['raider', 6, 0.8], ['final', 1, 2]],
];

// Difficulty curve (n = 1..30)
export const waveHp = n => 19 * (1 + 0.18 * (n - 1) + 0.01 * (n - 1) ** 2) * 1.055 ** (n - 1);
// A map can start gently: 'early' is the health of everything up to wave 10, bosses too. It climbs back to normal by wave 20.
export const earlyHp = (n, map) => { const e = MAPS[map].early ?? 1; return e + (1 - e) * Math.min(1, Math.max(0, (n - 10) / 10)); };
// Late waves: ordinary creeps gain extra health step by step from wave 11 to 18, up to the map's 'crowd' share. Bosses and their helpers do not.
export const crowdHp = (n, map) => 1 + MAPS[map].crowd * Math.min(1, Math.max(0, (n - 10) / 8));
export const waveCoin = n => 7 + 0.9 * n;
export const waveBonus = n => 20 + 5 * n;

// Endless mode: waves past 30 reuse waves 11-30 with growing numbers and health.
export function waveList(n, map, clan) {
  const past = Math.max(0, n - WAVES.length), base = past ? WAVES[10 + (past - 1) % 20] : WAVES[n - 1];
  return base.map(([t, c, gap]) => t === 'final' ? [MAPS[map].boss, 1, gap] : [n < RIVALS_FROM ? t : rivalOf(clan, t), CREEPS[t].boss ? c : Math.round(c * (1 + past * 0.03)), gap]);
}
// Mini boss rounds: the wave they follow, and who comes.
export const MINIS = [[10, 'gorrund'], [20, 'aldous']];

// Every kind of creep the next round can bring, with the helpers it calls and the brood it leaves.
export function comingUp(game) {
  const out = new Set(); if (game.round.n > WAVES.length && !game.endless) return out;
  for (const [t] of game.roundList()) { out.add(t); const b = CREEPS[t]; if (b.minion) out.add(rivalOf(game.clan, b.minion)); if (b.split) out.add(b.brood || 'spiderling'); } return out;
}

// Tropical day: the look changes every few waves, in this order, and nudges the fight a little.
// range, spd, magic, burn, bolt (lightning and beams), coin are bonuses; pace is creep speed.
export const WEATHER = {
  morning: { name: 'Misty morning', note: 'Cool air: towers attack 5% faster', spd: 0.05 },
  noon: { name: 'Blazing noon', note: 'Burning hurts 25% more', burn: 0.25 },
  dust: { name: 'Dust haze', note: 'Tower range is 7% shorter', range: -0.07 },
  rain: { name: 'Monsoon rain', note: 'Creeps walk 6% slower, jumping bolts +20%, burning -30%', pace: -0.06, bolt: 0.2, burn: -0.3 },
  dusk: { name: 'Golden dusk', note: 'Creeps drop 10% more coins', coin: 0.1 },
  night: { name: 'Moonlit night', note: 'Range is 5% shorter, magic +10%', range: -0.05, magic: 0.1 },
};
export const WEATHER_WAVES = 3;
export const weatherAt = n => Object.keys(WEATHER)[Math.floor(Math.max(0, n - 1) / WEATHER_WAVES) % 6];
export const endlessHp = n => 1.05 ** Math.max(0, n - WAVES.length);
