// Road graph: street grids, routed country roads, bridges and GPS pathfinding.
import { BASE, plots } from './resort.js';
import { RNG, clamp, lerp, smooth, noise2, segDist2, catmull, hash2 } from '../core/util.js';
import { WORLD, HALF, DISTRICTS, SPECIAL, JUNCTIONS, LINKS, ROAD_TYPES, SEED, HOODS, AREAS, CIRCUIT, LAKES, VOLCANO } from './layout.js';
import {
  DISTRICT, toLocal, toWorld, naturalHeight, districtBlend, districtDist, districtAt, addSegment, coastDist, overThere, riverDist,
  segs, addPad, desertness, forestness, farmness, terrainHeight, CIRCUIT_LOOP,
} from './terrain.js';

export const nodes = [];
export const edges = [];
export const features = [];      // roadside buildings and landmarks
export const gates = new Map();  // "district:i,j" or junction name -> node id

const STEP = 11;                 // spacing of points along curved roads
const w2 = [0, 0];

function addNode(x, z, y, extra) {
  const n = { id: nodes.length, x, z, y, edges: [], sig: false, r: 6, ...extra };
  nodes.push(n); return n;
}
function addEdge(a, b, type, pts, extra) {
  const T = ROAD_TYPES[type];
  let len = 0;
  for (let i = 3; i < pts.length; i += 3) len += Math.hypot(pts[i] - pts[i - 3], pts[i + 2] - pts[i - 1]);
  const e = { id: edges.length, a: a.id, b: b.id, type, pts, n: pts.length / 3, len, w: T.width, T, trimA: 0, trimB: 0, bridge: null, axis: -1, dist: null, ...extra };
  edges.push(e); a.edges.push(e.id); b.edges.push(e.id);
  return e;
}

// ---------------------------------------------------------------- street grids
function buildGrids() {
  for (const d of DISTRICTS) {
    const rng = new RNG('grid' + d.id);
    if (d.id === 'air') { buildAirport(d); continue; }
    // slightly irregular block sizes
    const line = (n, pitch) => {
      const a = [];
      for (let i = 0; i <= n; i++) a.push((i - n / 2) * pitch + (i === 0 || i === n ? 0 : rng.range(-0.11, 0.11) * pitch));
      return a;
    };
    d.us = line(d.nu, d.du); d.vs = line(d.nv, d.dv);
    const midU = d.nu >> 1, midV = d.nv >> 1;
    d.aveU = d.us.map((_, i) => d.ave < 9 && (i % d.ave === midU % d.ave));
    d.aveV = d.vs.map((_, j) => d.ave < 9 && (j % d.ave === midV % d.ave));
    d.wu = d.aveU.map((a) => (a ? 17 : 11)); d.wv = d.aveV.map((a) => (a ? 17 : 11));
    d.special = SPECIAL.filter((s) => s[0] === d.id).map((s) => ({ i0: s[1], j0: s[2], i1: s[3], j1: s[4], type: s[5], name: s[6] }));
    const inSpecialNode = (i, j) => d.special.some((s) => i > s.i0 && i < s.i1 && j > s.j0 && j < s.j1);
    d.nodeAt = [];
    for (let j = 0; j <= d.nv; j++) for (let i = 0; i <= d.nu; i++) {
      if (inSpecialNode(i, j)) { d.nodeAt.push(-1); continue; }
      toWorld(d, d.us[i], d.vs[j], w2);
      const n = addNode(w2[0], w2[1], d.elev, { d, i, j, r: Math.max(d.wu[i], d.wv[j]) / 2 });
      d.nodeAt.push(n.id); gates.set(`${d.id}:${i},${j}`, n.id);
    }
    const at = (i, j) => d.nodeAt[j * (d.nu + 1) + i];
    const link = (i, j, k, l, ave, axis) => {
      const a = at(i, j), b = at(k, l);
      if (a < 0 || b < 0) return;
      for (const s of d.special) { // edges crossing a merged lot
        if (axis === 0 && j > s.j0 && j < s.j1 && i >= s.i0 && k <= s.i1) return;
        if (axis === 1 && i > s.i0 && i < s.i1 && j >= s.j0 && l <= s.j1) return;
      }
      const A = nodes[a], B = nodes[b];
      const e = addEdge(A, B, ave ? 'avenue' : 'street', new Float64Array([A.x, A.y, A.z, B.x, B.y, B.z]), { axis, d, grid: true, gi: i, gj: j });
      e.trimA = (axis === 0 ? d.wu[i] : d.wv[j]) / 2; e.trimB = (axis === 0 ? d.wu[k] : d.wv[l]) / 2;
    };
    for (let j = 0; j <= d.nv; j++) for (let i = 0; i < d.nu; i++) link(i, j, i + 1, j, d.aveV[j], 0);
    for (let i = 0; i <= d.nu; i++) for (let j = 0; j < d.nv; j++) link(i, j, i, j + 1, d.aveU[i], 1);
    for (let j = 0; j <= d.nv; j++) for (let i = 0; i <= d.nu; i++) {
      const id = at(i, j); if (id < 0) continue;
      nodes[id].sig = (d.aveU[i] || d.aveV[j]) && d.style !== 'military' && d.style !== 'luxury' && nodes[id].edges.length >= 3;
    }
  }
}

function buildAirport(d) {
  const mk = (u, v, name) => { toWorld(d, u, v, w2); const n = addNode(w2[0], w2[1], d.elev, { d, r: 8 }); if (name) gates.set('air:' + name, n.id); return n; };
  const straight = (a, b, t) => { const e = addEdge(a, b, t, new Float64Array([a.x, a.y, a.z, b.x, b.y, b.z]), { d, airport: true }); e.trimA = e.trimB = 7; };
  const gate = mk(120, -500, 'gate'), top = mk(120, -400), w = mk(-1150, -400, 'gateW'), e = mk(980, -400), t1 = mk(-420, -400), t2 = mk(-420, -290), t3 = mk(420, -290), t4 = mk(420, -400);
  straight(gate, top, 'avenue'); straight(w, t1, 'street'); straight(t1, top, 'street'); straight(top, t4, 'street'); straight(t4, e, 'street');
  straight(t1, t2, 'street'); straight(t2, t3, 'street'); straight(t3, t4, 'street');
}

