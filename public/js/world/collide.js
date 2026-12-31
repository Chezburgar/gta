// Static collision: a spatial hash of upright boxes and cylinders, road
// surfaces and the terrain height tiles. Used by feet, wheels and bullets.
import { HALF, WORLD, CHUNK, NC, DISTRICTS } from './layout.js';
import { terrainHeight, waterLevel, DISTRICT } from './terrain.js';
import { snowMask } from './resort.js';

const CELL = 32, W = Math.ceil((WORLD + 1024) / CELL), O = HALF + 512;
const key = (i, j) => j * W + i;
const ci = (v) => Math.floor((v + O) / CELL);
export const TN = 65, TS = CHUNK / 64;   // height samples per tile side, spacing

const cells = new Map();                 // cell -> {b:[], c:[], s:[], v:[]}  v: drawn but not solid, only the camera minds
const tiles = new Map();                 // chunk index -> Float32Array heights
const cellAt = (i, j) => { const k = key(i, j); let c = cells.get(k); if (!c) cells.set(k, (c = { b: [], c: [], s: [], v: [] })); return c; };

export function makeBox(x, z, ang, a, b, y0, y1, kind) { return { x, z, c: Math.cos(ang), s: Math.sin(ang), a, b, y0, y1, kind, r: Math.hypot(a, b), prop: null, dead: false }; }
/** A box whose top is smaller than its base: pitched roofs, domes, embankments. */
export function makeWedge(x, z, ang, a, b, y0, y1, ta, tb, kind) { const o = makeBox(x, z, ang, a, b, y0, y1, kind); o.ta = ta; o.tb = tb; return o; }
const SZ = [0, 0];
/** Half sizes of a box at height y. Shared result. */
export function sizeAt(b, y) { if (b.ta === undefined) { SZ[0] = b.a; SZ[1] = b.b; } else { const t = Math.min(1, Math.max(0, (y - b.y0) / (b.y1 - b.y0))); SZ[0] = b.a + (b.ta - b.a) * t; SZ[1] = b.b + (b.tb - b.b) * t; } return SZ; }
export function makeCirc(x, z, r, y0, y1, kind) { return { x, z, r, y0, y1, kind, prop: null, dead: false }; }
export function makeSurf(x0, y0, z0, x1, y1, z1, hw, kind) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1; return { x0, y0, z0, y1, dx: dx / l, dz: dz / l, l, hw, kind }; }

function each(x0, z0, x1, z1, f) { for (let j = ci(z0); j <= ci(z1); j++) for (let i = ci(x0); i <= ci(x1); i++) f(cellAt(i, j)); }
const boxSpan = (b, f) => { const ex = Math.abs(b.c) * b.a + Math.abs(b.s) * b.b, ez = Math.abs(b.s) * b.a + Math.abs(b.c) * b.b; each(b.x - ex, b.z - ez, b.x + ex, b.z + ez, f); };
const surfSpan = (s, f) => { const x1 = s.x0 + s.dx * s.l, z1 = s.z0 + s.dz * s.l, m = s.hw; each(Math.min(s.x0, x1) - m, Math.min(s.z0, z1) - m, Math.max(s.x0, x1) + m, Math.max(s.z0, z1) + m, f); };

export function addTile(t) {
  if (t.H) tiles.set(t.id, t); if (t.pools?.length) pools.push(...t.pools);
  for (const b of t.boxes) boxSpan(b, (c) => c.b.push(b));
  for (const q of t.circs) each(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r, (c) => c.c.push(q));
  for (const s of t.surfs) surfSpan(s, (c) => c.s.push(s));
  for (const b of t.views || []) boxSpan(b, (c) => c.v.push(b));
}
export function removeTile(t) {
  if (t.H) tiles.delete(t.id); if (t.pools?.length) for (const q of t.pools) { const i = pools.indexOf(q); if (i >= 0) pools.splice(i, 1); }
  const gone = new Set();
  for (const b of t.boxes) boxSpan(b, (c) => gone.add(c));
  for (const q of t.circs) each(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r, (c) => gone.add(c));
  for (const s of t.surfs) surfSpan(s, (c) => gone.add(c));
  for (const b of t.views || []) boxSpan(b, (c) => gone.add(c));
  const B = new Set(t.boxes), Q = new Set(t.circs), S = new Set(t.surfs), V = new Set(t.views);
  for (const c of gone) { c.b = c.b.filter((v) => !B.has(v)); c.c = c.c.filter((v) => !Q.has(v)); c.s = c.s.filter((v) => !S.has(v)); c.v = c.v.filter((v) => !V.has(v)); }
}
/** Loose colliders that belong to no tile (gates, dropped cargo...). */
export function addBox(b) { boxSpan(b, (c) => c.b.push(b)); return b; }
export function removeBox(b) { boxSpan(b, (c) => { const i = c.b.indexOf(b); if (i >= 0) c.b.splice(i, 1); }); }

