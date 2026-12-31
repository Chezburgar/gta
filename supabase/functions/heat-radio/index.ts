// Heat Island radio. Hands every player the list of stations, and lets one person
// change it: whoever knows the code in the HEAT_RADIO_CODE secret. The code is only
// ever compared here, on the server. Nothing in the game or this repository knows it.
//
//   GET                    the stations on air
//   POST {a: 'open', h}    h is the SHA-256 of 'heat-radio|' + code. Answers with a pass
//                          that lasts eight hours, and with the whole list
//   POST {a: 'load' | 'save' | 'put' | 'drop', key, ...}   all of these need the pass
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): unknown };

type Song = { path: string; title: string; by: string; secs: number; gain: number };
type Station = { id: string; name: string; sub: string; col: string; on: boolean; mix: boolean; tracks: Song[] };
type Doc = { stations: Station[] | null };
type Row = { rev: number; doc: Doc };
type Files = Map<string, { size: number; at: number }>;
class Refuse extends Error { code: string; status: number; more: Record<string, unknown>; constructor(code: string, status: number, more: Record<string, unknown> = {}) { super(code); this.code = code; this.status = status; this.more = more; } }

const BUCKET = 'heat-radio', MAX_FILE = 50 * 1024 * 1024, PASS_MS = 8 * 3600e3, MIN_CODE = 8, SONGS = 800, STATIONS = 40;
const TYPES: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm', flac: 'audio/flac' };
const PATH = /^t\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/;
const env = (k: string) => Deno.env.get(k) || '';
const ROOT = env('SUPABASE_URL').replace(/\/$/, '');
const CODE = () => env('HEAT_RADIO_CODE').normalize('NFC').trim();

