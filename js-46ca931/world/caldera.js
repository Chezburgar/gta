// The room inside Mount Cinder: a drivable tunnel from a harmless-looking power station at the end of the summit
// road down to a hall beside the lava lake, with somebody's bank in it. This file is only the place: its shape, its
// walls and its light. Who works there and what happens to them is in game/caldera.js.
import * as THREE from 'three';
import { RNG, noise2, lerp, clamp } from '../core/util.js';
import { hollows, deep as sunk } from './collide.js';
import { Frame, SolidBuf } from './builders.js';
import { lin } from './buildings.js';

export const TOP = 707.4, DECK = 668, LAVA = 666, HW = 3.75, TH = 5.2;
/** The hall, the vault behind its west wall, the terrace on the lava side and the helipad out on the lake. */
export const HALL = { x0: 1457, x1: 1523, z0: -1788, z1: -1714, y1: 688 }, VAULT = { x0: 1436, x1: 1455, z0: -1761, z1: -1741, y1: 675 }, DOOR = { x: 1455.6, z: -1751, r: 2.1 }, TERRACE = { x0: 1523, x1: 1550, z0: -1764, z1: -1736, y1: 676 }, PAD = { x0: 1549, x1: 1582, z0: -1762, z1: -1738 }, LAKE = { x: 1650, z: -1750, r: 124 };
export const CANAL = { x0: 1485, x1: 1495, bed: 662.4 };
/** Bridges over the canal: middle and half width. */
export const BRIDGES = [[-1772, 4.2], [-1731, 2.2]];
/** Balconies with the two key switches: floor plate, foot of the stairs and their top. */
export const BALCONY = [
  { x0: 1457, x1: 1468, z0: -1788, z1: -1779, y: 674, foot: [1459, -1766.6], top: [1459, -1779.2], key: [1459, -1786.9], look: [1459, -1783] },
  { x0: 1512, x1: 1523, z0: -1723, z1: -1714, y: 674, foot: [1521, -1735.4], top: [1521, -1722.8], key: [1521, -1715.1], look: [1521, -1719] },
];
export const GATE = { x: 1358.4, z: -1710 };
/** Where the reinforcements come from: a steel door in the south wall of the hall. */
export const BARRACKS = { x: 1474, z: -1714, w: 3.4, h: 3 };
/** Cells of the ground mesh that are left out: [x0, z0, x1, z1]. */
export const HOLES = [[1356, -1716, 1368, -1704], [1536, -1764, 1548, -1736]];
export const LOT = { x0: 1332, z0: -1874, x1: 1774, z1: -1626 };

// ---------------------------------------------------------------- the tunnel
const R = 14, Q = Math.PI / 2;
const LEGS = [
  { x: 1356, z: -1710, dx: 1, dz: 0, l: 69 }, { cx: 1425, cz: -1724, a: [0, 1], b: [1, 0], g: 1, l: R * Q },
  { x: 1439, z: -1724, dx: 0, dz: -1, l: 82 }, { cx: 1453, cz: -1806, a: [-1, 0], b: [0, -1], g: -1, l: R * Q },
  { x: 1453, z: -1820, dx: 1, dz: 0, l: 48 }, { cx: 1501, cz: -1806, a: [0, -1], b: [1, 0], g: -1, l: R * Q },
  { x: 1515, z: -1806, dx: 0, dz: 1, l: 18 },
];
let len = 0; for (const l of LEGS) { l.s = len; len += l.l; }
export const LONG = len;
const S0 = 13, S1 = LONG - 6, EASE = 12, GRADE = (TOP - DECK) / (S1 - S0 - EASE);
/** Height of the road s metres down the tunnel. */
export function down(s) { const D = S1 - S0, u = clamp(s - S0, 0, D); return TOP - (u < EASE ? GRADE * u * u / (2 * EASE) : u < D - EASE ? GRADE * (u - EASE / 2) : GRADE * (D - EASE) - GRADE * (D - u) * (D - u) / (2 * EASE)); }
/** Middle of the road s metres down: x, z and the way it goes. */
export function along(s, o = {}) {
  let l = LEGS[0]; for (const q of LEGS) if (s >= q.s) l = q; const t = s - l.s;
  if (l.a) { const c = Math.cos(t / R), n = Math.sin(t / R); o.x = l.cx + R * (l.a[0] * c + l.b[0] * n); o.z = l.cz + R * (l.a[1] * c + l.b[1] * n); o.dx = -l.a[0] * n + l.b[0] * c; o.dz = -l.a[1] * n + l.b[1] * c; } else { o.x = l.x + l.dx * t; o.z = l.z + l.dz * t; o.dx = l.dx; o.dz = l.dz; }
  o.y = down(s); return o;
}
const sq = { s: 0, q: 0 };
/** Nearest point of the tunnel: s metres down, q metres to the right of the middle. Null when further off than w. Shared result. */
export function tube(x, z, w = HW, y = null) {
  let best = 1e9; for (const l of LEGS) {
    let s, q; if (l.a) { const X = x - l.cx, Z = z - l.cz, a = X * l.a[0] + Z * l.a[1], b = X * l.b[0] + Z * l.b[1]; if (a < 0 || b < 0) continue; q = (Math.hypot(X, Z) - R) * l.g; s = l.s + R * Math.atan2(b, a); } else { const X = x - l.x, Z = z - l.z; s = X * l.dx + Z * l.dz; q = Z * l.dx - X * l.dz; if (s < 0 || s > l.l) continue; s += l.s; }
    if (Math.abs(q) > w || (y !== null && Math.abs(down(s) - y) > 8) || Math.abs(q) >= best) continue; best = Math.abs(q); sq.s = s; sq.q = q;
  }
  return best < 1e9 ? sq : null;
}
const within = (r, x, z, e) => x > r.x0 - e && x < r.x1 + e && z > r.z0 - e && z < r.z1 + e;
export const inCanal = (x, z) => x > CANAL.x0 && x < CANAL.x1 && z > HALL.z0 && z < HALL.z1;
/** Which part of the place a point is in: 'hall', 'vault', 'terrace', 'tunnel', 'pad' or null. */
export function whereIn(x, y, z, e = 0) {
  if (x < 1354 || x > PAD.x1 || z < -1842 || z > -1700 || y > 718 || y < 655) return null;
  if (within(HALL, x, z, e) && y < HALL.y1 + e) return 'hall'; if (x > VAULT.x0 - e && x < HALL.x0 && z > VAULT.z0 - e && z < VAULT.z1 + e && y < VAULT.y1 + e && (x < VAULT.x1 + e || Math.abs(z - DOOR.z) < DOOR.r + e)) return 'vault';
  if (x >= HALL.x1 && x < TERRACE.x1 && z > TERRACE.z0 - e && z < TERRACE.z1 + e && y < TERRACE.y1 + e) return 'terrace'; if (within(PAD, x, z, 0) && y > DECK - 1 && y < DECK + 9) return 'pad';
  const t = tube(x, z, HW + e, y); if (t) { const f = down(t.s); if (y > f - 3 && y < f + TH + e) return 'tunnel'; } return null;
}
hollows.push({ x0: 1354, z0: -1842, x1: TERRACE.x1, z1: -1700, y0: 655, y1: 718, floor(x, z, y, e) { const w = whereIn(x, y, z, e); return w === null || w === 'pad' ? null : w === 'tunnel' ? down(sq.s) : w === 'hall' && inCanal(x, z) ? CANAL.bed : DECK; } });

