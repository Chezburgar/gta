// Three homes with a block to themselves: the tower in the middle of town, the weather station in the
// desert with something underneath, and the garden below the castle on the cloud. ESTATE lays out the
// plot at street level, SITE adds what belongs to the house. The castle's cloud, towers and terrace are
// drawn by world/heaven.js. All of that castle, down to the gate at the street, is only there for its
// owner and whoever comes along (game/veil.js): what stands on the ground for them is in rise().
import { COL as C_, PAL, lin } from './buildings.js';
import { DIR, mul, GLASS, CHROME, GOLD, INK } from './interiors.js';
import { Frame } from './builders.js';
import { hollows, CURB } from './collide.js';
import { pois, blockRect } from './pois.js';
import { toWorld } from './terrain.js';
import { homeOf } from '../data/homes.js';
import { planOf } from '../data/plans.js';
import { shape, terrace, pool, tub, bbq, pose } from './dwell.js';
import { pieces } from './rooms.js';

const LAWN = [0.92, 1.05, 0.86], AMBER = lin('#ffcf7a'), SHINE = lin('#ffe2a0'), MARBLE = lin('#f6f1e6');
/** Strokes of the few letters the names need, in a box 0.6 wide and 1 high. */
const FONT = { Z: [[0, 1, 0.6, 1, 0, 0, 0.6, 0]], E: [[0.6, 1, 0, 1, 0, 0, 0.6, 0], [0, 0.52, 0.48, 0.52]], N: [[0, 0, 0, 1, 0.6, 0, 0.6, 1]], I: [[0.3, 0, 0.3, 1]], T: [[0, 1, 0.6, 1], [0.3, 1, 0.3, 0]], H: [[0, 0, 0, 1], [0.6, 0, 0.6, 1], [0, 0.52, 0.6, 0.52]], S: [[0.6, 0.84, 0.48, 1, 0.12, 1, 0, 0.84, 0, 0.64, 0.12, 0.52, 0.48, 0.5, 0.6, 0.36, 0.6, 0.16, 0.48, 0, 0.12, 0, 0, 0.16]], V: [[0, 1, 0.3, 0, 0.6, 1]], A: [[0, 0, 0.3, 1, 0.6, 0], [0.12, 0.36, 0.48, 0.36]] };
/** Writes a word in light, facing +z, y is its foot and h its height. */
export function letters(B, F, text, x, y, z, h, col, t = h * 0.055) { const st = 0.86 * h, w = [...text].reduce((s, c) => s + (c === ' ' ? 0.5 : c === 'I' ? 0.5 : 0.86) * h, 0) - 0.26 * h; let u = x - w / 2; for (const c of text) { const k = c === 'I' ? -0.3 * h + 0.12 * h : 0; for (const s of FONT[c] || []) for (let i = 0; i + 3 < s.length; i += 2) B.beam(F, u + k + s[i] * h, y + s[i + 1] * h, z, u + k + s[i + 2] * h, y + s[i + 3] * h, z, t, col); u += c === ' ' ? 0.5 * h : c === 'I' ? 0.5 * h : st; } }

