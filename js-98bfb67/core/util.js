// Small maths, random and noise helpers shared by every system.
// Everything the world generator depends on is pure integer hashing plus
// + - * / sqrt, so each player's browser builds exactly the same island.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp01((v - a) / (b - a));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const sign = (v) => (v < 0 ? -1 : 1);
export const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
export const angleDiff = (from, to) => wrapAngle(to - from);
export function moveTo(v, target, step) { return v < target ? Math.min(v + step, target) : Math.max(v - step, target); }

// ---------------------------------------------------------------- random
export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const rand2 = (x, y, seed) => hash2(x, y, seed) / 4294967296;
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export class RNG {
  constructor(seed = 1) { this.s = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return (this.next() * n) | 0; }
  pick(arr) { return arr[(this.next() * arr.length) | 0]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  weighted(pairs) { // [[value, weight], ...]
    let sum = 0; for (const p of pairs) sum += p[1];
    let r = this.next() * sum;
    for (const p of pairs) { r -= p[1]; if (r <= 0) return p[0]; }
    return pairs[pairs.length - 1][0];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
}

// ---------------------------------------------------------------- noise
const GX = [1, -1, 1, -1, 1.4142, -1.4142, 0, 0];
const GY = [1, 1, -1, -1, 0, 0, 1.4142, -1.4142];
/** Gradient noise, roughly -1..1 */
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hash2(xi, yi, seed) & 7, b = hash2(xi + 1, yi, seed) & 7;
  const c = hash2(xi, yi + 1, seed) & 7, d = hash2(xi + 1, yi + 1, seed) & 7;
  const n00 = GX[a] * xf + GY[a] * yf;
  const n10 = GX[b] * (xf - 1) + GY[b] * yf;
  const n01 = GX[c] * xf + GY[c] * (yf - 1);
  const n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
  const p = n00 + (n10 - n00) * u, q = n01 + (n11 - n01) * u;
  return (p + (q - p) * v) * 1.05;
}
export function fbm(x, y, oct, seed = 0, gain = 0.5, lac = 2.03) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i * 17); n += a; a *= gain; x *= lac; y *= lac; }
  return s / n;
}
/** Ridged noise 0..1, sharp crests near 1 */
export function ridged(x, y, oct, seed = 0) {
  let a = 1, s = 0, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(noise2(x, y, seed + i * 31)) * 1.35;
    r = r < 0 ? 0 : r * r;
    s += a * r * w; n += a; w = clamp01(r * 1.6); a *= 0.5; x *= 2.07; y *= 2.07;
  }
  return s / n;
}

// ---------------------------------------------------------------- geometry
/** Nearest point on segment; returns squared distance and writes t into out[0] */
export function segDist2(px, pz, ax, az, bx, bz, out) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  if (out) out[0] = t;
  const ex = ax + dx * t - px, ez = az + dz * t - pz;
  return ex * ex + ez * ez;
}
export function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

/** Minimal event bus */
export class Bus {
  constructor() { this.m = new Map(); }
  on(k, f) { (this.m.get(k) || this.m.set(k, []).get(k)).push(f); return () => this.off(k, f); }
  off(k, f) { const a = this.m.get(k); if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } }
  emit(k, ...a) { const l = this.m.get(k); if (l) for (const f of l.slice()) f(...a); }
}

export const fmtMoney = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const fmtTime = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); const r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
