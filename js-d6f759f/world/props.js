// Geometry for everything that is drawn many times: trees, lamps, street clutter.
import * as THREE from 'three';
import { RNG, lerp } from '../core/util.js';
import { LEAF } from '../render/textures.js';
import { Frame, SolidBuf } from './builders.js';
import { lin, COL, PAL } from './buildings.js';

const F0 = new Frame(0, 0, 0, 0);
const solid = (draw) => { const b = new SolidBuf(); draw(b, F0); return b.geometry(); };

/** Lumpy ball used for tree crowns and rocks; darker underneath, sunlit on top. */
function blob(b, x, y, z, rx, ry, rz, col, rng, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, base = b.v, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    let nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i); const k = `${nx.toFixed(3)},${ny.toFixed(3)},${nz.toFixed(3)}`;
    let j = seen.get(k); if (j === undefined) { j = 0.86 + rng.next() * 0.3; seen.set(k, j); }
    const sh = 0.5 + 0.5 * (ny * 0.5 + 0.5) + (j - 1) * 0.5;
    b.p.push(x + nx * rx * j, y + ny * ry * j, z + nz * rz * j); b.n.push(nx, ny * 0.8 + 0.25, nz); b.t.push(col[0] * sh, col[1] * sh, col[2] * sh); b.ix.push(base + i);
  }
  b.v += p.count;
}
function trunk(b, h, r, col, bend = 0) { const n = 3; let px = 0; for (let i = 0; i < n; i++) { const t = (i + 1) / n, x = bend * t * t; b.beam(F0, px, h * i / n, 0, x, h * t, 0, r * (1 - t * 0.4), col); px = x; } }

