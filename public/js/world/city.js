// Fills street grids: what stands on every block, how pavements are furnished,
// and the one-off areas such as parks, the docks and the airport.
import { RNG, clamp, lerp, hash2, rand2 } from '../core/util.js';
import { HOODS } from './layout.js';
import { DISTRICT, toWorld } from './terrain.js';
import { Frame, WHITE } from './builders.js';
import * as B from './buildings.js';
import { PAL, COL, lin } from './buildings.js';
import { pois, blockRect, poiByBlock, bayAt, sizeOf, estateOf, SIDEWALK as SW } from './pois.js';
import { homeOf } from '../data/homes.js';
import { signsOf } from '../render/textures.js';
import { airport, lot } from './airport.js';
import { shop } from './interiors.js';
import { ESTATE, plot } from './estates.js';
import { holesIn } from './jackpot.js';
import { pieces } from './rooms.js';
import { venturaBlock, resort, meridianTower, wonderwharf, leaps, leap } from './ventura.js';

const CURB = 0.15;
const LAWN = [0.95, 1, 0.85], G1 = lin('#7fae55');
export const TREE = { city: ['oak', 'elm'], beach: ['palm'], docks: [], industrial: [], suburb: ['oak', 'elm', 'maple'], casino: ['palm'], town: ['oak', 'elm'], harbor: ['pine', 'elm'], alpine: ['pine'], military: [], luxury: ['palm'], airport: [] };

const hoodOf = (d, i, j) => { const h = HOODS[d.id]; if (h) for (const q of h) if (i >= q[0] && i < q[2] && j >= q[1] && j < q[3]) return q[4]; return ''; };

/** Pavement ring with kerbs, returns the inner rectangle. */
export function pavement(C, F, u0, v0, u1, v1, inner = 'concrete', tint = WHITE, sw = SW) {
  C.gr.rect(F, u0, v0, u1, v0 + sw, CURB, 'sidewalk'); C.gr.rect(F, u0, v1 - sw, u1, v1, CURB, 'sidewalk');
  C.gr.rect(F, u0, v0 + sw, u0 + sw, v1 - sw, CURB, 'sidewalk'); C.gr.rect(F, u1 - sw, v0 + sw, u1, v1 - sw, CURB, 'sidewalk');
  C.gr.kerb(F, u1, v0, u0, v0, 0, CURB); C.gr.kerb(F, u0, v1, u1, v1, 0, CURB); C.gr.kerb(F, u0, v0, u0, v1, 0, CURB); C.gr.kerb(F, u1, v1, u1, v0, 0, CURB);
  if (inner) C.gr.rect(F, u0 + sw, v0 + sw, u1 - sw, v1 - sw, CURB, inner, tint);
  return [u0 + sw, v0 + sw, u1 - sw, v1 - sw];
}
/** Half the length and half the depth each thing needs along the kerb. */
const ROOM = { lamp: [0.2, 0.2], lampS: [0.2, 0.2], tree: [0.6, 0.6], hydrant: [0.35, 0.3], bin: [0.4, 0.35], bench: [1.05, 0.4], mailbox: [0.45, 0.35], newsbox: [0.65, 0.3], vend: [0.6, 0.5], cashbox: [0.55, 0.5], busstop: [2.35, 0.95], meter: [0.15, 0.15] };
/** One kerb, L metres long. take(what, where, far) gives the nearest place that is still free, so that nothing ends up inside something else. */
function kerbLine(C, F, ax, az, bx, bz, L, shut) {
  const B = [], ux = (bx - ax) / L, uz = (bz - az) / L, onto = (x, z) => { const X = x - F.x, Z = z - F.z, lx = X * F.c + Z * F.s - ax, lz = -X * F.s + Z * F.c - az; return [lx * ux + lz * uz, Math.abs(-lx * uz + lz * ux)]; };
  // nobody wants a bus stop in front of the door
  for (const r of C.t.rooms || []) for (const q of [...(r.doors || []).map((d) => [d.ox, d.oz, d.w / 2]), ...(r.lock ? [[r.lock.s[0], r.lock.s[2], 0.6]] : [])]) { const [m, off] = onto(q[0], q[1]); if (off < 9) B.push([m, q[2] + 0.5, 0, 'door']); }
  for (const c of C.t.circs || []) { const [m, off] = onto(c.x, c.z); if (off < 1.3 + c.r && m > -1 && m < L + 1 && c.y0 < F.y + 2 && c.y1 > F.y + 0.3) B.push([m, c.r, off - c.r, c.kind]); }
  // canopies over the pavement are in the way of everything tall
  const wx = ux * F.c - uz * F.s, wz = ux * F.s + uz * F.c; for (const b of C.t.boxes || []) { if (b.y0 < F.y + 2.2 || b.y0 > F.y + 7) continue; const [m, off] = onto(b.x, b.z), p = Math.abs(b.c * wx + b.s * wz), q = Math.abs(b.c * wz - b.s * wx); if (off < b.a * q + b.b * p + 0.15 && m > -b.a - b.b && m < L + b.a + b.b) B.push([m, b.a * p + b.b * q, 0, 'roof']); }
  return (type, at, far = 0) => { const [w, h] = ROOM[type], tall = type === 'tree' || type[0] === 'l', ok = (q) => q - w > 1 && q + w < L - 1 && !shut(q - w) && !shut(q + w) && B.every(([p, v, off, k]) => (k === 'roof' && !tall) || off > h || Math.abs(p - q) > v + w + ((type === 'tree' && k === 'pole') ? 2 : 0.3)); for (let d = 0; d <= far; d += 0.35) for (const q of d ? [at + d, at - d] : [at]) if (ok(q)) { B.push([q, w, 0, type[0] === 'l' ? 'pole' : type]); return q; } return null; };
}
/** Lamps, trees and clutter along a block's kerb. */
export function furnish(C, F, d, i, j, u0, v0, u1, v1, rng, o = {}) {
  const trees = o.trees ?? TREE[d.style], e = 0.75, big = d.style === 'city' || d.style === 'casino' || d.style === 'beach', lampType = o.lamp || (big ? 'lamp' : 'lampS');
  const sides = [[u0, v1 - e, u1, v1 - e, 0], [u1, v0 + e, u0, v0 + e, Math.PI], [u1 - e, v1, u1 - e, v0, -Math.PI / 2], [u0 + e, v0, u0 + e, v1, Math.PI / 2]];
  const pl = poiByBlock.get(`${d.id}:${i},${j}`) || [];
  sides.forEach(([ax, az, bx, bz, rot], s) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 34)), at = (m) => [lerp(ax, bx, m / L), lerp(az, bz, m / L)], shut = (m) => s < 2 && pl.some((p) => p.side === 'sn'[s] && bayAt(p, at(m)[0])); // in front of a drive-in bay
    const take = kerbLine(C, F, ax, az, bx, bz, L, shut), put = (type, m, far, r, turn = 0) => { const q = take(type, m, far); if (q === null) return null; const [x, z] = at(q); C.inst(type, F, x, z, CURB, rot + turn, 1, null, r); return [x, z]; };
    for (let k = 0; k < n; k++) { const q = take(lampType, ((k + 0.5) / n + (s % 2 ? 0.08 : -0.08)) * L, 4); if (q !== null) C.lamp(F, ...at(q), CURB, rot, lampType); }
    if (trees.length && !o.noTrees) { const m = Math.floor(L / (d.style === 'city' ? 13 : 16)); for (let k = 1; k < m; k++) { if (rng.chance(o.treeGap ?? 0.28)) continue; const q = k / m * L; if (shut(q)) continue; const free = take('tree', q, 5); if (free === null) continue; const [x, z] = at(free); C.tree(rng.pick(trees), F, x, z, CURB, rng, d.style === 'city' ? 0.78 : 0.95); } }
    if (o.plain) return;
    // first the wishes, then the places: the biggest things choose first
    const want = [], ask = (p, type, r = 0.3) => { if (rng.chance(p)) want.push([type, rng.range(0.12, 0.88) * L, r, 0]); }; ask(0.5, 'hydrant'); ask(0.65, 'bin'); ask(0.4, 'bench', 0.5); ask(0.22, 'mailbox'); ask(0.25, 'newsbox');
    // machines have their backs to the traffic; their own dice, so that nothing else moves
    if (L > 40) for (const [k, p, type] of [[1, big ? 0.2 : 0.07, 'vend'], [2, big ? 0.2 : 0.08, 'cashbox']]) if (rand2(i * 31 + s, j * 17 + k, 4711 + d.nu) <= p) want.push([type, (0.2 + 0.6 * rand2(i * 13 + s, j * 29 + k, 911)) * L, 0.42, Math.PI]);
    if (rng.chance(0.14) && L > 60) { const q = put('busstop', 0.3 * L, 26, 0); if (q) { C.t.stops?.push([F.X(...q), F.y + CURB, F.Z(...q), F.ang + rot]); C.box(F.child(...q, rot), 0, -0.55, 1.9, 0.08, CURB, 2.5); } }
    for (const [type, m, r, turn] of want.reverse()) put(type, m, 9, r, turn);
    if (o.meters) for (let k = 0; k < L / 7; k++) { if (rng.chance(0.4)) continue; const m = k * 7 + 5; if (m < L - 5) put('meter', m, 1.4, 0.12); }
  });
}
/** Splits a frontage into lots. */
function lots(a, b, lo, hi, rng) { const out = []; let x = a; while (b - x > lo * 0.9) { let w = rng.range(lo, hi); if (b - x - w < lo) w = b - x; out.push([x, x + w]); x += w; } return out; }

