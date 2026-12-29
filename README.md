# Cinderroad

A 3D tower defence game with an original fantasy setting: six clans, six towers each, four maps. Open `index.html` in a browser to play; no install or internet needed.

- `src/data.js`: all tunable numbers (maps, towers, levels and paths, clan powers, creeps and what they resist, mini and final bosses, weather, 30 waves and endless mode, weapon families, gear, special items and the fourth slot, difficulty curve)
- `src/sim.js`: game rules, no graphics
- `src/models.js`, `src/view.js`: 3D models and rendering (three.js)
- `src/sculpt.js`: digital clay. Melts simple lumps into one smooth body, bakes creases, grows hair and lays straps on it.
- `src/finish.js`: contact shadows and colour grade added to the picture on High
- `src/surface.js`: the shaders. Characters, towers and scenery are drawn like anime cels (flat colour, one hard shadow edge); ground, road and water keep a painted grain
- `src/sky.js`: time of day and weather (light, sky, fog, rain, dust, mist, fireflies)
- `src/crowd.js`: draws towers and creeps in batches, one call per shape, which is what keeps phones smooth
- `src/battle.js`, `src/fx.js`: what each weapon and monster looks like in action, and the effects engine behind it
- `src/shop.js`, `src/icons.js`: the peddler's shop, the bag, dragging items, and the item and tower pictures
- `src/main.js`, `src/style.css`, `src/page.html`: interface
- `src/audio.js`: which sounds each tower, creep, power and weather makes, and how they are mixed
- `assets/sounds`: the recordings, all CC0 (sources in `assets/sounds/CREDITS.md`). `tools/sounds.mjs` cuts them; the build puts them inside `index.html`
- `assets/music`: the orchestra music, composed and played by `tools/music.py` (needs Python with numpy, ffmpeg and the free VSCO 2 samples; see `assets/music/CREDITS.md`). `score()` in `src/main.js` picks the piece

Characters follow one anime style: `eye`, `lock` (hair and spikes), `head`, `ogreHead` and `beast` in `src/models.js` draw the faces, and `ink` adds the dark outline as part of each shape, so it costs no extra draw calls.

From wave 21 every wave rolls a surge (`SURGE` in `src/data.js`): 5-20% more creeps that share the wave's usual coins, so the total does not change. The roll is kept in the save. Each map's `hp` sets its late difficulty and `early` keeps the first ten waves gentler.

Look and roles: anime dark fantasy. Elf is green and white (poison, roots, moonlight), Human is gothic steel and clockwork, Ogre is rust and bone, Devil & Ghost is green and purple soul fire, Alchemist is copper and verdigris with acid and fumes, Dwarf is stone and brass with molten iron. The first four clans have five themed towers and one kept from the first version. Every clan has its own core at the end of the road (`makeGate` in `src/models.js`, looks only). Tower ids in the code are the original ones, so old saves still load; the names players see are in `src/data.js`.

Touch: the first tap on a square shows the tower and its range, a second tap or "Build here" builds. `#tip` describes the chosen tower on small screens. Upright phones: `home` in `src/view.js` backs the camera off until cave and core both show between the panels.

The tower menu and the shop open along the bottom of the screen in place of the build bar. If the menu would cover the chosen tower, `reveal` in `src/view.js` slides the camera and slides it back on closing.

After editing `src`, run `npm install` once, then `npm run build` to regenerate `index.html`.
`npm run balance` plays simulated games with a simple bot and prints how far each clan gets on each map.

The graphics level (Low, Medium, High) is on the title screen and in the help window. Phones start on Low; computers start on High and step down by themselves if the game runs slowly. The levels are in `QUALITY` in `src/view.js`.

If a device still cannot keep up, `watch()` in `src/main.js` lowers the resolution a little before it lowers the level. The iPhone SE 2 (375 by 667 points) is the phone the game is laid out and budgeted for.

From wave 3 each clan is attacked by the armies of the other clans. `RIVALS` in `src/data.js` says who comes instead of whom; a stand-in copies the numbers of the creep it replaces, so the waves stay equally hard.

To add a map, add an entry to `MAPS` in `src/data.js`: road corners, blocked cells and an optional river. The bridges, scenery and title-screen preview follow from it.

## Realistic edition