// ---------------------------------------------------------------- ground
/** Which way a cell of the ground mesh is cut in two: along the diagonal that climbs less, or ridges and rims get teeth. */
export const crossed = (H, o) => Math.abs(H[o] - H[o + TN + 1]) + 0.2 < Math.abs(H[o + 1] - H[o + TN]);
/** Height in cell o of a tile's ground mesh, matching its triangles exactly; u, v: 0 to 1 across the cell. */
export function cellHeight(H, o, u, v) {
  if (crossed(H, o)) return u > v ? H[o] + (H[o + 1] - H[o]) * u + (H[o + TN + 1] - H[o + 1]) * v : H[o] + (H[o + TN] - H[o]) * v + (H[o + TN + 1] - H[o + TN]) * u;
  return u + v < 1 ? H[o] + (H[o + 1] - H[o]) * u + (H[o + TN] - H[o]) * v : H[o + TN + 1] + (H[o + TN] - H[o + TN + 1]) * (1 - u) + (H[o + 1] - H[o + TN + 1]) * (1 - v);
}
/** Height of the loaded ground. */
export function tileHeight(x, z) {
  const i = Math.floor((x + HALF) / CHUNK), j = Math.floor((z + HALF) / CHUNK);
  const t = i >= 0 && j >= 0 && i < NC && j < NC ? tiles.get(j * NC + i) : null;
  if (!t) return terrainHeight(x, z);
  const fx = (x - t.x0) / TS, fz = (z - t.z0) / TS, a = Math.min(63, Math.max(0, fx | 0)), b = Math.min(63, Math.max(0, fz | 0)), u = fx - a, v = fz - b;
  return cellHeight(t.H, b * TN + a, u, v);
}
const grids = DISTRICTS.filter((d) => d.id !== 'air');
export const CURB = 0.15;
const gi = { h: 0, walk: false };
/** Street or pavement height inside a street grid; null outside. */
export function gridGround(x, z) {
  for (const d of grids) {
    const dx = x - d.cx, dz = z - d.cz; if (dx * dx + dz * dz > (d.rad + 24) * (d.rad + 24)) continue;
    const u = dx * d.cos + dz * d.sin, v = -dx * d.sin + dz * d.cos; if (Math.abs(u) > d.hu + 9 || Math.abs(v) > d.hv + 9 || !d.us) continue;
    gi.h = d.elev; gi.walk = false;
    let i = Math.max(0, Math.min(d.nu - 1, ((u + d.hu) / d.du) | 0)), j = Math.max(0, Math.min(d.nv - 1, ((v + d.hv) / d.dv) | 0));
    while (i > 0 && u < d.us[i]) i--; while (i < d.nu - 1 && u > d.us[i + 1]) i++; while (j > 0 && v < d.vs[j]) j--; while (j < d.nv - 1 && v > d.vs[j + 1]) j++;
    for (const s of d.special) if (i >= s.i0 && i < s.i1 && j >= s.j0 && j < s.j1) {
      if (u > d.us[s.i0] + d.wu[s.i0] / 2 && u < d.us[s.i1] - d.wu[s.i1] / 2 && v > d.vs[s.j0] + d.wv[s.j0] / 2 && v < d.vs[s.j1] - d.wv[s.j1] / 2) { const low = s.type === 'refinery' || s.type === 'containers' || s.type === 'airstrip'; gi.walk = true; gi.h = d.elev + (low ? 0.03 : CURB); }
      return gi;
    }
    if (u > d.us[i] + d.wu[i] / 2 && u < d.us[i + 1] - d.wu[i + 1] / 2 && v > d.vs[j] + d.wv[j] / 2 && v < d.vs[j + 1] - d.wv[j + 1] / 2) { gi.walk = true; gi.h = d.elev + (d.style === 'military' ? 0.02 : CURB); }
    return gi;
  }
  return null;
}

