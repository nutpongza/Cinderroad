# Cinderroad

A 3D tower defence game with an original fantasy setting: four clans, six towers each, four maps. Open `index.html` in a browser to play; no install or internet needed.

- `src/data.js`: all tunable numbers (maps, towers, levels and paths, clan powers, creeps and what they resist, mini and final bosses, weather, 30 waves and endless mode, weapon families, gear, special items and the fourth slot, difficulty curve)
- `src/sim.js`: game rules, no graphics
- `src/models.js`, `src/view.js`: 3D models and rendering (three.js)
- `src/sculpt.js`: digital clay. Melts simple lumps into one smooth body, bakes creases, grows hair and lays straps on it.
- `src/finish.js`: contact shadows and colour grade added to the picture on High
- `src/surface.js`: the shaders that give stone, wood, skin, metal, ground and water their detail, wetness and dust
- `src/sky.js`: time of day and weather (light, sky, fog, rain, dust, mist, fireflies)
- `src/battle.js`, `src/fx.js`: what each weapon and monster looks like in action, and the effects engine behind it
- `src/shop.js`, `src/icons.js`: the peddler's shop, the bag, dragging items, and the item pictures
- `src/main.js`, `src/style.css`, `src/page.html`: interface
- `src/audio.js`: synthesised sound effects

After editing `src`, run `npm install` once, then `npm run build` to regenerate `index.html`.
`npm run balance` plays simulated games with a simple bot and prints how far each clan gets on each map.

The graphics level (Low, Medium, High) is on the title screen and in the help window. Phones start on Low; computers start on High and step down by themselves if the game runs slowly. The levels are in `QUALITY` in `src/view.js`.

To add a map, add an entry to `MAPS` in `src/data.js`: road corners, blocked cells and an optional river. The bridges, scenery and title-screen preview follow from it.

## Claude skills

`.claude/skills/` holds five skills that Claude Code loads when working on this project: graphics, effects, game UI, debugging and gameplay. They come unchanged from [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) (MIT, commit `def2d5b`). The game itself does not use them.
