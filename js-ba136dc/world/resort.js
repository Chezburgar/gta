// Frostback Ridge, the ski resort: where the runs, the chairlift and the buildings are,
// and what the mountain looks like under them. The shape is worked out from the lines
// of the runs alone, so everything else (trees, map, skiing, the other skiers) asks here.
import { clamp, clamp01, lerp, smooth, noise2 } from '../core/util.js';

/** Level ground: at the bottom, at the top of the first lift, on the summit, and where the summit runs come out. */
export const BASE = { x: -1330, z: -2508, y: 218, hx: 78, hz: 30 }, TOP = { x: -1200, z: -3150, y: 516, r: 30 }, SUMMIT = { x: -1010, z: -3500, y: 772, r: 32 }, BOWL = { x: -1100, z: -2622, y: 246, r: 24 };
/** The chairlifts: straight lines, one up the middle and one from there to the summit. Chairs hang on both sides of the towers. */
export const LIFTS = [{ x0: -1282, z0: -2552, x1: -1212, z1: -3136 }, { x0: -1215, z0: -3186, x1: -1027, z1: -3478 }].map((q, no) => ({ no, ...q, half: 3.1, speed: 10, slow: 1.8, towers: [] })), LIFT = LIFTS[0];
export const RUNS = [
  { id: 'green', name: 'Marshmallow', level: 'Easy', col: '#3ecf6b', hw: 17, pars: [72, 56, 45], P: [[-1200, -3150], [-1234, -3144], [-1268, -3112], [-1334, -3078], [-1432, -3052], [-1490, -2990], [-1456, -2925], [-1360, -2905], [-1312, -2848], [-1352, -2782], [-1440, -2754], [-1466, -2694], [-1412, -2642], [-1362, -2602], [-1347, -2552]] },
  { id: 'blue', name: 'Long Way Down', level: 'Medium', col: '#4aa3ff', hw: 15, pars: [66, 52, 42], P: [[-1200, -3150], [-1262, -3163], [-1350, -3160], [-1470, -3128], [-1580, -3040], [-1622, -2920], [-1590, -2790], [-1530, -2690], [-1466, -2604], [-1386, -2554]] },
  { id: 'black', name: 'Widowmaker', level: 'Hard', col: '#20242c', hw: 14, pars: [38, 30, 25], P: [[-1200, -3150], [-1156, -3112], [-1118, -3036], [-1132, -2930], [-1108, -2830], [-1146, -2730], [-1204, -2646], [-1258, -2592], [-1316, -2556]] },
  // from the summit. A fall doesn't stop the clock on these
  { id: 'cliffs', name: 'Bad Decision', level: 'Expert', col: '#d8342c', hw: 16, top: SUMMIT, y1: BOWL.y, pars: [95, 76, 64], P: [[-1010, -3500], [-930, -3478], [-828, -3425], [-745, -3330], [-755, -3215], [-830, -3130], [-810, -3020], [-720, -2950], [-715, -2840], [-800, -2755], [-890, -2690], [-985, -2655], [-1062, -2630]] },
  { id: 'grinder', name: 'The Meat Grinder', level: 'Expert', col: '#8a3fd6', hw: 17, top: SUMMIT, y1: BOWL.y, pars: [95, 74, 60], P: [[-1010, -3500], [-985, -3400], [-1045, -3310], [-1040, -3225], [-950, -3185], [-915, -3110], [-965, -3040], [-1030, -2990], [-1025, -2915], [-940, -2870], [-905, -2800], [-965, -2745], [-1045, -2715], [-1092, -2655]] },
  { id: 'air', name: 'Hang Time', level: 'Expert', col: '#ff8a1f', hw: 18, top: SUMMIT, y1: BOWL.y, pars: [120, 97, 83], P: [[-1010, -3500], [-925, -3590], [-800, -3610], [-670, -3560], [-580, -3460], [-560, -3330], [-610, -3205], [-570, -3080], [-490, -2970], [-500, -2840], [-580, -2735], [-690, -2650], [-820, -2600], [-950, -2580], [-1064, -2606]] },
  { id: 'needle', name: 'The Needle', level: 'Extreme', col: '#e0307a', hw: 6.5, chute: 26, top: SUMMIT, y1: TOP.y, pars: [35, 27, 22], P: [[-1010, -3500], [-1085, -3496], [-1180, -3432], [-1268, -3342], [-1290, -3246], [-1264, -3186]] },
];
const X0 = -1770, X1 = -330, Z0 = -3790, Z1 = -2442;
/** How far from a run the mountain gives way to it: the summit runs stand further from what was there. */
const fade = (x, z) => lerp(85, 165, Math.max(smooth(-1080, -940, x), smooth(-3190, -3330, z)));
/** Ramps: how far along, how far to the right of the middle, how high, how long the way up is, half the width. drop: a cliff as wide as the run. */
export const KICKERS = [{ run: 1, s: 330, off: 5, h: 2 }, { run: 1, s: 520, off: -5, h: 2.4 }, { run: 1, s: 700, off: 4, h: 2.8 }, { run: 0, s: 640, off: -8, h: 1.3 }, { run: 0, s: 860, off: 8, h: 1.5 },
  { run: 3, s: 250, h: 5, drop: 60 }, { run: 3, s: 480, h: 8, drop: 75 }, { run: 3, s: 745, h: 6.5, drop: 70 }, { run: 3, s: 1010, h: 10, drop: 85 },
  { run: 4, s: 610, off: -8, h: 2.6 }, { run: 4, s: 610, off: 8, h: 2.6 }, { run: 4, s: 1005, off: 0, h: 3, L: 26, w: 11 },
  { run: 5, s: 200, off: 0, h: 3, L: 26, w: 10 }, { run: 5, s: 400, off: 0, h: 4, L: 28, w: 10 }, { run: 5, s: 640, off: 0, h: 4.8, L: 30, w: 11 }, { run: 5, s: 880, off: -8, h: 3.2, L: 26, w: 8 }, { run: 5, s: 880, off: 9, h: 5.4, L: 30, w: 8 }, { run: 5, s: 1130, off: 0, h: 5.4, L: 32, w: 11 }, { run: 5, s: 1400, off: 0, h: 6, L: 34, w: 11 }, { run: 5, s: 1610, off: 0, h: 8, L: 40, w: 12 },
  { run: 6, s: 170, h: 3.2, drop: 34 }, { run: 6, s: 290, h: 4.4, drop: 38 }];