// ---------------------------------------------------------------- meshes with their light baked in
const WARM = [1, 0.76, 0.46], COOL = [0.72, 0.86, 1], HOT = [1, 0.3, 0.05], ROCK = lin('#5d5560'), ROCK2 = lin('#7a6a66'), CONC = lin('#8d8a84'), STEEL = lin('#5c646b'), INK = lin('#1b1c20'), GOLD = lin('#e2a93a'), MARBLE = lin('#efe8db'), BLACK = lin('#2a262b'), HAZ = lin('#ffc21a'), RED = lin('#8d1f22'), WOOD = lin('#8a5a34'), GREEN = lin('#2f5a44');
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
/** Solid shapes with baked lamp light in aL (rgb) and how much stone grain shows in aL.a. */
class CaveBuf extends SolidBuf {
  constructor() { super(); this.L = []; this.lamps = []; this.amb = [0.05, 0.045, 0.05]; this.k = 0.25; this.hot = 0; }
  /** Triangle that faces the point (rx, ry, rz). */
  tri(a, b, c, col, rx, ry, rz) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return; nx /= l; ny /= l; nz /= l; const f = nx * (rx - a[0]) + ny * (ry - a[1]) + nz * (rz - a[2]) < 0; if (f) { nx = -nx; ny = -ny; nz = -nz; }
    for (const p of f ? [a, c, b] : [a, b, c]) { this.p.push(p[0], p[1], p[2]); this.n.push(nx, ny, nz); this.t.push(col[0], col[1], col[2]); } this.ix.push(this.v, this.v + 1, this.v + 2); this.v += 3;
  }
  /** Light for everything added since the last call. glow: it shines by itself. */
  bake(glow = 0) {
    const { p, n, L } = this; for (let i = L.length / 4; i < this.v; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let r = this.amb[0], g = this.amb[1], b = this.amb[2]; if (glow) { L.push(glow, glow, glow, 0); continue; }
      for (const q of this.lamps) { const dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, d2 = dx * dx + dy * dy + dz * dz, R2 = q[5] * q[5]; if (d2 > R2) continue; const d = Math.sqrt(d2) || 1e-3, w = 1 - d2 / R2, k = q[4] * w * w * (0.3 + 0.7 * Math.max(0, (n[i * 3] * dx + n[i * 3 + 1] * dy + n[i * 3 + 2] * dz) / d)); r += q[3][0] * k; g += q[3][1] * k; b += q[3][2] * k; }
      if (this.hot) { const [a, c, d] = this.hot(x, y, z, n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); r += a; g += c; b += d; } L.push(r, g, b, this.k);
    }
  }
  geometry() {
    this.bake(); if (!this.v) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n.map((v) => Math.round(v * 127))), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.t.map((v) => clamp(Math.sqrt(v), 0, 1) * 255)), 3, true));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(this.L, 4)); g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.ix, 1) : new THREE.Uint16BufferAttribute(this.ix, 1)); g.computeBoundingSphere(); return g;
  }
}
/** Lumpy stone: a patch given as rows of points, pushed outwards, with the lumps gone at its rim and at the rims of its openings. */
function stone(B, at, us, vs, open, amp, out, ref, seed, col = ROCK, far = null) {
  const P = [], hole = (u, v) => open.some((h) => u > h[0] && u < h[1] && v > h[2] && v < h[3]), edge = (u, v) => { let m = Math.min(u - us[0], us[us.length - 1] - u, v - vs[0], (far ?? vs[vs.length - 1]) - v); for (const h of open) m = Math.min(m, Math.max(h[0] - u, u - h[1], h[2] - v, v - h[3], 0)); return clamp(m / 2.2, 0, 1); };
  for (const v of vs) for (const u of us) { const p = at(u, v), k = amp * edge(u, v) * clamp(0.42 + noise2(u * 0.21, v * 0.27, seed) * 0.5 + noise2(u * 0.63, v * 0.7, seed + 1) * 0.28, 0, 1.3); P.push([p[0] + out[0] * k, p[1] + out[1] * k, p[2] + out[2] * k]); }
  const N = us.length; for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < N - 1; i++) { if (hole((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue; const o = j * N + i, a = P[o], b = P[o + 1], c = P[o + N], d = P[o + N + 1], t = 0.5 + 0.5 * noise2(us[i] * 0.09, vs[j] * 0.12, seed + 2), q = [lerp(col[0], ROCK2[0], t), lerp(col[1], ROCK2[1], t), lerp(col[2], ROCK2[2], t)], r = ref(a); if ((i + j) & 1) { B.tri(a, b, d, q, ...r); B.tri(a, d, c, mul(q, 0.93), ...r); } else { B.tri(a, b, c, q, ...r); B.tri(b, d, c, mul(q, 0.93), ...r); } }
}
/** Numbers from a to b in steps of about s, with the given ones among them. */
const steps = (a, b, s, ...must) => { const cut = [a, ...must.filter((v) => v > a && v < b).sort((p, q) => p - q), b], o = [a]; for (let i = 1; i < cut.length; i++) { const n = Math.max(1, Math.round((cut[i] - cut[i - 1]) / s)); for (let k = 1; k <= n; k++) o.push(lerp(cut[i - 1], cut[i], k / n)); } return o; };
// capitals made of bars, on a grid of 4 by 6
const ABC = { A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2.4, 4, 2.4]], B: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3.2, 0, 3.2], [3, 3.2, 4, 2.4, 4, 1, 3, 0, 0, 0]], C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]], D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.4, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]], M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3.2, 0, 3.2], [2, 3.2, 4, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3.2, 3, 2.8, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]] };
/** Raised lettering h high, centred, on the frame's +z side. */
function letters(B, F, x, y, z, text, h, col, r = h * 0.075) { const k = h / 6, w = 5.6 * k; let X = x - (text.length * w - 1.6 * k) / 2; for (const c of text) { for (const l of ABC[c] || []) for (let i = 0; i < l.length - 2; i += 2) B.beam(F, X + l[i] * k, y + l[i + 1] * k, z, X + l[i + 2] * k, y + l[i + 3] * k, z, r, col); X += w; } }

const PROFILE = [[-3.86, 0], [-3.98, 1.5], [-4, 3.2], [-3.9, 4.55], [-3.5, 5.42], [-1.8, 5.68], [0, 5.76], [1.8, 5.68], [3.5, 5.42], [3.9, 4.55], [4, 3.2], [3.98, 1.5], [3.86, 0]];
const ROADX = [-3.9, -3.3, -3.18, -0.08, 0.08, 3.18, 3.3, 3.9];

function* tunnel(C, B) {
  const T = C.t, W = new Frame(0, 0), o = {}, N = Math.round(LONG / 2.6), ring = [], floor = [], lamps = []; B.k = 1; B.amb = [0.05, 0.042, 0.036]; B.hot = null; B.lamps = [];
  for (let s = 9; s < LONG - 3; s += 15.5) { along(s, o); lamps.push([s, o.x, o.y + 5.2, o.z, o.dx, o.dz]); }
  for (let i = 0; i <= N; i++) { const s = i / N * LONG; along(s, o); const rough = clamp((s - 14) / 8, 0, 1) * clamp((LONG - 1.5 - s) / 5, 0, 1), P = []; PROFILE.forEach(([q, h], k) => { const a = Math.atan2(h - 2.4, q), m = rough * clamp(0.3 + noise2(s * 0.17, k * 0.55, 71) * 0.34 + noise2(s * 0.5, k * 1.1, 72) * 0.22, 0, 0.85) * (k === 0 || k === 12 ? 0.25 : 1), Q2 = q + Math.cos(a) * m, H = Math.max(0, h + Math.sin(a) * m * (h > 0 ? 1 : 0)); P.push([o.x - o.dz * Q2, o.y + H, o.z + o.dx * Q2]); }); ring.push(P); floor.push(ROADX.map((q) => [o.x - o.dz * q, o.y, o.z + o.dx * q])); ring[i].c = [o.x, o.y + 2.6, o.z]; }
  const near = (i) => { const c = ring[i].c; B.lamps = lamps.filter((l) => Math.hypot(l[1] - c[0], l[2] - c[1], l[3] - c[2]) < 30).map((l) => [l[1], l[2] - 0.25, l[3], WARM, 1.5, 15]); };
  for (let i = 0; i < N; i++) {
    const s = i / N * LONG, a = ring[i], b = ring[i + 1], c = a.c, raw = s > 13, t = 0.5 + 0.5 * noise2(s * 0.06, 3, 73), q = raw ? [lerp(ROCK[0], ROCK2[0], t), lerp(ROCK[1], ROCK2[1], t), lerp(ROCK[2], ROCK2[2], t)] : CONC; near(i); B.k = raw ? 1 : 0.35;
    for (let k = 0; k < PROFILE.length - 1; k++) { B.tri(a[k], a[k + 1], b[k], k & 1 ? q : mul(q, 0.94), ...c); B.tri(a[k + 1], b[k + 1], b[k], mul(q, 0.9), ...c); } B.bake(); B.k = 0.5;
    for (let k = 0; k < ROADX.length - 1; k++) { const line = k === 1 || k === 5, dash = k === 3 && i % 3 === 0; B.quadP([...floor[i][k + 1], ...floor[i + 1][k + 1], ...floor[i + 1][k], ...floor[i][k]], line ? mul(HAZ, 0.75) : dash ? lin('#d8d2c4') : k === 0 || k === 6 ? mul(CONC, 0.6) : lin('#4a4749')); } B.bake(); if (i % 24 === 23) yield;
  }
  // steel arches with a lamp under each, a pipe and a cable tray along the walls
  B.k = 0.15; const arch = [[-3.78, 0], [-3.8, 4.5], [-3.3, 5.25], [0, 5.5], [3.3, 5.25], [3.8, 4.5], [3.78, 0]];
  for (const [s, x, y, z, dx, dz] of lamps) { const F = new Frame(x, z, Math.atan2(-dx, dz) + Math.PI, y - 5.2); B.lamps = [[x, y - 0.4, z, WARM, 1.6, 13]]; if (s > 13) for (let i = 0; i < 6; i++) B.beam(F, arch[i][0], arch[i][1], 0, arch[i + 1][0], arch[i + 1][1], 0, 0.13, STEEL); B.box(F, 0, 0, 0.75, 0.2, 5.12, 5.24, INK); B.bake(); B.box(F, 0, 0, 0.66, 0.13, 5.06, 5.125, [1, 0.82, 0.52], true); B.bake(3.4); }
  for (const [q, h, r, col] of [[3.62, 3.1, 0.13, RED], [3.6, 3.55, 0.08, STEEL], [-3.62, 4.0, 0.1, INK]]) for (let s = 14; s < LONG - 4; s += 5) { const a = along(s, {}), b = along(Math.min(LONG - 3, s + 5), {}); B.lamps = lamps.filter((l) => Math.hypot(l[1] - a.x, l[3] - a.z) < 22 && Math.abs(l[2] - a.y) < 14).map((l) => [l[1], l[2], l[3], WARM, 1.5, 15]); B.beam(W, a.x - a.dz * q, a.y + h, a.z + a.dx * q, b.x - b.dz * q, b.y + h, b.z + b.dx * q, r, col); B.bake(); } yield;
  // solid walls and a sloping ceiling
  for (const l of LEGS) {
    const y0 = down(l.s + l.l), y1 = down(l.s); if (!l.a) { const F = new Frame(l.x + l.dx * l.l / 2, l.z + l.dz * l.l / 2, Math.atan2(l.dz, l.dx)); for (const k of [-1, 1]) C.box(F, 0, k * (HW + 0.75), l.l / 2 + 0.4, 0.75, y0 - 1.5, y1 + TH + 1.2, 'rock'); const n = Math.ceil(l.l / 10); for (let i = 0; i < n; i++) roof(l.s + l.l * i / n, l.s + l.l * (i + 1) / n, HW + 0.4); continue; }
    for (const [r, sg, n] of [[R + HW, 1, 7], [R - HW, -1, 5]]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * Q, half = Math.PI / 4 / n, F = new Frame(l.cx, l.cz, Math.atan2(l.a[1] * Math.cos(t) + l.b[1] * Math.sin(t), l.a[0] * Math.cos(t) + l.b[0] * Math.sin(t))), rr = sg > 0 ? r * Math.cos(half * 0.7) : r; C.box(F, rr + sg * 0.75, 0, 0.75, (sg > 0 ? (r + 1.5) * Math.tan(half) : r * Math.sin(half)) + 0.12, y0 - 1.5, y1 + TH + 1.2, 'rock'); }
    for (let i = 0; i < 4; i++) roof(l.s + l.l * i / 4, l.s + l.l * (i + 1) / 4, HW + 1.6);
  }
  function roof(a, b, hw) { const p = along(a, {}), q = along(b, {}), s = C.surf(p.x, p.y + TH + 0.3, p.z, q.x, q.y + TH + 0.3, q.z, hw, 'roof', true); s.over = true; }
  void T;
}

