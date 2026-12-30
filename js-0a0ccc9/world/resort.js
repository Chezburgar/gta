// Frostback Ridge, the ski resort: where the runs, the chairlift and the buildings are,
// and what the mountain looks like under them. The shape is worked out from the lines
// of the runs alone, so everything else (trees, map, skiing, the other skiers) asks here.
import { clamp, clamp01, lerp, smooth, noise2 } from '../core/util.js';

/** Level ground at the bottom and at the top. */
export const BASE = { x: -1330, z: -2508, y: 218, hx: 78, hz: 30 }, TOP = { x: -1200, z: -3150, y: 516, r: 30 };
/** The chairlift: a straight line up the middle. Chairs hang on both sides of the towers. */
export const LIFT = { x0: -1282, z0: -2552, x1: -1212, z1: -3136, half: 3.1, speed: 10, slow: 1.8 };
export const RUNS = [
  { id: 'green', name: 'Marshmallow', level: 'Easy', col: '#3ecf6b', hw: 17, pars: [72, 56, 45], P: [[-1200, -3150], [-1234, -3144], [-1268, -3112], [-1334, -3078], [-1432, -3052], [-1490, -2990], [-1456, -2925], [-1360, -2905], [-1312, -2848], [-1352, -2782], [-1440, -2754], [-1466, -2694], [-1412, -2642], [-1362, -2602], [-1347, -2552]] },
  { id: 'blue', name: 'Long Way Down', level: 'Medium', col: '#4aa3ff', hw: 15, pars: [66, 52, 42], P: [[-1200, -3150], [-1262, -3163], [-1350, -3160], [-1470, -3128], [-1580, -3040], [-1622, -2920], [-1590, -2790], [-1530, -2690], [-1466, -2604], [-1386, -2554]] },
  { id: 'black', name: 'Widowmaker', level: 'Hard', col: '#20242c', hw: 14, pars: [38, 30, 25], P: [[-1200, -3150], [-1156, -3112], [-1118, -3036], [-1132, -2930], [-1108, -2830], [-1146, -2730], [-1204, -2646], [-1258, -2592], [-1316, -2556]] },
];
const X0 = -1770, X1 = -960, Z0 = -3290, Z1 = -2442, FADE = 85;
/** Kickers on the blue run: how far along, how far to the right of the middle, how high. */
export const KICKERS = [{ run: 1, s: 330, off: 5, h: 2 }, { run: 1, s: 520, off: -5, h: 2.4 }, { run: 1, s: 700, off: 4, h: 2.8 }, { run: 0, s: 640, off: -8, h: 1.3 }, { run: 0, s: 860, off: 8, h: 1.5 }];

// ---------------------------------------------------------------- the lines
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), STEP = 6;
for (const r of RUNS) {
  const Q = [], P = r.P; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 40; k++) Q.push([cr(a[0], b[0], c[0], d[0], k / 40), cr(a[1], b[1], c[1], d[1], k / 40)]); } Q.push(P[P.length - 1]);
  let L = 0; for (let i = 1; i < Q.length; i++) L += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); const n = Math.round(L / STEP); r.len = L; r.n = n + 1; r.d = L / n; r.pts = [];
  for (let i = 0, k = 1, s = 0, t = 0; i <= n; i++) { t = i * r.d; let l = 0; while (k < Q.length - 1 && s + (l = Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1])) < t) { s += l; k++; } l = Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]) || 1; const f = clamp01((t - s) / l); r.pts.push([lerp(Q[k - 1][0], Q[k][0], f), 0, lerp(Q[k - 1][1], Q[k][1], f)]); }
  // gentle at the top, steeper and flatter stretches on the way, a long run-out
  const g = r.pts.map((p, i) => { const s = i * r.d; return (0.12 + 0.88 * smooth(8, 75, s)) * (1 - 0.86 * smooth(L - 150, L - 25, s)) * (1 + 0.2 * Math.sin(s / 47 + r.hw)); }); let sum = 0; for (let i = 1; i <= n; i++) sum += (g[i] + g[i - 1]) / 2; let y = TOP.y; r.pts[0][1] = y; for (let i = 1; i <= n; i++) r.pts[i][1] = y -= (TOP.y - BASE.y - 1) * (g[i] + g[i - 1]) / 2 / sum;
}
/** A spot on a run: s meters from the top, off meters to the right of the middle. Returns [x, y, z, dirX, dirZ]. */
export function onRun(r, s, off = 0) { const u = clamp(s / r.d, 0, r.n - 1.001), i = u | 0, f = u - i, a = r.pts[i], b = r.pts[i + 1], p = r.pts[Math.max(0, i - 1)], q = r.pts[Math.min(r.n - 1, i + 2)], dx = lerp(b[0] - p[0], q[0] - a[0], f), dz = lerp(b[2] - p[2], q[2] - a[2], f), l = Math.hypot(dx, dz) || 1; return [lerp(a[0], b[0], f) - dz / l * off, lerp(a[1], b[1], f), lerp(a[2], b[2], f) + dx / l * off, dx / l, dz / l]; }
/** The closest spot on a run: {s, d (to the side, right is positive)}. */
export function alongRun(r, x, z) { let b = 0, bd = 1e12; for (let i = 0; i < r.n; i++) { const p = r.pts[i], d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; b = i; } } const [px, , pz, dx, dz] = onRun(r, b * r.d), t = (x - px) * dx + (z - pz) * dz; return { s: clamp(b * r.d + t, 0, r.len), d: -(x - px) * dz + (z - pz) * dx, dist: Math.sqrt(bd) }; }

