// Re-paints public/img/ground.webp (distant terrain) and public/img/map.webp (in-game map).
// Only needed after changing the island generator. Requires Playwright with Chromium.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.error(e)); p.setDefaultTimeout(300000);
await p.goto(`http://127.0.0.1:${srv.address().port}/tools/bake.html`); await p.waitForFunction('window.ready');
fs.mkdirSync(path.join(root, 'public/img'), { recursive: true });
for (const k of ['ground', 'map']) { const d = await p.evaluate(`window.${k}()`); const f = path.join(root, `public/img/${k}.webp`); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(k, (fs.statSync(f).size / 1024).toFixed(0), 'KB'); }
await b.close(); srv.close();