/**
 * Rooms inside a mountain, where the ground overhead doesn't count. Each has its limits {x0, z0, x1, z1, y0, y1} and
 * floor(x, z, y, slack): how high its floor is there, or null where there is rock. slack: how far into the walls it still answers.
 */
export const hollows = [];
/** Floor of the room inside a mountain a point is in; null if it isn't in one. */
export function deep(x, z, y, slack = 0) { for (const q of hollows) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y > q.y0 && y < q.y1) { const h = q.floor(x, z, y, slack); if (h !== null) return h; } return null; }

/**
 * Swimming pools: water that stands above the ground it is built on, inside a rim. x, z: its middle, c, s: which way it lies,
 * a, b: half sizes, y: the water, d: how deep, k: how long the slope is that leads out at the +a end.
 */
export const pools = [];
export function poolAt(x, z, y) { for (const q of pools) { if (y > q.y + 1.2 || y < q.y - q.d - 0.7) continue; const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.c + dz * q.s) < q.a && Math.abs(-dx * q.s + dz * q.c) < q.b) return q; } return null; }
const bottom = (q, x, z) => q.y - 0.35 - (q.d - 0.35) * Math.min(1, (q.a - (x - q.x) * q.c - (z - q.z) * q.s) / q.k);

const hit = { h: 0, kind: 'land', box: null, dhx: 0, dhz: 0 };
/** Highest walkable surface at or below y + step. */
// Asked "from the sky" (y left at 1e9) it looks past canopies and the like, so what gets put somewhere stands under them; anything with a real height lands on top.
export function groundAt(x, z, y = 1e9, step = 0.7) {
  const sky = y > 1e8; if (pools.length && !sky) { const q = poolAt(x, z, y); if (q) { hit.h = bottom(q, x, z); hit.kind = 'floor'; hit.box = hit.surf = null; hit.deep = false; return hit; } } const d = sky ? null : deep(x, z, y, 1.6);
  const g = d === null ? gridGround(x, z) : null;
  hit.box = null; hit.surf = null; hit.deep = d !== null;
  if (hit.deep) { hit.h = d; hit.kind = 'floor'; } else if (g) { hit.h = g.h; hit.kind = g.walk ? 'walk' : 'road'; } else { hit.h = tileHeight(x, z); hit.kind = 'land'; }
  const c = cells.get(key(ci(x), ci(z)));
  if (c) {
    for (const s of c.s) {
      const px = x - s.x0, pz = z - s.z0, t = px * s.dx + pz * s.dz; if (t < -0.6 || t > s.l + 0.6 || (sky && s.over)) continue;
      const q = pz * s.dx - px * s.dz; if (q > s.hw || q < -s.hw) continue;
      const h = s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, t / s.l)); if (h <= y + step && h > hit.h) { hit.h = h; hit.kind = s.kind; hit.surf = s; }
    }
    for (const b of c.b) {
      if (b.dead || (sky && b.over) || (b.ta === undefined ? b.y1 : b.y0) > y + step || b.y1 <= hit.h) continue; const dx = x - b.x, dz = z - b.z, u = Math.abs(dx * b.c + dz * b.s), v = Math.abs(-dx * b.s + dz * b.c); if (u > b.a || v > b.b) continue;
      let h = b.y1; if (b.ta !== undefined) { h = b.y0 + (b.y1 - b.y0) * Math.min(1, b.a > b.ta ? (b.a - u) / (b.a - b.ta) : 1, b.b > b.tb ? (b.b - v) / (b.b - b.tb) : 1); if (h > y + step || h <= hit.h) continue; }
      hit.h = h; hit.kind = b.floor || 'roof'; hit.box = b; hit.surf = null;
    }
    for (const q of c.c) { if (q.dead || q.r < 0.7 || (sky && q.over) || q.y1 > y + step || q.y1 <= hit.h) continue; const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz <= q.r * q.r) { hit.h = q.y1; hit.kind = 'roof'; hit.box = q; hit.surf = null; } }
  }
  if (hit.box || hit.surf) hit.deep = false; return hit;
}
/** Underside of the lowest roof, floor or bridge above height y; Infinity in the open. */
export function ceilAt(x, z, y) {
  let m = Infinity; const c = cells.get(key(ci(x), ci(z))); if (!c) return m;
  for (const b of c.b) { if (!b.slab || b.dead || b.y0 < y || b.y0 >= m) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c + dz * b.s) <= b.a && Math.abs(-dx * b.s + dz * b.c) <= b.b) m = b.y0; }
  for (const s of c.s) { if (!s.deck) continue; const px = x - s.x0, pz = z - s.z0, t = px * s.dx + pz * s.dz; if (t < 0 || t > s.l || Math.abs(pz * s.dx - px * s.dz) > s.hw) continue; const h = s.y0 + (s.y1 - s.y0) * t / s.l - (s.th ?? 0.3); if (h >= y && h < m) m = h; }
  return m;
}
/** Ground kind as a tyre or a foot would feel it: road, walk, grass, sand, dirt, rock, roof, water */
export function surfaceKind(x, z, kind) {
  if (kind !== 'land') return kind;
  const i = Math.floor((x + HALF) / CHUNK), j = Math.floor((z + HALF) / CHUNK), t = tiles.get(j * NC + i); if (!t || !t.W) return 'grass';
  const a = Math.min(64, Math.max(0, Math.round((x - t.x0) / TS))), b = Math.min(64, Math.max(0, Math.round((z - t.z0) / TS))), o = (b * TN + a) * 4, W4 = t.W;
  const m = Math.max(W4[o], W4[o + 1], W4[o + 2], W4[o + 3]); if (snowMask(x, z) > 0.5 || (m === W4[o + 1] && t.H && tileHeight(x, z) > 335)) return 'snow'; return m === W4[o] ? 'grass' : m === W4[o + 1] ? 'sand' : m === W4[o + 2] ? 'rock' : 'dirt';
}
export { waterLevel };