// ---------------------------------------------------------------- talking to the project
/** The new style of secret key first, the old one as a fallback. */
const KEYS = (() => { let k: Record<string, string> = {}; try { k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); } catch { /* not there */ } return [k.default || Object.values(k)[0], env('SUPABASE_SERVICE_ROLE_KEY')].filter(Boolean) as string[]; })();
async function api(path: string, method = 'GET', body?: unknown, prefer?: string): Promise<Response> {
  let r: Response | null = null;
  for (const k of KEYS) {
    r = await fetch(ROOT + path, { method, headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { authorization: 'Bearer ' + k }), 'content-type': 'application/json', ...(prefer ? { prefer } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status !== 401 && r.status !== 403) return r;
  }
  if (!r) throw new Error('no key to use');
  return r;
}
async function json<T>(r: Response, what: string): Promise<T> { if (!r.ok) throw new Error(`${what}: ${r.status} ${(await r.text()).slice(0, 200)}`); return await r.json() as T; }
async function row(): Promise<Row> { const L = await json<Row[]>(await api('/rest/v1/heat_radio?id=eq.1&select=rev,doc'), 'read'); if (!L[0]) throw new Error('the heat_radio row is missing'); return L[0]; }
/** Every song file with its size and age. */
async function files(): Promise<Files> {
  const M: Files = new Map();
  for (let o = 0; o < 6000; o += 1000) {
    const L = await json<{ id: string | null; name: string; created_at: string; metadata?: { size?: number } }[]>(await api(`/storage/v1/object/list/${BUCKET}`, 'POST', { prefix: 't', limit: 1000, offset: o, sortBy: { column: 'name', order: 'asc' } }), 'list');
    for (const f of L) if (f.id) M.set('t/' + f.name, { size: Number(f.metadata?.size) || 0, at: Date.parse(f.created_at) || 0 });
    if (L.length < 1000) break;
  }
  return M;
}
const remove = (prefixes: string[]) => api(`/storage/v1/object/${BUCKET}`, 'DELETE', { prefixes });
const songsOf = (d: Doc) => new Set((d.stations || []).flatMap((s) => s.tracks.map((t) => t.path)));

// ---------------------------------------------------------------- the code and the pass
const enc = new TextEncoder(), sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Takes the same time whether the first or the last letter is wrong. */
const same = (a: string, b: string) => { const x = enc.encode(a), y = enc.encode(b); let d = x.length ^ y.length; for (let i = 0; i < y.length; i++) d |= (x[i] ?? 0) ^ y[i]; return d === 0; };
/** Signed with the code as well, so a new code makes every old pass worthless. */
async function stamp(until: number) { const k = await crypto.subtle.importKey('raw', await sha(`pass|${CODE()}|${KEYS[0]}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode('until ' + until)))); }
async function check(key: unknown) { const [a, b] = String(key || '').slice(0, 200).split('.'), t = parseInt(a, 36), now = Date.now(); if (CODE().length < MIN_CODE || !(t > now) || t > now + PASS_MS + 6e4 || !same(b || '', await stamp(t))) throw new Refuse('pass', 401); }
/** Who is asking, as a hash: enough to count guesses, useless for anything else. */
async function whois(r: Request) { const h = r.headers, ip = h.get('cf-connecting-ip') || h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown'; return hex(await sha(`who|${ip}|${KEYS[0]}`)).slice(0, 32); }
async function open(r: Request, h: unknown) {
  if (CODE().length < MIN_CODE) throw new Refuse('setup', 503); const who = await whois(r);
  if (await json<boolean>(await api('/rest/v1/rpc/heat_radio_try', 'POST', { p_who: who }), 'count') !== true) throw new Refuse('slow', 429);
  if (!same(String(h ?? '').slice(0, 200), hex(await sha('heat-radio|' + CODE())))) throw new Refuse('no', 401);
  await api(`/rest/v1/heat_radio_tries?who=eq.${who}`, 'PATCH', { n: 0, good: new Date().toISOString() }, 'return=minimal');
  const t = Date.now() + PASS_MS; return { key: `${t.toString(36)}.${await stamp(t)}`, ...state(await row(), await files()) };
}

// ---------------------------------------------------------------- the list
const state = (R: Row, F: Files) => { let used = 0; for (const f of F.values()) used += f.size; return { rev: R.rev, stations: R.doc.stations, used }; };
let memo = { t: 0, body: '' };
/** What players get: the stations that are switched on. */
async function onAir() { if (Date.now() - memo.t > 12e3) { const { rev, doc } = await row(); memo = { t: Date.now(), body: JSON.stringify({ rev, stations: doc.stations?.filter((s) => s.on) ?? null }) }; } return memo.body; }
// deno-lint-ignore no-control-regex
const line = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (x: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(x)) ? Math.min(hi, Math.max(lo, Number(x))) : d);
/** Only what the game understands gets in. */
// deno-lint-ignore no-explicit-any
function clean(L: any): Station[] {
  if (!Array.isArray(L) || L.length > STATIONS) throw new Refuse('list', 400, { max: STATIONS }); const seen = new Set<string>(), out: Station[] = []; let n = 0;
  for (const s of L) {
    const id = String(s?.id || ''); if (!/^[a-z0-9]{3,24}$/.test(id) || seen.has(id)) continue; seen.add(id); const tracks: Song[] = [];
    for (const t of Array.isArray(s.tracks) ? s.tracks : []) if (PATH.test(String(t?.path)) && Number(t?.secs) > 0) tracks.push({ path: String(t.path), title: line(t.title, 80) || 'Untitled', by: line(t.by, 60), secs: Math.round(num(t.secs, 1, 36000, 1) * 100) / 100, gain: Math.round(num(t.gain, 0.1, 4, 1) * 1000) / 1000 });
    if ((n += tracks.length) > SONGS) throw new Refuse('songs', 400, { max: SONGS }); out.push({ id, name: line(s.name, 28) || 'No name', sub: line(s.sub, 48), col: /^#[0-9a-f]{6}$/i.test(s.col) ? s.col.toLowerCase() : '#ff6b35', on: s.on !== false, mix: s.mix === true, tracks });
  }
  return out;
}
async function save(rev: unknown, list: unknown) {
  const stations = clean(list), F = await files(), old = await row(); let lost = 0; if (old.rev !== Number(rev)) throw new Refuse('newer', 409, state(old, F));
  for (const s of stations) { const n = s.tracks.length; s.tracks = s.tracks.filter((t) => F.has(t.path)); lost += n - s.tracks.length; }
  const L = await json<Row[]>(await api(`/rest/v1/heat_radio?id=eq.1&rev=eq.${old.rev}&select=rev,doc`, 'PATCH', { rev: old.rev + 1, doc: { stations }, saved_at: new Date().toISOString() }, 'return=representation'), 'write');
  if (!L[0]) throw new Refuse('newer', 409, state(await row(), F)); memo.t = 0;
  // the songs just taken off the list, and uploads from long ago that never got onto it
  const now = songsOf(L[0].doc), was = songsOf(old.doc), gone = [...F].filter(([p, f]) => !now.has(p) && (was.has(p) || f.at < Date.now() - 3 * 3600e3)).map(([p]) => p).slice(0, 900);
  if (gone.length && (await remove(gone)).ok) for (const p of gone) F.delete(p); return { ...state(L[0], F), lost };
}
/** Somewhere to send one song straight to. Good for that one file only. */
async function put(name: unknown, size: unknown) {
  const ext = /\.([a-z0-9]{2,4})$/i.exec(String(name || ''))?.[1].toLowerCase() || '', type = TYPES[ext]; if (!type) throw new Refuse('type', 415); if (!(Number(size) > 0) || Number(size) > MAX_FILE) throw new Refuse('size', 413, { max: MAX_FILE });
  const path = `t/${crypto.randomUUID()}.${ext}`, r = await json<{ url: string }>(await api(`/storage/v1/object/upload/sign/${BUCKET}/${path}`, 'POST', {}), 'sign'); return { path, type, url: `${ROOT}/storage/v1${r.url}` };
}
/** Takes back an upload that never made it onto the list. */
async function drop(path: unknown) { const p = String(path || ''); if (!PATH.test(p)) throw new Refuse('path', 400); if (songsOf((await row()).doc).has(p)) return { ok: false }; return { ok: (await remove([p])).ok }; }

// ---------------------------------------------------------------- requests
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const say = (b: unknown, status = 200, more: Record<string, string> = {}) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...CORS, ...more } });
Deno.serve(async (r) => {
  try {
    if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (r.method === 'GET') return say(await onAir(), 200, { 'cache-control': 'public, max-age=30' });
    if (r.method !== 'POST') return say({ error: 'method' }, 405); if (Number(r.headers.get('content-length')) > 1e6) return say({ error: 'long' }, 413);
    // deno-lint-ignore no-explicit-any
    let m: any; try { const t = await r.text(); if (t.length > 1e6) return say({ error: 'long' }, 413); m = JSON.parse(t); } catch { return say({ error: 'json' }, 400); }
    if (m?.a === 'open') return say(await open(r, m.h)); await check(m?.key);
    if (m.a === 'load') return say(state(await row(), await files())); if (m.a === 'save') return say(await save(m.rev, m.stations)); if (m.a === 'put') return say(await put(m.name, m.size)); if (m.a === 'drop') return say(await drop(m.path)); return say({ error: 'what' }, 400);
  } catch (e) { if (e instanceof Refuse) return say({ error: e.code, ...e.more }, e.status); console.error('heat-radio', e instanceof Error ? e.message : e); return say({ error: 'server' }, 500); }
});
