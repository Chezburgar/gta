// The building library. Each function draws one building into the buffers of a
// context C, facing +z of its frame F, and registers simple box colliders.
// The same functions run with inert buffers at start-up to build the skyline.
import { RNG, clamp, lerp } from '../core/util.js';
import { signUV, adUV, signsOf, SIGNS, AD_COUNT, FACADES } from '../render/textures.js';

/** '#rrggbb' to linear RGB */
export const lin = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => Math.pow(v / 255, 2.2); return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
const L = (...a) => a.map(lin);
export const PAL = {
  brick: L('#b5563e', '#9c4634', '#c4785a', '#8a5a48', '#d3a37e', '#7d4338', '#c9b49a'),
  pastel: L('#f7b7a8', '#ffd9a0', '#a8dcd1', '#f6e7c4', '#f2a0ae', '#b7d3ee', '#fbe49a', '#e9c6e2', '#ffffff'),
  stucco: L('#efe2c8', '#e6cfa9', '#f3ede0', '#d9b48c', '#e8d5c4', '#cfd8d0', '#dcc6a0'),
  office: L('#d9d6cf', '#c4c0b6', '#e6e1d5', '#aeb3b5', '#cbbba4', '#9fa3a3', '#e8e8e6'),
  glass: L('#a9cbe0', '#8fb5c9', '#b9d9d3', '#c9d2dc', '#7f9fb8', '#d9c9a4', '#93c4b7', '#e0e6ea'),
  siding: L('#f4efe2', '#cfdfe6', '#d9e2c9', '#f0d9a8', '#c96f5a', '#8fb0b8', '#f6f6f2', '#b8c4a6', '#e3b7a4'),
  metal: L('#b9c0c2', '#8c9a9e', '#c9b48c', '#a85c42', '#6f8a93', '#d7d3c6', '#7c8f6a'),
  roof: L('#6c6460', '#7b4a3c', '#54585c', '#8a7a68', '#4a4f55', '#93877a'),
  wood: L('#a9794e', '#8a5f3c', '#c29a6b', '#6e4a30'),
  neon: L('#ff3d81', '#26e0ff', '#ffb02e', '#8dff5a', '#ff5a36', '#b06bff', '#3dffc0'),
  awning: L('#c8402f', '#1f7a78', '#e0a030', '#2f5d9a', '#3f8f4a', '#f0ece2', '#7a2f52'),
};
const C_ = { white: lin('#f2f0ea'), dark: lin('#33363a'), steel: lin('#8c9296'), conc: lin('#b3b0a8'), black: lin('#1b1c1f'), red: lin('#c8322a'), rust: lin('#9a5a3a'), trim: lin('#e9e4d8'), wood: lin('#9b6f47'), pool: lin('#39c3d6'), yellow: lin('#f0b52a'), hedge: lin('#4d7a35') };
export { C_ as COL };

// ---------------------------------------------------------------- shared bits
function roofBits(C, F, cx, cz, a, b, y, rng, n) {
  C.pb.box(F, cx, cz + b - 0.15, a, 0.15, y, y + 0.7, C_.conc); C.pb.box(F, cx, cz - b + 0.15, a, 0.15, y, y + 0.7, C_.conc);
  C.pb.box(F, cx + a - 0.15, cz, 0.15, b, y, y + 0.7, C_.conc); C.pb.box(F, cx - a + 0.15, cz, 0.15, b, y, y + 0.7, C_.conc);
  if (a < 3 || b < 3) return;
  for (let i = 0; i < n; i++) {
    const x = cx + rng.range(-0.7, 0.7) * a, z = cz + rng.range(-0.7, 0.7) * b, t = rng.next();
    if (t < 0.5) { const s = rng.range(0.7, 1.3); C.pb.box(F, x, z, s, s * 0.8, y, y + rng.range(0.9, 1.6), C_.steel); }
    else if (t < 0.7) { C.pb.box(F, x, z, 1.5, 1.9, y, y + 2.6, C_.conc); }
    else if (t < 0.85) C.pb.cyl(F, x, z, 0.35, 0.35, y, y + 1.6, 7, C_.steel);
    else C.pb.beam(F, x, y, z, x, y + rng.range(3, 6), z, 0.05, C_.dark);
  }
}
function waterTank(C, F, x, z, y) {
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) C.pb.beam(F, x + a * 1.1, y, z + b * 1.1, x + a * 0.9, y + 2.6, z + b * 0.9, 0.09, C_.dark);
  C.pb.cyl(F, x, z, 1.5, 1.5, y + 2.5, y + 5.2, 10, C_.wood); C.pb.cyl(F, x, z, 1.7, 0.05, y + 5.2, y + 6.4, 10, C_.dark, false);
}
function fireEscape(C, F, x, z, y0, floors, fh) {
  for (let i = 1; i < floors; i++) {
    const y = y0 + i * fh; C.pb.box(F, x, z + 0.55, 1.7, 0.55, y - 0.06, y, C_.dark, true);
    C.pb.beam(F, x - 1.7, y + 0.9, z + 1.08, x + 1.7, y + 0.9, z + 1.08, 0.03, C_.dark); for (const k of [-1.7, 0, 1.7]) C.pb.beam(F, x + k, y, z + 1.08, x + k, y + 0.9, z + 1.08, 0.03, C_.dark);
    if (i < floors - 1) C.pb.beam(F, x + (i % 2 ? -1.3 : 1.3), y, z + 0.75, x + (i % 2 ? 1.3 : -1.3), y + fh, z + 0.75, 0.07, C_.dark);
  }
}
/** Street-level shop unit: glass front, awning, lit sign. */
export function shopFront(C, F, x0, x1, z, h, rng, sign, tint) {
  const w = x1 - x0, cx = (x0 + x1) / 2, idx = sign ?? rng.pick([...signsOf('shop'), ...signsOf('food'), ...signsOf('bar')]);
  C.fb.wall(F, x0, z, x1, z, 0, h, sign === undefined && rng.chance(0.18) ? 'shopB' : 'shopA', tint, rng.next());
  const sw = Math.min(w * 0.82, 9);
  C.pb.box(F, cx, z + 0.12, sw / 2 + 0.1, 0.12, h - 0.95 - 0.1, h + 0.75, C_.dark);
  C.sb.put(F, cx, h - 0.15 + 0.0, z + 0.26, sw, sw / 5.2, signUV(idx));
  if (rng.chance(0.62)) {
    const c = rng.pick(PAL.awning), aw = w / 2 - 0.5, y = h - 1.05;
    C.pb.quad(F, [cx - aw, y - 0.75, z + 1.5, cx + aw, y - 0.75, z + 1.5, cx + aw, y, z + 0.1, cx - aw, y, z + 0.1], c);
    C.pb.quad(F, [cx + aw, y - 0.75, z + 1.5, cx - aw, y - 0.75, z + 1.5, cx - aw, y, z + 0.1, cx + aw, y, z + 0.1], c.map((v) => v * 0.55));
    C.pb.quad(F, [cx - aw, y - 1.0, z + 1.5, cx + aw, y - 1.0, z + 1.5, cx + aw, y - 0.75, z + 1.5, cx - aw, y - 0.75, z + 1.5], c.map((v) => v * 0.85));
  }
  if (rng.chance(0.25)) { // blade sign
    const bx = x0 + 0.5, k = rng.pick(PAL.neon); C.gb.box(F, bx, z + 0.75, 0.06, 0.5, h + 0.9, h + 2.9, k); C.pb.box(F, bx, z + 0.75, 0.04, 0.58, h + 0.82, h + 2.98, C_.black);
  }
}
const WIN_UV = [[0.11, 0.41], [0.285, 0.777]];
/** Framed window pasted on a plain wall. side: 's','n','e','w'. p is the coordinate along the wall. */
export function win(C, F, cx, cz, a, b, side, p, y, w, h, seed = 0.5) {
  const o = 0.045; let q;
  if (side === 's') q = [cx + p - w / 2, cz + b + o, cx + p + w / 2, cz + b + o]; else if (side === 'n') q = [cx + p + w / 2, cz - b - o, cx + p - w / 2, cz - b - o];
  else if (side === 'e') q = [cx + a + o, cz + p + w / 2, cx + a + o, cz + p - w / 2]; else q = [cx - a - o, cz + p - w / 2, cx - a - o, cz + p + w / 2];
  winQuad(C, F, q, y, h, 'sidingWin', WIN_UV, seed);
}
function winQuad(C, F, q, y, h, name, uv, seed) {
  const X0 = F.X(q[0], q[1]), Z0 = F.Z(q[0], q[1]), X1 = F.X(q[2], q[3]), Z1 = F.Z(q[2], q[3]), l = Math.hypot(X1 - X0, Z1 - Z0), [u, v] = uv;
  C.fb.quad([X0, F.y + y, Z0, X1, F.y + y, Z1, X1, F.y + y + h, Z1, X0, F.y + y + h, Z0], -(Z1 - Z0) / l, 0, (X1 - X0) / l, [u[0], v[0], u[1], v[0], u[1], v[1], u[0], v[1]], Object.keys(FACADES).indexOf(name), [1, 1, 1], seed, F.y);
}
export function doorAt(C, F, x, z, tint, w = 1.1, h = 2.2, name = 'door', y = 0) { winQuad(C, F, [x - w / 2, z + 0.05, x + w / 2, z + 0.05], y, h, name, [[0, 1], [0, 1]], 0.3); }

