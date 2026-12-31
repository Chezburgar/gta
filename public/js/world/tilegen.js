// Builds everything that stands inside one 256 m tile (or one oversized lot):
// ground mesh, streets, bridges, buildings, plants, water and colliders.
import { inResort, pisteGap, snowMask, LIFTS } from './resort.js';
import * as THREE from 'three';
import { RNG, clamp, lerp, noise2, hash2, smooth, wrapAngle } from '../core/util.js';
import { HALF, CHUNK, NC, DISTRICTS, CIRCUIT, SEED, ROAD_TYPES } from './layout.js';
import { terrainHeight, biome, waterLevel, districtAt, desertness, forestness, farmness, coastDist, riverDist, padGap, APRON } from './terrain.js';
import { nodes, edges, features, circuit, roadGap, pointAt, alongTo } from './roads.js';
import { FacadeBuf, SolidBuf, SignBuf, GroundBuf, RoomBuf, Frame, WHITE } from './builders.js';
import { GID, GROUNDS } from '../render/textures.js';
import { blockJobs, runBlock, skyLot, raiseSky, TREE } from './city.js';
import { makeBox, makeWedge, makeCirc, makeSurf, crossed, cellHeight, TN, TS } from './collide.js';
import { buildCaldera, HOLES, LOT } from './caldera.js';
import { buildFeature, buildPier, buildCircuitExtras, beachThings, PIER, JETTIES } from './roadside.js';
import { COL, lin } from './buildings.js';
import { onLane } from './ventura.js';

// ---------------------------------------------------------------- index: what belongs to which tile
export const tileDefs = [];       // 0..NC*NC-1 are map tiles, later entries are oversized lots
export const MASKN = 128;         // mask texture is 128 x 128 texels, tiles in the first NC x NC
export const maskCell = (def) => (def.lot ? NC * MASKN + def.lot - 1 : def.j * MASKN + def.i);
const tileOf = (x, z) => clamp(Math.floor((z + HALF) / CHUNK), 0, NC - 1) * NC + clamp(Math.floor((x + HALF) / CHUNK), 0, NC - 1);

export function indexTiles() {
  if (tileDefs.length) return;
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const x0 = -HALF + i * CHUNK, z0 = -HALF + j * CHUNK; tileDefs.push({ id: j * NC + i, i, j, x0, z0, x1: x0 + CHUNK, z1: z0 + CHUNK, lot: 0, jobs: [], nodes: [], grid: [], runs: [], ring: [], feats: [] }); }
  for (const n of nodes) tileDefs[tileOf(n.x, n.z)].nodes.push(n);
  for (const e of edges) {
    const p = e.pts; if (!e.rural) { tileDefs[tileOf((p[0] + p[3]) / 2, (p[2] + p[5]) / 2)].grid.push(e); continue; }
    let cur = -1, run = null; for (let i = 0; i < e.n - 1; i++) { const t = tileOf((p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 2] + p[i * 3 + 5]) / 2); if (t !== cur) { run = [e, i, i]; tileDefs[t].runs.push(run); cur = t; } run[2] = i + 1; }
  }
  for (let i = 0; i < circuit.pts.length - 1; i++) { const a = circuit.pts[i], b = circuit.pts[i + 1]; tileDefs[tileOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)].ring.push(i); }
  for (const f of features) tileDefs[tileOf(f.x, f.z)].feats.push(f); JETTIES.forEach(([x, z, yaw, len], i) => tileDefs[tileOf(x, z)].feats.push({ type: 'jetty', id: 900 + i, x, z, ang: -yaw, y: 0, len }));
  const lot = (x0, z0, x1, z1, extra) => { const d = { id: tileDefs.length, x0, z0, x1, z1, jobs: [], nodes: [], grid: [], runs: [], ring: [], feats: [], ...extra }; d.lot = d.id - NC * NC + 1; tileDefs.push(d); return d; };
  for (const d of DISTRICTS) for (const j of blockJobs(d)) {
    const big = j.air || (j.s && (j.s.type === 'containers' || j.s.type === 'airstrip'));
    if (!big) { tileDefs[tileOf(j.x, j.z)].jobs.push(j); continue; }
    let hu = d.hu, hv = d.hv; if (j.s) { hu = (d.us[j.s.i1] - d.us[j.s.i0]) / 2; hv = (d.vs[j.s.j1] - d.vs[j.s.j0]) / 2; }
    lot(j.x - hu - 20, j.z - hv - 20, j.x + hu + 20, j.z + hv + 20, { name: j.air ? 'air' : j.s.type }).jobs.push(j);
  }
  lot(PIER.x - 40, PIER.z0, PIER.x + 40, PIER.z1, { name: 'pier', pier: true });
  lot(LOT.x0, LOT.z0, LOT.x1, LOT.z1, { name: 'caldera', caldera: true });
  { const s = skyLot(); if (s) lot(s.x0, s.z0, s.x1, s.z1, s); }
}

// ---------------------------------------------------------------- build context handed to every generator
export class Tile {
  constructor(def) {
    this.def = def; this.id = def.id; this.x0 = def.x0; this.z0 = def.z0; this.H = null; this.W = null;
    this.boxes = []; this.circs = []; this.surfs = []; this.views = []; this.pools = []; this.props = new Map(); this.meshes = []; this.spots = []; this.lamps = []; this.fx = []; this.signals = []; this.homes = []; this.rooms = []; this.stops = []; this.live = false; this.y = 0;
  }
  /** Height on the tile's own mesh. */
  at(x, z) { const fx = (x - this.x0) / TS, fz = (z - this.z0) / TS, a = clamp(fx | 0, 0, 63), b = clamp(fz | 0, 0, 63); return cellHeight(this.H, b * TN + a, fx - a, fz - b); }
  dispose() { this.seam?.geometry.setIndex(null); for (const m of this.meshes) { m.geometry.dispose(); m.parent?.remove(m); } this.meshes.length = 0; this.live = false; }
}
/** One prop instance: 16 matrix floats + 3 colour floats in growing arrays. */
export function pushProp(t, type, X, Y, Z, A, s, col, sy = s) {
  let p = t.props.get(type); if (!p) t.props.set(type, (p = { m: [], c: [], n: 0 }));
  const c = Math.cos(A), q = Math.sin(A); p.m.push(c * s, 0, q * s, 0, 0, sy, 0, 0, -q * s, 0, c * s, 0, X, Y, Z, 1); if (col) p.c.push(col[0], col[1], col[2]); else p.c.push(1, 1, 1);
  return p.n++;
}
const BREAK = { hydrant: 5, bin: 2, bench: 4, mailbox: 5, newsbox: 3, meter: 3, vend: 9, cashbox: 10, lamp: 8, lampS: 6, hedge: 5, picket: 3, fence: 7, crate: 5, barrel: 4, signal: 9, cone: 1, umbrella: 1, lounger: 1, bush: 0 };
const LOOSE = new Set(['barrel', 'crate', 'dumpster', 'hay', 'bench']);
const PANEL_H = { fence: 2.3, picket: 0.95, hedge: 1.3 };
const BULK = { busstop: [[0, -0.1, 2, 0.85, 2.45, 2.56], [0, -0.68, 1.75, 0.06, 0.3, 2.3], [1.78, -0.1, 0.06, 0.55, 0.4, 2.2]], umbrella: [[0, 0, 1.1, 1.1, 1.95, 2.45]], tent: [[0, 0, 1.4, 0.7, 0, 1.4]], dumpster: [[0, 0, 1.04, 0.66, 0, 1.3]], crate: [[0, 0, 0.63, 0.63, 0, 1.22]], wreck: [[0, 0, 0.92, 2.1, 0.2, 1.2]], newsbox: [[0, 0, 0.55, 0.22, 0.1, 1.05]], vend: [[0, 0, 0.5, 0.4, 0, 1.9]], cashbox: [[0, 0, 0.45, 0.4, 0, 1.95]] }; // what a camera could get into: x, z, half sizes, bottom, top
const bulbC = lin('#ffcf94'), bulbW = lin('#dfeaff');

