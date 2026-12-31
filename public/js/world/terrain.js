// Ground shape: coastline, hills, mountains, volcano, lakes, plus flattening
// for street grids, roads and building pads.
import { noise2, fbm, ridged, smooth, clamp, clamp01, lerp, segDist2, catmull, hash2 } from '../core/util.js';
import { WORLD, HALF, COAST, COAST2, ISLETS, RIVER, LAKES, VOLCANO, RANGES, DISTRICTS, SEED, CIRCUIT } from './layout.js';
import { skiShape, snowMask } from './resort.js';

const S = SEED;
const tOut = [0];

// ---------------------------------------------------------------- coastline
function smoothLoop(pts, sub) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      out.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
    }
  }
  return out;
}
export const COAST_LOOP = smoothLoop(COAST, 6);
export const COAST_LOOP2 = smoothLoop(COAST2, 6);
export const CIRCUIT_LOOP = smoothLoop(CIRCUIT.pts, 10);

const SDSTEP = 64, SDN = WORLD / SDSTEP + 1;
const sdf = new Float32Array(SDN * SDN).fill(-1e9), sdf2 = new Float32Array(SDN * SDN).fill(-1e9);
/** Fills f with the distance to one coastline and all with the larger of both. */
(function buildCoastField() { for (const [L, f] of [[COAST_LOOP, null], [COAST_LOOP2, sdf2]]) {
  const n = L.length;
  for (let j = 0; j < SDN; j++) {
    const z = -HALF + j * SDSTEP;
    for (let i = 0; i < SDN; i++) {
      const x = -HALF + i * SDSTEP;
      let best = 1e12, inside = false;
      for (let k = 0, m = n - 1; k < n; m = k++) {
        const ax = L[m][0], az = L[m][1], bx = L[k][0], bz = L[k][1];
        const d = segDist2(x, z, ax, az, bx, bz);
        if (d < best) best = d;
        if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside;
      }
      const v = (inside ? 1 : -1) * Math.sqrt(best), o = j * SDN + i; if (f) f[o] = v; sdf[o] = Math.max(sdf[o], v);
    }
  }
} })();
/** Signed distance to the nearer of the two coastlines, positive on land. */
export const coastDist = (x, z) => field(sdf, x, z);
/** Is this the second island, or the sea around it? */
export const overThere = (x, z) => x > 5700 && field(sdf2, x, z) > -760;
function field(sdf, x, z) {
  let fx = (x + HALF) / SDSTEP, fz = (z + HALF) / SDSTEP;
  fx = clamp(fx, 0, SDN - 1.001); fz = clamp(fz, 0, SDN - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * SDN + i;
  return lerp(lerp(sdf[o], sdf[o + 1], u), lerp(sdf[o + SDN], sdf[o + SDN + 1], u), v);
}

// ---------------------------------------------------------------- districts
for (const d of DISTRICTS) {
  d.cos = Math.cos(d.ang); d.sin = Math.sin(d.ang);
  d.hu = d.nu * d.du / 2; d.hv = d.nv * d.dv / 2;
  d.rad = Math.sqrt(d.hu * d.hu + d.hv * d.hv);
}
export const DISTRICT = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
export const toLocal = (d, x, z, out) => {
  const dx = x - d.cx, dz = z - d.cz;
  out[0] = dx * d.cos + dz * d.sin; out[1] = -dx * d.sin + dz * d.cos; return out;
};
export const toWorld = (d, u, v, out) => {
  out[0] = d.cx + u * d.cos - v * d.sin; out[1] = d.cz + u * d.sin + v * d.cos; return out;
};
const loc = [0, 0];
/** Distance outside a street grid (0 when inside). */
export function districtDist(d, x, z) {
  toLocal(d, x, z, loc);
  const a = Math.max(Math.abs(loc[0]) - d.hu, 0), b = Math.max(Math.abs(loc[1]) - d.hv, 0);
  return Math.sqrt(a * a + b * b);
}
export const APRON = 7; // paved/grass strip outside the outermost street
/** Street grid containing a point (including its outer strip), or null. */
export function districtAt(x, z, extra = 0) {
  for (const d of DISTRICTS) {
    const dx = x - d.cx, dz = z - d.cz, r = d.rad + 40 + extra;
    if (dx * dx + dz * dz > r * r) continue;
    toLocal(d, x, z, loc);
    const edge = d.id === 'air' ? 0 : 8.5 + APRON;
    if (Math.abs(loc[0]) <= d.hu + edge + extra && Math.abs(loc[1]) <= d.hv + edge + extra) return d;
  }
  return null;
}

// ---------------------------------------------------------------- natural height
function polyDist(pts, x, z, idx) {
  let best = 1e12;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist2(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], tOut);
    if (d < best) { best = d; if (idx) { idx[0] = i; idx[1] = tOut[0]; } }
  }
  return Math.sqrt(best);
}
const ri = [0, 0];
export function riverDist(x, z) { // negative inside the channel
  if (x < 500 || x > 2400 || z < 900) return 1e6;
  const d = polyDist(RIVER, x, z, ri);
  const w = lerp(RIVER[ri[0]][2], RIVER[ri[0] + 1][2], ri[1]);
  return d - w;
}
export const desertness = (x, z) => {
  const dx = x - 4250, dz = z + 150;
  return smooth(2700, 1500, Math.sqrt(dx * dx + dz * dz * 0.95) + noise2(x / 700, z / 700, S + 5) * 330);
};
export const forestness = (x, z) => {
  const dx = x + 3500, dz = z + 2600;
  return smooth(3300, 1500, Math.sqrt(dx * dx + dz * dz) + noise2(x / 600, z / 600, S + 6) * 420);
};
export const farmness = (x, z) => {
  const dx = x + 3750, dz = z - 950;
  return smooth(1650, 1000, Math.sqrt(dx * dx + dz * dz) + noise2(x / 500, z / 500, S + 7) * 260);
};