// ---------------------------------------------------------------- country road routing
const RS = 64, RN = WORLD / RS + 1;
const rIdx = (x, z) => clamp(Math.round((z + HALF) / RS), 0, RN - 1) * RN + clamp(Math.round((x + HALF) / RS), 0, RN - 1);
let rh, rcost, rblock;
function buildRouteGrid() {
  rh = new Float32Array(RN * RN); rcost = new Float32Array(RN * RN); rblock = new Uint8Array(RN * RN);
  for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
    const x = -HALF + i * RS, z = -HALF + j * RS, k = j * RN + i;
    const h = (rh[k] = districtBlend(x, z, naturalHeight(x, z)));
    let c = 1;
    if (h < 3.5) c += 30; else if (h < 7) c += 2.5;
    for (const d of DISTRICTS) {
      const q = districtDist(d, x, z);
      if (q < 34) { c += 60; } else if (q < 90) c += 2;
    }
    for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.3) c += 40;
    // keep out of the race circuit
    if (Math.hypot(x - 2560, z - 1030) < 400) c += 25;
    rcost[k] = c;
  }
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
function route(ax, az, bx, bz, gradeTol) {
  const s = rIdx(ax, az), g = rIdx(bx, bz);
  const G = new Float32Array(RN * RN).fill(Infinity), from = new Int32Array(RN * RN).fill(-1), done = new Uint8Array(RN * RN);
  const heap = [], hk = [];
  const push = (n, k) => { let i = heap.length; heap.push(n); hk.push(k); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; heap[i] = heap[p]; hk[i] = hk[p]; i = p; } heap[i] = n; hk[i] = k; };
  const pop = () => {
    const top = heap[0], n = heap.pop(), k = hk.pop(), L = heap.length;
    if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; heap[i] = heap[c]; hk[i] = hk[c]; i = c; } heap[i] = n; hk[i] = k; }
    return top;
  };
  const gi = g % RN, gj = (g / RN) | 0;
  G[s] = 0; push(s, 0);
  while (heap.length) {
    const c = pop(); if (c === g) break; if (done[c]) continue; done[c] = 1;
    const ci = c % RN, cj = (c / RN) | 0;
    for (const [dx, dz] of DIRS) {
      const i = ci + dx, j = cj + dz; if (i < 1 || j < 1 || i >= RN - 1 || j >= RN - 1) continue;
      const n = j * RN + i; if (done[n]) continue;
      const len = Math.sqrt(dx * dx + dz * dz);
      const grade = Math.abs(rh[n] - rh[c]) / (len * RS), gr = grade / gradeTol;
      let k = len * (rcost[n] + rcost[c]) * 0.5 * (1 + gr * gr * 2.2 + (gr > 1.7 ? (gr - 1.7) * 14 : 0));
      if (rblock[n]) { const near = Math.min(Math.max(Math.abs(i - gi), Math.abs(j - gj)), Math.max(Math.abs(i - (s % RN)), Math.abs(j - ((s / RN) | 0)))); k += (near < 1 ? 0 : near < 2 ? 5 : near < 4 ? 16 : 34) * rblock[n]; }
      const t = G[c] + k;
      if (t < G[n]) { G[n] = t; from[n] = c; push(n, t + Math.hypot(i - gi, j - gj)); }
    }
  }
  const path = []; let c = g;
  while (c >= 0) { path.push([-HALF + (c % RN) * RS, -HALF + ((c / RN) | 0) * RS]); if (c === s) break; c = from[c]; }
  path.reverse(); path[0] = [ax, az]; path[path.length - 1] = [bx, bz];
  return path;
}
function blockAlong(pts) {
  for (let i = 0; i < pts.length; i += 3) {
    const ci = Math.round((pts[i] + HALF) / RS), cj = Math.round((pts[i + 2] + HALF) / RS);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= RN || b >= RN) continue;
      const v = di || dj ? 1 : 2; if (rblock[b * RN + a] < v) rblock[b * RN + a] = v;
    }
  }
}
/** Even spacing along a Catmull-Rom curve through pts. */
function resample(pts, step) {
  const dense = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    const m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 3));
    for (let k = 0; k < m; k++) dense.push([catmull(a[0], b[0], c[0], d[0], k / m), catmull(a[1], b[1], c[1], d[1], k / m)]);
  }
  dense.push(pts[pts.length - 1]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = cum[cum.length - 1], n = Math.max(2, Math.round(L / step)) + 1, out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (L * i) / (n - 1);
    while (k < cum.length - 2 && cum[k + 1] < s) k++;
    const t = (s - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]);
    out.push([lerp(dense[k][0], dense[k + 1][0], t), lerp(dense[k][1], dense[k + 1][1], t)]);
  }
  return out;
}
/** Bends get more points until no piece turns by more than 7 degrees; straight stretches stay as they are. main: number of the piece each point starts, as it was before (4096 more for points in between). */
function rounded({ P, y, n }, high) {
  const turn = (i) => { if (i < 1 || i > n - 2) return 0; const ax = P[i][0] - P[i - 1][0], az = P[i][1] - P[i - 1][1], bx = P[i + 1][0] - P[i][0], bz = P[i + 1][1] - P[i][1]; return Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)); };
  const Q = [], Y = [], B = [], K = [];
  for (let i = 0; i < n - 1; i++) {
    const m = clamp(Math.ceil(Math.max(turn(i), turn(i + 1)) / 0.122), 1, 5), a = Math.max(0, i - 1), d = Math.min(n - 1, i + 2), at = (k, t) => catmull(P[a][k], P[i][k], P[i + 1][k], P[d][k], t);
    for (let k = 0; k < m; k++) { const t = k / m; Q.push(k ? [at(0, t), at(1, t)] : P[i]); Y.push(k ? (i > 3 && i < n - 5 ? catmull(y[a], y[i], y[i + 1], y[d], t) : lerp(y[i], y[i + 1], t)) : y[i]); B.push(k ? high[i] | high[i + 1] : high[i]); K.push(k ? i + 4096 : i); }
  }
  Q.push(P[n - 1]); Y.push(y[n - 1]); B.push(high[n - 1]); K.push(n - 1); return { P: Q, y: Y, bridge: Uint8Array.from(B), main: Uint16Array.from(K), n: Q.length };
}
/** Where a road comes back to within reach of itself it goes straight across instead. */
function unloop(P, reach) {
  for (let i = 0; i < P.length - 8; i++) for (let j = P.length - 1; j > i + 7; j--) {
    const d = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]); if (d < reach && (j - i) * STEP > d * 2) { P.splice(i + 1, j - i - 1); break; }
  }
  return P;
}
/** Widens bends that are tighter than radius r; the first and last points stay (k0, k1: how many). */
function soften(P, r, k0, k1) {
  for (let it = 0; it < 240; it++) {
    let bad = 0;
    for (let i = Math.max(1, k0); i < P.length - Math.max(1, k1); i++) {
      const a = P[i - 1], b = P[i], c = P[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], l = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2 || 1;
      if (Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) * r < l) continue; bad++;
      for (let k = -2; k <= 2; k++) { const q = i + k; if (q < Math.max(1, k0) || q >= P.length - Math.max(1, k1)) continue; const w = 0.5 - Math.abs(k) * 0.12; P[q][0] += ((P[q - 1][0] + P[q + 1][0]) / 2 - P[q][0]) * w; P[q][1] += ((P[q - 1][1] + P[q + 1][1]) / 2 - P[q][1]) * w; }
    }
    if (!bad) break;
  }
  return P;
}
/** Direction a road should leave a gate: straight out of the grid. */
function gateDir(n, tx, tz) {
  const d = n.d; if (!d) return null;
  if (d.id === 'air') return n.x < d.cx - 1000 ? [-1, 0] : [0, -1];
  let u = 0, v = 0;
  if (n.i === 0) u = -1; else if (n.i === d.nu) u = 1;
  if (n.j === 0) v = -1; else if (n.j === d.nv) v = 1;
  if (u && v) { // corner: pick the side facing the target
    const l = toLocal(d, tx, tz, [0, 0]);
    if (Math.abs(l[0]) - d.hu > Math.abs(l[1]) - d.hv) v = 0; else u = 0;
  }
  return [u * d.cos - v * d.sin, u * d.sin + v * d.cos];
}