// ---------------------------------------------------------------- queries
/** Calls f(box) and g(circle) for colliders near a point. */
export function near(x, z, r, f, g) {
  const i0 = ci(x - r), i1 = ci(x + r), j0 = ci(z - r), j1 = ci(z + r), many = i0 !== i1 || j0 !== j1; const seen = many ? new Set() : null;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = cells.get(key(i, j)); if (!c) continue;
    if (f) for (const b of c.b) { if (b.dead || (seen && seen.has(b))) continue; seen?.add(b); f(b); }
    if (g) for (const q of c.c) { if (q.dead || (seen && seen.has(q))) continue; seen?.add(q); g(q); }
  }
}
const push = { x: 0, z: 0, hit: null };
/** Pushes a vertical capsule out of everything solid. Returns the corrected position. */
export function pushCircle(x, z, r, y0, y1, step = 0.45) {
  push.hit = null;
  for (let it = 0; it < 3; it++) {
    let moved = false;
    near(x, z, r + 0.1, (b) => {
      if (b.y1 <= y0 + step || b.y0 >= y1 || (b.slab && b.y0 > y0 + (y1 - y0) * 0.55)) return;
      const [A, B] = sizeAt(b, y0 + step), dx = x - b.x, dz = z - b.z, u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c, cu = Math.max(-A, Math.min(A, u)), cv = Math.max(-B, Math.min(B, v));
      let nu = u - cu, nv = v - cv, d2 = nu * nu + nv * nv; if (d2 >= r * r) return; let pen;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); nu /= d; nv /= d; pen = r - d; } else { const pu = A - Math.abs(u), pv = B - Math.abs(v); if (pu < pv) { nu = u < 0 ? -1 : 1; nv = 0; pen = pu + r; } else { nu = 0; nv = v < 0 ? -1 : 1; pen = pv + r; } }
      x += (nu * b.c - nv * b.s) * pen; z += (nu * b.s + nv * b.c) * pen; push.hit = b; moved = true;
    }, (q) => {
      if (q.y1 <= y0 + step || q.y0 >= y1) return;
      const dx = x - q.x, dz = z - q.z, R = r + q.r, d2 = dx * dx + dz * dz; if (d2 >= R * R) return; const d = Math.sqrt(d2) || 1e-4, p = R - d; x += dx / d * p; z += dz / d * p; push.hit = q; moved = true;
    });
    if (!moved) break;
  }
  push.x = x; push.z = z; return push;
}

