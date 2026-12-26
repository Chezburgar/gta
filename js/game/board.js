// Getting in and out: where someone can stand next to a machine.
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { groundAt, pushCircle, raycast } from '../world/collide.js';
import { waterY, basis, UP } from './phys.js';

const A = new THREE.Vector3(), CELL = 0.2, LOW = 0.35, HIGH = 1.6, R = 0.3;

// ---------------------------------------------------------------- aircraft
// Cars are boxes to someone on foot. An aircraft is not: a box round the wings would keep people metres away from the
// fuselage, so it gets a map of what stands in the way at body height.
function edt(f, n, out, v, z) { let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; out[q] = (q - p) * (q - p) + f[p]; } }
/** Squared distance of every cell to the nearest one marked with 0. */
function spread(F, nx, nz) { const n = Math.max(nx, nz), f = new Float64Array(n), o = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < nx; i++) { for (let j = 0; j < nz; j++) f[j] = F[j * nx + i]; edt(f, nz, o, v, z); for (let j = 0; j < nz; j++) F[j * nx + i] = o[j]; } for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) f[i] = F[j * nx + i]; edt(f, nx, o, v, z); for (let i = 0; i < nx; i++) F[j * nx + i] = o[i]; } return F; }
/** Map of an aircraft at body height: metres to the airframe, negative inside it. Made when someone first walks up to one. */
export function frameOf(M) {
  if (M.frame) return M.frame; const P = M.geo.attributes.position.array, I = M.geo.index.array, L = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  const cut = (Q, y, s) => { const o = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], u = (a[1] - y) * s, w = (b[1] - y) * s; if (u >= 0) o.push(a); if (u * w < 0) { const t = u / (u - w); o.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); } } return o; };
  for (let i = 0; i < I.length; i += 3) { let Q = [0, 1, 2].map((k) => { const v = I[i + k] * 3; return [P[v], P[v + 1], P[v + 2]]; }); const lo = Math.min(Q[0][1], Q[1][1], Q[2][1]), hi = Math.max(Q[0][1], Q[1][1], Q[2][1]); if (hi < LOW || lo > HIGH) continue; if (lo < LOW) Q = cut(Q, LOW, 1); if (hi > HIGH) Q = cut(Q, HIGH, -1); if (Q.length < 2) continue; L.push(Q); for (const q of Q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); } }
  if (!L.length) return (M.frame = { nx: 0, nz: 0, spot: {} }); x0 -= 1.6; z0 -= 1.6; const nx = Math.ceil((x1 - x0 + 1.6) / CELL) + 1, nz = Math.ceil((z1 - z0 + 1.6) / CELL) + 1, on = new Uint8Array(nx * nz), mark = (x, z) => { on[clamp(Math.round((z - z0) / CELL), 0, nz - 1) * nx + clamp(Math.round((x - x0) / CELL), 0, nx - 1)] = 1; };
  for (const Q of L) { // outline first, then what lies between
    for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / (CELL * 0.6)) || 1; for (let k = 0; k <= n; k++) mark(a[0] + (b[0] - a[0]) * k / n, a[2] + (b[2] - a[2]) * k / n); }
    const c = Q[0]; for (let i = 1; i < Q.length - 1; i++) { const a = Q[i], b = Q[i + 1], ax = a[0] - c[0], az = a[2] - c[2], bx = b[0] - c[0], bz = b[2] - c[2], n = Math.ceil(Math.max(Math.hypot(ax, az), Math.hypot(bx, bz)) / (CELL * 0.7)) || 1; for (let u = 1; u < n; u++) for (let w = 1; w < n - u; w++) mark(c[0] + (ax * u + bx * w) / n, c[2] + (az * u + bz * w) / n); }
  }
  const out = new Uint8Array(nx * nz), st = [0]; out[0] = 1; while (st.length) { const k = st.pop(), i = k % nx, j = (k / nx) | 0; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const q = b * nx + a; if (!out[q] && !on[q]) { out[q] = 1; st.push(q); } } } // hollow bodies are solid
  const a = new Float64Array(nx * nz), b = new Float64Array(nx * nz), D = new Float32Array(nx * nz); for (let i = 0; i < a.length; i++) { a[i] = out[i] ? 1e12 : 0; b[i] = out[i] ? 0 : 1e12; } spread(a, nx, nz); spread(b, nx, nz); for (let i = 0; i < D.length; i++) D[i] = (out[i] ? Math.sqrt(a[i]) - 0.5 : 0.5 - Math.sqrt(b[i])) * CELL; return (M.frame = { nx, nz, x0, z0, D, spot: {} });
}
/** Metres from a point in the model's frame to the airframe. */
export function toFrame(F, x, z) { if (!F.nx) return 99; const u = (x - F.x0) / CELL, w = (z - F.z0) / CELL, i = Math.floor(u), j = Math.floor(w); if (i < 0 || j < 0 || i >= F.nx - 1 || j >= F.nz - 1) return 99; const a = u - i, b = w - j, D = F.D, k = j * F.nx + i; return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + F.nx] * (1 - a) + D[k + F.nx + 1] * a) * b; }
const WAY = [0, 0];
/** Direction away from the airframe. Shared result. */
export function offFrame(F, x, z) { const e = 0.15, a = toFrame(F, x + e, z) - toFrame(F, x - e, z), b = toFrame(F, x, z + e) - toFrame(F, x, z - e), l = Math.hypot(a, b); if (l > 1e-4 && l < 20) { WAY[0] = a / l; WAY[1] = b / l; } else { WAY[0] = x < 0 ? -1 : 1; WAY[1] = 0; } return WAY; }
/** Free ground nearest to an aircraft's door, on the side asked for. */
export function byDoor(M, side) { const F = frameOf(M), k = side > 0 ? 'l' : 'r'; if (F.spot[k]) return F.spot[k]; const X = M.doorX || 1.4, Z = M.doorZ ?? M.seats[0][2]; let best = null, bc = 1e9; for (let dx = 0; dx <= 4; dx += 0.2) for (let dz = -4; dz <= 4; dz += 0.2) { const c = dx + Math.abs(dz) * 0.8 + (dz > 0 ? 0.01 : 0); if (c < bc && toFrame(F, side * (X + dx), Z + dz) > R + 0.08) { bc = c; best = [side * (X + dx), Z + dz]; } } return (F.spot[k] = best || [side * X, Z]); }