/** Road that winds up the volcano by following real contours at a steady grade. */
function spiralRoad() {
  const V = VOLCANO, [bx, bz] = JUNCTIONS.cinderBase, ds = 36, grade = 0.105;
  let x = bx, z = bz, h = naturalHeight(x, z), dx = 0, dz = 1;
  const pts = [[x, z]];
  { const rx = x - V.x, rz = z - V.z, l = Math.hypot(rx, rz); dx = rz / l; dz = -rx / l; } // start tangentially
  for (let k = 0; k < 220; k++) {
    let best = null, bs = Infinity;
    for (let a = -9; a <= 9; a++) {
      const t = a * 0.085, c = Math.cos(t), s = Math.sin(t), nx = dx * c - dz * s, nz = dx * s + dz * c;
      const qx = x + nx * ds, qz = z + nz * ds, q = naturalHeight(qx, qz);
      const score = Math.abs(q - h - grade * ds) + Math.abs(a) * 0.32;
      if (score < bs) { bs = score; best = [qx, qz, q, nx, nz]; }
    }
    x = best[0]; z = best[1]; dx = best[3]; dz = best[4]; h += clamp(best[2] - h, 0, 0.125 * ds);
    pts.push([x, z]);
    if (Math.hypot(x - V.x, z - V.z) < V.crater + 120) break;
  }
  return pts;
}

/** Roads that run close beside, into or across each other get heights that fit: the nearer they are, the more alike. */
function fitHeights(jobs) {
  const C = 48, cell = new Map(), key = (x, z) => Math.floor((z + HALF) / C) * 4096 + Math.floor((x + HALF) / C), pairs = [];
  jobs.forEach((J, j) => J.P.forEach((p, i) => { const k = key(p[0], p[1]); let a = cell.get(k); if (!a) cell.set(k, (a = [])); a.push(j * 8192 + i); }));
  jobs.forEach((A, ja) => A.P.forEach((p, i) => {
    const seen = new Map(); // closest point on every other road, and on another stretch of this one
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const v of cell.get(key(p[0] + dx * C, p[1] + dz * C)) || []) {
      const jb = (v / 8192) | 0, k = v % 8192, B = jobs[jb]; if (jb < ja || (jb === ja && k < i + 7)) continue;
      const q = B.P[k], d = Math.hypot(p[0] - q[0], p[1] - q[1]) - A.hw - B.hw - 2; if (d > 14) continue; const o = seen.get(jb); if (!o || d < o[4]) seen.set(jb, [ja, i, jb, k, d]);
    }
    for (const o of seen.values()) pairs.push(o);
  }));
  const level = ({ y, n, mg, k }) => {
    for (let q = 0; q < 2; q++) for (let i = k; i < n - k; i++) y[i] = y[i] * 0.6 + (y[i - 1] + y[i + 1]) * 0.2;
    for (let q = 0; q < 3; q++) { for (let i = k; i < n - k; i++) y[i] = clamp(y[i], y[i - 1] - mg, y[i - 1] + mg); for (let i = n - 1 - k; i >= k; i--) y[i] = clamp(y[i], y[i + 1] - mg, y[i + 1] + mg); }
  };
  for (const J of jobs) if (J.free) for (let q = 0; q < 4; q++) level(J);
  for (let it = 0; it < 400; it++) {
    let off = 0; const hit = new Set();
    for (const [ja, i, jb, k, d] of pairs) {
      const A = jobs[ja], B = jobs[jb], dy = A.y[i] - B.y[k], x = Math.abs(dy) - Math.max(0, d) * 0.55; if (x < 0.02) continue;
      const wa = A.free && i >= A.k && i < A.n - A.k ? 1 : 0, wb = B.free && k >= B.k && k < B.n - B.k ? 1 : 0; if (!wa && !wb) continue;
      const m = Math.sign(dy) * x * 0.9 / (wa + wb); off = Math.max(off, x); if (wa) { A.y[i] -= m; hit.add(A); } if (wb) { B.y[k] += m; hit.add(B); }
    }
    if (off < 0.05) break;
    for (const J of hit) level(J);
  }
}