// ---------------------------------------------------------------- downtown
const SHAFTS = ['glassGrid', 'glassBand', 'glassFin', 'office', 'glassGrid', 'ribbon', 'deco'];
export function tower(C, F, s) {
  const rng = new RNG(s.seed), glass = rng.chance(0.68), name = s.facade || (glass ? rng.pick(['glassGrid', 'glassBand', 'glassFin']) : rng.pick(['office', 'deco', 'ribbon', 'panel']));
  const tint = s.tint || (name.startsWith('glass') ? rng.pick(PAL.glass) : rng.pick(PAL.office)), a = s.w / 2, b = s.d / 2, seed = rng.next(), H = s.h, shape = s.shape ?? rng.int(5);
  const lob = 6, base = rng.pick(PAL.office);
  C.fb.walls(F, 0, 0, a, b, 0, lob, 'lobby', base, seed); C.pb.box(F, 0, 0, a + 0.35, b + 0.35, lob, lob + 0.5, C_.trim);
  C.box(F, 0, 0, a, b, 0, lob + 0.5);
  C.pb.box(F, 0, b + 1.6, 3.4, 1.8, 3.5, 3.8, C_.dark, true); // entrance canopy
  C.gb.box(F, 0, b + 3.42, 3.4, 0.03, 3.55, 3.75, lin('#ffd9a0'));
  let y = lob + 0.5, x = 0, z = 0, ha = a, hb = b;
  const tiers = shape === 0 ? [[1, 1]] : shape === 1 ? [[1, 0.55], [0.82, 0.83], [0.62, 1]] : shape === 2 ? [[1, 0.24], [0.8, 1]] : shape === 3 ? [[1, 0.7], [0.88, 1]] : [[1, 1]];
  for (const [k, top] of tiers) {
    ha = a * k; hb = b * k; const y1 = Math.max(y + 7, H * top);
    if (shape === 4 && ha > 9) { // chamfered plan
      const c = Math.min(ha, hb) * 0.34, P = [[ha - c, hb], [ha, hb - c], [ha, -hb + c], [ha - c, -hb], [-ha + c, -hb], [-ha, -hb + c], [-ha, hb - c], [-ha + c, hb]];
      for (let i = 0; i < 8; i++) { const p = P[i], q = P[(i + 1) % 8]; C.fb.wall(F, p[0], p[1], q[0], q[1], y, y1, name, tint, seed + i * 0.09); }
      C.fb.slope(F, [-ha + c, y1, hb, ha - c, y1, hb, ha, y1, hb - c, -ha, y1, hb - c], 'roofGravel', C_.conc); C.fb.flat(F, 0, 0, ha, hb - c, y1, 'roofGravel', C_.conc); C.fb.slope(F, [ha - c, y1, -hb, -ha + c, y1, -hb, -ha, y1, -hb + c, ha, y1, -hb + c], 'roofGravel', C_.conc);
    } else { C.fb.walls(F, x, z, ha, hb, y, y1, name, tint, seed); C.fb.flat(F, x, z, ha, hb, y1, 'roofGravel', C_.conc); roofBits(C, F, x, z, ha, hb, y1, rng, 2); }
    C.box(F, x, z, ha, hb, y, y1); C.far(F, x, z, ha, hb, y === lob + 0.5 ? 0 : y, y1, name, tint, seed);
    if (name === 'deco' || name === 'office') for (const sx of [-1, 1]) for (const sz of [-1, 1]) C.pb.box(F, x + sx * ha, z + sz * hb, 0.45, 0.45, y, y1 + 0.8, tint);
    y = y1;
  }
  // crown
  const cr = s.crown ?? rng.int(6), ca = ha * 0.55, cb = hb * 0.55;
  if (cr < 3) { C.fb.walls(F, 0, 0, ca, cb, y, y + 5, 'panel', C_.conc, seed); C.fb.flat(F, 0, 0, ca, cb, y + 5, 'roofGravel', C_.conc); C.far(F, 0, 0, ca, cb, y, y + 5, 'panel', C_.conc, seed); C.box(F, 0, 0, ca, cb, y, y + 5); }
  if (cr === 0) { C.pb.cyl(F, 0, 0, 0.9, 0.1, y + 5, y + 5 + H * 0.16, 6, C_.steel); C.gb.box(F, 0, 0, 0.35, 0.35, y + 5 + H * 0.16, y + 5.7 + H * 0.16, lin('#ff2a1a')); }
  if (cr === 1) for (const k of [-1, 1]) C.pb.beam(F, k * ca * 0.6, y + 5, 0, k * ca * 0.6, y + 15, 0, 0.14, C_.steel);
  if (cr === 3) { const k = rng.pick(PAL.neon), e = 0.22; for (const [p, q, r, t] of [[0, hb, ha, e], [0, -hb, ha, e], [ha, 0, e, hb], [-ha, 0, e, hb]]) C.gb.box(F, p, q, r + 0.1, t + 0.1, y - 1.1, y - 0.5, k); }
  if (cr === 4 && ha > 8) { C.pb.cyl(F, 0, 0, Math.min(ha, hb) * 0.72, Math.min(ha, hb) * 0.72, y, y + 0.8, 18, C_.dark); C.gr.disc(F.X(0, 0), F.y + y + 0.84, F.Z(0, 0), Math.min(ha, hb) * 0.68, 18, 'concrete'); C.pb.box(F, -1.4, 0, 0.3, 2.2, y + 0.8, y + 0.88, C_.white); C.pb.box(F, 1.4, 0, 0.3, 2.2, y + 0.8, y + 0.88, C_.white); C.pb.box(F, 0, 0, 1.4, 0.3, y + 0.8, y + 0.88, C_.white); C.circ(F, 0, 0, Math.min(ha, hb) * 0.72, y, y + 0.85, 'wall'); }
  if (cr === 5) C.fb.hip(F, 0, 0, ha, hb, y, Math.min(ha, hb) * 0.9, 0, 'roofMetal', rng.pick(PAL.glass));
}