/** Plants use a cut-out leaf atlas: solid parts sample one opaque texel. */
const plant = (draw) => {
  const b = new SolidBuf(); b.u = []; const pad = () => { while (b.u.length < b.v * 2) b.u.push(LEAF.solid[0], LEAF.solid[1]); };
  /** Leaf card. c centre, r/u half axes, n normal (or centre to bulge away from), uv atlas cell. */
  b.card = (c, r, u, cell, col, from, lo = 0.72, hi = 1.12) => { pad(); const k = [[-1, -1, cell[0], cell[1]], [1, -1, cell[2], cell[1]], [1, 1, cell[2], cell[3]], [-1, 1, cell[0], cell[3]]]; for (const [i, j, U, V] of k) { const p = [c[0] + r[0] * i + u[0] * j, c[1] + r[1] * i + u[1] * j, c[2] + r[2] * i + u[2] * j]; let nx = p[0] - from[0], ny = p[1] - from[1], nz = p[2] - from[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny = ny / l * 0.85 + 0.3; nz /= l; const q = lo + (hi - lo) * Math.min(1, Math.max(0, ny * 0.5 + 0.45)); b.p.push(...p); b.n.push(nx, ny, nz); b.t.push(col[0] * q, col[1] * q, col[2] * q); b.u.push(U, V); } b.ix.push(b.v, b.v + 1, b.v + 2, b.v, b.v + 2, b.v + 3); b.v += 4; };
  draw(b); pad(); return b.geometry();
};
/** Covers an ellipsoid with overlapping leaf cards around a dark core. */
function crown(b, x, y, z, rx, ry, rz, col, rng, n, size, core = 0.74) {
  if (core) { const c = col.map((v) => v * 0.52); blob(b, x, y, z, rx * core, ry * core, rz * core, c, rng, 0); } const from = [x, y - ry * 0.45, z];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, h = 1 - t * 1.72, r = Math.sqrt(Math.max(0, 1 - h * h)), a = i * 2.39996 + rng.next() * 0.5, d = [Math.cos(a) * r, h, Math.sin(a) * r], k = 0.86 + rng.next() * 0.16, c = [x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k];
    // card lies roughly tangent to the surface, randomly spun
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let A = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const l = Math.hypot(...A); A = A.map((v) => v / l); const B = [A[1] * d[2] - A[2] * d[1], A[2] * d[0] - A[0] * d[2], A[0] * d[1] - A[1] * d[0]], q = rng.range(0, 6.283), s = size * rng.range(0.85, 1.2), cs = Math.cos(q) * s, sn = Math.sin(q) * s, tip = rng.range(-0.45, 0.45), R = A.map((v, e) => v * cs + B[e] * sn + d[e] * tip * s * 0.6), U = A.map((v, e) => -v * sn + B[e] * cs + d[e] * tip * s * 0.5), g = rng.range(0.82, 1.18); b.card(c, R, U, LEAF.broad, col.map((v) => v * g), from); }
}
function broadleaf(seed, h, w, col, lo) {
  const rng = new RNG(seed), bark = lin('#6b523c');
  return plant((b) => {
    if (lo) { b.beam(F0, 0, 0, 0, 0, h * 0.5, 0, 0.2, bark); crown(b, 0, h * 0.7, 0, w * 0.86, h * 0.3, w * 0.86, col, rng, 11, w * 0.52, 0.8); return; }
    trunk(b, h * 0.55, 0.24, bark, rng.range(-0.3, 0.3)); for (let i = 0; i < 4; i++) { const a = i * 1.6 + rng.next(); b.beam(F0, 0, h * 0.34, 0, Math.cos(a) * w * 0.5, h * 0.6, Math.sin(a) * w * 0.5, 0.1, bark); }
    crown(b, 0, h * 0.73, 0, w * 0.66, h * 0.25, w * 0.66, col, rng, 16, w * 0.33); const m = 5; for (let i = 0; i < m; i++) { const a = i / m * 6.283 + rng.next() * 0.6, k = rng.range(0.88, 1.12); crown(b, Math.cos(a) * w * 0.54, h * rng.range(0.56, 0.74), Math.sin(a) * w * 0.54, w * rng.range(0.36, 0.46), h * rng.range(0.13, 0.17), w * rng.range(0.36, 0.46), col.map((v) => v * k), rng, 10, w * 0.3, 0.7); } crown(b, 0, h * 0.89, 0, w * 0.4, h * 0.12, w * 0.4, col.map((v) => v * 1.1), rng, 8, w * 0.28, 0.7);
  });
}
function pine(seed, h, w, lo, snow = 0) {
  const rng = new RNG(seed), bark = lin('#5a4433'), c = lin('#4d7d45').map((v) => lerp(v, 0.86, snow * 0.5)), white = (g) => { const k = rng.chance(0.72) ? snow : snow * 0.25; return c.map((v, i) => lerp(v * g, [0.9, 0.94, 1][i], k)); };
  return plant((b) => {
    b.beam(F0, 0, 0, 0, 0, h * 0.92, 0, 0.16, bark); const cone = (y0, y1, r, k, seg) => { const base = b.v; b.p.push(0, y1, 0); b.n.push(0, 1, 0); b.t.push(c[0] * k, c[1] * k, c[2] * k); for (let s = 0; s <= seg; s++) { const a = s / seg * 6.2832; b.p.push(Math.cos(a) * r, y0, Math.sin(a) * r); b.n.push(Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8); b.t.push(c[0] * k * 0.7, c[1] * k * 0.7, c[2] * k * 0.7); } for (let s = 0; s < seg; s++) b.ix.push(base, base + s + 2, base + s + 1); b.v += seg + 2; };
    cone(h * 0.2, h * 0.97, w * 0.42, 0.55, 7); const T = lo ? 4 : 9, per = lo ? 4 : 7;
    for (let i = 0; i < T; i++) { const t = i / T, y = h * (0.17 + t * 0.76), L = w * (1.02 - t * 0.86) * (lo ? 1.12 : 1), W = L * (lo ? 0.95 : 0.62); for (let k = 0; k < per; k++) { const a = (k + (i % 2) * 0.5) / per * 6.2832 + rng.range(-0.2, 0.2), cs = Math.cos(a), sn = Math.sin(a), dr = 0.22 + rng.next() * 0.22 - t * 0.25, l = L * rng.range(0.85, 1.12), g = rng.range(0.8, 1.2) * (0.78 + t * 0.4); b.card([cs * l * 0.5, y - dr * l * 0.5 + 0.2, sn * l * 0.5], [-sn * W * 0.5, 0, cs * W * 0.5], [cs * l * 0.5, -dr * l * 0.5, sn * l * 0.5], LEAF.pine, snow ? white(g) : c.map((v) => v * g), [0, y - L * 0.9, 0], 0.7, 1.2); } }
    b.card([0, h * 0.95, 0], [w * 0.17, 0, 0], [0, h * 0.09, 0], LEAF.pine, c, [0, 0, 0]); b.card([0, h * 0.95, 0], [0, 0, w * 0.17], [0, h * 0.09, 0], LEAF.pine, c, [0, 0, 0]);
  });
}
function palm(seed, h, lo) {
  const rng = new RNG(seed), bark = lin('#9a8060'), g = lin('#6f9a45'), bend = rng.range(0.6, 1.6);
  return plant((b) => {
    const n = lo ? 2 : 7; let px = 0, py = 0; for (let i = 0; i < n; i++) { const t = (i + 1) / n, x = bend * t * t; b.beam(F0, px, py, 0, x, h * t, 0, 0.21 - t * 0.07 + (i % 2) * 0.014, bark.map((v) => v * (i % 2 ? 0.86 : 1.05))); px = x; py = h * t; }
    const N = lo ? 8 : 15, S = lo ? 2 : 4;
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.2832 + rng.next() * 0.35, len = rng.range(2.9, 3.9), up = rng.range(-0.15, 1.05), c = Math.cos(a), s = Math.sin(a), tone = rng.range(0.82, 1.2) * (up < 0.1 ? 0.8 : 1), W = 0.95; let l = null;
      for (let q = 0; q <= S; q++) {
        const t = q / S, r = len * t, y = h + up * r * 0.6 - r * r * 0.165, P = [bend + c * r, y, s * r], U = lerp(LEAF.palm[0], LEAF.palm[2], t), Vm = (LEAF.palm[1] + LEAF.palm[3]) / 2, k1 = tone * (0.7 + t * 0.5), col = [g[0] * k1, g[1] * k1, g[2] * k1];
        if (l) for (const m of [-1, 1]) { while (b.u.length < b.v * 2) b.u.push(LEAF.solid[0], LEAF.solid[1]); const e = (Q, u, m0) => { b.p.push(Q[0] - s * W * m0, Q[1] - (m0 ? W * 0.4 : 0), Q[2] + c * W * m0); b.n.push(-s * m0 * 0.35 + c * 0.25, 0.9, c * m0 * 0.35 + s * 0.25); b.t.push(...col); b.u.push(u, m0 > 0 ? LEAF.palm[3] - 0.004 : m0 < 0 ? LEAF.palm[1] + 0.004 : Vm); }; e(l[0], l[1], 0); e(P, U, 0); e(P, U, m); e(l[0], l[1], m); b.ix.push(b.v, b.v + 1, b.v + 2, b.v, b.v + 2, b.v + 3); b.v += 4; }
        l = [P, U];
      }
    }
    if (!lo) for (let k = 0; k < 4; k++) blob(b, bend + Math.cos(k * 1.6) * 0.24, h - 0.2, Math.sin(k * 1.6) * 0.24, 0.15, 0.17, 0.15, lin('#8a6a34'), rng, 0);
  });
}
function shrub(seed, col, w, h) { const r = new RNG(seed); return plant((b) => { crown(b, 0, h * 0.5, 0, w, h * 0.55, w, col, r, 9, w * 0.72, 0.7); crown(b, w * 0.7, h * 0.35, w * 0.25, w * 0.6, h * 0.4, w * 0.6, col.map((v) => v * 1.1), r, 5, w * 0.5, 0.7); }); }
function tuft(seed, col) { const r = new RNG(seed); return plant((b) => { for (let i = 0; i < 3; i++) { const a = i * 1.05 + r.next() * 0.4, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55, x = r.range(-0.15, 0.15), z = r.range(-0.15, 0.15); b.card([x, 0.27, z], [c, 0, s], [0, 0.3, 0], LEAF.grass, col, [x, -1.6, z], 0.85, 1.1); } }); }
function cactus(seed) { const rng = new RNG(seed), g = lin('#5f8a4d'), h = rng.range(3, 5); return solid((b) => { b.cyl(F0, 0, 0, 0.3, 0.26, 0, h, 8, g); b.cyl(F0, 0, 0, 0.26, 0.05, h, h + 0.22, 8, g, false); for (let i = 0; i < 2 + rng.int(2); i++) { const a = i * 2.4 + rng.next(), y = h * rng.range(0.34, 0.6), c = Math.cos(a) * 0.9, s = Math.sin(a) * 0.9; b.beam(F0, 0, y, 0, c, y + 0.1, s, 0.17, g); b.cyl(F0, c, s, 0.19, 0.16, y - 0.05, y + rng.range(0.9, 1.7), 7, g); } }); }
function rock(seed) { const rng = new RNG(seed); return solid((b) => { blob(b, 0, 0.35, 0, 1.2, 0.85, 1, lin('#8d867c'), rng, 1); blob(b, 0.8, 0.2, 0.5, 0.6, 0.5, 0.6, lin('#857d72'), rng, 0); }); }

