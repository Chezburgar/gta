// Homes for sale. Every home has its own floor plan and taste (data/plans.js); this file turns
// the plan into walls, storeys, stairs, doors and windows, lets world/rooms.js furnish the
// rooms and puts a garden or a roof terrace round it. What can be used goes into play[],
// everything that moves or depends on the owner is built by game/living.js.
import { COL as C_, PAL, lin, gableC } from './buildings.js';
import { DIR, mul, CREAM, GLASS, CHROME, INK } from './interiors.js';
import { homeOf } from '../data/homes.js';
import { planOf } from '../data/plans.js';
import { Space, MAKE, FLOOR, PERK, pieces, OAK, STEEL } from './rooms.js';
import { SITE } from './estates.js';
import './luxe.js';
import { fill } from './fill.js';

const T = 0.22, FL = 0.2, GAP = 0.3, TW = [12, 11.2], WATER = [0.05, 0.47, 0.6];
const NOWIN = new Set(['garage', 'cinema', 'sauna', 'wine', 'armory', 'closet', 'dressing', 'solid', 'dance', 'vault', 'range', 'press', 'treasury', 'silo']), DULL = new Set(['garage', 'cinema', 'sauna', 'bath', 'void', 'court', 'wine', 'workshop', 'armory', 'gym', 'vault', 'range', 'treasury', 'silo', 'throne']);
/** Windows: width, sill, top, how much wall each one gets. */
const WIN = { std: [1.8, 0.9, 2.3, 3.6], wide: [4.0, 0.14, 2.55, 4.4], small: [0.85, 1.15, 2.05, 3.4], tall: [1.1, 0.45, 2.5, 2.9], grid: [2.9, 0.9, 2.75, 3.6], bath: [0.75, 1.55, 2.2, 99], castle: [1.5, 0.6, 3.3, 3.4] };
const SIDE = { s: ['z1', 1], n: ['z0', -1], e: ['x1', -1], w: ['x0', 1] };
const near = (a, b) => Math.abs(a - b) < 1e-6, box4 = (g, x, z, a, b, G) => { const P = [[x - a, z - b], [x + a, z + b]].map(([u, v]) => { const X = g.X(u, v) - G.x, Z = g.Z(u, v) - G.z; return [X * G.c + Z * G.s, -X * G.s + Z * G.c]; }); return [Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.max(P[0][0], P[1][0]), Math.max(P[0][1], P[1][1])]; };

