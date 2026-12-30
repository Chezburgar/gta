// Turns a catalogue entry into geometry and mounting points, with a small cache.
import { archetype } from './archetypes.js';
import { buildCar } from './carstyle.js';
import { ODD } from './oddcars.js';
import { buildBike, BIKE, PEGS } from './bikes.js';
import { RIG } from './rigs.js';
import { BOAT } from './boats.js';
import { AIR } from './aircraft.js';
import { VEH } from '../data/vehicles.js';
import { cutDoors } from './doors.js';
import { cutTrunk } from './lid.js';

function shell(D, lo, mods) {
  const S = archetype(D.key, { ...D.S, x: D.S.x ? D.S.x.slice() : [], gh: D.S.gh ? { ...D.S.gh } : {} });
  if (mods) { if (mods.wing !== undefined) S.wing = mods.wing || null; if (mods.wheel) S.wheel = mods.wheel + '|' + (S.wheel || 'five|low').split('|')[1]; if (mods.kit) for (const k of ['splitter', 'skirt', 'diffuser']) if (!S.x.includes(k)) S.x.push(k); if (mods.hood && !S.x.includes(mods.hood)) S.x.push(mods.hood); if (mods.stripes && !S.x.includes('stripes')) S.x.push('stripes'); if (mods.low) { S.gap = Math.max(0.015, (S.gap ?? 0.04) - 0.02); } }
  const s = buildCar(S, lo), g = S.gh, zS = s.zF - (S.open ? S.open[0] : g.A1) * S.L - (S.open ? 0.86 : 0.42), sx = Math.min(0.4, s.hw * (S.mid ? 0.4 : 0.42)), y = (S.ride || 0) + (S.open ? 0.34 : S.H - (S.ride ? 0 : 0) - 1.02), rows = S.open ? (S.open[1] - S.open[0]) * S.L > 1.45 : (g.C1 - g.A1) * S.L > 0.95 && !S.bed;
  const tilt = (x, z, r, w, rad, st) => [1, -1].map((k) => ({ x: x * k, y: r, z, r: rad ?? r, w, key: S.wheel || 'five|low', side: k, steer: !!st })), wx = (z, w) => s.pt(s.Uz(z), 0.6)[0] - w / 2 - 0.005;
  const wheels = [...tilt(S.trk || S.trkF || wx(s.axF, S.wF), s.axF, S.rF, S.wF, S.rF, 1), ...tilt(S.trk || S.trkR || wx(s.axR, S.wR), s.axR, S.rR, S.wR, S.rR)];
  const hx = s.hw * (S.hl[0] + S.hl[1]) / 2, hh = (S.hl[2] + S.hl[3]) / 2, tx = s.hw * (S.tl[0] + S.tl[1]) / 2, H = S.H + (S.ride || 0);
  const b = s.b; s.b = s.grid = null; if (S.wingDoor === undefined) S.wingDoor = WINGS.has(D.key) && !S.open;
  return { b, L: S.L, W: S.W, H, wheels, cut: s.lines ? (M) => cutDoors(s, S, M) : null, boot: S.bed || (S.open && s.cut[1] - s.zR < 0.6) ? null : (M) => cutTrunk(s, S, M), seats: [[sx, y, zS], [-sx, y, zS], ...(rows ? [[sx, y, zS - 0.86], [-sx, y, zS - 0.86]] : [])], head: [[hx, s.lowC(0) + hh * (s.top(0) - s.lowC(0)), s.zF - 0.05]], tail: [[tx, s.lowC(1) + 0.6 * (s.top(1) - s.lowC(1)), s.zR + 0.05]], exhaust: S.exhaust === 0 ? [] : [[S.center ? 0 : s.hw * 0.6, s.lowC(1) + 0.05, s.zR - 0.05]], open: !!S.open, eye: [sx, S.open ? y + 0.74 : H - 0.2, zS + 0.22], belt: s.top(0.5), siren: S.x.includes('siren') ? [0, H + 0.1, s.zF - g.A1 * S.L - 0.3] : null, bed: S.bed ? [s.lowC(0.7) + 0.34, s.zF - S.bed[0] * S.L, s.zF - S.bed[1] * S.L] : null, doorZ: zS + 0.35, doors: s.lines || null, floor: s.lines ? s.pt(s.Uz((s.lines[0] + s.lines[1]) / 2), 0.107)[1] : undefined, outZ: s.lines ? [0, 1, 2, 3].map((i) => s.lines[i < 2 ? 1 : s.lines.length - 1] - 0.1) : null, hood: [0, s.deck(0, s.zF - g.A0 * S.L * 0.55)[1], s.zF - g.A0 * S.L * 0.55] };
}
const WINGS = new Set(['wedge', 'hyper', 'lemans']); // doors that swing up
export function buildModel(D, lo = false, mods = null) {
  let r; if (D.build === 'shell') r = shell(D, lo, mods); else if (D.build === 'odd') r = ODD[D.key]({ ...D.S, wheel: D.S.wheel || 'steel|off' }, lo); else if (D.build === 'bike') { r = buildBike({ ...BIKE[D.key], ...D.S }, lo); r.pegs = PEGS[r.seats[0][3]] || PEGS.bike; } else if (D.build === 'rig') r = RIG[D.key]({ ...D.S }, lo); else if (D.build === 'boat') r = BOAT[D.key]({ ...D.S }, lo); else r = AIR[D.key]({ ...D.S }, lo);
  const { b, parts = [], ...rest } = r, geo = b.geometry(); b.p = b.n = b.c = b.m = b.u = b.ix = null; return { geo, parts: parts.map(({ b: pb, ...p }) => ({ ...p, geo: pb.geometry() })), ...rest };
}
const cache = new Map(); const LIMIT = 90;
/** Cached model for a catalogue id. Modified cars get their own entry through modKey. */
export function modelOf(id, lo = false, mods = null) {
  const k = id + (lo ? '!' : '') + (mods ? '#' + modKey(mods) : ''); let m = cache.get(k); if (m) { cache.delete(k); cache.set(k, m); return m; }
  m = buildModel(VEH[id], lo, mods); m.id = id; m.refs = 0; cache.set(k, m);
  if (cache.size > LIMIT) for (const [q, o] of cache) { if (o.refs > 0 || q === k) continue; o.geo.dispose(); o.split?.dispose(); o.lid?.dispose(); for (const p of o.parts) p.geo.dispose(); cache.delete(q); if (cache.size <= LIMIT) break; }
  return m;
}
const splits = [];
/** The same car with its doors cut out, made when first asked for. A dozen are kept. */
export function splitOf(M) {
  if (M.split) return M.split; if (!M.cut) return null; M.split = M.cut(M); M.split.use = 0; splits.push(M);
  for (let i = 0; splits.length > 12 && i < splits.length; ) { const o = splits[i]; if (!o.split || (o !== M && o.split.use <= 0)) { o.split?.dispose(); o.split = null; splits.splice(i, 1); } else i++; } return M.split;
}
const lids = [];
/** The same car with its trunk lid or tailgate cut out. Six are kept. */
export function lidOf(M) {
  if (M.lid) return M.lid; if (!M.boot) return null; M.lid = M.boot(M); M.lid.use = 0; lids.push(M);
  for (let i = 0; lids.length > 6 && i < lids.length; ) { const o = lids[i]; if (o !== M && o.lid && o.lid.use > 0) { i++; continue; } if (o === M) { i++; continue; } o.lid?.dispose(); o.lid = null; lids.splice(i, 1); } return M.lid;
}
export const modKey = (m) => [m.wing, m.wheel, m.kit ? 1 : 0, m.hood || '', m.stripes ? 1 : 0, m.low ? 1 : 0].join(',');
export const isBuilt = (id, lo = false) => cache.has(id + (lo ? '!' : ''));
