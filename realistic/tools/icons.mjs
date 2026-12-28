// Makes the pictures in the menus: realistic/photos/icons.webp, one sheet of 144 x 144 squares, and realistic/src/pictures.js, which says who is where.
// Towers are photographed in the game itself, so build it first. The items are modelled in icons.scene.js. Needs Playwright with Chromium.
// Run from the project folder: node realistic/tools/icons.mjs, then node realistic/build.mjs
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { existsSync, readFileSync as read, writeFileSync } from 'node:fs';
import { CLANS, SPECIALS } from '../src/data.js';
import { PACKS } from '../src/cards.js';
const { chromium } = createRequire(import.meta.url)('playwright'), COLS = 9, SIZE = 144, part = process.argv[2]; // part: 'items' leaves the towers out, for trying things
const code = (await build({ entryPoints: ['realistic/tools/icons.scene.js'], bundle: true, write: false, format: 'iife', target: 'es2022' })).outputFiles[0].text;
// Tall towers are cropped to the part that fights: how much of the height to leave out from below.
const CROP = { longwatch: 0.42, moonwell: 0.5, hawk: 0.6, lancer: 0.36, chapel: 0.3, toll: 0.34, brute: 0.36, drum: 0.42, shaman: 0.4, wisp: 0.34, bone: 0.46, hex: 0.42, reaper: 0.3, banshee: 0.3, headsman: 0.4, vial: 0.36, censer: 0.3, needler: 0.34, vat: 0.3, rivet: 0.3, hammer: 0.25, smith: 0.4, pipe: 0.36, bombard: 0.34, breaker: 0.36, star: 0.3, volley: 0.3, titan: 0.36, tempest: 0.42, sunbow: 0.3 };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), pics = {};
const items = async () => {
  const p = await browser.newPage(); p.setDefaultTimeout(300000); p.on('pageerror', e => console.log(e.stack.slice(0, 600))); await p.addScriptTag({ content: code });
  Object.assign(pics, await p.evaluate(async sheet => {
    const im = new Image(); im.src = sheet; await im.decode(); const cut = {}, n = im.naturalWidth; for (const [k, i] of Object.entries({ cloth: 0, metal: 1, stone: 2, wood: 3, fur: 6, shell: 7, bone: 8, hide: 12 })) { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(im, 0, -i * n); cut[k] = c.toDataURL(); }
    return shoot(cut, 512);
  }, 'data:image/webp;base64,' + read('realistic/photos/colour.webp').toString('base64')));
};
const towers = async (clan, list = CLANS[clan].towers, kind = 'tower') => { // kind 'creep': the monsters that can be sent
  const p = await browser.newPage({ viewport: { width: 160, height: 160 } }); p.setDefaultTimeout(300000); p.on('pageerror', e => console.log(e.stack.slice(0, 600)));
  await p.addInitScript(() => { localStorage.setItem('cinderroad-real-gfx-1', '"high"'); const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => window.held ? 0 : raf(f); });
  await p.goto('file://' + process.cwd() + '/realistic/index.html'); await p.evaluate(c => document.querySelector(`[data-clan=${c}]`).click(), clan); await p.evaluate(() => cinderroad.photos); await p.waitForFunction(() => cinderroad.view.stage.children.length > 5);
  Object.assign(pics, await p.evaluate(async ([list, CROP, dark, kind, special, clan]) => { // the clan's six towers stand on the title screen, in the order of the build menu; each is taken to an empty scene
    window.held = 1; const { view: v } = cinderroad, r = v.renderer, cam = v.camera, out = {}, N = 512, Scene = v.scene.constructor, Col = v.sky.sun.color.constructor, tall = v.scene.position.constructor; r.setAnimationLoop(null); r.setPixelRatio(1); r.setSize(N, N, false); r.setRenderTarget(null); r.toneMappingExposure = dark ? 2.3 : 1.5;
    let stand; if (kind === 'creep') stand = list.map(t => cinderroad.model(t).root); else { if (special) { v.cast = list; v.reset(clan); } stand = v.stage.children.filter(o => o.userData.head).slice(0, list.length); } const S = new Scene(); S.environment = v.scene.environment; S.environmentIntensity = 1.1;
    const sun = v.sky.sun.clone(); sun.position.set(-3, 6, 5); sun.castShadow = false; sun.intensity = 3.4; sun.color.set('#ffe8cc'); const rim = sun.clone(); rim.position.set(5, 3, -5); rim.color.set('#a8c8ff'); rim.intensity = 2.6; const hemi = v.sky.hemi.clone(); hemi.intensity = 0.8; S.add(sun, rim, hemi, sun.target, rim.target);
    for (let i = 0; i < list.length; i++) {
      const o = stand[i]; S.add(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); S.updateMatrixWorld(true); const pts = [], p = new tall(); o.traverse(m => { if (m.isMesh && m.visible) { const a = m.geometry.attributes.position; for (let j = 0; j < a.count; j += 5) pts.push((m.isSkinnedMesh ? m.getVertexPosition(j, p) : p.fromBufferAttribute(a, j)).applyMatrix4(m.matrixWorld).clone()); } });
      let top = 0; for (const q of pts) top = Math.max(top, q.y); const low = top * (CROP[list[i]] ?? (kind === 'creep' ? 0 : 0.2)), see = pts.filter(q => q.y > low), at = new tall(0, top * 0.6, 0), dir = new tall(0.5, 0.42, 1).normalize(); let d = 9; cam.aspect = 1; cam.fov = 24; cam.updateProjectionMatrix(); cam.clearViewOffset();
      for (let k = 0; k < 12; k++) { cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld(); let a = 9, b = -9, c = 9, e = -9; for (const q of see) { p.copy(q).project(cam); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); e = Math.max(e, p.y); } const h = d * Math.tan(12 * Math.PI / 180); at.add(new tall((a + b) / 2 * h, 0, 0).applyQuaternion(cam.quaternion)).add(new tall(0, (c + e) / 2 * h, 0).applyQuaternion(cam.quaternion)); d *= Math.max(b - a, e - c) / (CROP[list[i]] ? 1.98 : 1.9); }
      const shots = ['#000000', '#ffffff'].map(c => { S.background = new Col(c); r.render(S, cam); const k = document.createElement('canvas'); k.width = k.height = N; const x = k.getContext('2d'); x.drawImage(r.domElement, 0, 0); return x.getImageData(0, 0, N, N); });
      const [a, b] = shots, im = new ImageData(N, N); for (let y = 0, j = 0; y < N; y++) for (let x = 0; x < N; x++, j += 4) { const al = Math.min(1, Math.max(0, 1 - (b.data[j + 1] - a.data[j + 1]) / 255)), k = Math.max(al, 0.01); for (let c = 0; c < 3; c++) im.data[j + c] = Math.min(255, a.data[j + c] / k); im.data[j + 3] = al * 255; } // seen on black and on white: the difference tells how solid each dot is
      const k = document.createElement('canvas'); k.width = k.height = N; k.getContext('2d').putImageData(im, 0, 0); out[list[i]] = k.toDataURL(); S.remove(o);
    }
    return out;
  }, [list, CROP, clan === 'veil', kind, list === SPECIALS, clan])); await p.close();
};
await Promise.all([items(), ...(part === 'items' ? [] : [towers('elf'), towers('human')])]); if (part !== 'items') await Promise.all(['ogre', 'veil', 'mage', 'dwarf'].map(c => towers(c))), await Promise.all([towers('human', SPECIALS), towers('human', Object.keys(PACKS), 'creep')]);
const order = [...Object.values(CLANS).flatMap(c => c.towers), ...SPECIALS, ...Object.keys(PACKS), ...Object.keys(pics)], names = [...new Set(order)].filter(n => pics[n]), rows = Math.ceil(names.length / COLS), p = await browser.newPage(), sheet = await p.evaluate(async ([list, C, S, R]) => {
  const c = document.createElement('canvas'); c.width = C * S; c.height = R * S; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); let k = document.createElement('canvas'); k.width = k.height = 288; const h = k.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(im, 0, 0, 288, 288); g.drawImage(k, i % C * S + 2, Math.floor(i / C) * S + 2, S - 4, S - 4); }
  return c.toDataURL('image/webp', 0.86).split(',')[1];
}, [names.map(n => pics[n]), COLS, SIZE, rows]);
writeFileSync(part ? (process.argv[3] || 'icons-test.webp') : 'realistic/photos/icons.webp', Buffer.from(sheet, 'base64'));
if (!part) writeFileSync('realistic/src/pictures.js', `// Made by tools/icons.mjs: where each picture sits on photos/icons.webp, row by row.\nexport const COLS = ${COLS}, ROWS = ${rows}, PICTURES = ${JSON.stringify(names).replaceAll('"', "'")};\n`);
console.log(names.length, 'pictures', (sheet.length * 0.75 / 1024).toFixed(0), 'KB'); await browser.close();
