// Everything outside the street grids that a person built: fuel stops, farms,
// motels, landmarks, the pier and the race circuit's furniture.
import { RNG, clamp, lerp } from '../core/util.js';
import { Frame, WHITE } from './builders.js';
import * as B from './buildings.js';
import { PAL, COL, lin } from './buildings.js';
import { signUV, adUV, signsOf, AD_COUNT, GROUNDS, GID } from '../render/textures.js';
import { circuit } from './roads.js';
import { shop } from './interiors.js';
import { terrainHeight } from './terrain.js';
import { RIDGE } from './ridge.js';

export const PIER = { x: -60, z0: 5028, z1: 5585, deck: 6.06, w: 9, head: 5470 };
/** Wooden jetties with boats at them, all around the island: x, z where they start, which way they point, how long. */
export const JETTIES = [[-846, 5270, 0, 64], [920, 5262, 1.83, 28], [2402, 5054, 0.52, 38], [-3058, 5470, 0.26, 30], [-4462, 4274, 5.5, 44], [5548, -198, 1.83, 40], [4846, 4924, 0.52, 58], [-926, -5476, 3.14, 38], [3286, -4670, 3.67, 42], [-5554, 1180, 4.45, 42], [4950, 3390, 2.88, 34], [-5216, 2818, 4.97, 46], [1414, -5346, 2.62, 42], [-4436, -4384, 3.4, 44], [5028, -3266, 0.79, 48]];
const GRAVEL = lin('#e8dcc4');
/** Where the road edge lies in front of a plot at x: [z, height above the plot]; and how much higher or lower the ground is on the slope up to it. */
const front = (F, x) => { const E = F.front, f = clamp((x - E[0][0]) / (E[8][0] - E[0][0]) * 8, 0, 7.999), i = f | 0, t = f - i; return [lerp(E[i][1], E[i + 1][1], t), lerp(E[i][2], E[i + 1][2], t)]; };
const lift = (F, x, z) => { if (!F.front) return 0; const [zf, yf] = front(F, x); return yf * clamp((z - F.front[4][1] + 6.5) / (zf - F.front[4][1] + 6.5), 0, 1); };
/** Height of the bare ground at a spot of the plot, seen from the plot. */
const land = (F, x, z) => terrainHeight(F.X(x, z), F.Z(x, z)) - F.y;
const paved = (C, F, x, z0, y0, z1, y1, hw, kind) => { const s = C.surf(F.X(x, z0), F.y + y0, F.Z(x, z0), F.X(x, z1), F.y + y1, F.Z(x, z1), hw, kind); if (s) s.lot = true; };
/** Banks around a lot, down into the ground, so its edge never hangs in the air. P: points [x, z, y, outward x, outward z] going front left, back, front right. */
const skirt = (C, F, P, tex, tint) => { const L = GID[tex], s = 1 / GROUNDS[tex]; let p = null, d = 0; P.forEach(([x, z, y, ox, oz], i) => { if (i) d += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]); const nx = ox * F.c - oz * F.s, nz = ox * F.s + oz * F.c, a = C.gr.vert(F.X(x, z), F.y + y, F.Z(x, z), 0, d * s, L, tint, nx * 0.6, 1, nz * 0.6), b = C.gr.vert(F.X(x + ox * 0.8, z + oz * 0.8), F.y + y - 2.4, F.Z(x + ox * 0.8, z + oz * 0.8), 2.5 * s, d * s, L, tint, nx, 0.4, nz); if (p) C.gr.ix.push(p[0], a, b, p[0], b, p[1]); p = [a, b]; }); };
/** Paved area. One that reaches the front of the plot ends in a short slope that meets the edge of the road, whatever that does. */
const slab = (C, F, x0, z0, x1, z1, tex = 'asphalt', tint = WHITE, y = 0.06) => {
  const E = F.front, kind = tex === 'gravel' || tex === 'dirtlot' ? 'dirt' : 'road', z2 = E && z1 > E[4][1] - 4 ? Math.min(z1, E[4][1]) - 6.5 : z1, m = (x0 + x1) / 2; C.gr.rect(F, x0, z0, x1, z2, y, tex, tint); paved(C, F, m, z0, y, z2, y, (x1 - x0) / 2, kind); const side = tex === 'dirtlot' ? tex : 'gravel', E0 = [x0, z2, y, -1, 0], E1 = [x1, z2, y, 1, 0]; if (z2 === z1) { if (y < 0.08) skirt(C, F, [[x0, z1, y, -1, 1], [x0, z0, y, -1, -1], [x1, z0, y, 1, -1], [x1, z1, y, 1, 1], [x0, z1, y, -1, 1]], side, tint); return; } { const f0 = front(F, x0), f1 = front(F, x1); skirt(C, F, [[x0, f0[0], f0[1] + 0.04, -1, 0], E0, [x0, z0, y, -1, -1], [x1, z0, y, 1, -1], E1, [x1, f1[0], f1[1] + 0.04, 1, 0]], side, tint); }
  const s = 1 / GROUNDS[tex], L = GID[tex], n = Math.max(1, Math.ceil((x1 - x0) / 5)), at = (x) => { const [a, b] = front(F, x); return [a, b + 0.045]; }; let p = null;
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n), [zf, yf] = at(x), a = C.gr.vert(F.X(x, z2), F.y + y, F.Z(x, z2), x * s, z2 * s, L, tint), b = C.gr.vert(F.X(x, zf), F.y + yf, F.Z(x, zf), x * s, zf * s, L, tint);
    if (p) { C.gr.ix.push(p[0], p[1], b, p[0], b, a); const mx = x - (x1 - x0) / n / 2, [zm, ym] = at(mx); paved(C, F, mx, z2, y, zm, ym, (x1 - x0) / n / 2 + 0.05, kind); } p = [a, b];
  }
};
const pole = (C, F, x, z, h, r = 0.12, c = COL.dark) => { C.pb.cyl(F, x, z, r, r, 0, h, 7, c, false); C.circ(F, x, z, r + 0.05, 0, h); };