const WN = [0, 1, 0];
/** Ray against a wedge in its own frame. Returns the entry distance or -1, normal in WN. */
function wedgeRay(b, u, y, v, du, dy, dv, best, e = 0) {
  const h = b.y1 - b.y0, ku = (b.a - b.ta) / h, kv = (b.b - b.tb) / h; let t0 = 0, t1 = best, on = false;
  for (let i = 0; i < 6; i++) {
    const nu = i === 0 ? 1 : i === 1 ? -1 : 0, nv = i === 2 ? 1 : i === 3 ? -1 : 0, nY = i < 2 ? ku : i < 4 ? kv : i === 4 ? 1 : -1, D = (i < 2 ? b.a + ku * b.y0 : i < 4 ? b.b + kv * b.y0 : i === 4 ? b.y1 : -b.y0) + (e ? e * Math.hypot(nu, nY, nv) : 0);
    const den = nu * du + nY * dy + nv * dv, dist = D - (nu * u + nY * y + nv * v); if (Math.abs(den) < 1e-9) { if (dist < 0) return -1; continue; }
    const t = dist / den; if (den < 0) { if (t > t0) { t0 = t; on = true; const l = Math.hypot(nu, nY, nv); WN[0] = nu / l; WN[1] = nY / l; WN[2] = nv / l; } } else if (t < t1) t1 = t; if (t0 > t1) return -1;
  }
  return on && t0 < best ? t0 : -1;
}