function* hall(C, B) {
  const { x0, x1, z0, z1, y1 } = HALL, W = new Frame(0, 0, 0, 0), D = new Frame(0, 0, 0, DECK), mid = [(x0 + x1) / 2, 676, (z0 + z1) / 2], ref = () => mid, mx = 1515, lamps = (B.lamps = []);
  // lamps on long cables, warm over the counting floor and cold over the dock
  const HANG = []; for (const x of [1464, 1477]) for (const z of [-1770, -1751, -1732]) HANG.push([x, 679, z, WARM, 2.3, 27]); for (const x of [1503, 1516]) for (const z of [-1776, -1754, -1730]) HANG.push([x, 680, z, COOL, 2.0, 28]); lamps.push(...HANG); for (const [x, z] of [[1459.5, -1784], [1459.5, -1718], [1520, -1784], [1520, -1718], [1500, -1786], [1472, -1786], [1500, -1716], [1482, -1716]]) lamps.push([x, 671.5, z, WARM, 1.1, 15]); // spots on the rock, low along the walls
  B.amb = [0.1, 0.085, 0.092]; const zl = (z) => clamp((z - z0 + 2) / 4, 0, 1) * clamp((z1 + 2 - z) / 4, 0, 1);
  // what the lava throws up out of the canal
  B.hot = (x, y, z, nx, ny, nz) => { const cx = 1490, dx = cx - x, dy = LAVA - y, h = Math.abs(dx) - 5, over = Math.max(0, y - LAVA); let k = Math.exp(-Math.max(0, h) * 0.13) * Math.exp(-over * 0.075) * zl(z); const l = Math.hypot(dx, dy) || 1; k *= 0.25 + 0.75 * Math.max(0, (nx * dx + ny * dy) / l); if (y < DECK - 0.05) k = 1.5 * Math.exp(-over * 0.25); void nz; return [1.5 * k, 0.42 * k, 0.07 * k]; };
  B.k = 1; const side = (z) => (u, v) => [u, v, z], wx = steps(x0, x1, 2.9, 1511.2, 1518.8, CANAL.x0, CANAL.x1, BARRACKS.x - 1.7, BARRACKS.x + 1.7), vy = steps(DECK, y1, 2.7, DECK + 5.4, DECK + 3);
  stone(B, side(z0), wx, vy, [[1511.2, 1518.8, DECK - 1, DECK + 5.4]], 1.5, [0, 0, -1], ref, 81); yield; stone(B, side(z1), wx, vy, [[BARRACKS.x - 1.7, BARRACKS.x + 1.7, DECK - 1, DECK + 3]], 1.5, [0, 0, 1], ref, 84); yield;
  const face = (x) => (u, v) => [x, v, u]; stone(B, face(x0), steps(z0, z1, 2.9, DOOR.z - 2.6, DOOR.z + 2.6), steps(DECK, y1, 2.7, DECK + 5.2), [[DOOR.z - 2.6, DOOR.z + 2.6, DECK - 1, DECK + 5.2]], 1.4, [-1, 0, 0], ref, 87); yield; stone(B, face(x1), steps(z0, z1, 2.9, TERRACE.z0, TERRACE.z1), steps(DECK, y1, 2.7, TERRACE.y1), [[TERRACE.z0, TERRACE.z1, DECK - 1, TERRACE.y1]], 1.1, [1, 0, 0], ref, 90); yield;
  stone(B, (u, v) => [u, y1 + Math.sin((u - x0) / (x1 - x0) * Math.PI) * 1.6 * Math.sin((v - z0) / (z1 - z0) * Math.PI), v], steps(x0, x1, 3.1), steps(z0, z1, 3.1), [], 2.4, [0, 1, 0], ref, 93); yield;
  const rng = new RNG(515); for (let i = 0; i < 26; i++) { const x = rng.range(x0 + 3, x1 - 3), z = rng.range(z0 + 3, z1 - 3), l = rng.range(1.4, 5.2), r = l * rng.range(0.13, 0.2); B.cyl(W, x, z, 0.03, r, y1 + 1.4 - l, y1 + 1.8, 6, mul(ROCK2, rng.range(0.75, 1.1)), false); } B.bake(); yield;
  // floor: black and white marble before the bank, bare screed elsewhere
  const flat = (us, vs, col, y = DECK) => { for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const c = col(us[i], vs[j], us[i + 1], vs[j + 1], i, j); if (c) B.quadP([us[i], y, vs[j + 1], us[i + 1], y, vs[j + 1], us[i + 1], y, vs[j], us[i], y, vs[j]], c); } };
  B.k = 0.3; flat(steps(x0, CANAL.x0, 1.95), steps(z0, z1, 1.95, -1764.5, -1737.5), (a, b, c, d, i, j) => (b > -1764.6 && d < -1737.4 && a < 1481 ? (Math.abs((b + d) / 2 + 1751) < 1.6 ? mul(RED, 0.6) : (i + j) & 1 ? BLACK : mul(MARBLE, 0.36)) : mul(CONC, 0.42 + 0.06 * noise2(a * 0.2, b * 0.2, 96)))); yield;
  flat(steps(CANAL.x1, x1, 1.95), steps(z0, z1, 1.95), (a, b, c, d) => { const x = (a + c) / 2, z = (b + d) / 2; return Math.abs(x - mx) > 3.4 && Math.abs(x - mx) < 4.7 && z < -1764 ? mul(HAZ, 0.55) : mul(CONC, 0.4 + 0.07 * noise2(a * 0.2, b * 0.2, 97)); }); yield;
  // the canal, its kerbs, rails and bridges
  B.k = 1; for (const [x, s] of [[CANAL.x0, 1], [CANAL.x1, -1]]) { const vs = steps(CANAL.bed, DECK, 1.9), us = steps(z0, z1, 3); for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const a = [x, vs[j], us[i]], b = [x, vs[j], us[i + 1]], c = [x, vs[j + 1], us[i]], d = [x, vs[j + 1], us[i + 1]]; B.tri(a, b, d, ROCK, x + s, a[1], a[2]); B.tri(a, d, c, mul(ROCK, 0.9), x + s, a[1], a[2]); } }
  for (const z of [z0, z1]) for (const u of [CANAL.x0, 1488.4, 1491.7]) { const e = u + 3.34; B.tri([u, CANAL.bed, z], [e, CANAL.bed, z], [e, DECK, z], ROCK, 1490, 666, mid[2]); B.tri([u, CANAL.bed, z], [e, DECK, z], [u, DECK, z], ROCK, 1490, 666, mid[2]); } B.bake(); B.k = 0.3;
  const gaps = BRIDGES.map(([z, h]) => [z - h, z + h]).sort((a, b) => a[0] - b[0]), runs = []; { let a = z0; for (const [p, q] of gaps) { runs.push([a, p]); a = q; } runs.push([a, z1]); }
  for (const x of [CANAL.x0 - 0.3, CANAL.x1 + 0.3]) for (const [a, b] of runs) { const m = (a + b) / 2, h = (b - a) / 2; B.box(D, x, m, 0.3, h, 0, 0.16, mul(HAZ, 0.8)); for (const y of [0.55, 1.05]) B.beam(D, x, y, a + 0.05, x, y, b - 0.05, 0.035, STEEL); const n = Math.max(1, Math.round((b - a) / 3)); for (let i = 0; i <= n; i++) B.box(D, x, lerp(a + 0.08, b - 0.08, i / n), 0.05, 0.05, 0.16, 1.1, STEEL); C.box(D, x, m, 0.1, h, 0, 1.08, 'fence'); }
  for (const [z, h] of BRIDGES) { B.box(D, 1490, z, 5.4, h, -0.42, 0, STEEL, true); for (const k of [-1, 1]) { B.box(D, 1490, z + k * (h - 0.12), 5.4, 0.12, 0, 0.18, HAZ); for (const y of [0.55, 1.05]) B.beam(D, 1484.7, y, z + k * h, 1495.3, y, z + k * h, 0.035, STEEL); for (let i = 0; i <= 4; i++) B.box(D, 1484.7 + i * 2.65, z + k * h, 0.05, 0.05, 0, 1.1, STEEL); C.box(D, 1490, z + k * h, 5.3, 0.1, 0, 1.08, 'fence'); } for (let i = 0; i < 6; i++) B.box(D, 1485.9 + i * 1.65, z, 0.05, h - 0.3, 0, 0.012, mul(STEEL, 1.5)); C.slab(D, 1490, z, 5.4, h, -0.42, 0, 'metal').floor = 'metal'; } B.bake(); yield;
  // groups of basalt columns hold up the roof
  const pillar = (x, z, s) => { const col = mul(ROCK, 0.8); for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i === 6 ? 0 : 0.98 * s, h = i % 2 ? 21.6 : 23; B.cyl(D, x + Math.cos(a) * r, z + Math.sin(a) * r, 0.62 * s, 0.6 * s, 0, h, 6, mul(col, 0.8 + 0.12 * (i % 3)), false); } C.circ(D, x, z, 1.52 * s, 0, 22, 'rock'); }; B.k = 0.8; for (const [x, z, s] of [[1479.5, -1779.5, 1], [1479.5, -1722.5, 1.1], [1502, -1766, 0.95], [1500.5, -1722, 1.05]]) pillar(x, z, s); B.bake(); yield;
  // a cascade of lava down the north wall feeds the canal
  B.k = 1; for (const k of [-1, 1]) for (let i = 0; i < 5; i++) B.cyl(D, 1490 + k * (3.1 + (i % 2) * 0.5), z0 + 0.35, 0.95 - i * 0.05, 0.75, -5, 5.5 + i * 3.4, 6, mul(ROCK, 0.7 + i * 0.07)); B.bake();
  // solid shell
  const wall = (cx, cz, a, b, y0, y2) => C.box(W, cx, cz, a, b, y0, y2, 'rock'); wall((x0 + 1511.2) / 2, z0 - 1, (1511.2 - x0) / 2, 1, 660, 691); wall((1518.8 + x1) / 2 + 0.5, z0 - 1, (x1 - 1518.8) / 2 + 0.5, 1, 660, 691); C.slab(W, mx, z0 - 1, 3.8, 1, DECK + TH, 691); wall((x0 + x1) / 2, z1 + 1, (x1 - x0) / 2, 1, 660, 691); wall(x0 - 1, (z0 + DOOR.z - 1.55) / 2, 1, (DOOR.z - 1.55 - z0) / 2, 660, 691); wall(x0 - 1, (z1 + DOOR.z + 1.55) / 2, 1, (z1 - DOOR.z - 1.55) / 2, 660, 691); C.slab(W, x0 - 1, DOOR.z, 1, 2.1, DECK + 4.2, 691);
  wall(x1 + 1, (z0 + TERRACE.z0) / 2, 1, (TERRACE.z0 - z0) / 2, 660, 691); wall(x1 + 1, (z1 + TERRACE.z1) / 2, 1, (z1 - TERRACE.z1) / 2, 660, 691); C.slab(W, x1 + 1, (TERRACE.z0 + TERRACE.z1) / 2, 1, 14, TERRACE.y1, 691); C.slab(W, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y1, y1 + 3); yield;
  // mouth of the tunnel and the door of the guard room
  B.k = 0.35; for (const k of [-1, 1]) B.box(D, mx + k * 4.35, z0 + 0.35, 0.62, 0.55, 0, 6.1, CONC); B.box(D, mx, z0 + 0.35, 4.97, 0.55, 5.35, 6.3, CONC, true); for (let i = 0; i < 9; i++) B.box(D, mx - 4 + i, z0 + 0.92, 0.25, 0.02, 5.5, 6.1, i & 1 ? INK : HAZ); for (const k of [-1, 1]) B.box(D, BARRACKS.x + k * 1.95, z1 - 0.2, 0.28, 0.3, 0, 3.4, CONC); B.box(D, BARRACKS.x, z1 - 0.2, 2.23, 0.3, 3, 3.45, CONC, true); { const l = BARRACKS.x - 1.7, r = BARRACKS.x + 1.7, a = z1 - 0.1, b = z1 + 2.6, m = [BARRACKS.x, DECK + 1.5, z1 + 1], q = (p, u, v, w, c) => { B.tri(p, u, v, c, ...m); B.tri(p, v, w, c, ...m); }, Y = DECK, Z = DECK + 3; B.bake(); const keep = B.lamps, hot = B.hot; B.hot = null; B.lamps = [[BARRACKS.x, DECK + 2.6, z1 + 1.4, [1, 0.2, 0.1], 1.3, 6]]; q([l, Y, a], [r, Y, a], [r, Y, b], [l, Y, b], mul(CONC, 0.6)); q([l, Z, a], [r, Z, a], [r, Z, b], [l, Z, b], CONC); q([l, Y, b], [r, Y, b], [r, Z, b], [l, Z, b], CONC); q([l, Y, a], [l, Y, b], [l, Z, b], [l, Z, a], CONC); q([r, Y, a], [r, Y, b], [r, Z, b], [r, Z, a], CONC); B.bake(); B.box(D, BARRACKS.x, z1 + 2.5, 0.3, 0.06, 2.4, 2.6, [1, 0.12, 0.06]); B.bake(3); B.lamps = keep; B.hot = hot; }
  // hanging lamps
  for (const [x, y, z, c] of HANG) { B.beam(W, x, y + 0.5, z, x, y1 + 1.5, z, 0.025, INK); B.cyl(W, x, z, 0.75, 0.16, y, y + 0.55, 10, INK, false); B.bake(); B.cyl(W, x, z, 0.5, 0.5, y + 0.02, y + 0.06, 10, c); B.quadP([x - 0.42, y + 0.01, z - 0.42, x + 0.42, y + 0.01, z - 0.42, x + 0.42, y + 0.01, z + 0.42, x - 0.42, y + 0.01, z + 0.42], c); B.bake(3.6); } yield;
}