const KIND = {
  ...RIDGE,
  gas(C, F, rng, f) {
    slab(C, F, -22, -19, 22, 29); slab(C, F, -10, -6, 10, -3.4, 'sidewalk', WHITE, 0.1); rng.int(1e9); shop(C, F.child(0, -11), 'gas', f.poi); B.canopy(C, F.child(0, 6)); pole(C, F, 17, 20, 9, 0.2, COL.white);
    C.pb.box(F, 17, 20, 2.7, 0.2, 5.6, 9.2, COL.black); C.sb.put(F, 17, 8.2, 20.24, 5, 1.25, signUV(5)); C.sb.put(F, 17, 8.2, 19.76, 5, 1.25, signUV(5), true); C.gb.box(F, 17, 20, 1.9, 0.26, 6.1, 6.9, lin('#ffb347')); C.spot(F, -15, -8, Math.PI, 'any'); C.spot(F, 13.5, -9, Math.PI, 'any'); C.lamp(F, -18, 18, 0.06, 0, 'lamp'); C.inst('dumpster', F, 12, -15, 0.06, 0, 1, null, 0.9);
  },
  store(C, F, rng, f) { slab(C, F, -15, -12, 15, 21); slab(C, F, -8, 6.5, 8, 9, 'sidewalk', WHITE, 0.1); rng.int(1e9); shop(C, F, 'store', f.poi); C.spot(F, -10, 13, Math.PI, 'any'); C.spot(F, 10, 13, Math.PI, 'any'); C.lamp(F, 13, 17, 0.06 + lift(F, 13, 17), 0, 'lamp'); C.inst('bin', F, 6.5, 8, 0.1, 0, 1, null, 0.3); },
  motel(C, F, rng) {
    slab(C, F, -26, -16, 26, 33); const t = rng.pick(PAL.pastel), a = 22, b = 4.4, dk = rng.pick(PAL.awning), f = F.child(0, -10); C.fb.walls(f, 0, 0, a, b, 0, 6.4, 'stuccoPlain', t, 0.3); C.fb.flat(f, 0, 0, a, b, 6.4, 'roofGravel', COL.conc); C.pb.box(f, 0, 0.8, a + 0.4, b + 1.4, 6.4, 6.7, COL.white, true); C.pb.box(f, 0, b + 0.95, a, 1, 3.05, 3.25, COL.conc, true); C.slab(f, 0, 0.8, a + 0.4, b + 1.4, 6.4, 6.7, 'roof'); C.slab(f, 0, b + 0.95, a, 1, 3.05, 3.25, 'roof').over = true; C.pb.box(f, 0, b + 1.9, a, 0.05, 4.1, 4.2, dk);
    for (let i = 0; i < 8; i++) { const x = -a + 2.75 + i * 5.5; for (const y of [0.05, 3.3]) { B.doorAt(C, f, x - 1.2, b, dk, 1.1, 2.3, 'door', y); B.win(C, f, 0, 0, a, b, 's', x + 0.9, y + 0.8, 1.7, 1.4, rng.next()); } C.pb.box(f, x + 2.6, b + 1.85, 0.07, 0.07, 0, 6.4, COL.white); if (rng.chance(0.4)) C.spot(F, x, 1.6, Math.PI, 'any'); }
    C.box(f, 0, 0, a, b, 0, 6.7); C.far(f, 0, 0, a, b, 0, 6.6, 'stucco', t, 0.4); pole(C, F, 21, 25, 12, 0.22); C.pb.box(F, 21, 25, 0.45, 2.2, 5.2, 12, COL.black); C.sb.put(F.child(21.5, 25, -Math.PI / 2), 0, 10.6, 0, 4.2, 1.1, signUV(19)); C.sb.put(F.child(20.5, 25, Math.PI / 2), 0, 10.6, 0, 4.2, 1.1, signUV(19)); C.gb.box(F, 21, 25, 0.5, 1.8, 6, 9.4, rng.pick(PAL.neon)); C.lamp(F, -20, 22, 0.06, 0, 'lamp');
  },
  diner(C, F, rng, f) { slab(C, F, -18, -14, 18, 23); slab(C, F, -9.6, 1.3, 9.6, 4.4, 'sidewalk', WHITE, 0.1); rng.int(1e9); shop(C, F.child(0, -4), 'diner', f.poi); for (let i = 0; i < 4; i++) if (rng.chance(0.6)) C.spot(F, -9 + i * 6, 9.5, Math.PI, 'any'); C.lamp(F, 14, 18, 0.06 + lift(F, 14, 18), 0, 'lamp'); C.inst('dumpster', F, -11.6, -9.5, 0.06, 0, 1, null, 0.9); C.inst('bin', F, 7.6, 3.4, 0.1, 0, 1, null, 0.3); },
  billboard(C, F, rng) { B.billboard(C, F.child(0, 0, rng.sign() * 1.15), 12, rng.int(AD_COUNT), 5); C.circ(F, 0, 0, 0.4, 0, 9); },
  house(C, F, rng) {
    const g = rng.sign(); B.house(C, F, { seed: rng.int(1e9), garage: g }); slab(C, F, g * 7.4 - 1.9, 4, g * 7.4 + 1.9, 21, 'gravel', GRAVEL); C.spot(F, g * 7.4, 9.5, rng.chance(0.5) ? 0 : Math.PI, 'house'); for (let i = 0; i < 4; i++) C.tree(rng.pick(['oak', 'elm', 'maple']), F, rng.sign() * rng.range(12.4, 16), rng.range(-13, 9), 0, rng, 1.05); C.inst('mailbox', F, g * 7.4 - 2.8, 17, land(F, g * 7.4 - 2.8, 17), 0, 0.9, null, 0.3); if (rng.chance(0.5)) for (let k = 0; k < 8; k++) if (Math.abs(-12 + k * 3 - g * 7.4) > 3.4) C.inst('picket', F, -12 + k * 3, 15.4, land(F, -12 + k * 3, 15.4), 0, 1, null, 'panel');
  },
  barn(C, F, rng) {
    B.barn(C, F.child(6, -6, rng.pick([0, 0.4, -0.3])), { seed: rng.int(1e9) }); B.house(C, F.child(-13, -2), { seed: rng.int(1e9), garage: 0, mat: 'siding' }); slab(C, F, -6, 4, 8, 30, 'dirtlot', [0.9, 0.86, 0.78]); C.spot(F, 0, 14, 0.2, 'truck'); C.spot(F, 5, 10, -0.4, 'farm');
    for (let i = 0; i < 7; i++) C.inst('hay', F, rng.range(12, 23), rng.range(4, 18), 0, rng.range(0, 3), 1, null, 0.8); for (let k = 0; k < 14; k++) if (Math.abs(-21 + k * 3 - 1) > 8) C.inst('picket', F, -21 + k * 3, 24, land(F, -21 + k * 3, 24), 0, 1, lin('#c9b393'), 'panel'); C.tree('oak', F, -20, 10, 0, rng, 1.3);
  },
  cabin(C, F, rng) { B.cabin(C, F, { seed: rng.int(1e9) }); slab(C, F, 4, 3, 8, 17, 'dirtlot', [0.85, 0.8, 0.7]); C.spot(F, 6, 8, 0, 'offroad'); for (let i = 0; i < 5; i++) C.tree('pine', F, rng.sign() * rng.range(7, 12), rng.range(-11, 2), 0, rng, 1); for (let i = 0; i < 3; i++) C.pb.beam(F, -6.2, 0.3 + (i === 2 ? 0.45 : 0), 0.5 + i * 0.5 - (i === 2 ? 0.75 : 0), -4.4, 0.3 + (i === 2 ? 0.45 : 0), 0.5 + i * 0.5 - (i === 2 ? 0.75 : 0), 0.2, COL.wood); C.lamp(F, 3, 7, 0, 0, 'lampS'); },
  trailer(C, F, rng) { B.trailer(C, F.child(-4, -5, rng.range(-0.2, 0.2)), { seed: rng.int(1e9) }); if (rng.chance(0.7)) B.trailer(C, F.child(8, -10, 1.3), { seed: rng.int(1e9) }); slab(C, F, -8, 1, 8, 21, 'dirtlot', [1, 0.92, 0.8]); C.spot(F, 4, 6, 0.6, 'beater'); C.inst('wreck', F, -11, 5, 0, rng.range(0, 6), 1, rng.pick(PAL.metal), 1.5); for (let i = 0; i < 4; i++) { const k = rng.pick(['barrel', 'crate', 'bin']), x = rng.range(-12, 12), z = rng.range(2, 8), a = rng.range(0, 6); if (Math.hypot(x - 4, z - 6) > 3.2 && Math.hypot(x + 11, z - 5) > 3) C.inst(k, F, x, z, 0, a, 0.9, null, 0.35); } C.lamp(F, -9, 11, 0, 0, 'lampS'); },
  tower(C, F) { B.radioTower(C, F); },
  turbine(C, F) { B.turbineTower(C, F); },
  scrap(C, F, rng) {
    slab(C, F, -20, -18, 20, 26, 'dirtlot', [0.92, 0.85, 0.75]); const P = [[-15, 0]]; for (let i = 0; i < 60 && P.length < 22; i++) { const x = rng.range(-18, 18), z = rng.range(-16, 12), up = rng.int(3); if ((Math.abs(x) < 4 && z > -6) || P.some(([a, b]) => Math.hypot(a - x, b - z) < 3.9)) continue; P.push([x, z]); const a = rng.range(0, 6.28); for (let k = 0; k <= up; k++) C.inst('wreck', F, x, z, 0.05 + k * 1.05, a + rng.range(-0.3, 0.3), 1, rng.pick([...PAL.metal, ...PAL.brick]), 0); C.circ(F, x, z, 1.7, 0, 0.2 + (up + 1) * 1.05, 'wreck'); }
    B.containerStack(C, F, 13, 17, 1, rng); for (let k = 0; k < 13; k++) if (Math.abs(-18.5 + k * 3) > 5) C.inst('fence', F, -18.5 + k * 3, 23, lift(F, -18.5 + k * 3, 23), 0, 1, null, 'panel'); C.pb.beam(F, -15, 0, 0, -15, 14, 0, 0.5, COL.yellow); C.pb.beam(F, -15, 14, 0, 0, 16, 3, 0.35, COL.yellow); C.circ(F, -15, 0, 0.7, 0, 14); C.spot(F, 1, 15, 0, 'truck'); C.lamp(F, 8, 20, 0.05, 0, 'lamp');
  },
  rocks(C, F, rng) { for (let i = 0; i < 7; i++) { const s = rng.range(1.6, 4.6), x = rng.range(-7, 7), z = rng.range(-7, 7), y = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => terrainHeight(F.X(x + a * s * 0.6, z + b * s * 0.6), F.Z(x + a * s * 0.6, z + b * s * 0.6)))) - F.y; C.inst('rock', F, x, z, y - 0.18 * s, rng.range(0, 6), s, null, 0); C.circ(F, x, z, s * 1.05, y - 2, y + s * 0.95, 'rock'); } },
  camp(C, F, rng) { for (let i = 0; i < 3; i++) { const a = i * 2.1 + rng.next(); C.inst('tent', F, Math.cos(a) * 6, Math.sin(a) * 6, 0, a, rng.range(0.9, 1.2), rng.pick([[1, 1, 1], [0.4, 0.9, 1.4], [0.7, 1.4, 0.5]]), 1.5); } C.gb.cyl(F, 0, 0, 0.45, 0.05, 0.1, 0.8, 6, lin('#ff7a20')); for (let i = 0; i < 6; i++) { const a = i * 1.047; C.pb.box(F, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.18, 0.18, 0, 0.25, COL.conc); } C.t.fx.push({ k: 'smoke', x: F.X(0, 0), y: F.y + 1, z: F.Z(0, 0), small: true }); C.spot(F, 8, 9, 0.4, 'offroad'); for (let i = 0; i < 4; i++) C.tree('pine', F, rng.sign() * rng.range(9, 13), rng.range(-12, 4), 0, rng, 1.1); },
  observatory(C, F, rng) { slab(C, F, -34, -20, 34, 34, 'plaza', lin('#efe4d2')); B.observatory(C, F); for (let k = 0; k < 6; k++) C.spot(F, -20 + k * 8, 27, Math.PI, 'any'); for (const x of [-30, 30]) for (const z of [-14, 10, 30]) C.lamp(F, x, z, 0.06, 0, 'lampS'); for (let k = 0; k < 4; k++) C.inst('bench', F, -9 + k * 6, 19, 0.06, Math.PI, 1, null, 0.5); },
  lighthouse(C, F) { B.lighthouse(C, F); C.t.fx.push({ k: 'beam', x: F.x, y: F.y + 30.8, z: F.z }); },
  lookout(C, F, rng) { // the island's oversized thermometer
    slab(C, F, -22, -16, 22, 20, 'plaza', lin('#eadcc6')); const w = COL.white, r = lin('#ff2f2a'); C.pb.cyl(F, 0, -6, 7, 6.2, 0, 1.2, 24, COL.conc); C.pb.cyl(F, 0, -6, 4.4, 4.4, 1.2, 7.5, 20, w); C.gb.cyl(F, 0, -6, 4.55, 4.55, 2.2, 6.6, 20, r); C.pb.cyl(F, 0, -6, 1.9, 1.9, 7.5, 44, 14, w); C.pb.cyl(F, 0, -6, 1.9, 0.2, 44, 46.4, 14, w);
    C.gb.box(F, 0, -4.05, 0.55, 0.12, 7.5, 33, r); C.gb.box(F, 0, -7.95, 0.55, 0.12, 7.5, 33, r); for (let k = 0; k < 12; k++) { const y = 10 + k * 2.8; C.pb.box(F, 1.35, -4.2, k % 3 ? 0.35 : 0.6, 0.1, y, y + 0.22, COL.black); C.pb.box(F, -1.35, -7.8, k % 3 ? 0.35 : 0.6, 0.1, y, y + 0.22, COL.black); } C.circ(F, 0, -6, 6.7, 0, 1.2); C.circ(F, 0, -6, 4.5, 0, 7.5); C.circ(F, 0, -6, 1.95, 0, 45.5); C.far(F, 0, -6, 2.4, 2.4, 0, 45, 'stuccoPlain', w, 0.2);
    for (let k = -7; k < 7; k++) { C.pb.box(F, k * 3 + 1.5, -15.5, 1.5, 0.25, 0, 1, lin('#b9a88e')); C.box(F, k * 3 + 1.5, -15.5, 1.5, 0.25, 0, 1); } for (let k = 0; k < 5; k++) C.spot(F, -15 + k * 7.4, 14, Math.PI, 'any'); for (const x of [-18, 18]) C.lamp(F, x, 2, 0.06, 0, 'lampS'); for (const x of [-12, 12]) C.inst('bench', F, x, -12.6, 0.06, Math.PI, 1, null, 0.5); C.tree('elm', F, -19, -9, 0, rng, 0.8); C.tree('elm', F, 19, -9, 0, rng, 0.8);
  },
  pineapple(C, F) { slab(C, F, -13, -10, 13, 16, 'gravel', GRAVEL); B.pineapple(C, F); C.spot(F, 9, 9, 0, 'any'); },
  dish(C, F) { slab(C, F, -30, -20, 30, 28, 'gravel', GRAVEL, 0.05); B.dish(C, F); for (const s of [-1, 1]) C.lamp(F, s * 14, 18, 0.05, 0, 'lampS'); C.spot(F, -8, 22, 1.57, 'truck'); },
  grandstand(C, F) {
    F = new Frame(F.x, F.z, 1.914, F.y); for (let i = 0; i < 9; i++) { C.pb.box(F, 0, 4 - i * 1.1, 42, 0.55, 0, 1 + i * 0.75, i % 2 ? lin('#d2412f') : lin('#f0ece2')); } for (let i = 0; i < 9; i++) C.box(F, 0, 4 - i * 1.1, 42, 0.55, 0, 0.7 + i * 0.75); C.ramp(F, 0, 1, 4.5, 0, 7, -4.9, 42); C.ramp(F, 0, 12.2, 5.5, 0, 13.6, -6, 43); C.box(F, 0, -5.6, 42, 0.25, 0, 12.4); C.pb.box(F, 0, -5.6, 42, 0.2, 0, 12.5, COL.steel);
    C.pb.quad(F, [-43, 12.2, 5.5, 43, 12.2, 5.5, 43, 13.6, -6, -43, 13.6, -6], COL.white); C.pb.quad(F, [43, 12.1, 5.5, -43, 12.1, 5.5, -43, 13.5, -6, 43, 13.5, -6], COL.conc); for (let k = 0; k < 8; k++) { const x = -40 + k * 11.4; C.pb.beam(F, x, 0, -5, x, 13, -5.4, 0.14, COL.dark); C.pb.beam(F, x, 9, -5, x, 12.2, 5, 0.1, COL.dark); }
    for (let k = 0; k < 7; k++) C.sb.put(F, -36 + k * 12, 11.2, 5.6, 10, 2.4, signUV(k % 2 ? 32 : 5 + k)); C.far(F, 0, -1, 42, 5, 0, 13, 'ribbon', COL.white, 0.3); for (let k = 0; k < 6; k++) C.spot(F, -35 + k * 12, -14, 0, 'race');
  },
};
KIND.jetty = (C, F, rng, f) => {
  const L = f.len, y = 1.25, W = 1.35, H = 2.3, K = L - 7, wood = [0.9, 0.8, 0.68], pile = lin('#5b4a3a'), deck = (z0, z1, w) => { C.gr.rect(F, -w, z0, w, z1, y, 'boardwalk', wood); C.pb.box(F, 0, (z0 + z1) / 2, w, (z1 - z0) / 2, y - 0.26, y - 0.02, COL.wood, true); C.box(F, 0, (z0 + z1) / 2, w, (z1 - z0) / 2, y - 0.45, y, 'deck'); }; deck(-7, K, W); deck(K, L, H);
  for (let z = 1; z < K; z += 4.4) for (const s of [-1, 1]) C.pb.cyl(F, s * (W + 0.02), z, 0.13, 0.12, -6, y - 0.04, 7, pile, false); for (const [x, z] of [[-H, K + 0.3], [H, K + 0.3], [-H, L - 0.2], [H, L - 0.2], [H + 3.3, L - 1.2], [H + 3.3, L - 5], [-W - 2.6, K - 5]]) { C.pb.cyl(F, x, z, 0.15, 0.13, -7, y + 0.8, 7, pile, true); C.pb.cyl(F, x, z, 0.165, 0.165, y + 0.42, y + 0.52, 7, COL.white, false); C.circ(F, x, z, 0.16, -1, y + 0.8); }
  C.lamp(F, -H + 0.35, L - 1, y, Math.PI, 'lampS'); C.inst('bench', F, 1.1, L - 0.6, y, Math.PI, 1, null, 0.5); C.inst('crate', F, -1.7, K + 1, y, 0.3, 0.6, null, 0.4); C.inst('barrel', F, 1.8, K + 0.8, y, 0, 0.8, null, 0.35); C.pb.box(F, W - 0.1, 2.4, 0.05, 0.05, y, y + 2.1, COL.wood); C.pb.box(F, W - 0.1, 2.4, 0.5, 0.04, y + 1.5, y + 2.05, lin('#1fb5a8')); C.pb.box(F, W - 0.1, 2.35, 0.42, 0.03, y + 1.56, y + 1.99, COL.white);
  C.spot(F, -H - 2.2, L - 1.5, 0, 'launch'); C.spot(F, H + 1.7, L - 3.4, 0, 'skiff'); C.spot(F, H + 4.6, L - 3.2, 0, 'jetski'); C.spot(F, -W - 1.7, K - 6.5, 1.1, 'jetski');
};
export function buildFeature(C, f) { const F = new Frame(f.x, f.z, f.ang || 0, f.y), g = KIND[f.type]; F.front = f.front; if (g) g(C, F, new RNG((f.seed || 1) + f.id * 31), f, shop); }