export function midrise(C, F, s) {
  const rng = new RNG(s.seed), a = s.w / 2, b = s.d / 2, fh = 3.35, g = s.shop === false ? 0 : 4.4, H = g + s.floors * fh, seed = rng.next();
  const name = s.facade, tint = s.tint, y0 = g || 0.4;
  if (g) {
    const n = Math.max(1, Math.round(s.w / 11)); for (let i = 0; i < n; i++) shopFront(C, F, -a + (i * s.w) / n, -a + ((i + 1) * s.w) / n, b, g, rng, i === 0 ? s.sign : undefined, tint);
    C.fb.wall(F, a, -b, -a, -b, 0, g, 'panel', tint, seed); C.fb.wall(F, -a, -b, -a, b, 0, g, 'stuccoPlain', tint, seed); C.fb.wall(F, a, b, a, -b, 0, g, 'stuccoPlain', tint, seed);
    C.pb.box(F, 0, 0, a + 0.18, b + 0.18, g + 0.02 + 0.6, g + 0.95, C_.trim);
  } else { C.pb.box(F, 0, 0, a + 0.12, b + 0.12, 0, 0.45, C_.conc); doorAt(C, F, 0, b + 0.08, tint, 2, 2.5, 'door', 0.35); C.pb.box(F, 0, b + 0.7, 1.4, 0.6, 0, 0.35, C_.conc); C.pb.box(F, 0, b + 0.7, 1.7, 0.75, 3, 3.2, rng.pick(PAL.awning), true); }
  C.fb.walls(F, 0, 0, a, b, y0, H, name, tint, seed); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc);
  C.pb.box(F, 0, b + 0.2, a + 0.3, 0.3, H - 0.35, H + 0.15, C_.trim); roofBits(C, F, 0, 0, a, b, H, rng, 3);
  if (s.tank ?? rng.chance(0.3)) waterTank(C, F, rng.range(-0.5, 0.5) * a, rng.range(-0.5, 0.3) * b, H);
  if (s.escape) fireEscape(C, F, rng.range(-0.4, 0.4) * a, b, g, s.floors, fh);
  if (s.neon) { const k = rng.pick(PAL.neon); C.gb.box(F, 0, b + 0.35, a * 0.9, 0.05, H - 0.9, H - 0.75, k); for (const q of [-1, 1]) C.gb.box(F, q * a * 0.96, b + 0.22, 0.06, 0.06, g + 1, H - 1, k); if (rng.chance(0.5) && s.sign !== undefined) { C.pb.box(F, 0, b * 0.4, a * 0.75, 0.15, H + 0.9, H + 1.1 + a * 0.3, C_.black); C.sb.put(F, 0, H + 1 + a * 0.16, b * 0.4 + 0.2, a * 1.46, a * 0.29, signUV(s.sign)); C.sb.put(F, 0, H + 1 + a * 0.16, b * 0.4 - 0.2, a * 1.46, a * 0.29, signUV(s.sign), true); } }
  if (s.board && rng.chance(0.5)) billboard(C, F.child(0, 0, 0, H), Math.min(a * 1.5, 11), rng.int(AD_COUNT), 1.4);
  C.box(F, 0, 0, a, b, 0, H); C.far(F, 0, 0, a, b, 0, H, name, tint, seed);
}

/** Hotel or apartment slab with a coloured vertical fin. */
export function hotel(C, F, s) {
  const rng = new RNG(s.seed), a = s.w / 2, b = s.d / 2, g = 5, H = g + s.floors * 3.3, seed = rng.next(), c = s.tint;
  C.fb.walls(F, 0, 0, a, b, 0, g, 'lobby', c, seed); C.fb.walls(F, 0, 0, a, b, g, H, s.facade || 'hotel', c, seed); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); roofBits(C, F, 0, 0, a, b, H, rng, 3);
  C.pb.box(F, 0, b + 2.4, a * 0.5, 2.5, 4, 4.4, C_.white, true); for (const k of [-1, 1]) C.pb.cyl(F, k * a * 0.44, b + 4.4, 0.18, 0.18, 0, 4, 8, C_.white, false);
  const fin = rng.pick(PAL.neon); C.pb.box(F, a * 0.62, b + 0.6, 0.35, 1.1, g, H + 5, C_.white); C.gb.box(F, a * 0.62, b + 1.75, 0.12, 0.06, g + 1, H + 4.6, fin); C.gb.box(F, 0, b + 4.93, a * 0.5, 0.04, 4.1, 4.3, fin);
  C.sb.put(F, -a * 0.12, H - 1.2, b + 0.3, Math.min(a * 1.1, 14), Math.min(a * 1.1, 14) / 4.6, signUV(s.sign ?? rng.pick(signsOf('hotel'))));
  C.box(F, 0, 0, a, b, 0, H); C.far(F, 0, 0, a, b, 0, H, s.facade || 'hotel', c, seed);
}

export function parkingDeck(C, F, s) {
  const a = s.w / 2, b = s.d / 2, n = s.floors;
  for (let i = 1; i <= n; i++) { C.pb.box(F, 0, 0, a, b, i * 3 - 0.35, i * 3, C_.conc, true); for (const [x, z, p, q] of [[0, b, a, 0.12], [0, -b, a, 0.12], [a, 0, 0.12, b], [-a, 0, 0.12, b]]) C.pb.box(F, x, z, p, q, i * 3, i * 3 + 0.95, C_.conc); }
  for (let x = -a + 1; x <= a; x += (s.w - 2) / 4) for (const z of [-b + 0.6, 0, b - 0.6]) C.pb.box(F, x, z, 0.35, 0.35, 0, n * 3, C_.conc);
  C.pb.box(F, a - 2.5, -b + 3, 2.4, 2.9, 0, n * 3 + 3, C_.white); C.box(F, 0, 0, a, b, 0, n * 3); C.far(F, 0, 0, a, b, 0, n * 3, 'ribbon', C_.conc, 0.2);
}

// ---------------------------------------------------------------- houses
export function house(C, F, s) {
  const rng = new RNG(s.seed), w = s.w || rng.range(9, 12.5), d = s.d || rng.range(8, 10), fl = s.floors || (rng.chance(0.45) ? 2 : 1), a = w / 2, b = d / 2, fh = 2.95, H = fl * fh + 0.4;
  const mat = s.mat || rng.weighted([['siding', 5], ['brickPlain', 2.4], ['stuccoPlain', 3]]), tint = s.tint || rng.pick(mat === 'siding' ? PAL.siding : mat === 'brickPlain' ? PAL.brick : PAL.stucco);
  const rl = s.roof || (mat === 'stuccoPlain' && rng.chance(0.7) ? 'roofTile' : 'roofShingle'), rt = rl === 'roofTile' ? [0.8, 0.8, 0.8] : rng.pick(PAL.roof), seed = rng.next(), rh = s.rh || rng.range(1.9, 2.9);
  C.pb.box(F, 0, 0, a + 0.1, b + 0.1, -1.2, 0.4, C_.conc);
  C.fb.walls(F, 0, 0, a, b, 0.4, H, mat, tint, seed);
  const hipR = rng.chance(0.4); if (hipR) C.fb.hip(F, 0, 0, a, b, H, rh, 0.55, rl, rt); else C.fb.gable(F, 0, 0, a, b, H, rh, 0.55, 'x', rl, rt, mat, tint);
  for (let f = 0; f < fl; f++) { const y = 0.4 + f * fh + 0.75; for (const p of [-0.55, 0.55]) if (!(f === 0 && s.garage !== 0 && false)) win(C, F, 0, 0, a, b, 's', p * a, y, 1.7, 1.55, rng.next()); if (f) win(C, F, 0, 0, a, b, 's', 0, y, 1.2, 1.4, rng.next()); for (const p of [-0.45, 0.45]) { win(C, F, 0, 0, a, b, 'n', p * a, y, 1.6, 1.5, rng.next()); win(C, F, 0, 0, a, b, 'w', p * b, y, 1.3, 1.5, rng.next()); win(C, F, 0, 0, a, b, 'e', p * b, y, 1.3, 1.5, rng.next()); } }
  doorAt(C, F, 0, b, tint, 1.1, 2.2, 'door', 0.4);
  C.pb.box(F, 0, b + 1, 1.9, 1, -0.6, 0.38, C_.conc); C.pb.box(F, 0, b + 2.2, 1.2, 0.25, -0.6, 0.18, C_.conc); // porch
  if (rng.chance(0.6)) { for (const k of [-1, 1]) C.pb.box(F, k * 1.7, b + 1.8, 0.09, 0.09, 0.38, 2.9, C_.white); C.pb.box(F, 0, b + 1, 2.1, 1.1, 2.85, 3.05, rt, true); }
  if (rng.chance(0.5)) C.pb.box(F, a * 0.55, -b * 0.35, 0.45, 0.45, H - 0.5, H + rh + 0.8, PAL.brick[1]);
  C.box(F, 0, 0, a, b, 0, H + rh * 0.45); C.far(F, 0, 0, a, b, 0, H + rh * 0.5, mat, tint, seed);
  if (s.garage !== 0) { // attached garage
    const g = s.garage || (rng.chance(0.5) ? 1 : -1), gw = 2.4, gx = g * (a + gw), gb = b * 0.72, gz = b - gb - 0.6;
    C.pb.box(F, gx, gz, gw, gb, -1.2, 0.05, C_.conc); C.fb.walls(F, gx, gz, gw, gb, 0.05, 2.75, mat, tint, seed, g > 0 ? 'w' : 'e'); C.fb.gable(F, gx, gz, gw, gb, 2.75, 1.1, 0.3, 'z', rl, rt, mat, tint);
    doorAt(C, F, gx, gz + gb, tint, 3.6, 2.3, 'garage', 0.05); C.box(F, gx, gz, gw, gb, 0, 3.3);
  }
}