/** Two back-to-back rows of buildings. make(frame, w, depth, rng, side, index) draws one. */
export function rows(C, F, R, rng, lo, hi, alley, pl, make, set = 0) {
  const [a0, b0, a1, b1] = R, dep = (b1 - b0 - alley) / 2;
  for (const side of ['s', 'n']) {
    let start = a0;
    for (const p of pl) if (p.side === side) { // reserved shop lot at the west end
      const [w, dd] = sizeOf(p), f = F.child(p.cu, side === 's' ? b1 - dd / 2 - 0.2 : b0 + dd / 2 + 0.2, side === 's' ? 0 : Math.PI);
      if (p.kind !== 'dock') shop(C, f, p.kind, p);
      start = p.cu + w / 2 + 1; const back = dep - dd - 2; if (back > 5 && !lived(p) && p.kind !== 'food' && p.kind !== 'dock') C.inst('dumpster', F, p.cu, side === 's' ? b1 - dd - 2.4 : b0 + dd + 2.4, CURB, 0, 1, null, 0.9);
      if (p.kind === 'police') for (let k = 0; k < 2; k++) C.spot(F, p.cu - 6 + k * 9, side === 's' ? b1 + SW + 1.5 : b0 - SW - 1.5, Math.PI / 2, 'police');
    }
    lots(start, a1, lo, hi, rng).forEach(([x0, x1], k) => make(F.child((x0 + x1) / 2, side === 's' ? b1 - dep / 2 - set : b0 + dep / 2 + set, side === 's' ? 0 : Math.PI), x1 - x0, dep, new RNG(rng.int(1e9)), side, k));
  }
  if (alley > 3) for (let k = 0; k < 3; k++) if (rng.chance(0.6)) C.inst(rng.pick(['dumpster', 'dumpster', 'crate', 'barrel']), F, rng.range(a0 + 6, a1 - 6), (b0 + b1) / 2 + rng.range(-1.2, 1.2), CURB, rng.int(4) * 1.5708, 1, null, 0.8);
}