/** Start gantry and pit wall for the circuit; runs in the tile that owns point 0. */
export function buildCircuitExtras(C, def) {
  if (!def.ring.includes(6)) return; const R = circuit.pts, a = R[6], b = R[7], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), F = new Frame(a[0], a[1], ang + Math.PI / 2, circuit.y), w = 10;
  for (const s of [-1, 1]) { C.pb.box(F, s * w, 0, 0.45, 0.45, 0, 8, COL.dark); C.circ(F, s * w, 0, 0.6, 0, 8); } C.pb.box(F, 0, 0, w + 0.5, 0.4, 6.4, 8.4, COL.black, true); for (const q of [0, 1]) for (let k = -1; k <= 1; k++) C.sb.put(F, k * 6.4, 7.4, q ? -0.45 : 0.45, 6, 1.5, signUV(32), !!q); for (let k = 0; k < 5; k++) C.gb.box(F, -2.4 + k * 1.2, 0.5, 0.25, 0.08, 5.8, 6.3, lin(k < 5 ? '#ff2a1a' : '#30ff60'));
}

/** Coral Pier: deck over the sea with stalls, rides and a big wheel. */
export function buildPier(C) {
  const P = PIER, F = new Frame(P.x, 0, 0, 0), y = P.deck, w = P.w, rng = new RNG(515), wood = [1, 0.95, 0.88], rail = COL.white;
  C.gr.rect(F, -w, P.z0, w, P.head, y, 'boardwalk', wood); C.gr.rect(F, -38, P.head, 38, P.z1 - 5, y, 'boardwalk', wood); C.pb.box(F, 0, (P.z0 + P.head) / 2 + 3, w, (P.head - P.z0) / 2 - 3, y - 0.7, y - 0.02, COL.wood, true); C.pb.box(F, 0, (P.head + P.z1 - 5) / 2, 38, (P.z1 - 5 - P.head) / 2, y - 0.7, y - 0.02, COL.wood, true);
  C.box(F, 0, (P.z0 + P.head) / 2, w, (P.head - P.z0) / 2, y - 0.9, y, 'deck'); C.box(F, 0, (P.head + P.z1 - 5) / 2, 38, (P.z1 - 5 - P.head) / 2, y - 0.9, y, 'deck');
  for (let z = P.z0 + 26; z < P.z1; z += 11) for (const x of z > P.head ? [-35, -18, 0, 18, 35] : [-w + 1, w - 1]) { C.pb.cyl(F, x, z, 0.42, 0.42, -14, y - 0.6, 7, lin('#5b4a3a'), false); C.circ(F, x, z, 0.45, -14, y - 1); }
  const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3); C.pb.beam(F, x0, y + 1.05, z0, x1, y + 1.05, z1, 0.05, rail); C.pb.beam(F, x0, y + 0.55, z0, x1, y + 0.55, z1, 0.03, rail); for (let k = 0; k <= n; k++) { const t = k / n; C.pb.box(F, lerp(x0, x1, t), lerp(z0, z1, t), 0.05, 0.05, y, y + 1.05, rail); } C.box(F.child((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0)), 0, 0, L / 2, 0.08, y, y + 1.1, 'fence'); };
  for (const s of [-1, 1]) { fence(s * w, P.z0 + 12, s * w, P.head); fence(s * w, P.head, s * 38, P.head); fence(s * 38, P.head, s * 38, P.z1 - 5); } fence(-38, P.z1 - 5, 38, P.z1 - 5);
  for (let k = 0; k < 13; k++) { const z = P.z0 + 34 + k * 31, s = k % 2 ? 1 : -1, f = F.child(s * (w - 2.4), z, s > 0 ? Math.PI / 2 : -Math.PI / 2, y), c = rng.pick(PAL.awning), si = rng.pick([...signsOf('food'), 31, 37]); C.pb.box(f, 0, -0.6, 2.4, 1.5, 0, 2.7, rng.pick(PAL.pastel)); C.pb.box(f, 0, 0.92, 2.1, 0.03, 1, 2.3, COL.black); C.pb.box(f, 0, 1, 2.3, 0.25, 0.95, 1.05, COL.white); C.view(f, 0, 1.35, 2.6, 0.75, 2.5, 3.1); C.pb.quad(f, [-2.6, 2.5, 2.1, 2.6, 2.5, 2.1, 2.6, 3.1, 0.6, -2.6, 3.1, 0.6], c); C.pb.quad(f, [2.6, 2.5, 2.1, -2.6, 2.5, 2.1, -2.6, 3.1, 0.6, 2.6, 3.1, 0.6], c.map((v) => v * 0.6)); C.pb.box(f, 0, -0.6, 2.5, 1.6, 2.7, 2.8, COL.white); C.sb.put(f, 0, 3.55, 0.6, 4.6, 1.1, signUV(si)); C.sb.put(f, 0, 3.55, 0.5, 4.6, 1.1, signUV(si), true); C.box(f, 0, -0.6, 2.4, 1.6, 0, 2.8); }
  const past = (s, z, r) => { for (let q = 0; q < 13; q++) { const c = P.z0 + 34 + q * 31; if ((q % 2 ? 1 : -1) === s && Math.abs(z - c) < 2.8 + r) return c + (z < c ? -1 : 1) * (2.8 + r); } return z; }; // clear of the stalls
  for (let k = 0; k < 17; k++) { const z = P.z0 + 18 + k * 26; C.lamp(F, (k % 2 ? 1 : -1) * (w - 0.5), past(k % 2 ? 1 : -1, z, 0.4), y, k % 2 ? Math.PI / 2 : -Math.PI / 2, 'lampS'); C.inst('bench', F, (k % 2 ? -1 : 1) * (w - 0.8), past(k % 2 ? -1 : 1, z + 8, 1.1), y, k % 2 ? -Math.PI / 2 : Math.PI / 2, 1, null, 0.5); }
  // entrance arch
  { const f = F.child(0, P.z0 + 13, 0, y); for (const s of [-1, 1]) { C.pb.box(f, s * w, 0, 0.6, 0.6, 0, 8, COL.white); C.gb.box(f, s * w, 0, 0.66, 0.3, 1, 7.6, lin('#ff5d8f')); } C.pb.box(f, 0, 0, w + 0.6, 0.35, 6, 9, lin('#0d6f78'), true); C.sb.put(f, 0, 7.5, 0.4, 11, 2.7, signUV(37)); C.sb.put(f, 0, 7.5, -0.4, 11, 2.7, signUV(37), true); for (let k = 0; k < 18; k++) C.gb.box(f, -8.5 + k, 0, 0.14, 0.4, 9, 9.28, k % 2 ? lin('#ffd23f') : lin('#ff5d8f')); }
  // arcade hall and wheel at the head
  { const f = F.child(-20, P.head + 26, 0, y); C.fb.walls(f, 0, 0, 15, 11, 0, 7, 'lobby', lin('#f5d9b8'), 0.4); C.fb.gable(f, 0, 0, 15, 11, 7, 4, 0.8, 'x', 'roofMetal', lin('#2aa7a0'), 'stuccoPlain', lin('#f5d9b8')); C.pb.box(f, 0, 11.4, 9, 0.3, 5, 7.6, COL.black); C.sb.put(f, 0, 6.3, 11.8, 17, 2.4, signUV(31)); C.box(f, 0, 0, 15, 11, 0, 7); B.gableC(C, f, 0, 0, 15, 11, 7, 4, 0.8, 'x'); C.far(f, 0, 0, 15, 11, 0, 9, 'lobby', lin('#f5d9b8'), 0.4); }
  { const x = 17, z = P.head + 56, H = 27; for (const s of [-1, 1]) { C.pb.beam(F, x - 11, y, z + s * 4.5, x, y + H, z + s * 2.2, 0.45, COL.white); C.pb.beam(F, x + 11, y, z + s * 4.5, x, y + H, z + s * 2.2, 0.45, COL.white); } C.pb.beam(F, x, y + H, z - 3, x, y + H, z + 3, 0.8, COL.dark); C.box(F, x, z, 4, 3, y, y + 2.6); C.pb.box(F, x, z, 4, 3, y, y + 0.4, COL.steel); C.t.fx.push({ k: 'wheel', x, y: y + H, z, r: 23, ox: P.x }); C.far(F, x, z, 1, 1, 0, 50, 'metal', COL.white, 0.2); }
  { const x = 24, z = P.head + 16; C.pb.cyl(F, x, z, 7.5, 7.5, y, y + 0.4, 24, lin('#f2c14e')); C.pb.cyl(F, x, z, 1.1, 1.1, y + 0.4, y + 4.6, 12, COL.white); C.pb.cyl(F, x, z, 8, 0.4, y + 4.4, y + 7.6, 24, lin('#e8505b'), false); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; C.pb.cyl(F, x + Math.cos(a) * 5.6, z + Math.sin(a) * 5.6, 0.05, 0.05, y + 0.4, y + 4.5, 5, COL.yellow, false); C.pb.box(F.child(x + Math.cos(a) * 5.6, z + Math.sin(a) * 5.6, a), 0, 0, 0.25, 0.75, y + 1.2, y + 2, rng.pick(PAL.pastel), true); C.gb.box(F, x + Math.cos(a) * 7.8, z + Math.sin(a) * 7.8, 0.16, 0.16, y + 4.4, y + 4.7, k % 2 ? lin('#ffd23f') : lin('#fff3d6')); } C.circ(F, x, z, 7.4, y, y + 0.45); C.circ(F, x, z, 5.9, y, y + 4.5); }
}

