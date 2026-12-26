// Road graph: street grids, routed country roads, bridges and GPS pathfinding.
import { RNG, clamp, lerp, smooth, noise2, segDist2, catmull, hash2 } from '../core/util.js';
import { WORLD, HALF, DISTRICTS, SPECIAL, JUNCTIONS, LINKS, ROAD_TYPES, SEED, HOODS, AREAS, CIRCUIT, LAKES, VOLCANO } from './layout.js';
import {
  DISTRICT, toLocal, toWorld, naturalHeight, districtBlend, districtDist, districtAt, addSegment, coastDist, riverDist,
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
      if (rblock[n]) { const near = Math.abs(i - gi) + Math.abs(j - gj) < 4 || Math.abs(i - (s % RN)) + Math.abs(j - ((s / RN) | 0)) < 4; k += near ? 3 * rblock[n] : 34 * rblock[n]; }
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

function buildLinks() {
  const spiral = spiralRoad();
  JUNCTIONS.cinderTop = spiral[spiral.length - 1];
  for (const [k, p] of Object.entries(JUNCTIONS)) {
    let y = 0; for (let a = 0; a < 9; a++) y += districtBlend(p[0] + ((a % 3) - 1) * 26, p[1] + (((a / 3) | 0) - 1) * 26, naturalHeight(p[0] + ((a % 3) - 1) * 26, p[1] + (((a / 3) | 0) - 1) * 26));
    y = Math.max(5.5, y / 9);
    if (k === 'ringTrack') y = CIRCUIT.elev;
    if (k === 'cinderTop') y = naturalHeight(p[0], p[1]);
    const n = addNode(p[0], p[1], y, { junction: k, r: 9 }); gates.set(k, n.id);
  }
  const jobs = LINKS.map((l) => ({ a: nodes[gates.get(l[0])], b: nodes[gates.get(l[1])], type: l[2], mode: l[3] || 'route', via: l[4] || [], l }));
  for (const j of jobs) if (!j.a || !j.b) throw new Error('bad road link ' + j.l);
  // short fixed connectors first so routed roads avoid them
  jobs.sort((p, q) => (p.mode === 'route') - (q.mode === 'route'));
  for (const { a, b, type, mode, via } of jobs) {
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
    const P = resample(line, STEP), n = P.length;
    // elevation profile
    const ground = P.map((p) => districtBlend(p[0], p[1], naturalHeight(p[0], p[1])));
    const y = new Float64Array(n);
    const len = L; let total = 0;
    for (let i = 1; i < n; i++) total += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const ds = total / (n - 1);
    if (mode === 'bridge' || (mode === 'direct' && Math.min(...ground) < 2)) {
      const base = Math.min(a.y, b.y), bump = Math.max(0, (total > 600 ? 15 : 11.5) - base);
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
    const pts = new Float64Array(n * 3), bridge = new Uint8Array(n);
    for (let i = 0; i < n; i++) { pts[i * 3] = P[i][0]; pts[i * 3 + 1] = y[i]; pts[i * 3 + 2] = P[i][1]; }
    for (let i = 1; i < n - 1; i++) if (y[i] - ground[i] > (ground[i] < 2 ? 2.2 : 14)) bridge[i] = 1;
    const e = addEdge(a, b, type, pts, { bridge, rural: true, ground });
    e.trimA = a.r; e.trimB = b.r;
    for (let i = 0; i < n - 1; i++) {
      const br = bridge[i] || bridge[i + 1];
      addSegment({ x0: P[i][0], z0: P[i][1], y0: y[i], x1: P[i + 1][0], z1: P[i + 1][1], y1: y[i + 1], hw: T.width / 2, sh: T.shoulder, bridge: !!br, edge: e.id, i });
    }
    blockAlong(pts);
  }
  // the race circuit is a closed ribbon outside the traffic graph
  const L = CIRCUIT_LOOP, R = resample([...L, L[0]], STEP);
  circuit.pts = R; circuit.y = CIRCUIT.elev;
  for (let i = 0; i < R.length - 1; i++) addSegment({ x0: R[i][0], z0: R[i][1], y0: CIRCUIT.elev, x1: R[i + 1][0], z1: R[i + 1][1], y1: CIRCUIT.elev, hw: CIRCUIT.width / 2, sh: 12, bridge: false, edge: -1, i });
  const g = nodes[gates.get('ringTrack')];
  addSegment({ x0: g.x, z0: g.z, y0: g.y, x1: R[0][0], z1: R[0][1], y1: CIRCUIT.elev, hw: 5, sh: 5, bridge: false, edge: -2, i: 0 });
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
  return { e: hit, i: hi, t: ht, d: Math.sqrt(best), s: ((hi + ht) / (hit.n - 1)) * hit.len, y: lerp(hit.pts[o + 1], hit.pts[o + 4], ht) };
}
/** Edge ids whose geometry passes through an axis-aligned box. */
export function edgesInBox(x0, z0, x1, z1, out = new Set()) {
  for (let j = ec(z0); j <= ec(z1); j++) for (let i = ec(x0); i <= ec(x1); i++) { const a = edgeCells.get(j * EG + i); if (a) for (const v of a) out.add((v / 4096) | 0); }
  return out;
}
/** Position on an edge at distance s: writes [x,y,z,dirx,dirz] */
export function edgePoint(e, s, out) {
  const f = clamp(s / e.len, 0, 1) * (e.n - 1), i = Math.min(e.n - 2, f | 0), t = f - i, o = i * 3, p = e.pts;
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
  if (c < -60) return 'Open Water';
  if (riverDist(x, z) < 20) return 'Halcyon River';
  return desertness(x, z) > 0.4 ? 'Scorch Flats' : forestness(x, z) > 0.4 ? 'Timberline' : farmness(x, z) > 0.4 ? 'Greenbelt' : 'Heat Island';
}

// ---------------------------------------------------------------- roadside features
function buildFeatures() {
  const rng = new RNG(SEED + 9), p = [0, 0, 0, 0, 0];
  const clear = (x, z, r, self) => {
    if (districtAt(x, z, r + 30)) return false;
    if (coastDist(x, z) < r + 30 || riverDist(x, z) < r + 20) return false;
    for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.3 + r) return false;
    const n = nearestRoad(x, z, r + 26); if (n && n.d < r + n.e.w / 2 + 3 && n.e !== self) return false;
    if (n && n.d < r + n.e.w / 2) return false;
    for (const f of features) if (Math.hypot(x - f.x, z - f.z) < f.r + r + 22) return false;
    if (Math.hypot(x - 2560, z - 1040) < 460) return false;
    return true;
  };
  const put = (type, x, z, ang, y, r, extra) => { const f = { id: features.length, type, x, z, ang, y, r, ...extra }; features.push(f); addPad({ x, z, r, y, b: clamp(Math.abs(districtBlend(x, z, naturalHeight(x, z)) - y) * 1.6, 12, 46) }); return f; };

  // hand-placed landmarks
  const lm = (type, x, z, r, name, y) => put(type, x, z, 0, y ?? naturalHeight(x, z), r, { name, landmark: true });
  lm('observatory', JUNCTIONS.skywatch[0] - 62, JUNCTIONS.skywatch[1] - 26, 47, 'Skywatch Observatory', nodes[gates.get('skywatch')].y + 1);
  lm('lighthouse', -640, -5330, 16, 'Gannet Light'); lm('lighthouse', -5650, 5350, 16, 'Lantern Rock Light');
  lm('lookout', JUNCTIONS.hillTop[0] - 40, JUNCTIONS.hillTop[1] + 44, 31, 'Belvedere Lookout', nodes[gates.get('hillTop')].y);
  lm('pineapple', JUNCTIONS.farmX[0] + 46, JUNCTIONS.farmX[1] - 44, 18, 'The Big Pineapple', nodes[gates.get('farmX')].y);
  lm('dish', JUNCTIONS.mesa[0] - 120, JUNCTIONS.mesa[1] - 90, 34, 'Long Ear Array', nodes[gates.get('mesa')].y + 1);
  lm('grandstand', 2885, 1105, 0.1, 'Cinder Ring', CIRCUIT.elev);

  for (const e of edges) {
    if (!e.rural || e.len < 420) continue;
    let s = rng.range(140, 260);
    while (s < e.len - 160) {
      edgePoint(e, s, p);
      const side = rng.sign(), des = desertness(p[0], p[2]), farm = farmness(p[0], p[2]), forest = forestness(p[0], p[2]);
      const i = Math.round((s / e.len) * (e.n - 1));
      if (e.bridge[i]) { s += 120; continue; }
      const big = e.type === 'highway';
      const type = rng.weighted([
        ['gas', big ? 1.5 : 0.45], ['motel', big ? 0.8 : 0.2], ['diner', 0.55], ['billboard', big ? 2.2 : 0.7],
        ['house', 1.5 + farm * 2 + forest * 0.6], ['barn', farm * 5 + 0.15], ['cabin', forest * 3], ['trailer', des * 2.4 + 0.2],
        ['tower', 0.5], ['turbine', des * 1.3 + farm * 0.8 + 0.2], ['scrap', des * 1.1 + 0.2], ['rocks', 1.1], ['camp', forest * 1.4 + 0.2], ['store', 0.55],
      ]);
      const r = { gas: 25, motel: 30, diner: 20, billboard: 6, house: 17, barn: 26, cabin: 13, trailer: 18, tower: 9, turbine: 9, scrap: 24, rocks: 10, camp: 14, store: 18 }[type];
      const off = e.w / 2 + r + (type === 'billboard' ? 3 : type === 'turbine' || type === 'tower' ? rng.range(20, 50) : 3.5);
      const nx = -p[4] * side, nz = p[3] * side; // points away from the road
      const x = p[0] + nx * off, z = p[2] + nz * off;
      const g = naturalHeight(x, z);
      if (Math.abs(g - p[1]) < 15 && clear(x, z, r, e)) {
        const free = type === 'turbine' || type === 'tower' || type === 'rocks';
        put(type, x, z, Math.atan2(nx, -nz), free ? lerp(p[1], g, 0.8) : p[1], r, { seed: rng.int(1e9), edge: e.id }); // frame +z faces the road
      }
      s += rng.range(big ? 190 : 150, big ? 420 : 380);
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
  buildFeatures(); yield 'roadside';
}
export function buildRoadsNow() { for (const _ of buildRoads()); }
export const roadStats = () => ({ nodes: nodes.length, edges: edges.length, km: edges.reduce((s, e) => s + e.len, 0) / 1000, segs: segs.length, features: features.length });