function cityBlock(C, F, d, i, j, r, rng, pl) {
  const hood = hoodOf(d, i, j), [u0, v0, u1, v1] = r; if (d.id === 'ventura') return venturaBlock(C, F, d, i, j, r, rng, pl, hood);
  if (hood === 'Crown District' && !pl.length) {
    const R = pavement(C, F, u0, v0, u1, v1, 'plaza', lin('#e9e2d6')), W = R[2] - R[0], D = R[3] - R[1], cu = (R[0] + R[2]) / 2, cv = (R[1] + R[3]) / 2;
    const q = Math.hypot((i - 11.6) / 1.15, j - 5.4), top = 38 + 215 * Math.exp(-q * q / 9), hh = () => clamp(top * rng.range(0.55, 1.12), 26, 262), pat = rng.next();
    if (pat < 0.24) { B.tower(C, F.child(cu, cv, rng.int(2) * Math.PI), { w: rng.range(40, 52), d: rng.range(34, 44), h: hh() * 1.12, seed: rng.int(1e9) }); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; C.tree('elm', F, cu + Math.cos(a) * W * 0.42, cv + Math.sin(a) * D * 0.42, CURB, rng, 0.7); } for (let k = 0; k < 5; k++) C.inst('bench', F, cu + rng.range(-0.44, 0.44) * W, cv + D * 0.44, CURB, 0, 1, null, 0.5); } else if (pat < 0.6) { const w = (W - 9) / 2; for (const s of [-1, 1]) B.tower(C, F.child(cu + s * (w / 2 + 4.5), cv, s < 0 ? 0 : Math.PI), { w: w * rng.range(0.82, 0.98), d: D * rng.range(0.55, 0.92), h: hh(), seed: rng.int(1e9) }); } else { const w = (W - 7) / 2, h = (D - 7) / 2; for (const s of [-1, 1]) for (const t of [-1, 1]) { if (rng.chance(0.13)) { B.parkingDeck(C, F.child(cu + s * (w / 2 + 3.5), cv + t * (h / 2 + 3.5)), { w: w - 1, d: h - 1, floors: 4 + rng.int(3) }); continue; } B.tower(C, F.child(cu + s * (w / 2 + 3.5), cv + t * (h / 2 + 3.5), t > 0 ? 0 : Math.PI), { w: w - rng.range(0, 6), d: h - rng.range(0, 5), h: hh() * 0.86, seed: rng.int(1e9) }); } }
    furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { meters: true }); return;
  }
  const R = pavement(C, F, u0, v0, u1, v1, 'asphalt', [0.8, 0.8, 0.8]);
  const styles = {
    'Lantern Row': () => rows(C, F, R, rng, 15, 25, 7, pl, (f, w, dp, g) => { const k = g.next(); if (k < 0.12) B.hotel(C, f, { w: w - 0.3, d: dp - 1, floors: 6 + g.int(8), seed: g.int(1e9), tint: g.pick(PAL.pastel) }); else B.midrise(C, f, { w: w - 0.15, d: dp, floors: 2 + g.int(7), seed: g.int(1e9), facade: g.pick(['stucco', 'deco', 'brick', 'panel', 'ribbon']), tint: g.pick([...PAL.stucco, ...PAL.brick, ...PAL.pastel]), neon: g.chance(0.66), sign: g.pick([...signsOf('bar'), ...signsOf('club'), ...signsOf('food'), ...signsOf('shop')]), board: g.chance(0.3) }); }),
    'Tinsel Heights': () => rows(C, F, R, rng, 20, 32, 9, pl, (f, w, dp, g) => { const deep = Math.min(dp, 24); f = f.child(0, (dp - deep) / 2); if (g.chance(0.3)) B.hotel(C, f, { w: w - 2, d: deep - 2, floors: 6 + g.int(12), seed: g.int(1e9), tint: g.pick(PAL.stucco), facade: 'balcony' }); else B.midrise(C, f, { w: w - 1.5, d: deep, floors: 4 + g.int(9), seed: g.int(1e9), facade: g.pick(['balcony', 'stucco', 'panel', 'balcony']), tint: g.pick(PAL.stucco), shop: g.chance(0.35) }); }),
    'Old Quarter': () => rows(C, F, R, rng, 9.5, 17, 6, pl, (f, w, dp, g) => B.midrise(C, f, { w: w - 0.06, d: dp - g.range(0, 3), floors: 2 + g.int(5), seed: g.int(1e9), facade: g.pick(['brick', 'brick', 'brickArch', 'stucco']), tint: g.pick(PAL.brick), escape: g.chance(0.45), shop: g.chance(0.72), tank: g.chance(0.4) })),
    'Riverside': () => rows(C, F, R, rng, 26, 40, 10, pl, (f, w, dp, g) => (g.chance(0.35) ? B.tower(C, f, { w: w - 3, d: dp - 2, h: g.range(38, 86), seed: g.int(1e9) }) : B.midrise(C, f, { w: w - 3, d: dp - 2, floors: 5 + g.int(9), seed: g.int(1e9), facade: g.pick(['glassBand', 'hotel', 'ribbon', 'glassFin']), tint: g.pick(PAL.glass) }))),
    'Cauldron Yards': () => rows(C, F, R, rng, 22, 40, 8, pl, (f, w, dp, g) => { const k = g.next(); if (k < 0.22) B.parkingDeck(C, f, { w: w - 2, d: dp - 2, floors: 3 + g.int(3) }); else if (k < 0.45) B.warehouse(C, f, { w: w - 2, d: dp - 3, seed: g.int(1e9) }); else B.midrise(C, f, { w: w - 1, d: dp - 1, floors: 3 + g.int(5), seed: g.int(1e9), facade: g.pick(['brickArch', 'office', 'ribbon']), tint: g.pick(PAL.brick), board: true }); }),
    'North End': () => rows(C, F, R, rng, 24, 36, 9, pl, (f, w, dp, g) => B.midrise(C, f, { w: w - 1.5, d: dp - 1.5, floors: 6 + g.int(10), seed: g.int(1e9), facade: g.pick(['office', 'ribbon', 'panel', 'glassGrid', 'deco']), tint: g.pick(PAL.office), shop: g.chance(0.6) })),
  };
  (styles[hood] || styles['North End'])();
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { meters: hood !== 'Tinsel Heights' });
}