/** Marble, columns and a pediment around the vault door, and what is behind it. */
function* bank(C, B) {
  const F = new Frame(HALL.x0, DOOR.z, -Q, DECK), V = VAULT, D = new Frame(0, 0, 0, DECK); B.k = 0.22; const m = mul(MARBLE, 0.42), keep = B.lamps, hot = B.hot; B.lamps = [...keep, ...[-9, 9].map((u) => [HALL.x0 + 4.4, DECK + 1.2, DOOR.z + u, WARM, 0.8, 13])];
  const put = (x, z, a, b, y0, y1, c, bot = false, hard = true) => { B.box(F, x, z, a, b, y0, y1, c, bot); if (hard) C.box(F, x, z, a, b, y0, y1, 'stone'); };
  put(-7.8, 0.3, 5.2, 0.3, 0, 12.4, m); put(7.8, 0.3, 5.2, 0.3, 0, 12.4, m); put(0, 0.3, 2.62, 0.3, 5.2, 12.4, m, true); for (const u of [-11.7, -8.1, -4.5, 4.5, 8.1, 11.7]) { B.box(F, u, 1.7, 0.95, 0.95, 0, 0.4, m); B.cyl(F, u, 1.7, 0.72, 0.6, 0.4, 9.4, 14, m, false); B.box(F, u, 1.7, 0.95, 0.95, 9.4, 9.9, m, true); C.circ(F, u, 1.7, 0.78, 0, 9.9, 'stone'); } B.box(F, 0, 1.5, 13, 1.35, 9.9, 11.7, mul(BLACK, 0.8), true); B.box(F, 0, 1.55, 13.3, 1.55, 11.7, 12.1, mul(m, 0.92), true); C.slab(F, 0, 1.5, 13, 1.5, 9.9, 12.1);
  { const z = 2.7, a = [-13.2, 12.1], b = [13.2, 12.1], c = [0, 15.8]; const P = (p, w) => [F.X(p[0], w), F.y + p[1], F.Z(p[0], w)], ahead = [F.X(0, 30), F.y + 13, F.Z(0, 30)]; B.tri(P(a, z), P(b, z), P(c, z), mul(m, 0.95), ...ahead); for (const [p, q] of [[a, c], [c, b]]) { B.beam(F, p[0], p[1] + 0.1, z + 0.15, q[0], q[1] + 0.1, z + 0.15, 0.3, m); const r = [P(p, z), P(q, z), P(q, 0), P(p, 0)], up = [F.X(0, 1), F.y + 40, F.Z(0, 1)]; B.tri(r[0], r[1], r[2], mul(m, 0.8), ...up); B.tri(r[0], r[2], r[3], mul(m, 0.8), ...up); } }
  B.bake(); B.k = 0; letters(B, F, 0, 10.25, 2.92, 'BANCO CALDERA', 1.15, GOLD, 0.09); B.bake(2.1);
  // a gold volcano in the pediment
  { const f = (x, y) => [F.X(x, 2.76), F.y + y, F.Z(x, 2.76)], a = [F.X(0, 30), F.y + 13, F.Z(0, 30)]; B.tri(f(-1.7, 12.7), f(-0.45, 14.4), f(-0.45, 12.7), GOLD, ...a); B.tri(f(1.7, 12.7), f(0.45, 14.4), f(0.45, 12.7), GOLD, ...a); B.tri(f(-0.45, 12.7), f(-0.45, 14.2), f(0.45, 14.2), GOLD, ...a); B.tri(f(-0.45, 12.7), f(0.45, 14.2), f(0.45, 12.7), GOLD, ...a); B.tri(f(-0.4, 14.45), f(0, 15.2), f(0.4, 14.45), [1, 0.25, 0.04], ...a); B.bake(1.3); }
  // round steel frame in the square opening
  B.k = 0.1; { const r = DOOR.r + 0.02, P = (a, z) => [F.X(Math.cos(a) * r, z), F.y + 2.1 + Math.sin(a) * r, F.Z(Math.cos(a) * r, z)], sq2 = (a, z) => { const c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(s)); return [F.X(c * k * 2.64, z), F.y + clamp(2.1 + s * k * 3.1, 0, 5.22), F.Z(c * k * 2.64, z)]; }, ahead = [F.X(0, 20), F.y + 2, F.Z(0, 20)], mid = [F.X(0, -0.3), F.y + 2.1, F.Z(0, -0.3)]; for (let i = 0; i < 32; i++) { const a = i / 32 * 6.2832, b = (i + 1) / 32 * 6.2832; B.tri(P(a, 0.5), P(b, 0.5), sq2(b, 0.5), STEEL, ...ahead); B.tri(P(a, 0.5), sq2(b, 0.5), sq2(a, 0.5), STEEL, ...ahead); B.tri(P(a, 0.5), P(b, 0.5), P(b, -2.02), mul(STEEL, 1.3), ...mid); B.tri(P(a, 0.5), P(b, -2.02), P(a, -2.02), mul(STEEL, 1.3), ...mid); } for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; B.box(F, Math.cos(a) * 2.34, 0.5, 0.06, 0.06, 2.04 + Math.sin(a) * 2.34, 2.16 + Math.sin(a) * 2.34, GOLD); } B.box(F, 0, -0.76, 1.12, 1.28, 0.02, 0.28, mul(STEEL, 0.8)); C.slab(F, 0, -0.76, 2.1, 1.28, -0.4, 0.28).floor = 'metal'; } B.bake(); yield;
  // the vault: polished steel, a gilded ceiling grid and light from below
  B.hot = null; B.amb = [0.3, 0.25, 0.18]; B.lamps = []; for (const x of [V.x0 + 4, V.x0 + 10, V.x0 + 16]) for (const z of [V.z0 + 5, V.z1 - 5]) B.lamps.push([x, DECK + 6.2, z, [1, 0.84, 0.56], 2.3, 15]); const h = V.y1 - DECK, st = lin('#737c84'), x = [V.x0, V.x1], z = [V.z0, V.z1], cx = (x[0] + x[1]) / 2, cz = (z[0] + z[1]) / 2, a = (x[1] - x[0]) / 2, b = (z[1] - z[0]) / 2, c3 = [cx, DECK + 3, cz];
  const grid = (us, vs, at, col) => { for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const c = col(i, j, (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2); if (!c) continue; const p = at(us[i], vs[j]), q = at(us[i + 1], vs[j]), r = at(us[i + 1], vs[j + 1]), s = at(us[i], vs[j + 1]); B.tri(p, q, r, c, ...c3); B.tri(p, r, s, c, ...c3); } };
  const X = steps(...x, 1.6), Z = steps(...z, 1.6, DOOR.z - 2.64, DOOR.z + 2.64), Y = steps(DECK, V.y1, 1.75, DECK + 5.2); B.k = 0.08; grid(X, Z, (u, v) => [u, DECK, v], (i, j) => ((i + j) & 1 ? BLACK : lin('#4a3d2c'))); grid(X, Z, (u, v) => [u, V.y1, v], (i, j) => ((i ^ j) & 1 ? lin('#6a5530') : lin('#3a3230'))); for (const q of z) grid(X, Y, (u, v) => [u, v, q], (i, j) => mul(st, (i + j) & 1 ? 1 : 0.86)); grid(Z, Y, (u, v) => [x[0], v, u], (i, j) => mul(st, (i + j) & 1 ? 1 : 0.86)); grid(Z, Y, (u, v) => [x[1], v, u], (i, j, u, v) => (Math.abs(u - DOOR.z) < 2.64 && v < DECK + 5.2 ? null : mul(st, 0.9))); B.bake(); yield;
  for (let i = 0; i < 10; i++) C.inst('depot', D, V.x0 + 0.12, V.z0 + 1.7 + i * 1.84, 0.1, -Q, 1.05, null, 0); for (const q of z) for (let i = 0; i < 2; i++) C.inst('depot', D, V.x1 - 1.6 - i * 1.84, q + (q === z[0] ? 0.12 : -0.12), 0.1, q === z[0] ? 0 : Math.PI, 1.05, null, 0);
  for (const l of B.lamps) { B.box(D, l[0], l[2], 0.9, 0.14, 6.7, 6.78, GOLD); B.box(D, l[0], l[2], 0.02, 0.02, 6.78, 7, INK); B.bake(); B.box(D, l[0], l[2], 0.84, 0.1, 6.66, 6.705, [1, 0.85, 0.55], true); B.bake(3.2); }
  const solid = (cx2, cz2, a2, b2, y0 = 666, y2 = 679) => C.box(new Frame(0, 0), cx2, cz2, a2, b2, y0, y2, 'metal'); solid(cx, z[0] - 0.5, a + 1, 0.5); solid(cx, z[1] + 0.5, a + 1, 0.5); solid(x[0] - 0.5, cz, 0.5, b + 1); solid(x[1] + 0.4, (z[0] + DOOR.z - 1.55) / 2, 0.4, (DOOR.z - 1.55 - z[0]) / 2); solid(x[1] + 0.4, (z[1] + DOOR.z + 1.55) / 2, 0.4, (z[1] - DOOR.z - 1.55) / 2); C.slab(new Frame(0, 0), x[1] + 0.5, DOOR.z, 0.5, 2.1, DECK + 4.2, 679); C.slab(new Frame(0, 0), cx, cz, a, b, V.y1, V.y1 + 2);
  B.lamps = keep; B.hot = hot; yield;
}

