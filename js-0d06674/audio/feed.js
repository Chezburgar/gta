// What is on air. The owner's stations come from a small server function (see
// supabase/functions/heat-radio). Until that answers, or when nothing was ever
// set there, the island's own nine are on.
import { clamp } from '../core/util.js';
import { RADIO } from '../net/config.js';
import { STATIONS } from './radio.js';

const KEY = 'heat.radio', OWN = new Map(STATIONS.map((s) => [s.id, s]));
const COL = { lava: '#ff2e63', hib: '#3fbf6a', club: '#9a6bff', pap: '#ff8a1f', blk: '#4d8dff', low: '#ffc145', rust: '#d4552d', dust: '#d9a066', deep: '#1fb5a8' };
const text = (x, n) => String(x ?? '').trim().slice(0, n);
/** A station from the server in the form the game uses, or null if it makes no sense. */
export function station(s) {
  const id = String(s?.id || ''), gen = OWN.get(id) || null; if (!/^[a-z0-9]{3,24}$/.test(id)) return null;
  const tracks = (Array.isArray(s.tracks) ? s.tracks : []).filter((t) => /^t\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(t?.path) && t.secs > 0).map((t) => ({ path: t.path, title: text(t.title, 80) || 'Untitled', by: text(t.by, 60), secs: +t.secs, gain: clamp(+t.gain || 1, 0.1, 4) }));
  return { id, name: text(s.name, 28) || gen?.name || 'No name', sub: s.sub == null ? gen?.sub || '' : text(s.sub, 48), col: /^#[0-9a-f]{6}$/i.test(s.col) ? s.col : COL[id] || '#ff6b35', on: s.on !== false, mix: s.mix === true, tracks, gen };
}
/** Everything the owner can edit: their list, then any of the island's own that are not on it. */
export const everything = (L) => { const S = (Array.isArray(L) ? L : STATIONS.map(({ id }) => ({ id }))).map(station).filter(Boolean); for (const { id } of STATIONS) if (!S.some((s) => s.id === id)) S.push(station({ id, on: false })); return S; };
/** The dial as players see it. A station without songs only works if the game makes up its music. */
export const dial = (L) => everything(L).filter((s) => s.on && (s.gen || s.tracks.length));

export class Feed {
  constructor(changed) { this.changed = changed; this.rev = -1; this.at = 0; this.sure = -1e9; this.list = dial(null); let k = null; try { k = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* blocked or broken */ } if (Array.isArray(k?.stations)) this.take(k, true); this.look(); }
  /** The owner just put this on air, so an older answer still on its way is ignored. */
  set(d) { this.sure = performance.now(); this.rev = -1; this.take(d); }
  take(d, quiet) { if (d.rev === this.rev || (d.rev < this.rev && performance.now() - this.sure < 120000)) return; this.rev = d.rev; this.list = dial(d.stations); if (quiet) return; try { d.stations ? localStorage.setItem(KEY, JSON.stringify({ rev: d.rev, stations: d.stations })) : localStorage.removeItem(KEY); } catch { /* not kept */ } this.changed(); }
  /** Asks for the current list, unless that happened less than so many seconds ago. */
  async look(ago = 0) { if (!RADIO || performance.now() - this.at < ago * 1000) return; this.at = performance.now(); try { const r = await fetch(RADIO, { credentials: 'omit' }); if (r.ok) this.take(await r.json()); } catch { /* offline: what we have stays on */ } }
}