// ---------------------------------------------------------------- the mountain
const N = []; for (const r of RUNS) for (const p of r.pts) N.push([p[0], p[2], p[1], r.hw]);
for (let x = BASE.x - BASE.hx; x <= BASE.x + BASE.hx; x += 13) for (let z = BASE.z - BASE.hz; z <= BASE.z + BASE.hz; z += 12) N.push([x, z, BASE.y, 8]);
for (let a = 0; a < 19; a++) { const R = a ? (a < 7 ? 13 : 26) : 0, q = a < 7 ? a * 1.0472 : a * 0.5236; N.push([TOP.x + Math.cos(q) * R, TOP.z + Math.sin(q) * R, TOP.y, 9]); }
export const inResort = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
/** How far beyond the edge of the nearest run or level ground. */
export function pisteGap(x, z) { if (!inResort(x, z)) return 1e3; let m = 1e9; for (const p of N) { const d = Math.sqrt((p[0] - x) ** 2 + (p[1] - z) ** 2) - p[3]; if (d < m) m = d; } return m; }
export const KN = KICKERS.map((k) => { const [x, , z, dx, dz] = onRun(RUNS[k.run], k.s, k.off); return { x, z, dx, dz, h: k.h }; });
/** Ground height of the resort, h being what the mountain would have without it. */
export function skiShape(x, z, h) {
  if (!inResort(x, z)) return h; let sw = 0, sy = 0, m = 1e9;
  for (const p of N) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2, d = Math.sqrt(q) - p[3]; if (d < m) m = d; } if (m > FADE) return h; const e = -lerp(2.2, 1.15, smooth(2, 45, m)); // level across a run, an even slope from one run to the next
  for (const p of N) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q > 60000) continue; const w = (q + 50) ** e; sw += w; sy += w * p[2]; } const F = sy / sw, k = (1 - smooth(5, FADE, m)) * smooth(Z1, Z1 - 24, z) * smooth(X0, X0 + 60, x) * smooth(X1, X1 - 60, x); let y = lerp(h, F, k);
  if (m < 14) { y += noise2(x / 23, z / 23, 7711) * 0.3 * smooth(14, 2, m) * smooth(BASE.y + 3, BASE.y + 16, F) * smooth(TOP.y - 2, TOP.y - 12, F); for (const q of KN) { const dx = x - q.x, dz = z - q.z, u = dx * q.dx + dz * q.dz, v = Math.abs(-dx * q.dz + dz * q.dx); if (u > -22 && u < 8 && v < 8) y += q.h * smooth(-22, 0, u) * smooth(8, 1.5, u) * smooth(8, 4.5, v); } }
  return y;
}
/** 1 where the resort keeps the ground white, all year round. */
export function snowMask(x, z) { if (!inResort(x, z)) return 0; const n = noise2(x / 40, z / 40, 7712) * 16; return smooth(FADE + 10, FADE - 22, pisteGap(x, z) + n) * smooth(Z1 + 2, Z1 - 16, z + n * 0.4); }

