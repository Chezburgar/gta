// What you own and who you are. Saved in the browser.
import { firstLook } from '../data/people.js';
import { faceOf } from '../data/faces.js';
import { clamp } from '../core/util.js';

const KEY = 'heat-island-1';
const store = (() => { try { const t = '__hi'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; } catch { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), fake: true }; } })();
export const savesWork = !store.fake;
const rid = () => Array.from({ length: 8 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
const fresh = () => ({ v: 1, id: rid(), name: '', cash: 2500, xp: 0, guns: { 'deacon-45': {} }, ammo: { light: 96, heavy: 48 }, thrown: {}, cars: [], homes: [], look: firstLook(), wardrobe: {}, stats: { kills: 0, deaths: 0, jobs: 0, busted: 0, driven: 0, stolen: 0, earned: 0, best: {}, time: 0 }, done: {}, seen: {}, way: null, view: 1, set: { q: null, auto: true, sens: 1, invert: false, vol: 0.8, music: 0.6, radio: 0, mph: false, names: true, blood: true, adult: false, fov: 62, touch: 1 } });
/** Experience needed to reach a rank. */
export const xpFor = (rank) => Math.round(650 * Math.pow(rank - 1, 1.42));
export const rankOf = (xp) => { let r = 1; while (r < 200 && xp >= xpFor(r + 1)) r++; return r; };
export const RANKS = [[1, 'Tourist'], [5, 'Beach bum'], [10, 'Errand runner'], [16, 'Regular'], [24, 'Local'], [34, 'Fixer'], [46, 'Big fish'], [60, 'Untouchable'], [80, 'Volcano royalty']];
export const rankName = (r) => { let n = ''; for (const [a, b] of RANKS) if (r >= a) n = b; return n; };

export function loadProfile() {
  let p = null; try { p = JSON.parse(store.getItem(KEY) || 'null'); } catch { p = null; } const f = fresh(); if (p && p.v === 1) { p = { ...f, ...p, set: { ...f.set, ...p.set }, stats: { ...f.stats, ...p.stats } }; } else p = f; if (p.look) p.look.face = faceOf(p.look); p.cash = clamp(+p.cash || 0, 0, 1e12);
  let T = 0; Object.defineProperties(p, { save: { value: (now) => { const w = () => { T = 0; try { store.setItem(KEY, JSON.stringify(p)); } catch { /* storage is full or blocked */ } }; if (now) { clearTimeout(T); w(); } else if (!T) T = setTimeout(w, 1500); } }, wipe: { value: () => { store.removeItem(KEY); } }, rank: { get: () => rankOf(p.xp) } }); return p;
}