export function villa(C, F, s) {
  const rng = new RNG(s.seed), wh = rng.pick(L('#f7f4ee', '#efe8da', '#e6e3df')), dk = rng.pick(PAL.wood), seed = rng.next();
  const m = rng.sign(), box = (x, z, a, b, y0, y1, glassS) => {
    C.fb.walls(F, x, z, a, b, y0, y1, 'stuccoPlain', wh, seed, glassS ? 's' : ''); if (glassS) C.fb.wall(F, x - a, z + b, x + a, z + b, y0, y1, 'lobby', wh, seed);
    C.pb.box(F, x, z + 0.4, a + 0.7, b + 0.9, y1, y1 + 0.35, wh, true); C.box(F, x, z, a, b, y0, y1 + 0.35); C.far(F, x, z, a, b, y0, y1, 'stuccoPlain', wh, seed);
  };
  C.pb.box(F, 0, 0, 15, 12, -2, 0.15, C_.conc); box(m * 3, -3, 10, 5.5, 0.15, 3.6, true); box(m * -6, 1, 4.5, 7, 0.15, 3.2, false); box(m * 5, -3, 6, 4.6, 3.95, 7.1, true);
  C.pb.box(F, m * -6, 8.05, 4.2, 0.06, 0.15, 3.1, dk); doorAt(C, F, m * -6 + 1.6, 8.12, wh, 1.4, 2.5, 'door', 0.15);
  C.pb.box(F, m * 4, 7.6, 5, 2.6, 0, 0.22, C_.white); C.gb.box(F, m * 4, 7.6, 4.7, 2.3, 0.2, 0.24, [0.06, 0.5, 0.62]); // pool
  C.gb.box(F, m * 3, 2.98, 9, 0.03, 3.42, 3.5, lin('#ffd9a0'));
}

export function cabin(C, F, s) { house(C, F, { ...s, w: 8.4, d: 7, floors: 1, mat: 'wood', tint: new RNG(s.seed).pick(PAL.wood).map((v) => v * 2.1), roof: 'roofMetal', rh: s.rh || 3.1, garage: 0 }); }
export function trailer(C, F, s) {
  const rng = new RNG(s.seed), t = rng.pick(PAL.siding), a = 5.6, b = 1.7;
  C.pb.box(F, 0, 0, a - 0.3, b - 0.3, -0.8, 0.6, C_.dark); C.fb.walls(F, 0, 0, a, b, 0.6, 3.2, 'siding', t, rng.next()); C.fb.gable(F, 0, 0, a, b, 3.2, 0.5, 0.15, 'x', 'roofMetal', C_.white, 'siding', t);
  for (const p of [-0.7, 0.62]) win(C, F, 0, 0, a, b, 's', p * a, 1.4, 1.4, 1.1, rng.next()); doorAt(C, F, 0, b, t, 1, 2.1, 'door', 0.65); C.pb.box(F, 0, b + 0.7, 0.9, 0.7, -0.4, 0.6, C_.wood);
  C.pb.quad(F, [-a, 2.8, b + 2.4, -0.9, 2.8, b + 2.4, -0.9, 3.15, b, -a, 3.15, b], rng.pick(PAL.awning)); C.box(F, 0, 0, a, b, 0, 3.4);
}