// ---------------------------------------------------------------- the lift
{ const dx = LIFT.x1 - LIFT.x0, dz = LIFT.z1 - LIFT.z0, l = Math.hypot(dx, dz); Object.assign(LIFT, { len: l, dx: dx / l, dz: dz / l }); }
/** Towers: meters along the line, height of the rope above sea level. Filled in once the ground is known. */
export const towers = [];
/** ground(x, z): height of the finished ground. */
export function raiseLift(ground) {
  if (towers.length) return towers; const at = (s) => ground(LIFT.x0 + LIFT.dx * s, LIFT.z0 + LIFT.dz * s), low = (s) => Math.max(at(s), at(s - 4), at(s + 4)); towers.push([0, at(0) + 4.6], [24, at(24) + 6.4]);
  let s = 72; while (s < LIFT.len - 110) { let b = s, bd = -1e9; for (let q = s - 12; q <= s + 12; q += 4) { const g = pisteGap(LIFT.x0 + LIFT.dx * q, LIFT.z0 + LIFT.dz * q), v = Math.min(g, 8) * 3 + low(q) - (at(q - 40) + at(q + 40)) / 2; if (v > bd && q < LIFT.len - 90) { bd = v; b = q; } } towers.push([b, low(b) + 10.5]); s = b + 60; } towers.push([LIFT.len - 46, at(LIFT.len - 46) + 8.6], [LIFT.len - 22, at(LIFT.len - 22) + 6.4], [LIFT.len, at(LIFT.len) + 4.6]);
  // the rope never comes closer to the snow than six meters, except at both ends
  for (let k = 0; k < 40; k++) for (let i = 2; i < towers.length - 2; i++) { const a = towers[i - 1][0], b = towers[i][0]; for (let q = a + 3; q < b; q += 5) { if (ropeY(q) > at(q) + 6.4 + 4 * smooth(24, 70, Math.min(q, LIFT.len - q)) || q < 34 || q > LIFT.len - 34) continue; if (i > 2 && i < towers.length - 1) towers[i - 1][1] += 0.2; if (i < towers.length - 2) towers[i][1] += 0.2; } }
  return towers;
}
/** Height of the rope s meters from the bottom. */
export function ropeY(s) { s = clamp(s, 0, LIFT.len); let i = 1; while (i < towers.length - 1 && towers[i][0] < s) i++; const [a, ya] = towers[i - 1], [b, yb] = towers[i], f = (s - a) / (b - a || 1); return lerp(ya, yb, f) - f * (1 - f) * (b - a) * 0.045; }
/** A chair u meters around the loop: up on the right, round the wheel, down on the left. Returns [x, y, z, dirX, dirZ] of the rope there. */
const TURN = Math.PI * LIFT.half; export const LOOP = 2 * LIFT.len + 2 * TURN;
/** Chairs crawl through both stations and hurry in between. RIDE holds where one is after every quarter of a second. */
const SLOWN = 9, RIDE = (() => { const T = [0], pace = (u) => { const q = u % (LIFT.len + TURN), d = Math.max(0, Math.min(q - SLOWN, LIFT.len - SLOWN - q)); return Math.min(LIFT.speed, Math.sqrt(LIFT.slow ** 2 + 4.6 * d)); }; for (let u = 0; ;) { for (let k = 0; k < 10; k++) u += pace(u) * 0.025; if (u >= LOOP) break; T.push(u); } T.push(LOOP); return T; })();
export const CYCLE = (RIDE.length - 1) * 0.25, CHAIRS = Math.round(CYCLE / 2.6);
/** Where chair i is at that time, in meters around the loop. The same for everybody. */
export const chairU = (i, time) => { const k = ((((time / CYCLE + i / CHAIRS) % 1) + 1) % 1) * (RIDE.length - 1), j = Math.min(RIDE.length - 2, Math.floor(k)); return lerp(RIDE[j], RIDE[j + 1], k - j); };
export const DOWN = LIFT.len + TURN;
export function chairAt(u, out = [0, 0, 0, 0, 0]) {
  u = ((u % LOOP) + LOOP) % LOOP; const L = LIFT, rx = -L.dz, rz = L.dx, H = L.half; let s, o, dx = L.dx, dz = L.dz;
  if (u < L.len) { s = u; o = H; } else if (u < L.len + TURN) { const a = (u - L.len) / H; s = L.len + Math.sin(a) * H; o = Math.cos(a) * H; dx = L.dx * Math.cos(a) - rx * Math.sin(a); dz = L.dz * Math.cos(a) - rz * Math.sin(a); } else if (u < 2 * L.len + TURN) { s = 2 * L.len + TURN - u; o = -H; dx = -dx; dz = -dz; } else { const a = (u - 2 * L.len - TURN) / H; s = -Math.sin(a) * H; o = -Math.cos(a) * H; dx = -L.dx * Math.cos(a) + rx * Math.sin(a); dz = -L.dz * Math.cos(a) + rz * Math.sin(a); }
  out[0] = L.x0 + L.dx * s + rx * o; out[1] = ropeY(s); out[2] = L.z0 + L.dz * s + rz * o; out[3] = dx; out[4] = dz; return out;
}