function buildLinks() {
  const spiral = spiralRoad();
  JUNCTIONS.cinderTop = spiral[spiral.length - 1];
  for (const [k, p] of Object.entries(JUNCTIONS)) {
    let y = 0; for (let a = 0; a < 9; a++) y += districtBlend(p[0] + ((a % 3) - 1) * 26, p[1] + (((a / 3) | 0) - 1) * 26, naturalHeight(p[0] + ((a % 3) - 1) * 26, p[1] + (((a / 3) | 0) - 1) * 26));
    y = Math.max(5.5, y / 9);
    if (k === 'ringTrack') y = CIRCUIT.elev;
    if (k === 'cinderTop') y = naturalHeight(p[0], p[1]);
    if (k === 'ski') y = BASE.y + 0.02;
    const n = addNode(p[0], p[1], y, { junction: k, r: 9 }); gates.set(k, n.id);
  }
  const first = LINKS.findIndex((l) => l[1] === 'capeE'), more = LINKS.findIndex((l) => l[1] === 'capeN'), jobs = LINKS.map((l, k) => ({ a: nodes[gates.get(l[0])], b: nodes[gates.get(l[1])], type: l[2], mode: l[3] || 'route', via: l[4] || [], l, late: k >= more ? 2 : k >= first ? 1 : 0 }));
  for (const j of jobs) if (!j.a || !j.b) throw new Error('bad road link ' + j.l);
  // short fixed connectors first so routed roads avoid them
  // (the second island comes after all of the first, and its later bridges after that, so that nothing beside older roads moves)
  jobs.sort((p, q) => p.late - q.late || (p.mode === 'route') - (q.mode === 'route'));
  for (const J of jobs) {
    const { a, b, type, mode, via } = J;
    const T = ROAD_TYPES[type];
    const da = gateDir(a, b.x, b.z), db = gateDir(b, a.x, a.z);
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    let line;
    if (mode === 'spiral') line = spiral;
    else if (mode !== 'route') {
      const k = Math.min(L * 0.36, 150);
      const ta = da || norm(b.x - a.x, b.z - a.z), tb = db || norm(a.x - b.x, a.z - b.z);
      line = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, u = 1 - t;
        const c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t;
        line.push([c0 * a.x + c1 * (a.x + ta[0] * k) + c2 * (b.x + tb[0] * k) + c3 * b.x, c0 * a.z + c1 * (a.z + ta[1] * k) + c2 * (b.z + tb[1] * k) + c3 * b.z]);
      }
    } else {
      const out = 95;
      const sa = da ? [a.x + da[0] * out, a.z + da[1] * out] : [a.x, a.z], sb = db ? [b.x + db[0] * out, b.z + db[1] * out] : [b.x, b.z];
      const stops = [sa, ...via, sb]; let p = [];
      for (let i = 0; i < stops.length - 1; i++) { const q = route(stops[i][0], stops[i][1], stops[i + 1][0], stops[i + 1][1], T.grade * 0.62); p = p.concat(i ? q.slice(1) : q); }
      // relax the grid path
      const steep = Math.abs(b.y - a.y) / Math.max(1, L) > 0.07;
      for (let it = 0; it < (steep ? 3 : 7); it++) for (let i = 1; i < p.length - 1; i++) {
        p[i][0] = p[i][0] * 0.4 + (p[i - 1][0] + p[i + 1][0]) * 0.3; p[i][1] = p[i][1] * 0.4 + (p[i - 1][1] + p[i + 1][1]) * 0.3;
      }
      line = [];
      if (da) line.push([a.x, a.z], [a.x + da[0] * 45, a.z + da[1] * 45]);
      for (let i = 0; i < p.length; i += (p.length > 6 && !steep ? 2 : 1)) line.push(p[i]);
      const last = p[p.length - 1], lp = line[line.length - 1];
      if (lp !== last) { if (Math.hypot(lp[0] - last[0], lp[1] - last[1]) < 70) line.pop(); line.push(last); }
      if (db) line.push([b.x + db[0] * 45, b.z + db[1] * 45], [b.x, b.z]);
    }
    let P = resample(line, STEP); if (mode === 'route') { P = resample(soften(unloop(P, T.width + 16), T.width * 1.7, da ? 5 : 1, db ? 5 : 1), STEP); }
    const n = P.length;
    // elevation profile
    const ground = P.map((p) => districtBlend(p[0], p[1], naturalHeight(p[0], p[1])));
    const y = new Float64Array(n);
    let total = 0;
    for (let i = 1; i < n; i++) total += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const ds = total / (n - 1);
    if (mode === 'bridge' || (mode === 'direct' && Math.min(...ground) < 2)) {
      const base = Math.min(a.y, b.y), bump = Math.max(0, (J.late && total > 1500 ? 42 : total > 600 ? 15 : 11.5) - base);
      for (let i = 0; i < n; i++) { const t = i / (n - 1); y[i] = lerp(a.y, b.y, smooth(0, 1, t)) + bump * smooth(0, 0.42, t) * smooth(1, 0.58, t); }
    } else {
      for (let i = 0; i < n; i++) y[i] = ground[i] < 2.5 ? 7 : Math.max(ground[i], 5);
      y[0] = a.y; y[n - 1] = b.y;
      for (let it = 0; it < 26; it++) for (let i = 1; i < n - 1; i++) y[i] = y[i] * 0.3 + (y[i - 1] + y[i + 1]) * 0.35;
      const mg = Math.max(T.grade, Math.abs(b.y - a.y) / total * 1.22) * ds;
      for (let it = 0; it < 6; it++) {
        for (let i = 1; i < n - 1; i++) y[i] = clamp(y[i], y[i - 1] - mg, y[i - 1] + mg);
        for (let i = n - 2; i > 0; i--) y[i] = clamp(y[i], y[i + 1] - mg, y[i + 1] + mg);
      }
      for (let it = 0; it < 5; it++) for (let i = 1; i < n - 1; i++) y[i] = y[i] * 0.4 + (y[i - 1] + y[i + 1]) * 0.3;
      // flat landing at each end
      for (let i = 1; i < Math.min(4, n >> 1); i++) { y[i] = lerp(a.y, y[i], i / 4); y[n - 1 - i] = lerp(b.y, y[n - 1 - i], i / 4); }
    }
    const k = n > 16 ? 3 : 1; for (let i = 1; i < k; i++) { y[i] = a.y; y[n - 1 - i] = b.y; }
    Object.assign(J, { k, P, n, y, ground, T, hw: T.width / 2, free: mode !== 'bridge' && Math.min(...ground) >= (mode === 'route' ? -99 : 2), mg: Math.max(T.grade, Math.abs(b.y - a.y) / total * 1.22) * ds });
    const flat = []; for (const q of P) flat.push(q[0], 0, q[1]); blockAlong(flat);
  }
  fitHeights(jobs);
  for (const J of jobs) {
    const { a, b, type, T } = J, high = new Uint8Array(J.n); for (let i = 1; i < J.n - 1; i++) if (J.y[i] - J.ground[i] > (J.ground[i] < 2 ? 2.2 : i < 5 || i > J.n - 6 ? 24 : 14)) high[i] = 1;
    const { P, y, bridge, main, n } = rounded(J, high), pts = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { pts[i * 3] = P[i][0]; pts[i * 3 + 1] = y[i]; pts[i * 3 + 2] = P[i][1]; }
    const e = addEdge(a, b, type, pts, { bridge, rural: true, main }); e.cum = new Float64Array(n); for (let i = 1; i < n; i++) e.cum[i] = e.cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); e.len = e.cum[n - 1];
    e.trimA = a.r; e.trimB = b.r;
    for (let i = 0; i < n - 1; i++) {
      const br = bridge[i] || bridge[i + 1];
      addSegment({ x0: P[i][0], z0: P[i][1], y0: y[i], x1: P[i + 1][0], z1: P[i + 1][1], y1: y[i + 1], hw: T.width / 2, sh: T.shoulder, bridge: !!br, edge: e.id, i });
    }
  }
  // the race circuit is a closed ribbon outside the traffic graph
  const L = CIRCUIT_LOOP, R = resample([...L, L[0]], STEP);
  circuit.pts = R; circuit.y = CIRCUIT.elev;
  for (let i = 0; i < R.length - 1; i++) addSegment({ x0: R[i][0], z0: R[i][1], y0: CIRCUIT.elev, x1: R[i + 1][0], z1: R[i + 1][1], y1: CIRCUIT.elev, hw: CIRCUIT.width / 2, sh: 12, bridge: false, edge: -1, i });
  const g = nodes[gates.get('ringTrack')];
  addSegment({ x0: g.x, z0: g.z, y0: g.y, x1: R[0][0], z1: R[0][1], y1: CIRCUIT.elev, hw: 5, sh: 5, bridge: false, edge: -2, i: 0 });
  for (const n of nodes) if (n.junction) shapeJunction(n, n === g ? R[0] : null);
}
/** The roads at a country junction are cut back to where they no longer overlap; n.arms describes them, in order around the centre. */
function shapeJunction(n, stub) {
  const q = [0, 0, 0, 0, 0], D = 1.5, M = 44, arms = n.edges.map((id) => {
    const e = edges[id], k = e.a === n.id ? 1 : -1, pts = []; for (let i = 0; i <= M; i++) { edgePoint(e, k > 0 ? i * D : e.len - i * D, q); pts.push([q[0], q[1], q[2], q[3] * k, q[4] * k]); }
    return { e, first: k > 0, hw: e.w / 2, dirt: e.type === 'dirt', pts };
  });
  if (stub) { const l = Math.hypot(stub[0] - n.x, stub[1] - n.z), dx = (stub[0] - n.x) / l, dz = (stub[1] - n.z) / l, pts = []; for (let i = 0; i <= M; i++) pts.push([n.x + dx * i * D, n.y, n.z + dz * i * D, dx, dz]); arms.push({ stub: l, first: true, hw: 5, dirt: false, pts }); addPad({ x: n.x + dx * l / 2, z: n.z + dz * l / 2, c: dx, s: dz, box: [-l / 2, -6, l / 2, 6], y: 0, b: 0, soft: true }); }
  const off = (b, x, z) => { let m = 1e9; for (let i = 0; i < M; i++) { const p = b.pts[i], r = b.pts[i + 1]; m = Math.min(m, segDist2(x, z, p[0], p[2], r[0], r[2], tt)); } return Math.sqrt(m) - b.hw; };
  const hard = arms.filter((a) => !a.dirt), one = arms.length === 2 && arms[0].e?.type === arms[1].e?.type && arms[0].pts[1][3] * arms[1].pts[1][3] + arms[0].pts[1][4] * arms[1].pts[1][4] < -0.86;
  for (const a of arms) {
    const O = (a.dirt && hard.length ? hard : arms).filter((b) => b !== a && (a.dirt || !b.dirt || !hard.length)); let k = 1;
    if (!one) for (let i = M - 6; i > 1; i--) { const [x, , z, dx, dz] = a.pts[i]; if (O.some((b) => (a.dirt && hard.length ? off(b, x, z) < -0.6 : [-1, 1].some((s) => off(b, x - dz * s * a.hw, z + dx * s * a.hw) < 0.4)))) { k = i + 1; break; } }
    if (!one && !a.dirt) k = Math.min(M, k + Math.round((4 + a.hw * 0.35) / D)); a.k = one ? 0 : k; const p = a.pts[a.k]; a.ang = Math.atan2(p[4], p[3]); if (a.e) a.e[a.first ? 'trimA' : 'trimB'] = a.k * D;
  }
  arms.sort((a, b) => a.ang - b.ang);
  if (one) { const [a, b] = arms, dx = b.pts[1][3] - a.pts[1][3], dz = b.pts[1][4] - a.pts[1][4]; for (const [o, s] of [[a, -1], [b, 1]]) o.e[o.first ? 'dirA' : 'dirB'] = [dx * s * (o.first ? 1 : -1), dz * s * (o.first ? 1 : -1)]; }
  // rounded corners between neighbours: along both edges from the point where they cross. open: from where on each side of an arm lies free
  const R = Math.max(...(hard.length ? hard : arms).map((a) => a.hw)); n.arms = arms; n.corners = []; n.gaps = []; n.radius = R; for (const a of arms) a.open = [Math.min(a.k, Math.ceil(R / D)), Math.min(a.k, Math.ceil(R / D))];
  const H = arms.filter((a) => !a.dirt || !hard.length); if (!one) for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length]; let w = b.ang - a.ang; if (w <= 0) w += Math.PI * 2; if (H.length < 2 || w > 2.9) { n.gaps.push([a.ang, w]); continue; }
    const edge = (o, k, s) => { const p = o.pts[k]; return [p[0] - p[4] * s * o.hw, p[1], p[2] + p[3] * s * o.hw]; }, last = (o, q, s) => { let k = Math.min(M, o.k); while (k > 0) { const e = edge(o, k, s); if (off(q, e[0], e[2]) < 0) break; k--; } return k; };
    const ka = last(a, b, 1), kb = last(b, a, -1), X = edge(a, ka, 1), ea = Math.min(a.k, ka + Math.round((4 + a.hw * 0.35) / D)), eb = Math.min(b.k, kb + Math.round((4 + b.hw * 0.35) / D)); a.open[1] = ea; b.open[0] = eb; n.corners.push([edge(a, ea, 1), X, edge(b, eb, -1)]);
  }
  // the wedge between two roads that part at a sharp angle is filled with gravel: pairs of points on both edges until they are well apart, and the ground stays below it
  n.wedges = []; if (one || arms.length < 2) return; const F = 90, long = arms.map((a) => { const L = a.pts.slice(); if (a.e) for (let i = M + 1; i <= F && i * D < a.e.len - 20; i++) { const s = a.first ? i * D : a.e.len - i * D, f = Math.floor(pointAt(a.e, s)); if (a.e.bridge[f] || a.e.bridge[f + 1]) break; edgePoint(a.e, s, q); const k = a.first ? 1 : -1; L.push([q[0], q[1], q[2], q[3] * k, q[4] * k]); } return L; });
  for (let i = 0; i < arms.length; i++) {
    const j = (i + 1) % arms.length, a = arms[i], b = arms[j]; let w = b.ang - a.ang; if (w <= 0) w += Math.PI * 2; if (w > 1.2) continue;
    const N = Math.min(long[i].length, long[j].length), side = (o, p, s) => [p[0] - p[4] * s * o.hw, p[1], p[2] + p[3] * s * o.hw], pair = (k) => { const p = long[i][k], A = side(a, p, 1), B = side(b, long[j][k], -1); return [A, B, (B[2] - A[2]) * p[3] - (B[0] - A[0]) * p[4]]; };
    let k0 = 0; const W = []; for (let k = 0; k < N; k++) { const g = pair(k)[2]; if (g <= 0.05) k0 = k; else if (g > 9) break; } for (let k = k0; k < N; k++) { const q = pair(k); if (q[2] > 6.5 || Math.abs(q[0][1] - q[1][1]) > 1.1) break; W.push(q[2] < 0 ? [q[0].map((v, m) => (v + q[1][m]) / 2), q[0].map((v, m) => (v + q[1][m]) / 2)] : [q[0], q[1]]); }
    if (W.length < 6) continue; const e = W[W.length - 1], p = long[i][k0 + W.length - 1], r = long[j][k0 + W.length - 1], l = Math.hypot(p[3] + r[3], p[4] + r[4]) || 1; n.wedges.push({ P: W, dx: (p[3] + r[3]) / l, dz: (p[4] + r[4]) / l });
    for (let k = 0; k < W.length; k += 2) { const [A, B] = W[k]; addSegment({ x0: A[0], z0: A[2], y0: A[1], x1: B[0], z1: B[2], y1: B[1], hw: 2, sh: 0, bridge: false, cap: true, edge: -3, i: 0 }); } addSegment({ x0: e[0][0], z0: e[0][2], y0: e[0][1], x1: e[1][0], z1: e[1][2], y1: e[1][1], hw: 2, sh: 0, bridge: false, cap: true, edge: -3, i: 0 });
  }
}
export const circuit = { pts: null, y: 0, w: CIRCUIT.width };
const norm = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