// ---------------------------------------------------------------- the way out
export const flies = (v) => v.type === 'plane' || v.type === 'heli';
/** Is this place taken by a vehicle? r: elbow room. */
export function taken(q, x, z, y, r) { const B = q.body, lo = q.p.y - B.cg; if (y > lo + B.H * 0.9 || y + 1.7 < lo + 0.2) return false; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), dx = x - q.p.x, dz = z - q.p.z, a = dx * s + dz * c + B.cz, b = dx * c - dz * s; if (flies(q)) return toFrame(frameOf(q.M), b, a) < r; return Math.max(0, Math.abs(a) - B.L / 2) ** 2 + Math.max(0, Math.abs(b) - B.W / 2) ** 2 < r * r; }
/**
 * A free place on foot for whoever leaves this seat: by their own door, else a step along, the other side, the back or
 * the front. Never through a wall, inside something, or down a drop. x, y, z in the world; lx, lz in the model's frame.
 */
export function wayOut(g, v, seat) {
  v.pose(); const M = v.M, B = v.body, S = M.seats[seat] || [0.5, 0.5, 0], yaw = v.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw), fly = flies(v), boat = v.type === 'boat', lo = v.p.y - B.cg, t = g.time; basis(v.q); const flip = UP[1] < -0.2 ? -1 : 1, side = (v.type === 'bike' ? 1 : M.exit || (S[0] >= -0.01 ? 1 : -1)) * flip, X = fly ? M.doorX || 1.4 : (Math.abs(UP[1]) < 0.5 ? Math.max(B.W, B.H) : B.W) / 2 + (v.type === 'bike' ? 0.4 : 0.5), Z = M.outZ?.[seat] ?? (seat < 2 && M.doorZ !== undefined ? M.doorZ : S[2]);
  const at = (x, z) => [v.p.x + x * cs + (z - B.cz) * sn, v.p.z - x * sn + (z - B.cz) * cs], res = (lx, lz, x, y, z, fall) => ({ lx, lz, x, y, z, side: Math.sign(lx) || side, fall }), eye = v.at(S[0], S[1] + 0.55, S[2], new THREE.Vector3());
  const seen = (x, y, z) => { A.set(x - eye.x, y - eye.y, z - eye.z); const l = A.length() || 1; A.divideScalar(l); return !raycast(eye.x, eye.y, eye.z, A.x, A.y, A.z, l, true); };
  const under = groundAt(v.p.x, v.p.z, v.p.y, 0.2).h, sea = waterY(v.p.x, v.p.z, t); if (lo - Math.max(under, sea) > 3.5) { for (const s of [side, -side]) { const d = fly ? byDoor(M, s) : [s * X, Z], [x, z] = at(d[0], d[1]); if (seen(x, lo + 1, z)) return res(d[0], d[1], x, lo + 0.1, z, true); } return res(side * X, Z, v.p.x, lo + 0.1, v.p.z, true); }
  /** up: how much higher than the wheels it may be; dry: solid ground only; loose: a tight squeeze will do. */
  const test = (lx, lz, up, dry, loose) => { const [x, z] = at(lx, lz), wl = waterY(x, z, t); let y = groundAt(x, z, lo + up, 0).h; if (y > lo + up + 0.1) return null; const deep = wl - y > 1.3; if (deep && dry) return null; if (deep) y = Math.max(y, Math.min(wl - 1.25, lo + 0.3)); const drop = lo - y; if (drop > 2.4 && !loose && !deep) return null; const c = pushCircle(x, z, R, y + 0.1, y + 1.7, 0.4), cx = c.x, cz = c.z; if (Math.hypot(cx - x, cz - z) > (loose ? 0.8 : 0.28) || !seen(cx, y + 1.05, cz)) return null; if (taken(v, cx, cz, y, 0.22)) return null; if (!loose) for (const q of g.vehNear(cx, cz, 1.5)) if (q !== v && taken(q, cx, cz, y, 0.26)) return null; const fall = !deep && drop > 0.95; return res(lx, lz, cx, fall ? lo : y, cz, fall); };
  const L = []; if (fly) { const F = frameOf(M); for (const s of [side, -side]) { const d = byDoor(M, s); L.push([d[0], d[1], s === side ? 0 : 3]); for (let dx = 0; dx <= 3; dx += 0.5) for (let dz = -3; dz <= 3; dz += 0.75) if (toFrame(F, s * (X + dx), Z + dz) > 0.38) L.push([s * (X + dx), Z + dz, 0.4 + dx + Math.abs(dz) * 0.8 + (s === side ? 0 : 3)]); } }
  else { for (const s of [side, -side]) { for (const dz of [0, -0.45, 0.45, -0.9, 0.9, -1.5, 1.5]) if (Math.abs(Z + dz) < B.L / 2 + 0.3) L.push([s * X, Z + dz, Math.abs(dz) + (s === side ? 0 : 1.1)]); L.push([s * (X + 0.6), Z, s === side ? 1.6 : 2.7]); } for (const e of [-1, 1]) L.push([0, e * (B.L / 2 + 0.5), 4 + (e > 0 ? 0.5 : 0)]); }
  L.sort((a, b) => a[2] - b[2]); if (L.length > 26) L.length = 26;
  if (boat) { const D = []; for (const s of [side, -side]) for (const dx of [-0.1, 0.5, 1.1, 1.8]) for (const dz of [0, -1.2, 1.2, -2.6, 2.6, -4.2, 4.2]) if (Math.abs(Z + dz) < B.L / 2) D.push([s * (X + dx), Z + dz, dx + Math.abs(dz) * 0.5 + (s === side ? 0 : 0.6)]); for (const e of [-1, 1]) for (const k of [0.4, 1.1, 1.8]) D.push([0, e * (B.L / 2 + k), k + 1.5]); D.sort((a, b) => a[2] - b[2]); for (const [x, z] of D) { const r = test(x, z, 2.3, true, false); if (r) return r; } } // a jetty or a beach beats the water
  for (const loose of [false, true]) for (const [x, z] of L) { const r = test(x, z, loose ? 1.3 : 0.75, false, loose); if (r) return r; }
  // boxed in: squeeze in wherever there is most room, on this side of whatever is in the way
  let best = null, bd = -9; for (const [lx, lz] of [[side * X, Z], [-side * X, Z], [0, -B.L / 2 - 0.5], [0, B.L / 2 + 0.5]]) { const [x, z] = at(lx, lz), dx = x - eye.x, dz = z - eye.z, l = Math.hypot(dx, dz) || 1, h = raycast(eye.x, eye.y, eye.z, dx / l, 0, dz / l, l + R, true), d = h ? h.t - R - 0.02 : l; if (d - l > bd) { bd = d - l; best = [lx, lz, eye.x + dx / l * d, eye.z + dz / l * d]; } }
  const [lx, lz, x, z] = best; return res(lx, lz, x, Math.max(groundAt(x, z, lo + 0.75, 0).h, Math.min(waterY(x, z, t) - 1.25, lo + 0.3)), z, false);
}