// ---------------------------------------------------------------- industrial
export function warehouse(C, F, s) {
  const rng = new RNG(s.seed), a = s.w / 2, b = s.d / 2, H = s.h || rng.range(7, 11), t = s.tint || rng.pick(PAL.metal), seed = rng.next(), wl = rng.pick(['warehouse', 'metal', 'brick']);
  const nm = wl === 'brick' ? 'brickPlain' : wl, tt = wl === 'brick' ? rng.pick(PAL.brick) : t;
  C.fb.walls(F, 0, 0, a, b, 0, H, nm, tt, seed); C.fb.gable(F, 0, 0, a, b, H, Math.min(3.4, a * 0.16), 0.3, 'z', 'roofMetal', C_.white.map((v) => v * 0.62), nm, tt);
  const n = Math.max(1, Math.floor(s.w / 9)); for (let i = 0; i < n; i++) { const x = -a + (i + 0.5) * (s.w / n); C.pb.box(F, x, b + 0.35, 2.3, 0.35, 0, 1.05, C_.conc); doorAt(C, F, x, b + 0.02, t, 4, 3.6, 'garage', 1.05); C.pb.box(F, x, b + 0.8, 2.3, 0.9, 4.8, 5, C_.dark, true); C.gb.box(F, x, b + 0.25, 0.3, 0.12, 5.15, 5.3, lin('#ffcf8a')); }
  for (let i = 0; i < 3; i++) C.pb.cyl(F, rng.range(-0.7, 0.7) * a, rng.range(-0.7, 0.7) * b, 0.6, 0.6, H, H + 3.4, 8, C_.steel);
  C.box(F, 0, 0, a, b, 0, H + 1); C.far(F, 0, 0, a, b, 0, H + 1, nm, tt, seed);
}
export function factory(C, F, s) {
  const rng = new RNG(s.seed), a = s.w / 2, b = s.d / 2, H = rng.range(10, 15), t = rng.pick(PAL.brick), seed = rng.next();
  C.fb.walls(F, 0, 0, a, b, 0, H, 'brickArch', t, seed); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc);
  const n = Math.max(2, Math.round(s.d / 9)); for (let i = 0; i < n; i++) { const z0 = -b + (i * s.d) / n, dz = s.d / n; C.fb.slope(F, [-a, H, z0 + dz, a, H, z0 + dz, a, H + 3.6, z0 + 0.3, -a, H + 3.6, z0 + 0.3], 'roofMetal', C_.steel); C.fb.wall(F, a, z0 + 0.3, -a, z0 + 0.3, H, H + 3.6, 'glassGrid', C_.steel, seed); }
  for (let i = 0; i < 2; i++) { const x = (i - 0.5) * a * 0.9, h = H + rng.range(16, 28); C.pb.cyl(F, x, -b - 3, 1.9, 1.35, 0, h, 12, i ? C_.conc : PAL.brick[1]); C.pb.cyl(F, x, -b - 3, 1.45, 1.45, h - 2.5, h - 1.2, 12, C_.red, false); C.circ(F, x, -b - 3, 1.9, 0, h); C.gb.box(F, x + 1.4, -b - 3, 0.2, 0.2, h - 0.6, h - 0.2, lin('#ff2a1a')); C.smoke?.(F, x, -b - 3, h); }
  C.box(F, 0, 0, a, b, 0, H + 1.6); C.far(F, 0, 0, a, b, 0, H + 2, 'brickArch', t, seed);
}
export function tank(C, F, x, z, r, h, col) { C.pb.cyl(F, x, z, r, r, 0, h, 18, col); C.pb.cyl(F, x, z, r, r * 0.2, h, h + r * 0.18, 18, col); C.pb.cyl(F, x, z, r + 0.08, r + 0.08, h * 0.5, h * 0.5 + 0.3, 18, C_.steel, false); C.pb.beam(F, x + r + 0.2, 0, z, x + r + 0.2, h, z, 0.12, C_.dark); C.circ(F, x, z, r, 0, h); }
export function silo(C, F, x, z, r, h) { C.pb.cyl(F, x, z, r, r, 0, h, 14, C_.steel); C.pb.cyl(F, x, z, r + 0.05, 0.3, h, h + r * 0.8, 14, C_.white); C.circ(F, x, z, r, 0, h); }
export function crane(C, F, s = {}) { // ship-to-shore gantry
  const c = s.col || lin('#d8682a'), H = 30; for (const x of [-9, 9]) for (const z of [-7, 7]) { C.pb.beam(F, x, 0, z, x, H, z, 0.55, c); C.circ(F, x, z, 1, 0, 8); }
  for (const x of [-9, 9]) { C.pb.beam(F, x, 9, -7, x, 9, 7, 0.4, c); C.pb.beam(F, x, H, -7, x, H, 7, 0.4, c); C.pb.beam(F, x, 9, -7, x, H, 7, 0.3, c); }
  for (const x of [-3, 3]) { C.pb.beam(F, x, H + 1, -20, x, H + 1, 46, 0.6, c); } for (let z = -20; z <= 46; z += 6) C.pb.beam(F, -3, H + 1, z, 3, H + 1, z, 0.25, c);
  C.pb.beam(F, -9, H, 0, 9, H, 0, 0.5, c); C.pb.beam(F, 0, H, -5, 0, H + 15, -2, 0.55, c); C.pb.beam(F, 0, H + 15, -2, 0, H + 1.5, 40, 0.16, C_.dark); C.pb.beam(F, 0, H + 15, -2, 0, H + 1.5, -19, 0.16, C_.dark); C.pb.box(F, 0, -16, 3.4, 4, H - 3, H + 1, C_.white); C.pb.box(F, 3.5, 14, 1.3, 1.6, H - 3, H - 0.4, C_.white);
  C.gb.box(F, 0, -2, 0.3, 0.3, H + 15, H + 15.6, lin('#ff2a1a')); C.far(F, 0, 13, 3, 33, H, H + 2, 'metal', c, 0.3);
}
export function hangar(C, F, s) {
  const a = s.w / 2, b = s.d / 2, n = 10, R = a, hk = 0.62, t = s.tint || C_.steel;
  for (let i = 0; i < n; i++) { const p = (i / n) * Math.PI, q = ((i + 1) / n) * Math.PI, x0 = Math.cos(p) * R, y0 = Math.sin(p) * R * hk + 2, x1 = Math.cos(q) * R, y1 = Math.sin(q) * R * hk + 2; C.fb.slope(F, [x0, y0, b, x0, y0, -b, x1, y1, -b, x1, y1, b], 'roofMetal', t); }
  C.fb.wall(F, -a, -b, -a, b, 0, 2, 'metal', t); C.fb.wall(F, a, b, a, -b, 0, 2, 'metal', t); C.fb.wall(F, a, -b, -a, -b, 0, 2 + R * hk * 0.7, 'metal', t);
  C.pb.box(F, 0, b - 0.3, a * 0.92, 0.15, 0, 2 + R * hk * 0.72, C_.dark); for (let i = -3; i < 3; i++) C.pb.box(F, (i + 0.5) * a * 0.29, b, a * 0.14, 0.08, 0.1, 1.6 + R * hk * 0.68, t); C.pb.box(F, 0, b - 0.1, a * 0.94, 0.3, 1.9 + R * hk * 0.7, 2.6 + R * hk * 0.7, C_.yellow);
  C.box(F, 0, 0, a, b, 0, 2 + R * hk * 0.8); C.far(F, 0, 0, a, b, 0, 2 + R * hk * 0.75, 'metal', t, 0.4);
}