export const ray = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, kind: '', col: null };
/** Ray against the world. Direction must be unit length. Returns the shared `ray` record or null. */
export function raycast(ox, oy, oz, dx, dy, dz, max, skipSmall = false) {
  let best = max, col = null, nx = 0, ny = 1, nz = 0, kind = '';
  // walk the hash cells along the ray
  const hx = Math.abs(dx) < 1e-9 ? 1e-9 : dx, hz = Math.abs(dz) < 1e-9 ? 1e-9 : dz;
  let i = ci(ox), j = ci(oz); const si = hx > 0 ? 1 : -1, sj = hz > 0 ? 1 : -1;
  let ti = ((i + (si > 0 ? 1 : 0)) * CELL - O - ox) / hx, tj = ((j + (sj > 0 ? 1 : 0)) * CELL - O - oz) / hz; const dti = CELL / Math.abs(hx), dtj = CELL / Math.abs(hz); let tc = 0;
  for (let n = 0; n < 400 && tc < best; n++) {
    const c = cells.get(key(i, j));
    if (c) {
      for (const b of c.b) {
        if (b.dead || (skipSmall && b.kind === 'glass')) continue; const px = ox - b.x, pz = oz - b.z, lu = px * b.c + pz * b.s, lv = -px * b.s + pz * b.c, du = dx * b.c + dz * b.s, dv = -dx * b.s + dz * b.c;
        if (b.ta !== undefined) { const t = wedgeRay(b, lu, oy, lv, du, dy, dv, best); if (t < 0) continue; best = t; col = b; kind = b.kind || 'wall'; nx = WN[0] * b.c - WN[2] * b.s; ny = WN[1]; nz = WN[0] * b.s + WN[2] * b.c; continue; }
        let t0 = 0, t1 = best, ax = 0, sg = 0;
        if (Math.abs(du) < 1e-9) { if (Math.abs(lu) > b.a) continue; } else { let a = (-b.a - lu) / du, e = (b.a - lu) / du, s = -1; if (a > e) { const q = a; a = e; e = q; s = 1; } if (a > t0) { t0 = a; ax = 1; sg = s; } if (e < t1) t1 = e; if (t0 > t1) continue; }
        if (Math.abs(dv) < 1e-9) { if (Math.abs(lv) > b.b) continue; } else { let a = (-b.b - lv) / dv, e = (b.b - lv) / dv, s = -1; if (a > e) { const q = a; a = e; e = q; s = 1; } if (a > t0) { t0 = a; ax = 2; sg = s; } if (e < t1) t1 = e; if (t0 > t1) continue; }
        if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) continue; } else { let a = (b.y0 - oy) / dy, e = (b.y1 - oy) / dy, s = -1; if (a > e) { const q = a; a = e; e = q; s = 1; } if (a > t0) { t0 = a; ax = 3; sg = s; } if (e < t1) t1 = e; if (t0 > t1) continue; }
        if (!ax || t0 >= best) continue; best = t0; col = b; kind = b.kind || 'wall'; if (ax === 1) { nx = b.c * sg; ny = 0; nz = b.s * sg; } else if (ax === 2) { nx = -b.s * sg; ny = 0; nz = b.c * sg; } else { nx = 0; ny = sg; nz = 0; }
      }
      for (const q of c.c) {
        if (q.dead || (skipSmall && q.r < 0.5)) continue; const px = ox - q.x, pz = oz - q.z, a = dx * dx + dz * dz; if (a < 1e-9) continue; const b = px * dx + pz * dz, e = px * px + pz * pz - q.r * q.r; if (e < 0) continue; const D = b * b - a * e; if (D < 0) continue;
        const t = (-b - Math.sqrt(D)) / a; if (t < 0 || t >= best) continue; const y = oy + dy * t; if (y < q.y0 || y > q.y1) continue; best = t; col = q; kind = q.kind || 'pole'; nx = (px + dx * t) / q.r; ny = 0; nz = (pz + dz * t) / q.r;
      }
      for (const s of c.s) { // bridge decks from above or below
        if (!s.deck) continue; const grade = (s.y1 - s.y0) / s.l, px = ox - s.x0, pz = oz - s.z0, along = px * s.dx + pz * s.dz, da = dx * s.dx + dz * s.dz, den = dy - grade * da; if (Math.abs(den) < 1e-6) continue; const t = (s.y0 + grade * along - oy) / den; if (t < 0 || t >= best) continue;
        const x = px + dx * t, z = pz + dz * t, u = x * s.dx + z * s.dz, v = z * s.dx - x * s.dz; if (u < 0 || u > s.l || Math.abs(v) > s.hw) continue; best = t; col = null; kind = 'road'; nx = 0; ny = dy < 0 ? 1 : -1; nz = 0;
      }
    }
    if (ti < tj) { tc = ti; ti += dti; i += si; } else { tc = tj; tj += dtj; j += sj; }
  }
  // terrain
  const top = 800; let t = 0, prev = 0;
  if (!(oy > top && dy >= 0)) {
    let g = floorH(ox, oz, oy); if (oy > g) {
      while (t < best) { const y = oy + dy * t - g; const st = inside ? 1 : Math.max(1.2, Math.min(24, y * 0.35)); prev = t; t = Math.min(best, t + st); g = floorH(ox + dx * t, oz + dz * t, oy + dy * t); if (oy + dy * t <= g) { let a = prev, b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (oy + dy * m <= floorH(ox + dx * m, oz + dz * m, oy + dy * m)) b = m; else a = m; } best = b; col = null; kind = 'ground'; const x = ox + dx * b, z = oz + dz * b, e = 0.6; if (deep(ox + dx * a, oz + dz * a, oy + dy * a) !== null) { const f = deep(x, z, oy + dy * b, 0.3), flat = f !== null && Math.abs(oy + dy * b - f) < 0.2; nx = flat ? 0 : -dx; ny = flat ? 1 : -dy; nz = flat ? 0 : -dz; break; } const hx1 = floorH(x + e, z) - floorH(x - e, z), hz1 = floorH(x, z + e) - floorH(x, z - e); nx = -hx1; ny = 2 * e; nz = -hz1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; break; } if (dy >= 0 && oy + dy * t > top) break; }
    }
  }
  if (!kind) return null;
  ray.t = best; ray.x = ox + dx * best; ray.y = oy + dy * best; ray.z = oz + dz * best; ray.nx = nx; ray.ny = ny; ray.nz = nz; ray.kind = kind; ray.col = col; return ray;
}

