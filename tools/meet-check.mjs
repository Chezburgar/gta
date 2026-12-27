// Tries the meeting point the game uses on plain web hosting: two made-up players meet
// in an empty room, pass each other a line and leave again.   npm run meet-check
// Another address can follow:   node tools/meet-check.mjs https://…/functions/v1/heat-meet
import assert from 'node:assert/strict';
import { MEET } from '../public/js/net/config.js';

const url = process.argv[2] || MEET, wait = (ms) => new Promise((f) => setTimeout(f, ms));
async function ask(m) { const t = Date.now(), r = await fetch(url, { method: 'POST', body: JSON.stringify(m) }), q = await r.json().catch(() => ({})); return { ...q, status: r.status, ms: Date.now() - t }; }
const me = (p) => ({ id: p.id, key: p.key, isle: p.isle, off: p.off, name: 'Check' }), room = 'check-' + Math.random().toString(36).slice(2, 8), IN = [];
try {
  const now = await (await fetch(url)).json(); assert.equal(now.game, 'heat-island', 'something else answers at that address'); console.log(`Playing right now: ${now.players}, ${now.open} of them on public islands.`);
  for (const name of ['Check one', 'Check two']) { const p = await ask({ a: 'join', room, name }); assert.equal(p.status, 200, 'nobody can join: ' + (p.error || p.status)); IN.push(p); }
  const [a, b] = IN; assert.equal(a.isle, b.isle); assert.deepEqual(b.who.map((w) => w[0]), [a.id]); console.log(`Joining works (${a.ms} ms and ${b.ms} ms).`);
  const line = ask({ a: 'post', ...me(a), got: 0, wait: 20, hurry: true }); await wait(2500); const t = Date.now(), s = await ask({ a: 'post', ...me(b), got: 0, out: [[a.id, { hello: 1 }]] }); assert.equal(s.status, 200, 'sending: ' + (s.error || s.status)); const m = await line; assert.equal(m.mail?.[0]?.[2]?.hello, 1, 'the line got lost'); console.log(`A line arrives after ${Date.now() - t} ms.`);
  const no = await ask({ a: 'post', ...me(a), key: b.key }); assert.equal(no.status, 401, 'a wrong pass must be refused'); console.log('Strangers can’t read other people’s lines.');
  if (!a.turn) console.log('No relay password is set. Players on strict networks can’t connect without it (secret HEAT_TURN_PASSWORD).');
  else { const r = await ask({ a: 'relay', ...me(a) }); console.log(r.ok ? `The relay accepts the password (${r.ms} ms).` : `The relay doesn’t accept the password: ${r.why || r.error}`); if (!r.ok) process.exitCode = 1; }
} catch (e) { console.error('The meeting point doesn’t work:', e.cause?.message || e.message); process.exitCode = 1; } finally { for (const p of IN) if (p.id) await ask({ a: 'bye', id: p.id, key: p.key, isle: p.isle }).catch(() => {}); }