/** The second island: a flat plain for the city, a long beach in the south and hills in the north-east. d: from the coast. */
function venturaHeight(x, z, d) {
  const south = smooth(4250, 4600, z) * smooth(2150, 1750, Math.abs(x - 9400)); if (south > 0) d = lerp(d, coastDist(x, z) + noise2(x / 240, z / 240, S + 9) * 14, south);
  if (d < 0) return Math.max(-46, -1.2 + d * 0.055);
  const inland = smooth(80, 700, d), hx = (x - 10950) / 1250, hz = (z - 1080) / 900, hill = smooth(1.15, 0.25, Math.sqrt(hx * hx + hz * hz)), n = fbm(x / 520, z / 520, 4, S + 130);
  let h = 7 + inland * 5 + n * (5 + 5 * inland) + smooth(1900, 1250, z) * inland * 9 + hill * (38 + n * 26);
  h = lerp(Math.min(d * 0.035, 4.2) - 0.6, h, smooth(0, lerp(120, 250, south), d) * smooth(0, 60, d));
  if (south > 0) h = lerp(h, Math.min(h, d * 0.021 + noise2(x / 70, z / 70, S + 46) * 0.25), south * smooth(330, 240, d));
  return h;
}

/** Terrain before any man-made flattening. */
export function naturalHeight(x, z) {
  const wx = noise2(x / 520, z / 520, S + 1) * 95 + noise2(x / 170, z / 170, S + 2) * 26;
  const wz = noise2(x / 520, z / 520, S + 3) * 95 + noise2(x / 170, z / 170, S + 4) * 26;
  let d = coastDist(x + wx, z + wz);
  // keep the city beachfront tidy
  const beachy = smooth(2300, 1500, Math.abs(x + 600)) * smooth(4300, 4800, z);
  if (beachy > 0) d = lerp(d, coastDist(x, z) + noise2(x / 240, z / 240, S + 9) * 14, beachy);

  let isle = 0, isleH = 0;
  for (const s of ISLETS) {
    const ex = (x - s.x) / s.rx, ez = (z - s.z) / s.rz, q = ex * ex + ez * ez;
    if (q > 2.4) continue;
    const r = Math.sqrt(q) + noise2(x / 130, z / 130, S + 21) * 0.09;
    const k = 1 - r; // 1 centre .. 0 edge
    if (k * Math.min(s.rx, s.rz) > isle - 1e4) {
      const inside = k * Math.min(s.rx, s.rz);
      if (inside > d) { d = inside; isleH = s.h; isle = 1; }
    }
  }

  if (d < 0) { // sea floor
    return Math.max(-46, -1.2 + d * 0.055) + noise2(x / 90, z / 90, S + 12) * Math.min(1.2, -d * 0.02);
  }

  if (!isle && x > 6200) return venturaHeight(x, z, d);

  if (isle) {
    const t = smooth(0, 90, d);
    return -1.2 + d * 0.06 * (1 - t) + t * (isleH + (isleH > 20 ? ridged(x / 160, z / 160, 3, S + 13) * isleH * 0.5 : noise2(x / 120, z / 120, S + 14) * 0.8));
  }

  // rocky north and west coasts rise fast, southern beaches gently
  const cliff = clamp01(smooth(1200, -2600, z) + smooth(-3600, -4900, x) * smooth(4600, 3000, z) * 0.8);
  const shoreW = lerp(330, 110, cliff);
  const shore = smooth(0, shoreW, d);
  const beachRise = Math.min(d * 0.035, 4.2);

  const des = desertness(x, z);
  const inland = smooth(150, 1100, d);
  let h = 7 + inland * 16 + fbm(x / 950, z / 950, 4, S + 30) * (13 + 26 * inland);
  h += cliff * 15 * smooth(20, 240, d);

  // rolling hills in the middle and west
  const hills = smooth(-0.15, 0.55, noise2(x / 1500 + 3.1, z / 1500 - 1.7, S + 40)) * inland;
  h += hills * (34 + 40 * fbm(x / 420, z / 420, 4, S + 41));

  // the coastal plain the big city sits on
  {
    const cx = (x + 200) / 3900, cz = (z - 3900) / 2150, q = Math.sqrt(cx * cx + cz * cz);
    const plain = smooth(1.15, 0.72, q);
    if (plain > 0) h = lerp(h, 13 + noise2(x / 300, z / 300, S + 45) * 5, plain * 0.88);
  }

  // mountain ridges
  let mt = 0;
  for (const r of RANGES) {
    const q = polyDist(r.pts, x + wx * 1.6, z + wz * 1.6, null);
    if (q > r.w * 3.2) continue;
    const e = q / r.w;
    mt = Math.max(mt, r.h / (1 + e * e * 1.35 + e * e * e * e * 0.5));
  }
  if (mt > 1) {
    const rd = ridged(x / 1050, z / 1050, 3, S + 50), rs = ridged(x / 300, z / 300, 2, S + 52);
    const amt = smooth(20, 420, mt);
    h += mt * lerp(1, 0.52 + rd * 0.72 + (rs - 0.4) * 0.1, amt) * smooth(0, 500, d);
  }

  // volcano
  {
    const dx = x - VOLCANO.x, dz = z - VOLCANO.z;
    const r = Math.sqrt(dx * dx + dz * dz);
    if (r < VOLCANO.r * 1.15) {
      const gully = noise2(x / 210, z / 210, S + 60) * 0.5 + noise2(x / 90, z / 90, S + 61) * 0.22;
      const rr = r + gully * 95 * smooth(VOLCANO.crater * 1.2, 700, r);
      const t = clamp01(1 - rr / VOLCANO.r);
      let c = VOLCANO.h * (0.45 * t + 0.72 * t * t);
      const rim = VOLCANO.crater;
      const tr = 1 - rim / VOLCANO.r, cr = VOLCANO.h * (0.45 * tr + 0.72 * tr * tr);
      if (r < rim * 1.05) c = lerp(cr - 118, cr + 4, smooth(rim * 0.42, rim * 1.05, r + gully * 22));
      h = Math.max(h * (1 - t * 0.8), 0) + c;
    }
  }

  // desert: dunes and flat-topped mesas
  if (des > 0.01) {
    const dune = Math.abs(noise2(x / 190 + noise2(x / 400, z / 400, S + 71), z / 330, S + 70)) * 9;
    let flat = 36 + fbm(x / 800, z / 800, 3, S + 72) * 15 + dune;
    // the walls are never steeper than the ground mesh can draw: k1, k2 are half their width, in units of m
    const M = (x, z) => noise2(x / 520, z / 520, S + 73) + noise2(x / 130, z / 130, S + 74) * 0.12, m = M(x, z); let mesa = 0;
    if (m > 0.2) { const g = Math.hypot(M(x + 5, z) - M(x - 5, z), M(x, z + 5) - M(x, z - 5)) / 10, k1 = Math.max(0.035, g * 18), k2 = Math.max(0.02, g * 11); mesa = smooth(0.395 - k1, 0.395 + k1, m) * 62 + smooth(0.54 - k2, 0.54 + k2, m) * 34; }
    flat += mesa * smooth(300, 800, d);
    h = lerp(h, flat, des * smooth(100, 420, d));
  }

  h = lerp(beachRise - 0.6, h, shore * smooth(0, 60, d) * (d < shoreW ? smooth(0, 1, d / shoreW * 1.15) : 1));

  if (beachy > 0) h = lerp(h, Math.min(h, d * 0.021 + noise2(x / 70, z / 70, S + 46) * 0.25), beachy * smooth(330, 240, d));

  // river channel with embankments
  const rv = riverDist(x + wx * 0.25, z + wz * 0.25);
  if (rv < 170) {
    if (rv < 0) h = Math.min(h, -2.5 - Math.min(7, -rv * 0.12));
    else h = Math.min(h, lerp(-2.5, Math.max(h, 3), smooth(0, 16, rv)) + smooth(12, 170, rv) * 60);
  }

  for (const l of LAKES) {
    const dx = x - l.x, dz = z - l.z, r = Math.sqrt(dx * dx + dz * dz) + noise2(x / 150, z / 150, S + 90) * 70 + noise2(x / 50, z / 50, S + 91) * 10;
    if (r > l.r * 1.9) continue;
    if (r < l.r) h = l.level - 0.6 - l.depth * smooth(0, 160, l.r - r);
    else h = lerp(l.level - 0.6, Math.max(h, l.level + 1.5), smooth(0, l.r < 300 ? l.r * 0.88 : l.r * 0.42, r - l.r));
  }
  return skiShape(x, z, h);
}