/** A round basin with water playing in it. */
function basin(C, f, x, z, r, y = CURB, c = MARBLE, gold = false) { C.pb.cyl(f, x, z, r + 0.12, r, y, y + 0.55, 26, c); C.gb.cyl(f, x, z, r - 0.3, r - 0.3, y + 0.5, y + 0.57, 26, [0.1, 0.55, 0.7]); C.pb.cyl(f, x, z, 0.42, 0.26, y + 0.5, y + 1.5, 12, gold ? GOLD : c); C.pb.cyl(f, x, z, 0.3, r * 0.36, y + 1.5, y + 1.8, 18, gold ? GOLD : c); C.gb.cyl(f, x, z, r * 0.3, r * 0.3, y + 1.8, y + 1.83, 18, [0.14, 0.6, 0.76]); C.circ(f, x, z, r, y, y + 0.62); C.circ(f, x, z, r * 0.36, y, y + 1.85); C.fountain?.(f.child(0, 0, 0, y - 0.6), x, z); }
/** Hedges round a rectangle, with a gap of 3 m in the middle of the sides named. */
function parterre(C, f, x0, z0, x1, z1, open = 'ns', y = CURB) { for (const [a, b, c, d, s] of [[x0, z0, x1, z0, 'n'], [x0, z1, x1, z1, 's'], [x0, z0, x0, z1, 'w'], [x1, z0, x1, z1, 'e']]) { const L = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(L / 3)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (open.includes(s) && Math.abs(t - 0.5) * L < 1.6) continue; C.inst('hedge', f, a + (c - a) * t, b + (d - b) * t, y, s === 'w' || s === 'e' ? Math.PI / 2 : 0, 1, null, 'panel'); } } }
const ball = (B, f, x, y, z, r, col, n = 5) => { for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / n * Math.PI, b = -Math.PI / 2 + (k + 1) / n * Math.PI; B.cyl(f, x, z, Math.cos(a) * r, Math.max(0.012, Math.cos(b) * r), y + Math.sin(a) * r, y + Math.sin(b) * r, 14, col, false); } };
/** Roofed places for cars in the open, two to a bay. xs: middle of every bay, z: where the cars stand, looking at the street. */
function carport(C, f, xs, w, z, col, trim) { const x0 = xs[0] - w / 2, x1 = xs.at(-1) + w / 2; for (let i = 0; i <= xs.length; i++) for (const u of [z - 4.4, z + 3.2]) { const x = x0 + (x1 - x0) * i / xs.length; C.pb.cyl(f, x, u, 0.17, 0.14, CURB, 3.1, 10, col); C.pb.box(f, x, u, 0.24, 0.24, CURB, CURB + 0.3, col); C.circ(f, x, u, 0.24, CURB, 3.1); } C.pb.box(f, (x0 + x1) / 2, z - 0.6, (x1 - x0) / 2 + 0.6, 4.6, 3.1, 3.42, col, true); C.slab(f, (x0 + x1) / 2, z - 0.6, (x1 - x0) / 2 + 0.6, 4.6, 3.1, 3.42, 'roof'); C.gb.box(f, (x0 + x1) / 2, z + 4.02, (x1 - x0) / 2 + 0.5, 0.03, 3.2, 3.3, trim); for (const x of xs) { C.gb.box(f, x, z - 0.6, 1.4, 0.07, 3.05, 3.11, [1, 0.94, 0.82]); C.gr.rect(f, x - 0.05, z - 3, x + 0.05, z + 3.4, CURB + 0.045, 'floor', [1.2, 1.15, 1]); } }
export const PORTS = { spire: { xs: [25.6, 31, 36.4], w: 5.4, z: 9, d: 1.35 }, cloud: { xs: [-51, -45, -39, -33], w: 6, z: 22, d: 1.42 } };
/** The golden lift: where its shaft stands on the plot, how wide it is, and how high up its two stops are. */
export const SHAFT = { x: 0, z: 14, r: 1.2 };
/** The terrace in the clouds: half sizes, middle, and how round its corners are. */
export const DECK = { a: 45, b: 37, z: -12, p: 0.62 };
export const rim = (t) => { const c = Math.cos(t), s = Math.sin(t); return [DECK.a * Math.sign(c) * Math.abs(c) ** DECK.p, DECK.z + DECK.b * Math.sign(s) * Math.abs(s) ** DECK.p]; };
/** Which pieces of the balustrade are left out for the boards one can jump from. */
export const RIM = 40, LEAPS = [7, 12];
/** The bunker: the open yard in front of its door, the ramp down to it and the lid over the rocket. Metres from the middle of the block. */
export const PIT = { yard: [-14.6, 6.6, -4, 4], ramp: [-4.3, 4.3, 4, 48.8], lid: [-2.7, 2.7, -24.7, -19.3] };

