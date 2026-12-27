// Heat Island's meeting point. Browsers can only connect to each other after they have
// swapped a few lines of connection data. This function passes those on and nothing
// else: the game itself runs directly between the players.
//
//   GET                                    how many are playing, and how many of them on public islands
//   POST {a: 'join', room?, name}          a place on an island, with a pass for the rest
//   POST {a: 'post', id, key, isle, ...}   stays on the list, sends out: [[to, data], ...],
//                                          and with wait: seconds holds the line until there is mail
//   POST {a: 'bye', id, key, isle}         leaves
//
// HEAT_TURN_PASSWORD (a secret, optional) is the password of the relay for players whose
// networks don't let them connect directly. Whoever joins gets it, their browser needs it.
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): unknown };

type Mail = { n: number; dst: string; src: string; d: unknown };
type Wait = { id: string; got: number; hurry: boolean; until: number; done: (L: Mail[]) => void };
class Refuse extends Error { code: string; status: number; constructor(code: string, status: number) { super(code); this.code = code; this.status = status; } }

const DAY = 1440, HOLD = 45, env = (k: string) => Deno.env.get(k) || '', ROOT = env('SUPABASE_URL').replace(/\/$/, '');

// ---------------------------------------------------------------- talking to the project
/** The new style of secret key first, the old one as a fallback. */
const KEYS = (() => { let k: Record<string, string> = {}; try { k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); } catch { /* not there */ } return [k.default || Object.values(k)[0], env('SUPABASE_SERVICE_ROLE_KEY')].filter(Boolean) as string[]; })();
async function api(path: string, method: string, body?: unknown): Promise<Response> {
  let r: Response | null = null;
  for (const k of KEYS) { r = await fetch(ROOT + path, { method, headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { authorization: 'Bearer ' + k }), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); if (r.status !== 401 && r.status !== 403) return r; }
  if (!r) throw new Error('no key to use'); return r;
}
async function call<T>(name: string, args: unknown): Promise<T> { const r = await api('/rest/v1/rpc/heat_meet_' + name, 'POST', args); if (!r.ok) throw new Error(`${name}: ${r.status} ${(await r.text()).slice(0, 200)}`); return await r.json() as T; }

// ---------------------------------------------------------------- who is asking
const enc = new TextEncoder(), hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
let seal: Promise<CryptoKey> | null = null;
async function stamp(s: string) { seal ??= crypto.subtle.digest('SHA-256', enc.encode('meet|' + KEYS[0])).then((k) => crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])); return hex(await crypto.subtle.sign('HMAC', await seal, enc.encode(s))).slice(0, 32); }
/** An address as a hash: enough to count players behind it, useless for anything else. */
const whois = (r: Request) => stamp('who|' + (r.headers.get('cf-connecting-ip') || r.headers.get('x-real-ip') || r.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown'));
const pick = (n: number) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); };
// deno-lint-ignore no-control-regex
const nameOf = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Player';
const num = (x: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(x)) ? Math.min(hi, Math.max(lo, Number(x))) : d);

// ---------------------------------------------------------------- holding the line
// Everybody waiting in this worker shares one look into the mailboxes at a time.
const line = new Map<string, Wait>();
let going = false, nudge: (() => void) | null = null;
const rest = (ms: number) => new Promise<void>((f) => { const end = () => { clearTimeout(t); nudge = null; f(); }, t = setTimeout(end, ms); nudge = end; });
const finish = (w: Wait, L: Mail[]) => { if (line.get(w.id) === w) line.delete(w.id); w.done(L); };
async function watch() {
  if (going) return; going = true; let bad = 0;
  try {
    while (line.size) {
      const W = [...line.values()]; let L: Mail[] = [];
      try { L = await call<Mail[]>('look', { p_ids: W.map((w) => w.id), p_got: W.map((w) => w.got) }); bad = 0; } catch (e) { console.error('heat-meet look', e instanceof Error ? e.message : e); if (++bad > 3) for (const w of W) finish(w, []); }
      for (const w of W) { const M = L.filter((m) => m.dst === w.id); if (M.length || Date.now() > w.until) finish(w, M); }
      if (line.size) await rest([...line.values()].some((w) => w.hurry) ? 450 : 1600);
    }
  } finally { going = false; }
}
const hold = (id: string, got: number, hurry: boolean, secs: number, gone?: AbortSignal) => new Promise<Mail[]>((done) => { const old = line.get(id); if (old) finish(old, []); const w = { id, got, hurry, until: Date.now() + secs * 1000, done }; line.set(id, w); gone?.addEventListener('abort', () => finish(w, [])); if (going) nudge?.(); else watch(); });