// ---------------------------------------------------------------- edge lookup
const EC = 64, EG = Math.ceil(WORLD / EC);
const edgeCells = new Map();
const ec = (v) => clamp(Math.floor((v + HALF) / EC), 0, EG - 1);
function indexEdges() {
  for (const e of edges) for (let i = 0; i < e.n - 1; i++) {
    const p = e.pts, o = i * 3, m = e.w / 2 + 2;
    const i0 = ec(Math.min(p[o], p[o + 3]) - m), i1 = ec(Math.max(p[o], p[o + 3]) + m), j0 = ec(Math.min(p[o + 2], p[o + 5]) - m), j1 = ec(Math.max(p[o + 2], p[o + 5]) + m);
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const c = j * EG + k; let a = edgeCells.get(c); if (!a) edgeCells.set(c, (a = [])); a.push(e.id * 4096 + i); }
  }
}
const tt = [0];
/** Closest road to a point within `max` metres: {e, i, t, d, s, y} */
export function nearestRoad(x, z, max = 90, filter) {
  const r = Math.ceil(max / EC), ci = ec(x), cj = ec(z);
  let best = max * max, hit = null, hi = 0, ht = 0;
  for (let j = Math.max(0, cj - r); j <= Math.min(EG - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(EG - 1, ci + r); i++) {
    const a = edgeCells.get(j * EG + i); if (!a) continue;
    for (const v of a) {
      const e = edges[(v / 4096) | 0], k = v % 4096, o = k * 3, p = e.pts;
      if (filter && !filter(e)) continue;
      const d = segDist2(x, z, p[o], p[o + 2], p[o + 3], p[o + 5], tt);
      if (d < best) { best = d; hit = e; hi = k; ht = tt[0]; }
    }
  }
  if (!hit) return null;
  const o = hi * 3;
  return { e: hit, i: hi, t: ht, d: Math.sqrt(best), s: alongTo(hit, hi + ht), y: lerp(hit.pts[o + 1], hit.pts[o + 4], ht) };
}
/** Distance to the edge of the closest road surface (negative: on it), at most `max`. */
export function roadGap(x, z, max = 30, filter) {
  let best = max; const i0 = ec(x - max), i1 = ec(x + max), j1 = ec(z + max);
  for (let j = ec(z - max); j <= j1; j++) for (let i = i0; i <= i1; i++) for (const v of edgeCells.get(j * EG + i) || []) {
    const e = edges[(v / 4096) | 0], o = (v % 4096) * 3, p = e.pts; if (filter && !filter(e)) continue; best = Math.min(best, Math.sqrt(segDist2(x, z, p[o], p[o + 2], p[o + 3], p[o + 5], tt)) - e.w / 2);
  }
  return best;
}
/** Edge ids whose geometry passes through an axis-aligned box. */
export function edgesInBox(x0, z0, x1, z1, out = new Set()) {
  for (let j = ec(z0); j <= ec(z1); j++) for (let i = ec(x0); i <= ec(x1); i++) { const a = edgeCells.get(j * EG + i); if (a) for (const v of a) out.add((v / 4096) | 0); }
  return out;
}
/** Which point of an edge lies at distance s from its start, with the fraction towards the next; and back. */
export function pointAt(e, s) {
  const c = e.cum; if (!c) return clamp(s / e.len, 0, 1) * (e.n - 1);
  if (!(s > 0)) return 0; if (s >= e.len) return e.n - 1; let a = 0, b = e.n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (c[m] <= s) a = m; else b = m - 1; } return a + (s - c[a]) / (c[a + 1] - c[a] || 1);
}
export function alongTo(e, u) { const c = e.cum; if (!c) return u / (e.n - 1) * e.len; const i = clamp(Math.floor(u), 0, e.n - 2); return lerp(c[i], c[i + 1], u - i); }
/** Position on an edge at distance s: writes [x,y,z,dirx,dirz] */
export function edgePoint(e, s, out) {
  const f = pointAt(e, s), i = Math.min(e.n - 2, f | 0), t = f - i, o = i * 3, p = e.pts;
  const dx = p[o + 3] - p[o], dz = p[o + 5] - p[o + 2], l = Math.hypot(dx, dz) || 1;
  out[0] = p[o] + dx * t; out[1] = p[o + 1] + (p[o + 4] - p[o + 1]) * t; out[2] = p[o + 2] + dz * t; out[3] = dx / l; out[4] = dz / l;
  return out;
}
/** Lane centre at distance s travelled from the start of the edge in direction dir (1: a->b, -1: b->a). */
export function lanePoint(e, dir, lane, s, out) {
  edgePoint(e, dir > 0 ? s : e.len - s, out);
  const dx = out[3] * dir, dz = out[4] * dir, o = e.T.offs[Math.min(lane, e.T.lanes - 1)];
  out[0] -= dz * o; out[2] += dx * o; out[3] = dx; out[4] = dz; // drive on the right
  return out;
}