/** What is in the way: [run, how far along, how far to the right, what, size]. Every row leaves a way through, or can be jumped. */
export const OBSTACLES = (() => {
  const L = [], add = (...q) => L.push(q);
  // rocks and dead trees beside a line that swings from side to side; nothing where people land
  for (const [run, s0, s1, step, what] of [[3, 120, 1240, 27, ['skirock', 'skirock', 'skisnag']], [4, 700, 830, 21, ['skirock']]]) { let n = 0; for (let s = s0; s < s1; s += step, n++) { if (KICKERS.some((k) => k.run === run && s > k.s - 45 && s < k.s + 88)) continue; const c = Math.sin(s / 62) * 8, hw = RUNS[run].hw - 1; for (let i = 0; i < 3; i++) { const o = ((n * 7.3 + i * 11.9 + run * 3) % (2 * hw)) - hw; if (Math.abs(o - c) > 5.6) add(run, s + i * 5, o, what[(n + i) % what.length], 0.9 + ((n * 5 + i * 3) % 7) / 7); } } }
  // logs to jump over, then walls of snow with one gap each
  for (const [s, o] of [[120, -9], [150, 9], [182, 0], [210, -9], [210, 9]]) add(4, s, o, 'skilog', s === 182 ? 9 : 7.6);
  for (const [i, s] of [270, 318, 366, 414, 462].entries()) { const o = [7, -8, 6, -6, 0][i]; for (const e of [-1, 1]) { const a = o + e * 4.6, b = e * 18; if (Math.abs(b - a) > 2) add(4, s, (a + b) / 2, 'skiwall', Math.abs(b - a) / 2); } }
  // snow groomers somebody parked badly
  for (const [s, o] of [[540, -4], [566, 9], [628, -8], [628, 8]]) add(4, s, o, 'groomer', 1); for (const s of [656, 665, 674]) add(5, s, 0, 'groomer', 1); for (const s of [1424, 1434, 1444]) for (const o of [-4, 4]) add(5, s, o, 'groomer', 1);
  for (const s of [225, 345]) add(6, s, s === 225 ? 3.6 : -3.6, 'skirock', 0.9); return L;
})();
/** Balls of snow as high as a man that roll across the Meat Grinder: how far along, which way, seconds between two of them, seconds late. */
export const BALLS = [[850, 1, 3.6, 0], [882, -1, 3.3, 1.2], [914, 1, 3.0, 0.5], [946, -1, 2.8, 1.9]].map(([s, dir, every, late]) => ({ run: 4, s, dir, every, late }));