const SHAPES = new Map();
/** Sizes, storeys and place on the lot. ys: height of every floor above the first, hs: height of the rooms, R: outline of every storey. */
export function shape(label) {
  let B = SHAPES.get(label); if (B) return B; const D = homeOf(label), P = planOf(label), { a, b } = P, hs = P.lv.map((l) => l.h || 2.9), ys = []; let y = 0; for (const h of hs) { ys.push(y); y += h + GAP; }
  const sky = D.lot === 'sky' || D.site === 'spire', flat = D.roof === 'flat' || sky, tw = P.tw || TW, R = P.lv.map((l) => l.r || [-a, -b, a, b]); B = { D, P, a, b, hs, ys, R, flat, sky, H: D.H || FL + y - GAP + (flat ? 0.6 : 0.15), oz: P.oz ?? (sky ? -4.3 : D.lot === 'town' ? 0.2 : -0.7), tw, up: P.up ?? (P.deep ? -P.deep : sky ? 5 + D.floors * 3.2 : 0) }; SHAPES.set(label, B); return B;
}
/** The block in the distance. */
export function homeFar(C, F, label) {
  const { D, H, oz, up, ys, R, sky, tw } = shape(label), n = R.length; if (up < 0 || D.site === 'cloud') return; const top = H + (D.roof === 'gable' ? 1.2 : 0); if (sky) C.far(F, 0, 0, ...tw, 0, up, D.base, lin(D.baseTint), 0.4); const one = R.every((q) => q.every((v, i) => near(v, R[0][i])));
  (one ? [R[0]] : R).forEach(([x0, z0, x1, z1], i) => C.far(F, (x0 + x1) / 2, oz + (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, up + (i ? FL + ys[i] : 0), up + (one || i === n - 1 ? top : FL + ys[i + 1]), D.wall, lin(D.tint), 0.3));
}
/** Splits one storey into rooms and the walls between them. */
function split(tree, I) {
  const raw = [], walls = [], cut = (n, q) => {
    if (!Array.isArray(n) || (n[0] !== '|' && n[0] !== '-')) { const [k, o = {}] = Array.isArray(n) ? n : [n]; raw.push({ q, names: k.split('+'), o }); return; }
    const [t, at, dr, A, B] = n, v = t === '|', D = dr === null || dr === 'open' ? [] : (Array.isArray(dr) ? dr : [dr]).map((d) => (Array.isArray(d) ? d : [d])); walls.push({ v, at, lo: v ? q[1] : q[0], hi: v ? q[3] : q[2], open: dr === 'open', doors: D.map(([p, w = 0.95, y = 2.15]) => [p, w, y]).sort((x, y) => x[0] - y[0]) });
    if (v) { cut(A, [q[0], q[1], at, q[3]]); cut(B, [at, q[1], q[2], q[3]]); } else { cut(A, [q[0], q[1], q[2], at]); cut(B, [q[0], at, q[2], q[3]]); }
  }; cut(tree, I); return { raw, walls };
}
const inner = ([x0, z0, x1, z1]) => [x0 + T, z0 + T, x1 - T, z1 - T];
/** Every room of a home and where it is, seen from the middle of the ground floor. */
export function rooms(label) { const { P, R, ys, hs } = shape(label); return P.lv.flatMap((l, i) => [...split(l.t, inner(R[i])).raw.map(({ q, names }) => ({ q, names, y: ys[i], h: hs[i] })), ...[l.deck || []].flat().map((d) => ({ q: d.r, names: ['deck', ...d.k.split('+')], y: ys[i], h: 9 }))]); }
/** What an estate agent would say: how many cars fit in, and what else there is. */
export function facts(label) {
  const { D, P, R, sky } = shape(label), all = P.lv.map((l, i) => split(l.t, inner(R[i])).raw).flat(), N = new Set(all.flatMap((q) => q.names)); for (const l of P.lv) for (const e of [l.deck || []].flat()) for (const k of e.k.split('+')) N.add(k); if (P.pool || P.out?.pool) N.add('pool'); if (P.spa || P.out?.tub || N.has('tub')) N.add('tub'); if (all.some((q) => q.names[0] === 'court')) N.add('court');
  let cars = 0; for (const { q, names } of all) if (names[0] === 'garage') cars += Math.max(1, Math.floor((q[2] - q[0] - 0.5) / 2.7)) * (q[3] - q[1] > 11 ? 2 : 1); cars += P.park || 0; return { cars, sky, boast: P.boast || [], pays: D.pays, rooms: all.filter((q) => !['solid', 'void', 'court', 'garage'].includes(q.names[0])).length, floors: P.lv.length, perks: [...N].map((k) => PERK[k]).filter(Boolean) };
}
/** Everything about taste, with the colours ready to use. */
function dress(D, P) {
  const o = { floor: 'parquet', ft: [1, 1, 1], sofa: 'box', sc: '#8a8f94', bed: 'plain', bc: '#4a6b7a', wood: '#6e4a30', metal: '#c3c8cb', lamp: 'panel', table: 'wood', kit: '#d9d2c4', top: '#a9794e', art: ['art1', 'art2', 'art3'], win: 'std', glow: [1, 0.9, 0.74], shade: '#e8e2d4', cur: '#c9c2b4', trim: '#f4f2ec', rail: 'steel', ...P.S }; for (const k in o) if (typeof o[k] === 'string' && o[k][0] === '#') o[k] = lin(o[k]); o.cc ||= o.sc; if (o.rug === undefined) o.rug = mul(o.sc, 0.8); return o;
}

export function home(C, F0, K0, rng, label, kit) {
  const B = shape(label), { D, P, a, b, H: top, oz, up, hs, ys, R, sky, flat } = B, site = SITE[D.site], n = R.length, town = D.lot === 'town', F = F0.child(0, oz, 0, up), G = F.child(0, 0, 0, FL), r = K0.r, S = dress(D, P), tint = lin(D.tint), seed = 0.3;
  Object.assign(r, { home: D, play: [], seats: [], tvs: [], fires: [], slots: [], doors: [], holes: [], x: G.x, y: G.y, z: G.z, c: G.c, s: G.s, a, b, h: ys[n - 1] + hs[n - 1], lv: R.map((q, i) => [...q, ys[i], ys[i] + hs[i]]), zb: -b + T, glow: S.glow.map((v, i) => v * [0.72, 0.7, 0.76][i]) });
  const W = { C, F0, F, G, r, rng, S, D, P, B, price0: Math.round(D.price / 1000), bay: { x: 0 }, tub: (g, x, z, y) => tub(W, g, x, z, y), pool: (Q, x0, z0, x1, z1, e) => pool(W, Q.G, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, { e }) };
  // ---- the plan: rooms, and what is cut into their walls and floors
  const L = P.lv.map((lv, i) => {
    const K = kit(C, F.child(0, 0, 0, ys[i]), r, FL), I = inner(R[i]), { raw, walls } = split(lv.t, I), out = { n: [], s: [], e: [], w: [] }, l = { i, lv, K, I, walls, out, holes: [], Q: [], raw };
    for (const q of raw) {
      const at = { n: q.q[1], s: q.q[3], w: q.q[0], e: q.q[2] }, lim = { n: I[1], s: I[3], w: I[0], e: I[2] }, side = {}, ins = {}; for (const s of 'nswe') { const v = s === 'e' || s === 'w', lo = v ? q.q[1] : q.q[0], hi = v ? q.q[3] : q.q[2]; if (near(at[s], lim[s])) side[s] = 'out'; else { const w = walls.find((o) => o.v === v && near(o.at, at[s]) && o.lo < hi - 0.01 && o.hi > lo + 0.01); side[s] = w && !w.open ? w : 'open'; } ins[s] = typeof side[s] === 'object' ? 0.07 : 0; }
      if (q.names[0] === 'solid') { if (side.s === 'out') (l.blank ||= []).push(q.q); continue; } const Q = new Space(W, K, [q.q[0] + ins.w, q.q[1] + ins.n, q.q[2] - ins.e, q.q[3] - ins.s], hs[i]); Object.assign(Q, { raw: q.q, names: q.names, main: q.names[0], o: q.o, side, open: [...'nswe'].filter((s) => side[s] === 'open').join('') }); l.Q.push(Q);
      for (const s of 'nswe') if (typeof side[s] === 'object') for (const [p, w, y] of side[s].doors) { const v = s === 'e' || s === 'w'; if (p > (v ? q.q[1] : q.q[0]) && p < (v ? q.q[3] : q.q[2])) Q.door(s, p, w, y); }
      if (Q.main === 'court') Q.h = top - FL - ys[i];
    } return l;
  });
  const lies = (l, x, z) => l.Q.find((Q) => x > Q.raw[0] && x < Q.raw[2] && z > Q.raw[1] && z < Q.raw[3]), open = (l, s, at, w, y0, y1, k) => { const v = s === 'e' || s === 'w', q = R[l.i], e = 0.4, Q = lies(l, v ? (s === 'e' ? q[2] - e : q[0] + e) : at, v ? at : s === 's' ? q[3] - e : q[1] + e); if (Q) Q.door(s, at, w, y1); l.out[s].push({ at, w, y0, y1, k }); };
  open(L[0], 's', P.door, P.gate?.[0] || 1.15, 0, P.gate?.[1] || 2.15, 'h'); const px = P.door;
  for (const Q of L[0].Q) if (Q.main === 'garage') { const x = (Q.x0 + Q.x1) / 2, w = P.port?.[0] || (Q.w > 5.6 ? 5.4 : 3.7); W.bay = { x, w }; open(L[0], 's', x, w, 0, P.port?.[1] || 2.5, 'b'); }
  for (const l of L) for (const [s, at, w = 1.2] of l.lv.back || []) open(l, s, at, w, 0, 2.3, 'p');
  for (const l of L) for (const Q of l.Q) for (const s of 'snew') if (Q.side[s] === 'out' && !(town && s !== 's')) windows(W, l, Q, s);
  // ---- stairs, and the holes they come up through
  L.forEach((l, i) => { for (const [x, z, dir, o = {}] of l.lv.st || []) stairs(W, l, L[i + 1], x, z, dir, o); }); for (const l of L) for (const Q of l.Q) if (Q.main === 'void' && l.i) { l.holes.push(Q.raw); for (const q of L[l.i - 1].Q) q.over.push(Q.raw); }
  husk(W, L, seed); for (const l of L) { inside(W, l); for (const Q of l.Q) if (Q.main === 'void') brink(W, l, Q); }
  // ---- floors, paint, furniture
  let k = 0; for (const l of L) for (const Q of l.Q) finish(W, Q, k++); for (const l of L) for (const d of [l.lv.deck || []].flat()) deck(W, l, d);
  // ---- roofs
  R.forEach(([x0, z0, x1, z1], i) => {
    const last = i === n - 1, y = last ? top : FL + ys[i + 1], cut = [...(last ? [] : [R[i + 1]]), ...L[i].Q.filter((Q) => Q.main === 'court').map((Q) => Q.raw), ...L[i].Q.flatMap((Q) => (Q.o.hatch ? [Q.o.hatch] : []))].map((q) => [q[0], q[2], q[1], q[3]]), low = FL + ys[i] + hs[i]; for (const [u0, u1, v0, v1] of pieces(x0, x1, z0, z1, cut)) { if (last && (D.roof === 'gable' || D.roof === 'tile')) { C.slab(F, (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, low, y, 'roof'); continue; } C.fb.flat(F, (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, y, 'roofGravel', C_.conc); C.slab(F, (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, low, y, 'roof'); }
    if (!last || up < 0 || !(flat || (town && D.H < 6))) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, A = (x1 - x0) / 2, E = (z1 - z0) / 2; for (const [x, z, p, q] of [[cx, z1, A, 0.12], [cx, z0, A, 0.12], [x1, cz, 0.12, E], [x0, cz, 0.12, E]]) { C.pb.box(F, x, z, p + 0.06, q + 0.06, y, y + 0.4, C_.white); C.box(F, x, z, p, q, y, y + 0.4); }
  });
  if (D.roof === 'gable' || D.roof === 'tile') { const [x0, z0, x1, z1] = R[n - 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, A = (x1 - x0) / 2, E = (z1 - z0) / 2, tile = D.roof === 'tile', rl = tile ? 'roofTile' : 'roofShingle', rt = tile ? [0.8, 0.8, 0.8] : rng.pick(PAL.roof), rh = D.rh || 2.6; C.fb.gable(F, cx, cz, A, E, top, rh, 0.55, 'x', rl, rt, D.wall, tint); gableC(C, F, cx, cz, A, E, top, rh, 0.55, 'x'); for (const q of r.fires) { const X = q.x - F.x, Z = q.z - F.z; C.pb.box(F, X * F.c + Z * F.s, -X * F.s + Z * F.c, 0.42, 0.42, top - 0.4, top + rh + 1.1, S.fire === 'stone' ? lin('#8d8a84') : PAL.brick[1]); } }
  if (town) { const g = lin(D.trim), y = 2.62; C.pb.box(F, px, b + 0.75, 1.2, 0.75, y, y + 0.12, C_.white, true); C.gb.box(F, px, b + 1.5, 1.2, 0.03, y + 0.02, y + 0.1, g); if (D.H > 12) { C.pb.box(F, a - 0.7, b + 0.5, 0.3, 0.9, 7, D.H + 2.5, C_.white); C.gb.box(F, a - 0.7, b + 1.44, 0.1, 0.05, 8, D.H + 2.2, g); } }
  // ---- around the house
  r.door = null; C.pb.box(F, px, b + 0.55, 0.85, 0.5, -0.05, FL - 0.02, C_.conc); C.slab(F, px, b + 0.55, 0.85, 0.5, -0.2, FL - 0.02, 'walk').floor = 'walk';
  if (site) site(W); else if (sky) terrace(W); else if (town) { r.sign = L[0].K.at(px - 2.2, b + 0.5, px - 2.2, 30); r.sign.y -= FL; } else garden(W);
  return L[0].K;
}

/** Puts windows where a room meets the outside and nothing else is. */
function windows(W, l, Q, s) {
  const o = Q.o.win, k = (typeof o === 'object' ? o[s] : o) ?? (Q.names.includes('bath') ? 'bath' : Q.names.some((q) => NOWIN.has(q)) ? 'none' : W.S.win), V = WIN[k]; if (!V || Q.main === 'court') return; const v = s === 'e' || s === 'w', lo = v ? Q.z0 : Q.x0, hi = v ? Q.z1 : Q.x1, big = k === 'wide', y1 = Math.min(V[2], Q.h - 0.3), used = l.out[s].filter((q) => q.at > lo && q.at < hi).sort((p, q) => p.at - q.at); let u = lo + 0.35;
  for (const q of [...used, { at: hi, w: -0.1 }]) { const e = q.at - q.w / 2 - (q.w > 0 ? 0.4 : 0.3), len = e - u; if (len > 0.7) { const m = Math.max(1, big ? Math.ceil(len / V[3]) : Math.floor(len / V[3])), w = big ? len / m - 0.24 : Math.min(V[0], len - 0.2); if (w > 0.5) for (let i = 0; i < m; i++) { const at = u + (i + 0.5) * len / m; Q.window(s, at, w, V[1], y1); l.out[s].push({ at, w, y0: V[1], y1, k: 'w' }); } } u = q.at + q.w / 2 + 0.4; }
}

/** Outer walls of every storey with all their openings, and what is solid about them. */
function husk(W, L, seed) {
  const { C, F, G, r, S, D, P, B } = W, { R, ys, hs, a, b, H: top, flat, up } = B, n = R.length, tint = lin(D.tint), frame = S.frame || (flat || S.win === 'grid' ? INK : C_.white), low = P.low || D.wall, plinth = 0;
  for (const l of L) for (const s of 'snew') {
    const [X0, Z0, X1, Z1] = R[l.i], fo = s === 's' ? F.child(0, Z1) : s === 'n' ? F.child(0, Z0, Math.PI) : s === 'e' ? F.child(X1, 0, DIR.e) : F.child(X0, 0, DIR.w), k = SIDE[s][1], v = s === 'e' || s === 'w', E = (v ? [Z0, Z1] : [X0, X1]).map((q) => q * k).sort((p, q) => p - q), lift = FL + ys[l.i], y0 = l.i ? lift : plinth, last = l.i === n - 1, y1 = last ? Math.min(top, lift + hs[l.i] + 1.2) : FL + ys[l.i + 1], go = fo.child(0, 0, 0, lift), O = l.out[s];
    for (const [u0, u1, p, q] of pieces(E[0], E[1], y0, y1, O.map((o) => [k * o.at - o.w / 2, k * o.at + o.w / 2, lift + o.y0 - (o.y0 <= 0 ? 0.012 : 0), lift + o.y1]))) { C.fb.wall(fo, u0, 0, u1, 0, p, q, low, tint, seed); const c = C.box(fo, (u0 + u1) / 2, -T / 2, (u1 - u0) / 2, T / 2, p, q); if (p > lift + 1.5) c.slab = true; }
    if (last && top > y1 + 0.01) { C.fb.wall(fo, E[0], 0, E[1], 0, y1, top, D.wall, tint, seed); C.box(fo, (E[0] + E[1]) / 2, -T / 2, (E[1] - E[0]) / 2, T / 2, y1, top); }
    for (const o of O) {
      const x = k * o.at, w = o.w, i0 = x - w / 2, i1 = x + w / 2; for (const q of [i0, i1]) C.pb.box(go, q, -T / 2, 0.045, T / 2 + 0.035, o.y0, o.y1, frame); C.pb.box(go, x, -T / 2, w / 2, T / 2 + 0.035, o.y1 - 0.045, o.y1 + 0.045, frame, true);
      if (o.y0 <= 0) { C.gr.rect(go, i0, -T, i1, 0.03, 0.004, o.k === 'b' ? 'floor' : S.floor, o.k === 'b' ? [0.62, 0.63, 0.64] : S.ft); if (s === 's' && !l.i) r.doors.push({ w, k: o.k, x: go.X(x, 0), z: go.Z(x, 0), ox: go.X(x, 1.5), oz: go.Z(x, 1.5), ix: go.X(x, -1.5), iz: go.Z(x, -1.5) }); }
      if (o.y0 <= 0 && l.i) C.slab(go, x, -T / 2, w / 2, T / 2 + 0.25, -GAP, 0, 'walk').floor = 'walk';
      if (o.k === 'w') { C.pb.box(go, x, -T / 2, w / 2, T / 2 + 0.06, o.y0 - 0.04, o.y0 + 0.03, frame); const m = Math.max(1, Math.round(w / (S.win === 'grid' ? 0.75 : 1.7))), pw = w / m; for (let i = 0; i < m; i++) { (r.panes ||= []).push(C.pane(go, i0 + (i + 0.5) * pw, -T / 2, pw - 0.05, o.y0 + 0.03, o.y1 - 0.045)); if (i) C.pb.box(go, i0 + i * pw, -T / 2, 0.025, 0.04, o.y0, o.y1, frame); } if (S.win === 'grid') C.pb.box(go, x, -T / 2, w / 2, 0.03, (o.y0 + o.y1) / 2 - 0.02, (o.y0 + o.y1) / 2 + 0.02, frame, true); }
      if (o.k === 'p') (r.slides ||= []).push({ ...pose(go, x, -T - 0.05, x, 30), w, h: o.y1, tint: frame });
      if (o.k === 'b') { C.pb.box(go, x, -T - 0.24, w / 2 + 0.1, 0.22, o.y1 - 0.02, o.y1 + 0.36, C_.steel, true); r.gateAt = pose(go, x, -T - 0.1, x, 30); r.gateAt.w = w; r.gateAt.h = o.y1; r.gateAt.blast = !!P.port; }
      if (o.k === 'h') r.entry = { ...pose(go, x, -T / 2, x, 30), w, h: o.y1, col: D.trim || W.rng.pick(['#7a2a24', '#1f4a52', '#3a4a2a', '#c98f2c', '#17324a']) };
    }
    if (s === 's' && l.blank) for (const q of l.blank) if (near(q[3], l.I[3])) for (let x = q[0] + 1.4; x < q[2] - 1; x += 3.1) { C.pb.box(go, x, 0.02, 0.95, 0.03, 0.85, 2.35, frame); C.pb.box(go, x, 0.04, 0.87, 0.03, 0.93, 2.27, [0.03, 0.05, 0.065]); C.pb.box(go, x + 1.6, 0.02, 0.5, 0.03, 0, 2.15, frame); C.pb.box(go, x + 1.6, 0.04, 0.45, 0.03, 0, 2.1, lin(D.trim || '#6e4a30')); }
  }
  C.slab(G, 0, 0, a, b, -FL - 0.2, 0, 'walk').floor = 'walk';
  for (const l of L) if (l.i) for (const [x0, x1, z0, z1] of pieces(l.I[0], l.I[2], l.I[1], l.I[3], l.holes.map((q) => [q[0], q[2], q[1], q[3]]))) C.slab(l.K.G, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, -GAP, 0, 'walk').floor = 'walk';
}
export const pose = (g, x, z, tx, tz, y = 0) => { const X = g.X(x, z), Z = g.Z(x, z); return { x: X, y: g.y + y, z: Z, yaw: Math.atan2(g.X(tx, tz) - X, g.Z(tx, tz) - Z) }; };

/** Walls between the rooms of a storey, with frames round the doorways. */
function inside(W, l) {
  const { S, B } = W, { K } = l, { G, R } = K, h = B.hs[l.i], c = S.trim;
  for (const w of l.walls) {
    if (w.open) continue; const P = (q) => (w.v ? [w.at, q] : [q, w.at]); let q = w.lo; for (const [m, wd, y] of [...w.doors, [w.hi + 5, 10, 0]]) { const e = Math.min(w.hi, m - wd / 2); if (e - q > 0.02) K.wall(...P(q), ...P(e), h, c); q = m + wd / 2; if (!y) break; K.wall(...P(m - wd / 2), ...P(m + wd / 2), h, c, y); for (const s of [m - wd / 2, m + wd / 2]) R.box(G, ...P(s), w.v ? 0.1 : 0.05, w.v ? 0.05 : 0.1, 0, y + 0.05, c); R.box(G, ...P(m), w.v ? 0.1 : wd / 2, w.v ? wd / 2 : 0.1, y, y + 0.05, c, true); }
  }
}

/** A railing between two points of a floor. out: under the open sky. */
function rail(W, G, x0, z0, x1, z1, out) {
  const { C, S } = W, al = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.15) return; const Bf = out ? C.pb : C.rm, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, box = (u, t, w, y0, y1, c, bot = true) => Bf.box(G, cx + (al ? u : 0), cz + (al ? 0 : u), al ? t : w, al ? w : t, y0, y1, c, bot), m = S.metal; C.box(G, cx, cz, al ? L / 2 : 0.05, al ? 0.05 : L / 2, 0, 1.08);
  if (S.rail === 'glass') { C.gl.box(G, cx, cz, al ? L / 2 : 0.012, al ? 0.012 : L / 2, 0.07, 1.0, GLASS); box(0, L / 2, 0.028, 1.0, 1.05, m); box(0, L / 2, 0.028, 0.02, 0.07, m); const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) box(-L / 2 + i * L / n, 0.02, 0.02, 0, 1.02, m); } else if (S.rail === 'wood') { box(0, L / 2, 0.05, 0.98, 1.05, S.wood); box(0, L / 2, 0.03, 0.08, 0.12, S.wood); const n = Math.max(1, Math.round(L / 0.2)); for (let i = 0; i <= n; i++) box(-L / 2 + i * L / n, i % 8 ? 0.016 : 0.04, i % 8 ? 0.016 : 0.04, 0, i % 8 ? 0.98 : 1.1, S.trim === INK ? S.wood : mul(S.wood, 1.2)); } else { for (const y of [0.35, 0.68, 1.0]) box(0, L / 2, 0.018, y, y + 0.035, m); const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) box(-L / 2 + i * L / n, 0.022, 0.022, 0, 1.03, m); }
}
/** Straight stairs from one storey to the next. */
function stairs(W, l, u, x, z, dir, { L = 4.5, w = 1.1 } = {}) {
  const { C, S, B } = W, R = C.rm, rise = B.ys[u.i] - B.ys[l.i], G = l.K.G, g = G.child(x, z, DIR[dir]), n = Math.round(rise / 0.2), a = w / 2, st = L / n, c = S.wood; C.ramp(g, 0, 0, 0, 0, rise, L, a, 'floor', 0.12);
  for (let i = 0; i < n; i++) { const y = rise * (i + 0.5) / n + 0.02; R.box(g, 0, (i + 0.5) * st, a, st / 2 + 0.015, S.rail === 'glass' ? y - 0.07 : y - rise / n - 0.03, y, i % 2 ? c : mul(c, 0.94), true); } if (S.rail !== 'glass') for (const s of [-1, 1]) for (let i = 0; i < n; i += 2) R.box(g, s * (a - 0.02), (i + 1) * st, 0.02, st, 0, rise * i / n, mul(c, 0.7)); else R.beam(g, 0, 0.0, 0.1, 0, rise - 0.12, L, 0.06, S.metal);
  for (let i = 0; i < 6; i++) { const y = rise * i / 6 - 0.1; if (y > 0.15) C.box(g, 0, (i + 0.5) * L / 6, a, L / 12, 0, y); }
  const run = box4(g, 0, L / 2, a, L / 2, G), well = box4(g, 0, L * 0.6, a, L * 0.4, G), foot = box4(g, 0, -0.55, a, 0.55, G), head = box4(g, 0, L + 0.55, a, 0.55, G), fat = [run[0] - 0.06, run[1] - 0.06, run[2] + 0.06, run[3] + 0.06], at = (P, q, z2) => { const X = g.X(q, z2) - G.x, Z = g.Z(q, z2) - G.z, p = [X * G.c + Z * G.s, -X * G.s + Z * G.c]; return P.Q.find((o) => o.main !== 'void' && p[0] > o.x0 && p[0] < o.x1 && p[1] > o.z0 && p[1] < o.z1); };
  for (const Q of l.Q) { Q.hard.push(fat); Q.soft.push(foot); Q.over.push(well); } u.holes.push(well); for (const Q of u.Q) { Q.hard.push([well[0] - 0.1, well[1] - 0.1, well[2] + 0.1, well[3] + 0.1]); Q.soft.push(head); Q.cuts.push(well); } (u.gaps ||= []).push(head);
  // banisters where there is no wall, and a railing round the hole above
  for (const s of [-1, 1]) { if (at(l, s * (a + 0.3), L / 2)) { for (let i = 0; i < 6; i++) { const y = rise * i / 6, z0 = i * L / 6; C.box(g, s * (a - 0.03), z0 + L / 12, 0.04, L / 12, y, y + 1.35); } R.beam(g, s * (a - 0.03), 1.0, 0, s * (a - 0.03), rise + 1.0, L, 0.03, S.rail === 'wood' ? c : S.metal); for (let i = 0; i <= (S.rail === 'wood' ? n : 6); i++) { const t = i / (S.rail === 'wood' ? n : 6); R.beam(g, s * (a - 0.03), rise * t, L * t, s * (a - 0.03), rise * t + 1.0, L * t, 0.016, S.rail === 'wood' ? c : S.metal); } if (S.rail === 'glass') C.gl.quad(g, [s * (a - 0.03), 0.1, 0, s * (a - 0.03), rise + 0.1, L, s * (a - 0.03), rise + 0.95, L, s * (a - 0.03), 0.95, 0], GLASS); }
    if (at(u, s * (a + 0.3), L * 0.6)) { const p = u.K.G.child(x, z, DIR[dir]); railIn(W, u, p, s * (a + 0.02), L * 0.2, s * (a + 0.02), L); } } if (at(u, 0, L * 0.2 - 0.3)) railIn(W, u, u.K.G.child(x, z, DIR[dir]), -a, L * 0.2, a, L * 0.2);
  const e = u.K.G.child(x, z, DIR[dir]); for (const [p, q, x0, x1] of [[L * 0.2, 1, -a, a]]) R.quad(e, [x1, -GAP, p, x0, -GAP, p, x0, 0, p, x1, 0, p], S.trim); for (const s of [-1, 1]) R.quad(e, s < 0 ? [s * a, -GAP, L * 0.2, s * a, -GAP, L, s * a, 0, L, s * a, 0, L * 0.2] : [s * a, -GAP, L, s * a, -GAP, L * 0.2, s * a, 0, L * 0.2, s * a, 0, L], S.trim); R.quad(e, [-a, -GAP, L, a, -GAP, L, a, 0, L, -a, 0, L], S.trim);
}
const railIn = (W, l, g, x0, z0, x1, z1) => { const G = l.K.G, f = (x, z) => { const X = g.X(x, z) - G.x, Z = g.Z(x, z) - G.z; return [X * G.c + Z * G.s, -X * G.s + Z * G.c]; }; rail(W, G, ...f(x0, z0), ...f(x1, z1)); };
/** Where a floor ends over a high room: its edge, and a railing with gaps for the stairs. */
function brink(W, l, V) {
  const { G, R } = l.K, [x0, z0, x1, z1] = V.raw, c = W.S.trim; for (const s of V.open) { const v = s === 'e' || s === 'w', at = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1, lo = v ? z0 : x0, hi = v ? z1 : x1, k = s === 'n' || s === 'w' ? -1 : 1, gaps = (l.gaps || []).filter((q) => (v ? q[0] < at + 0.4 && q[2] > at - 0.4 : q[1] < at + 0.4 && q[3] > at - 0.4)).map((q) => (v ? [q[1], q[3], 0, 2] : [q[0], q[2], 0, 2])); R.box(G, v ? at : (lo + hi) / 2, v ? (lo + hi) / 2 : at, v ? 0.02 : (hi - lo) / 2, v ? (hi - lo) / 2 : 0.02, -GAP, 0.01, c, true); for (const [p, q] of pieces(lo, hi, 0, 1, gaps)) { const e = at + k * 0.08; v ? rail(W, G, e, p, e, q) : rail(W, G, p, e, q, e); } for (const Q of l.Q) if (Q !== V) Q.soft.push(v ? [at - 0.35, lo, at + 0.35, hi] : [lo, at - 0.35, hi, at + 0.35]); }
}

/** Floor, ceiling, walls, lamps and furniture of one room. */
function finish(W, Q, i) {
  const { S, P, C } = W, o = Q.o, m = Q.main, c = o.w ? lin(o.w) : lin(P.w[i % P.w.length]), hole = m === 'void', court = m === 'court', wet = Q.names.includes('bath'), f = o.f || FLOOR[m] || S.floor, ft = o.ft || (o.f || FLOOR[m] ? (m === 'garage' ? [0.62, 0.63, 0.64] : m === 'bath' ? [0.95, 1, 1.02] : m === 'green' ? [1.05, 0.95, 0.85] : [0.8, 0.8, 0.8]) : S.ft), raw = Q.raw; Q.c = c;
  if (!hole) for (const [a, b, p, q] of pieces(raw[0], raw[2], raw[1], raw[3], Q.cuts.map((h) => [h[0], h[2], h[1], h[3]]))) C.gr.rect(Q.G, a, p, b, q, 0.012, court ? f : 'in:' + f, ft); if (o.hatch) Q.over.push(o.hatch); if (!court) Q.ceil(o.c ? lin(o.c) : m === 'garage' ? lin('#d9dad6') : S.ceil || CREAM);
  if (court) { Q.paint(lin(W.D.tint), 0, Q.h, 0.01); C.gr.rect(Q.G, raw[0], raw[1], raw[2], raw[3], 0.014, 'tiles', [1.1, 0.85, 0.7]); return MAKE.court(Q, o); }
  Q.paint(c, hole ? -GAP : 0, Q.h); const k = o.skin || (m === 'garage' || m === 'gym' || wet ? 'none' : S.skin); if (k && k !== 'none') Q.skin(k, S.skin2 || mul(c, 0.8), hole ? -GAP : 0); if (S.dado && !hole && !DULL.has(m) && k !== 'none') Q.dado(0.95, S.dado); if (S.beams && !hole && !wet && m !== 'garage' && !Q.over.length) Q.beams(S.beams);
  if (hole) { if (S.beams) Q.beams(S.beams, 2.2, 0.13); if (o.l) Q.lights(o.l); return Q.curtains(S.cur); }
  for (const q of Q.names) { const g = MAKE[q]; if (g) g(Q, o); else console.warn('No such room', q); }
  if (!DULL.has(m)) { Q.art(1); Q.plant(1); } if (P.boast) fill(Q, W.D.site); if (!DULL.has(m) || wet) Q.curtains(wet ? CREAM : S.cur); const l = o.l || (m === 'garage' || m === 'workshop' ? 'strip' : wet || m === 'dressing' || m === 'closet' ? 'panel' : m === 'sauna' || m === 'wine' ? 'bulb' : m === 'cinema' || m === 'gym' || m === 'dance' ? 'none' : S.lamp); if (l !== 'none') Q.lights(l, m === 'garage' || wet ? [0.96, 0.98, 1] : undefined);
}
/** A roof terrace over the lower storey. */
function deck(W, l, { r: [x0, z0, x1, z1], k, rail: kind }) {
  const { C } = W, G = l.K.G, old = W.S.rail, e = 0.2; if (kind) W.S.rail = kind; if (kind === 'gold') W.S.rail = 'steel'; C.gr.rect(G, x0, z0, x1, z1, 0.03, k === 'pad' ? 'concrete' : kind === 'gold' ? 'plaza' : 'boardwalk', k === 'pad' ? [0.8, 0.8, 0.82] : kind === 'gold' ? [1.14, 1.1, 1.02] : [1.05, 0.98, 0.9]); const O = W.B.R[l.i]; for (const [p, q, u, v, on] of [[x0 + e, z0 + e, x1 - e, z0 + e, z0], [x1 - e, z0 + e, x1 - e, z1 - e, x1], [x0 + e, z1 - e, x1 - e, z1 - e, z1], [x0 + e, z0 + e, x0 + e, z1 - e, x0]]) { const v2 = near(p, u), touch = v2 ? near(on, O[0]) || near(on, O[2]) : (near(on, O[1]) || near(on, O[3])) && x0 < O[2] && x1 > O[0]; if (!touch && kind !== 'none') rail(W, G, p, q, u, v, true); } W.S.rail = old;
  const Q = new Space(W, l.K, [x0 + 0.35, z0 + 0.35, x1 - 0.35, z1 - 0.35], 2.9); Object.assign(Q, { raw: [x0, z0, x1, z1], open: '', out: true, o: {}, main: 'deck', names: k.split('+') }); for (const s of 'nswe') for (const o of l.out[s]) if (o.y0 <= 0) { const v = s === 'e' || s === 'w'; Q.soft.push(v ? [s === 'e' ? x0 : x1 - 1.3, o.at - o.w / 2 - 0.2, s === 'e' ? x0 + 1.3 : x1, o.at + o.w / 2 + 0.2] : [o.at - o.w / 2, z0, o.at + o.w / 2, z0 + 1.3]); } for (const q of Q.names) (OUT[q] || MAKE[q])(Q, {}); (W.r.outs ||= []).push([x0, z0, x1, z1, l.K.G.y - W.r.y - 0.5]);
}
/** What stands on a terrace. */
const OUT = {
  // a place to land, and something to land there with
  pad(Q) { const { C, G, cx, cz } = Q, y = G.y, ring = (r, h, t) => C.gr.disc(G.X(cx, cz), y + h, G.Z(cx, cz), r, 44, 'floor', t), R = Math.min(Q.w, Q.d) / 2 - 0.2; ring(R, 0.045, [1.6, 1.5, 1.25]); ring(R - 0.4, 0.058, [0.34, 0.37, 0.42]); for (const [a, b, c, d] of [[-2.5, -3.2, -1.6, 3.2], [1.6, -3.2, 2.5, 3.2], [-1.6, -0.45, 1.6, 0.45]]) C.gr.rect(G, cx + a, cz + b, cx + c, cz + d, 0.072, 'floor', [1.7, 1.6, 1.3]); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; C.gb.box(G, cx + Math.cos(a) * (R + 0.25), cz + Math.sin(a) * (R + 0.25), 0.09, 0.09, 0.03, 0.16, i % 2 ? [0.2, 1, 0.45] : [1, 0.75, 0.3]); } const [x0, z0, x1, z1] = Q.raw; for (const [x, z, a, b] of [[cx, z0 + 0.1, (x1 - x0) / 2, 0.1], [cx, z1 - 0.1, (x1 - x0) / 2, 0.1], [x1 - 0.1, cz, 0.1, (z1 - z0) / 2]]) C.pb.box(G, x, z, a, b, 0, 0.24, C_.white); C.pb.cyl(G, x1 - 0.7, z0 + 0.7, 0.05, 0.04, 0, 3.4, 8, C_.white); C.pb.beam(G, x1 - 0.7, 3.2, z0 + 0.7, x1 - 2.3, 3.0, z0 + 1.0, 0.16, lin('#ff6a2a')); C.spot(G.child(cx, cz, 0, 0.08), 0, 0, 0.5, 'skyheli'); },
  tub(Q) { const g = Q.mid(2.7, 2.7, { f: 0.6, z: Q.z1 - 1.9 }); if (g) Q.H.tub(g, 0, 0, 0.03); },
  loungers(Q) { for (let i = 0; i < 2; i++) { const g = Q.mid(0.8, 1.9, { f: 0.25, z: Q.z0 + 1.6, x: Q.cx + (i ? 1.2 : -1.2), turn: false }); if (g) Q.C.inst('lounger', g, 0, 0, 0.03, 0, 1, null, 0.5); } const u = Q.mid(0.3, 0.3, { f: 0, z: Q.z0 + 1.4 }); if (u) Q.C.inst('umbrella', u, 0, 0, 0.03, 0, 1, null, 0.1); },
  bbq(Q) { const g = Q.slot(1.5, 0.7, { f: 0.7, on: 'enws' }); if (g) bbq(Q.H, g, 0, 0.4, 0.03); },
  scope(Q) { const g = Q.slot(1.0, 1.0, { f: 0.6, on: 'esnw', at: 0.8 }); if (g) MAKE.scopeAt(Q, g, Q.C.pb); },
};
export function bbq(W, g, x, z, y) { const { C, r } = W; C.pb.box(g, x, z, 0.62, 0.3, y, y + 0.8, STEEL); C.pb.box(g, x, z, 0.68, 0.34, y + 0.8, y + 0.86, CHROME, true); C.pb.box(g, x - 0.15, z, 0.4, 0.26, y + 0.86, y + 1.12, INK); C.gb.box(g, x - 0.15, z + 0.262, 0.32, 0.006, y + 0.88, y + 0.92, [1, 0.32, 0.06]); C.box(g, x, z, 0.65, 0.32, y, y + 1.1); (r.smokes ||= []).push([g.X(x - 0.15, z), g.y + y + 1.2, g.Z(x - 0.15, z)]); r.play.push({ k: 'h_bbq', n: 0, out: true, p: [g.X(x, z), g.y + y + 1, g.Z(x, z)], s: [g.X(x, z + 0.95), g.y + y, g.Z(x, z + 0.95)] }); }

/** Hot tub: somewhere to sit in warm water. */
export function tub(W, F, x, z, y) { const { C, r } = W; C.pb.cyl(F, x, z, 1.35, 1.35, y, y + 0.62, 18, lin('#8a5f3c')); C.gb.cyl(F, x, z, 1.18, 1.18, y + 0.5, y + 0.66, 18, [0.08, 0.5, 0.6]); C.circ(F, x, z, 1.35, y, y + 0.62); r.seats.push({ ...pose(F, x - 0.7, z, x + 5, z, y + 0.18), out: [F.X(x - 1.9, z), F.y + y + 0.05, F.Z(x - 1.9, z)] }); r.play.push({ k: 'h_tub', n: 0, out: true, i: r.seats.length - 1, p: [F.X(x, z), F.y + y + 0.6, F.Z(x, z)], s: [F.X(x - 1.85, z), F.y + y + 0.05, F.Z(x - 1.85, z)] }); (r.tubs ||= []).push([F.X(x, z), F.y + y + 0.7, F.Z(x, z)]); }
/** A pool one can swim in: a stone rim, water, and a slope to walk in at the end e. (x, z) is its middle, a and b half the water. */
export function pool(W, f, x, z, a, b, { e = 'e', y = 0, d = 1.75, rim = 0.4, c = C_.white } = {}) {
  const { C, r } = W, turn = e === 'n' || e === 's', g = f.child(x, z, e === 'e' ? 0 : e === 'w' ? Math.PI : e === 's' ? Math.PI / 2 : -Math.PI / 2, y), A = turn ? b : a, B = turn ? a : b, w = 0.17, lv = rim - 0.06;
  for (const [u, v, p, q] of [[0, B + w, A + w * 2, w], [0, -B - w, A + w * 2, w], [A + w, 0, w, B], [-A - w, 0, w, B]]) { C.pb.box(g, u, v, p, q, 0, rim, c); C.box(g, u, v, p, q, 0, rim).floor = 'walk'; } C.gb.quad(g, [-A, lv, B, A, lv, B, A, lv, -B, -A, lv, -B], WATER); for (let i = 0; i < 4; i++) C.pb.box(g, A - 0.3 - i * 0.42, 0, 0.2, B, lv - 0.06, lv + 0.012 - i * 0.01, mul(c, 0.85 - i * 0.16));
  const q = { x: g.X(0, 0), z: g.Z(0, 0), c: g.c, s: g.s, a: A, b: B, y: g.y + lv, d, k: 2.4 }; C.t.pools.push(q); (r.pools ||= []).push(q); return g;
}

/** The roof of the tower a flat in the sky stands on. */
export function terrace(W) {
  const { C, F0, F, r, D, P, B, rng } = W, { up, b, oz } = B, O = P.out || {}, bt = lin(D.baseTint), [A, E] = B.tw, z0 = oz + b, seed = rng.next(), px = P.door, wide = A - B.a > 1.5, zr = wide ? -E + 0.1 : z0; C.fb.walls(F0, 0, 0, A, E, 0, 4.6, 'lobby', bt, seed); C.fb.walls(F0, 0, 0, A, E, 4.6, up, D.base, bt, seed); C.fb.flat(F0, 0, 0, A, E, up, 'roofGravel', C_.conc); C.box(F0, 0, 0, A, E, 0, up); const f = F0.child(0, 0, 0, up);
  C.gr.rect(f, -A + 0.15, z0, A - 0.15, E - 0.15, 0.03, 'boardwalk', [1, 0.94, 0.86]); if (wide) for (const s of [-1, 1]) C.gr.rect(f, s < 0 ? -A + 0.15 : B.a, zr, s < 0 ? -B.a : A - 0.15, z0, 0.03, 'boardwalk', [1, 0.94, 0.86]);
  for (const [x, z, p, q] of [[0, E - 0.12, A - 0.1, 0.03], [A - 0.12, (zr + E) / 2, 0.03, (E - zr) / 2], [-A + 0.12, (zr + E) / 2, 0.03, (E - zr) / 2], ...(wide ? [[0, -E + 0.12, A - 0.1, 0.03]] : [])]) { C.gl.box(f, x, z, p, q, 0.06, 1.08, GLASS); C.pb.box(f, x, z, p + 0.03, q + 0.03, 1.08, 1.14, CHROME); C.box(f, x, z, p, Math.max(q, 0.06), 0, 1.14); } if (!wide) for (const s of [-1, 1]) { C.pb.box(f, s * (A - 0.4), oz, 0.4, b, 0, 0.35, C_.white); C.box(f, s * (A - 0.1), oz, 0.1, b, 0, 1.1); }
  if (O.tub) tub(W, f, O.tub[0], z0 + O.tub[1], 0.03); if (O.pool) { const [x, z, a, c] = O.pool; pool(W, f, x, z0 + z, a, c, { e: 'e' }); } for (const [x, z] of O.loungers || []) C.inst('lounger', f, x, z0 + z, 0.05, 0, 1, null, 0.5); for (const [x, z] of O.umbrella ? (Array.isArray(O.umbrella[0]) ? O.umbrella : [O.umbrella]) : []) C.inst('umbrella', f, x, z0 + z, 0.05, 0, 1, null, 0.1); bbq(W, f.child(A - 0.6, z0 + 1.6, DIR.w), 0, 0.1, 0.03); for (const x of [-11, -2.4, 2.9, 5.6, 11]) if (Math.abs(x - px) > 1.6) C.inst('bush', f, x, E - 0.8, 0.05, x, 0.8, null, 0);
  // the way in from the street: a lift
  const g = F0.child(2.6, E, 0, 0); C.pb.box(g, 0, 0.7, 1.7, 0.8, 2.75, 2.95, C_.white, true); C.gb.box(g, 0, 1.5, 1.6, 0.03, 2.8, 2.9, lin('#ffd98a')); C.pb.box(g, 0, 0.06, 1.0, 0.08, 0, 2.5, C_.black); for (const s of [-1, 1]) C.pb.box(g, s * 0.44, 0.16, 0.42, 0.02, 0.05, 2.35, CHROME); C.pb.box(g, 1.25, 0.08, 0.08, 0.03, 1.0, 1.3, CHROME); C.gb.box(g, 1.25, 0.12, 0.03, 0.01, 1.13, 1.19, lin('#ffb02e')); C.box(g, 0, 0.06, 1, 0.14, 0, 2.5);
  r.street = pose(g, 0, 1.1, 0, 3, 0.16); r.sign = { x: g.X(-2.6, 0.9), y: g.y + 0.15, z: g.Z(-2.6, 0.9), yaw: r.street.yaw }; void F;
}

function garden(W) {
  const { C, F0, F, r, D, P, B, S, rng, bay } = W, { a, b, oz } = B, y = 0.17, zf = oz + b, end = 13.4, px = P.door, rich = D.price > 1e6, kind = rich ? 'hedge' : rng.pick(['hedge', 'picket', 'picket']), green = rich || D.roof === 'flat' || D.roof === 'tile' ? 'palm' : D.rh ? 'pine' : rng.pick(['oak', 'elm', 'maple']), gx = bay.x, gw = bay.w / 2 + 0.2, clear = (x, m) => Math.abs(x - px) > 0.8 + m && Math.abs(x - gx) > gw + m;
  C.gr.rect(F0, gx - gw, zf - 0.02, gx + gw, end, y, 'concrete'); C.gr.rect(F0, px - 0.7, zf + 1.0, px + 0.7, end, y, 'concrete'); C.pb.box(F0, px, zf + 0.9, 1.0, 0.95, 2.66, 2.8, C_.white, true); for (const s of [-1, 1]) C.pb.box(F0, px + s * 0.9, zf + 1.7, 0.06, 0.06, 0.15, 2.66, C_.white); C.gb.box(F0, px + 0.82, zf + 0.1, 0.09, 0.09, 1.9, 2.15, lin('#ffd9a0')); const side = gx > px ? -1 : 1; C.inst('mailbox', F0, px + side * 1.3, 12.6, 0.15, 0, 0.8, null, 0.24);
  for (let x = -10.2; x < 11; x += 3) if (clear(x, 1.6)) C.inst(kind, F0, x, 12.8, 0.15, 0, 1, null, 'panel'); for (let k = 0; k < 8; k++) C.inst(kind, F0, -11.7, -12 + k * 3, 0.15, 1.5708, 1, null, 'panel'); if (P.pool) for (let k = 0; k < 7; k++) C.inst('hedge', F0, -10 + k * 3.1, -13.1, 0.15, 0, 1, null, 'panel');
  for (let x = -10; x < 10.6; x += 1.6) if (clear(x, 0.9)) C.inst('bush', F0, x, zf + 0.75, 0.15, x, 0.75, null, 0); { const tx = [-8.2, 8.6, -5.5, 5.5].find((x) => clear(x, 1)) ?? -9; C.tree(green, F0, tx, 10, 0.15, rng, 0.85); r.sign = { ...pose(F0, px + side * 3.0, end - 1.7, px + side * 3.0, 60, 0.15) }; if (Math.abs(tx - px - side * 3) < 1.4) r.sign = { ...pose(F0, px + side * 4.9, end - 1.7, px + side * 4.9, 60, 0.15) }; } C.tree(green, F0, P.pool ? 10.4 : rng.range(6, 9), -11.2, 0.15, rng, P.pool ? 0.7 : 0.85);
  if (P.pool) { const [x, z, pa, pb, e] = P.pool; C.gr.rect(F0, x - pa - 2.4, z - pb - 0.7, x + pa + 2.6, z + pb + 1.2, y, 'tiles', [1.1, 1.02, 0.95]); pool(W, F0, x, z, pa, pb, { e, y: 0.15 }); C.inst('lounger', F0, x + pa + 1.5, z - 0.9, 0.16, 1.57, 1, null, 0.5); C.inst('lounger', F0, x + pa + 1.5, z + 0.7, 0.16, 1.57, 1, null, 0.5); C.inst('umbrella', F0, x + pa + 2.0, z - 1.8, 0.16, 0, 1, null, 0.1); } if (P.spa) tub(W, F0, P.spa[0], P.spa[1], 0.15); if (D.price > 90000) { const x = P.pool ? 9.2 : -9.5; bbq(W, F0.child(x, -oz - b - 1.5 > -9 ? -8.6 : -8.6, DIR.s), 0, 0, 0.17); } void F; void S; void OAK;
}