/** Water surface height at a point, or -Infinity on dry land above any water body. */
export function waterLevel(x, z) {
  for (const l of LAKES) {
    const r2 = l.r * 1.25; const dx = x - l.x, dz = z - l.z;
    if (dx * dx + dz * dz < r2 * r2) return l.level;
  }
  return 0;
}

// Give auto-elevation grids a sensible level and settle everything else.
export function districtBlend(x, z, h) {
  for (const d of DISTRICTS) {
    const margin = d.id === 'gannet' ? 300 : d.style === 'airport' ? 220 : 160;
    const dx = x - d.cx, dz = z - d.cz, r = d.rad + margin + 30;
    if (dx * dx + dz * dz > r * r) continue;
    const q = districtDist(d, x, z) - (d.id === 'air' ? 0 : 20);
    if (q < margin) {
      const w = 1 - smooth(0, margin, q);
      // never pull water up into land further out than the first strip
      if (h < 0 && q > 24) { h = lerp(h, d.elev, w * smooth(110, 24, q)); }
      else h = lerp(h, d.elev, w);
    }
  }
  return h;
}

// ---------------------------------------------------------------- man-made flattening
const CELL = 64, GRID = Math.ceil(WORLD / CELL) + 2;
const cellOf = (v) => clamp(Math.floor((v + HALF) / CELL) + 1, 0, GRID - 1);
const segCells = new Map();   // cell -> [segment index...]
const padCells = new Map();
export const segs = [];       // {x0,z0,y0,x1,z1,y1,hw,sh,bridge,edge,s0}
export const pads = [];       // {x,z,r,y,b}