function beachBlock(C, F, d, i, j, r, rng, pl) {
  const [u0, v0, u1, v1] = r, R = pavement(C, F, u0, v0, u1, v1, 'concrete', lin('#f3e3cc'));
  const front = j === d.nv - 1;
  rows(C, F, R, rng, front ? 24 : 14, front ? 40 : 24, 7, pl, (f, w, dp, g, side) => {
    if (front && side === 's') B.hotel(C, f, { w: w - 3, d: dp - 4, floors: 4 + g.int(9), seed: g.int(1e9), tint: g.pick(PAL.pastel), facade: g.pick(['hotel', 'balcony', 'deco']) });
    else B.midrise(C, f, { w: w - 0.4, d: dp - 1, floors: 1 + g.int(4), seed: g.int(1e9), facade: g.pick(['deco', 'stucco', 'deco', 'balcony']), tint: g.pick(PAL.pastel), neon: g.chance(0.6), sign: g.pick([...signsOf('food'), ...signsOf('bar'), ...signsOf('hotel'), 37]), tank: false });
  });
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { treeGap: 0.12 });
}

function yardFence(C, F, u0, v0, u1, v1, gateSide = 's', type = 'fence') {
  for (const [ax, az, bx, bz, s, rot] of [[u0, v1, u1, v1, 's', 0], [u0, v0, u1, v0, 'n', 0], [u0, v0, u0, v1, 'w', 1.5708], [u1, v0, u1, v1, 'e', 1.5708]]) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 3); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (gateSide.includes(s) && Math.abs(t - 0.5) * L < 5.5) continue; const x = lerp(ax, bx, t), z = lerp(az, bz, t); C.inst(type, F, x, z, CURB, rot, 1, null, 'panel'); }
  }
}
function docksBlock(C, F, d, i, j, r, rng, pl) {
  const [u0, v0, u1, v1] = r, R = pavement(C, F, u0, v0, u1, v1, 'asphalt', [0.85, 0.84, 0.82], 2.4), W = R[2] - R[0], D = R[3] - R[1], cu = (R[0] + R[2]) / 2, cv = (R[1] + R[3]) / 2;
  if (pl.length || rng.chance(0.55)) rows(C, F, R, rng, 28, 46, 14, pl, (f, w, dp, g) => B.warehouse(C, f, { w: w - 4, d: dp - 5, seed: g.int(1e9) }));
  else { for (let a = R[0] + 9; a < R[2] - 7; a += 13.5) for (let b = R[1] + 4; b < R[3] - 3; b += 3) { if (Math.abs(b - cv) < 6 || rng.chance(0.25)) continue; B.containerStack(C, F, a, b, 1 + rng.int(4), rng); } yardFence(C, F, R[0] + 0.5, R[1] + 0.5, R[2] - 0.5, R[3] - 0.5, 'sn'); C.spot(F, cu + 20, cv, 1.5708, 'truck'); C.spot(F, cu - 20, cv, -1.5708, 'truck'); }
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { plain: true });
}
function industrialBlock(C, F, d, i, j, r, rng, pl) {
  const [u0, v0, u1, v1] = r, R = pavement(C, F, u0, v0, u1, v1, 'dirtlot', [0.9, 0.88, 0.86], 2.6), cu = (R[0] + R[2]) / 2, cv = (R[1] + R[3]) / 2, k = pl.length ? 0 : rng.next();
  if (k < 0.45) rows(C, F, R, rng, 26, 44, 14, pl, (f, w, dp, g) => (g.chance(0.3) ? B.factory(C, f, { w: w - 6, d: dp - 9, seed: g.int(1e9) }) : B.warehouse(C, f, { w: w - 4, d: dp - 6, seed: g.int(1e9) })));
  else if (k < 0.62) { B.factory(C, F.child(cu, cv + 4), { w: 62, d: 44, seed: rng.int(1e9) }); for (let q = 0; q < 6; q++) C.inst('barrel', F, R[0] + 8 + rng.range(0, 6), R[1] + 8 + rng.range(0, 5), CURB, 0, 1, null, 0.35); }
  else if (k < 0.8) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (rng.chance(0.75)) B.tank(C, F, cu + a * 27, cv + b * 24, rng.range(6.5, 10), rng.range(7, 13), rng.pick([COL.white, COL.steel, COL.white, COL.rust])); yardFence(C, F, R[0] + 1, R[1] + 1, R[2] - 1, R[3] - 1); }
  else { const P = []; for (let q = 0; q < 34; q++) { const x = rng.range(R[0] + 5, R[2] - 5), z = rng.range(R[1] + 5, R[3] - 5); if (Math.abs(x - cu) < 5) continue; const up = rng.chance(0.35), a = rng.range(0, 6.28), col = rng.pick(PAL.metal), on = up && P.find((o) => !o.up); if (on) { on.up = true; C.inst('wreck', F, on.x + 0.1, on.z - 0.1, CURB + 1.12, on.a + (a - 3.14) * 0.05, 1, col, 1.6); continue; } if (P.some((o) => Math.hypot(o.x - x, o.z - z) < 4) || (x < R[0] + 18 && z < R[1] + 10)) continue; P.push({ x, z, a }); C.inst('wreck', F, x, z, CURB, a, 1, col, 1.6); } B.containerStack(C, F, R[0] + 9, R[1] + 5, 2, rng); yardFence(C, F, R[0] + 1, R[1] + 1, R[2] - 1, R[3] - 1); }
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { plain: true });
}