// ---------------------------------------------------------------- what stands where (drawn in ridge.js)
/** Where the lodge stands, looking up at the mountain. */
export const LODGE = { x: -1356, z: -2486, y: BASE.y + 0.06, ang: Math.PI, a: 13, b: 7.5 };
const face = (dx, dz) => Math.atan2(-dx, dz); // the frame whose front looks along (dx, dz)

/** Everything that stands in one spot: [type, x, z, angle, height, what else it has to know]. */
export function plots(terrainHeight) {
  const L = [['lodge', LODGE.x, LODGE.z, LODGE.ang, LODGE.y, { name: 'Frostback Ridge' }], ['skipark', -1290, -2494, 0, BASE.y + 0.02], ['liftend', LIFT.x0, LIFT.z0, face(LIFT.dx, LIFT.dz), terrainHeight(LIFT.x0, LIFT.z0)], ['liftend', LIFT.x1, LIFT.z1, face(-LIFT.dx, -LIFT.dz), terrainHeight(LIFT.x1, LIFT.z1), { top: true }], ['skihut', TOP.x + 22, TOP.z - 14, 0.5, TOP.y]];
  raiseLift(terrainHeight); for (let i = 1; i < towers.length - 1; i++) { const [s, y] = towers[i], x = LIFT.x0 + LIFT.dx * s, z = LIFT.z0 + LIFT.dz * s, g = terrainHeight(x, z); L.push(['liftpole', x, z, face(LIFT.dx, LIFT.dz), g, { h: y - g, no: i }]); }
  RUNS.forEach((r, k) => {
    for (const [s, end] of [[START[k], 0], [r.len - 16, 1]]) { const [x, y, z, dx, dz] = onRun(r, s); L.push(['skigate', x, z, face(-dx, -dz), terrainHeight(x, z), { run: k, end }]); }
    let n = 0; for (let s = START[k] + 34; s < r.len - 34; s += 34, n++) for (const e of [-1, 1]) { const [x, , z, dx, dz] = onRun(r, s, e * (r.hw + 0.6)); if (clear(r, x, z)) L.push(['skipole', x, z, face(dx, dz), terrainHeight(x, z), { run: k, lamp: (n % 2 === 0) === (e < 0) && n % 2 === (e < 0 ? 0 : 1), e }]); }
  });
  for (const q of KICKERS) { const r = RUNS[q.run], [x, , z, dx, dz] = onRun(r, q.s, q.off); L.push(['kicker', x, z, face(dx, dz), terrainHeight(x, z), { run: q.run }]); } return L;
}
/** Meters below the top where the gate of each run stands. */
export const START = [44, 52, 40];
/** Not in the middle of another run. */
const clear = (r, x, z) => RUNS.every((q) => q === r || q.pts.every((p) => (p[0] - x) ** 2 + (p[2] - z) ** 2 > (q.hw + 2) ** 2)) && Math.abs(-(x - LIFT.x0) * LIFT.dz + (z - LIFT.z0) * LIFT.dx) > 6;
