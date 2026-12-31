// Heat Island: is this the password for grown-up voice lines? The password is in the
// project's vault under the name heat_adult_code and is only ever compared here.
// Nothing in the game or this repository knows it.
//
//   POST {h}    h is the SHA-256 of 'heat-adult|' + the password in small letters.
//               200 yes, 401 no, 429 too many tries, 503 no password has been set
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): unknown };

const env = (k: string) => Deno.env.get(k) || '', ROOT = env('SUPABASE_URL').replace(/\/$/, '');
/** The new style of secret key first, the old one as a fallback. */
const KEYS = (() => { let k: Record<string, string> = {}; try { k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); } catch { /* not there */ } return [k.default || Object.values(k)[0], env('SUPABASE_SERVICE_ROLE_KEY')].filter(Boolean) as string[]; })();
async function api(path: string, method: string, body: unknown): Promise<Response> {
  let r: Response | null = null;
  for (const k of KEYS) {
    r = await fetch(ROOT + path, { method, headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { authorization: 'Bearer ' + k }), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status !== 401 && r.status !== 403) break;
  }
  if (!r) throw new Error('no key to use'); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r;
}
const enc = new TextEncoder(), sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Takes the same time whether the first or the last letter is wrong. */
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i); return d === 0; };
/** Who is asking, as a hash: enough to count guesses, useless for anything else. */
async function whois(r: Request) { const h = r.headers, ip = h.get('cf-connecting-ip') || h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown'; return 'adult-' + (await sha(`adult|${ip}|${KEYS[0]}`)).slice(0, 32); }

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const say = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
Deno.serve(async (r) => {
  try {
    if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (r.method !== 'POST') return say({ error: 'method' }, 405); if (Number(r.headers.get('content-length')) > 500) return say({ error: 'long' }, 413);
    let h = ''; try { h = String(JSON.parse((await r.text()).slice(0, 500))?.h ?? ''); } catch { return say({ error: 'json' }, 400); }
    const code = String(await (await api('/rest/v1/rpc/heat_adult_code', 'POST', {})).json() || '').normalize('NFC').trim().toLowerCase(); if (!code) return say({ error: 'setup' }, 503);
    const who = await whois(r); if (await (await api('/rest/v1/rpc/heat_radio_try', 'POST', { p_who: who })).json() !== true) return say({ error: 'slow' }, 429);
    if (!same(h.slice(0, 200), await sha('heat-adult|' + code))) return say({ error: 'no' }, 401);
    await api(`/rest/v1/heat_radio_tries?who=eq.${who}`, 'PATCH', { n: 0, good: new Date().toISOString() }); return say({ ok: true });
  } catch (e) { console.error('heat-adult', e instanceof Error ? e.message : e); return say({ error: 'server' }, 500); }
});