/** type -> { hi, lo?, mat, r: break speed or null } */
export const PROPS = {};
const D = COL.dark, S = COL.steel;
export function buildProps() {
  const leaf = { oak: lin('#72a045'), elm: lin('#85ae52'), maple: lin('#97b254') };
  const add = (k, hi, o = {}) => (PROPS[k] = { hi, lo: o.lo || null, mat: o.mat || 'prop', shadow: o.shadow !== false, breakAt: o.breakAt ?? null, near: o.near || false });
  const L = { mat: 'foliage' };
  add('oak', broadleaf(1, 8.6, 3.9, leaf.oak), { ...L, lo: broadleaf(1, 8.6, 3.9, leaf.oak, true) });
  add('elm', broadleaf(2, 9.8, 2.9, leaf.elm), { ...L, lo: broadleaf(2, 9.8, 2.9, leaf.elm, true) });
  add('maple', broadleaf(3, 7.2, 3.1, leaf.maple), { ...L, lo: broadleaf(3, 7.2, 3.1, leaf.maple, true) });
  add('pine', pine(4, 12.5, 2.9), { ...L, lo: pine(4, 12.5, 2.9, true) });
  add('pineS', pine(4, 12.5, 2.9, false, 0.85), { ...L, lo: pine(4, 12.5, 2.9, true, 0.85) });
  add('palm', palm(5, 8.8), { ...L, lo: palm(5, 8.8, true) });
  add('dead', solid((b) => { const c = lin('#5b5048'); trunk(b, 4.6, 0.2, c, 0.6); for (let i = 0; i < 6; i++) { const a = i * 1.9; b.beam(F0, 0.3, 2 + i * 0.4, 0, 0.3 + Math.cos(a) * 1.5, 3.4 + i * 0.5, Math.sin(a) * 1.5, 0.06, c); } }));
  add('cactus', cactus(6)); add('rock', rock(7)); add('rockRed', (() => { const g = rock(9), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 1.5, c.getY(i) * 0.9, c.getZ(i) * 0.55); return g; })());
  add('bush', shrub(3, lin('#6f9c46'), 0.8, 1.1), { ...L, near: true });
  add('scrub', shrub(4, lin('#a5a26a'), 0.62, 0.75), { ...L, near: true });
  add('tuft', tuft(8, lin('#8fae58')), { ...L, near: true, shadow: false });
  add('hedge', solid((b) => { b.box(F0, 0, 0, 1.5, 0.42, 0, 1.25, lin('#4d7a35')); b.box(F0, 0, 0, 1.42, 0.34, 1.25, 1.34, lin('#5f8f42')); }), { breakAt: 5 });
  add('picket', solid((b) => { for (let i = 0; i < 9; i++) b.box(F0, -1.33 + i * 0.333, 0, 0.06, 0.02, -0.5, 0.95, COL.white); b.box(F0, 0, -0.03, 1.5, 0.02, 0.25, 0.34, COL.white); b.box(F0, 0, -0.03, 1.5, 0.02, 0.7, 0.78, COL.white); }), { breakAt: 3, near: true });
  add('fence', solid((b) => { b.cyl(F0, -1.5, 0, 0.05, 0.05, -0.6, 2.3, 5, S); b.box(F0, 0, 0, 1.5, 0.02, 2.2, 2.27, S); b.box(F0, 0, 0, 1.5, 0.02, 0.08, 0.14, S); for (let i = 0; i < 12; i++) b.box(F0, -1.4 + i * 0.255, 0, 0.012, 0.012, -0.4, 2.2, S); }), { breakAt: 6, near: true, mat: 'solid' });
  add('lamp', solid((b) => { b.cyl(F0, 0, 0, 0.14, 0.08, 0, 7.6, 7, D, false); b.cyl(F0, 0, 0, 0.22, 0.16, -0.6, 0.7, 7, D); b.beam(F0, 0, 7.4, 0, 0, 8.1, 2.1, 0.055, D); b.box(F0, 0, 2.35, 0.17, 0.42, 8.02, 8.16, D, true); }), { breakAt: 7 });
  add('lampS', solid((b) => { b.cyl(F0, 0, 0, 0.1, 0.06, 0, 4.4, 7, D, false); b.cyl(F0, 0, 0, 0.17, 0.12, -0.6, 0.5, 7, D); b.cyl(F0, 0, 0, 0.24, 0.05, 4.9, 5.15, 7, D); }), { breakAt: 6 });
  add('hydrant', solid((b) => { const c = lin('#e0552d'); b.cyl(F0, 0, 0, 0.16, 0.14, 0, 0.62, 8, c); b.cyl(F0, 0, 0, 0.17, 0.04, 0.62, 0.8, 8, c); b.beam(F0, -0.26, 0.45, 0, 0.26, 0.45, 0, 0.07, c); }), { breakAt: 5, near: true });
  add('bin', solid((b) => { b.cyl(F0, 0, 0, 0.3, 0.34, 0, 0.95, 9, lin('#3c5a4a')); b.cyl(F0, 0, 0, 0.36, 0.3, 0.95, 1.08, 9, D); }), { breakAt: 2, near: true });
  add('bench', solid((b) => { for (const x of [-0.75, 0.75]) b.box(F0, x, 0, 0.05, 0.24, 0, 0.44, D); for (let i = 0; i < 3; i++) b.box(F0, 0, -0.16 + i * 0.17, 0.95, 0.065, 0.44, 0.49, COL.wood, true); for (let i = 0; i < 2; i++) b.box(F0, 0, -0.27, 0.95, 0.025, 0.62 + i * 0.18, 0.75 + i * 0.18, COL.wood); }), { breakAt: 4, near: true });
  add('mailbox', solid((b) => { const c = lin('#2d5f8f'); b.box(F0, 0, 0, 0.27, 0.25, 0.18, 1.05, c); b.cyl(F0, 0, 0, 0.27, 0.2, 1.05, 1.2, 8, c); for (const x of [-0.2, 0.2]) b.box(F0, x, 0, 0.03, 0.2, 0, 0.18, D); }), { breakAt: 5, near: true });
  // indoors
  add('pane', solid((b) => { b.quad(F0, [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], [0.62, 0.8, 0.86]); }), { mat: 'glass', shadow: false });
  add('lid', solid((b) => { b.box(F0, 0, 0, 0.5, 0.5, 0, 1, [0.62, 0.8, 0.86]); }), { mat: 'glass', shadow: false });
  add('cashpile', solid((b) => { const g = lin('#6f9a62'), w = lin('#e9efe2'); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const h = 0.3 + ((i * 7 + j * 5) % 3) * 0.09, x = -0.5 + i * 0.335, z = -0.24 + j * 0.24; b.box(F0, x, z, 0.155, 0.11, 0, h, g); b.box(F0, x, z, 0.05, 0.112, 0, h + 0.004, w); } }), { near: true });
  add('goldpile', solid((b) => { const g = lin('#e8b13a'); for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) for (let j = 0; j < 2; j++) b.box(F0, -0.42 + y * 0.13 + i * 0.27, -0.17 + j * 0.34, 0.12, 0.15, y * 0.13, y * 0.13 + 0.12, g); }), { near: true });
  add('depot', solid((b) => { const s = lin('#a9b1b6'), k = lin('#d9a441'); b.box(F0, 0, 0, 0.83, 0.05, 0, 2.2, D); for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { b.box(F0, -0.66 + i * 0.33, 0.06, 0.15, 0.015, 0.04 + j * 0.31, 0.31 + j * 0.31, s); b.box(F0, -0.6 + i * 0.33, 0.08, 0.02, 0.012, 0.16 + j * 0.31, 0.2 + j * 0.31, k); } }), { near: true });
  add('vaultdoor', solid((b) => { const s = lin('#9aa3a9'), k = lin('#d9a441'), r = 1.24; const ring = (r0, r1, z0, z1, c) => { for (let i = 0; i < 28; i++) { const p = i / 28 * 6.2832, q = (i + 1) / 28 * 6.2832, P = (a, R, z) => [Math.cos(a) * R, Math.sin(a) * R, z]; b.quad(F0, [...P(p, r1, z1), ...P(q, r1, z1), ...P(q, r0, z1), ...P(p, r0, z1)], c); b.quad(F0, [...P(p, r1, z1), ...P(p, r1, z0), ...P(q, r1, z0), ...P(q, r1, z1)], c); b.quad(F0, [...P(q, r1, z0), ...P(p, r1, z0), ...P(p, r0, z0), ...P(q, r0, z0)], c); } }; ring(0, r, -0.18, 0.1, s); ring(r - 0.16, r + 0.1, -0.02, 0.16, lin('#7d868c')); ring(0, 0.34, 0.1, 0.2, lin('#7d868c')); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; b.beam(F0, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.09, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.16, 0.05, k); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; b.beam(F0, 0, 0, 0.24, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.24, 0.028, k); b.beam(F0, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.2, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.3, 0.045, k); } }));
  add('shutter', solid((b) => { for (let i = 0; i < 14; i++) b.box(F0, 0, (i % 2) * 0.03, 0.5, 0.03, i / 14, (i + 1) / 14, i % 2 ? lin('#b9c0c2') : lin('#a3abae'), true); }));
  // things worth carrying out of somebody else's house
  const N = { near: true }, ink = lin('#17181b'), gold = lin('#e8b13a'), scr = lin('#1d4f7a');
  add('tv', solid((b) => { b.box(F0, 0, 0, 0.68, 0.03, 0.1, 0.9, ink); b.quad(F0, [-0.65, 0.13, 0.034, 0.65, 0.13, 0.034, 0.65, 0.87, 0.034, -0.65, 0.87, 0.034], scr); b.quad(F0, [-0.65, 0.5, 0.036, 0.1, 0.87, 0.036, -0.2, 0.87, 0.036, -0.65, 0.65, 0.036], lin('#2f6d9c')); b.box(F0, 0, 0, 0.05, 0.04, 0, 0.12, ink); b.box(F0, 0, 0.02, 0.28, 0.12, 0, 0.02, ink); }), N);
  add('laptop', solid((b) => { const c = lin('#aab1b6'); b.box(F0, 0, 0, 0.19, 0.13, 0, 0.02, c); b.quad(F0, [-0.16, 0.022, 0.06, 0.16, 0.022, 0.06, 0.16, 0.022, -0.09, -0.16, 0.022, -0.09], ink); b.beam(F0, -0.19, 0.02, -0.13, -0.19, 0.25, -0.2, 0.008, c); b.beam(F0, 0.19, 0.02, -0.13, 0.19, 0.25, -0.2, 0.008, c); b.quad(F0, [-0.18, 0.025, -0.128, 0.18, 0.025, -0.128, 0.18, 0.25, -0.198, -0.18, 0.25, -0.198], lin('#3f9fd8')); b.quad(F0, [0.19, 0.02, -0.135, -0.19, 0.02, -0.135, -0.19, 0.26, -0.21, 0.19, 0.26, -0.21], c); }), N);
  add('jewelbox', solid((b) => { const w = lin('#6b2a2f'); b.box(F0, 0, 0, 0.15, 0.1, 0, 0.1, w); b.quad(F0, [-0.15, 0.1, -0.1, 0.15, 0.1, -0.1, 0.15, 0.27, -0.17, -0.15, 0.27, -0.17], lin('#c98aa0')); b.quad(F0, [0.15, 0.1, -0.105, -0.15, 0.1, -0.105, -0.15, 0.27, -0.175, 0.15, 0.27, -0.175], w); for (let i = 0; i < 12; i++) b.box(F0, -0.11 + (i % 4) * 0.073, -0.06 + ((i / 4) | 0) * 0.06, 0.022, 0.02, 0.1, 0.115 + (i % 3) * 0.012, i % 3 ? gold : lin('#eef3f5')); }), N);
  add('console', solid((b) => { b.box(F0, 0, 0, 0.17, 0.13, 0, 0.06, ink); b.box(F0, 0, 0, 0.175, 0.03, 0.02, 0.066, lin('#5effb1')); for (const k of [-0.32, 0.3]) { b.box(F0, k, 0.08, 0.075, 0.045, 0, 0.035, lin('#e9ebec')); b.box(F0, k, 0.08, 0.02, 0.02, 0.035, 0.05, ink); } }), N);
  add('guitar', solid((b) => { const c = lin('#d8641f'), d = lin('#5a2a12'); b.cyl(F0, 0, 0, 0.2, 0.2, 0.02, 0.1, 14, c); b.cyl(F0, 0, -0.27, 0.15, 0.15, 0.02, 0.1, 14, c); b.cyl(F0, 0, -0.12, 0.05, 0.05, 0.1, 0.104, 10, ink); b.box(F0, 0, -0.68, 0.03, 0.38, 0.07, 0.115, d); b.box(F0, 0, -1.12, 0.045, 0.08, 0.07, 0.11, ink); }), N);
  add('parcel', solid((b) => { const c = [0.62, 0.43, 0.25]; b.box(F0, 0, 0, 0.3, 0.24, 0, 0.42, c); b.box(F0, 0, 0, 0.035, 0.243, 0, 0.424, [0.8, 0.66, 0.42]); b.box(F0, 0.15, 0.242, 0.08, 0.003, 0.2, 0.32, [1, 1, 1]); }), N);
  add('piggy', solid((b) => { const c = lin('#f08aa8'), r = new RNG(5); blob(b, 0, 0.14, 0, 0.17, 0.12, 0.12, c, r, 1); b.cyl(F0, 0.17, 0, 0.045, 0.045, 0.11, 0.17, 8, c); for (const x of [-0.09, 0.08]) for (const z of [-0.06, 0.06]) b.box(F0, x, z, 0.025, 0.025, 0, 0.07, c); b.box(F0, 0, 0, 0.04, 0.008, 0.25, 0.262, ink); }), N);
  add('jar', solid((b) => { b.cyl(F0, 0, 0, 0.085, 0.085, 0, 0.13, 12, gold); b.cyl(F0, 0, 0, 0.09, 0.09, 0.13, 0.21, 12, lin('#8fb48a')); b.cyl(F0, 0, 0, 0.07, 0.07, 0.21, 0.24, 12, lin('#c43a31')); }), N);
  add('idol', solid((b) => { const g = lin('#f0b52a'), d = lin('#a87412'); b.box(F0, 0, 0, 0.12, 0.09, 0, 0.06, ink); b.cyl(F0, 0, 0, 0.09, 0.13, 0.06, 0.34, 10, g); b.box(F0, 0, 0.02, 0.17, 0.09, 0.34, 0.66, g); b.box(F0, 0, 0.1, 0.13, 0.03, 0.38, 0.5, d); for (const x of [-0.07, 0.07]) b.box(F0, x, 0.1, 0.035, 0.03, 0.54, 0.6, lin('#1f7a78')); b.box(F0, 0, 0.12, 0.025, 0.03, 0.46, 0.58, g); for (let i = -2; i < 3; i++) b.box(F0, i * 0.07, 0, 0.022, 0.03, 0.66, 0.82 - Math.abs(i) * 0.045, i % 2 ? d : g); }), N);
  // on the pavement
  add('vend', solid((b) => { const c = lin('#7a2bd6'), y = lin('#ffd23f'); b.box(F0, 0, 0, 0.5, 0.4, 0.05, 1.9, c); b.box(F0, -0.1, 0.405, 0.34, 0.008, 0.62, 1.55, lin('#cfe9ff')); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) b.box(F0, -0.36 + j * 0.13, 0.415, 0.04, 0.008, 0.68 + i * 0.22, 0.83 + i * 0.22, [lin('#d8202c'), lin('#1f9a5a'), y, lin('#2b7bd6')][(i + j) % 4]); b.box(F0, 0, 0.405, 0.46, 0.008, 1.6, 1.84, y); b.box(F0, 0.37, 0.41, 0.08, 0.012, 0.9, 1.3, ink); b.box(F0, 0.37, 0.424, 0.05, 0.004, 1.16, 1.26, lin('#5effb1')); b.box(F0, -0.1, 0.41, 0.3, 0.012, 0.2, 0.42, ink);
    // the back and the sides: a big cherry can, so that you know from the road what it is
    const can = (f, s) => { const red = lin('#d8202c'), tin = lin('#dfe5e8'); b.box(f, 0, 0, 0.26 * s, 0.006, 0.46, 1.42, red); b.box(f, 0, 0, 0.22 * s, 0.009, 0.4, 0.46, tin); b.box(f, 0, 0, 0.22 * s, 0.009, 1.42, 1.48, tin); b.box(f, 0, 0, 0.26 * s, 0.01, 0.86, 0.96, tin); b.box(f, 0.09 * s, 0, 0.055 * s, 0.012, 1.08, 1.2, y); b.box(f, -0.07 * s, 0, 0.055 * s, 0.012, 1.02, 1.14, y); }, back = F0.child(0, -0.404, Math.PI); b.box(back, 0, 0, 0.46, 0.006, 1.6, 1.84, y); for (let i = 0; i < 3; i++) b.box(back, 0, 0, 0.36, 0.008, 0.14 + i * 0.07, 0.17 + i * 0.07, ink); can(back, 1); for (const e of [-1, 1]) { const f = F0.child(e * 0.504, 0, e * -Math.PI / 2); b.box(f, 0, 0, 0.36, 0.006, 1.6, 1.84, y); can(f, 0.85); } }), { breakAt: 8, near: true });
  add('cashbox', solid((b) => { const c = lin('#12352b'), g = lin('#e8d9a8'); b.box(F0, 0, 0, 0.42, 0.36, 0, 1.62, c); b.box(F0, 0, 0.02, 0.46, 0.4, 1.62, 1.95, g); b.box(F0, 0, 0.43, 0.3, 0.006, 1.7, 1.87, c); b.box(F0, 0, 0.365, 0.24, 0.01, 1.08, 1.42, lin('#3fc4ff')); b.box(F0, 0, 0.42, 0.26, 0.07, 0.9, 0.96, lin('#8d969b'), true); b.box(F0, 0, 0.365, 0.2, 0.012, 0.66, 0.74, ink); b.box(F0, 0.31, 0.365, 0.04, 0.012, 1.2, 1.4, ink);
    // a dollar sign on the other three sides
    for (const [x, z, a, k] of [[0, -0.364, Math.PI, 1], [0.424, 0, -Math.PI / 2, 0.86], [-0.424, 0, Math.PI / 2, 0.86]]) { const f = F0.child(x, z, a), q = (u, v0, v1, w) => b.box(f, u * k, 0, w * k, 0.006, v0, v1, g); q(0, 0.42, 0.5, 0.2); q(0.14, 0.5, 0.72, 0.06); q(0, 0.72, 0.8, 0.2); q(-0.14, 0.8, 1.02, 0.06); q(0, 1.02, 1.1, 0.2); q(0, 0.32, 0.42, 0.035); q(0, 1.1, 1.2, 0.035); } }), { breakAt: 9, near: true });
  add('newsbox', solid((b) => { [lin('#c8402f'), lin('#e0a030')].forEach((c, i) => { b.box(F0, -0.3 + i * 0.6, 0, 0.25, 0.22, 0.1, 1.05, c); b.box(F0, -0.3 + i * 0.6, 0, 0.2, 0.17, -0.05, 0.1, D); b.box(F0, -0.3 + i * 0.6, 0.225, 0.18, 0.01, 0.6, 0.95, D); }); }), { breakAt: 3, near: true });
  add('meter', solid((b) => { b.cyl(F0, 0, 0, 0.035, 0.035, 0, 1.05, 6, S); b.box(F0, 0, 0, 0.09, 0.07, 1.05, 1.36, D, true); }), { breakAt: 3, near: true });
  add('busstop', solid((b) => { const g = lin('#a9c4cc'); for (const x of [-1.8, 1.8]) for (const z of [-0.6, 0.6]) b.box(F0, x, z - 0.1, 0.05, 0.05, 0, 2.45, D); b.box(F0, 0, -0.1, 2, 0.85, 2.45, 2.56, D, true); b.box(F0, 0, -0.68, 1.75, 0.02, 0.3, 2.3, g); b.box(F0, 0, -0.42, 1.4, 0.2, 0.42, 0.5, COL.wood, true); b.box(F0, 1.78, -0.1, 0.05, 0.55, 0.4, 2.2, lin('#e8505b')); }));
  add('dumpster', solid((b) => { const c = lin('#3d6b4b'); b.box(F0, 0, 0, 1, 0.62, 0.12, 1.2, c); b.box(F0, 0, 0, 1.04, 0.66, 1.2, 1.3, D); for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) b.box(F0, x, z, 0.08, 0.08, 0, 0.14, D); }));
  add('crate', solid((b) => { b.box(F0, 0, 0, 0.6, 0.6, 0, 1.2, COL.wood); for (const x of [-0.56, 0.56]) { b.box(F0, x, 0, 0.06, 0.63, 0, 1.22, lin('#7d5636')); b.box(F0, 0, x, 0.63, 0.06, 0, 1.22, lin('#7d5636')); } }), { breakAt: 6, near: true });
  add('barrel', solid((b) => { b.cyl(F0, 0, 0, 0.3, 0.3, 0, 0.9, 10, COL.red); b.cyl(F0, 0, 0, 0.32, 0.32, 0.28, 0.32, 10, D, false); b.cyl(F0, 0, 0, 0.32, 0.32, 0.6, 0.64, 10, D, false); }), { breakAt: 5, near: true });
  add('container', solid((b) => { const w = [1, 1, 1]; b.box(F0, 0, 0, 6.05, 1.22, 0, 2.59, w, true); for (let i = -11; i <= 11; i++) for (const s of [-1, 1]) b.box(F0, i * 0.52, s * 1.23, 0.13, 0.025, 0.15, 2.45, [0.78, 0.78, 0.78]); for (const x of [-6.02, 6.02]) for (const z of [-1.2, 1.2]) b.box(F0, x, z, 0.08, 0.08, 0, 2.6, [0.6, 0.6, 0.6]); for (const z of [-0.5, 0.5]) b.box(F0, 6.07, z, 0.02, 0.03, 0.2, 2.4, [0.5, 0.5, 0.5]); }), { lo: solid((b) => { b.box(F0, 0, 0, 6.05, 1.22, 0, 2.59, [0.92, 0.92, 0.92], true); }) });
  add('wreck', solid((b) => { b.box(F0, 0, 0, 0.92, 2.1, 0.25, 0.8, [1, 1, 1], true); b.box(F0, 0, -0.2, 0.75, 1, 0.8, 1.2, [0.72, 0.72, 0.72]); b.box(F0, 0, -0.2, 0.77, 0.86, 0.84, 1.12, [0.06, 0.06, 0.07]); b.box(F0, 0.3, 1.5, 0.4, 0.5, 0.8, 0.9, [0.4, 0.25, 0.16]); }));
  add('cone', solid((b) => { b.box(F0, 0, 0, 0.2, 0.2, 0, 0.04, lin('#e8642a')); b.cyl(F0, 0, 0, 0.14, 0.03, 0.04, 0.62, 8, lin('#f0702c')); b.cyl(F0, 0, 0, 0.105, 0.075, 0.28, 0.42, 8, COL.white, false); }), { breakAt: 1, near: true });
  add('barrier', solid((b) => { b.box(F0, 0, 0, 1.2, 0.16, 0, 0.32, COL.conc); b.box(F0, 0, 0, 1.2, 0.09, 0.32, 0.86, COL.conc); b.box(F0, 0, 0.1, 0.5, 0.005, 0.5, 0.66, lin('#e8642a')); }));
  add('umbrella', solid((b) => { b.cyl(F0, 0, 0, 0.03, 0.03, 0, 2.3, 5, COL.white, false); b.cyl(F0, 0, 0, 1.45, 0.03, 1.95, 2.45, 10, [1, 1, 1], false); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; b.beam(F0, 0, 2.42, 0, Math.cos(a) * 1.42, 1.97, Math.sin(a) * 1.42, 0.04, COL.white); } }), { breakAt: 1, near: true, mat: 'solid' });
  add('lounger', solid((b) => { b.box(F0, 0, 0.1, 0.32, 0.75, 0.28, 0.35, [1, 1, 1], true); b.beam(F0, 0, 0.35, -0.62, 0, 0.78, -1.05, 0.3, [1, 1, 1]); for (const x of [-0.28, 0.28]) for (const z of [-0.5, 0.75]) b.box(F0, x, z, 0.03, 0.03, 0, 0.3, COL.white); }), { breakAt: 1, near: true });
  add('hay', solid((b) => { const c = lin('#d9b45a'); const n = 12; for (let i = 0; i < n; i++) { const p = i / n * 6.2832, q = (i + 1) / n * 6.2832; b.quadP([-0.75, 0.75 + Math.sin(p) * 0.75, Math.cos(p) * 0.75, 0.75, 0.75 + Math.sin(p) * 0.75, Math.cos(p) * 0.75, 0.75, 0.75 + Math.sin(q) * 0.75, Math.cos(q) * 0.75, -0.75, 0.75 + Math.sin(q) * 0.75, Math.cos(q) * 0.75].map((v, k) => (k % 3 === 0 ? -v : v)), c.map((v) => v * (0.85 + (i % 2) * 0.2))); for (const s of [-1, 1]) { const o = b.v; b.p.push(s * 0.75, 0.75, 0, s * 0.75, 0.75 + Math.sin(p) * 0.75, Math.cos(p) * 0.75, s * 0.75, 0.75 + Math.sin(q) * 0.75, Math.cos(q) * 0.75); for (let k = 0; k < 3; k++) { b.n.push(s, 0, 0); b.t.push(...c.map((v) => v * 0.8)); } b.ix.push(...(s > 0 ? [o, o + 2, o + 1] : [o, o + 1, o + 2])); b.v += 3; } } }), { near: true });
  add('signal', solid((b) => { b.cyl(F0, 0, 0, 0.12, 0.09, 0, 6, 7, D, false); b.beam(F0, 0, 5.8, 0, -4.6, 6.1, 0, 0.06, D); for (const x of [-4.2, -0.02]) { const y = x < -1 ? 5.1 : 2.6; b.box(F0, x, x < -1 ? 0 : 0.26, 0.19, 0.13, y, y + 1.05, D, true); } }), { breakAt: 8 });
  add('tent', solid((b) => { const c = lin('#e07a3a'), dim = (k) => c.map((v) => v * k), night = lin('#120e0c'), top = 1.55; b.quadP([-1.45, 0, 1.25, 1.45, 0, 1.25, 1.45, top, 0, -1.45, top, 0], c); b.quadP([1.45, 0, -1.25, -1.45, 0, -1.25, -1.45, top, 0, 1.45, top, 0], dim(0.9)); b.quadP([-1.45, 0, -1.25, -1.45, 0, 1.25, -1.45, top, 0, -1.45, top, 0], dim(0.7));
    b.quadP([1.3, 0, 1.2, 1.3, 0, -1.2, 1.3, top * 0.96, 0, 1.3, top * 0.96, 0], night); b.quadP([1.45, 0, 1.25, 1.45, 0, 0.5, 1.45, top, 0, 1.45, top, 0], dim(0.78)); b.quadP([1.45, 0, -0.5, 1.45, 0, -1.25, 1.45, top, 0, 1.45, top, 0], dim(0.78)); b.beam(F0, -1.7, top + 0.02, 0, 1.7, top + 0.02, 0, 0.03, D); for (const x of [-1.45, 1.45]) for (const z of [-1, 1]) b.beam(F0, x, top * 0.7, z * 0.4, x * 1.5, 0, z * 1.9, 0.012, COL.white); b.box(F0, 0, 0, 1.5, 1.32, 0, 0.04, dim(0.4)); }), { near: true });
  // round lamp heads and beacons share one tiny mesh
  PROPS.bulb = { hi: solid((b) => b.box(F0, 0, 0, 0.5, 0.5, -0.5, 0.5, [1, 1, 1], true)), mat: 'glow', shadow: false, near: false, lo: null, breakAt: null };
  PROPS.pool = { hi: (() => { const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); return g; })(), mat: 'pool', shadow: false, near: false, lo: null, breakAt: null };
  return PROPS;
}