/** A block with somebody's house on it stays a block of houses. */
const lived = (p) => p.kind === 'house' || (p.kind === 'home' && homeOf(p.label).lot === 'house'), homely = (pl) => pl.some(lived);
/** Detached houses with drives, gardens and the odd pool. */
function houseRows(C, F, R, rng, pl, o = {}) {
  const lawn = o.lawn || LAWN, dep = (R[3] - R[1]) / 2;
  rows(C, F, R, rng, o.lo || 20, o.hi || 26, 0, pl, (f, w, dp, g) => {
    const m = g.sign(), hz = dp / 2 - 13; // front is +z
    (o.make || B.house)(C, f.child(-m * 1.4, hz), { seed: g.int(1e9), garage: m });
    if (!o.noDrive) { C.gr.rect(f, m * 6.6 - m * 1.4 - 1.9 + (m > 0 ? 0 : 0), hz + 1, m * 6.6 - m * 1.4 + 1.9, dp / 2, CURB + 0.02, 'concrete'); C.gr.rect(f, -m * 1.4 - 0.6, hz + 6, -m * 1.4 + 0.6, dp / 2, CURB + 0.02, 'concrete'); if (g.chance(0.45)) C.spot(f, m * 6.6 - m * 1.4, hz + 9.2, g.chance(0.5) ? 0 : Math.PI, 'house'); }
    if (g.chance(0.75)) C.tree(g.pick(o.trees || ['oak', 'elm', 'maple']), f, -m * w * 0.33, dp / 2 - 4, CURB, g, 0.9); let tx = null; if (g.chance(0.7)) { const kind = g.pick(o.trees || ['oak', 'elm', 'maple']); tx = g.range(-0.35, 0.35) * w; C.tree(kind, f, tx, -dp / 2 + 5, CURB, g, 1); }
    for (let k = 0; k < 4; k++) if (g.chance(0.6)) C.inst('bush', f, -m * 1.4 + g.range(-5, 5), hz + 5.4, CURB, g.range(0, 6), g.range(0.6, 1), null, 0);
    if (g.chance(0.55)) { const t = g.pick(['hedge', 'picket', 'picket']); for (let k = 0; k < Math.floor(dp / 3); k++) C.inst(t, f, w / 2 - 0.2, -dp / 2 + 1.5 + k * 3, CURB, 1.5708, 1, null, 'panel'); }
    if (g.chance(o.pool ?? 0.16)) { const e = w / 2 - 4.7, px = tx === null || Math.abs(tx - m) > 5.3 ? m : tx < 0 ? Math.min(tx + 5.3, e) : Math.max(tx - 5.3, -e); // beside the tree, not round it
      C.pb.box(f, px, -dp / 2 + 7, 4.4, 2.8, CURB, CURB + 0.12, COL.white); C.gb.box(f, px, -dp / 2 + 7, 4, 2.4, CURB + 0.1, CURB + 0.14, [0.05, 0.45, 0.58]); }
  });
}
function suburbBlock(C, F, d, i, j, r, rng, pl) { const [u0, v0, u1, v1] = r, R = pavement(C, F, u0, v0, u1, v1, 'grass', LAWN, 2.6); houseRows(C, F, R, rng, pl); furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { treeGap: 0.45, plain: rng.chance(0.4) }); }