// ---------------------------------------------------------------- the lines
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), STEP = 6;
for (const r of RUNS) {
  const Q = [], P = r.P; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 40; k++) Q.push([cr(a[0], b[0], c[0], d[0], k / 40), cr(a[1], b[1], c[1], d[1], k / 40)]); } Q.push(P[P.length - 1]);
  let L = 0; for (let i = 1; i < Q.length; i++) L += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); const n = Math.round(L / STEP); r.len = L; r.n = n + 1; r.d = L / n; r.pts = [];
  for (let i = 0, k = 1, s = 0, t = 0; i <= n; i++) { t = i * r.d; let l = 0; while (k < Q.length - 1 && s + (l = Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1])) < t) { s += l; k++; } l = Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]) || 1; const f = clamp01((t - s) / l); r.pts.push([lerp(Q[k - 1][0], Q[k][0], f), 0, lerp(Q[k - 1][1], Q[k][1], f)]); }
  // gentle at the top, steeper and flatter stretches on the way, a long run-out
  const g = r.pts.map((p, i) => { const s = i * r.d; return (0.12 + 0.88 * smooth(8, r.chute ? 55 : 75, s)) * (1 - 0.86 * smooth(L - (r.chute ? 90 : 150), L - 25, s)) * (1 + 0.2 * Math.sin(s / 47 + r.hw)); }); let sum = 0; for (let i = 1; i <= n; i++) sum += (g[i] + g[i - 1]) / 2; r.top ||= TOP; r.y1 ??= BASE.y + 1; let y = r.top.y; r.pts[0][1] = y; for (let i = 1; i <= n; i++) r.pts[i][1] = y -= (r.top.y - r.y1) * (g[i] + g[i - 1]) / 2 / sum;
}
/** A spot on a run: s meters from the top, off meters to the right of the middle. Returns [x, y, z, dirX, dirZ]. */
export function onRun(r, s, off = 0) { const u = clamp(s / r.d, 0, r.n - 1.001), i = u | 0, f = u - i, a = r.pts[i], b = r.pts[i + 1], p = r.pts[Math.max(0, i - 1)], q = r.pts[Math.min(r.n - 1, i + 2)], dx = lerp(b[0] - p[0], q[0] - a[0], f), dz = lerp(b[2] - p[2], q[2] - a[2], f), l = Math.hypot(dx, dz) || 1; return [lerp(a[0], b[0], f) - dz / l * off, lerp(a[1], b[1], f), lerp(a[2], b[2], f) + dx / l * off, dx / l, dz / l]; }
/** The closest spot on a run: {s, d (to the side, right is positive)}. */
export function alongRun(r, x, z) { let b = 0, bd = 1e12; for (let i = 0; i < r.n; i++) { const p = r.pts[i], d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; b = i; } } const [px, , pz, dx, dz] = onRun(r, b * r.d), t = (x - px) * dx + (z - pz) * dz; return { s: clamp(b * r.d + t, 0, r.len), d: -(x - px) * dz + (z - pz) * dx, dist: Math.sqrt(bd) }; }

