// Tries the radio's server function against a stand-in for Supabase, so nothing
// real is touched (needs Node 22.13 or newer):   node tools/radio-check.mjs
// With "serve" it stays up for trying the game's radio studio by hand:
//   node tools/radio-check.mjs serve 8790 "some code"
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const KEY = 'sb_secret_test', BUCKET = 'heat-radio', cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': '*' };
/** The few corners of the database and storage services the function uses. */
export async function fake({ port = 0, code = '' } = {}) {
  const S = { rev: 0, doc: { stations: null }, files: new Map(), tries: new Map(), signed: new Map(), log: [], code, down: false }; let handler = null;
  const send = (res, status, body, h = {}) => { const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); res.writeHead(status, { 'content-type': 'application/json', ...cors, ...h, 'content-length': b.length }).end(b); };
  const on = async (req, res) => {
    const u = new URL(req.url, 'http://x'), parts = []; for await (const c of req) parts.push(c); const raw = Buffer.concat(parts), json = () => JSON.parse(raw.toString() || 'null'), p = u.pathname; S.log.push(req.method + ' ' + p);
    if (S.down) return req.socket.destroy(); if (p.startsWith('/functions/v1/heat-radio')) { const r = await handler(new Request('http://x' + req.url, { method: req.method, headers: { 'cf-connecting-ip': '10.0.0.1', ...req.headers }, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : raw })); res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer())); return; }
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    if (p.startsWith(`/storage/v1/object/public/${BUCKET}/`)) { // songs, in pieces if the browser asks for pieces
      const f = S.files.get(p.split(BUCKET + '/')[1]); if (!f) return send(res, 400, { error: 'not_found' }); const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], f.data.length - 1) : f.data.length - 1;
      return send(res, m ? 206 : 200, f.data.subarray(a, b + 1), { 'content-type': f.type, 'accept-ranges': 'bytes', 'cache-control': 'max-age=31536000', ...(m ? { 'content-range': `bytes ${a}-${b}/${f.data.length}` } : {}) });
    }
    if (req.method === 'PUT' && p.startsWith(`/storage/v1/object/upload/sign/${BUCKET}/`)) { // the browser's own upload
      const path = p.split(BUCKET + '/')[1], t = u.searchParams.get('token'); if (S.signed.get(t) !== path) return send(res, 400, { error: 'InvalidSignature' }); if (S.files.has(path)) return send(res, 409, { error: 'Duplicate' }); const fd = await new Request('http://x', { method: 'PUT', headers: { 'content-type': req.headers['content-type'] }, body: raw }).formData(), f = [...fd.values()].find((v) => typeof v !== 'string');
      if (!/^audio\/(mpeg|mp4|aac|ogg|wav|webm|flac)$/.test(f.type)) return send(res, 415, { error: 'invalid_mime_type' }); S.files.set(path, { data: Buffer.from(await f.arrayBuffer()), type: f.type, at: Date.now() }); return send(res, 200, { Key: BUCKET + '/' + path });
    }
    if (req.headers.apikey !== KEY) return send(res, 401, { message: 'No API key found in request' });
    if (p === '/rest/v1/heat_radio') { if (req.method === 'GET') return send(res, 200, [{ rev: S.rev, doc: S.doc }]); const want = u.searchParams.get('rev'); if (want && want !== 'eq.' + S.rev) return send(res, 200, []); const b = json(); S.rev = b.rev; S.doc = b.doc; return send(res, 200, [{ rev: S.rev, doc: S.doc }]); }
    if (p === '/rest/v1/rpc/heat_radio_try') { const w = json().p_who, q = S.tries.get(w) || { n: 0, good: false }; q.n++; S.tries.set(w, q); let all = 0; for (const x of S.tries.values()) if (!x.good) all += x.n; return send(res, 200, String(q.n <= 10 && (q.good || all <= 300))); }
    if (p === '/rest/v1/heat_radio_tries') { const q = S.tries.get(u.searchParams.get('who').slice(3)); q.n = 0; q.good = true; return send(res, 204, ''); }
    if (p === `/storage/v1/object/list/${BUCKET}`) return send(res, 200, [...S.files].map(([k, f]) => ({ id: k, name: k.slice(2), created_at: new Date(f.at).toISOString(), metadata: { size: f.data.length } })));
    if (p.startsWith(`/storage/v1/object/upload/sign/${BUCKET}/`)) { const t = crypto.randomUUID(), path = p.split(BUCKET + '/')[1]; S.signed.set(t, path); return send(res, 200, { url: `/object/upload/sign/${BUCKET}/${path}?token=${t}` }); }
    if (req.method === 'DELETE' && p === `/storage/v1/object/${BUCKET}`) { const L = json().prefixes; for (const k of L) S.files.delete(k); return send(res, 200, L.map((name) => ({ name }))); }
    send(res, 404, { error: 'nothing here: ' + p });
  };
  const srv = http.createServer((req, res) => on(req, res).catch((e) => { console.error(e); try { send(res, 500, { error: 'fake' }); } catch { /* gone */ } })); await new Promise((f) => srv.listen(port, '127.0.0.1', f)); const root = `http://127.0.0.1:${srv.address().port}`, env = { SUPABASE_URL: root, SUPABASE_SECRET_KEYS: JSON.stringify({ default: KEY }) };
  new Function('Deno', stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/heat-radio/index.ts', import.meta.url), 'utf8')))({ env: { get: (k) => (k === 'HEAT_RADIO_CODE' ? S.code : env[k]) }, serve: (h) => { handler = h; } });
  return { S, root, url: root + '/functions/v1/heat-radio', close: () => srv.close() };
}