export function makeContext(t) {
  const C = { t, fb: new FacadeBuf(), pb: new SolidBuf(), gb: new SolidBuf(), sb: new SignBuf(), gr: new GroundBuf(), rm: new RoomBuf(), gl: new SolidBuf() };
  C.room = (r) => { t.rooms.push(r); return r; };
  // the camera keeps out of everything that is drawn as a block, whether one can bump into it or not
  const view = (X, Z, ang, a, b, y0, y1) => t.views.push(makeBox(X, Z, ang, a, b, y0, y1)); C.view = (F, cx, cz, a, b, y0, y1) => view(F.X(cx, cz), F.Z(cx, cz), F.ang, a, b, F.y + y0, F.y + y1);
  for (const B of [C.pb, C.rm]) { const box = B.box; B.box = (F, cx, cz, a, b, y0, y1, col, bot) => { if (y1 - y0 > 0.2 && Math.min(a, b) > 0.06 && Math.max(a, b) > 0.35) C.view(F, cx, cz, a, b, y0, y1); box.call(B, F, cx, cz, a, b, y0, y1, col, bot); }; }
  const { beam, cyl } = C.pb; C.pb.beam = (F, x0, y0, z0, x1, y1, z1, r, col) => {
    if (r > 0.13) { const X = F.X(x0, z0), Z = F.Z(x0, z0), dx = F.X(x1, z1) - X, dz = F.Z(x1, z1) - Z, h = Math.hypot(dx, dz), v = Math.abs(y1 - y0), n = Math.min(h, v) < 0.3 ? 1 : Math.min(24, Math.ceil(Math.min(h, v) / 1.2)), e = r * 0.9; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n, y = F.y + lerp(y0, y1, m); view(X + dx * m, Z + dz * m, h > 0.01 ? Math.atan2(dz, dx) : 0, h / n / 2 + e, e, y - v / n / 2 - e, y + v / n / 2 + e); } }
    beam.call(C.pb, F, x0, y0, z0, x1, y1, z1, r, col);
  };
  C.pb.cyl = (F, cx, cz, r0, r1, y0, y1, seg, col, cap) => { const r = Math.max(r0, r1); if (r > 0.18 && r < 5 && y1 - y0 > 0.3) C.view(F, cx, cz, r * 0.86, r * 0.86, y0, y1); cyl.call(C.pb, F, cx, cz, r0, r1, y0, y1, seg, col, cap); };
  C.box = (F, cx, cz, a, b, y0, y1, kind) => { const o = makeBox(F.X(cx, cz), F.Z(cx, cz), F.ang, a, b, F.y + y0, F.y + y1, kind); t.boxes.push(o); return o; };
  /** Floors and flat roofs: walked on from above, bumped into from below. */
  C.slab = (F, cx, cz, a, b, y0, y1, kind) => { const o = C.box(F, cx, cz, a, b, y0, y1, kind); o.slab = true; return o; };
  C.wedge = (F, cx, cz, a, b, y0, y1, ta, tb, kind) => { const o = makeWedge(F.X(cx, cz), F.Z(cx, cz), F.ang, a, b, F.y + y0, F.y + y1, Math.max(0, ta), Math.max(0, tb), kind); t.boxes.push(o); return o; };
  /** A ramp or tilted roof panel between two local points, half width hw. */
  C.ramp = (F, x0, y0, z0, x1, y1, z1, hw, kind = 'roof', th = 0.3) => { const s = C.surf(F.X(x0, z0), F.y + y0, F.Z(x0, z0), F.X(x1, z1), F.y + y1, F.Z(x1, z1), hw, kind, true); s.th = th; return s; };
  C.circ = (F, cx, cz, r, y0, y1, kind) => { const o = makeCirc(F.X(cx, cz), F.Z(cx, cz), r, F.y + y0, F.y + y1, kind); t.circs.push(o); return o; };
  /** Loose things make room for whatever stood there first. */
  const aside = (F, x, z, y, r) => { for (let k = 0; k < 9; k++) { const X = F.X(x, z), Z = F.Z(x, z), Y = F.y + y; let hit = null, d = 0; for (const c of t.circs) { if (Math.abs(c.x - X) > 4 || Math.abs(c.z - Z) > 4 || c.y0 > Y + 1 || c.y1 < Y + 0.15) continue; const o = c.r + r + 0.04 - Math.hypot(c.x - X, c.z - Z); if (o > d) { d = o; hit = c; } } if (!hit) break; let u = X - hit.x, v = Z - hit.z; const l = Math.hypot(u, v); if (l < 0.05) { u = F.c; v = F.s; } else { u /= l; v /= l; } x += (u * F.c + v * F.s) * d; z += (v * F.c - u * F.s) * d; } return [x, z]; };
  C.inst = (type, F, x, z, y, rot, scale = 1, col = null, r) => {
    if (LOOSE.has(type) && r > 0) [x, z] = aside(F, x, z, y, r * scale); const X = F.X(x, z), Z = F.Z(x, z), A = F.ang + rot, n = pushProp(t, type, X, F.y + y, Z, A, scale, col), bk = BREAK[type]; if (BULK[type]) { const f = F.child(x, z, rot, y); for (const q of BULK[type]) C.view(f, ...q); }
    let o = null;
    if (r === 'panel') { o = makeBox(X, Z, A, 1.5, type === 'hedge' ? 0.42 : 0.08, F.y + y, F.y + y + (PANEL_H[type] || 1.2), type); t.boxes.push(o); } else if (r) { o = makeCirc(X, Z, r * scale, F.y + y, F.y + y + (type === 'wreck' || type === 'crate' ? 1.2 : type === 'vend' || type === 'cashbox' ? 1.9 : 1), type); t.circs.push(o); }
    if (o && bk) { o.prop = { t, type, n }; o.brk = bk; } else if (o) o.what = { t, type, n };
    return n;
  };
  /** Something that shatters: a sheet of glass or the lid of a display case, stretched to size. */
  const brittle = (type, F, x, z, a, b, y0, y1, sx, sy, sz) => { const X = F.X(x, z), Z = F.Z(x, z), n = pushProp(t, type, X, F.y + y0, Z, F.ang, 1, null), m = t.props.get(type).m, k = n * 16; m[k] *= sx; m[k + 2] *= sx; m[k + 5] *= sy; m[k + 8] *= sz; m[k + 10] *= sz; const o = makeBox(X, Z, F.ang, a, b, F.y + y0, F.y + y1, 'glass'); o.prop = { t, type, n }; o.brk = 2.2; t.boxes.push(o); return o; };
  C.pane = (F, x, z, w, y0, y1) => brittle('pane', F, x, z, w / 2, 0.05, y0, y1, w, y1 - y0, 1);
  C.lid = (F, x, z, a, b, y0, y1) => brittle('lid', F, x, z, a, b, y0, y1, a * 2, y1 - y0, b * 2);
  C.far = () => {};
  C.lamp = (F, x, z, y, rot, type) => {
    const A = F.ang + rot, X = F.X(x, z), Z = F.Z(x, z), Y = F.y + y, tall = type === 'lamp', n = pushProp(t, type, X, Y, Z, A, 1, null), o = makeCirc(X, Z, 0.16, Y, Y + (tall ? 7.6 : 4.4), 'pole');
    const reach = tall ? 2.35 : 0, hx = X - Math.sin(A) * reach, hz = Z + Math.cos(A) * reach, hy = Y + (tall ? 8.0 : 4.68), b = pushProp(t, 'bulb', hx, hy, hz, A, tall ? 0.5 : 0.42, tall ? bulbC : bulbC, tall ? 0.1 : 0.42), pl = pushProp(t, 'pool', hx, Y + (y < 0.1 ? 0.05 : -0.06), hz, 0, tall ? 9.5 : 6, null);
    o.prop = { t, type, n, also: [['bulb', b], ['pool', pl]] }; o.brk = BREAK[type]; t.circs.push(o); t.lamps.push(hx, hy, hz);
  };
  C.tree = (type, F, x, z, y, rng, scale = 1) => {
    if (F.x > 6000 && onLane(F.X(x, z), F.Z(x, z))) return;
    const X = F.X(x, z), Z = F.Z(x, z), s = scale * rng.range(0.82, 1.2), v = rng.range(0.82, 1.18), w = rng.range(-0.08, 0.1); pushProp(t, type, X, F.y + y - 0.05, Z, rng.range(0, 6.283), s, [v + w, v, v - w * 0.6], s * rng.range(0.9, 1.15));
    t.circs.push(makeCirc(X, Z, type === 'cactus' ? 0.32 : 0.3 * s, F.y + y, F.y + y + 4 * s, 'tree'));
  };
  C.spot = (F, x, z, rot, cls) => { const A = F.ang + rot; t.spots.push({ x: F.X(x, z), z: F.Z(x, z), y: F.y, yaw: -A, cls, id: t.id * 1000 + t.spots.length }); };
  C.smoke = (F, x, z, h) => t.fx.push({ k: 'smoke', x: F.X(x, z), y: F.y + h, z: F.Z(x, z) });
  C.fountain = (F, x, z) => t.fx.push({ k: 'fountain', x: F.X(x, z), y: F.y + 2.5, z: F.Z(x, z) });
  C.rotor = (F, x, y, z, len) => t.fx.push({ k: 'rotor', x: F.X(x, z), y: F.y + y, z: F.Z(x, z), len, yaw: -F.ang });
  C.home = (p) => t.homes.push(p);
  C.surf = (x0, y0, z0, x1, y1, z1, hw, kind, deck) => { const s = makeSurf(x0, y0, z0, x1, y1, z1, hw, kind); s.deck = !!deck; t.surfs.push(s); return s; };
  return C;
}