// ---------------------------------------------------------------- shops with a purpose
export function specialShop(C, F, kind, seed) {
  const rng = new RNG(seed), sign = signsOf(kind)[0] ?? 0, big = { hospital: [34, 20], police: [26, 17], bank: [20, 17], cars: [26, 14], club: [22, 18], mods: [20, 14] }[kind] || [15, 13], a = big[0] / 2, b = big[1] / 2;
  const put = (w, y, z = b + 0.3) => { C.pb.box(F, 0, z - 0.12, w / 2 + 0.15, 0.12, y - w / 8.6, y + w / 8.6, C_.black); C.sb.put(F, 0, y, z + 0.03, w, w / 4.4, signUV(sign)); };
  let H = 5.6;
  if (kind === 'guns') {
    const t = lin('#8f8a80'); C.fb.walls(F, 0, 0, a, b, 0, H, 'brickPlain', t, 0.3, 's'); C.fb.wall(F, -a, b, a, b, 0, 4.4, 'shopA', t, 0.4); C.fb.wall(F, -a, b, a, b, 4.4, H, 'brickPlain', t); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); roofBits(C, F, 0, 0, a, b, H, rng, 2); put(12, 5.7);
    for (let i = -3; i <= 3; i++) C.pb.beam(F, i * 1.9, 0.6, b + 0.12, i * 1.9, 3.9, b + 0.12, 0.035, C_.dark);
    C.pb.box(F, 0, -1, 1.4, 1.4, H, H + 0.6, C_.dark); C.pb.cyl(F, 0, -1, 1.1, 1.1, H + 0.6, H + 5.2, 14, lin('#d9a441')); C.pb.cyl(F, 0, -1, 1.0, 0.15, H + 5.2, H + 7.6, 14, lin('#b5633a')); // roof-top cartridge
  } else if (kind === 'clothes') {
    const t = lin('#f3b8c0'); C.fb.walls(F, 0, 0, a, b, 0, H, 'stuccoPlain', t, 0.3, 's'); C.fb.wall(F, -a, b, a, b, 0, 4.4, 'lobby', t, 0.4); C.fb.wall(F, -a, b, a, b, 4.4, H, 'stuccoPlain', t); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); put(12, 5.8); C.gb.box(F, 0, b + 0.1, a, 0.06, 4.3, 4.42, lin('#ff4f8b')); C.gb.box(F, 0, b + 0.1, a, 0.06, H - 0.12, H, lin('#ff4f8b'));
  } else if (kind === 'mods') {
    const t = lin('#4c5257'); C.fb.walls(F, 0, 0, a, b, 0, H, 'metal', t, 0.3); C.fb.flat(F, 0, 0, a, b, H, 'roofMetal', C_.steel); put(12, 5.9); for (const x of [-5.4, 0.6]) { C.pb.box(F, x, b + 0.03, 2.5, 0.04, 0, 3.7, C_.black); C.gb.box(F, x, b + 0.09, 2.6, 0.04, 3.7, 3.85, lin('#ff7a1a')); C.pb.box(F, x, b + 0.08, 2.5, 0.04, 2.7, 3.7, C_.steel); }
    for (let i = 0; i < 5; i++) C.pb.cyl(F, 7.6 + (i % 2) * 1, b + 1 + (i >> 1) * 0.9, 0.42, 0.42, 0, 0.9 + (i % 3) * 0.3, 10, C_.black); doorAt(C, F, 6, b, t);
  } else if (kind === 'cars') {
    const t = C_.white; H = 6.4; C.fb.walls(F, 0, 0, a, b, 0, H, 'lobby', t, 0.35); C.pb.box(F, 0, 0.6, a + 1.4, b + 2, H, H + 0.5, C_.white, true); C.fb.flat(F, 0, 0, a, b, H + 0.52, 'roofGravel', C_.conc); put(15, H + 1.9, b); C.gb.box(F, 0, b + 2.62, a + 1.3, 0.04, H + 0.1, H + 0.35, lin('#ffe2b8')); for (const k of [-1, 1]) C.pb.cyl(F, k * a, b + 1.9, 0.2, 0.2, 0, H, 8, C_.white, false);
  } else if (kind === 'store' || kind === 'gas') {
    const t = lin('#e9efe2'); H = 4.8; C.fb.walls(F, 0, 0, a, b, 0, H, 'stuccoPlain', t, 0.3, 's'); C.fb.wall(F, -a, b, a, b, 0, 4.2, 'shopA', t, 0.4); C.fb.wall(F, -a, b, a, b, 4.2, H, 'stuccoPlain', t); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); roofBits(C, F, 0, 0, a, b, H, rng, 2); put(12, 4.9); const k = kind === 'gas' ? lin('#ff3a26') : lin('#9dff3a'); C.gb.box(F, 0, b + 0.12, a + 0.02, 0.05, 3.55, 3.72, k);
  } else if (kind === 'hospital') {
    const t = C_.white; H = 19; C.fb.walls(F, 0, 0, a, b, 0, 5, 'lobby', t, 0.3); C.fb.walls(F, 0, 0, a, b, 5, H, 'ribbon', t, 0.35); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); C.pb.box(F, 0, b + 3, 7, 3.2, 4.2, 4.7, C_.white, true); for (const k of [-6, 6]) C.pb.cyl(F, k, b + 5.6, 0.25, 0.25, 0, 4.2, 8, C_.white, false); put(16, H - 2.4); const r = lin('#ff3340'); C.gb.box(F, a - 4, b + 0.25, 0.7, 0.1, H - 9, H - 4.6, r); C.gb.box(F, a - 4, b + 0.25, 2.2, 0.1, H - 7.5, H - 6.1, r); C.gr.disc(F.X(-6, 0), F.y + H + 0.3, F.Z(-6, 0), 7, 18, 'concrete'); C.pb.cyl(F, -6, 0, 7.2, 7.2, H, H + 0.26, 18, C_.dark);
  } else if (kind === 'police') {
    const t = lin('#c8ccd0'); H = 11.5; C.fb.walls(F, 0, 0, a, b, 0, H, 'panel', t, 0.3); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); roofBits(C, F, 0, 0, a, b, H, rng, 3); C.pb.box(F, 0, b + 0.2, a + 0.1, 0.2, 3.9, 5.5, lin('#1c3f7a')); put(13, 4.7, b + 0.5); doorAt(C, F, 0, b, t, 3, 2.9, 'lobby'); C.gb.box(F, -a + 1, b + 0.5, 0.25, 0.25, 6, 6.7, lin('#2f6bff')); C.gb.box(F, a - 1, b + 0.5, 0.25, 0.25, 6, 6.7, lin('#ff2a2a'));
  } else if (kind === 'bank') {
    const t = lin('#d9cfb8'); H = 10.5; C.fb.walls(F, 0, -1, a, b - 1, 0, H, 'stone', t, 0.3); C.fb.flat(F, 0, -1, a, b - 1, H, 'roofGravel', C_.conc); for (let i = 0; i < 6; i++) C.pb.cyl(F, -a + 1.4 + i * (2 * a - 2.8) / 5, b, 0.62, 0.55, 0.6, 8, 12, t); C.pb.box(F, 0, b - 0.6, a, 1.6, 0, 0.6, t); C.pb.box(F, 0, b - 0.6, a + 0.3, 1.7, 8, 9.4, t, true); C.fb.gend(F, [-a - 0.3, b + 1.1, a + 0.3, b + 1.1, 0, b + 1.1], 9.4, 2.6, 'stone', t); put(13, 8.75, b + 1.35); doorAt(C, F, 0, b - 2, t, 2.6, 3.6, 'door', 0.6);
  } else if (kind === 'club') {
    const t = lin('#2a2430'), n = PAL.neon[rng.int(PAL.neon.length)], n2 = PAL.neon[rng.int(PAL.neon.length)]; H = 8.5; C.fb.walls(F, 0, 0, a, b, 0, H, 'stuccoPlain', t, 0.3); C.fb.flat(F, 0, 0, a, b, H, 'roofGravel', C_.conc); for (let i = 0; i < 6; i++) C.gb.box(F, 0, b + 0.12, a, 0.05, 1 + i * 1.25, 1.09 + i * 1.25, i % 2 ? n : n2); C.sb.put(F, 0, 6.4, b + 0.5, 13, 3, signUV(signsOf('club')[rng.int(2)])); C.pb.box(F, 0, b + 0.3, 6.7, 0.18, 4.7, 8.1, C_.black); C.pb.box(F, 0, b + 1.4, 2.2, 1.4, 3.2, 3.5, C_.black, true); doorAt(C, F, 0, b + 0.06, t, 2.6, 2.8); for (const k of [-2.2, 2.2]) C.gb.box(F, k, b + 1.4, 0.05, 1.4, 3.3, 3.42, n);
  }
  C.box(F, 0, 0, a, b, 0, H); C.far(F, 0, 0, a, b, 0, H, { hospital: 'ribbon', police: 'panel', cars: 'lobby' }[kind] || 'stuccoPlain', C_.white, 0.3);
  return { w: big[0], d: big[1], door: b + 2.4 };
}

