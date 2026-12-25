// Builds the realistic edition (realistic/index.html). Same rules, sounds and music as the main game; its own models, surfaces and light.
// Run from the project folder: node realistic/build.mjs
import { build } from 'esbuild';
import { ROWS } from './src/pictures.js';
import { existsSync, readFileSync as read, readdirSync, writeFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['realistic/src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = p => `data:font/woff2;base64,${read(`node_modules/@fontsource/${p}-normal.woff2`).toString('base64')}`;
const css = read('realistic/src/style.css', 'utf8').replace('@grenze', font('grenze-gotisch/files/grenze-gotisch-latin-600')).replace('@sans500', font('alegreya-sans/files/alegreya-sans-latin-500')).replace('@pictures', () => `data:image/webp;base64,${read('realistic/photos/icons.webp').toString('base64')}`).replace('@rows', `${ROWS * 100}%`).replace('@sans700', font('alegreya-sans/files/alegreya-sans-latin-700'));
const long = f => /^(rain|wind|night|birds|applause)\./.test(f), files = readdirSync('assets/sounds').filter(f => f.endsWith('.mp3') && f !== 'horn.mp3').sort((a, b) => long(a) - long(b)); // weather beds load last
const calls = readdirSync('realistic/sounds').filter(f => f.endsWith('.mp3')).map(f => `realistic/sounds/${f}`), sounds = Object.fromEntries([...calls, ...files.map(f => `assets/sounds/${f}`)].map(f => [f.split('/').pop().slice(0, -4), read(f).toString('base64')])); // horn calls of its own first, in place of the main game's horn
const seconds = JSON.parse(read('assets/music/music.json', 'utf8')), music = Object.entries(seconds).map(([n, t]) => `<script type="text/plain" id="music-${n}" data-seconds="${t}">${read(`assets/music/${n}.mp3`).toString('base64')}</script>`).join('\n'); // after the game's own script, so the title shows before the music has arrived
const photos = ['colour', 'relief'].filter(n => existsSync(`realistic/photos/${n}.webp`)).map(n => `<script type="text/plain" id="photo-${n}">${read(`realistic/photos/${n}.webp`).toString('base64')}</script>`).join('\n');
const html = read('realistic/src/page.html', 'utf8').replace('/*CSS*/', () => css).replace('/*SOUNDS*/', () => JSON.stringify(sounds)).replace('/*BODIES*/', () => read('realistic/photos/bodies.bin').toString('base64')).replace('/*JS*/', () => js).replace('<!--PHOTOS-->', () => photos).replace('<!--MUSIC-->', () => music);
writeFileSync('realistic/index.html', html);
console.log(`realistic/index.html ${(html.length / 1024).toFixed(0)} KB`);