// A worker is stopped after a while. Whoever waits in it gets an empty answer and asks again, which starts the next one.
addEventListener('beforeunload', () => { for (const w of [...line.values()]) finish(w, []); });

// ---------------------------------------------------------------- what players can ask for
const turn = () => { const credential = env('HEAT_TURN_PASSWORD').trim(); return credential ? { username: env('HEAT_TURN_USERNAME').trim() || undefined, credential } : null; };
type Ask = { a?: string; room?: unknown; name?: unknown; id?: unknown; key?: unknown; isle?: unknown; off?: unknown; got?: unknown; out?: unknown; wait?: unknown; hurry?: unknown };
async function join(r: Request, m: Ask) {
  const room = String(m.room ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 16); if (m.room != null && room.length < 3) throw new Refuse('code', 400);
  const id = pick(10), t = Date.now() / 1000; // every new island starts in the afternoon
  const q = await call<{ err?: string; isle: string; off: number; now: number; who: [string, string][] }>('enter', { p_id: id, p_isle: room ? 'r-' + room : 'p-' + pick(8), p_pub: !room, p_name: nameOf(m.name), p_addr: await whois(r), p_off: ((15.4 / 24) * DAY - (t % DAY) + DAY) % DAY });
  if (q.err) throw new Refuse(q.err, q.err === 'busy' ? 503 : 409); return { id, key: await stamp(`${id}|${q.isle}`), isle: q.isle, room: room || null, off: q.off, now: q.now, who: q.who, turn: turn() };
}
async function pass(m: Ask) { const id = String(m.id ?? '').slice(0, 24), isle = String(m.isle ?? '').slice(0, 32); if (!/^[a-z0-9]{8,24}$/.test(id) || !/^[pr]-[a-z0-9-]{3,24}$/.test(isle) || String(m.key) !== await stamp(`${id}|${isle}`)) throw new Refuse('pass', 401); return { id, isle }; }
async function post(r: Request, m: Ask) {
  const { id, isle } = await pass(m), got = Math.floor(num(m.got, 0, 1e15, 0)), out = (Array.isArray(m.out) ? m.out : []).slice(0, 60).filter((o) => Array.isArray(o) && typeof o[0] === 'string' && o[1] && typeof o[1] === 'object' && JSON.stringify(o[1]).length < 12000);
  const q = await call<{ err?: string; who: [string, string][] }>('post', { p_id: id, p_isle: isle, p_pub: isle[0] === 'p', p_name: nameOf(m.name), p_addr: await whois(r), p_off: num(m.off, 0, DAY, 0), p_got: got, p_out: out }); if (q.err) throw new Refuse(q.err, 409);
  if (out.some((o) => line.has(o[0]))) nudge?.(); const secs = num(m.wait, 0, HOLD, 0), L = secs ? await hold(id, got, !!m.hurry, secs, r.signal) : []; return { who: q.who, mail: L.map((x) => [x.n, x.src, x.d]) };
}
async function bye(m: Ask) { const { id } = await pass(m), w = line.get(id); if (w) finish(w, []); await api('/rest/v1/heat_meet_who?id=eq.' + id, 'DELETE'); return { ok: true }; }
let memo = { t: 0, players: 0, open: 0 };
async function crowd() { if (Date.now() - memo.t > 1e4) { const since = new Date(Date.now() - 65e3).toISOString(), r = await api('/rest/v1/heat_meet_who?select=isle&limit=800&seen=gt.' + since, 'GET'), L: { isle: string }[] = r.ok ? await r.json() : []; memo = { t: Date.now(), players: L.length, open: L.filter((w) => w.isle[0] === 'p').length }; } return { game: 'heat-island', players: memo.players, open: memo.open }; }

// ---------------------------------------------------------------- requests
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const say = (b: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...CORS, ...more } });
Deno.serve(async (r) => {
  try {
    if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (r.method === 'GET') return say(await crowd(), 200, { 'cache-control': 'public, max-age=15' });
    if (r.method !== 'POST') return say({ error: 'method' }, 405);
    let m: Ask; try { const t = await r.text(); if (t.length > 200000) return say({ error: 'long' }, 413); m = JSON.parse(t); } catch { return say({ error: 'json' }, 400); }
    if (m?.a === 'join') return say(await join(r, m)); if (m?.a === 'post') return say(await post(r, m)); if (m?.a === 'bye') return say(await bye(m)); return say({ error: 'what' }, 400);
  } catch (e) { if (e instanceof Refuse) return say({ error: e.code }, e.status); console.error('heat-meet', e instanceof Error ? e.message : e); return say({ error: 'server' }, 500); }
});