/** What the money lies on. Positions are filled in below for the game to use. */
export const LOOT = [];
{ // five counting tables outside the vault, sixteen piles inside
  for (const x of [1470.5, 1477]) for (const z of [-1758.5, -1751, -1743.5]) if (Math.abs(z + 1751) > 1 || x > 1475) LOOT.push({ k: 'table', kind: 'cashpile', v: 24000, x, z, y: DECK + 0.86, sx: x + 1.75, sz: z });
  const row = (z, dir) => { for (let i = 0; i < 6; i++) LOOT.push({ k: 'vault', kind: i % 3 === 1 ? 'goldpile' : 'cashpile', v: i % 3 === 1 ? 185000 : 95000, x: VAULT.x0 + 3 + i * 2.55, z, y: DECK + 0.62, sx: VAULT.x0 + 3 + i * 2.55, sz: z + dir * 1.35 }); }; row(VAULT.z0 + 1.2, 1); row(VAULT.z1 - 1.2, -1);
  for (const [x, z] of [[1441, -1753.6], [1441, -1748.4], [1446.5, -1753.6], [1446.5, -1748.4]]) LOOT.push({ k: 'vault', kind: 'gems', v: 260000, x, z, y: DECK + 1.02, sx: x, sz: z + (z < -1751 ? 1.2 : -1.2) });
}
/** What one can take cover behind in the hall: x, z, half sizes, height and what it is. */
const COVER = [[1503.5, -1780.5, 1.2, 1.2, 1.6, 0], [1508, -1759, 1.5, 1, 1.3, 0], [1500, -1749, 1.1, 1.4, 1.7, 0], [1511, -1743, 1.6, 0.9, 1.25, 0], [1506, -1727, 1, 1, 1.5, 0], [1476, -1770, 1.4, 0.9, 1.3, 1], [1472, -1732, 1.4, 0.9, 1.3, 1], [1481.6, -1761, 0.8, 1.5, 1.2, 1], [1481.6, -1741, 0.8, 1.5, 1.2, 1], [1463, -1772, 1, 1, 1.4, 1], [1465, -1722, 1.3, 1.1, 1.6, 1], [1531, -1758, 1.2, 1, 1.4, 0], [1531, -1742, 1.2, 1, 1.4, 0], [1543, -1750, 1.6, 0.8, 1.2, 0]];
/** And in the tunnel: metres down, metres to the right. */
export const BAGS = [[38, -2.6], [64, 2.6], [106, -2.6], [140, 2.6], [207, -2.6], [232, 2.6]];