function cellPush(map, i, j, v) { const k = j * GRID + i; let a = map.get(k); if (!a) map.set(k, (a = [])); a.push(v); }
export function addSegment(s) {
  const id = segs.length; segs.push(s);
  const reach = s.hw + s.sh + 44;
  const i0 = cellOf(Math.min(s.x0, s.x1) - reach), i1 = cellOf(Math.max(s.x0, s.x1) + reach);
  const j0 = cellOf(Math.min(s.z0, s.z1) - reach), j1 = cellOf(Math.max(s.z0, s.z1) + reach);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cellPush(segCells, i, j, id);
}
/** Level ground: a circle {x, z, r} or a plot {x, z, c, s, box: [x0, z0, x1, z1]} at height y with a slope of width b around it. soft: only keeps plants away. */
export function addPad(p) {
  const id = pads.length; pads.push(p); const B = p.box, reach = (B ? Math.hypot(Math.max(-B[0], B[2]), Math.max(-B[1], B[3])) : p.r) + Math.max(8, p.b);
  for (let j = cellOf(p.z - reach); j <= cellOf(p.z + reach); j++) for (let i = cellOf(p.x - reach); i <= cellOf(p.x + reach); i++) cellPush(padCells, i, j, id);
}
const padDist = (p, x, z) => {
  const dx = x - p.x, dz = z - p.z, B = p.box; if (!B) return Math.max(0, Math.sqrt(dx * dx + dz * dz) - p.r);
  const u = dx * p.c + dz * p.s, v = dz * p.c - dx * p.s, a = Math.max(B[0] - u, u - B[2], 0), b = Math.max(B[1] - v, v - B[3], 0); return Math.sqrt(a * a + b * b);
};
/** How far outside the closest plot a point is (0: on one). */
export function padGap(x, z) { let m = 1e9; for (const id of padCells.get(cellOf(z) * GRID + cellOf(x)) || []) m = Math.min(m, padDist(pads[id], x, z)); return m; }
export const segsNear = (x, z) => segCells.get(cellOf(z) * GRID + cellOf(x));

