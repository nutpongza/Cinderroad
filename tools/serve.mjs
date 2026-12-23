import { createServer } from 'node:http'; import { readFileSync } from 'node:fs';
createServer((q, r) => { if (q.url !== '/' && q.url !== '/index.html') return r.writeHead(404).end(); r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }).end(readFileSync('index.html')); }).listen(5178, '127.0.0.1', () => console.log('http://localhost:5178'));