function* fittings(C, B) {
  const D = new Frame(0, 0, 0, DECK), dim = (c) => mul(c, 0.8); B.k = 0.2;
  for (const q of LOOT) if (q.k === 'table') { B.box(D, q.x, q.z, 1.25, 0.65, 0.78, 0.86, GREEN, true); for (const [a, b] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) B.box(D, q.x + a, q.z + b, 0.06, 0.06, 0, 0.78, INK); B.box(D, q.x - 0.85, q.z + 0.3, 0.22, 0.17, 0.86, 1.1, STEEL); C.box(D, q.x, q.z, 1.25, 0.65, 0, 0.86); } else if (q.kind === 'gems') { B.box(D, q.x, q.z, 0.42, 0.42, 0, 1.02, BLACK); B.box(D, q.x, q.z, 0.47, 0.47, 0.96, 1.02, GOLD, true); C.box(D, q.x, q.z, 0.45, 0.45, 0, 1.02); } else { B.box(D, q.x, q.z, 0.95, 0.6, 0.1, 0.62, lin('#3a2f28'), true); B.box(D, q.x, q.z, 0.98, 0.63, 0.54, 0.62, GOLD, true); C.box(D, q.x, q.z, 0.95, 0.6, 0, 0.62); } B.bake();
  for (const [x, z, a, b, h, w] of COVER) { const n = h > 1.45 ? 2 : 1, c = w ? WOOD : GREEN; for (let i = 0; i < n; i++) { const y = h * i / n; B.box(D, x + (i ? 0.06 : 0), z - (i ? 0.08 : 0), a - (i ? 0.12 : 0), b - (i ? 0.12 : 0), y, y + h / n - 0.02, i ? dim(c) : c); for (const k of [-1, 1]) B.box(D, x + k * a * 0.6, z, 0.08, b + 0.02, y, y + h / n, mul(c, 0.5)); } C.box(D, x, z, a, b, 0, h, w ? 'wood' : 'metal'); } B.bake(); yield;
  // sandbags down the tunnel, lit by its own lamps
  const keep = B.lamps, hot = B.hot; B.hot = null; const o = {}; for (const [s, q] of BAGS) { along(s, o); const F = new Frame(o.x - o.dz * q, o.z + o.dx * q, Math.atan2(-o.dx, o.dz) + Math.PI, down(s)); B.lamps = [[o.x, o.y + 4.8, o.z, WARM, 1.2, 14]]; for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - (r & 1); i++) B.box(F, -0.86 + (r & 1) * 0.28 + i * 0.57, (i % 2) * 0.04, 0.28, 0.24, r * 0.27, r * 0.27 + 0.26, mul(lin('#a08e6c'), 0.8 + 0.08 * ((i + r) % 3))); B.bake(); C.box(F, 0, 0, 1.15, 0.3, -0.3, 1.08, 'sand'); } B.lamps = keep; B.hot = hot;
  // balconies with stairs, rails and a key switch each
  B.k = 0.25; for (const b of BALCONY) { const F = new Frame(0, 0, 0, b.y), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, a = (b.x1 - b.x0) / 2, d = (b.z1 - b.z0) / 2, up = b.top[1] > b.foot[1] ? 1 : -1, back = up > 0 ? b.z1 : b.z0, front = up > 0 ? b.z0 : b.z1, side = b.x0 < 1490 ? b.x1 : b.x0, wall = b.x0 < 1490 ? b.x0 : b.x1; void back; void wall;
    B.box(F, cx, cz, a, d, -0.3, 0, STEEL, true); C.slab(F, cx, cz, a, d, -0.3, 0).floor = 'metal'; for (const [x, z] of [[side + (side === b.x1 ? -0.3 : 0.3), front + up * 0.3], [side + (side === b.x1 ? -0.3 : 0.3), front + up * (2 * d - 0.6)]]) { B.box(D, x, z, 0.16, 0.16, 0, 5.7, STEEL); C.box(D, x, z, 0.16, 0.16, 0, 5.7, 'metal'); }
    const rail = (x0, z0, x1, z1) => { for (const y of [0.55, 1.05]) B.beam(F, x0, y, z0, x1, y, z1, 0.035, HAZ); const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2); for (let i = 0; i <= n; i++) B.box(F, lerp(x0, x1, i / n), lerp(z0, z1, i / n), 0.045, 0.045, 0, 1.1, HAZ); C.box(F, (x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.06, Math.abs(z1 - z0) / 2 + 0.06, 0, 1.06, 'fence'); };
    rail(side, b.z0, side, b.z1); const sx = b.foot[0], l = sx - 1.05, r = sx + 1.05; if (l - b.x0 > 0.3) rail(b.x0, front, l, front); if (b.x1 - r > 0.3) rail(r, front, b.x1, front);
    // stairs: a slope to walk on, drawn as steps
    const L = Math.abs(b.top[1] - b.foot[1]), n = Math.round((b.y - DECK) / 0.24); C.ramp(D, b.foot[0], 0, b.foot[1], b.top[0], b.y - DECK, b.top[1], 0.95, 'metal', 0.25); for (let i = 0; i < n; i++) B.box(D, sx, b.foot[1] + up * (i + 0.5) * L / n, 0.95, L / n / 2 + 0.03, (i + 1) * 0.24 - 0.05, (i + 1) * 0.24, mul(STEEL, 1.15), true); for (const k of [-1, 1]) { B.beam(D, sx + k * 0.98, 0, b.foot[1], sx + k * 0.98, b.y - DECK, b.top[1], 0.09, STEEL); B.beam(D, sx + k * 0.98, 1, b.foot[1], sx + k * 0.98, b.y - DECK + 1, b.top[1], 0.035, HAZ); for (let i = 0; i <= 5; i++) B.box(D, sx + k * 0.98, lerp(b.foot[1], b.top[1], i / 5), 0.03, 0.03, (b.y - DECK) * i / 5, (b.y - DECK) * i / 5 + 1, HAZ); }
    const f = new Frame(b.key[0], b.key[1], b.look[1] > b.key[1] ? 0 : Math.PI, b.y); B.box(f, 0, 0, 0.5, 0.26, 0, 1.0, INK); B.quad(f, [-0.5, 1.0, 0.27, 0.5, 1.0, 0.27, 0.5, 1.28, -0.26, -0.5, 1.28, -0.26], STEEL); B.box(f, 0, -0.27, 0.5, 0.03, 0, 1.75, INK); B.bake(); B.quad(f, [-0.36, 1.36, -0.225, 0.36, 1.36, -0.225, 0.36, 1.66, -0.225, -0.36, 1.66, -0.225], [1, 0.5, 0.12]); B.bake(1.4); C.box(f, 0, -0.05, 0.5, 0.3, 0, 1.3, 'metal'); } yield;
  // things that make it look lived in: barrels, pallets of paper, a fork of cables
  const I = (t, x, z, r, rad, s = 1, col = null, y = 0) => C.inst(t, D, x, z, y, r, s, col, rad); for (const [x, z] of [[1498.4, -1784], [1499.4, -1784.8], [1521, -1770.5], [1521.4, -1769.4], [1460, -1719.4], [1461, -1718.6], [1509.2, -1716.4], [1508.2, -1716]]) I('barrel', x, z, 0, 0.32); for (const [x, z, r] of [[1470.4, -1785.6, 0.1], [1472, -1785.8, -0.2], [1519, -1732.6, 0.3], [1484, -1716, 0.1]]) I('crate', x, z, r, 0.7); for (const [x, z] of [[1511.4, -1782], [1511.4, -1777], [1518.9, -1773]]) I('cone', x, z, 0, 0.2); yield;
}