// ---------------------------------------------------------------- the checks
const sha = (code) => crypto.createHash('sha256').update('heat-radio|' + code).digest('hex');
async function checks() {
  const CODE = 'palm trees at 3 am', F = await fake({ code: CODE }), { S } = F, log = []; const err = console.error; console.error = (...a) => { const t = a.join(' '); if (!/ExperimentalWarning/.test(t)) log.push(t); };
  const ask = async (m, ip = '10.0.0.1') => { const r = await fetch(F.url, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: typeof m === 'string' ? m : JSON.stringify(m) }); return { s: r.status, ...(await r.json()) }; }, get = async () => (await fetch(F.url)).json();
  let n = 0; const ok = (name, a, b = true) => { assert.deepEqual(a, b, name); n++; console.log('  ok  ' + name); };
  const upload = async (key, name = 'Song.mp3', bytes = 5000, type = 'audio/mpeg') => { const p = await ask({ a: 'put', key, name, size: bytes }); if (p.s !== 200) return p; const fd = new FormData(); fd.append('cacheControl', '31536000'); fd.append('', new File([new Uint8Array(bytes)], name, { type })); const r = await fetch(p.url, { method: 'PUT', body: fd }); return { ...p, up: r.status }; };

  ok('before anything is set, players get the built-in stations', await get(), { rev: 0, stations: null });
  ok('a wrong code is refused', (await ask({ a: 'open', h: sha('palm trees at 4 am') })).s, 401); ok('the code itself in the wrong field is refused', (await ask({ a: 'open', code: CODE })).s, 401); ok('an empty guess is refused', (await ask({ a: 'open', h: '' })).s, 401);
  for (const m of [{ a: 'load' }, { a: 'save', rev: 0, stations: [] }, { a: 'put', name: 'x.mp3', size: 9 }, { a: 'drop', path: 't/x' }]) ok(`"${m.a}" without a pass is refused`, (await ask(m)).s, 401);
  const o = await ask({ a: 'open', h: sha(CODE) }), key = o.key; ok('the right code opens it', [o.s, o.rev, o.stations, o.used], [200, 0, null, 0]); ok('the answer never contains the code', JSON.stringify(o).includes(CODE), false);
  ok('a changed pass is refused', (await ask({ a: 'load', key: key.slice(0, -1) + (key.endsWith('0') ? '1' : '0') })).s, 401); const [t, sig] = key.split('.'); ok('a pass cannot be made to last longer', (await ask({ a: 'load', key: (parseInt(t, 36) + 1e6).toString(36) + '.' + sig })).s, 401); ok('an empty signature is refused', (await ask({ a: 'load', key: t + '.' })).s, 401);

  const a = await upload(key), b = await upload(key, 'Other.OGG', 7000, 'audio/ogg'); ok('songs can be uploaded with a pass', [a.up, b.up, S.files.size], [200, 200, 2]);
  ok('an upload address works once, for one file', (await fetch(a.url, { method: 'PUT', body: (() => { const f = new FormData(); f.append('', new File(['x'], 'x.mp3', { type: 'audio/mpeg' })); return f; })() })).status, 409);
  ok('only sound files', (await ask({ a: 'put', key, name: 'evil.html', size: 10 })).s, 415); ok('no huge files', (await ask({ a: 'put', key, name: 'a.mp3', size: 60e6 })).s, 413);
  const song = (p, x = {}) => ({ path: p, title: 'Tide', by: 'Me', secs: 181.234, gain: 0.8, ...x }), st = (id, x = {}) => ({ id, name: 'My FM', sub: 'Mine', col: '#FF2E63', on: true, mix: false, tracks: [], ...x });
  const s1 = await ask({ a: 'save', key, rev: 0, stations: [st('mine01', { tracks: [song(a.path), song(b.path)] }), st('lava', { on: false }), st('hib')] }); ok('the list is saved', [s1.s, s1.rev, s1.lost, s1.used], [200, 1, 0, 12000]);
  const g = await get(); ok('players only get what is switched on', g.stations.map((s) => s.id), ['mine01', 'hib']); ok('with the songs in order', g.stations[0].tracks.map((x) => x.path), [a.path, b.path]);
  ok('saving over a newer version is refused', [(await ask({ a: 'save', key, rev: 0, stations: [] })).error, S.rev], ['newer', 1]);
  const s2 = await ask({ a: 'save', key, rev: 1, stations: [st('mine01', { name: '  A\u202e<b>\n  B ', col: 'red;', tracks: [song(a.path, { title: 'x'.repeat(200), secs: 1e9, gain: 99, junk: 1 }), song('t/../../x.mp3'), song('https://evil/x.mp3'), song('t/' + crypto.randomUUID() + '.mp3'), { path: a.path }] }), st('mine01'), st('NO!'), null] });
  ok('nonsense is cleaned up', [s2.stations.length, s2.stations[0].name, s2.stations[0].col, s2.stations[0].tracks, s2.lost], [1, 'A <b> B', '#ff6b35', [{ path: a.path, title: 'x'.repeat(80), by: 'Me', secs: 36000, gain: 4 }], 1]);
  ok('a song taken off the list is deleted', [S.files.has(b.path), S.files.has(a.path), s2.used], [false, true, 5000]);
  const c = await upload(key), d = await upload(key); S.files.get(c.path).at -= 5 * 3600e3; await ask({ a: 'save', key, rev: 2, stations: s2.stations }); ok('forgotten uploads go after some hours, fresh ones stay', [S.files.has(c.path), S.files.has(d.path)], [false, true]);
  ok('an upload can be taken back', [(await ask({ a: 'drop', key, path: d.path })).ok, S.files.has(d.path)], [true, false]); ok('but not a song that is on air', [(await ask({ a: 'drop', key, path: a.path })).ok, S.files.has(a.path)], [false, true]);
  ok('too many stations are refused', (await ask({ a: 'save', key, rev: 3, stations: Array.from({ length: 41 }, (_, i) => st('s' + i + 'x')) })).s, 400); ok('too many songs are refused', (await ask({ a: 'save', key, rev: 3, stations: [st('mine01', { tracks: Array.from({ length: 801 }, () => song(a.path)) })] })).s, 400);
  ok('broken requests are refused', [(await ask('{')).s, (await ask('null')).s, (await ask({ a: 'dance', key })).s, (await fetch(F.url, { method: 'PUT', body: 'x' })).status], [400, 401, 400, 405]);
  const pre = await fetch(F.url, { method: 'OPTIONS' }); ok('browsers on other sites may ask', [pre.status, pre.headers.get('access-control-allow-origin')], [204, '*']);

  let last = 0; for (let i = 0; i < 12; i++) last = (await ask({ a: 'open', h: sha('guess' + i) }, '10.9.9.9')).s; ok('ten wrong guesses and an address has to wait', last, 429); ok('even with the right code', (await ask({ a: 'open', h: sha(CODE) }, '10.9.9.9')).s, 429); ok('while the owner still gets in', (await ask({ a: 'open', h: sha(CODE) })).s, 200);
  for (let i = 0; i < 320; i++) await ask({ a: 'open', h: sha('g' + i) }, '10.1.' + (i >> 8) + '.' + (i & 255)); ok('guessing from many addresses is stopped too', (await ask({ a: 'open', h: sha(CODE) }, '10.2.0.1')).s, 429); ok('and still the owner gets in', (await ask({ a: 'open', h: sha(CODE) })).s, 200);
  S.code = 'a different code'; ok('a new code ends old passes', (await ask({ a: 'load', key })).s, 401); S.code = 'short'; ok('without a proper code nobody gets in', [(await ask({ a: 'open', h: sha('short') })).error, (await ask({ a: 'load', key })).s], ['setup', 401]); S.code = CODE;
  ok('nothing went wrong inside', log, []); console.error = err; F.close(); console.log(`\n${n} checks passed`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  if (process.argv[2] === 'serve') { const F = await fake({ port: +process.argv[3] || 8790, code: process.argv[4] || 'palm trees at 3 am' }); console.log('The stand-in is at ' + F.url); } else await checks();
}