// ---------------------------------------------------------------- ground mesh
const col = [0, 0, 0], wt = [0, 0, 0, 0];
const paved = (d, x, z) => { // airport aprons sit on lowered ground so they never flicker
  const u = x - d.cx, v = z - d.cz; return (u > -1144 && u < 994 && v > -464 && v < -66) || (u > -894 && u < 894 && v > -66 && v < 119) || (u > -1104 && u < 1104 && v > 270 && v < 310);
};
const airD = DISTRICTS.find((d) => d.id === 'air');
let baseIndex = null;
/** The coarse ground in the distance: far.h(x, z) is its height, set once it is built. */
export const far = { h: null };
/** Triangles of the strips that close the gap to it, for every combination of open sides (1 north, 2 east, 4 south, 8 west). */
export const SEAMS = Array.from({ length: 16 }, (_, m) => { const a = []; for (let e = 0; e < 4; e++) if (m >> e & 1) for (let k = 0; k < 64; k++) { const p = e * 130 + k * 2; a.push(p, p + 2, p + 1, p + 2, p + 3, p + 1); } return new THREE.BufferAttribute(new Uint16Array(a), 1); });
function* groundMesh(t, out) {
  const N = TN + 2, h = new Float32Array(N * N), { x0, z0 } = t;
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) h[j * N + i] = terrainHeight(x0 + (i - 1) * TS, z0 + (j - 1) * TS); if (j % 17 === 16) yield; }
  const H = (t.H = new Float32Array(TN * TN)), W = (t.W = new Uint8Array(TN * TN * 4)), V = TN * TN;
  const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), cl = new Uint8Array(V * 4), w8 = new Uint8Array(V * 4), low = new Uint8Array(TN * TN);
  const corners = [[0, 0], [256, 0], [0, 256], [256, 256], [128, 128]], gridNear = corners.some(([a, b]) => districtAt(x0 + a, z0 + b, 200)), airNear = x0 + CHUNK > airD.cx - 1200 && x0 < airD.cx + 1200 && z0 + CHUNK > airD.cz - 500 && z0 < airD.cz + 500;
  let mn = 1e9, mx = -1e9, lows = 0;
  for (let j = 0; j < TN; j++) {
    for (let i = 0; i < TN; i++) {
      const o = j * TN + i, q = (j + 1) * N + i + 1, x = x0 + i * TS, z = z0 + j * TS, y = h[q], nx = h[q - 1] - h[q + 1], nz = h[q - N] - h[q + N], l = Math.hypot(nx, 2 * TS, nz);
      H[o] = y; if (y < mn) mn = y; if (y > mx) mx = y; let Y = y;
      if (gridNear) { const d = districtAt(x, z, -6); if (d && d.id !== 'air') { low[o] = 1; lows++; Y = y - 0.6; } }
      if (airNear && paved(airD, x, z)) Y = y - 0.5;
      pos[o * 3] = x; pos[o * 3 + 1] = Y; pos[o * 3 + 2] = z; nor[o * 4] = nx / l * 127; nor[o * 4 + 1] = (2 * TS / l) * 127; nor[o * 4 + 2] = nz / l * 127;
      biome(x, z, y, Math.sqrt(nx * nx + nz * nz) / (2 * TS), col, wt);
      for (let k = 0; k < 3; k++) cl[o * 4 + k] = clamp(col[k], 0, 1) * 255; cl[o * 4 + 3] = 255; for (let k = 0; k < 4; k++) W[o * 4 + k] = w8[o * 4 + k] = wt[k] * 255;
    }
    if (j % 9 === 8) yield;
  }
  const pits = HOLES.filter((q) => q[0] < x0 + CHUNK && q[2] > x0 && q[1] < z0 + CHUNK && q[3] > z0), pit = (i, j) => pits.some((q) => { const x = x0 + (i + 0.5) * TS, z = z0 + (j + 0.5) * TS; return x > q[0] && x < q[2] && z > q[1] && z < q[3]; }); // where one can drive into the mountain
  let ix = baseIndex, own = lows > 0 || pits.length > 0; for (let j = 0; j < 64 && !own; j++) for (let i = 0; i < 64; i++) if (crossed(H, j * TN + i)) { own = true; break; }
  if (!ix || own) {
    const a = new Uint16Array(64 * 64 * 6); let n = 0; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const o = j * TN + i, r = o + 1, d = o + TN, q = d + 1; if ((lows && low[o] && low[r] && low[d] && low[q]) || (pits.length && pit(i, j))) continue; a[n++] = o; a[n++] = d; if (own && crossed(H, o)) { a[n++] = q; a[n++] = o; a[n++] = q; a[n++] = r; } else { a[n++] = r; a[n++] = r; a[n++] = d; a[n++] = q; } }
    ix = new THREE.BufferAttribute(n < a.length ? a.slice(0, n) : a, 1); if (!own) baseIndex = ix;
  }
  if (ix.count) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(cl, 4, true)); g.setAttribute('aW', new THREE.BufferAttribute(w8, 4, true)); g.setIndex(ix);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + 128, (mn + mx) / 2, z0 + 128), Math.hypot(182, (mx - mn) / 2 + 14)); out.terrain = g;
  }
  t.minH = mn; t.maxH = mx; if (far.h && mx > -2) out.seam = seam(t, pos, nor, cl, w8, low); yield; water(t, h, N, out);
}
/** Along each side of a tile a strip from its own edge up or down to exactly where the distant ground lies there. It only shows where the next tile isn't loaded. */
function seam(t, pos, nor, cl, w8, low) {
  const V = 4 * 130, P = new Float32Array(V * 3), O = new Int8Array(V * 4), K = new Uint8Array(V * 4), Q = new Uint8Array(V * 4); let v = 0;
  for (let e = 0; e < 4; e++) for (let k = 0; k <= 64; k++) {
    const o = e === 0 ? k : e === 1 ? k * TN + 64 : e === 2 ? 64 * TN + 64 - k : (64 - k) * TN, x = pos[o * 3], y = pos[o * 3 + 1], z = pos[o * 3 + 2], f = low[o] ? y : far.h(x, z);
    for (const h of [y, f + (f > y ? 0.12 : -0.4)]) { P[v * 3] = x; P[v * 3 + 1] = h; P[v * 3 + 2] = z; for (let c = 0; c < 4; c++) { O[v * 4 + c] = nor[o * 4 + c]; K[v * 4 + c] = cl[o * 4 + c]; Q[v * 4 + c] = w8[o * 4 + c]; } v++; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(O, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(K, 4, true)); g.setAttribute('aW', new THREE.BufferAttribute(Q, 4, true)); g.computeBoundingSphere(); return g;
}
function water(t, h, N, out) {
  const { x0, z0 } = t; let any = false; const lv = (x, z) => waterLevel(x, z);
  const cl = lv(x0 + 128, z0 + 128) || lv(x0, z0) || lv(x0 + 256, z0) || lv(x0, z0 + 256) || lv(x0 + 256, z0 + 256); if (t.minH > cl + 0.4 && t.minH > 0.4) return;
  const deep = t.maxH < -7, st = deep ? 16 : 1, n = 64 / st, P = [], D = [], I = [], id = new Int32Array((n + 1) * (n + 1)).fill(-1), dep = new Float32Array((n + 1) * (n + 1)), lev = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + i * st * TS, z = z0 + j * st * TS, o = j * (n + 1) + i, L = cl > 0 ? lv(x, z) : 0; lev[o] = L; dep[o] = L - h[(j * st + 1) * N + i * st + 1]; if (dep[o] > -0.3) any = true; }
  if (!any) return;
  const vert = (o, i, j, L) => { if (id[o] < 0) { id[o] = P.length / 3; P.push(x0 + i * st * TS, L, z0 + j * st * TS); D.push(L - h[(j * st + 1) * N + i * st + 1]); } return id[o]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i, m = Math.max(dep[o], dep[o + 1], dep[o + n + 1], dep[o + n + 2]); if (m < 0) continue; const L = Math.max(lev[o], lev[o + 1], lev[o + n + 1], lev[o + n + 2]), a = vert(o, i, j, L), b = vert(o + 1, i + 1, j, L), c = vert(o + n + 1, i, j + 1, L), e = vert(o + n + 2, i + 1, j + 1, L); I.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); out.water = g; t.wet = true;
}

// ---------------------------------------------------------------- streets
const APRON_TEX = { city: 'sidewalk', beach: 'boardwalk', docks: 'concrete', industrial: 'dirtlot', suburb: 'grass', casino: 'sand', town: 'grass', harbor: 'grass', alpine: 'grass', military: 'gravel', luxury: 'grass' };
function crosswalk(C, d, x, z, ux, uz, w, y) { // (x,z) centre of the road at the junction edge, u points away from the junction
  const l = GID.crosswalk, nx = -uz * w / 2, nz = ux * w / 2, T = WHITE, q = (s, a, u, v) => C.gr.vert(x + ux * a + nx * s, y, z + uz * a + nz * s, u, v, l, T), U = w / 4;
  let a = q(-1, 0.5, 0, 0), b = q(1, 0.5, U, 0), c = q(1, 3.4, U, 0.7), e = q(-1, 3.4, 0, 0.7); C.gr.ix.push(a, b, c, a, c, e);
  // stop line on the approach half
  a = q(-0.96, 4.3, 0.1, 0.1); b = q(-0.02, 4.3, 0.14, 0.1); c = q(-0.02, 4.75, 0.14, 0.12); e = q(-0.96, 4.75, 0.1, 0.12); C.gr.ix.push(a, b, c, a, c, e);
}
function gridStreets(C, def) {
  for (const n of def.nodes) if (n.d && n.d.us) {
    const d = n.d, F = new Frame(n.x, n.z, d.ang, d.elev), a = d.wu[n.i] / 2, b = d.wv[n.j] / 2, tex = APRON_TEX[d.style]; C.gr.rect(F, -a, -b, a, b, 0, 'asphalt', [0.97, 0.97, 0.97]);
    const L = n.i === 0, R = n.i === d.nu, T = n.j === 0, B = n.j === d.nv, e = 15.5; if (L || R || T || B) { const ua = L ? -e : -a, ub = R ? e : a, va = T ? -e : -b, vb = B ? e : b, y = 0.03; if (L) C.gr.rect(F, ua, -b, -a, b, y, tex); if (R) C.gr.rect(F, a, -b, ub, b, y, tex); if (T) C.gr.rect(F, ua, va, ub, -b, y, tex); if (B) C.gr.rect(F, ua, b, ub, vb, y, tex); }
  } else if (n.arms) junction(C, n); else if (n.d) { const F = new Frame(n.x, n.z, 0, n.y); C.gr.rect(F, -8.5, -8.5, 8.5, 8.5, 0.05, 'asphalt'); }
  for (const e of def.grid) {
    const p = e.pts, ux = (p[3] - p[0]) / e.len, uz = (p[5] - p[2]) / e.len, y = p[1] + (e.airport ? 0.05 : 0), a = nodes[e.a], b = nodes[e.b], x0 = p[0] + ux * e.trimA, z0 = p[2] + uz * e.trimA, x1 = p[3] - ux * e.trimB, z1 = p[5] - uz * e.trimB;
    C.gr.strip(x0, y, z0, x1, y, z1, e.w, e.T.layer); if (e.airport) continue; const d = e.d;
    if (a.sig) crosswalk(C, d, x0, z0, ux, uz, e.w, y + 0.012); if (b.sig) crosswalk(C, d, x1, z1, -ux, -uz, e.w, y + 0.012);
    // strip outside the outermost street, with lamps and trees
    const outer = e.axis === 0 ? (e.gj === 0 ? -1 : e.gj === d.nv ? 1 : 0) : e.gi === 0 ? 1 : e.gi === d.nu ? -1 : 0; if (!outer) continue;
    const w0 = e.w / 2, w1 = 15.5, F = new Frame(p[0], p[2], Math.atan2(uz, ux), d.elev), tex = APRON_TEX[d.style], L = e.len; C.gr.rect(F, e.trimA, outer > 0 ? w0 : -w1, L - e.trimB, outer > 0 ? w1 : -w0, 0.03, tex);
    const rng = new RNG(hash2(e.id, 77)), tr = TREE[d.style], m = Math.round(L / 27); for (let k = 0; k < m; k++) { const q = lerp(e.trimA + 6, L - e.trimB - 6, (k + 0.5) / m), a = k % 2 ? q : q + 6, b = outer * (w0 + (k % 2 ? 1 : 4)); if (roadGap(F.X(a, b), F.Z(a, b), 6, rural) < 1) continue; if (k % 2) C.lamp(F, a, b, 0.03, outer > 0 ? Math.PI : 0, 'lamp'); else if (tr.length) C.tree(rng.pick(tr), F, a, b, 0.03, rng, 1); }
  }
  for (const n of def.nodes) if (n.sig) signals(C, n);
}
const rural = (e) => e.rural, LAMP_Y = [5.92, 5.62, 5.32], POST_Y = [3.42, 3.12, 2.82];
function signals(C, n) {
  const d = n.d; for (const id of n.edges) {
    const e = edges[id], out = e.a === n.id, i = out ? 0 : e.n - 1, k = out ? 1 : e.n - 2, p = e.pts; let dx = p[i * 3] - p[k * 3], dz = p[i * 3 + 2] - p[k * 3 + 2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l; // travel direction into the junction
    const au = Math.abs(dx * d.cos + dz * d.sin), axis = au > 0.7 ? 0 : 1; e.sigAxis = axis; const cross = (axis === 0 ? d.wu[n.i] : d.wv[n.j]) / 2 + 0.9, own = e.w / 2 + 0.9; let px, pz; for (let m = 0; m < 24; m++) { const c = cross + (m >> 1) * (m & 1 ? 0.7 : 0), o = own + (m >> 1) * (m & 1 ? 0 : 0.7); px = n.x + dx * c - dz * o; pz = n.z + dz * c + dx * o; if (roadGap(px, pz, 4, rural) > 0.4) break; } const A = Math.atan2(dx, -dz), F = new Frame(px, pz, A, d.elev);
    const m = pushProp(C.t, 'signal', px, d.elev, pz, A, 1, null), o = makeCirc(px, pz, 0.16, d.elev, d.elev + 6, 'pole'); o.prop = { t: C.t, type: 'signal', n: m }; o.brk = 9; C.t.circs.push(o);
    for (let q = 0; q < 3; q++) { C.t.signals.push(F.X(-4.2, 0.15), d.elev + LAMP_Y[q], F.Z(-4.2, 0.15), A, axis, q, F.X(-0.02, 0.42), d.elev + POST_Y[q], F.Z(-0.02, 0.42)); }
  }
}

// ---------------------------------------------------------------- country roads and bridges
/** Shared surface where country roads meet: a plain strip along every arm, a round middle and rounded corners, all with a gravel edge. */
function junction(C, n) {
  if (n.arms.length === 2 && !n.arms[0].k && !n.arms[1].k) return; const { gr } = C, all = n.arms.every((a) => a.dirt), l = all ? 'dirt' : 'asphalt', s = 1 / GROUNDS[l], L = GID[l], G = GID.gravel, T = [1, 1, 1], GT = [0.9, 0.87, 0.8], dy = 0.05;
  const v = (x, y, z) => gr.vert(x, y + dy, z, x * s, z * s, L, T), edge = (P) => { for (let i = 0, p = null; i < P.length; i++) { const [x, y, z, nx, nz] = P[i], a = gr.vert(x, y + dy - 0.02, z, 0, i, G, GT), b = gr.vert(x + nx * 1.7, y - 0.4, z + nz * 1.7, 0.26, i, G, GT, nx * 0.2, 1, nz * 0.2); if (p) gr.ix.push(p[0], a, p[1], p[1], a, b, p[0], p[1], a, p[1], b, a); p = [a, b]; } };
  const R = n.radius, c = v(n.x, n.y, n.z), ring = [], free = (a) => n.gaps.some(([f, w]) => { let d = (a - f) % (Math.PI * 2); if (d < 0) d += Math.PI * 2; return d < w; }); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2; ring.push(v(n.x + Math.cos(a) * R, n.y, n.z + Math.sin(a) * R)); if (i) gr.ix.push(c, ring[i], ring[i - 1]); }
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, b = (i + 1) / 28 * Math.PI * 2, m = (a + b) / 2; if (free(m) && !n.arms.some((q) => { const [, , , dx, dz] = q.pts[1], u = Math.cos(m) * R * dx + Math.sin(m) * R * dz, w = Math.abs(Math.cos(m) * R * dz - Math.sin(m) * R * dx); return u > 0 && w < q.hw - 0.3; })) edge([a, b].map((q) => [n.x + Math.cos(q) * R, n.y, n.z + Math.sin(q) * R, Math.cos(q), Math.sin(q)])); }
  C.surf(n.x - R * 0.8, n.y + dy, n.z, n.x + R * 0.8, n.y + dy, n.z, R * 0.8, all ? 'dirt' : 'road');
  for (const a of n.arms) {
    if (a.dirt && !all) continue; const ks = []; for (let k = 0; k < a.k; k += 4) ks.push(k); ks.push(a.k); let p = null; const E = [[], []];
    for (const k of ks) { const [x, y, z, dx, dz] = a.pts[k], q = [v(x + dz * a.hw, y, z - dx * a.hw), v(x - dz * a.hw, y, z + dx * a.hw)]; if (p) gr.ix.push(p[0], p[1], q[1], p[0], q[1], q[0]); p = q; } for (const m of [0, 1]) { const S = m * 2 - 1; for (let k = a.open[m]; ; k = Math.min(a.k, k + 4)) { const [x, y, z, dx, dz] = a.pts[k]; E[m].push([x - dz * a.hw * S, y, z + dx * a.hw * S, -dz * S, dx * S]); if (k >= a.k) break; } edge(E[m]); }
    if (a.stub) { const [x, y, z, dx, dz] = a.pts[a.k], e = a.stub - circuit.w / 2 + 0.4; ribbon(C, [[x, y, z], [n.x + dx * e, n.y, n.z + dz * e]], a.hw * 2, 'road', 0.05, 0); C.surf(n.x, n.y + dy, n.z, n.x + dx * e, n.y + dy, n.z + dz * e, a.hw + 0.6, 'road'); }
  }
  for (const { P, dx, dz } of n.wedges) { // gravel between two roads that part at a sharp angle
    const sg = 1 / GROUNDS.gravel, g = (q) => gr.vert(q[0], q[1] + dy - 0.035, q[2], q[0] * sg, q[2] * sg, G, GT), tri = (p, q, r, a, b, c) => { if ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) > 0) gr.ix.push(a, b, c); else gr.ix.push(a, c, b); }; let p = null, o = null;
    for (const q of P) { const w = [g(q[0]), g(q[1])]; if (p) { tri(o[0], o[1], q[1], p[0], p[1], w[1]); tri(o[0], q[1], q[0], p[0], w[1], w[0]); } p = w; o = q; }
    for (let k = 3; k < P.length; k += 3) { const a = P[k - 3], b = P[k], m = (q, i) => (q[0][i] + q[1][i]) / 2, w = Math.min(Math.hypot(b[0][0] - b[1][0], b[0][2] - b[1][2]), Math.hypot(a[0][0] - a[1][0], a[0][2] - a[1][2]) + 1) / 2; C.surf(m(a, 0), m(a, 1) + dy - 0.035, m(a, 2), m(b, 0), m(b, 1) + dy - 0.035, m(b, 2), w, 'dirt'); }
    const [A, B] = P[P.length - 1]; edge([[...A, dx, dz], [...B, dx, dz]].map((q) => [q[0], q[1] - 0.015, q[2], q[3], q[4]]));
  }
  for (const [A, X, B] of n.corners) {
    const P = []; for (let i = 0; i <= 7; i++) { const t = i / 7, u = 1 - t, m = (k) => u * u * A[k] + 2 * u * t * X[k] + t * t * B[k], tx = 2 * u * (X[0] - A[0]) + 2 * t * (B[0] - X[0]), tz = 2 * u * (X[2] - A[2]) + 2 * t * (B[2] - X[2]), h = Math.hypot(tx, tz) || 1, x = m(0), z = m(2); let nx = -tz / h, nz = tx / h; if (nx * (x - X[0]) + nz * (z - X[2]) < 0) { nx = -nx; nz = -nz; } P.push([x, m(1), z, nx, nz]); }
    const x = v(...X); let p = -1; for (const q of P) { const w = v(q[0], q[1], q[2]); if (p >= 0) gr.ix.push(x, w, p); p = w; } edge(P); const M = P[3], w = Math.hypot(A[0] - B[0], A[2] - B[2]); if (Math.hypot(M[0] - X[0], M[2] - X[2]) > 0.3) C.surf(X[0], X[1] + dy, X[2], M[0], M[1] + dy, M[2], w * 0.26, all ? 'dirt' : 'road');
  }
}
function ribbon(C, P, w, tex, dy, v0, o = {}) { // P: [[x,y,z]...]; returns side vectors
  const n = P.length, s = 1 / GROUNDS[tex], l = GID[tex], N = []; let v = v0;
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dz = b[2] - a[2]; if (o.d0 && i === 0) { dx = o.d0[0]; dz = o.d0[1]; } if (o.d1 && i === n - 1) { dx = o.d1[0]; dz = o.d1[1]; } const q = Math.hypot(dx, dz) || 1; N.push([-dz / q, dx / q]); }
  let pl = -1, pr = -1, sl = -1, sr = -1; const hw = w / 2, G = GID.gravel, tn = o.shoulder || WHITE;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P[i], [nx, nz] = N[i]; if (i) v += Math.hypot(x - P[i - 1][0], z - P[i - 1][2]) * s;
    const a = C.gr.vert(x - nx * hw, y + dy, z - nz * hw, 0, v, l, WHITE), b = C.gr.vert(x + nx * hw, y + dy, z + nz * hw, 1, v, l, WHITE); let c = -1, e = -1;
    if (i) C.gr.ix.push(pl, pr, b, pl, b, a);
    if (!o.bare && !(o.deck && o.deck(i - 1) && o.deck(i))) { const h2 = hw + 1.7, vv = v / s / 7; const a2 = C.gr.vert(x - nx * hw, y + dy - 0.004, z - nz * hw, 0, vv, G, tn), b2 = C.gr.vert(x + nx * hw, y + dy - 0.004, z + nz * hw, 0, vv, G, tn); c = C.gr.vert(x - nx * h2, y - 0.4, z - nz * h2, 0.26, vv, G, tn, -nx * 0.2, 1, -nz * 0.2); e = C.gr.vert(x + nx * h2, y - 0.4, z + nz * h2, 0.26, vv, G, tn, nx * 0.2, 1, nz * 0.2); if (i && !(o.deck && o.deck(i - 1))) { C.gr.ix.push(sl[1], sl[0], a2, sl[1], a2, c); C.gr.ix.push(sr[0], sr[1], e, sr[0], e, b2); } sl = [a2, c]; sr = [b2, e]; }
    pl = a; pr = b;
  }
  return { N, v };
}
function* countryRoads(C, def) {
  const rail = lin('#a9adb0'), post = lin('#6d6a64');
  for (const [e, i0, i1] of def.runs) {
    const p = e.pts, hw = e.w / 2, dirt = e.type === 'dirt', uA = pointAt(e, e.trimA), uB = pointAt(e, e.len - e.trimB), K = e.main, ja = !!nodes[e.a].junction, jb = !!nodes[e.b].junction, at = (u) => { const i = Math.min(e.n - 2, u | 0), t = u - i, o = i * 3; return [lerp(p[o], p[o + 3], t), lerp(p[o + 1], p[o + 4], t), lerp(p[o + 2], p[o + 5], t)]; };
    const tan = (i) => { if (i === 0 && e.dirA) return e.dirA; if (i === e.n - 1 && e.dirB) return e.dirB; const a = Math.max(0, i - 1), b = Math.min(e.n - 1, i + 1); return [p[b * 3] - p[a * 3], p[b * 3 + 2] - p[a * 3 + 2]]; }, side = (i) => { const [x, z] = tan(i), l = Math.hypot(x, z) || 1; return [-z / l, x / l]; };
    const u0 = Math.max(i0, uA), u1 = Math.min(i1, uB), cut = (u) => { const i = Math.round(u); return Math.abs(u - i) < 1e-4 ? tan(i) : [p[(u | 0) * 3 + 3] - p[(u | 0) * 3], p[(u | 0) * 3 + 5] - p[(u | 0) * 3 + 2]]; };
    if (u1 - u0 > 0.01) { const P = [at(u0)]; for (let i = Math.floor(u0 + 1e-4) + 1; i < u1 - 1e-4; i++) P.push(at(i)); P.push(at(u1)); ribbon(C, P, e.w, e.T.layer, dirt ? 0.02 : 0.05, alongTo(e, u0) / GROUNDS[e.T.layer], { d0: cut(u0), d1: cut(u1), deck: (k) => { const i = Math.floor(u0 + 1e-4) + k; return i >= 0 && i < e.n && (e.bridge[i] || e.bridge[Math.min(e.n - 1, i + 1)]); }, shoulder: dirt ? [0.95, 0.85, 0.7] : [0.9, 0.87, 0.8] }); }
    // a rail where the ground drops away beside the road, decided for a whole piece at a time, however many points its bend has
    const known = new Map(), guarded = (i, s) => {
      while (K[i] > 4095) i--; const key = i * 2 + (s > 0 ? 1 : 0); let v = known.get(key); if (v !== undefined) return v; let j = i + 1; while (K[j] > 4095) j++;
      const a = at(Math.max(i, ja ? 0 : uA)), b = at(Math.min(j, jb ? e.n : uB)), n0 = side(i), n1 = side(j), x = (a[0] + b[0]) / 2 + n0[0] * s * (hw + 10), z = (a[2] + b[2]) / 2 + n0[1] * s * (hw + 10);
      v = (a[1] + b[1]) / 2 - terrainHeight(x, z) >= 3.6 && ![a, b].some((q, k) => { const m = k ? n1 : n0; return roadGap(q[0] + m[0] * s * (hw + 1.5), q[2] + m[1] * s * (hw + 1.5), 6, (o) => o !== e) < 2.2; }); known.set(key, v); return v;
    };
    for (let i = i0; i < i1; i++) {
      const f0 = Math.max(i, ja ? 0 : uA), f1 = Math.min(i + 1, jb ? e.n : uB); if (f1 - f0 < 0.02) continue; const a = at(f0), b = at(f1), n0 = side(i), n1 = side(i + 1), br = e.bridge[i] || e.bridge[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), ang = Math.atan2(b[2] - a[2], b[0] - a[0]), ym = (a[1] + b[1]) / 2;
      C.surf(a[0], a[1] + 0.05, a[2], b[0], b[1] + 0.05, b[2], hw + (br ? 0.2 : 0.6), dirt ? 'dirt' : 'road', br);
      if ((ja && i < uA - 0.05) || (jb && i + 1 > uB + 0.05)) continue; // inside a junction
      if (i > 0 && (br || e.bridge[i - 1])) { // the outside of a bend on a bridge: two straight pieces leave a wedge open there
        const f0 = Math.atan2(p[i * 3 + 2] - p[i * 3 - 1], p[i * 3] - p[i * 3 - 3]), w = wrapAngle(Math.atan2(p[i * 3 + 5] - p[i * 3 + 2], p[i * 3 + 3] - p[i * 3]) - f0), m = Math.ceil(Math.abs(w) / 0.22);
        if (0.6 / Math.sin(Math.abs(w) / 2) < hw + 0.2) for (let k = 0; k < m; k++) { const f = f0 + w * (k + 0.5) / m - Math.sign(w) * Math.PI / 2, r = hw - 0.3; C.surf(p[i * 3], p[i * 3 + 1] + 0.05, p[i * 3 + 2], p[i * 3] + Math.cos(f) * r, p[i * 3 + 1] + 0.05, p[i * 3 + 2] + Math.sin(f) * r, (hw + 0.3) * Math.sin(Math.abs(w) / m / 2) + 0.05, e.type === 'dirt' ? 'dirt' : 'road', true); }
      }
      const F = new Frame((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, ang, 0);
      if (br) {
        const c = COL.conc, W = hw + 0.35, corner = (P0, n, s, y) => [P0[0] + n[0] * s, P0[1] + y, P0[2] + n[1] * s];
        for (const s of [-1, 1]) {
          const A = corner(a, n0, s * W, 0.05), B = corner(b, n1, s * W, 0.05), A1 = corner(a, n0, s * W, -1.5), B1 = corner(b, n1, s * W, -1.5), q = (x) => (s > 0 ? x : [x[3], x[4], x[5], x[0], x[1], x[2], x[9], x[10], x[11], x[6], x[7], x[8]]); C.pb.quadP(q([...A1, ...B1, ...B, ...A]), c);
          // parapet
          const h = 0.62, Ai = corner(a, n0, s * hw, h), Bi = corner(b, n1, s * hw, h), At = corner(a, n0, s * W, h), Bt = corner(b, n1, s * W, h), A0 = corner(a, n0, s * hw, 0.05), B0 = corner(b, n1, s * hw, 0.05); C.pb.quadP(q([...A, ...B, ...Bt, ...At]), c); C.pb.quadP(q([...At, ...Bt, ...Bi, ...Ai]), c); C.pb.quadP(q([...B0, ...A0, ...Ai, ...Bi]), c);
          const m = corner(a, n0, s * (hw + 0.18), 0), m1 = corner(b, n1, s * (hw + 0.18), 0); C.pb.beam(ORIGIN, m[0], m[1] + 1.05, m[2], m1[0], m1[1] + 1.05, m1[2], 0.05, rail); C.pb.beam(ORIGIN, m[0], m[1] + 0.6, m[2], m[0], m[1] + 1.05, m[2], 0.05, rail);
          const bx = makeBox((m[0] + m1[0]) / 2, (m[2] + m1[2]) / 2, ang, L / 2 + 0.15, 0.2, ym - 1.5, ym + 1.1, 'rail'); C.t.boxes.push(bx);
          if (e.w > 10 && K[i] < 4096 && K[i] % 4 === 0) C.lamp(new Frame(a[0] + n0[0] * s * (hw + 0.1), a[2] + n0[1] * s * (hw + 0.1), ang, a[1]), 0, 0, 0.05, s > 0 ? Math.PI : 0, 'lamp');
        }
        const U = [...corner(a, n0, W, -1.5), ...corner(a, n0, -W, -1.5), ...corner(b, n1, -W, -1.5), ...corner(b, n1, W, -1.5)]; C.pb.quadP(U, c.map((v) => v * 0.7));
        if (K[i] < 4096 && K[i] % 3 === 1) { const g = terrainHeight(a[0], a[2]), y1 = a[1] - 1.5; if (y1 - g > 3) { const Q = new Frame(a[0], a[2], ang, 0); C.pb.box(Q, 0, 0, 0.8, hw * 0.92, y1 - 1.1, y1, c, true); for (const s of [-1, 1]) { const h = Math.min(g, terrainHeight(Q.X(0, s * hw * 0.55), Q.Z(0, s * hw * 0.55))); C.pb.cyl(Q, 0, s * hw * 0.55, 0.95, 0.85, Math.max(h, -24) - 2, y1 - 1.05, 10, c, false); C.circ(Q, 0, s * hw * 0.55, 0.95, h - 2, y1); } } }
      } else if (e.type !== 'dirt' && e.w < 30) {
        for (const s of [-1, 1]) {
          if (!guarded(i, s)) continue;
          const r = hw + 1.1, A = [a[0] + n0[0] * s * r, a[1], a[2] + n0[1] * s * r], B = [b[0] + n1[0] * s * r, b[1], b[2] + n1[1] * s * r]; C.pb.beam(ORIGIN, A[0], A[1] + 0.62, A[2], B[0], B[1] + 0.62, B[2], 0.12, rail); if (K[i] < 4096) C.pb.beam(ORIGIN, A[0], A[1] - 0.5, A[2], A[0], A[1] + 0.62, A[2], 0.06, post);
          C.t.boxes.push(makeBox((A[0] + B[0]) / 2, (A[2] + B[2]) / 2, ang, L / 2 + 0.1, 0.14, ym - 0.6, ym + 0.78, 'rail'));
        }
        if (e.type === 'highway' && K[i] < 4096 && K[i] % 5 === 2 && districtAt(a[0], a[2], 320) && roadGap(a[0] + n0[0] * (hw + 1), a[2] + n0[1] * (hw + 1), 6, (o) => o !== e) > 0.8) C.lamp(new Frame(a[0] + n0[0] * (hw + 1.75), a[2] + n0[1] * (hw + 1.75), ang, a[1]), 0, 0, 0, Math.PI, 'lamp');
      }
      if ((i - i0) % 24 === 23) yield;
    }
  }
  if (def.ring.length) {
    const R = circuit.pts, n = R.length - 1, hw = circuit.w / 2, y = circuit.y;
    for (const i of def.ring) {
      const pt = (k) => { const q = R[((k % n) + n) % n]; return [q[0], y, q[1]]; }, a = pt(i), b = pt(i + 1), pr = pt(i - 1), nx = pt(i + 2);
      ribbon(C, [a, b], circuit.w, 'track', 0.06, i * 11 / 16, { d0: [b[0] - pr[0], b[2] - pr[2]], d1: [nx[0] - a[0], nx[2] - a[2]], shoulder: [1.05, 0.95, 0.75] }); C.surf(a[0], y + 0.06, a[2], b[0], y + 0.06, b[2], hw + 0.5, 'road');
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, ang = Math.atan2(dz, dx);
      for (const s of [-1, 1]) { const x = (a[0] + b[0]) / 2 - dz * s * (hw + 9), z = (a[2] + b[2]) / 2 + dx * s * (hw + 9); let clear = true; for (let k = 0; k < n; k += 1) { if (Math.abs(k - i) < 6 || Math.abs(k - i) > n - 6) continue; if (Math.hypot(R[k][0] - x, R[k][1] - z) < hw + 8) { clear = false; break; } } if (!clear || nodes.some((q) => q.junction === 'ringTrack' && Math.hypot(q.x - x, q.z - z) < 75)) continue; const F = new Frame(x, z, ang, y); C.pb.box(F, 0, 0, l / 2 + 0.1, 0.35, -0.5, 0.95, i % 2 ? COL.white : lin('#d2412f')); C.box(F, 0, 0, l / 2 + 0.1, 0.35, -0.5, 0.95, 'rail'); }
    }
  }
}
const ORIGIN = new Frame(0, 0, 0, 0);

// ---------------------------------------------------------------- wild plants and rocks
function* plants(C, t) {
  const { x0, z0 } = t, S = 13, n = Math.ceil(CHUNK / S), O = ORIGIN; if (t.maxH < 1.5) return;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gx = Math.floor(x0 / S) + i, gz = Math.floor(z0 / S) + j, h0 = hash2(gx, gz, SEED + 300), rng = new RNG(h0), x = (gx + rng.next()) * S, z = (gz + rng.next()) * S; if (x < x0 || z < z0 || x >= x0 + CHUNK || z >= z0 + CHUNK) continue;
      const r0 = rng.next(), fx = (x - x0) / TS, fz = (z - z0) / TS, o = (fz | 0) * TN + (fx | 0), y = t.H[o], sl = Math.hypot(t.H[o + 1] - y, t.H[o + TN] - y) / TS; if (y < 2.6 || sl > 0.95 || districtAt(x, z, 4)) continue;
      const wl = waterLevel(x, z); if (wl && y < wl + 1) continue;
      const des = desertness(x, z), forest = forestness(x, z), farm = farmness(x, z), clump = noise2(x / 95, z / 95, SEED + 301) * 0.5 + 0.5, w = t.W, wo = o * 4, grass = w[wo] / 255, rocky = w[wo + 2] / 255;
      let type = null, sc = 1;
      const den = des > 0.5 ? 0 : forest * 0.95 * (0.35 + clump * 0.9) + (1 - forest) * (0.06 + Math.max(0, clump - 0.5) * 0.75) * (1 - farm * 0.86);
      if (des > 0.45) { if (r0 < 0.045) type = 'cactus'; else if (r0 < 0.16) type = 'scrub'; else if (r0 < 0.19) type = 'rockRed'; else if (r0 < 0.196) type = 'dead'; } else if (r0 < den * clamp(grass * 1.6 + 0.15, 0, 1) && sl < 0.75) type = y > 170 || forest > 0.35 ? (rng.chance(0.88) ? 'pine' : 'elm') : coastDist(x, z) < 260 && z > 1500 ? 'palm' : rng.pick(['oak', 'elm', 'maple', 'oak']); else if (r0 > 0.955 && grass > 0.5) type = 'bush'; else if (r0 > 0.9 && (rocky > 0.3 || sl > 0.5)) type = 'rock';
      if (y > 430) type = r0 < 0.03 ? 'rock' : null;
      if (inResort(x, z)) { if (pisteGap(x, z) < 3.5 || LIFTS.some((L) => { const u = (x - L.x0) * L.dx + (z - L.z0) * L.dz; return u > -20 && u < L.len + 20 && Math.abs((z - L.z0) * L.dx - (x - L.x0) * L.dz) < 8.5; })) continue; if (snowMask(x, z) > 0.4) type = r0 < 0.2 + clump * 0.62 && sl < 0.9 && y < 575 ? 'pine' : r0 > 0.978 ? 'rock' : null; } // woods between the runs, nothing on them
      if (type === 'pine' && (y > 330 || snowMask(x, z) > 0.4)) type = 'pineS'; if (!type) continue;
      if (roadGap(x, z, 8) < (type === 'bush' || type === 'scrub' ? 3 : 5.5)) continue;
      if (Math.abs(x - 2540) < 420 && Math.abs(z - 1040) < 360) { let bad = false; for (const p of circuit.pts) if (Math.hypot(p[0] - x, p[1] - z) < 26) { bad = true; break; } if (bad) continue; }
      if (padGap(x, z) < (type === 'bush' || type === 'scrub' ? 1.5 : 4)) continue;
      sc = type === 'pine' || type === 'pineS' ? rng.range(0.75, 1.45) : type.startsWith('rock') ? rng.range(0.6, 2.4) : rng.range(0.8, 1.25);
      const yy = cellHeight(t.H, o, fx - (fx | 0), fz - (fz | 0));
      if (type === 'bush' || type === 'scrub') pushProp(t, type, x, yy - 0.08, z, rng.range(0, 6.28), sc * 1.3, [rng.range(0.85, 1.1), 1, 0.9]); else if (type.startsWith('rock')) { pushProp(t, type, x, yy - 0.25 * sc, z, rng.range(0, 6.28), sc, null); t.circs.push(makeCirc(x, z, sc * 1.05, yy - 1, yy + sc * 0.95, 'rock')); } else C.tree(type, O, x, z, yy, rng, sc);
    }
    if (j % 4 === 3) yield;
  }
}