/** The side open to the lake, and the helipad on stilts. */
function* terrace(C, B) {
  const { x0, x1, z0, z1, y1 } = TERRACE, W = new Frame(0, 0), D = new Frame(0, 0, 0, DECK), S = C.pb, conc = lin('#6f6a66'); B.k = 0.4; B.amb = [0.09, 0.075, 0.07]; B.lamps = [1530, 1541].flatMap((x) => [-1757, -1743].map((z) => [x, DECK + 7.2, z, WARM, 1.15, 14])); B.hot = (x, y, z, nx, ny) => { const k = 0.75 * Math.exp(-(x1 - x) * 0.09) * (0.3 + 0.7 * Math.max(0, nx * 0.8 - ny * 0.5)); return [k, k * 0.26, k * 0.04]; };
  const mid = [1534, DECK + 4, -1750], pane = (us, vs, at, col) => { for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const c = mul(col, (i + j) & 1 ? 1 : 0.9), p = at(us[i], vs[j]), q = at(us[i + 1], vs[j]), r = at(us[i + 1], vs[j + 1]), s = at(us[i], vs[j + 1]); B.tri(p, q, r, c, ...mid); B.tri(p, r, s, c, ...mid); } }, X = steps(x0, x1, 2.4), Z = steps(z0, z1, 2.4), Y = steps(DECK, y1, 2.7);
  pane(X, Z, (u, v) => [u, DECK, v], conc); pane(X, Z, (u, v) => [u, y1, v], mul(conc, 0.8)); pane(X, Y, (u, v) => [u, v, z0], conc); pane(X, Y, (u, v) => [u, v, z1], conc); B.bake(); yield;
  for (const x of [x0 + 0.6, 1532, 1541]) { for (const z of [z0 + 0.5, z1 - 0.5]) { B.box(D, x, z, 0.7, 0.5, 0, 8, mul(conc, 1.15)); C.box(D, x, z, 0.7, 0.5, 0, 8); } B.box(D, x, -1750, 0.7, 14, 7.2, 8, mul(conc, 1.1), true); } B.bake(); for (const l of B.lamps) { B.box(W, l[0], l[2], 0.9, 0.16, l[1] + 0.1, l[1] + 0.2, [1, 0.84, 0.6], true); B.bake(3); }
  C.box(W, (x0 + x1) / 2, z0 - 0.6, (x1 - x0) / 2, 0.6, 660, y1 + 1.4); C.box(W, (x0 + x1) / 2, z1 + 0.6, (x1 - x0) / 2, 0.6, 660, y1 + 1.4); C.slab(W, (x0 + x1) / 2, -1750, (x1 - x0) / 2, 14, y1, y1 + 1.4);
  // outside, in daylight: the frame of the opening in the crater wall
  for (const z of [z0 - 0.83, z1 + 0.83]) S.box(W, 1543.2, z, 7.4, 0.75, 658, y1 + 2.2, conc); S.box(W, 1543.2, -1750, 7.4, 15.5, y1 + 0.08, y1 + 1.5, conc, true); S.box(W, 1536.9, -1750, 1, 15.9, y1 + 1.5, y1 + 5.3, conc); for (const z of [z0 - 0.6, z1 + 0.6]) C.box(W, 1543, z, 7.6, 1, 658, y1 + 2.2); S.box(W, 1549.9, -1750, 0.5, 15.4, 655, DECK, conc); for (let i = 0; i < 14; i++) S.box(W, 1550.62, z0 + 1 + i * 2, 0.02, 0.5, y1 + 0.2, y1 + 1.3, i & 1 ? INK : HAZ);
  // balustrade with a gap towards the pad
  for (const [a, b] of [[z0, PAD.z0 + 7], [PAD.z1 - 7, z1]]) { S.box(W, x1 - 0.2, (a + b) / 2, 0.16, (b - a) / 2, DECK, DECK + 1.05, mul(conc, 1.1)); C.box(W, x1 - 0.2, (a + b) / 2, 0.16, (b - a) / 2, DECK, DECK + 1.05); }
  { const p = PAD, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, a = (p.x1 - p.x0) / 2, b = (p.z1 - p.z0) / 2, dark = lin('#4b4c50'), wht = lin('#e9e4d8'); S.box(W, cx, cz, a, b, DECK - 1.1, DECK - 0.02, dark, true); const o = C.slab(W, cx, cz, a, b, DECK - 1.1, DECK); o.floor = 'floor'; for (const x of [p.x0 + 5, cx, p.x1 - 4]) for (const z of [p.z0 + 3.5, p.z1 - 3.5]) S.cyl(W, x, z, 1.1, 0.8, 654, DECK - 1, 10, mul(conc, 0.8), false);
    // landing circle and an H
    const mark = (x, z, w, d, c) => S.quadP([x - w, DECK + 0.012, z + d, x + w, DECK + 0.012, z + d, x + w, DECK + 0.012, z - d, x - w, DECK + 0.012, z - d], c), hx = 1568; for (let i = 0; i < 36; i++) { const t = i / 36 * 6.2832, u = (i + 1) / 36 * 6.2832, P = (q, r) => [hx + Math.cos(q) * r, DECK + 0.012, cz + Math.sin(q) * r]; S.quadP([...P(t, 8.4), ...P(t, 7.9), ...P(u, 7.9), ...P(u, 8.4)].map((v) => v), HAZ); } mark(hx - 2, cz, 0.45, 3, wht); mark(hx + 2, cz, 0.45, 3, wht); mark(hx, cz, 2, 0.45, wht);
    for (const [u, v, w, d] of [[cx + 6, p.z0 + 0.1, a - 6, 0.1], [cx + 6, p.z1 - 0.1, a - 6, 0.1], [p.x1 - 0.1, cz, 0.1, b]]) { S.box(W, u, v, w, d, DECK, DECK + 0.3, HAZ); C.box(W, u, v, w, d, DECK, DECK + 0.3); } for (let i = 0; i < 9; i++) { const x = p.x0 + 6 + i * 3.2; for (const z of [p.z0 + 0.1, p.z1 - 0.1]) C.gb.box(W, x, z, 0.09, 0.09, DECK + 0.3, DECK + 0.42, i & 1 ? [0.2, 1.2, 0.5] : [1.3, 0.4, 0.1]); } }
  yield;
}

