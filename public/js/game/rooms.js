// Where things are inside a building, and how to walk around in there.
import { pushCircle } from '../world/collide.js';

const S = 0.36, FRONT = 3;
/** A world point in the room's own directions: x to the right, z towards the street. */
export const lx = (r, x, z) => (x - r.x) * r.c + (z - r.z) * r.s;
export const lz = (r, x, z) => -(x - r.x) * r.s + (z - r.z) * r.c;
export const wx = (r, u, v) => r.x + u * r.c - v * r.s;
export const wz = (r, u, v) => r.z + u * r.s + v * r.c;
export function inside(r, p, m = 0) { if (p.y < r.y - 0.9 || p.y > r.y + r.h) return false; const u = lx(r, p.x, p.z), v = lz(r, p.x, p.z); return Math.abs(u) < r.a + m && v > r.zb - m && v < r.b + m; }
/** The floor plan with a strip of pavement in front, seen from above, ignoring height. */
const plan = (r, x, z, front = FRONT - 0.3) => { const u = lx(r, x, z), v = lz(r, x, z); return Math.abs(u) < r.a + 0.1 && v > r.zb - 0.1 && v < r.b + front; };

/** Which spots of the floor a person can stand on. */
function grid(r) {
  if (r.nav) return r.nav; const x0 = -r.a - 0.2, z0 = r.zb - 0.2, w = Math.ceil((2 * r.a + 0.4) / S), h = Math.ceil((r.b - r.zb + FRONT + 0.2) / S), ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = x0 + (i + 0.5) * S, v = z0 + (j + 0.5) * S; ok[j * w + i] = pushCircle(wx(r, u, v), wz(r, u, v), 0.29, r.y + 0.12, r.y + 1.7, 0.36).hit ? 0 : 1; }
  return (r.nav = { x0, z0, w, h, ok, from: new Int32Array(w * h), q: new Int32Array(w * h) });
}
/** The free cell closest to a point. */
function cell(n, u, v) {
  const i = Math.max(0, Math.min(n.w - 1, Math.floor((u - n.x0) / S))), j = Math.max(0, Math.min(n.h - 1, Math.floor((v - n.z0) / S))); if (n.ok[j * n.w + i]) return j * n.w + i; let best = -1, bd = 1e9;
  for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= n.w || q >= n.h || !n.ok[q * n.w + p]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = q * n.w + p; } } return best;
}
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Waypoints between two spots of the same room, or null when there is no way through. */
export function path(r, ax, az, bx, bz) {
  const n = grid(r), A = cell(n, lx(r, ax, az), lz(r, ax, az)), B = cell(n, lx(r, bx, bz), lz(r, bx, bz)); if (A < 0 || B < 0) return null; const { w, h, ok, from, q } = n; from.fill(-1); let head = 0, tail = 0; q[tail++] = B; from[B] = B;
  while (head < tail) { const c = q[head++]; if (c === A) break; const i = c % w, j = (c - i) / w; for (const [a, b] of N8) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= w || y >= h) continue; const k = y * w + x; if (!ok[k] || from[k] >= 0 || (a && b && (!ok[j * w + x] || !ok[y * w + i]))) continue; from[k] = c; q[tail++] = k; } } if (from[A] < 0) return null;
  const C = [A]; for (let c = A; c !== B;) { c = from[c]; C.push(c); } const free = (p, k) => { const x0 = p % w, y0 = (p - x0) / w, x1 = k % w, y1 = (k - x1) / w, m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2.5)); for (let t = 0; t <= m; t++) { const f = t / m; if (!ok[Math.round(y0 + (y1 - y0) * f) * w + Math.round(x0 + (x1 - x0) * f)]) return false; } return true; };
  const P = []; for (let i = 0; i < C.length - 1;) { let j = C.length - 1; while (j > i + 1 && !free(C[i], C[j])) j--; i = j; const x = C[j] % w, y = (C[j] - x) / w, u = n.x0 + (x + 0.5) * S, v = n.z0 + (y + 0.5) * S; P.push([wx(r, u, v), wz(r, u, v)]); } if (!P.length) P.push([bx, bz]); return P;
}
/** The door a person would take, from the inside or the outside. */
export function door(r, x, z) { let b = r.doors[0], bd = 1e9; for (const d of r.doors) { const q = Math.hypot(d.x - x, d.z - z) + (d.k === 'b' ? 2 : 0); if (q < bd) { bd = q; b = d; } } return b; }

/** The next point to walk to on the way from a person to (x, z), when a building with rooms is involved. */
export function via(rooms, a, x, z) {
  const px = a.p.x, pz = a.p.z; let ra = null, rb = null; for (const r of rooms) { if (r.d > 130) continue; if (!ra && plan(r, px, pz) && a.p.y > r.y - 1.2 && a.p.y < r.y + r.h) ra = r; if (!rb && plan(r, x, z)) rb = r; } if (!ra && !rb) { a.nav = null; return null; }
  if (ra) { const v = lz(ra, px, pz); if (ra !== rb) { if (v > ra.b + 1.3) ra = null; else { const d = door(ra, px, pz); x = wx(ra, lx(ra, d.x, d.z), ra.b + 2.2); z = wz(ra, lx(ra, d.x, d.z), ra.b + 2.2); } } else if (v > ra.b + 0.6 && lz(ra, x, z) > ra.b + 0.6) return null; }
  if (ra) return follow(a, ra, x, z); if (!rb) return null;
  // round the outside of the building first, then in through the door
  const u = lx(rb, px, pz), v = lz(rb, px, pz), s = u < 0 ? -1 : 1, A = rb.a + 1.3; if (v < rb.b + 0.4 && Math.hypot(px - rb.x, pz - rb.z) < 45) { if (Math.abs(u) < A - 0.4 && v < rb.zb) return [wx(rb, s * A, v), wz(rb, s * A, v)]; return [wx(rb, s * Math.max(A, Math.abs(u)), rb.b + 1.8), wz(rb, s * Math.max(A, Math.abs(u)), rb.b + 1.8)]; } const d = door(rb, x, z); return [wx(rb, lx(rb, d.x, d.z), rb.b + 2.0), wz(rb, lx(rb, d.x, d.z), rb.b + 2.0)];
}
function follow(a, r, x, z) {
  let n = a.nav; const t = a.g.time; if (!n || n.r !== r || n.v !== r.nav || Math.hypot(n.x - x, n.z - z) > 0.7 || t > n.t) { n = a.nav = { r, x, z, t: t + 1.6 + (a.p.x * 7 % 1 + 1) % 1, P: path(r, a.p.x, a.p.z, x, z), i: 0 }; n.v = r.nav; }
  const P = n.P; if (!P) return null; while (n.i < P.length - 1 && Math.hypot(P[n.i][0] - a.p.x, P[n.i][1] - a.p.z) < 0.5) n.i++; if (n.i === P.length - 1 && Math.hypot(P[n.i][0] - a.p.x, P[n.i][1] - a.p.z) < 0.6) return Math.hypot(x - a.p.x, z - a.p.z) < 1 ? null : P[n.i]; return P[n.i];
}
