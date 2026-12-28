// Serves the game and introduces players to each other. Once two browsers have
// met, everything goes directly between them (or through the TURN relay).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { iceServers, TURN_USERNAME } from '../public/js/net/config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../public');
// a small .env reader, so the relay password never has to be in the code
for (const line of (() => { try { return fs.readFileSync(path.resolve(HERE, '../.env'), 'utf8').split('\n'); } catch { return []; } })()) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2'); }
const PORT = +process.env.PORT || 3000, MAX = Math.min(16, +process.env.MAX_PLAYERS || 16), DAY = 1440;
const secret = process.env.TURN_CREDENTIAL || '', real = secret && !/^<.*>$/.test(secret);
let ICE = iceServers(real ? { username: process.env.TURN_USERNAME || TURN_USERNAME, credential: secret } : null);
if (process.env.ICE_SERVERS) { try { ICE = JSON.parse(process.env.ICE_SERVERS); } catch { console.error('ICE_SERVERS is not valid JSON, using the built-in list.'); } }
const relay = ICE.some((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)));

// ------------------------------------------------------------------ files
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' }, packed = new Map();
const server = http.createServer((req, res) => {
  const head = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }; let url; try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400, head).end(); return; }
  if (url === '/api/status') { res.writeHead(200, { ...head, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ game: 'heat-island', players: [...rooms.values()].reduce((n, r) => n + r.who.size, 0), open: [...rooms.values()].reduce((n, r) => n + (r.pub ? r.who.size : 0), 0), islands: rooms.size, relay })); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, head).end(); return; }
  let file = path.join(ROOT, url); if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403, head).end(); return; } if (url.endsWith('/')) file = path.join(file, 'index.html');
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { ...head, 'Content-Type': 'text/plain' }).end('Not on this island.'); return; } const ext = path.extname(file), tag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`; Object.assign(head, { 'Content-Type': TYPES[ext] || 'application/octet-stream', ETag: tag, 'Cache-Control': /\.(woff2|webp)$/.test(ext) || url.includes('/vendor/') ? 'public, max-age=604800' : 'no-cache' }); if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    if (/\.(js|css|html|json|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { const k = file + tag, z = packed.get(k); const send = (b) => { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', 'Content-Length': b.length, Vary: 'Accept-Encoding' }).end(req.method === 'HEAD' ? undefined : b); }; if (z) return send(z); fs.readFile(file, (er, raw) => { if (er) { res.writeHead(500, head).end(); return; } zlib.gzip(raw, { level: 7 }, (_, b) => { packed.set(k, b); send(b); }); }); return; }
    res.writeHead(200, { ...head, 'Content-Length': st.size }); if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
  });
});

// ------------------------------------------------------------------ meeting point
const rooms = new Map(), wss = new WebSocketServer({ server, path: '/ws', maxPayload: 65536 });
const tell = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const open = (code, pub) => { let r = rooms.get(code); if (!r) { // every new island starts in the afternoon
  const t = Date.now() / 1000; r = { code, pub, who: new Map(), off: ((15.4 / 24) * DAY - (t % DAY) + DAY) % DAY }; rooms.set(code, r); } return r; };
wss.on('connection', (ws) => {
  ws.live = true; ws.budget = 400; ws.on('pong', () => (ws.live = true)); ws.on('error', () => {}); let me = null, room = null; const bye = () => { if (!room) return; room.who.delete(me); for (const o of room.who.values()) tell(o.ws, { t: 'left', id: me }); if (!room.who.size) rooms.delete(room.code); room = null; };
  ws.on('message', (raw) => {
    if (--ws.budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'join' && !room) { if (m.mode === 'room') { const code = clean(m.room, 16).toLowerCase().replace(/[^a-z0-9-]/g, ''); if (code.length < 3) return tell(ws, { t: 'err', why: 'That room code isn’t valid.' }); room = open(code, false); if (room.who.size >= MAX) { room = null; return tell(ws, { t: 'err', why: 'That room is full.' }); } } else { let best = null; for (const r of rooms.values()) if (r.pub && r.who.size < MAX && (!best || r.who.size > best.who.size)) best = r; room = best || open('pub-' + randomBytes(3).toString('hex'), true); } me = randomBytes(5).toString('base64url').replace(/[-_]/g, 'x'); const name = clean(m.name, 20) || 'Player'; tell(ws, { t: 'welcome', id: me, room: room.pub ? null : room.code, now: Date.now() / 1000 + room.off, ice: ICE, relay, policy: process.env.ICE_POLICY === 'relay' ? 'relay' : 'all', peers: [...room.who].map(([id, o]) => ({ id, name: o.name })) }); for (const o of room.who.values()) tell(o.ws, { t: 'peer', id: me, name }); room.who.set(me, { ws, name }); return; }
    if (m.t === 'sig' && room) { const o = room.who.get(m.to); if (o) tell(o.ws, { t: 'sig', from: me, d: m.d }); return; } if (m.t === 'ping') tell(ws, { t: 'pong' });
  }); ws.on('close', bye);
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.live) { ws.terminate(); continue; } ws.live = false; ws.budget = Math.min(400, ws.budget + 400); ws.ping(); } }, 20000).unref();
server.listen(PORT, () => { console.log(`Heat Island is open at http://localhost:${PORT}`); if (!relay) console.log('TURN relay is off: set TURN_CREDENTIAL (see .env.example) so players behind strict networks can connect too.'); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));
