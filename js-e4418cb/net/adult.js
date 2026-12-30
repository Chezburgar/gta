// The lock on grown-up voice lines. The password is checked by the heat-adult function
// and isn't written down anywhere in the game.
import { ADULT } from './config.js';
import { sha256 } from '../core/sha.js';

const WHY = { no: 'That’s not it.', slow: 'Too many tries. Wait a quarter of an hour.', setup: 'No password has been set for this yet.' };
async function ask(h) {
  let r, j; try { r = await fetch(ADULT, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ h }) }); j = await r.json(); } catch { throw Object.assign(new Error('The server didn’t answer. Try again in a moment.'), { code: 'net' }); }
  if (!r.ok) throw Object.assign(new Error(WHY[j.error] || `The server had a problem (${r.status}). Try again in a moment.`), { code: j.error });
}
/** Tries a password. Once it’s right, this browser may switch freely. */
export async function unlock(prof, word) { const h = await sha256('heat-adult|' + word.normalize('NFC').trim().toLowerCase()); await ask(h); prof.set.pass = h; }
/** Those who switched it on before there was a password, or whose password has been changed since, start out locked. */
export async function recheck(prof) { const S = prof.set; if (!S.pass) { S.adult = false; return; } try { await ask(S.pass); } catch (e) { if (e.code === 'no') { S.adult = false; S.pass = null; prof.save(); } } }