/** Parasols, loungers and lifeguard towers on the long city beach. */
export function beachThings(C, t) {
  const O = new Frame(0, 0, 0, 0), S = 11, cols = [lin('#ff5d5d'), lin('#ffd23f'), lin('#2fb7c4'), lin('#ffffff'), lin('#ff8fb1'), lin('#7ed957')];
  for (let gx = Math.ceil(t.x0 / S); gx * S < t.x0 + 256; gx++) for (let gz = Math.ceil(t.z0 / S); gz * S < t.z0 + 256; gz++) {
    const x = gx * S, z = gz * S; if (z < 5050 || z > 5400 || Math.abs(x + 600) > 1620 || Math.abs(x - PIER.x) < 18 || Math.abs(x - JETTIES[0][0]) < 5) continue; const rng = new RNG(gx * 7919 + gz * 104729), y = t.at(x, z); if (y < 0.9 || y > 5.4 || !rng.chance(0.17)) continue; const c = rng.pick(cols), a = rng.range(-0.3, 0.3);
    C.inst('umbrella', O, x, z, y - 0.05, a, 1, c, 0); for (const s of [-1, 1]) if (rng.chance(0.8)) C.inst('lounger', O, x + s * 1.1, z + 0.5, t.at(x + s * 1.1, z + 0.5), a + 0.1 * s, 1, rng.pick(cols), 0);
  }
  for (let x = -2100; x <= 900; x += 250) { const z = 5170; if (x < t.x0 || x >= t.x0 + 256 || z < t.z0 || z >= t.z0 + 256) continue; const y = t.at(x, z); if (y < 0.5 || y > 6) continue; const F = new Frame(x, z, 0, y), c = cols[(x / 250 | 0) & 1 ? 0 : 2]; for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) C.pb.beam(F, a * 1.25, -0.5, b * 1.25, a, 2.4, b, 0.09, COL.white); C.pb.box(F, 0, 0, 1.9, 1.9, 2.3, 2.45, COL.wood, true); C.pb.box(F, 0, -0.3, 1.3, 1.2, 2.45, 4.6, c); C.pb.box(F, 0, 0.92, 0.9, 0.03, 3.2, 4.2, COL.black); C.pb.box(F, 0, 0, 1.8, 1.8, 4.6, 4.8, COL.white, true); C.pb.beam(F, 0, 0, 3.6, 0, 2.4, 1.9, 0.3, COL.wood); C.box(F, 0, 0, 1.4, 1.4, 0, 4.8); }
}
export { clamp };
