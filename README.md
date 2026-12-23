# Cinderroad

A 3D tower defence game with an original fantasy setting: four clans, six towers each, four maps. Open `index.html` in a browser to play; no install or internet needed.

- `src/data.js`: all tunable numbers (maps, towers, upgrade paths, clan powers, creeps, final bosses, 30 waves and endless mode, gear, difficulty curve)
- `src/sim.js`: game rules, no graphics
- `src/models.js`, `src/view.js`: 3D models and rendering (three.js)
- `src/main.js`, `src/style.css`, `src/page.html`: interface
- `src/audio.js`: synthesised sound effects

After editing `src`, run `npm install` once, then `npm run build` to regenerate `index.html`.
`npm run balance` plays simulated games with a simple bot and prints how far each clan gets on each map.

To add a map, add an entry to `MAPS` in `src/data.js`: road corners, blocked cells and an optional river. The bridges, scenery and title-screen preview follow from it.

## Claude skills

`.claude/skills/` holds five skills that Claude Code loads when working on this project: graphics, effects, game UI, debugging and gameplay. They come unchanged from [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) (MIT, commit `def2d5b`). The game itself does not use them.