// ---------------------------------------------------------------- the mountain
const N = []; for (const r of RUNS) for (const p of r.pts) N.push([p[0], p[2], p[1], r.hw]);
for (let x = BASE.x - BASE.hx; x <= BASE.x + BASE.hx; x += 13) for (let z = BASE.z - BASE.hz; z <= BASE.z + BASE.hz; z += 12) N.push([x, z, BASE.y, 8]);
for (const T of [TOP, SUMMIT, BOWL]) for (let a = 0; a < 19; a++) { const R = a ? (a < 7 ? 13 : 26) : 0, q = a < 7 ? a * 1.0472 : a * 0.5236; N.push([T.x + Math.cos(q) * R, T.z + Math.sin(q) * R, T.y, 9]); }
for (const [x, z] of [[-1215, -3186], [-1206, -3200], [-1228, -3180], [-1220, -3196], [-1200, -3184], [-1240, -3172], [-1262, -3182]]) N.push([x, z, TOP.y, 9]); // by the second lift
export const inResort = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
/** The points and ramps that matter in one square of 32 meters, worked out when first asked for. */
const CELLS = new Map(), REACH = 215;
function near(x, z) {
  const i = Math.floor(x / 32), j = Math.floor(z / 32), k = i * 4096 + j; let c = CELLS.get(k); if (c) return c; const cx = i * 32 + 16, cz = j * 32 + 16, pick = (r) => N.filter((p) => (p[0] - cx) ** 2 + (p[1] - cz) ** 2 < r * r); c = { all: pick(REACH + 23), ramps: KN.filter((q) => Math.hypot(q.x - cx, q.z - cz) < q.L + q.w + 40), close: [] }; let m = 1e9; for (const p of c.all) m = Math.min(m, Math.hypot(p[0] - cx, p[1] - cz) - p[3]); c.close = c.all.filter((p) => Math.hypot(p[0] - cx, p[1] - cz) - p[3] < m + 47); CELLS.set(k, c); return c;
}
/** How far beyond the edge of the nearest run or level ground. */
export function pisteGap(x, z) { if (!inResort(x, z)) return 1e3; let m = 1e3; for (const p of near(x, z).close) { const d = Math.sqrt((p[0] - x) ** 2 + (p[1] - z) ** 2) - p[3]; if (d < m) m = d; } return m; }
export const KN = KICKERS.map((k) => { const r = RUNS[k.run], [x, , z, dx, dz] = onRun(r, k.s, k.off || 0); return { x, z, dx, dz, h: k.h, L: k.drop || k.L || 22, w: k.drop ? r.hw + (r.chute ? 5 : 9) : k.w || 8, edge: k.drop ? r.hw + 0.9 : (k.w || 8) - 2.4, drop: !!k.drop, big: k.h > 2.9 }; });
const CHUTES = RUNS.filter((r) => r.chute);
/** Ground height of the resort, h being what the mountain would have without it. */
export function skiShape(x, z, h) {
  if (!inResort(x, z)) return h; const C = near(x, z), FADE = fade(x, z); let sw = 0, sy = 0, m = 1e9;
  for (const p of C.close) { const d = Math.sqrt((p[0] - x) ** 2 + (p[1] - z) ** 2) - p[3]; if (d < m) m = d; } if (m > FADE) return h; const e = -lerp(2.2, 1.15, smooth(2, 45, m)); // level across a run, an even slope from one run to the next
  for (const p of C.all) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q > REACH * REACH) continue; const w = (q + 50) ** e * (1 - q / (REACH * REACH)) ** 2; sw += w; sy += w * p[2]; } const F = sy / sw, k = (1 - smooth(5, FADE, m)) * smooth(Z1, Z1 - 24, z) * smooth(Z0, Z0 + 60, z) * smooth(X0, X0 + 60, x) * smooth(X1, X1 - 60, x); let y = lerp(h, F, k);
  // walls of rock on both sides of the narrow one
  for (const r of CHUTES) { let b = 1e9, bi = 0; for (let i = 0; i < r.n; i++) { const p = r.pts[i], d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < b) { b = d; bi = i; } } const g = Math.sqrt(b) - r.hw, s = bi * r.d; if (g > 1 && g < 60) y += r.chute * (1 + noise2(x / 14, z / 14, 7713) * 0.35) * smooth(1, 15, g) * smooth(60, 24, g) * smooth(52, 105, s) * smooth(r.len - 35, r.len - 95, s); }
  if (m < 14) { y += noise2(x / 23, z / 23, 7711) * 0.3 * smooth(14, 2, m) * smooth(BASE.y + 3, BASE.y + 16, F) * smooth(1.5, 7, Math.abs(F - TOP.y)) * smooth(1.5, 7, Math.abs(F - BOWL.y)) * smooth(SUMMIT.y - 1, SUMMIT.y - 7, F); }
  for (const q of C.ramps) { const dx = x - q.x, dz = z - q.z, u = dx * q.dx + dz * q.dz, v = Math.abs(-dx * q.dz + dz * q.dx); if (u > -q.L && u < 11 && v < q.w) y += q.h * smooth(-q.L, 0, u) * (q.big ? smooth(10.5, 3.5, u) : smooth(8, 1.5, u)) * smooth(q.w, q.w - 3.5, v); }
  return y;
}
/** 1 where the resort keeps the ground white, all year round. */
export function snowMask(x, z) { if (!inResort(x, z)) return 0; const n = noise2(x / 40, z / 40, 7712) * 16; const FADE = fade(x, z); return smooth(FADE + 10, FADE - 22, pisteGap(x, z) + n) * smooth(Z1 + 2, Z1 - 16, z + n * 0.4); }