// ---------------------------------------------------------------- GPS
export function findPath(fromId, toId) {
  if (fromId === toId) return [fromId];
  const T = nodes[toId], G = new Map([[fromId, 0]]), prev = new Map(), open = [[0, fromId]], done = new Set();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, c] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (c === toId) break; if (done.has(c)) continue; done.add(c);
    const n = nodes[c];
    for (const id of n.edges) {
      const e = edges[id], o = e.a === c ? e.b : e.a; if (done.has(o)) continue;
      const k = G.get(c) + e.len * (e.type === 'highway' ? 0.72 : e.type === 'avenue' ? 0.86 : e.type === 'dirt' ? 1.6 : 1) + 4;
      if (k < (G.get(o) ?? Infinity)) { G.set(o, k); prev.set(o, id); open.push([k + Math.hypot(nodes[o].x - T.x, nodes[o].z - T.z) * 0.72, o]); }
    }
  }
  if (!prev.has(toId)) return null;
  const out = []; let c = toId;
  while (c !== fromId) { const e = edges[prev.get(c)]; out.push([e.id, e.a === c ? -1 : 1]); c = e.a === c ? e.b : e.a; }
  return out.reverse(); // [[edgeId, dir], ...]
}
/** Polyline for a GPS route between two world points. */
export function gpsRoute(x0, z0, x1, z1) {
  const A = nearestRoad(x0, z0, 500), B = nearestRoad(x1, z1, 700);
  if (!A || !B) return [[x0, z0], [x1, z1]];
  const line = [], p = [0, 0, 0, 0, 0];
  const add = (e, s0, s1) => { const st = Math.max(1, Math.round(Math.abs(s1 - s0) / 24)); for (let i = 0; i <= st; i++) { edgePoint(e, lerp(s0, s1, i / st), p); line.push([p[0], p[2], p[1]]); } };
  if (A.e === B.e) { add(A.e, A.s, B.s); return line; }
  let best = null, bl = Infinity;
  for (const sa of [0, 1]) for (const sb of [0, 1]) {
    const na = sa ? A.e.b : A.e.a, nb = sb ? B.e.b : B.e.a;
    const path = na === nb ? [] : findPath(na, nb); if (!path) continue;
    let l = (sa ? A.e.len - A.s : A.s) + (sb ? B.e.len - B.s : B.s);
    if (na !== nb) for (const [id] of path) l += edges[id].len;
    if (l < bl) { bl = l; best = { sa, sb, path: na === nb ? [] : path }; }
  }
  if (!best) return [[x0, z0], [x1, z1]];
  add(A.e, A.s, best.sa ? A.e.len : 0);
  for (const [id, dir] of best.path) add(edges[id], dir > 0 ? 0 : edges[id].len, dir > 0 ? edges[id].len : 0);
  add(B.e, best.sb ? B.e.len : 0, B.s);
  return line;
}

