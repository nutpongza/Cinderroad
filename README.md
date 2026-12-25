# Cinderroad

A 3D tower defence game with an original fantasy setting. Open `index.html` in a browser to play; no install or internet needed.

- `src/data.js`: all tunable numbers (towers, creeps, 30 waves, gear, difficulty curve)
- `src/sim.js`: game rules, no graphics
- `src/models.js`, `src/view.js`: 3D models and rendering (three.js)
- `src/main.js`, `src/style.css`, `src/page.html`: interface
- `src/audio.js`: synthesised sound effects
- `src/analytics.js`, `src/config.js`: anonymous play statistics, off until you add a key (see `ANALYTICS.md`)

After editing `src`, run `npm install` once, then `npm run build` to regenerate `index.html`.
`npm run balance` plays simulated games with a simple bot and prints how far each clan gets.