// ---------------------------------------------------------------- the lift
for (const L of LIFTS) { const dx = L.x1 - L.x0, dz = L.z1 - L.z0, l = Math.hypot(dx, dz), turn = Math.PI * L.half; Object.assign(L, { len: l, dx: dx / l, dz: dz / l, turn, loop: 2 * l + 2 * turn, down: l + turn }); }
/** Fills in the towers (meters along the line, height of the rope above sea level). ground(x, z): height of the finished ground. */
export function raiseLift(ground, LIFT) {
  const towers = LIFT.towers; if (towers.length) return towers; const at = (s) => ground(LIFT.x0 + LIFT.dx * s, LIFT.z0 + LIFT.dz * s), low = (s) => Math.max(at(s), at(s - 4), at(s + 4)); towers.push([0, at(0) + 4.6], [24, at(24) + 6.4]);
  let s = 72; while (s < LIFT.len - 110) { let b = s, bd = -1e9; for (let q = s - 12; q <= s + 12; q += 4) { const g = pisteGap(LIFT.x0 + LIFT.dx * q, LIFT.z0 + LIFT.dz * q), v = Math.min(g, 8) * 3 + low(q) - (at(q - 40) + at(q + 40)) / 2; if (v > bd && q < LIFT.len - 90) { bd = v; b = q; } } towers.push([b, low(b) + 10.5]); s = b + 60; } towers.push([LIFT.len - 46, at(LIFT.len - 46) + 8.6], [LIFT.len - 22, at(LIFT.len - 22) + 6.4], [LIFT.len, at(LIFT.len) + 4.6]);
  // the rope never comes closer to the snow than six meters, except at both ends
  for (let k = 0; k < 40; k++) for (let i = 2; i < towers.length - 2; i++) { const a = towers[i - 1][0], b = towers[i][0]; for (let q = a + 3; q < b; q += 5) { if (ropeY(q, LIFT) > at(q) + 6.4 + 4 * smooth(24, 70, Math.min(q, LIFT.len - q)) || q < 34 || q > LIFT.len - 34) continue; if (i > 2 && i < towers.length - 1) towers[i - 1][1] += 0.2; if (i < towers.length - 2) towers[i][1] += 0.2; } }
  return towers;
}
/** Height of the rope s meters from the bottom. */
export function ropeY(s, LIFT) { const towers = LIFT.towers; s = clamp(s, 0, LIFT.len); let i = 1; while (i < towers.length - 1 && towers[i][0] < s) i++; const [a, ya] = towers[i - 1], [b, yb] = towers[i], f = (s - a) / (b - a || 1); return lerp(ya, yb, f) - f * (1 - f) * (b - a) * 0.045; }
/** Chairs crawl through both stations and hurry in between. ride holds where one is after every quarter of a second. */
const SLOWN = 9;
for (const L of LIFTS) { const T = [0], pace = (u) => { const q = u % L.down, d = Math.max(0, Math.min(q - SLOWN, L.len - SLOWN - q)); return Math.min(L.speed, Math.sqrt(L.slow ** 2 + 4.6 * d)); }; for (let u = 0; ;) { for (let k = 0; k < 10; k++) u += pace(u) * 0.025; if (u >= L.loop) break; T.push(u); } T.push(L.loop); L.ride = T; L.cycle = (T.length - 1) * 0.25; L.chairs = Math.round(L.cycle / 2.6); }
/** Where chair i is at that time, in meters around the loop. The same for everybody. */
export const chairU = (i, time, L) => { const k = ((((time / L.cycle + i / L.chairs) % 1) + 1) % 1) * (L.ride.length - 1), j = Math.min(L.ride.length - 2, Math.floor(k)); return lerp(L.ride[j], L.ride[j + 1], k - j); };
/** A chair u meters around the loop: up on the right, round the wheel, down on the left. Fills in [x, y, z, dirX, dirZ] of the rope there. */
export function chairAt(u, out, L) {
  const TURN = L.turn; u = ((u % L.loop) + L.loop) % L.loop; const rx = -L.dz, rz = L.dx, H = L.half; let s, o, dx = L.dx, dz = L.dz;
  if (u < L.len) { s = u; o = H; } else if (u < L.len + TURN) { const a = (u - L.len) / H; s = L.len + Math.sin(a) * H; o = Math.cos(a) * H; dx = L.dx * Math.cos(a) - rx * Math.sin(a); dz = L.dz * Math.cos(a) - rz * Math.sin(a); } else if (u < 2 * L.len + TURN) { s = 2 * L.len + TURN - u; o = -H; dx = -dx; dz = -dz; } else { const a = (u - 2 * L.len - TURN) / H; s = -Math.sin(a) * H; o = -Math.cos(a) * H; dx = -L.dx * Math.cos(a) + rx * Math.sin(a); dz = -L.dz * Math.cos(a) + rz * Math.sin(a); }
  out[0] = L.x0 + L.dx * s + rx * o; out[1] = ropeY(s, L); out[2] = L.z0 + L.dz * s + rz * o; out[3] = dx; out[4] = dz; return out;
}