// ---------------------------------------------------------------- names
export function areaName(x, z) {
  const d = districtAt(x, z, 30);
  if (d) {
    const h = HOODS[d.id];
    if (h && d.us) {
      const l = toLocal(d, x, z, [0, 0]);
      let i = 0, j = 0; while (i < d.nu - 1 && l[0] > d.us[i + 1]) i++; while (j < d.nv - 1 && l[1] > d.vs[j + 1]) j++;
      for (const q of h) if (i >= q[0] && i < q[2] && j >= q[1] && j < q[3]) return q[4];
    }
    return d.name;
  }
  for (const a of AREAS) if (Math.hypot(x - a.x, z - a.z) < a.r) return a.name;
  const c = coastDist(x, z);
  if (c < -60) return 'Open Water'; if (overThere(x, z)) return 'Los Ventura';
  if (riverDist(x, z) < 20) return 'Halcyon River';
  return desertness(x, z) > 0.4 ? 'Scorch Flats' : forestness(x, z) > 0.4 ? 'Timberline' : farmness(x, z) > 0.4 ? 'Greenbelt' : 'Heat Island';
}

// ---------------------------------------------------------------- roadside features
/** Building plots in the frame of the place, +z towards the road: left, back, right; the front lies at the road. low: paved all over, the ground lies a little lower. */
const LOTS = {
  gas: { box: [-23, -20, 23], front: 28.5, low: 0.1, tilt: 1.3 }, store: { box: [-16, -13, 16], front: 21.5, low: 0.1 }, motel: { box: [-27, -17, 27], front: 33.5, low: 0.1, tilt: 1.5 }, diner: { box: [-19, -15, 19], front: 23.5, low: 0.1 },
  house: { box: [-17, -14.5, 17], front: 20.5 }, barn: { box: [-24, -19, 25.5], front: 29.5, tilt: 1.3 }, cabin: { box: [-13.5, -12.5, 13.5], front: 16.5 }, trailer: { box: [-14, -16.5, 14], front: 21.5 }, scrap: { box: [-21, -19, 21], front: 27.5, low: 0.1 }, camp: { box: [-14.5, -13.5, 14.5], front: 17.5 },
  billboard: { box: [-6, -6, 6], front: 9, tilt: 3 }, observatory: { box: [-35, -21, 35], front: 38, low: 0.1 }, lookout: { box: [-23, -17, 23], front: 25, low: 0.1 }, pineapple: { box: [-14, -11, 14], front: 20, low: 0.1 }, dish: { box: [-31, -21, 31], front: 32, low: 0.1 },
};
const FREE = { tower: 9, turbine: 9, rocks: 10 };
function buildFeatures() {
  const rng = new RNG(SEED + 9), p = [0, 0, 0, 0, 0], raw = (x, z) => districtBlend(x, z, naturalHeight(x, z));
  const clear = (x, z, r) => {
    if (districtAt(x, z, r + 30)) return false;
    if (coastDist(x, z) < r + 30 || riverDist(x, z) < r + 20) return false;
    for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.3 + r) return false;
    for (const f of features) if (Math.hypot(x - f.x, z - f.z) < f.r + r + 14) return false;
    return Math.hypot(x - 2560, z - 1040) > 430 + r;
  };
  const put = (type, x, z, ang, y, r, extra, pad) => { const f = { id: features.length, type, x, z, ang, y, r, ...extra }; features.push(f); addPad({ x, z, r, y, ...pad }); return f; };
  const slope = (x, z, y, r) => clamp(Math.max(...[0, 1, 2, 3, 4, 5].map((k) => Math.abs(raw(x + Math.cos(k * 1.047) * r, z + Math.sin(k * 1.047) * r) - y)), Math.abs(raw(x, z) - y)) * 1.6, 12, 52);
  /** Tries a plot beside road e at distance s: how well it fits (lower is better, null: not at all) and what is needed to build it. */
  const survey = (type, e, s, side, lim) => {
    const L = LOTS[type], B = L.box, w = Math.max(-B[0], B[2]), r = Math.hypot(w, Math.max(-B[1], L.front)) * 0.86; if (s < w + 6 || s > e.len - w - 6) return null; for (let k = -1; k <= 1; k += 0.5) if (e.bridge[Math.round(pointAt(e, s + k * (w + 8)))]) return null;
    edgePoint(e, s - w, p); const ya = p[1]; edgePoint(e, s + w, p); const yb = p[1]; edgePoint(e, s, p); const y = (ya + yb + p[1] * 2) / 4, tilt = Math.max(Math.abs(ya - y), Math.abs(yb - y), Math.abs(p[1] - y)); if (tilt > lim) return null;
    const nx = -p[4] * side, nz = p[3] * side, off = e.w / 2 + L.front, x = p[0] + nx * off, z = p[2] + nz * off, ang = Math.atan2(nx, -nz), c = Math.cos(ang), q = Math.sin(ang), X = (a, b) => x + a * c - b * q, Z = (a, b) => z + a * q + b * c; if (!clear(x, z, r)) return null;
    let worst = 0; for (const [a, b] of [[0, 0], [B[0], B[1]], [B[2], B[1]], [B[0], 0], [B[2], 0], [0, B[1]]]) worst = Math.max(worst, Math.abs(raw(X(a, b), Z(a, b)) - y)); if (worst > lim * 14 + 2) return null;
    for (let k = 0; k <= 8; k++) { const a = lerp(B[0], B[2], k / 8); for (const b of [B[1], B[1] * 0.3, L.front * 0.35, L.front - 6]) if (roadGap(X(a, b), Z(a, b), 9) < 2) return null; }
    // the front edge follows the edge of the road
    const front = []; for (let k = 0; k <= 8; k++) { const a = lerp(B[0], B[2], k / 8); let lo = L.front - 5, hi = L.front + 6; if (roadGap(X(a, hi), Z(a, hi), 20) > -0.3) return null; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (roadGap(X(a, m), Z(a, m), 20) > -0.3) lo = m; else hi = m; } if (Math.abs(hi - L.front) > 4) return null; const n = nearestRoad(X(a, hi), Z(a, hi), 30); front.push([a, hi, n.y - y]); }
    return { cost: tilt * 9 + worst + s * 0.012, x, z, ang, y, r, front, pad: { c, s: q, box: [B[0], B[1], B[2], L.front], b: clamp(worst * 1.7, 12, 52), low: L.low || 0 } };
  };
  const build = (type, S, extra) => put(type, S.x, S.z, S.ang, S.y, S.r, { front: S.front, ...extra }, S.pad);

  // landmarks beside a junction
  for (const [type, at, name] of [['observatory', 'skywatch', 'Skywatch Observatory'], ['lookout', 'hillTop', 'Belvedere Lookout'], ['pineapple', 'farmX', 'The Big Pineapple'], ['dish', 'mesa', 'Long Ear Array']]) {
    const n = nodes[gates.get(at)]; let best = null; for (const lim of [1, 2.5]) { for (const id of n.edges) for (let d = 40; d < 420; d += 8) for (const side of [-1, 1]) { const e = edges[id], S = survey(type, e, e.a === n.id ? d : e.len - d, side, lim); if (!S) continue; S.cost += Math.hypot(S.x - n.x, S.z - n.z) * 0.05; if (!best || S.cost < best.cost) best = S; } if (best) break; }
    if (best) build(type, best, { name, landmark: true });
  }
  for (const [type, x, z, r, name, y] of [['lighthouse', -640, -5330, 16, 'Gannet Light'], ['lighthouse', -5650, 5350, 16, 'Lantern Rock Light'], ['grandstand', 2846, 1113, 50, 'Cinder Ring', CIRCUIT.elev]]) { const h = y ?? Math.max(3, naturalHeight(x, z)); put(type, x, z, 0, h, r, { name, landmark: true }, { b: slope(x, z, h, r) }); }

  for (const e of edges) {
    if (!e.rural || e.len < 420) continue;
    let s = rng.range(140, 260);
    while (s < e.len - 130) {
      edgePoint(e, s, p);
      const first = rng.sign(), des = desertness(p[0], p[2]), farm = farmness(p[0], p[2]), forest = forestness(p[0], p[2]), big = e.type === 'highway';
      const type = rng.weighted([
        ['gas', big ? 1.5 : 0.45], ['motel', big ? 0.8 : 0.2], ['diner', 0.55], ['billboard', big ? 2.2 : 0.7],
        ['house', 1.5 + farm * 2 + forest * 0.6], ['barn', farm * 5 + 0.15], ['cabin', forest * 3], ['trailer', des * 2.4 + 0.2],
        ['tower', 0.5], ['turbine', des * 1.3 + farm * 0.8 + 0.2], ['scrap', des * 1.1 + 0.2], ['rocks', 1.1], ['camp', forest * 1.4 + 0.2], ['store', 0.55],
      ]), extra = { seed: rng.int(1e9), edge: e.id }; let done = false;
      if (FREE[type]) {
        const r = FREE[type], off = e.w / 2 + r + (type === 'rocks' ? 3.5 : rng.range(20, 50)), x = p[0] - p[4] * first * off, z = p[2] + p[3] * first * off, y = raw(x, z);
        if (!e.bridge[Math.round(pointAt(e, s))] && Math.abs(y - p[1]) < 15 && clear(x, z, r) && roadGap(x, z, r + 9) > r + 1.5) { put(type, x, z, Math.atan2(-p[4] * first, -p[3] * first), y, r, extra, type === 'rocks' ? { soft: true, b: 0 } : { b: slope(x, z, y, r) }); done = true; }
      } else for (let t = 0; t < 130 && s + t < e.len - 130 && !done; t += 13) for (const side of [first, -first]) { const S = survey(type, e, s + t, side, LOTS[type].tilt || 1); if (S && S.cost < 19 + t * 0.1 + (s + t) * 0.012) { build(type, S, extra); s += t; done = true; break; } }
      s += done ? rng.range(big ? 190 : 150, big ? 420 : 380) : 90;
    }
  }
}

let built = false;
/** Builds everything once. onStep(name) is called between stages. */
export function* buildRoads() {
  if (built) return; built = true;
  buildGrids(); yield 'streets';
  buildRouteGrid(); yield 'surveying';
  buildLinks(); yield 'highways';
  indexEdges();
  buildFeatures();
  // nothing grows, and no boulder lies, in front of the power station on the volcano or on its lava
  addPad({ x: 1354, z: -1711, r: 25, y: 707.4, soft: true, b: 0 }); addPad({ x: VOLCANO.x, z: VOLCANO.z, r: 122, y: 666, soft: true, b: 0 });
  // the ski resort: its ground is level or groomed already, so nothing there needs a plot of its own
  for (const [type, x, z, ang, y, extra] of plots(terrainHeight)) features.push({ id: features.length, type, x, z, ang, y, r: 6, ...extra }); yield 'roadside';
}
export function buildRoadsNow() { for (const _ of buildRoads()); }
export const roadStats = () => ({ nodes: nodes.length, edges: edges.length, km: edges.reduce((s, e) => s + e.len, 0) / 1000, segs: segs.length, features: features.length });
