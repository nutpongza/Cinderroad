// Bundles everything into one index.html that opens with a double-click.
import { build } from 'esbuild';
import { readFileSync as read, writeFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = p => `data:font/woff2;base64,${read(`node_modules/@fontsource/${p}-normal.woff2`).toString('base64')}`;
const css = read('src/style.css', 'utf8').replace('@grenze', font('grenze-gotisch/files/grenze-gotisch-latin-600')).replace('@sans500', font('alegreya-sans/files/alegreya-sans-latin-500')).replace('@sans700', font('alegreya-sans/files/alegreya-sans-latin-700'));
const html = read('src/page.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