// ---------------------------------------------------------------- what stands where (drawn in ridge.js)
/** Where the lodge stands, looking up at the mountain. */
export const LODGE = { x: -1356, z: -2486, y: BASE.y + 0.06, ang: Math.PI, a: 13, b: 7.5 };
const face = (dx, dz) => Math.atan2(-dx, dz); // the frame whose front looks along (dx, dz)

/** Everything that stands in one spot: [type, x, z, angle, height, what else it has to know]. */
export function plots(terrainHeight) {
  const L = [['lodge', LODGE.x, LODGE.z, LODGE.ang, LODGE.y, { name: 'Frostback Ridge' }], ['skipark', -1290, -2494, 0, BASE.y + 0.02], ['skihut', TOP.x + 22, TOP.z - 14, 0.5, TOP.y]];
  for (const LIFT of LIFTS) { L.push(['liftend', LIFT.x0, LIFT.z0, face(LIFT.dx, LIFT.dz), terrainHeight(LIFT.x0, LIFT.z0)], ['liftend', LIFT.x1, LIFT.z1, face(-LIFT.dx, -LIFT.dz), terrainHeight(LIFT.x1, LIFT.z1), { top: true }]); const towers = raiseLift(terrainHeight, LIFT); for (let i = 1; i < towers.length - 1; i++) { const [s, y] = towers[i], x = LIFT.x0 + LIFT.dx * s, z = LIFT.z0 + LIFT.dz * s, g = terrainHeight(x, z); L.push(['liftpole', x, z, face(LIFT.dx, LIFT.dz), g, { h: y - g, no: i }]); } }
  RUNS.forEach((r, k) => {
    for (const [s, end] of [[START[k], 0], [r.len - 16, 1]]) { const [x, y, z, dx, dz] = onRun(r, s); L.push(['skigate', x, z, face(-dx, -dz), terrainHeight(x, z), { run: k, end }]); }
    let n = 0; const gap = k > 2 ? 46 : 34; for (let s = START[k] + gap; s < r.len - 34; s += gap, n++) for (const e of [-1, 1]) { const [x, , z, dx, dz] = onRun(r, s, e * (r.hw + 0.6)); if (clear(r, x, z)) L.push(['skipole', x, z, face(dx, dz), terrainHeight(x, z), { run: k, lamp: (n % 2 === 0) === (e < 0) && n % 2 === (e < 0 ? 0 : 1), e }]); }
  });
  KN.forEach((q, i) => { L.push(['kicker', q.x, q.z, face(q.dx, q.dz), terrainHeight(q.x, q.z), { run: KICKERS[i].run, no: i }]); }); for (const [run, s, off, what, size] of OBSTACLES) { const [x, , z, dx, dz] = onRun(RUNS[run], s, off); L.push([what, x, z, face(dx, dz), terrainHeight(x, z), { size, run }]); } return L;
}
/** Meters below the top where the gate of each run stands. */
export const START = [44, 52, 40, 46, 46, 46, 46];
/** Not in the middle of another run. */
const clear = (r, x, z) => RUNS.every((q) => q === r || q.pts.every((p) => (p[0] - x) ** 2 + (p[2] - z) ** 2 > (q.hw + 2) ** 2)) && LIFTS.every((L) => Math.abs(-(x - L.x0) * L.dz + (z - L.z0) * L.dx) > 6);