// ---------------------------------------------------------------- the plots
export const ESTATE = {
  // a plaza with a red carpet, two fountains and room for six cars
  spire: {
    cut: [], ground: 'plaza', tint: [1, 0.97, 0.92], kerb: { trees: ['palm'], treeGap: 0.12, plain: true },
    lay(C, f, A, E, rng) {
      const [tw, td] = planOf('Zenith penthouse').tw, y = CURB, P = PORTS.spire, x0 = P.xs[0] - P.w / 2, x1 = P.xs.at(-1) + P.w / 2, L = 2.6;
      C.gr.rect(f, -A + 1, -E + 1, A - 1, -td - 3, y + 0.02, 'grass', LAWN); C.gr.rect(f, -A + 1, -td - 3, -tw - 3.4, E - 6, y + 0.02, 'grass', LAWN); C.gr.rect(f, tw + 3.4, -td - 3, A - 1, P.z - 6.4, y + 0.02, 'grass', LAWN); C.gr.rect(f, x0 - 0.4, P.z - 5, x1 + 0.4, E + 3.3, y + 0.025, 'asphalt', [0.9, 0.9, 0.92]); carport(C, f, P.xs, P.w, P.z, C_.white, AMBER);
      C.gr.rect(f, L - 1.5, td + 0.2, L + 1.5, E + 0.6, y + 0.03, 'carpet', [1.5, 0.12, 0.2]); for (const s of [-1, 1]) { C.gr.rect(f, L + s * 1.6 - 0.1, td + 0.2, L + s * 1.6 + 0.1, E + 0.6, y + 0.032, 'floor', [1.7, 1.2, 0.4]); basin(C, f, L + s * 11, 30.5, 4); for (let k = 0; k < 4; k++) C.tree('palm', f, L + s * 4.1, 21.5 + k * 5.8, y, rng, 0.8); for (let k = 0; k < 4; k++) C.inst('bench', f, L + s * (6.4 + (k % 2) * 9.4), 24.4 + (k >> 1) * 12.4, y, k > 1 ? Math.PI : 0, 1, null, 0.5); for (let k = 0; k < 6; k++) C.gb.box(f, L + s * 1.9, 19.5 + k * 4.2, 0.07, 0.07, y, y + 0.34, SHINE); }
      for (let x = -tw + 1.6; x < tw - 1; x += 2.4) if (Math.abs(x - L) > 3) C.inst('bush', f, x, td + 1.1, y, x, 0.9, null, 0); for (const [a, b, c, d] of [[-A + 2, -E + 2, A - 2, -td - 4.4], [-A + 2, -td - 1, -tw - 4.6, E - 7]]) for (let k = 0; k < 9; k++) { const u = rng.range(a + 1, c - 1), v = rng.range(b + 1, d - 1); if (Math.hypot(u + 31, v - 12) > 5) C.tree(rng.pick(['palm', 'elm', 'palm']), f, u, v, y, rng, 0.9); } parterre(C, f, tw + 4.4, -td - 1, A - 2, P.z - 7.4, 'w');
      // something nobody understands but everybody photographs
      { const X = -31, Z = 12; C.pb.cyl(f, X, Z, 2.4, 2.4, y, y + 0.5, 20, C_.dark); C.circ(f, X, Z, 2.4, y, y + 0.5); let p = [X, y + 0.5, Z]; for (let k = 0; k < 26; k++) { const a = k * 0.52, r = 1.7 * Math.sin((k + 1) / 27 * Math.PI) + 0.12, q = [X + Math.cos(a) * r, y + 0.5 + (k + 1) * 0.29, Z + Math.sin(a) * r]; C.pb.beam(f, ...p, ...q, 0.13, GOLD); p = q; } C.circ(f, X, Z, 1.0, y, 8); }
    },
  },
  // a fence, a radar ball, a hut and a road that goes down where no road should go
  bunker: {
    cut: [PIT.yard, PIT.ramp], ground: 'sand', tint: lin('#f2ddb8'), kerb: { trees: ['cactus'], treeGap: 0.6, plain: true },
    lay(C, f, A, E, rng) {
      const y = CURB, D = planOf('Nightfall bunker').deep - CURB, gr = lin('#8d938c'), rust = C_.rust, { yard: Y, ramp: P } = PIT, z1 = P[3], down = (z) => (z < P[2] ? -D : -D + (D + CURB) * (z - P[2]) / (P[3] - P[2]));
      C.gr.rect(f, Y[0] - 0.2, Y[2] - 0.1, Y[1] + 0.2, Y[3], -D, 'concrete', [0.86, 0.86, 0.84]); C.gr.strip(f.X(0, z1), f.y + CURB, f.Z(0, z1), f.X(0, P[2]), f.y - D, f.Z(0, P[2]), 8.7, 'concrete', 0, [0.8, 0.8, 0.79]);
      // walls that hold the desert back, with a kerb and a railing on top
      const side = (F, u, w, z, d, lo) => { C.pb.box(F, u, z, w, d, lo - 0.6, 0.42, gr); C.box(F, u, z, w, d, lo - 1, 0.42); }, top = (x, z, a, b) => { C.pb.box(f, x, z, a, b, 1.02, 1.08, C_.yellow, true); C.pb.box(f, x, z, a, b, 0.7, 0.74, C_.yellow, true); C.box(f, x, z, Math.max(a, 0.05), Math.max(b, 0.05), 0.4, 1.1); };
      for (const s of [-1, 1]) for (let k = 0; k < 11; k++) { const a = P[2] + k * (z1 - P[2]) / 11, b = P[2] + (k + 1) * (z1 - P[2]) / 11, m = (a + b) / 2, h = (b - a) / 2; side(f, s * 4.55, 0.25, m, h + 0.01, down(a)); if (k < 10) { top(s * 4.55, m, 0.03, h); C.pb.box(f, s * 4.55, a + 0.03, 0.04, 0.04, 0.4, 1.06, C_.yellow); } if (k % 2 === 0) C.gb.box(f, s * 4.28, m, 0.03, 0.3, down(m) + 1.0, down(m) + 1.12, lin('#ffb45a')); if (k > 0) C.gb.box(f, s * 4.28, m, 0.02, 1.6, down(m) + 0.16, down(m) + 0.2, [0.9, 0.3, 0.06]); }
      side(f, Y[0] - 0.25, 0.25, 0, 4.25, -D); side(f, Y[1] + 0.25, 0.25, 0, 4.25, -D); side(f, (Y[0] + P[0] - 0.5) / 2, (P[0] - 0.5 - Y[0]) / 2 + 0.25, 4.25, 0.25, -D); side(f, (Y[1] + P[1] + 0.5) / 2, (Y[1] - P[1] - 0.5) / 2 + 0.25, 4.25, 0.25, -D); top(Y[0] - 0.25, 0, 0.03, 4.2); top(Y[1] + 0.25, 0, 0.03, 4.2); top((Y[0] + P[0] - 0.5) / 2, 4.25, (P[0] - 0.5 - Y[0]) / 2, 0.03); top((Y[1] + P[1] + 0.5) / 2, 4.25, (Y[1] - P[1] - 0.5) / 2, 0.03); C.pb.box(f, (Y[0] + Y[1]) / 2, -4.3, (Y[1] - Y[0]) / 2 + 0.5, 0.3, -1.2, 0.42, gr, true); C.box(f, (Y[0] + Y[1]) / 2, -4.3, (Y[1] - Y[0]) / 2 + 0.5, 0.3, -1.2, 0.42); top((Y[0] + Y[1]) / 2, -4.3, (Y[1] - Y[0]) / 2 + 0.4, 0.03);
      // the fence, open where the ramp starts
      for (const [ax, az, bx, bz, rot, gate] of [[-A + 1, E - 0.8, A - 1, E - 0.8, 0, 1], [-A + 1, -E + 1, A - 1, -E + 1, 0, 0], [-A + 1, -E + 1, -A + 1, E - 0.8, 1.5708, 0], [A - 1, -E + 1, A - 1, E - 0.8, 1.5708, 0]]) { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 3); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (gate && Math.abs(ax + (bx - ax) * t) < 6.4) continue; C.inst('fence', f, ax + (bx - ax) * t, az + (bz - az) * t, y, rot, 1, null, 'panel'); } }
      for (const s of [-1, 1]) { C.pb.box(f, s * 5.6, E - 0.8, 0.22, 0.22, y, 3.1, gr); C.circ(f, s * 5.6, E - 0.8, 0.3, y, 3.1); C.gb.box(f, s * 5.6, E - 0.8, 0.12, 0.12, 3.1, 3.32, lin('#ff5a2a')); } C.pb.box(f, 9.4, E - 0.6, 1.5, 0.05, 1.3, 2.5, C_.yellow); for (let i = 0; i < 6; i++) C.pb.box(f, 8.15 + i * 0.5, E - 0.54, 0.12, 0.012, 1.34, 1.5, INK); C.pb.box(f, 9.4, E - 0.54, 0.1, 0.012, 1.85, 2.35, INK); C.pb.box(f, 9.4, E - 0.54, 0.1, 0.012, 1.62, 1.76, INK);
      // the radar ball on its frame
      { const X = -31, Z = -18; for (const [a, b] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) { C.pb.beam(f, X + a, y, Z + b, X + a * 0.6, 11, Z + b * 0.6, 0.2, C_.steel); C.circ(f, X + a, Z + b, 0.35, y, 4); } for (const h of [0.02, 0.36, 0.68]) for (let i = 0; i < 4; i++) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], p = 3 * (1 - 0.4 * h), p2 = 3 * (1 - 0.4 * (h + 0.33)), a = q[i], b = q[(i + 1) % 4]; C.pb.beam(f, X + a[0] * p, 0.2 + h * 11, Z + a[1] * p, X + b[0] * p2, 0.2 + (h + 0.32) * 11, Z + b[1] * p2, 0.07, C_.steel); } C.pb.box(f, X, Z, 3.4, 3.4, 11, 11.3, C_.conc, true); ball(C.pb, f, X, 16, Z, 5.3, C_.white, 9); C.circ(f, X, Z, 4.4, 11, 21); C.gb.box(f, X, Z, 0.16, 0.16, 21.2, 21.6, lin('#ff2a1a')); C.far(f, X, Z, 3.6, 3.6, 0, 20, 'concrete', C_.white, 0.2); }
      // the hut with the instruments nobody reads
      { const h = f.child(24, -20); C.fb.walls(h, 0, 0, 7, 4, 0, 3.6, 'concrete', lin('#b9b6a8'), 0.4); C.fb.flat(h, 0, 0, 7, 4, 3.6, 'roofGravel', C_.conc); C.box(h, 0, 0, 7, 4, 0, 3.6); C.far(h, 0, 0, 7, 4, 0, 3.6, 'concrete', lin('#b9b6a8'), 0.4); C.pb.box(h, -3.4, 4.04, 0.55, 0.05, y, 2.25, rust); C.pb.box(h, 1.6, 4.03, 1.5, 0.04, 1.2, 2.4, INK); for (let i = 0; i < 4; i++) C.pb.box(h, 0.35 + i * 0.83, 4.08, 0.04, 0.03, 1.2, 2.4, C_.steel); C.pb.box(h, 0, 0, 7.3, 4.3, 3.6, 3.8, gr, true); C.pb.cyl(h, 4, -1, 0.1, 0.07, 3.8, 11, 8, C_.steel); C.gb.box(h, 4, -1, 0.1, 0.1, 11, 11.2, lin('#ff2a1a')); for (let i = 0; i < 3; i++) { const a = i * 2.094; C.pb.beam(h, 4, 9.4, -1, 4 + Math.cos(a) * 0.7, 9.4, -1 + Math.sin(a) * 0.7, 0.025, C_.white); ball(C.pb, h, 4 + Math.cos(a) * 0.75, 9.4, -1 + Math.sin(a) * 0.75, 0.13, C_.white, 3); } C.gb.box(h, -3.4, 4.12, 0.1, 0.06, 2.4, 2.55, lin('#ffb45a')); }
      for (const [X, Z] of [[14, 8], [18, 11], [22, 7]]) { for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) C.pb.box(f, X + a, Z + b, 0.03, 0.03, y, 1.3, C_.white); for (let i = 0; i < 5; i++) C.pb.box(f, X, Z, 0.4, 0.4, 1.2 + i * 0.14, 1.29 + i * 0.14, C_.white, true); C.pb.box(f, X, Z, 0.5, 0.5, 1.92, 1.98, C_.white, true); C.circ(f, X, Z, 0.5, y, 2); }
      // breathing pipes: the only thing up here that is still in use
      for (const [X, Z] of [[-19, -9], [13, -10], [17, -29], [-14, -30]]) { C.pb.cyl(f, X, Z, 0.55, 0.5, y - 0.1, 1.3, 12, gr); C.pb.cyl(f, X, Z, 0.95, 0.9, 1.3, 1.5, 12, rust); C.pb.cyl(f, X, Z, 0.9, 0.2, 1.5, 1.85, 12, rust); C.circ(f, X, Z, 0.75, y, 1.8); C.smoke?.(f, X, Z, 2.1); }
      { const q = PIT.lid, cx = (q[0] + q[1]) / 2, cz = (q[2] + q[3]) / 2, a = (q[1] - q[0]) / 2, b = (q[3] - q[2]) / 2; for (const [u, v, p, d] of [[0, b + 0.25, a + 0.5, 0.25], [0, -b - 0.25, a + 0.5, 0.25], [a + 0.25, 0, 0.25, b], [-a - 0.25, 0, 0.25, b]]) C.pb.box(f, cx + u, cz + v, p, d, y - 0.1, y + 0.32, C_.yellow); C.box(f, cx, cz, a + 0.5, b + 0.5, y - 0.4, y + 0.3).floor = 'walk'; }
      for (const [X, Z, r] of [[-38, 26, 0.1], [-38, 29.2, 0], [30, 30, 1.4]]) { C.inst('container', f, X, Z, y, r, 1, rng.pick(PAL.metal)); C.box(f.child(X, Z, r), 0, 0, 6.05, 1.22, y, 2.6 + y); } C.inst('wreck', f, 36, 12, y, 0.6, 1, rust, 1.0); for (let k = 0; k < 7; k++) C.inst('barrel', f, -30 + (k % 4) * 0.75, 21 + (k >> 2) * 0.8, y, k, 1, null, 0.35); for (let k = 0; k < 5; k++) C.inst('crate', f, 26 + (k % 3) * 1.5, 25 + (k > 2 ? 1.5 : 0), y, k * 0.2, 1, null, 0.6); for (let k = 0; k < 12; k++) { const X = rng.range(-A + 4, A - 4), Z = rng.range(-E + 4, E - 4); if (Math.abs(X) > 11 && Math.hypot(X + 31, Z + 18) > 8 && Math.hypot(X - 24, Z + 20) > 11) (k % 3 ? C.inst('bush', f, X, Z, y, k, 0.7, [0.9, 0.8, 0.5], 0) : C.tree('cactus', f, X, Z, y, rng, 1)); }
    },
  },
  // a formal garden with a round square in it, where on some days four golden rails go straight up
  cloud: {
    cut: [], ground: 'grass', tint: LAWN, kerb: { trees: ['palm'], treeGap: 0.05, plain: true },
    lay(C, f, A, E, rng) {
      const y = CURB, { x: X, z: Z } = SHAFT, P = PORTS.cloud, x0 = P.xs[0] - P.w / 2, x1 = P.xs.at(-1) + P.w / 2, stone = [1.12, 1.08, 1];
      C.gr.disc(f.X(X, Z), f.y + y + 0.035, f.Z(X, Z), 4.3, 36, 'marble', [1.1, 1.04, 0.92]); C.gr.disc(f.X(X, Z), f.y + y + 0.045, f.Z(X, Z), 3.6, 36, 'plaza', stone); C.gr.rect(f, X - 4, Z, X + 4, E + 0.4, y + 0.02, 'plaza', stone); C.gr.disc(f.X(X, Z), f.y + y + 0.025, f.Z(X, Z), 10.5, 44, 'plaza', stone); C.gr.rect(f, x1 + 0.4, 25, A - 4, 28, y + 0.018, 'plaza', stone); C.gr.rect(f, x0 - 0.4, P.z - 5, x1 + 0.4, E + 3.3, y + 0.03, 'concrete', [1.1, 1.06, 1]);
      for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) C.tree('palm', f, X + s * 6.3, 27 + k * 5.4, y, rng, 0.95); basin(C, f, X + s * 19, 26.5, 4.2, y, MARBLE, true); parterre(C, f, X + s * 19 - 9, 13, X + s * 19 + 9, 40, 'nsew'); parterre(C, f, X + s * 19 - 6, 33.5, X + s * 19 + 6, 37.5, ''); parterre(C, f, X + s * 19 - 6, 15.5, X + s * 19 + 6, 19.5, ''); }
      for (let k = 0; k < 16; k++) { const u = rng.range(-A + 4, A - 4), v = rng.range(-E + 3, -6); C.tree(rng.pick(['palm', 'oak', 'elm', 'maple']), f, u, v, y, rng, 1); } for (let k = 0; k < 8; k++) C.tree('palm', f, rng.range(34, A - 3), rng.range(-2, 22), y, rng, 0.9); parterre(C, f, -12, -20, 12, -4, 'ns'); basin(C, f, 0, -12, 3.2); for (const [u, v, r] of [[-8.4, 7.5, 0.6], [8.4, 7.5, -0.6], [-8.4, 21, 2.5], [8.4, 21, -2.5]]) C.inst('bench', f, u, v, y, r, 1, null, 0.5);
    },
    /** What only some people get to see down here: the roof over their cars, the pavilion round the shaft and the gate at the street. */
    rise(C, f, A, E) {
      const y = CURB, { x: X, z: Z } = SHAFT, P = PORTS.cloud, x0 = P.xs[0] - P.w / 2, x1 = P.xs.at(-1) + P.w / 2; carport(C, f, P.xs, P.w, P.z, MARBLE, AMBER); void A;
      C.pb.cyl(f, X, Z, 4.3, 4.3, y, y + 0.14, 32, MARBLE); C.circ(f, X, Z, 4.25, y - 0.4, y + 0.14); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 6.2832, u = X + Math.cos(a) * 3.5, v = Z + Math.sin(a) * 3.5; C.pb.cyl(f, u, v, 0.34, 0.3, y, y + 0.5, 12, GOLD); C.pb.cyl(f, u, v, 0.2, 0.17, y + 0.5, 5.6, 12, MARBLE); C.pb.cyl(f, u, v, 0.2, 0.34, 5.6, 6.0, 12, GOLD); C.circ(f, u, v, 0.34, y, 6); }
      for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, b = (k + 1) / 24 * 6.2832, p = (r, h, t) => [X + Math.cos(t) * r, h, Z + Math.sin(t) * r]; for (const [r0, h0, r1, h1, c] of [[4.0, 6.0, 4.0, 6.5, MARBLE], [4.0, 6.5, 3.2, 7.7, GOLD], [3.2, 7.7, 2.15, 8.3, GOLD], [2.15, 8.3, 2.15, 6.0, MARBLE], [2.15, 6.0, 4.0, 6.0, MARBLE]]) C.pb.quad(f, [...p(r0, h0, b), ...p(r0, h0, a), ...p(r1, h1, a), ...p(r1, h1, b)], c); } for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; C.gb.box(f, X + Math.cos(a) * 2.9, Z + Math.sin(a) * 2.9, 0.08, 0.08, 5.92, 5.99, SHINE); }
      { const up = shape('Seventh Heaven').up; for (const s of [-1, 1]) for (const q of [-1, 1]) C.circ(f, X + s * 1.27, Z + q * 1.27, 0.12, y, up); }
      // the gate at the street
      for (const s of [-1, 1]) { C.pb.box(f, X + s * 5.4, E - 2, 0.7, 0.7, y, 5.4, MARBLE); C.pb.box(f, X + s * 5.4, E - 2, 0.85, 0.85, y, y + 0.7, MARBLE); C.box(f, X + s * 5.4, E - 2, 0.8, 0.8, y, 5.4); for (let k = 0; k < 6; k++) { const u = X + s * (8 + k * 3.6); if (u > x0 - 2 && u < x1 + 2) continue; C.pb.box(f, u, E - 2, 1.8, 0.16, y, 1.0, MARBLE); C.pb.box(f, u, E - 2, 1.8, 0.22, 1.0, 1.12, GOLD, true); C.box(f, u, E - 2, 1.8, 0.2, y, 1.12); } } C.pb.box(f, X, E - 2, 6.3, 0.62, 5.4, 6.0, MARBLE, true); C.pb.box(f, X, E - 2, 6.4, 0.7, 6.0, 6.12, GOLD, true); C.slab(f, X, E - 2, 6.3, 0.7, 5.4, 6.12, 'roof'); letters(C.gb, f, 'SEVENTH HEAVEN', X, 6.26, E - 1.9, 0.8, SHINE, 0.045); for (const s of [-1, 1]) ball(C.pb, f, X + s * 5.7, 6.56, E - 2, 0.46, GOLD, 6);
    },
  },
};