function casinoTown(C, F, d, i, j, r, rng, pl) {
  const [u0, v0, u1, v1] = r, strip = Math.abs(i - 4) <= 2 && j > 0 && j < d.nv - 1, sandy = lin('#e2c79a');
  if (strip) { const dug = holesIn(d, i, j), pink = lin('#f0dcc0'), R = pavement(C, F, u0, v0, u1, v1, dug ? null : 'plaza', pink); if (dug) for (const [a, b, c, e] of pieces(R[0], R[2], R[1], R[3], dug)) C.gr.rect(F, a, c, b, e, CURB, 'plaza', pink); rows(C, F, R, rng, 28, 46, 8, pl, (f, w, dp, g) => { if (g.chance(0.6)) B.hotel(C, f, { w: w - 4, d: dp - 6, floors: 6 + g.int(16), seed: g.int(1e9), tint: g.pick([...PAL.pastel, ...PAL.stucco]), sign: g.pick(signsOf('casino')), facade: g.pick(['hotel', 'glassFin', 'deco']) }); else B.midrise(C, f, { w: w - 2, d: dp - 3, floors: 2 + g.int(4), seed: g.int(1e9), facade: 'deco', tint: g.pick(PAL.pastel), neon: true, sign: g.pick([...signsOf('casino'), ...signsOf('bar'), ...signsOf('club')]) }); }); furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { treeGap: 0.1 }); return; }
  const R = pavement(C, F, u0, v0, u1, v1, 'sand', lin('#f2ddb8'), 2.6);
  if (rng.chance(0.4) || homely(pl)) houseRows(C, F, R, rng, pl, { trees: ['palm', 'cactus'], make: (c, f, s) => B.house(c, f, { ...s, mat: 'stuccoPlain', tint: new RNG(s.seed).pick(PAL.stucco), roof: 'roofTile', floors: 1 }), pool: 0.4 });
  else rows(C, F, R, rng, 16, 30, 14, pl, (f, w, dp, g) => (g.chance(0.4) ? B.midrise(C, f.child(0, 4), { w: w - 3, d: dp - 10, floors: 1 + g.int(2), seed: g.int(1e9), facade: 'stucco', tint: g.pick(PAL.stucco), sign: g.pick([...signsOf('motel'), ...signsOf('food'), ...signsOf('shop')]), neon: g.chance(0.4), tank: false }) : B.warehouse(C, f, { w: Math.min(w - 4, 22), d: dp - 12, h: 5.5, seed: g.int(1e9) })));
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { trees: ['palm', 'cactus'], treeGap: 0.6, plain: true });
}
function townBlock(C, F, d, i, j, r, rng, pl) {
  const [u0, v0, u1, v1] = r, main = j === (d.nv >> 1) || j === (d.nv >> 1) - 1, alp = d.style === 'alpine', har = d.style === 'harbor';
  const R = pavement(C, F, u0, v0, u1, v1, 'grass', alp ? [0.9, 1, 0.9] : LAWN, 2.8), tree = alp || har ? ['pine'] : ['oak', 'maple', 'elm'];
  if (!homely(pl) && (main || pl.length)) rows(C, F, R, rng, 11, 19, 16, pl, (f, w, dp, g) => { const dd = Math.min(dp - 3, 17), ff = f.child(0, (dp - dd) / 2); if (g.chance(0.15)) { C.gr.rect(ff, -w / 2 + 0.5, -dd / 2, w / 2 - 0.5, dd / 2, CURB + 0.02, 'parking'); for (let k = 0; k < 2; k++) if (g.chance(0.7)) C.spot(ff, -w / 4 + k * w / 2, dd / 4 - 2, 0, 'any'); return; } B.midrise(C, ff, { w: w - 0.4, d: dd, floors: 1 + g.int(alp ? 2 : 3), seed: g.int(1e9), facade: g.pick(alp ? ['stucco', 'brick'] : har ? ['stucco', 'brick', 'panel'] : ['brick', 'brickArch', 'stucco']), tint: g.pick(har ? PAL.siding : [...PAL.brick, ...PAL.stucco]), tank: false, sign: g.pick([...signsOf('shop'), ...signsOf('food'), ...signsOf('bar')]) }); });
  else houseRows(C, F, R, rng, pl, { trees: tree, make: alp ? (c, f, s) => B.cabin(c, f, { ...s, rh: 3.8 }) : har ? (c, f, s) => B.house(c, f, { ...s, mat: 'siding', tint: new RNG(s.seed).pick(PAL.siding) }) : B.house, noDrive: alp });
  furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { trees: tree, treeGap: 0.4, plain: !main });
}
function militaryBlock(C, F, d, i, j, r, rng) {
  const [u0, v0, u1, v1] = r, R = [u0 + 2, v0 + 2, u1 - 2, v1 - 2], cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; C.gr.rect(F, u0, v0, u1, v1, 0.02, 'gravel', [0.86, 0.84, 0.76]);
  const ol = lin('#7f8560'), k = (i * 7 + j * 3) % 5;
  if (k < 2) for (let a = -1; a <= 1; a++) for (const b of [-1, 1]) { const f = F.child(cu + a * 40, cv + b * 27, b > 0 ? 0 : Math.PI); C.fb.walls(f, 0, 0, 15, 7, 0, 4.2, 'panel', ol, rng.next()); C.fb.gable(f, 0, 0, 15, 7, 4.2, 2.2, 0.4, 'x', 'roofMetal', lin('#5d6349'), 'stuccoPlain', ol); C.box(f, 0, 0, 15, 7, 0, 4.2); B.gableC(C, f, 0, 0, 15, 7, 4.2, 2.2, 0.4, 'x'); C.far(f, 0, 0, 15, 7, 0, 5.4, 'panel', ol, 0.4); B.doorAt(C, f, 0, 7, ol); }
  else if (k === 2) for (const [x, c] of [[-26, 'miljet'], [28, 'milheli']]) { const f = F.child(cu + x, cv); B.hangar(C, f, { w: 42, d: 52, tint: ol }); C.spot(f, 0, 4, 0, c); }
  else if (k === 3) { for (let q = 0; q < 8; q++) C.spot(F, cu - 42 + q * 12, cv + (q % 2 ? 16 : -16), 0, 'military'); for (let q = 0; q < 10; q++) C.inst('crate', F, cu + rng.range(-50, 50), cv + rng.range(-6, 6), 0.02, rng.range(0, 6), 1.3, ol, 0.8); B.containerStack(C, F, cu - 44, cv - 38, 2, rng); }
  else { for (let a = -1; a <= 1; a++) B.tank(C, F, cu + a * 28, cv - 18, 8, 8, ol); C.fb.walls(F.child(cu, cv + 28), 0, 0, 26, 9, 0, 7, 'office', ol, 0.4); C.fb.flat(F.child(cu, cv + 28), 0, 0, 26, 9, 7, 'roofGravel', COL.conc); C.box(F.child(cu, cv + 28), 0, 0, 26, 9, 0, 7); C.far(F.child(cu, cv + 28), 0, 0, 26, 9, 0, 7, 'office', ol, 0.3); }
  C.lamp(F, u0 + 1, v0 + 1, 0.02, 0, 'lamp'); C.lamp(F, u1 - 1, v1 - 1, 0.02, Math.PI, 'lamp');
}
function luxuryBlock(C, F, d, i, j, r, rng, pl) { const [u0, v0, u1, v1] = r, R = pavement(C, F, u0, v0, u1, v1, 'grass', [0.8, 1, 0.75], 2.6); rows(C, F, R, rng, 42, 60, 2, pl, (f, w, dp, g) => { B.villa(C, f.child(0, 2), { seed: g.int(1e9) }); for (let k = 0; k < 6; k++) C.tree('palm', f, g.sign() * w * 0.42, g.range(-0.45, 0.45) * dp, CURB, g, 1); for (let k = 0; k < Math.floor(w / 3); k++) if (Math.abs(k * 3 - w / 2) > 7) C.inst('hedge', f, -w / 2 + 1.5 + k * 3, dp / 2 - 0.6, CURB, 0, 1, null, 'panel'); C.spot(f, 0, dp / 2 - 4.5, 1.5708, 'rich'); }); furnish(C, F, d, i, j, u0, v0, u1, v1, rng, { treeGap: 0.05, plain: true }); }