// ---------------------------------------------------------------- the camera
let stamp = 0;
/** Boxes around vehicles near the camera, filled in by it every frame. soft: a moving one, it doesn't push the camera about. */
export const hulls = [];
/** How far outside a box a point is, along the box's own axes. Zero or less: inside. */
function outside(b, u, y, v) { let A = b.a, B = b.b, m = 0; if (b.ta !== undefined) { const h = b.y1 - b.y0, t = (y - b.y0) / h; A += (b.ta - b.a) * t; B += (b.tb - b.b) * t; m = Math.max((Math.abs(u) - A) / Math.hypot(1, (b.a - b.ta) / h), (Math.abs(v) - B) / Math.hypot(1, (b.b - b.tb) / h)); } else m = Math.max(Math.abs(u) - A, Math.abs(v) - B); return Math.max(m, b.y0 - y, y - b.y1); }
/**
 * How far a ball can travel from a point before it touches anything one can't see through. Unlike a ray it has a width, so what looks out from its middle keeps off the walls beside it too.
 * Things that are closer than r to begin with only stop it from getting closer still. Thin poles don't count. glass: mind window panes as well.
 */
export function sweep(ox, oy, oz, dx, dy, dz, max, r, glass = false) {
  let best = max; const ex = ox + dx * max, ez = oz + dz * max, i0 = ci(Math.min(ox, ex) - r), i1 = ci(Math.max(ox, ex) + r), j0 = ci(Math.min(oz, ez) - r), j1 = ci(Math.max(oz, ez) + r); stamp++;
  const box = (b) => {
    if (b.dead || b.sheer || b.q === stamp || (!glass && b.kind === 'glass')) return; b.q = stamp; const px = ox - b.x, pz = oz - b.z, lu = px * b.c + pz * b.s, lv = -px * b.s + pz * b.c, gap = outside(b, lu, oy, lv); if (gap <= 0 || gap > best + r) return;
    const e = Math.max(0, Math.min(r, gap - 0.004)), du = dx * b.c + dz * b.s, dv = -dx * b.s + dz * b.c; if (b.ta !== undefined) { const t = wedgeRay(b, lu, oy, lv, du, dy, dv, best, e); if (t >= 0) best = t; return; }
    let t0 = -1, t1 = best; for (let k = 0; k < 3; k++) { const o = k === 0 ? lu : k === 1 ? lv : oy - (b.y0 + b.y1) / 2, d = k === 0 ? du : k === 1 ? dv : dy, h = (k === 0 ? b.a : k === 1 ? b.b : (b.y1 - b.y0) / 2) + e; if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) return; continue; } const a = (-h - o) / d, c = (h - o) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 > t1) return; }
    if (t0 >= 0 && t0 < best) best = t0;
  };
  for (const b of hulls) if (!b.soft) box(b);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = cells.get(key(i, j)); if (!c) continue; for (const b of c.b) box(b); for (const b of c.v) box(b);
    for (const q of c.c) { // tanks, columns, tree trunks: a circle with a bottom and a top
      if (q.dead || q.q === stamp || q.r < 0.34) continue; q.q = stamp; const px = ox - q.x, pz = oz - q.z, L = Math.hypot(px, pz), gap = Math.max(L - q.r, q.y0 - oy, oy - q.y1); if (gap <= 0 || gap > best + r) continue; const e = Math.max(0, Math.min(r, gap - 0.004)), S = q.r + e; let t0 = -1, t1 = best;
      const a = dx * dx + dz * dz; if (a < 1e-9) { if (L > S) continue; } else { const B = px * dx + pz * dz, D = B * B - a * (L * L - S * S); if (D < 0) continue; const w = Math.sqrt(D); t0 = Math.max(t0, (-B - w) / a); t1 = Math.min(t1, (-B + w) / a); }
      if (Math.abs(dy) < 1e-9) { if (oy < q.y0 - e || oy > q.y1 + e) continue; } else { const m = (q.y0 - e - oy) / dy, n = (q.y1 + e - oy) / dy; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n)); } if (t0 <= t1 && t0 >= 0 && t0 < best) best = t0;
    }
    for (const s of c.s) { // bridges, ramps and slanted roofs, from above or below
      if (!s.deck || s.q === stamp) continue; s.q = stamp; const grade = (s.y1 - s.y0) / s.l, px = ox - s.x0, pz = oz - s.z0, along = px * s.dx + pz * s.dz, h = oy - s.y0 - grade * along, th = s.th ?? 0.3, up = h > 0, gap = up ? h : -h - th; if (gap <= 0) continue; const den = dy - grade * (dx * s.dx + dz * s.dz); if (up ? den > -1e-6 : den < 1e-6) continue;
      const e = Math.max(0, Math.min(r, gap - 0.004)), t = up ? (e - h) / den : (-th - e - h) / den; if (t < 0 || t >= best) continue; const x = px + dx * t, z = pz + dz * t, u = x * s.dx + z * s.dz, v = z * s.dx - x * s.dz; if (u < -e || u > s.l + e || Math.abs(v) > s.hw + e) continue; best = t;
    }
  }
  const g0 = oy - floorH(ox, oz, oy); if (g0 > 0) { const e = Math.min(r, g0 - 0.01); let t = 0, c = g0; while (t < best) { const p = t; t = Math.min(best, t + Math.max(0.3, Math.min(inside ? 0.8 : 3, c * 0.5))); c = oy + dy * t - floorH(ox + dx * t, oz + dz * t, oy + dy * t); if (c < e) { let a = p, b = t; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (oy + dy * m - floorH(ox + dx * m, oz + dz * m, oy + dy * m) < e) b = m; else a = m; } best = a; break; } } }
  return best;
}
/** Distance from a point to the nearest thing one can't see through, up to R. */
export function gapAt(x, y, z, R) {
  let m = R; stamp++; const box = (b) => { if (b.dead || b.q === stamp || b.kind === 'glass' || b.y0 - y >= m || y - b.y1 >= m) return; b.q = stamp; const dx = x - b.x, dz = z - b.z, [A, B] = sizeAt(b, y), u = Math.max(0, Math.abs(dx * b.c + dz * b.s) - A), v = Math.max(0, Math.abs(-dx * b.s + dz * b.c) - B), w = Math.max(0, b.y0 - y, y - b.y1); m = Math.min(m, Math.sqrt(u * u + v * v + w * w)); };
  for (const b of hulls) box(b);
  for (let j = ci(z - R); j <= ci(z + R); j++) for (let i = ci(x - R); i <= ci(x + R); i++) {
    const c = cells.get(key(i, j)); if (!c) continue; for (const b of c.b) box(b); for (const b of c.v) box(b);
    for (const q of c.c) { if (q.dead || q.q === stamp) continue; q.q = stamp; const h = Math.max(0, Math.hypot(x - q.x, z - q.z) - q.r), w = Math.max(0, q.y0 - y, y - q.y1); m = Math.min(m, Math.hypot(h, w)); }
    for (const s of c.s) { if (!s.deck) continue; const px = x - s.x0, pz = z - s.z0, u = px * s.dx + pz * s.dz; if (u < -R || u > s.l + R || Math.abs(pz * s.dx - px * s.dz) > s.hw + R) continue; const g = (s.y1 - s.y0) / s.l, h = (y - s.y0 - g * u) / Math.hypot(1, g); m = Math.min(m, h >= 0 ? h : Math.max(0, -h - (s.th ?? 0.3))); }
  }
  return Math.max(0, Math.min(m, Math.abs(y - floorH(x, z, y))));
}
let inside = false;
/** Height of the bare ground. With a y: of the floor below that point if it is in a room inside a mountain. */
export function floorH(x, z, y) { const d = y === undefined ? null : deep(x, z, y); inside = d !== null; if (inside) return d; const g = gridGround(x, z); return g ? g.h : tileHeight(x, z); }
export const tileLoaded = (x, z) => tiles.has(Math.floor((z + HALF) / CHUNK) * NC + Math.floor((x + HALF) / CHUNK));