// ---------------------------------------------------------------- assembling
/** Generator: yields often so the caller can spread the work over frames. */
export function* buildTile(def) {
  const t = new Tile(def), C = makeContext(t), out = {};
  if (!def.lot) { yield* groundMesh(t, out); gridStreets(C, def); yield; yield* countryRoads(C, def); yield; }
  for (const j of def.jobs) { runBlock(C, j); yield; }
  for (const f of def.feats) { buildFeature(C, f); yield; }
  if (def.pier) { buildPier(C); yield; }
  if (def.caldera) yield* buildCaldera(C, terrainHeight);
  if (def.veil) { raiseSky(C, def.poi); yield; }
  if (def.ring.length) buildCircuitExtras(C, def);
  if (!def.lot) { yield* plants(C, t); if (def.z1 > 5050 && def.z0 < 5400 && Math.abs(def.x0 + 728) < 1900) beachThings(C, t); }
  out.facade = C.fb.geometry(); yield; out.prop = C.pb.geometry(); yield; out.ground = C.gr.geometry(); out.glow = C.gb.geometry(); out.sign = C.sb.geometry(); out.room = C.rm.geometry(); out.glass = C.gl.geometry(); yield; if (t.cave) { out.cave = t.cave.geometry(); out.lava = t.lava; t.cave = t.lava = null; yield; }
  for (const p of t.props.values()) { p.m = new Float32Array(p.m); p.c = new Float32Array(p.c); }
  t.geo = out; return t;
}
export { ROAD_TYPES, smooth };