// ---------------------------------------------------------------- one-off areas
function special(C, F, d, s, rng) {
  const [u0, v0, u1, v1] = blockRect(d, s.i0, s.j0, s.i1, s.j1), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, W = u1 - u0, D = v1 - v0;
  const path = (a, b, p, q, w = 3) => { const L = Math.hypot(p - a, q - b), f = F.child(a, b, Math.atan2(q - b, p - a)); C.gr.rect(f, 0, -w / 2, L, w / 2, CURB + 0.03, 'gravel', lin('#f2e6d0')); };
  if (s.type === 'fair') wonderwharf(C, F, u0, v0, u1, v1, rng); else if (d.id === 'ventura' && s.type === 'casino') resort(C, F, d, s, u0, v0, u1, v1, rng); else if (s.name === 'Meridian Plaza') meridianTower(C, F, u0, v0, u1, v1, rng);
  else if (s.type === 'park' || s.type === 'golf') {
    const R = pavement(C, F, u0, v0, u1, v1, 'grass', [0.85, 1, 0.75]); path(R[0], R[1], R[2], R[3]); path(R[0], R[3], R[2], R[1]); path(cu, R[1], cu, R[3], 4);
    const rad = Math.min(W, D) * 0.14; C.gr.disc(F.X(cu, cv), F.y + CURB + 0.05, F.Z(cu, cv), rad + 4, 28, 'plaza', lin('#efe0c8')); C.pb.cyl(F, cu, cv, rad, rad, CURB, CURB + 0.7, 28, COL.white); C.gb.cyl(F, cu, cv, rad - 0.5, rad - 0.5, 0.5, CURB + 0.6, 28, [0.05, 0.36, 0.45]); C.pb.cyl(F, cu, cv, 1.2, 0.8, CURB, 2.6, 12, COL.white); C.circ(F, cu, cv, rad, 0, 0.85); C.fountain?.(F, cu, cv);
    const n = (W * D) / (s.type === 'golf' ? 420 : 190); for (let k = 0; k < n; k++) { const x = rng.range(R[0] + 3, R[2] - 3), z = rng.range(R[1] + 3, R[3] - 3); if (Math.hypot(x - cu, z - cv) < rad + 8 || Math.abs(x - cu) < 4 || Math.abs((x - cu) / W - (z - cv) / D) < 0.035 || Math.abs((x - cu) / W + (z - cv) / D) < 0.035) continue; C.tree(rng.pick(d.style === 'suburb' ? ['oak', 'elm', 'maple'] : ['oak', 'elm', 'maple', 'elm']), F, x, z, CURB, rng, rng.range(0.9, 1.25)); }
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; C.inst('bench', F, cu + Math.cos(a) * (rad + 2.6), cv + Math.sin(a) * (rad + 2.6), CURB, a - 1.5708, 1, null, 0.5); if (k % 3 === 0) C.lamp(F, cu + Math.cos(a) * (rad + 5), cv + Math.sin(a) * (rad + 5), CURB, a, 'lampS'); }
    if (s.type === 'golf') for (let k = 0; k < 4; k++) { const x = cu + (k % 2 ? 1 : -1) * W * 0.28, z = cv + (k > 1 ? 1 : -1) * D * 0.3; C.gr.disc(F.X(x, z), F.y + CURB + 0.04, F.Z(x, z), 9, 20, 'field', [0.9, 1.3, 0.8]); C.gr.disc(F.X(x + 13, z + 4), F.y + CURB + 0.04, F.Z(x + 13, z + 4), 5, 14, 'sand'); C.pb.beam(F, x, CURB, z, x, 3, z, 0.04, COL.white); C.pb.box(F, x + 0.4, z, 0.4, 0.02, 2.5, 3, COL.red); }
  } else if (s.type === 'plaza') {
    pavement(C, F, u0, v0, u1, v1, 'plaza', lin('#f2e2cb')); for (let k = 0; k < 7; k++) { const f = (k - 3) * W * 0.12, h = 9 + k * 3.4; C.pb.box(F, cu + f, cv, 1.1, 1.1, 0, h, lin('#e9e4da')); C.gb.box(F, cu + f, cv, 1.16, 1.16, h - 1.6, h - 0.8, [lerp(0.9, 1.4, k / 6), lerp(0.05, 0.6, k / 6), lerp(0.25, 0.03, k / 6)]); C.box(F, cu + f, cv, 1.1, 1.1, 0, h); } // the Isotherm sculpture: seven rising bars
    for (let k = 0; k < 10; k++) { const x = u0 + W * (k + 0.5) / 10; for (const z of [v0 + 8, v1 - 8]) { C.tree('palm', F, x, z, CURB, rng, 0.9); if (k % 2) C.inst('bench', F, x + 4, z, CURB, 0, 1, null, 0.5); } } C.lamp(F, u0 + 12, cv, CURB, 0, 'lamp'); C.lamp(F, u1 - 12, cv, CURB, 0, 'lamp');
  } else if (s.type === 'stadium') { pavement(C, F, u0, v0, u1, v1, 'plaza', lin('#e3d6c4')); B.stadium(C, F.child(cu, cv), { w: W - 6, d: D - 6 }); for (const [x, z] of [[u0 + 18, v0 + 18], [u1 - 18, v0 + 18], [u0 + 18, v1 - 18], [u1 - 18, v1 - 18]]) { C.pb.beam(F, x, 0, z, x, 38, z, 0.6, COL.steel); C.pb.box(F, x, z, 4, 0.4, 36, 41, COL.dark); C.gb.box(F, x, z, 3.7, 0.5, 36.4, 40.6, lin('#fff6de')); C.circ(F, x, z, 0.8, 0, 38); } }
  else if (s.type === 'casino') { pavement(C, F, u0, v0, u1, v1, 'plaza', lin('#f0dab4')); B.casinoBlock(C, F.child(cu, cv), { w: W - 10, d: D - 10, seed: 9 }); for (let k = 0; k < 16; k++) C.tree('palm', F, u0 + 10 + (k % 8) * (W - 20) / 7, k < 8 ? v1 - 9 : v1 - 20, CURB, rng, 1.15); for (let k = 0; k < 5; k++) C.spot(F, cu - 40 + k * 20, v1 - 30, 1.5708, 'rich'); }
  else if (s.type === 'refinery') { C.gr.rect(F, u0, v0, u1, v1, 0.03, 'dirtlot', [0.85, 0.84, 0.8]); for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) B.tank(C, F, u0 + 28 + a * 38, v0 + 26 + b * 34, rng.range(9, 14), rng.range(9, 15), rng.pick([COL.white, COL.white, COL.steel])); for (let k = 0; k < 6; k++) { const x = u0 + 26 + k * 30, h = rng.range(26, 52), z = v1 - 46; C.pb.cyl(F, x, z, 2.6, 2.1, 0, h, 12, COL.steel); C.circ(F, x, z, 2.6, 0, h); for (let y = 6; y < h; y += 7) C.pb.cyl(F, x, z, 3.5, 3.5, y, y + 0.3, 12, COL.yellow); C.gb.box(F, x, z, 0.5, 0.5, h, h + 1, lin('#ff3a1a')); if (k < 5) C.pb.beam(F, x, h * 0.4, z, x + 30, h * 0.4, z, 0.5, COL.white); if (k % 2) C.smoke?.(F, x, z, h); C.far(F, x, z, 2, 2, 0, h, 'metal', COL.steel, 0.3); } for (let k = 0; k < 5; k++) C.pb.beam(F, u0 + 12, 3 + k * 0.7, v1 - 62 + k * 1.1, u1 - 12, 3 + k * 0.7, v1 - 62 + k * 1.1, 0.28, k % 2 ? COL.yellow : COL.steel); yardFence(C, F, u0 + 2, v0 + 2, u1 - 2, v1 - 2, 'sw'); }
  else if (s.type === 'containers') { C.gr.rect(F, u0, v0, u1, v1, 0.03, 'concrete', [0.92, 0.92, 0.9]); for (let a = u0 + 20; a < u1 - 14; a += 13.4) for (let b = v0 + 12; b < v1 - 78; b += 2.7) { if (((b - v0) / 2.7 | 0) % 9 > 5 || ((a - u0) / 13.4 | 0) % 6 === 5 || rng.chance(0.14)) continue; B.containerStack(C, F, a, b, 1 + rng.int(5), rng); } for (let k = 0; k < 5; k++) B.crane(C, F.child(u0 + 90 + k * 190, v1 - 26)); for (let k = 0; k < 8; k++) C.lamp(F, u0 + 40 + k * (W - 80) / 7, v1 - 60, 0.03, 0, 'lamp'); for (let k = 0; k < 5; k++) C.spot(F, u0 + 120 + k * 170, v1 - 64, 1.5708, 'truck'); }
  else if (s.type === 'airstrip') { C.gr.rect(F, u0, v0, u1, v1, 0.02, 'grass', [0.95, 0.95, 0.75]); const f = F.child(u0, cv + 20); C.gr.strip(f.X(10, 0), f.y + 0.05, f.Z(10, 0), f.X(W - 10, 0), f.y + 0.05, f.Z(W - 10, 0), 40, 'runway'); C.gr.rect(F, u0 + 30, v0 + 12, u1 - 30, v0 + 72, 0.05, 'concrete'); for (let k = 0; k < 4; k++) { const h = F.child(u0 + 110 + k * 190, v0 + 34, 0); B.hangar(C, h, { w: 44, d: 40, tint: lin('#7f8560') }); C.spot(h, 0, 2, 0, ['miljet', 'toy', 'milheli', 'miljet'][k]); C.spot(F, u0 + 200 + k * 170, v0 + 62, 0, k % 2 ? 'milheli' : 'miljet'); } C.spot(F, u1 - 62, v0 + 44, 0, 'milcargo'); }
}