// ---------------------------------------------------------------- what belongs to the house
export const SITE = {
  spire(W) {
    terrace(W); const { C, F0, r, B, P } = W, [A, E] = P.tw, up = B.up, Q = PORTS.spire; for (const x of Q.xs) for (const s of [-1, 1]) r.slots.push(pose(F0, x + s * Q.d, Q.z, x + s * Q.d, 80, CURB + 0.03));
    for (const s of [-1, 1]) for (const q of [-1, 1]) { C.pb.box(F0, s * A, q * E, 0.3, 0.3, 0, up + 0.4, C_.white); C.gb.box(F0, s * (A + 0.31), q * (E + 0.31), 0.05, 0.05, 5, up + 0.2, AMBER); } for (let k = 1; k < 6; k++) C.gb.box(F0, 0, 0, A + 0.05, E + 0.05, 4.6 + (up - 4.6) * k / 6, 4.6 + (up - 4.6) * k / 6 + 0.16, mul(AMBER, 0.8)); C.pb.box(F0, 0, E + 0.1, 11, 0.12, up - 10.4, up - 3.4, C_.dark, true); letters(C.gb, F0, 'ZENITH', 0, up - 9, E + 0.42, 4.2, SHINE, 0.2); letters(C.gb, F0, 'ZENITH', 2.6, 3.25, E + 1.55, 0.9, SHINE, 0.05);
  },
  bunker(W) {
    const { C, F0, F, G, r, B, P } = W, D = P.deep - CURB, y = CURB, haz = (f, x0, x1, y0, y1, z, n) => { C.pb.box(f, (x0 + x1) / 2, z, (x1 - x0) / 2, 0.02, y0, y1, C_.yellow); const s = (x1 - x0) / n; for (let i = 0; i < n; i += 1) if (i % 2 === 0) C.pb.quad(f, [x0 + i * s, y0, z + 0.03, x0 + (i + 0.7) * s, y0, z + 0.03, Math.min(x1, x0 + (i + 1.3) * s), y1, z + 0.03, Math.min(x1, x0 + (i + 0.6) * s), y1, z + 0.03], INK); };
    const f = F0.child(0, PIT.yard[2], 0, -D); haz(f, -3.7, 3.7, 3.2, 3.5, 0.06, 14); for (const s of [-1, 1]) { C.pb.box(f, s * 3.42, 0.14, 0.3, 0.2, 0, 3.6, C_.steel); C.gb.box(f, s * 3.42, 0.4, 0.1, 0.06, 2.4, 2.62, lin('#ff7a1a')); C.box(f, s * 3.42, 0.14, 0.3, 0.2, 0, 3.6); } C.pb.box(f, 0, 0.14, 3.72, 0.24, 3.52, 3.86, C_.steel, true); haz(f, P.door - 1.0, P.door + 1.0, 2.62, 2.78, 0.05, 6); C.gb.box(f, P.door, 0.16, 0.5, 0.05, 2.84, 2.94, [0.95, 0.97, 1]);
    letters(C.pb, f, 'SEVEN', 0, 4.3, 0.1, 1.5, lin('#c9cbbf'), 0.09); C.pb.box(f, P.door, 0.75, 1.3, 0.75, 3.1, 3.24, C_.conc, true);
    // the shaft above the rocket, from the ceiling of the hall to the lid in the sand
    { const q = PIT.lid, cz = (q[2] + q[3]) / 2, a = (q[1] - q[0]) / 2, b = (q[3] - q[2]) / 2, y0 = -P.deep + B.H - 0.9, k = F0.child(0, cz); for (const [u, v, p, d] of [[0, b + 0.1, a + 0.2, 0.1], [0, -b - 0.1, a + 0.2, 0.1], [a + 0.1, 0, 0.1, b], [-a - 0.1, 0, 0.1, b]]) C.rm.box(k, u, v, p, d, y0, y, C_.conc, true); r.hatch = { ...pose(k, 0, 0, 0, 9, y + 0.06), a, b, c: k.c, s: k.s }; C.gb.box(k, a - 0.02, 0, 0.02, b, y0 + 0.2, y0 + 0.3, lin('#ff7a1a')); C.gb.box(k, -a + 0.02, 0, 0.02, b, y0 + 0.2, y0 + 0.3, lin('#ff7a1a')); }
    r.sign = pose(F0, 12.6, 46.4, 12.6, 80, y); void G; void F;
  },
  cloud(W) {
    const { C, F0, F, r, B, P } = W, up = B.up, f = F0.child(0, 0, 0, up), Q = PORTS.cloud, S = SHAFT, w = (z) => { const v = Math.min(1, Math.abs(z - DECK.z) / DECK.b); return DECK.a * (1 - v ** (1 / DECK.p)) ** DECK.p; }; for (const x of Q.xs) for (const s of [-1, 1]) r.slots.push(pose(F0, x + s * Q.d, Q.z, x + s * Q.d, 80, CURB + 0.03));
    // the ground in the clouds, in strips, with a hole for the lift
    const n = 26; for (let i = 0; i < n; i++) { const a = DECK.z - DECK.b + i * 2 * DECK.b / n, b = a + 2 * DECK.b / n, e = Math.max(w(a), w(b)); for (const [u0, u1, p, q] of pieces(-e, e, a, b, [[S.x - S.r, S.x + S.r, S.z - S.r, S.z + S.r]])) C.slab(f, (u0 + u1) / 2, (p + q) / 2, (u1 - u0) / 2, (q - p) / 2, -2.6, 0, 'walk').floor = 'walk'; }
    for (let i = 0; i < RIM; i++) { const p = rim(i / RIM * 6.2832), q = rim((i + 1) / RIM * 6.2832), L = Math.hypot(q[0] - p[0], q[1] - p[1]), g = f.child((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0])); if (!LEAPS.includes(i)) { C.box(g, 0, 0, L / 2, 0.14, 0, 1.12); continue; } const m = L / 2 - 0.7; for (const s of [-1, 1]) C.box(g, s * (0.7 + m / 2), 0, m / 2, 0.14, 0, 1.12); C.slab(g, 0, -2.1, 0.62, 2.3, -0.25, 0.02, 'wood').floor = 'wood'; }
    // towers, columns of the lift, the basin in front of the door
    for (const s of [-1, 1]) for (const q of [-1, 1]) C.circ(f, s * (B.a + 3.3), B.oz + q * (B.b + 3.3), 4.35, 0, 34); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 6.2832; C.circ(f, S.x + Math.cos(a) * 3.1, S.z + Math.sin(a) * 3.1, 0.34, 0, 6); }
    { const x = 0, z = 3.2; C.circ(f, x, z, 2.6, 0, 0.62); C.circ(f, x, z, 0.9, 0, 2.4); C.fountain?.(f.child(0, 0, 0, -0.4), x, z); r.play.push({ k: 'h_font', n: 0, out: true, p: [f.X(x, z), f.y + 0.7, f.Z(x, z)], s: [f.X(x, z + 3.3), f.y, f.Z(x, z + 3.3)] }, { k: 'h_font', n: 0, out: true, p: [f.X(x, z), f.y + 0.7, f.Z(x, z)], s: [f.X(x, z - 3.3), f.y, f.Z(x, z - 3.3)] }); }
    // a garden on either side: a pool to the west, a place to land to the east
    pool(W, f, -33.5, 8.5, 5.4, 3.2, { e: 'e', c: MARBLE }); for (let k = 0; k < 4; k++) C.inst('lounger', f, -38 + k * 2.4, 14.4, 0.03, 0, 1, null, 0.5); C.inst('umbrella', f, -36.8, 14.0, 0.03, 0, 1, null, 0.1); C.inst('umbrella', f, -32, 14.0, 0.03, 0, 1, null, 0.1); bbq(W, f.child(-29.4, 14.6, DIR.n), 0, 0, 0); tub(W, f, -40.6, -3, 0); C.spot(f.child(33, 9, 0, 0.05), 0, 0, 2.6, 'skyheli');
    for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) C.tree('palm', f, s * 37.4, -36 + k * 7.6, 0, W.rng, 0.85); for (let k = 0; k < 4; k++) C.inst('hedge', f, s * 34.2, -34.4 + k * 7.6, 0, Math.PI / 2, 1, null, 'panel'); for (let k = 0; k < 3; k++) C.inst('bush', f, s * (6 + k * 5), -5.9, 0, k, 0.95, null, 0); C.inst('bench', f, s * 7.5, 6.5, 0, s * -1.2, 1, null, 0.5); }
    // seen from the sky it isn't there: whatever is put on the ground stands on the ground
    for (const L of [C.t.boxes, C.t.circs, C.t.surfs]) for (const q of L) if (Math.min(q.y0, q.y1) > F0.y + 200) q.over = true; r.over = true;
    r.sign = pose(F0, 7.4, 42.4, 7.4, 80, CURB); r.golden = true; void F; void P; void GLASS; void CHROME;
  },
};