`realistic/` is a second game with the same rules (apart from the bosses, see below), waves, sounds and music, but lifelike models, photographed surfaces, machines that really work, and natural smoke, fire, dust and mist. It has its own page, `realistic/index.html`, and its own saves, so the two never touch each other.

- `realistic/build.mjs`: run `node realistic/build.mjs` from the project folder after editing `realistic/src`
- `realistic/src/icons.js`: menu pictures, cut from one sheet, `realistic/photos/icons.webp`. `realistic/tools/icons.mjs` makes the sheet and `pictures.js` (who is where): it photographs the towers in the built game and the items modelled in `icons.scene.js`. Run it again, then build, after a tower's looks change (needs Playwright with Chromium, about 2 minutes)
- Difficulty lives in `realistic/src/data.js`. Per map: `hp` (all creeps), `crowd` (ordinary creeps from wave 11), `mini` (the two mini bosses), `ease` (a clan's share of the usual health there). `PRESS` sets how hard each wave from 11 to 29 pushes. Goal for the bot below: about 80% wins on Easy, 70% on Normal, 60% on Hard, 50% on Brutal
- `realistic/tools/balance.mjs`: a simple bot plays whole games and shows how often each clan wins. It can try other numbers without changing the game: `node realistic/tools/balance.mjs '{"clans":["ogre"],"to":90,"set":{"TOWERS.tar.haul":0.25}}'`. Use at least 90 games a map: smaller runs swing by 10 points or more
- Modes. Campaign is the game above and keeps its own rules and balance. The rest only runs beside it:
  - `cards.js`: all rules outside a match: cards and their prices, coins, quests, scores, ranks, and what a player owns. No drawing in it, so it can be tested with Node
  - Arcade: one endless run for points. Everyone meets the same waves in the same week. Two boards: Standard (no cards) and With cards
  - Arena (`arena.js`): two players hold the same road on their own screens and send monsters. Coins are only for towers; monsters cost Souls, which gather by themselves. `ARENA` holds the numbers, `Bot` is the computer rival, `SKILL` its three levels
  - Five special towers (`SPECIALS` in `data.js`) belong to no clan and come only as cards
  - `parade.js`, `pager.js`: the pages before a game. Clans stand side by side, one page each; swipe, tap a neighbour, the dots or the arrow keys turn the page. The map (or the rival) has the next page
  - `home.js`: the home screen's background: the game plays a real battle by itself, filmed by five moving cameras. `SCENES` lists the battles
  - `profile.js`: keeps what the player owns in the browser, and in their private store on Claude
  - `net.js`: names, the shared ranking and live matches, through Claude's `db`, `room` and `user` services. Without them the game goes on alone
  - `lobby.js`: the Cards, Quests and Ranking screens
  - The page on Claude must declare those three services. Players need Contributor access to save scores. A score is written by the player's own page; `entry()` in `cards.js` hides impossible ones, but a skilled cheat could still write a believable one
- `realistic/src/shop.js`: a copy of the main game's file that puts the goods first on phones. `audio.js` started as a copy; it has its own monster voices and its own horn calls. `sim.js` and `data.js` are copies except for the balance of Ogre, Alchemist and Dwarf, and for the bosses: here the final bosses have about 40% more health and walk about 30% slower, and they and the second mini boss change the fight when their health falls to set marks (`TURNS` in `data.js`)
- `realistic/sounds`: the war drums and horns heard when a wave starts (`march1`, `march2` in turn; `omen` before a boss) and when a wave (`clear1`, `clear2` in turn), a mini boss or the whole map (`triumph`) is beaten; also `rally` and `deeps` (Human and Dwarf powers), `muster` (a boss calls helpers) and `fall` (defeat). They are all in D, and a new call cuts the last one short. `realistic/tools/fanfare.py` plays them with the orchestra of `tools/music.py`; run it, then build, after a change
- `realistic/src/models.js`, `sculpt.js`: the lifelike characters, towers and scenery
- `realistic/src/monsters.js`: the monsters and bosses. Animals walk only in waves 1 to 3; from wave 4 (`RIVALS_FROM` in `data.js`) every clan sends its own fantasy creatures (`RIVALS`). They copy the numbers of the creep they stand in for, so looks never change the balance, and `size` is only how large a creature is drawn
  - `fiend` (two legs), `stalker` (four legs), `drake` (flyers), `hydra` (many heads) and `wraith` each build a whole creature from a list of options; `HEAD` holds the heads
  - A model is built a little at a time so the game never stutters, which means its code runs many times. Never change a finished shape in place: wrap new helpers that add shapes in `once()`
- `realistic/src/rig.js`: skeletons. Joins each creature into one skin held by bones; the graphics chip bends it (`surface.js`), many copies at once (`crowd.js`)
- `realistic/src/motion.js`: how everything moves: walking, galloping, crawling, flying, fighting, being hit, staggering, roaring and falling. Steps follow the distance covered, so feet do not slide; capes, tails and heads hang on springs
- `realistic/src/surface.js`: one shader for every material. It lays the photographs over the models from three sides, so only faces, shirts and leaves need texture coordinates
  - The ground is one shader too. `drawPlan(map)` draws a small picture of how far each spot is from the road and the river, and `groundMat` paints grass, road, ruts, muddy banks, scorched earth beside lava, and rain puddles from it. `waterMat` and `lavaMat` do the rivers
  - `MIST` adds distance haze and low banks of mist that treetops and towers rise out of. `setFine()` picks how much of all this is computed: 0 Low, 1 Medium, 2 High
- `realistic/src/finish.js`: work on the finished picture. On High: contact shadows, sunbeams in the mist, reflections in water and puddles, and shimmer over lava. On Medium and High: sharpening, colour grade, and the ripple in the air after a big blast. The picture's alpha channel says how much each spot mirrors, so new see-through materials must leave it alone
- `realistic/src/body.js`: real anatomy and scanned rocks, read from `realistic/photos/bodies.bin`. `realistic/tools/bodies.mjs` makes that file
- `realistic/photos`: 28 pictures of surfaces, skin, cloth, leaves, animal coats, feathers, petals and masonry packed into two strips (`CREDITS.md`: CC0, animals MIT). Run `photos.py`, `layers.py`, `animals.py`, `masonry.py`, `plumes.py`, `bodies.mjs` and `coats.py` (it paints on the bodies) from `realistic/tools` in that order to pack them again
- `realistic/src/fx.js`: draws every effect (smoke, flames, sparks, marks on the ground, ribbons, debris) in a few batches. `battle.js` decides what creatures, bosses and coins do with them; `weapons.js` what each tower and clan power does (`SHOTS`: how a shot looks in the air and where it lands)
- `realistic/src/machines.js`: the moving parts of the towers: hammers, bells, barrels, winches, drums and arms, timed by the tower's own shots
- Effects option (Low, Medium, High): `EFFECTS` in `realistic/src/view.js` sets how many particles and ground marks there may be, how long they stay, and how much rain, dust and mist is in the air. It is separate from Graphics. If the game runs slowly it lowers both in turn, but never one the player has set

It is made for the iPhone 13 and newer. Phones start on Medium, which has glow and relief but no contact shadows; `watch()` in `main.js` still lowers resolution, then level, if a device cannot keep up.

## Claude skills

`.claude/skills/` holds seven skills that Claude Code loads when working on this project. All come unchanged from their authors, and the game itself does not use them.

- Graphics, effects, game UI, debugging and gameplay: [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) (MIT, commit `def2d5b`)
- `threejs-asset-generator`, designing 3D models in code and checking their meshes (holes, inside-out faces, triangle budget, symmetry): [ThreeJS-modeling-skill](https://github.com/Luciansvon/ThreeJS-modeling-skill) (MIT, commit `5dd351f`; credits in its `THIRD_PARTY_NOTICES.md`). Its scripts need their own `npm install` inside that folder
- `threejs-headless-visual-verification`, checking models by screenshot from fixed views: [ghibli-threejs](https://github.com/nicksonthc/ghibli-threejs) (MIT, commit `7bf1a58`)

To add a clan: `TOWERS`, `PATHS`, `POWERS`, `CLANS`, its creeps (`foe`) and `RIVALS` in `src/data.js`; palette, `BASE`, `TOWER`, `POST`, `CREEP` and `makeGate` in `src/models.js`; `THEMES` in `src/view.js`; shots, hits and the clan power in `src/battle.js`; sounds in `src/audio.js`; icons in `src/icons.js`; the power tint in `src/style.css`.