const STYLE = { city: cityBlock, beach: beachBlock, docks: docksBlock, industrial: industrialBlock, suburb: suburbBlock, casino: casinoTown, town: townBlock, harbor: townBlock, alpine: townBlock, military: militaryBlock, luxury: luxuryBlock };
export const insideSpecial = (d, i, j) => d.special.find((s) => i >= s.i0 && i < s.i1 && j >= s.j0 && j < s.j1);

/** Work items for a grid: one per block or merged area, with its world centre. */
export function blockJobs(d) {
  const out = [], p = [0, 0];
  if (d.id === 'air') { for (let k = 0; k < 1; k++) out.push({ d, air: true, x: d.cx, z: d.cz }); return out; }
  for (let j = 0; j < d.nv; j++) for (let i = 0; i < d.nu; i++) { if (insideSpecial(d, i, j)) continue; const r = blockRect(d, i, j); toWorld(d, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, p); out.push({ d, i, j, x: p[0], z: p[1] }); }
  for (const s of d.special) { const r = blockRect(d, s.i0, s.j0, s.i1, s.j1); toWorld(d, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, p); out.push({ d, s, x: p[0], z: p[1] }); }
  for (const q of leaps()) if (q.d === d.id) out.push({ d, leap: q, x: q.x + q.dx * q.l / 2, z: q.z + q.dz * q.l / 2 });
  return out;
}
export function runBlock(C, job) {
  const d = job.d; if (job.air) return airport(C, d); if (job.leap) return leap(C, job.leap);
  const F = new Frame(d.cx, d.cz, d.ang, d.elev);
  if (job.s) return special(C, F, d, job.s, new RNG(hash2(job.s.i0 * 31 + job.s.j0, d.nu, 91)));
  const r = blockRect(d, job.i, job.j), pl = poiByBlock.get(`${d.id}:${job.i},${job.j}`) || [];
  const rng = new RNG(hash2(job.i, job.j, d.cx | 0)), own = estateOf(pl); if (own) return estateBlock(C, F, d, job.i, job.j, r, rng, own);
  STYLE[d.style](C, F, d, job.i, job.j, r, rng, pl);
}
/** A block that belongs to one house. */
function estateBlock(C, F, d, i, j, [u0, v0, u1, v1], rng, p) {
  const f = F.child((u0 + u1) / 2, (v0 + v1) / 2, p.side === 's' ? 0 : Math.PI), A = (u1 - u0) / 2, E = (v1 - v0) / 2, K = ESTATE[homeOf(p.label).site]; pavement(C, F, u0, v0, u1, v1, null); for (const [a, b, c, e] of pieces(-A + SW, A - SW, -E + SW, E - SW, K.cut)) C.gr.rect(f, a, c, b, e, CURB, K.ground, K.tint);
  K.lay(C, f, A - SW, E - SW, rng, p); if (!K.rise) shop(C, f, 'home', p); furnish(C, F, d, i, j, u0, v0, u1, v1, rng, K.kerb);
}
/** The home most people never get to see is a tile of its own: where it is, and what is built there. */
export function skyLot() { const p = pois.find((q) => q.kind === 'home' && ESTATE[homeOf(q.label).site]?.rise); if (!p) return null; const f = plot(p), R = 72; return { name: 'heaven', veil: true, poi: p, x0: f.x - R, z0: f.z - R, x1: f.x + R, z1: f.z + R }; }
export function raiseSky(C, p) { const [u0, v0, u1, v1] = blockRect(p.d, p.i, p.j), f = plot(p); ESTATE[homeOf(p.label).site].rise(C, f, (u1 - u0) / 2 - SW, (v1 - v0) / 2 - SW); shop(C, f, 'home', p); }