const FLAT = 5.4, GAP = 0.14; // level strip beside a road, wider than the spacing of the ground mesh; how far below the surface the ground lies
/** Final terrain height including roads, pads and grids. */
export function terrainHeight(x, z) {
  let h = districtBlend(x, z, naturalHeight(x, z));
  const key = cellOf(z) * GRID + cellOf(x);
  const pl = padCells.get(key);
  let plot = null, pq = 3;
  if (pl) for (const id of pl) {
    const p = pads[id]; if (p.soft) continue; const q = padDist(p, x, z);
    if (q < p.b) h = lerp(h, p.y, 1 - smooth(0, p.b, q)); if (q < pq) { pq = q; plot = p; }
  }
  if (plot && !segCells.get(key)) return lerp(plot.y - (plot.low || 0), h, pq / 3);
  const l = segCells.get(key);
  if (l) {
    // under a road only that road counts; between two at different heights the ground goes over from one to the other
    let wm = 0, sw = 0, sy = 0, um = 1e9, ym = 0, deck = 1e9, cap = 1e9;
    for (const id of l) {
      const s = segs[id], q2 = segDist2(x, z, s.x0, s.z0, s.x1, s.z1, tOut);
      if (s.bridge) { const r = s.hw + 7; if (q2 < r * r) deck = Math.min(deck, lerp(s.y0, s.y1, tOut[0]) + Math.max(0, Math.sqrt(q2) - s.hw - 1.5) * 0.5); continue; }
      if (s.cap) { if (q2 < 121) cap = Math.min(cap, lerp(s.y0, s.y1, tOut[0]) + Math.max(0, Math.sqrt(q2) - 5) * 0.5); continue; }
      const R = s.hw + FLAT; if (q2 >= (R + 42) * (R + 42)) continue;
      const q = Math.sqrt(q2), u = q - s.hw, y = lerp(s.y0, s.y1, tOut[0]) - GAP, blend = clamp(Math.abs(h - y) * 1.7, 9, 42);
      if (q >= R + blend) continue;
      const w = 1 - smooth(R, R + blend, q); if (w > wm) wm = w; if (u < um) { um = u; ym = y; }
      const k = w * (u < 1 ? Math.exp(1.6 * (1 - u)) * 4.63 : 1 / (u - 0.4) ** 3); sw += k; sy += y * k;
    }
    if (sw > 0) h = lerp(h, sy / sw, wm);
    if (plot && um > 0) { // a plot stays level but for a short slope to the road in front of it
      const y = plot.y - (plot.low || 0); h = lerp(lerp(ym, y, clamp01(um / (ym + GAP > plot.y ? 4.8 : 7.2))), h, pq / 3);
    }
    if (um < FLAT) h = Math.min(h, ym + Math.max(0, um - FLAT + 1) * 0.5); // never through the surface
    if (deck < 1e9) h = Math.min(h, deck - GAP - 1.6 * clamp01(um / FLAT)); // nor through a bridge
    if (cap < 1e9) h = Math.min(h, cap - GAP);
  }
  return h;
}