// ---------------------------------------------------------------- below the ground
/** Tells the ground where the bunker is. Once, when the world is put together. */
export function digEstates() {
  const p = pois.find((q) => q.kind === 'home' && homeOf(q.label).site === 'bunker'); if (!p || hollows.some((q) => q.bunker)) return; const f = plot(p), B = shape(p.label), D = B.P.deep - CURB, top = f.y - 0.78, { yard: Y, ramp: R } = PIT, box = [-B.a, B.a, B.oz - B.b, B.oz + B.b], ins = (q, u, v, e) => u > q[0] - e && u < q[1] + e && v > q[2] - e && v < q[3] + e;
  const add = (L, y1, floor) => { const X = [], Z = []; for (const q of L) for (const u of [q[0], q[1]]) for (const v of [q[2], q[3]]) { X.push(f.X(u, v)); Z.push(f.Z(u, v)); } hollows.push({ bunker: true, x0: Math.min(...X) - 2, x1: Math.max(...X) + 2, z0: Math.min(...Z) - 2, z1: Math.max(...Z) + 2, y0: f.y - D - 3, y1, floor: (x, z, y, e) => { const dx = x - f.x, dz = z - f.z; return floor(dx * f.c + dz * f.s, -dx * f.s + dz * f.c, y, e); } }); };
  add([box], top, (u, v, y, e) => (ins(box, u, v, e) ? f.y - D : null));
  // out in the open the slack only counts for what is already below the sand
  add([Y, R], f.y + 3, (u, v, y, e) => { const k = y < f.y - 0.3 ? e : 0; if (ins(Y, u, v, k) && v <= Y[3] + 0.001) return f.y - D; if (ins([R[0], R[1], R[2] - 0.001, R[3]], u, v, k) && v <= R[3]) return f.y - D + B.P.deep * Math.max(0, v - R[2]) / (R[3] - R[2]); return ins(Y, u, v, k) ? f.y - D : null; });
}
/** The frame of the plot a home stands on: its middle, at street level, with +z to the street. */
export function plot(p) { const [u0, v0, u1, v1] = blockRect(p.d, p.i, p.j), c = toWorld(p.d, (u0 + u1) / 2, (v0 + v1) / 2, [0, 0]); return new Frame(c[0], c[1], p.d.ang + (p.side === 's' ? 0 : Math.PI), p.d.elev); }