/** Outside, at the end of the summit road: Cinder Geothermal, which has never sold a single kilowatt. */
function* station(C) {
  const S = C.pb, F = new Frame(0, 0, 0, TOP), c = lin('#a9a49a'), d = lin('#7c7871'), cream = lin('#d9cfb4'), pipe = lin('#c9c4b8'), rust = lin('#8a4b2c'); const both = (x, z, a, b, y0, y1, col, bot) => { S.box(F, x, z, a, b, y0, y1, col, bot); return C.box(F, x, z, a, b, y0, y1); };
  for (const k of [-1, 1]) { S.box(F, 1362.75, -1710 + k * 7.1, 6.85, 3.05, -4, 7.4, c); C.box(F, 1362.75, -1710 + k * 6.95, 6.85, 3.2, -4, 7.4); } S.box(F, 1362.75, -1710, 6.85, 3.8, TH + 0.6, 7.4, c, true); C.slab(F, 1362.75, -1710, 6.85, 3.8, TH, 7.4); both(1362.5, -1710, 7.35, 10.6, 7.4, 8.1, d, true).slab = true; both(1368.8, -1710, 1.7, 10.2, 8.1, 10.4, c);
  for (const z of [-1720.3, -1699.7]) both(1360, z, 0.5, 0.45, -3, 7.4, d); for (const k of [-1, 1]) { S.box(F, 1355.8, -1710 + k * 4.1, 0.2, 0.36, -0.4, TH + 0.5, d); for (let i = 0; i < 6; i++) S.box(F, 1355.59, -1710 + k * 4.1, 0.02, 0.36, 0.1 + i * 0.9, 0.55 + i * 0.9, i & 1 ? INK : HAZ); } S.box(F, 1355.8, -1710, 0.2, 4.45, TH + 0.05, TH + 0.6, d, true); S.box(F, 1358.4, -1710, 0.5, 3.8, TH - 0.02, TH + 0.62, INK, true);
  const A = new Frame(1355.84, -1710, Q, TOP); S.box(A, 0, 0.02, 9.3, 0.09, 6.12, 7.28, lin('#1c4a4f')); letters(S, A, 0, 6.34, 0.16, 'CINDER GEOTHERMAL', 0.72, lin('#ffe9b0'), 0.05); for (const u of [-6.6, 6.6]) { S.box(A, u, 0.35, 0.3, 0.35, 5.4, 5.5, INK); C.gb.box(A, u, 0.35, 0.24, 0.28, 5.36, 5.4, [1.1, 0.8, 0.45], true); } yield;
  // booth with a window, transformers, and pipes that run up the mountain to nowhere
  { const x = 1351.5, z = -1719.4; both(x, z, 1.7, 1.5, -0.6, 1.0, cream); S.box(F, x, z - 1.42, 1.7, 0.08, 1, 2.5, cream); S.box(F, x + 1.62, z, 0.08, 1.5, 1, 2.5, cream); for (const [u, v] of [[-1.62, 1.42], [1.62, 1.42], [-1.62, -1.42]]) S.box(F, x + u, z + v, 0.08, 0.08, 1, 2.5, cream); both(x, z, 1.95, 1.75, 2.5, 2.72, d, true); C.box(F, x, z, 1.7, 1.5, 1, 2.5); C.gl.box(F, x, z + 1.45, 1.55, 0.01, 1, 2.5, [0.62, 0.8, 0.86]); C.gl.box(F, x - 1.65, z, 0.01, 1.35, 1, 2.5, [0.62, 0.8, 0.86]); }
  for (const [x, z] of [[1344.6, -1726.6], [1348, -1727.2]]) { const y = C.t.gy(x, z) - TOP; S.box(F, x, z, 1.1, 0.8, y - 0.6, y + 2, lin('#5f7a72')); for (let i = 0; i < 5; i++) S.box(F, x - 0.9 + i * 0.45, z + 0.86, 0.06, 0.09, y + 0.2, y + 1.7, lin('#4c645d')); for (const k of [-0.5, 0, 0.5]) S.cyl(F, x + k, z, 0.09, 0.05, y + 2, y + 2.6, 6, rust); C.box(F, x, z, 1.1, 0.9, y - 0.6, y + 2.1); }
  for (const [z, r] of [[-1721.9, 0.42], [-1723.3, 0.34]]) { let p = null; for (let x = 1352; x <= 1400; x += 6) { const y = C.t.gy(x, z) + 1.25 - TOP; if (p) S.beam(F, p[0], p[1], z, x, y, z, r, pipe); else { S.beam(F, x, y, z, x, y - 2.2, z, r, pipe); } S.box(F, x, z, 0.12, r + 0.12, y - 2, y - r + 0.08, d); C.circ(F, x, z, 0.3, y - 2, y, 'pole'); p = [x, y]; } C.box(F, 1354, z, 2.4, r, 0.4, 1.7); }
  { const x = 1358.6, z = -1698, y = C.t.gy(x, z) - TOP; S.cyl(F, x, z, 1.7, 1.25, y - 2, y + 7, 14, c); S.cyl(F, x, z, 1.32, 1.32, y + 6.2, y + 6.8, 14, lin('#c23a22'), false); C.circ(F, x, z, 1.7, y - 2, y + 7, 'stone'); C.smoke(F, x, z, y + 7); }
  for (const [x, z, a] of [[1341.6, -1719.5, 0.4], [1355, -1700.6, 1.2]]) { const y = C.t.gy(x, z) - TOP; C.inst('barrier', F, x, z, y, a, 1, null, 0.9); } C.inst('dumpster', F, 1353.4, -1700.9, C.t.gy(1353.4, -1700.9) - TOP, 0.1, 1, null, 0.95); C.lamp(F, 1343.6, -1718.6, 0, Q, 'lampS'); C.lamp(F, 1354.4, -1714.9, 0, Q, 'lampS'); C.lamp(F, 1354.4, -1705.1, 0, Q, 'lampS');
  C.spot(new Frame(1348.5, -1722.4, 0, TOP), 0, 0, 1.35, 'cartel'); C.spot(new Frame(1339.5, -1721.8, 0, C.t.gy(1339.5, -1721.8)), 0, 0, 0.35, 'cartel'); yield;
}

/** Lake, canal, and a sheet that fills the hall and the lower tunnel when it rises. y = 0 is the level of the lava. aF: 1 on what falls. */
function melt() {
  const p = [], u = [], f = [], ix = []; let v = 0; const put = (x, y, z, U, V, F) => { p.push(x, y, z); u.push(U, V); f.push(F); return v++; };
  const N = 56, c = put(LAKE.x, 0, LAKE.z, LAKE.x, LAKE.z, 0); for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, x = LAKE.x + Math.cos(a) * LAKE.r, z = LAKE.z + Math.sin(a) * LAKE.r; put(x, 0, z, x, z, 0); if (i) ix.push(c, v - 1, v - 2); }
  const sheet = (x0, z0, x1, z1) => { const a = put(x0, 0, z0, x0, z0, 0); put(x0, 0, z1, x0, z1, 0); put(x1, 0, z1, x1, z1, 0); put(x1, 0, z0, x1, z0, 0); ix.push(a, a + 1, a + 2, a, a + 2, a + 3); }; sheet(1434, -1832, 1525, -1712);
  const X = [1487.2, 1488.6, 1490, 1491.4, 1492.8], Y = [662, 667, 672, 677, 682, 686.5]; for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) { const o = put(X[i], Y[j], HALL.z0 + 0.35 + Math.sin(i / 4 * Math.PI) * 0.75, X[i], Y[j], 1); if (i && j) ix.push(o - 6, o - 5, o, o - 6, o, o - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 1)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1590, 676, -1760), 215); return g;
}

/** Everything of the lot. ground(x, z): height of the mountain there. */
export function* buildCaldera(C, ground) {
  const B = new CaveBuf(); C.t.gy = ground; yield* station(C); yield* tunnel(C, B); yield* hall(C, B); yield* bank(C, B); yield* fittings(C, B); yield* terrace(C, B); C.t.cave = B; C.t.lava = melt();
  const at = (x, z, rot, cls, y = DECK) => C.spot(new Frame(x, z, 0, y), 0, 0, rot, cls); at(1499.6, -1775.6, 0, 'cartel'); at(1504.6, -1735, 2.2, 'boss'); at(1568, -1750, Q, 'cartelheli'); for (const [x, z] of [[1355.6, -1716], [1530, -1750]]) C.t.lamps.push(x, x < 1400 ? TOP + 5 : DECK + 7, z); yield;
}
/** Is there a mountain between two places? What goes on inside is not heard outside. */
const under = (q) => sunk(q.x, q.z, q.y + 0.2) !== null;
export const rockBetween = (a, b) => (Math.hypot(b.x - 1480, b.z + 1750) < 420 ? !whereIn(a.x, a.y, a.z) !== !whereIn(b.x, b.y, b.z) : under(a) !== under(b));