// ---------------------------------------------------------------- biomes
/** Writes ground colour (linear-ish sRGB 0..1) to col and texture weights [grass,sand,rock,dirt] to wt. */
export function biome(x, z, h, slope, col, wt) {
  const des = desertness(x, z), forest = forestness(x, z), farm = farmness(x, z);
  const n = noise2(x / 60, z / 60, S + 100) * 0.5 + noise2(x / 14, z / 14, S + 101) * 0.35;
  const n2 = noise2(x / 260, z / 260, S + 102);
  let r = lerp(0.33, 0.27, forest), g = lerp(0.44, 0.38, forest), b = lerp(0.19, 0.18, forest);
  let wg = 1, ws = 0, wr = 0, wd = 0;
  const dry = clamp01(0.28 + n2 * 0.7);
  r = lerp(r, 0.52, dry * 0.5); g = lerp(g, 0.5, dry * 0.4); b = lerp(b, 0.26, dry * 0.4);

  if (farm > 0.3 && h > 8 && slope < 0.22) { // patchwork fields
    const rot = 0.31, fx = (x * Math.cos(rot) + z * Math.sin(rot)) / 172, fz = (-x * Math.sin(rot) + z * Math.cos(rot)) / 118;
    const id = hash2(Math.floor(fx), Math.floor(fz), S + 110);
    const ex = Math.min(fx - Math.floor(fx), 1 - fx + Math.floor(fx)) * 172, ez = Math.min(fz - Math.floor(fz), 1 - fz + Math.floor(fz)) * 118;
    if (Math.min(ex, ez) > 4) {
      const c = [[0.62, 0.55, 0.25], [0.35, 0.5, 0.18], [0.47, 0.36, 0.22], [0.52, 0.58, 0.24], [0.66, 0.6, 0.36], [0.28, 0.42, 0.17]][id % 6];
      const row = 0.93 + 0.07 * (((id >> 4) & 1 ? ex : ez) % 6 < 3 ? 1 : -1);
      const k = smooth(0.3, 0.55, farm);
      r = lerp(r, c[0] * row, k); g = lerp(g, c[1] * row, k); b = lerp(b, c[2] * row, k);
      if (id % 6 === 2) { wd += k * 0.7; wg -= k * 0.6; }
    }
  }
  if (des > 0) {
    const band = 0.5 + 0.5 * Math.sin(h * 0.42 + n * 2);
    const dr = lerp(0.76, 0.7, band), dg = lerp(0.58, 0.47, band), db = lerp(0.38, 0.3, band);
    r = lerp(r, dr, des); g = lerp(g, dg, des); b = lerp(b, db, des);
    ws += des; wg *= 1 - des;
  }
  // volcanic slopes
  {
    const dx = x - VOLCANO.x, dz = z - VOLCANO.z, q = Math.sqrt(dx * dx + dz * dz);
    const v = smooth(1500, 700, q + n * 160);
    if (v > 0) { r = lerp(r, 0.2, v); g = lerp(g, 0.18, v); b = lerp(b, 0.175, v); wr += v; wg *= 1 - v; }
    if (q < VOLCANO.crater * 0.62) { const k = smooth(VOLCANO.crater * 0.62, VOLCANO.crater * 0.4, q); r = lerp(r, 0.95, k); g = lerp(g, 0.3, k); b = lerp(b, 0.06, k); }
  }
  // beaches
  const shore = coastDist(x, z);
  const sandy = Math.max(smooth(5.2, 3.2, h + n * 0.8) * (shore < 420 ? 1 : 0.35), smooth(2000, 1600, Math.abs(x + 600)) * smooth(5015, 5035, z));
  if (sandy > 0) { r = lerp(r, 0.86, sandy); g = lerp(g, 0.77, sandy); b = lerp(b, 0.58, sandy); ws += sandy; wg *= 1 - sandy; }
  // lakes: a strip of pale gravel round the water, mud under it
  for (const l of LAKES) {
    const dx = x - l.x, dz = z - l.z; if (dx * dx + dz * dz > l.r * l.r * 2.1) continue;
    const k = smooth(l.level + 0.75 + n * 0.5, l.level + 0.2 + n * 0.3, h); if (k <= 0) continue;
    const deep = smooth(l.level + 0.1, l.level - 3.5, h); r = lerp(r, lerp(0.64, 0.3, deep), k); g = lerp(g, lerp(0.58, 0.27, deep), k); b = lerp(b, lerp(0.45, 0.2, deep), k); ws += k * (1 - deep); wd += k * deep; wg *= 1 - k;
  }
  // steep rock
  const rock = smooth(0.42, 0.72, slope + n * 0.08);
  if (rock > 0) {
    const k = 0.9 + n * 0.16;
    const rr = lerp(0.44, 0.63, des) * k, rg = lerp(0.41, 0.42, des) * k, rb = lerp(0.38, 0.28, des) * k;
    r = lerp(r, rr, rock); g = lerp(g, rg, rock); b = lerp(b, rb, rock); wr += rock * 2; wg *= 1 - rock;
  }
  // snow on the high range (the volcano stays bare)
  const vd = Math.sqrt((x - VOLCANO.x) ** 2 + (z - VOLCANO.z) ** 2);
  if (vd > 1500) {
    const ski = snowMask(x, z), snow = Math.max(smooth(345, 430, h + n * 55) * smooth(1.15, 0.7, slope), ski * smooth(2.1, 1.05, slope + n * 0.3));
    if (snow > 0) { r = lerp(r, 0.89, snow); g = lerp(g, 0.93, snow); b = lerp(b, 0.97, snow); wg *= 1 - snow; ws += snow; }
  }
  const v = 1 + n * 0.13;
  col[0] = r * v; col[1] = g * v; col[2] = b * v;
  const sum = wg + ws + wr + wd + 1e-5;
  wt[0] = wg / sum; wt[1] = ws / sum; wt[2] = wr / sum; wt[3] = wd / sum;
}