/** Fuel canopy with pumps; the kiosk is a separate specialShop. */
export function canopy(C, F) {
  C.pb.box(F, 0, 0, 9, 5, 5, 5.9, C_.white, true); C.pb.box(F, 0, 0, 9.06, 5.06, 5.2, 5.6, lin('#d1301f')); C.gb.box(F, 0, 0, 8.4, 4.4, 4.94, 4.99, lin('#fff1d6'));
  for (const x of [-5.4, 5.4]) { C.pb.box(F, x, 0, 0.3, 0.3, 0, 5, C_.white); C.pb.box(F, x, 0, 0.9, 2.6, 0, 0.18, C_.conc); C.circ(F, x, 0, 0.4, 0, 5); for (const z of [-1.5, 1.5]) { C.pb.box(F, x, z, 0.35, 0.5, 0.18, 1.9, lin('#d1301f')); C.gb.box(F, x + 0.36, z, 0.01, 0.35, 1.2, 1.6, lin('#cfe8ff')); C.box(F, x, z, 0.35, 0.5, 0, 1.9, 'pump'); } }
}
export function billboard(C, F, w, ad, y0 = 5) {
  const h = w / 2; for (const k of [-0.6, 0.6]) C.pb.beam(F, k * w * 0.5, 0, -0.3, k * w * 0.5, y0 + h, -0.3, 0.16, C_.dark); C.pb.box(F, 0, -0.1, w / 2 + 0.2, 0.12, y0 - 0.2, y0 + h + 0.2, C_.dark, true);
  C.sb.put(F, 0, y0 + h / 2, 0.05, w, h, adUV(ad)); C.sb.put(F, 0, y0 + h / 2, -0.26, w, h, adUV((ad + 5) % AD_COUNT), true); C.pb.box(F, 0, 0.7, w / 2, 0.35, y0 - 0.5, y0 - 0.4, C_.steel, true); for (const k of [-0.3, 0.3]) C.gb.box(F, k * w, 1, 0.25, 0.1, y0 - 0.4, y0 - 0.25, lin('#fff1d6'));
}
export function casinoBlock(C, F, s) { // the big resort in Mirage Wells
  const rng = new RNG(s.seed), a = s.w / 2, b = s.d / 2, t = lin('#f0dcae'), gold = lin('#ffb52e'), pink = lin('#ff3f7f');
  C.fb.walls(F, 0, -b * 0.35, a * 0.82, b * 0.4, 0, 12, 'lobby', t, 0.3); C.fb.flat(F, 0, -b * 0.35, a * 0.82, b * 0.4, 12, 'roofGravel', C_.conc); C.box(F, 0, -b * 0.35, a * 0.82, b * 0.4, 0, 12); C.far(F, 0, -b * 0.35, a * 0.82, b * 0.4, 0, 12, 'lobby', t, 0.3);
  for (const [x, z, w, d, h, ly] of [[0, -b * 0.4, 16, 13, 96, 'glassFin'], [-34, -b * 0.4, 18, 10, 66, 'hotel'], [34, -b * 0.4, 18, 10, 66, 'hotel']]) { C.fb.walls(F, x, z, w, d, 12, h, ly, x ? t : lin('#e8b45a'), rng.next()); C.fb.flat(F, x, z, w, d, h, 'roofGravel', C_.conc); C.box(F, x, z, w, d, 12, h); C.far(F, x, z, w, d, 0, h, ly, x ? t : lin('#e8b45a'), 0.4); for (const k of [-1, 1]) { C.gb.box(F, x + k * w, z + d, 0.25, 0.25, 12, h, x ? pink : gold); } C.gb.box(F, x, z + d + 0.1, w, 0.15, h - 1.2, h - 0.6, x ? pink : gold); }
  C.pb.cyl(F, 0, -b * 0.4, 8, 0.2, 96, 118, 8, lin('#e8b45a')); C.gb.box(F, 0, -b * 0.4, 0.5, 0.5, 118, 121, gold);
  C.pb.box(F, 0, b * 0.18, 22, 9, 8, 9.4, C_.white, true); for (let x = -18; x <= 18; x += 9) { C.pb.cyl(F, x, b * 0.18 + 7, 0.8, 0.7, 0, 8, 12, C_.white, false); C.circ(F, x, b * 0.18 + 7, 0.8, 0, 8); } for (let i = 0; i < 30; i++) C.gb.box(F, -21.3 + i * 1.47, b * 0.18 + 9.1, 0.28, 0.1, 8.4, 8.9, i % 2 ? gold : pink);
  C.sb.put(F, 0, 15.5, b * 0.06 + 9, 40, 9, signUV(17)); C.pb.box(F, 0, b * 0.06 + 8.8, 20.5, 0.2, 10.8, 20.2, C_.black);
  C.pb.cyl(F, 0, b * 0.62, 13, 13, 0, 0.9, 28, C_.white); C.gb.cyl(F, 0, b * 0.62, 12.2, 12.2, 0.5, 0.95, 28, [0.05, 0.42, 0.55]); C.circ(F, 0, b * 0.62, 13, 0, 0.9); C.fountain?.(F, 0, b * 0.62);
}
export function stadium(C, F, s) {
  const a = s.w / 2 - 14, b = s.d / 2 - 14, n = 36, seg = [], t = C_.conc;
  for (let i = 0; i < n; i++) { const p = (i / n) * Math.PI * 2; const e = 2.6, c = Math.cos(p), q = Math.sin(p); seg.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / e), Math.sign(q) * Math.pow(Math.abs(q), 2 / e)]); }
  for (let i = 0; i < n; i++) {
    const p = seg[i], q = seg[(i + 1) % n], gate = i % 9 === 4, R = (k) => [p[0] * a * k, p[1] * b * k, q[0] * a * k, q[1] * b * k], o = R(1), m = R(0.6), rf = R(0.74);
    if (!gate) C.fb.wall(F, o[2], o[3], o[0], o[1], 0, 22, i % 2 ? 'office' : 'ribbon', lin('#e8e2d6'), i * 0.03); else C.fb.wall(F, o[2], o[3], o[0], o[1], 7, 22, 'office', lin('#e8e2d6'), 0.2);
    if (!gate) C.fb.slope(F, [m[0], 1.5, m[1], m[2], 1.5, m[3], o[2] * 0.97, 19, o[3] * 0.97, o[0] * 0.97, 19, o[1] * 0.97], 'roofShingle', i % 3 ? lin('#c23b2a') : lin('#f0b52a'));
    C.pb.quad(F, [rf[0], 25.5, rf[1], rf[2], 25.5, rf[3], o[2] * 1.05, 23, o[3] * 1.05, o[0] * 1.05, 23, o[1] * 1.05], C_.white); C.pb.quad(F, [rf[2], 25.4, rf[3], rf[0], 25.4, rf[1], o[0] * 1.05, 22.9, o[1] * 1.05, o[2] * 1.05, 22.9, o[3] * 1.05], t); C.gb.beam(F, rf[0], 25.6, rf[1], rf[2], 25.6, rf[3], 0.18, lin('#ff6a2a'));
    if (!gate) { const cx = (o[0] + o[2]) / 2 * 0.9, cz = (o[1] + o[3]) / 2 * 0.9, ang = Math.atan2(o[3] - o[1], o[2] - o[0]), l = Math.hypot(o[2] - o[0], o[3] - o[1]) / 2; C.box(F.child(cx, cz, ang), 0, 0, l + 0.6, Math.min(a, b) * 0.1, 0, 20); }
  }
  C.far(F, 0, 0, a * 0.9, b * 0.9, 0, 23, 'ribbon', lin('#e8e2d6'), 0.4);
  C.gr.rect(F, -a * 0.52, -b * 0.4, a * 0.52, b * 0.4, 0.2, 'field'); C.pb.box(F, 0, 0, a * 0.52, 0.08, 0.2, 0.225, C_.white);
}
export function observatory(C, F) {
  const w = C_.white; C.pb.cyl(F, 0, 0, 13, 13, -2, 5, 28, w); C.pb.cyl(F, 0, 0, 13.4, 13.4, 5, 5.8, 28, C_.trim); C.circ(F, 0, 0, 13.2, 0, 5.8);
  for (let i = 0; i < 7; i++) { const p = i / 7 * 1.5708, q = (i + 1) / 7 * 1.5708; C.pb.cyl(F, 0, 0, 9.5 * Math.cos(p), 9.5 * Math.cos(q), 5.8 + 9.5 * Math.sin(p), 5.8 + 9.5 * Math.sin(q), 28, lin('#c7d3da'), false); }
  C.circ(F, 0, 0, 8.4, 5.8, 13); C.pb.box(F, 0, 7, 1.5, 3, 8, 14.5, C_.dark); C.pb.beam(F, 0, 9.5, 1, 0, 15.5, 11, 0.9, C_.steel); for (const k of [-1, 1]) { C.fb.walls(F, k * 19, 0, 7, 6, 0, 5, 'office', w, 0.4); C.fb.flat(F, k * 19, 0, 7, 6, 5, 'roofGravel', C_.conc); C.box(F, k * 19, 0, 7, 6, 0, 5); }
  C.far(F, 0, 0, 10, 10, 0, 13, 'stuccoPlain', w, 0.2); doorAt(C, F, 0, 13, w, 2.4, 3, 'door');
}
export function lighthouse(C, F) {
  const r = C_.red, w = C_.white; for (let i = 0; i < 5; i++) C.pb.cyl(F, 0, 0, 4 - i * 0.45, 4 - (i + 1) * 0.45, i * 6 - 1, (i + 1) * 6 - 1, 18, i % 2 ? r : w, false);
  C.pb.cyl(F, 0, 0, 2.7, 2.7, 29, 29.5, 18, C_.dark); C.gb.cyl(F, 0, 0, 1.2, 1.2, 29.5, 32.2, 12, lin('#ffe9a8')); C.pb.cyl(F, 0, 0, 2, 0.1, 32.2, 34.4, 14, r); C.circ(F, 0, 0, 4, 0, 29.5); C.far(F, 0, 0, 2.6, 2.6, 0, 32, 'stuccoPlain', w, 0.3);
  house(C, F.child(11, 0), { seed: 5, w: 8, d: 7, floors: 1, mat: 'stuccoPlain', tint: w, garage: 0 });
}
export function pineapple(C, F) { // roadside folly
  for (let i = 0; i < 9; i++) { const p = i / 9, q = (i + 1) / 9, R = (t) => 4.6 * Math.sin(0.35 + t * 2.45) + 0.3; C.pb.cyl(F, 0, 0, R(p), R(q), 1 + p * 11, 1 + q * 11, 14, i % 2 ? lin('#e8a92c') : lin('#d18a1e'), i === 8); }
  for (let i = 0; i < 12; i++) { const a = i * 2.39996, r = 1.4 + (i % 3) * 1.1; C.pb.beam(F, 0, 11.6, 0, Math.cos(a) * r, 17.5 - (i % 3) * 1.6, Math.sin(a) * r, 0.42, lin('#3f8a3a')); }
  C.circ(F, 0, 0, 4.4, 0, 12); C.pb.box(F, 0, 5.4, 2.6, 0.2, 1.4, 3, C_.wood); C.far(F, 0, 0, 3.6, 3.6, 0, 14, 'stuccoPlain', lin('#e8a92c'), 0.2);
}
export function dish(C, F) {
  C.pb.cyl(F, 0, 0, 5, 3.4, -1, 9, 12, C_.white); C.circ(F, 0, 0, 5, 0, 16); const n = 22, R = 15;
  for (let k = 0; k < 4; k++) { const f = (t) => [R * t, 11 + 7 * t * t]; const [r0, y0] = f(k / 4), [r1, y1] = f((k + 1) / 4); for (let i = 0; i < n; i++) { const p = i / n * 6.2832, q = (i + 1) / n * 6.2832, V = (r, y, t) => { const x = r * Math.cos(t), z = r * Math.sin(t); return [x, y * 0.87 - z * 0.5 + 2, z * 0.87 + y * 0.35 - 4]; }; const A = V(r0, y0, p), B = V(r1, y1, p), D = V(r1, y1, q), E = V(r0, y0, q); C.pb.quad(F, [...A, ...E, ...D, ...B], C_.white); C.pb.quad(F, [...A, ...B, ...D, ...E], C_.steel); } }
  C.pb.beam(F, 0, 11, 0, 0, 27 * 0.87 + 2, 27 * 0.35, 0.3, C_.steel); C.gb.box(F, 0, 9.4, 0.3, 0.3, 25.5, 26.1, lin('#ff2a1a')); C.far(F, 0, 0, 8, 8, 6, 20, 'stuccoPlain', C_.white, 0.2);
  for (const k of [-1, 1]) { C.fb.walls(F, k * 22, 14, 6, 4, 0, 4, 'panel', C_.white, 0.3); C.fb.flat(F, k * 22, 14, 6, 4, 4, 'roofGravel', C_.conc); C.box(F, k * 22, 14, 6, 4, 0, 4); }
}
export function barn(C, F, s) {
  const rng = new RNG(s.seed), t = rng.pick(L('#b0402c', '#8f3324', '#e6e0d2', '#7d6a52')), a = 7.5, b = 11, H = 5.6;
  C.pb.box(F, 0, 0, a + 0.1, b + 0.1, -1.5, 0.2, C_.conc); C.fb.walls(F, 0, 0, a, b, 0.2, H, 'wood', t.map((v) => v * 1.6), 0.3);
  for (const k of [-1, 1]) { const q = (x0, y0, x1, y1) => (k > 0 ? [x0, y0, b + 0.5, x0, y0, -b - 0.5, x1, y1, -b - 0.5, x1, y1, b + 0.5] : [-x0, y0, -b - 0.5, -x0, y0, b + 0.5, -x1, y1, b + 0.5, -x1, y1, -b - 0.5]); C.fb.slope(F, q(a + 0.6, H - 0.4, a * 0.62, H + 3), 'roofMetal', C_.steel); C.fb.slope(F, q(a * 0.62, H + 3, 0, H + 4.5), 'roofMetal', C_.steel); }
  for (const z of [b, -b]) { const s2 = z > 0 ? 1 : -1; C.fb.slope(F, [-a * s2, H, z, a * s2, H, z, a * 0.62 * s2, H + 3, z, -a * 0.62 * s2, H + 3, z], 'wood', t.map((v) => v * 1.6)); C.fb.gend(F, [-a * 0.62 * s2, z, a * 0.62 * s2, z, 0, z], H + 3, 1.5, 'wood', t.map((v) => v * 1.6)); }
  C.pb.box(F, 0, b + 0.05, 2.2, 0.08, 0.2, 4.2, C_.white); C.pb.box(F, 0, b + 0.1, 1.95, 0.08, 0.2, 3.95, t); C.box(F, 0, 0, a, b, 0, H + 2.5); C.far(F, 0, 0, a, b, 0, H + 3, 'wood', t, 0.3); silo(C, F, a + 4.5, -4, 2.6, 11);
}
export function turbineTower(C, F) { C.pb.cyl(F, 0, 0, 1.7, 0.9, -1, 52, 12, C_.white, false); C.pb.box(F, 0, 0.4, 1.3, 2.6, 51.4, 54, C_.white, true); C.circ(F, 0, 0, 1.7, 0, 52); C.gb.box(F, 0, -1.6, 0.2, 0.2, 54, 54.5, lin('#ff2a1a')); C.rotor?.(F, 0, 52.7, 3.3, 24); }
export function radioTower(C, F) { const H = 58, c = C_.red; for (let k = 0; k < 8; k++) { const y0 = k * H / 8, y1 = (k + 1) * H / 8, r0 = 2.6 * (1 - y0 / H * 0.85), r1 = 2.6 * (1 - y1 / H * 0.85), col = k % 2 ? C_.white : c, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [a, b] = P[i], [p, q] = P[(i + 1) % 4]; C.pb.beam(F, a * r0, y0, b * r0, a * r1, y1, b * r1, 0.11, col); C.pb.beam(F, a * r0, y0, b * r0, p * r1, y1, q * r1, 0.06, col); } } C.gb.box(F, 0, 0, 0.35, 0.35, H, H + 0.8, lin('#ff2a1a')); C.pb.cyl(F, 0.9, 0.9, 0.9, 0.9, H * 0.8, H * 0.8 + 0.6, 10, C_.white); C.pb.box(F, 5, 0, 1.8, 1.4, -0.5, 2.6, C_.white); C.box(F, 0, 0, 2.6, 2.6, 0, 20); C.box(F, 5, 0, 1.8, 1.4, 0, 2.6); }
export function containerStack(C, F, x, z, n, rng, rot = 0) { for (let i = 0; i < n; i++) C.inst('container', F, x + rng.range(-0.1, 0.1), z, i * 2.6, rot, 1, rng.pick(CONT)); C.box(F, x, z, rot ? 1.22 : 6.05, rot ? 6.05 : 1.22, 0, n * 2.6); }
const CONT = L('#b5432f', '#2d6a8f', '#3f7f52', '#c78a2c', '#8c8f92', '#7b3f63', '#d5d2c8', '#244a5e');
