// All tunable game content lives here: map, clans, towers, creeps, waves, gear.

export const COLS = 22, ROWS = 14, CELL = 2;
export const cellX = c => (c - (COLS - 1) / 2) * CELL;
export const cellZ = r => (r - (ROWS - 1) / 2) * CELL;

// Roads are lists of corners in [column, row] cells, from cave to gate. Two roads means two caves.
// blocked: cells that hold scenery. river: a stream (water or lava) that cannot be built on; the road bridges it.
// hp scales creep health so that short or forked roads stay fair. stage: where the title screen shows the towers. 'mini' does the same for the two mini bosses alone.
export const MAPS = {
  vale: {
    name: 'Winding Vale', boss: 'vorrakh', level: 'Normal', note: 'One long road with plenty of bends to cover.', hp: 1.79, crowd: 0.8, mini: 1.1, early: 0.885, ease: { elf: 0.97, veil: 0.98, mage: 1.03, dwarf: 0.98 }, stage: [-14.2, 5.6],
    roads: [[[-1, 2], [6, 2], [6, 6], [2, 6], [2, 11], [9, 11], [9, 3], [14, 3], [14, 10], [18, 10], [18, 5], [21, 5]]],
    blocked: [[0, 0], [3, 0], [12, 0], [20, 1], [21, 2], [0, 4], [8, 10], [0, 9], [0, 12], [12, 13], [6, 13], [16, 1], [11, 8], [16, 13], [20, 12], [21, 9], [17, 3], [12, 5]],
  },
  bridges: {
    name: 'Three Bridges', boss: 'ithrune', level: 'Easy', note: 'The longest road. A river splits your building ground.', hp: 1.36, crowd: 1.5, mini: 1.25, early: 0.945, ease: { elf: 0.97, veil: 0.98, mage: 1.03, dwarf: 0.97 }, stage: [-15.4, 5.4],
    roads: [[[-1, 2], [19, 2], [19, 6], [2, 6], [2, 11], [21, 11]]],
    blocked: [[0, 0], [5, 0], [15, 0], [21, 0], [0, 4], [21, 4], [0, 8], [21, 8], [16, 13], [4, 13], [7, 4], [16, 9]],
    river: { kind: 'water', width: 1.7, pts: [[9, -22], [11, -6], [10, 0], [11, 4], [10, 8], [11, 13], [10, 18], [12, 32]] },
  },
  twin: {
    name: 'Twin Caves', boss: 'grull', level: 'Hard', note: 'Creeps pour from two caves and meet near the gate.', hp: 1.79, crowd: 0.3, early: 0.69, ease: { human: 0.97, mage: 1.02 }, stage: [-0.6, 1.4],
    roads: [[[-1, 2], [4, 2], [4, 5], [9, 5], [9, 1], [14, 1], [14, 6], [18, 6], [18, 10], [21, 10]], [[-1, 11], [4, 11], [4, 8], [9, 8], [9, 12], [14, 12], [14, 6], [18, 6], [18, 10], [21, 10]]],
    blocked: [[0, 0], [6, 0], [17, 0], [21, 1], [0, 6], [1, 7], [21, 7], [0, 13], [6, 13], [17, 13], [21, 13], [16, 3], [16, 9], [20, 4], [6, 3], [6, 10]],
  },
  pass: {
    name: 'Cinder Pass', boss: 'azhgar', level: 'Brutal', note: 'The road crosses itself beside a river of fire. Little room to build.', hp: 2.41, crowd: 1, mini: 1.08, early: 0.9, ease: { elf: 0.97, veil: 0.97, dwarf: 0.99 }, stage: [-18.4, 5],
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
//           push = knocks foes back along the road, haul = share of that push which bosses with helpers feel (all of it if not set), execute = finishes foes below this share of health
export const TOWERS = {
  moonbow: { clan: 'elf', family: 'wild', name: 'Soul-Eater Blossom', cost: 70, dmg: 9, rate: 1.5, range: 8, type: 'magic', attack: 'shot', air: true, burn: 1.2, note: 'Poison spores that keep eating life' },
  thorn: { clan: 'elf', family: 'wild', name: 'Cursed Root Snare', cost: 90, dmg: 11, rate: 0.9, range: 5.5, type: 'physical', attack: 'pulse', air: false, slow: 0.35, stun: 0.06, burn: 0.6, note: 'Cursed roots slow, wound and hold legs' },
  star: { clan: 'elf', family: 'magic', name: 'Wraith-Fae Shrine', cost: 140, dmg: 24, rate: 0.75, range: 7.5, type: 'magic', attack: 'chain', chain: 3, air: true, note: 'A pale fae hunts through 3 foes' },
  longwatch: { clan: 'elf', family: 'bow', name: 'Shadow-Bow Gazebo', cost: 190, dmg: 106, rate: 0.42, range: 13, type: 'physical', attack: 'shot', air: true, crit: 0.15, note: 'Huge range, one deadly arrow' },
  moonwell: { clan: 'elf', family: 'magic', name: 'Eclipse Moon Spire', cost: 135, dmg: 42, rate: 0.55, range: 8, type: 'magic', attack: 'pierce', pierce: 4, pen: 0.35, air: true, note: 'Beam through 4 foes, ignores wards' },
  hawk: { clan: 'elf', family: 'wild', name: 'White-Hawk Roost', cost: 155, dmg: 56, rate: 0.85, range: 10, type: 'physical', attack: 'shot', air: true, airDmg: 1, note: 'Double damage to flyers' },

  crossbow: { clan: 'human', family: 'bow', name: 'Clockwork Repeater', cost: 65, dmg: 7.5, rate: 3, range: 7.5, type: 'physical', attack: 'shot', air: true, note: 'A steady stream of iron bolts' },
  lancer: { clan: 'human', family: 'blade', name: 'Penitent Knights', cost: 120, dmg: 70, rate: 0.85, range: 4.2, type: 'physical', attack: 'melee', air: false, curse: 0.15, note: 'Hits hard, foes take +15% damage' },
  chapel: { clan: 'human', family: 'magic', name: "Inquisitor's Bell Tower", cost: 130, dmg: 26, rate: 0.7, range: 5.6, type: 'magic', attack: 'pulse', air: true, stun: 0.14, note: 'Holy toll hurts all around, can stun' },
  mortar: { clan: 'human', family: 'siege', name: 'Purgatory Cannon', cost: 150, dmg: 60, rate: 0.45, range: 10, type: 'physical', attack: 'splash', splash: 2.6, air: false, note: 'Blessed shells, long-range blast' },
  volley: { clan: 'human', family: 'magic', name: 'Pyre of Zealotry', cost: 145, dmg: 34, rate: 0.9, range: 4.8, type: 'magic', attack: 'pulse', air: true, burn: 0.8, note: 'White fire burns all who come close' },
  toll: { clan: 'human', family: 'wild', name: 'Tithe House', cost: 120, dmg: 10, rate: 0.9, range: 6, type: 'physical', attack: 'shot', air: true, income: 25, limit: 3, note: 'Pays 25 coins after each wave' },

  hurler: { clan: 'ogre', family: 'siege', name: 'Carcass Catapult', cost: 80, dmg: 34, rate: 0.65, range: 7.5, type: 'physical', attack: 'splash', splash: 1.8, air: true, burn: 0.2, note: 'Burning carcasses with a small blast' },
  brute: { clan: 'ogre', family: 'blade', name: 'Frenzied Brute Cage', cost: 110, dmg: 55, rate: 0.7, range: 4, type: 'physical', attack: 'pulse', air: false, stun: 0.12, note: 'Slams the ground in rage, can stun' },
  drum: { clan: 'ogre', family: 'wild', name: 'War-Drum Totem', cost: 120, dmg: 20, rate: 0.8, range: 5.5, type: 'magic', attack: 'pulse', air: true, aura: { spd: 0.2 }, note: 'Nearby towers attack 20% faster' },
  furnace: { clan: 'ogre', family: 'siege', name: 'Slag-Iron Cauldron', cost: 160, dmg: 43, rate: 0.9, range: 6.5, type: 'magic', attack: 'splash', splash: 1.7, air: true, burn: 0.6, note: 'Molten slag that keeps burning' },
  tar: { clan: 'ogre', family: 'bow', name: 'Meat-Hook Ballista', cost: 130, dmg: 54, rate: 0.5, range: 9, type: 'physical', attack: 'shot', air: false, push: 2, haul: 0.12, stun: 0.25, note: 'Drags a foe back, bosses less. Can stun' },
  shaman: { clan: 'ogre', family: 'magic', name: 'Bone-Storm Shaman', cost: 170, dmg: 38, rate: 0.7, range: 7, type: 'magic', attack: 'chain', chain: 4, air: true, stun: 0.1, note: 'Lightning jumps 4 times, can stun' },

  wisp: { clan: 'veil', family: 'magic', name: 'Soul-Siphon Obelisk', cost: 75, dmg: 14.5, rate: 1.2, range: 7, type: 'magic', attack: 'melee', air: true, drain: 0.12, note: 'Drains one foe, harder with each sip' },
  bone: { clan: 'veil', family: 'bow', name: "Lich's Phylactery Spire", cost: 110, dmg: 46, rate: 0.5, range: 9.5, type: 'physical', attack: 'pierce', pierce: 3, air: true, note: 'Bone lances pierce 3 foes in a line' },
  hex: { clan: 'veil', family: 'magic', name: 'Eldritch Gaze Tower', cost: 120, dmg: 16, rate: 0.7, range: 7, type: 'magic', attack: 'splash', splash: 2, air: true, slow: 0.2, curse: 0.2, note: 'Slows, foes take +20% damage' },
  reaper: { clan: 'veil', family: 'wild', name: 'Grasping Graveyard', cost: 120, dmg: 23, rate: 0.8, range: 4.8, type: 'magic', attack: 'pulse', air: false, slow: 0.35, note: 'Dead hands slow everything nearby' },
  banshee: { clan: 'veil', family: 'siege', name: 'Wailing Soul Furnace', cost: 150, dmg: 32, rate: 0.65, range: 5.4, type: 'magic', attack: 'pulse', air: true, burn: 0.6, note: 'Wide waves of purple hellfire' },
  headsman: { clan: 'veil', family: 'blade', name: 'Headsman', cost: 170, dmg: 125, rate: 0.75, range: 4.2, type: 'physical', attack: 'melee', air: false, execute: 0.15, note: 'Finishes foes below 15% health' },

  vial: { clan: 'mage', family: 'siege', name: 'Acid Flask Sling', cost: 75, dmg: 22, rate: 0.8, range: 7.5, type: 'magic', attack: 'splash', splash: 1.7, air: true, burn: 0.7, note: 'Glass flasks burst into burning acid' },
  censer: { clan: 'mage', family: 'wild', name: 'Plague Censer', cost: 100, dmg: 18, rate: 0.8, range: 5.6, type: 'magic', attack: 'pulse', air: true, slow: 0.2, burn: 1.1, note: 'Poison fumes choke and slow all around' },
  needler: { clan: 'mage', family: 'bow', name: 'Mercury Needler', cost: 110, dmg: 23, rate: 2, range: 8.5, type: 'physical', attack: 'shot', air: true, pen: 0.3, note: 'Fast needles, ignore 30% of armour' },
  vat: { clan: 'mage', family: 'blade', name: 'Creature Vat', cost: 130, dmg: 78, rate: 1, range: 4.2, type: 'physical', attack: 'melee', air: false, burn: 0.3, curse: 0.15, note: 'Corroding claws, foes take +15% damage' },
  still: { clan: 'mage', family: 'magic', name: 'Galvanic Still', cost: 145, dmg: 42, rate: 0.75, range: 7, type: 'magic', attack: 'chain', chain: 4, air: true, note: 'Copper lightning jumps through 4 foes' },
  crucible: { clan: 'mage', family: 'siege', name: 'Great Crucible', cost: 180, dmg: 112, rate: 0.42, range: 10, type: 'magic', attack: 'splash', splash: 2.5, air: true, burn: 0.4, note: 'Volatile brew, huge explosions' },

  rivet: { clan: 'dwarf', family: 'bow', name: 'Rivet Gun', cost: 70, dmg: 15, rate: 1.7, range: 7.5, type: 'physical', attack: 'shot', air: true, pen: 0.2, note: 'Red-hot rivets, ignore 20% of armour' },
  hammer: { clan: 'dwarf', family: 'blade', name: 'Steam Hammer', cost: 115, dmg: 59, rate: 0.65, range: 4, type: 'physical', attack: 'pulse', air: false, stun: 0.15, note: 'Pounds the ground, often stuns' },
  smith: { clan: 'dwarf', family: 'wild', name: 'Rune Smith', cost: 125, dmg: 23, rate: 0.8, range: 5.5, type: 'magic', attack: 'pulse', air: true, aura: { dmg: 0.15 }, note: 'Nearby towers deal 15% more damage' },
  pipe: { clan: 'dwarf', family: 'magic', name: 'Dragon Pipe', cost: 140, dmg: 37, rate: 0.85, range: 6, type: 'magic', attack: 'pierce', pierce: 5, air: true, burn: 0.6, note: 'A jet of molten fire through 5 foes' },
  bombard: { clan: 'dwarf', family: 'siege', name: 'Grand Bombard', cost: 155, dmg: 72, rate: 0.42, range: 10.5, type: 'physical', attack: 'splash', splash: 2.4, air: false, stun: 0.1, note: 'Great iron shells, can stun' },
  breaker: { clan: 'dwarf', family: 'blade', name: 'Ironbreaker', cost: 175, dmg: 128, rate: 0.7, range: 4.2, type: 'physical', attack: 'melee', air: false, pen: 0.35, stun: 0.12, note: 'Giant hammer, ignores 35% of armour' },

  // Special towers belong to no clan. They are sold as cards and can join any clan's six (see cards.js), never in the campaign.
  dragon: { special: true, family: 'wild', name: 'Ashwing Roost', cost: 230, dmg: 52, rate: 0.8, range: 8, type: 'magic', attack: 'pierce', pierce: 6, air: true, burn: 0.6, limit: 2, note: 'A living dragon breathes through 6 foes' },
  meteor: { special: true, family: 'siege', name: 'Fallen Star', cost: 250, dmg: 150, rate: 0.42, range: 11, type: 'magic', attack: 'splash', splash: 2.9, air: true, stun: 0.1, limit: 2, note: 'Hurls burning star rock, can stun' },
  titan: { special: true, family: 'blade', name: "Titan's Fist", cost: 220, dmg: 92, rate: 0.7, range: 5, type: 'physical', attack: 'pulse', air: false, stun: 0.18, limit: 2, note: 'A buried giant pounds the road' },
  tempest: { special: true, family: 'magic', name: 'Stormglass Spire', cost: 240, dmg: 62, rate: 0.8, range: 8.5, type: 'magic', attack: 'chain', chain: 6, air: true, stun: 0.08, limit: 2, note: 'Bottled storm, jumps through 6 foes' },
  sunbow: { special: true, family: 'bow', name: 'Sunpiercer', cost: 245, dmg: 190, rate: 0.5, range: 13, type: 'physical', attack: 'shot', air: true, crit: 0.15, pen: 0.3, limit: 2, note: 'Golden bolts, huge range, breaks armour' },
};
export const SPECIALS = Object.keys(TOWERS).filter(t => TOWERS[t].special);

// At level 2 a tower takes one of two paths, for good.
// x multiplies the tower's own numbers; everything else replaces or adds the effect of that name.
// bossDmg = bonus against bosses, crit and pen add to the tower's own.
export const PATHS = {
  moonbow: [{ name: 'Spore Swarm', note: 'Spores at 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.8 } }, { name: 'Nightmare Bloom', note: 'Slow, huge, far spores, +20% critical', crit: 0.2, x: { dmg: 2.7, rate: 0.5, range: 1.3 } }],
  thorn: [{ name: 'Strangler Roots', note: 'Slows by 55%, holds legs more often', slow: 0.55, stun: 0.14 }, { name: 'Venom Thorns', note: 'More damage, poison keeps hurting', burn: 1.4, x: { dmg: 1.3 } }],
  star: [{ name: 'Fae Court', note: 'Hunts through 6 foes', chain: 6 }, { name: 'Falling Wraith', note: 'Heavy blasts instead of a hunt', attack: 'splash', splash: 2.2, x: { dmg: 1.7 } }],
  longwatch: [{ name: 'Shadow Volley', note: 'Shoots 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.8 } }, { name: 'Kingslayer', note: '+80% damage to bosses', bossDmg: 0.8, x: { dmg: 1.3 } }],
  moonwell: [{ name: 'Pale Moon', note: 'Nearby towers gain +22% critical', aura: { crit: 0.22 }, x: { dmg: 1.2 } }, { name: 'Total Eclipse', note: 'Double damage through 7 foes', pierce: 7, x: { dmg: 2 } }],
  hawk: [{ name: 'Storm Hawk', note: 'Triple damage to flyers, more range', airDmg: 2, x: { range: 1.3, dmg: 1.25 } }, { name: 'Pale Flock', note: 'Sends 3 hawks at once', attack: 'volley', volley: 3, x: { dmg: 0.75 } }],

  crossbow: [{ name: 'Iron Spikes', note: 'Heavy bolts ignore 40% of armour', pen: 0.4, x: { dmg: 1.6 } }, { name: 'Overdrive', note: 'Shoots 75% faster', x: { rate: 1.75 } }],
  lancer: [{ name: 'Black Penance', note: 'Foes take +30% damage', curse: 0.3, x: { dmg: 1.3 } }, { name: 'Oathbound Captain', note: 'Stuns; nearby towers deal +15%', stun: 0.18, aura: { dmg: 0.15 } }],
  chapel: [{ name: 'Hymn of Wrath', note: 'Nearby towers deal +30% damage', aura: { dmg: 0.3 }, x: { dmg: 1.2 } }, { name: 'Judgement Toll', note: 'Double damage, stuns more often', stun: 0.24, x: { dmg: 2 } }],
  mortar: [{ name: 'Penance Shell', note: 'Wider blast that can stun', splash: 3.5, stun: 0.15 }, { name: 'Heavenfire', note: 'Hits flyers, fires 50% faster', air: true, x: { rate: 1.5 } }],
  volley: [{ name: 'White Inferno', note: 'Fire reaches 35% further', x: { range: 1.35, dmg: 1.3 } }, { name: 'Martyr Flame', note: 'Burns three times as hot', burn: 2.4, x: { dmg: 1.2 } }],
  toll: [{ name: 'Golden Reliquary', note: 'Pays 45 coins after each wave', income: 45 }, { name: 'Bounty Office', note: 'Triple damage, double coins from kills', greed: 1, x: { dmg: 3 } }],

  hurler: [{ name: 'Corpse Mountain', note: 'Bigger carcasses, bigger blast', splash: 2.7, x: { dmg: 1.3 } }, { name: 'Skullcracker', note: 'Throws faster, often stuns', stun: 0.22, x: { rate: 1.3 } }],
  brute: [{ name: 'Quake Fists', note: 'Reaches further, stuns more', stun: 0.2, x: { range: 1.35 } }, { name: 'Blood Frenzy', note: 'Slams 75% faster', x: { rate: 1.75 } }],
  drum: [{ name: 'Blood Anthem', note: 'Nearby towers attack 35% faster', aura: { spd: 0.35 } }, { name: 'Thunder Drum', note: 'Far more damage, slows by 25%', slow: 0.25, x: { dmg: 2.4 } }],
  furnace: [{ name: 'White-Hot Slag', note: 'Burns more than twice as hot', burn: 1.4 }, { name: 'Slag Flood', note: 'Longer range, wider blast', splash: 2.6, x: { range: 1.25 } }],
  tar: [{ name: 'Barbed Chains', note: 'Hooks 3 foes, slows by 40%', attack: 'volley', volley: 3, slow: 0.4, x: { dmg: 0.75 } }, { name: 'Titan Hook', note: 'Double damage, +50% to bosses, longer drag', push: 3.5, bossDmg: 0.5, x: { dmg: 2 } }],
  shaman: [{ name: 'Stormcaller', note: 'Lightning jumps 8 times', chain: 8 }, { name: 'Thunderlord', note: 'Harder bolts that often stun', stun: 0.22, x: { dmg: 1.6 } }],

  wisp: [{ name: 'Many Mouths', note: 'Drinks from 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 1.1 } }, { name: 'Black Hunger', note: 'Foes take +25% damage', curse: 0.25, x: { dmg: 1.4 } }],
  bone: [{ name: 'Risen Lances', note: 'Pierces 8 foes, more range', pierce: 8, x: { range: 1.2 } }, { name: 'Deathless King', note: 'Double damage, +50% to bosses', bossDmg: 0.5, x: { dmg: 2, rate: 0.85 } }],
  hex: [{ name: 'Unblinking Curse', note: 'Foes take +40% damage', curse: 0.4 }, { name: 'Petrifying Stare', note: 'Slows by 45%, can stun', slow: 0.45, stun: 0.1, x: { dmg: 1.3 } }],
  reaper: [{ name: 'Grave Robbers', note: '+90% coins from its kills', greed: 0.9, x: { dmg: 1.4 } }, { name: 'Mass Grave', note: 'Wider and deadlier, slows by 50%', slow: 0.5, x: { range: 1.25, dmg: 1.5 } }],
  banshee: [{ name: 'Howling Gale', note: 'Wider waves that push foes back', push: 2.5, x: { range: 1.2 } }, { name: 'Hell Choir', note: 'Double damage, foes take +15%', curse: 0.15, x: { dmg: 2.1 } }],
  headsman: [{ name: 'Executioner', note: 'Finishes foes below 30% health', execute: 0.3 }, { name: 'Butcher', note: 'Swings hit everything nearby', attack: 'pulse', x: { dmg: 0.75, range: 1.15 } }],

  vial: [{ name: 'Aqua Regia', note: 'Acid burns more than twice as hot', burn: 1.6 }, { name: 'Volatile Mix', note: 'Bigger blast, far more damage', splash: 2.4, x: { dmg: 1.6 } }],
  censer: [{ name: 'Sleeping Smoke', note: 'Slows by 45%, can stun', slow: 0.45, stun: 0.08 }, { name: 'Black Miasma', note: 'Deadlier poison that reaches further', burn: 1.9, x: { range: 1.2, dmg: 1.3 } }],
  needler: [{ name: 'Triple Barrel', note: 'Needles for 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.8 } }, { name: 'Midas Mercury', note: 'More damage, +80% coins from its kills', greed: 0.8, x: { dmg: 1.7 } }],
  vat: [{ name: 'Corrosive Blood', note: 'Foes take +30% damage', curse: 0.3, x: { dmg: 1.3 } }, { name: 'Overgrown', note: 'Sweeps everything nearby, poisons more', attack: 'pulse', burn: 0.7, x: { dmg: 0.8, range: 1.1 } }],
  still: [{ name: 'Leyden Battery', note: 'Lightning jumps 8 times', chain: 8 }, { name: 'Catalyst', note: 'Nearby towers attack 20% faster', aura: { spd: 0.2 }, x: { dmg: 1.3 } }],
  crucible: [{ name: 'Alkahest', note: 'Melts armour: foes take +25% damage', curse: 0.25, x: { dmg: 1.2 } }, { name: 'Magnum Opus', note: 'Slower, but more than double damage', splash: 3, x: { dmg: 2.3, rate: 0.85 } }],

  rivet: [{ name: 'Twin Drums', note: 'Shoots 75% faster', x: { rate: 1.75 } }, { name: 'Bridge Bolts', note: 'Heavy bolts ignore 50% of armour', pen: 0.5, x: { dmg: 1.7 } }],
  hammer: [{ name: 'Earthshaker', note: 'Reaches further, stuns more', stun: 0.24, x: { range: 1.3 } }, { name: 'Double Piston', note: 'Pounds 70% faster', x: { rate: 1.7 } }],
  smith: [{ name: 'Rune of Ruin', note: 'Nearby towers deal +30% damage', aura: { dmg: 0.3 }, x: { dmg: 1.2 } }, { name: 'Rune of Frost', note: 'Double damage, slows by 35%', slow: 0.35, x: { dmg: 2 } }],
  pipe: [{ name: 'Long Throat', note: 'Longer jet through 9 foes', pierce: 9, x: { range: 1.3 } }, { name: 'White Heat', note: 'Hotter, and burns for longer', burn: 1.3, x: { dmg: 1.6 } }],
  bombard: [{ name: 'Sky Fuse', note: 'Hits flyers, fires 45% faster', air: true, x: { rate: 1.45 } }, { name: 'Mountain Cracker', note: 'Wider blast, stuns far more often', splash: 3.2, stun: 0.25, x: { dmg: 1.25 } }],
  breaker: [{ name: 'Giantsbane', note: '+80% damage to bosses', bossDmg: 0.8, x: { dmg: 1.3 } }, { name: 'Anvil Oath', note: 'Stuns often, ignores 60% of armour', stun: 0.28, pen: 0.6, x: { dmg: 1.2 } }],

  dragon: [{ name: 'Elder Flame', note: 'Longer breath through 10 foes', pierce: 10, x: { range: 1.25, dmg: 1.2 } }, { name: 'Soulfire Wyrm', note: 'Far hotter, foes take +20% damage', burn: 1.3, curse: 0.2, x: { dmg: 1.6 } }],
  meteor: [{ name: 'Starfall', note: 'Wider blast that stuns far more often', splash: 3.8, stun: 0.25, x: { dmg: 1.2 } }, { name: 'Dying Sun', note: 'More than double damage, burns', burn: 0.5, x: { dmg: 2.2, rate: 0.9 } }],
  titan: [{ name: 'World Shaker', note: 'Reaches further, stuns more', stun: 0.3, x: { range: 1.3, dmg: 1.15 } }, { name: 'Wrath of Stone', note: 'Pounds 80% faster', x: { rate: 1.8 } }],
  tempest: [{ name: 'Endless Storm', note: 'Lightning jumps 11 times', chain: 11, x: { dmg: 1.1 } }, { name: 'Heart of Thunder', note: 'Heavy bolts that often stun', stun: 0.2, x: { dmg: 1.8 } }],
  sunbow: [{ name: 'Three Dawns', note: 'Shoots 3 foes at once', attack: 'volley', volley: 3, x: { dmg: 0.85 } }, { name: 'Godslayer', note: 'Double damage to bosses', bossDmg: 1, x: { dmg: 1.5 } }],
};

// One free power per clan. It recharges only while a wave is running.
export const POWER_WAIT = 60;
export const POWERS = {
  elf: { name: 'Pale Moon Volley', note: 'Arrows rain on every foe', hurt: 1 },
  human: { name: 'Rally', note: 'All towers attack 70% faster for 9 seconds', rally: 0.7, time: 9 },
  ogre: { name: 'Earthquake', note: 'Hurts and stuns every foe on the ground', hurt: 0.35, stun: 2.5 },
  veil: { name: 'Night Terror', note: 'Foes flee back down the road and take +25% damage', fear: 2.6, curse: 0.25, time: 6 },
  mage: { name: 'Acid Rain', note: 'Burns and slows every foe, who take +20% damage', hurt: 0.4, slow: 0.4, curse: 0.2, time: 5 },
  dwarf: { name: 'Mountain Barrage', note: 'Shells hurt and stun every foe, flyers too', hurt: 0.55, stun: 1.6, air: true },
};

export const CLANS = {
  elf: { name: 'Elf', house: 'Court of Silverbough', perk: '+10% critical chance, +8% range', style: 'Poison, roots and cold moonlight', color: '#7fd6bd', mod: { crit: 0.10, range: 0.08 } },
  human: { name: 'Human', house: 'Free Holds of Marrowick', perk: '+30% coins from every kill', style: 'Dark faith, clockwork and coin', color: '#e9b949', mod: { coin: 0.3 } },
  ogre: { name: 'Ogre', house: 'Clan Mudtooth', perk: '+20% damage', style: 'Rust, bone and burning slag', color: '#e5733f', mod: { dmg: 0.2 } },
  veil: { name: 'Devil & Ghost', house: 'The Hollow Choir', perk: 'Ignores 30% of armour and ward', style: 'Soul fire and curses', color: '#b58cf0', mod: { pen: 0.3 } },
  mage: { name: 'Alchemist', house: 'The Verdigris College', perk: 'Acid, poison and fire burn 50% stronger', style: 'Acid, fumes and volatile brews', color: '#4fc9a4', mod: { burn: 0.5 } },
  dwarf: { name: 'Dwarf', house: 'Hearths of Kharn Dural', perk: 'Stuns last 50% longer, ignores 20% of armour', style: 'Big guns, hammers and molten iron', color: '#e0a44c', mod: { pen: 0.2, stun: 0.5 } },
};
for (const id in CLANS) CLANS[id].towers = Object.keys(TOWERS).filter(t => TOWERS[t].clan === id);

// Weapon families. Special items fit only one of them.
export const FAMILIES = {
  bow: { name: 'Bows and bolts' }, blade: { name: 'Blades and clubs' }, siege: { name: 'Siege weapons' }, magic: { name: 'Magic weapons' }, wild: { name: 'Nature and spirits' },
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
  raven: { name: 'Bonewing Wyverns', hp: 0.7, speed: 3.7, coin: 1, armor: 0, ward: 0, air: true, size: 1.25 },
  spider: { name: 'Dread Spiders', hp: 0.9, speed: 3.2, coin: 0.8, armor: 0, ward: 0.1, split: 2, size: 1, tag: 'Splits' },
  spiderling: { name: 'Spiderlings', hp: 0.25, speed: 4.2, coin: 0.15, armor: 0, ward: 0, size: 0.5 },
  bat: { name: 'Bloodwing Fiends', hp: 0.5, speed: 4.7, coin: 0.6, armor: 0, ward: 0, air: true, size: 1.05 },
  stag: { name: 'Plague Stags', hp: 1.2, speed: 4.9, coin: 1.1, armor: 0.1, ward: 0.1, size: 1.1, tag: 'Fast' },
  scorpion: { name: 'Iron Scorpions', hp: 1.4, speed: 2.7, coin: 1.4, armor: 0.55, ward: 0, size: 1.1 },
  serpent: { name: 'Marsh Hydras', hp: 1.9, speed: 2.9, coin: 1.6, armor: 0.1, ward: 0.2, regen: 0.025, size: 1.1, tag: 'Heals' },
  raider: { name: 'Ogre Ravagers', hp: 2.6, speed: 2.2, coin: 2.2, armor: 0.3, ward: 0, size: 1.3 },
  ghost: { name: 'Wailing Wraiths', hp: 0.9, speed: 3, coin: 1.2, armor: 0.7, ward: 0, size: 1 },
  outcast: { name: 'Wendigos', hp: 1, speed: 4, coin: 1.2, armor: 0, ward: 0.5, size: 1 },
  oathless: { name: 'Oathless Knights', hp: 1.8, speed: 2.6, coin: 1.7, armor: 0.55, ward: 0.1, size: 1.1 },
  imp: { name: 'Cinder Imps', hp: 0.9, speed: 3.9, coin: 1, armor: 0, ward: 0.6, size: 0.85 },
  // resist: the share of every slow, root and stun they shake off. Slowing towers will not hold these; damage and reach will.
  runner: { name: 'Hellhounds', hp: 0.8, speed: 5.9, coin: 1, armor: 0, ward: 0.1, resist: 0.85, size: 0.95, tag: 'Very fast, resists slows and roots' },
  ram: { name: 'Ironhoof Minotaurs', hp: 1.5, speed: 4.6, coin: 1.5, armor: 0.3, ward: 0, resist: 0.85, size: 1.15, tag: 'Fast, resists slows and roots' },
  // Bosses
  greymaw: { name: 'Greymaw the Behemoth', boss: true, hp: 16, speed: 2.1, coin: 14, armor: 0.1, ward: 0.1, size: 2 },
  skitter: { name: 'Queen Skitter', boss: true, hp: 18, speed: 2.2, coin: 16, armor: 0.2, ward: 0.2, split: 10, size: 2.3, tag: 'Splits' },
  wyrm: { name: 'The Drowned Hydra', boss: true, hp: 20, speed: 2, coin: 20, armor: 0.25, ward: 0.35, regen: 0.004, size: 2.2, tag: 'Heals' },
  // Mini bosses: a round of their own after waves 10 and 20. They call helpers like the final bosses do.
  gorrund: { name: 'Gorrund Twice-Fed', boss: true, mini: true, minion: 'boar', hp: 40, speed: 1.35, coin: 22, armor: 0.3, ward: 0.1, size: 2.6, tag: 'Calls helpers' },
  aldous: { name: 'Ser Aldous the Oathless', boss: true, mini: true, minion: 'outcast', hp: 45, speed: 1.3, coin: 24, armor: 0.45, ward: 0.25, size: 2.5, tag: 'Calls helpers' },
  // Final bosses, one per map: vast health, slow walk, no resistance to slows or stuns, helpers every few seconds, and a turn at 66% and 33% health.
  vorrakh: { name: 'Vorrakh, the Pale Antler', boss: true, final: true, minion: 'stag', hp: 97, speed: 0.72, coin: 30, armor: 0.25, ward: 0.25, size: 3, tag: 'Calls helpers' },
  ithrune: { name: 'Ithrune, the River Mother', boss: true, final: true, minion: 'serpent', hp: 112, speed: 0.75, coin: 30, armor: 0.15, ward: 0.35, size: 2.7, tag: 'Calls helpers' },
  grull: { name: 'Grull Two-Skulls', boss: true, final: true, minion: 'wolf', hp: 114, speed: 0.55, coin: 30, armor: 0.25, ward: 0.15, size: 2.9, tag: 'Calls helpers' },
  azhgar: { name: 'Azhgar, the Ember Tyrant', boss: true, final: true, minion: 'imp', hp: 126, speed: 0.68, coin: 30, armor: 0.25, ward: 0.3, size: 2.9, tag: 'Calls helpers' },
};

// What a boss does when its health first falls to these shares. Each share triggers once, even if one blow skips past it.
//   shield: takes this share of full health in damage before the boss is hurt again, for 'time' seconds; breaking it stuns the boss for 'daze' seconds
//   numb:   towers within 'reach' stop for 'time' seconds
//   mend:   heals this share of full health over 'time' seconds, but not while it burns
//   charge: walks this much faster for 'time' seconds; slows, roots and stuns still hold it
//   horde:  this many extra groups of helpers set out at once from the start of the road
export const TURNS = {
  aldous: { at: [0.5], kind: 'shield', name: 'Broken oath', shield: 0.12, time: 12, daze: 3, text: 'raises a shield. Break it to stun the boss', tag: 'Shield at 50% health' },
  vorrakh: { at: [0.66, 0.33], kind: 'numb', name: 'Grave frost', reach: 6.5, time: 4, text: 'freezes the towers around it', tag: 'Freezes near towers at 66% and 33% health' },
  ithrune: { at: [0.66, 0.33], kind: 'mend', name: 'Healing tide', mend: 0.08, time: 8, text: 'is healing. Burn her to stop it', tag: 'Heals at 66% and 33% health' },
  grull: { at: [0.66, 0.33], kind: 'charge', name: 'Blood rage', charge: 0.8, time: 7, text: 'charges. Slow or stun him', tag: 'Charges at 66% and 33% health' },
  azhgar: { at: [0.66, 0.33], kind: 'horde', name: 'Open the pit', horde: 2, text: 'calls two more packs at once', tag: 'Extra helpers at 66% and 33% health' },
};
for (const id in TURNS) Object.assign(CREEPS[id], { turn: TURNS[id], tag: `Calls helpers. ${TURNS[id].tag}` });

// Each clan is attacked by the others. A foe fills the role of one of the creeps above ('as': same health, speed and
// resistances, so every line-up is equally hard) but belongs to a clan and looks the part. 'look' picks its trail and how it dies.
const HOME = { raven: 'ogre', raider: 'ogre', ram: 'ogre', greymaw: 'ogre', gorrund: 'ogre', outcast: 'elf', stag: 'elf', serpent: 'elf', wyrm: 'elf', oathless: 'human', aldous: 'human', spider: 'veil', spiderling: 'veil', skitter: 'veil', bat: 'veil', ghost: 'veil', imp: 'veil', runner: 'veil', scorpion: 'dwarf' };
for (const id in HOME) CREEPS[id].from = HOME[id];
const foe = (id, as, from, name, look, more) => { CREEPS[id] = { ...CREEPS[as], name, as, from, look, ...more }; };
// Elf: what the old forest turned into
foe('wyvern', 'raven', 'elf', 'Briar Wyverns', 'drake'); foe('moonfang', 'wolf', 'elf', 'Moonfang Panthers', 'moonfang'); foe('treant', 'raider', 'elf', 'Bark Wardens', 'treant');
foe('dryad', 'ghost', 'elf', 'Antlered Banshees', 'ghost'); foe('moonling', 'imp', 'elf', 'Moonfire Satyrs', 'moonling'); foe('thornbud', 'spiderling', 'elf', 'Thornbuds', 'spiderling');
foe('thornling', 'spider', 'elf', 'Thorn Crawlers', 'spider', { brood: 'thornbud' }); foe('thornqueen', 'skitter', 'elf', 'The Briar Mother', 'skitter', { brood: 'thornbud' });
foe('elder', 'greymaw', 'elf', 'Old Hollowroot', 'treant'); foe('ysmere', 'aldous', 'elf', 'Ysmere, the Thorn Queen', 'ysmere');
// Human: a kingdom that would not stay buried
foe('levy', 'boar', 'human', 'Gravebound Levies', 'levy'); foe('griffin', 'raven', 'human', 'Cursed Griffins', 'griffin'); foe('gargoyle', 'bat', 'human', 'Stone Gargoyles', 'gargoyle');
foe('wolfman', 'wolf', 'human', 'Werewolves', 'wolfman'); foe('halberd', 'raider', 'human', 'Fallen Executioners', 'executioner'); foe('nightmare', 'stag', 'human', 'Nightmare Steeds', 'nightmare');
foe('courier', 'runner', 'human', 'Phantom Steeds', 'phantom'); foe('destrier', 'ram', 'human', 'Dread Destriers', 'ram'); foe('bray', 'greymaw', 'human', 'Ser Bray the Headless', 'oathless');
foe('odo', 'gorrund', 'human', 'Odo, the Golden Tyrant', 'oathless');
// Ogre: the wild ones
foe('tusker', 'boar', 'ogre', 'Tuskgore Butchers', 'tusker'); foe('warg', 'wolf', 'ogre', 'Ogre Wargs', 'wolf'); foe('rocktroll', 'scorpion', 'ogre', 'Boulder Trolls', 'boulder');
foe('bogtroll', 'serpent', 'ogre', 'Bog Trolls', 'bogshaman'); foe('mire', 'wyrm', 'ogre', 'Old Mother Mire', 'bogshaman');
// Devil & Ghost
foe('lantern', 'raven', 'veil', 'Flaming Skulls', 'lantern'); foe('ghoul', 'outcast', 'veil', 'Grave Ghouls', 'ghoul'); foe('boneguard', 'oathless', 'veil', 'Death Knights', 'boneguard'); foe('tormentor', 'raider', 'veil', 'Pit Fiends', 'fiend');
// Alchemist
foe('droplet', 'spiderling', 'mage', 'Acid Droplets', 'slime'); foe('slime', 'spider', 'mage', 'Vitriol Slimes', 'slime', { brood: 'droplet' }); foe('moth', 'bat', 'mage', 'Deathshead Moths', 'moth');
foe('homunculus', 'imp', 'mage', 'Flesh Homunculi', 'homunculus'); foe('adept', 'outcast', 'mage', 'Plague Adepts', 'adept'); foe('golem', 'oathless', 'mage', 'Copper Golems', 'golem');
foe('azoth', 'aldous', 'mage', 'Azoth, the Plague Magister', 'azoth');
// Dwarf
foe('slaggolem', 'scorpion', 'dwarf', 'Slag Golems', 'slag'); foe('ornithopter', 'raven', 'dwarf', 'Clockwork Wyverns', 'ornithopter');
foe('delver', 'raider', 'dwarf', 'Deep Delvers', 'delver'); foe('ironclad', 'oathless', 'dwarf', 'Hearth Ironclads', 'oathless'); foe('brokk', 'gorrund', 'dwarf', 'Brokk, the Living Forge', 'brokk');

// Who comes instead of whom, by the clan that is defending. The first three waves are the wild animals of the road; from this wave on only monsters come.
export const RIVALS_FROM = 4;
export const RIVALS = {
  elf: { boar: 'tusker', wolf: 'warg', stag: 'nightmare', bat: 'moth', outcast: 'ghoul', oathless: 'ironclad', scorpion: 'rocktroll', serpent: 'bogtroll', wyrm: 'mire' },
  human: { boar: 'tusker', raven: 'wyvern', wolf: 'moonfang', greymaw: 'elder', spider: 'slime', raider: 'treant', oathless: 'boneguard', imp: 'homunculus', scorpion: 'slaggolem', aldous: 'ysmere' },
  ogre: { boar: 'levy', raven: 'griffin', wolf: 'wolfman', greymaw: 'bray', bat: 'gargoyle', outcast: 'adept', oathless: 'golem', raider: 'delver', ram: 'destrier', gorrund: 'odo' },
  veil: { boar: 'levy', wolf: 'warg', spider: 'thornling', raider: 'halberd', ghost: 'dryad', bat: 'gargoyle', imp: 'moonling', runner: 'courier', oathless: 'golem', scorpion: 'slaggolem', skitter: 'thornqueen', serpent: 'bogtroll', gorrund: 'brokk' },
  mage: { boar: 'tusker', raven: 'ornithopter', wolf: 'wolfman', raider: 'delver', oathless: 'boneguard', ghost: 'dryad', stag: 'nightmare', outcast: 'ghoul', bat: 'gargoyle', wyrm: 'mire', gorrund: 'brokk' },
  dwarf: { boar: 'tusker', raven: 'lantern', wolf: 'warg', spider: 'slime', raider: 'tormentor', oathless: 'golem', bat: 'moth', imp: 'homunculus', outcast: 'adept', scorpion: 'rocktroll', ram: 'destrier', aldous: 'azoth' },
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
// A clan that struggles on a map meets slightly weaker foes there, and one that has it too easy slightly stronger ones: 'ease' is their share of the usual health.
export const easeHp = (map, clan) => MAPS[map].ease?.[clan] ?? 1;
// Late waves: ordinary creeps gain extra health step by step from wave 11 to 18, up to the map's 'crowd' share. Bosses and their helpers do not.
// 'PRESS' evens the waves out: line-ups that used to fall at the first towers get more health, so that they too come close to the gate.
export const PRESS = { 11: 1.6, 12: 1.6, 13: 1.7, 14: 1.7, 15: 1.05, 16: 1.6, 17: 1.85, 18: 1.2, 19: 1.1, 20: 1.5, 21: 1.7, 22: 1.5, 23: 1.4, 24: 1.6, 25: 1.4, 26: 1.5, 27: 0.95, 28: 1.4, 29: 1.5 };
export const crowdHp = (n, map) => (1 + MAPS[map].crowd * Math.min(1, Math.max(0, (n - 10) / 8))) * (PRESS[n] || 1);
// Surge: after the second mini boss every wave brings a random 5-20% more ordinary creeps. They share the wave's usual coins, so the total stays the same.
export const SURGE = { from: 21, min: 0.05, max: 0.2 };
export function surgeList(list, roll) { // roll: 0..1. Returns the longer list, each entry with the share of its coins that one creep still pays
  const many = list.filter(([t]) => !CREEPS[t].boss), total = many.reduce((n, g) => n + g[1], 0), lo = Math.max(1, Math.ceil(total * SURGE.min)), hi = Math.max(lo, Math.floor(total * SURGE.max + 1e-9));
  const extra = new Map(many.map(g => [g, 0])); for (let i = Math.round(lo + (hi - lo) * roll); i-- > 0;) { const g = many.reduce((a, b) => (extra.get(b) + 1) / b[1] < (extra.get(a) + 1) / a[1] ? b : a); extra.set(g, extra.get(g) + 1); }
  return list.map(g => { const x = extra.get(g) || 0; return [g[0], g[1] + x, g[2], g[1] / (g[1] + x)]; });
}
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
