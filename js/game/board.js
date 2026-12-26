// Getting in and out: where someone can stand next to a machine.
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapAngle, angleDiff } from '../core/util.js';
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

// ---------------------------------------------------------------- what it looks like
const HIP = 0.95, ANKLE = 0.09, V = () => new THREE.Vector3(), T0 = V(), T1 = V(), T2 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), I0 = new THREE.Matrix4(), A0 = new THREE.Quaternion();
const bez = (o, a, b, c, k) => { const i = 1 - k, x = i * i, y = 2 * i * k, z = k * k; return o.set(a.x * x + b.x * y + c.x * z, a.y * x + b.y * y + c.y * z, a.z * x + b.z * y + c.z * z); }, hump = (a, b, x) => (x <= a || x >= b ? 0 : Math.sin(Math.PI * (x - a) / (b - a)));
/**
 * Someone climbing out of a seat, or into one. Only the drawn body moves: the person already stands at their new place
 * (or already sits). Path and feet are kept in the vehicle's frame where they touch it and in the world where they touch the ground.
 */
export class Climb {
  /** a: the actor, whose body still shows where they start; w: where they stand outside; into: getting in. */
  constructor(g, a, v, seat, w, into = false) {
    const M = v.M, B = v.body, S = M.seats[seat] || [0.5, 0.5, 0], H = a.human, sc = H.scale, K = S[3]; this.g = g; this.a = a; this.v = v; this.seat = seat; this.into = into; this.t = 0; this.u = into ? 1 : 0; this.free = into; const side = (this.side = w.side || 1), lo = v.p.y - B.cg, fast = v.v.length() > 2.5; v.pose(); I0.copy(v.mtx).invert();
    this.W0 = into ? null : new THREE.Vector3(w.x, w.y, w.z).applyMatrix4(I0); this.rolls = !into && v.v.length() > 0.6; this.steps = this.rolls; this.pl = this.rolls ? 0 : 1; // off something that rolls on: they walk it off, and the door falls shut by itself
    const P = (x, y, z) => new THREE.Vector3(x, y, z), W = B.W / 2, D = M.doors, row = seat > 1 && D && D.length > 2 ? 1 : 0; this.C = into ? a.p.clone() : null; this.yaw1 = a.yaw; this.G = [V(), V()];
    // where hands, feet and hips are in the seat
    const floor = M.floor ?? S[1] - 0.1; if (into) { const f = K === undefined ? [0.13, floor + 0.09 - S[1], 0.62] : null, pg = M.pegs || [0.2, 0.3, 0]; this.F = [1, -1].map((s) => (f ? P(S[0] + s * f[0], S[1] + f[1], S[2] + f[2]) : P(s * pg[0], pg[1] + 0.06, pg[2]))); this.H = [1, -1].map((s) => (M.bars ? P(s * M.bars[0], M.bars[1], M.bars[2]) : P(S[0] + s * 0.17, S[1] + 0.4, S[2] + 0.42))); this.A = P(S[0], S[1] + 0.1 * sc, S[2]); for (let i = 0; i < 2; i++) this.G[i] = H.bone(i ? 15 : 12, V()); }
    else { this.F = [H.bone(12, V()), H.bone(15, V())]; this.H = [H.bone(6, V()), H.bone(9, V())]; this.A = H.bone(0, V()); for (const q of [...this.F, ...this.H, this.A]) q.applyMatrix4(I0); if (D) for (let i = 0; i < 2; i++) this.F[i].set(S[0] + (i ? -0.11 : 0.11), floor + 0.09, Math.min(S[2] + 0.64, D[row] + 0.16)); }
    if (D && !M.slide && this.A.z < D[row + 1]) { const dz = D[row + 1] + 0.04 - this.A.z; this.A.z += dz; for (const q of [...this.F, ...this.H]) q.z += dz; } // the back seat of a two-door: past the front one
    const far0 = v.type === 'car' && Math.abs(w.lx - this.A.x) > 1.7; if (far0) { this.A.set(side * (W - 0.5), (M.floor ?? 0.65) + HIP, w.lz); this.late = true; for (let i = 0; i < 2; i++) this.F[i].set(this.A.x, (M.floor ?? 0.65) + ANKLE, this.A.z + (i ? -0.12 : 0.12) * side); } const y1 = w.y - lo, drop = this.A.y - y1, sx = (d) => side * d; this.kind = w.fall && v.air ? 'bail' : v.type === 'bike' || K === 'quad' ? 'leg' : v.type === 'car' && !M.closed && K !== 'race' && !w.fall && drop < 2.2 ? 'door' : 'leap'; this.sk = K === undefined ? true : K; this.dr = null; this.dur = 0.95; this.bend = 0.3;
    if (this.kind === 'door') {
      const zf = D ? D[row] : this.A.z + 0.5, zr = D ? D[row + 1] : this.A.z - 0.45; if (D) this.dr = { row, z: zf, len: zf - zr, x: W - 0.06, y: (M.belt || 0.85) - 0.13 }; const high = Math.max(0, drop - 0.75); this.dur = into ? 0.62 : fast ? 0.62 : 0.95 + high * 0.35; this.B = P(sx(W + 0.12), Math.max(this.A.y + 0.05, D || M.open ? 0 : 0.5), clamp((zf + zr) / 2 - 0.12, this.A.z - 0.2, this.A.z + 0.4)); this.bend = M.open && !M.roofY ? 0.3 : clamp(0.42 + (this.A.y + 1.0 - B.H) * 1.6, 0.32, 0.95);
      const s1 = clamp(w.lz + 0.16, zr + 0.1, Math.max(zr + 0.1, zf - 0.38)); this.S1 = P(sx(W + 0.2), 0, s1); this.S2 = P(sx(W + 0.24), 0, s1 + 0.24); if (high > 0.2) this.stepY = Math.max(0.35, this.A.y - 1.1); // a tall cab has a step
      if (M.via) { this.B.set(sx(M.via[0]), M.via[1], M.via[2]); this.S1.z = w.lz - 0.02; this.S2.z = w.lz + 0.2; } // round the big wheel of a tractor
    } else if (this.kind === 'leg') { this.dur = into ? 0.55 : 0.78; this.B = P(sx(0.2), this.A.y + 0.12, this.A.z - 0.03); const x = clamp(W - 0.08, 0.28, 0.6); this.S1 = P(sx(x + 0.2), 0, this.A.z + 0.02); this.S2 = P(sx(x), 0, this.A.z + 0.05); this.bend = 0.22; }
    else {
      const X = flies(v) ? toFrame(frameOf(M), w.lx, w.lz) : 0, far = Math.hypot(w.lx - this.A.x, w.lz - this.A.z), hatch = M.hatch; if (hatch) this.A.set(hatch[0], hatch[1], hatch[2]); else if (flies(v) && !M.open) { const x = clamp(Math.abs(w.lx) - Math.min(0.75, X), 0.4, 3); if (far > 1.7) { this.A.set(sx(x), Math.max(this.A.y, y1 + 0.95), w.lz); this.sk = true; this.late = true; for (let i = 0; i < 2; i++) this.F[i].set(this.A.x + sx(0.35), this.A.y - 0.5, this.A.z + (i ? -0.1 : 0.1)); } } else if (v.type === 'boat' && !M.open && far > 2.2) { this.A.set(sx(Math.max(0.3, Math.min(Math.abs(w.lx), W) - 0.35)), Math.max(this.A.y, B.H * 0.45 + 0.6), w.lz * 0.9); this.late = true; }
      T0.set(w.x, w.y + HIP * sc, w.z).applyMatrix4(I0); const l = Math.hypot(T0.x - this.A.x, T0.z - this.A.z), dy = this.A.y - T0.y; this.dur = this.kind === 'bail' ? 0.45 : clamp(0.5 + l / 5 + Math.max(0, dy) * 0.12, 0.62, 1.25) * (into ? 0.8 : 1); this.up = this.kind === 'bail' ? 0 : this.late ? 0.12 : 0.34;
    }
    this.o = { m: new THREE.Matrix4(), sit: 1, kind: this.sk, air: 0, dip: 0, bend: 0, roll: 0, free: 0, vy: 0, feet: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], hands: [[0, 0, 0, 0], [0, 0, 0, 0]] }; this.hip = into ? V().set(a.p.x, a.p.y + HIP * sc, a.p.z) : V().copy(this.A).applyMatrix4(v.mtx); this.wet = false; // (the camera asks for it before the first pose) this.fast = fast;
  }
  /** Time moves on, faster when they want to be somewhere. False when it is over. */
  step(dt) {
    const a = this.a, v = this.v, go = !this.into && Math.hypot(a.wx, a.wz) > 0.5 && this.free; this.t += dt * (go ? 2.1 : 1); const k = this.t / this.dur; if (k >= 1 || v.gone || (!this.into && a.p.distanceToSquared(v.p) > (v.body.reach + 9) ** 2)) { this.end(); return false; } // (put somewhere else meanwhile: over)
    this.u = this.into ? 1 - k : k; if (!this.into && this.u > (this.kind === 'leap' ? 0.84 : 0.52)) this.free = true; if (this.dr) v.swing(this.dr.row, this.side, this.open(this.u), this.into); if (!this.into && Math.hypot(a.v.x, a.v.z) > 0.6) this.steps = true; if (this.steps) this.pl = Math.max(0, this.pl - dt * 9); return true;
  }
  /** Over, or cut short. */
  end() { if (this.dr && !this.v.gone && !this.rolls) { this.v.swing(this.dr.row, this.side, 0, true); if (this.t > this.dur * 0.7) this.g.sfx?.('door', this.v.p, 0.7); } this.dr = null; }
  open(u) { return 1.08 * (this.rolls ? smooth(0, 0.18, u) : this.into ? smooth(0, 0.3, u) : smooth(0, 0.2, u) - smooth(0.76, 0.99, u)); }
  /** Sets one foot. from and to in the world. */
  foot(i, x, y, z, w, pitch) { const f = this.o.feet[i]; f[0] = x; f[1] = y; f[2] = z; f[3] = w; f[4] = pitch; }
  /** Where everything is at this moment. */
  pose() {
    const { a, v, o, u, side } = this, sc = a.human.scale, M = v.mtx, q = this.C || a.p, still = this.pl, yaw1 = this.into ? this.yaw1 : a.yaw, A = T0.copy(this.A).applyMatrix4(M), C = T2.set(q.x, q.y + HIP * sc, q.z), hip = this.hip, out = side > 0 ? 0 : 1, inn = 1 - out, gy = q.y + ANKLE * sc, F = this.F, st = (i, yaw) => { const s = i ? -0.115 : 0.115; T1.set(q.x + Math.cos(yaw) * s * sc, gy, q.z - Math.sin(yaw) * s * sc); if (this.C) T1.copy(this.G[i]); return T1; }; let turn = 0, end = 1; o.roll = 0; o.air = o.dip = 0; o.hands[0][3] = o.hands[1][3] = 0;
    const seatHand = (i, w) => { const h = o.hands[i]; T1.copy(this.H[i]).applyMatrix4(M); h[0] = T1.x; h[1] = T1.y; h[2] = T1.z; h[3] = w; };
    if (this.kind === 'door' || this.kind === 'leg') {
      const leg = this.kind === 'leg', k = leg ? smooth(0.14, 0.8, u) : smooth(0.1, 0.8, u), B = V().copy(this.B).applyMatrix4(M), S1 = V().copy(this.S1).applyMatrix4(M), S2 = V().copy(this.S2).applyMatrix4(M); if (this.W0) { T1.copy(this.W0).applyMatrix4(M); for (const s of [B, S1, S2]) { s.x += q.x - T1.x; s.z += q.z - T1.z; } } bez(hip, A, B, C, k); S1.y = S2.y = gy; turn = leg ? 0.12 : 1.25 * smooth(0.02, 0.3, u); end = smooth(0.52, 1, u); o.sit = this.late ? 0 : 1 - (leg ? smooth(0.1, 0.55, u) : smooth(0.26, 0.82, u)); o.bend = this.bend * smooth(0.04, 0.3, u) * (1 - smooth(0.48, 0.86, u)); if (leg) o.roll = -side * 0.16 * hump(0.15, 0.85, u);
      const hold = 1 - smooth(0.93, 1, u), w = hold * lerp(1 - smooth(0.45, 0.6, u), 1, still), f0 = V().copy(F[out]).applyMatrix4(M), i0 = V().copy(F[inn]).applyMatrix4(M);
      const mv = this.v.M.via, vf = mv && V().set(side * mv[0], mv[1] - 0.75, mv[2] + 0.12).applyMatrix4(M), bow = (k, f, s, c) => (vf ? k * (1 - k) * (2 * c - f - s) : 0);
      // the near foot goes first, by way of the step of a tall cab
      { const a1 = leg ? 0 : 0.1, b1 = leg ? 0.24 : 0.4, k1 = smooth(a1, b1, u), k2 = smooth(0.7, 0.86, u); let y1 = S1.y; if (this.stepY && k2 < 0.01) { const k = smooth(0.45, 0.62, u); y1 = lerp(v.p.y - v.body.cg + this.stepY, S1.y, k); T1.set(side * (v.body.W / 2 - 0.02), 0, this.S1.z).applyMatrix4(M); S1.x = lerp(T1.x, S1.x, k); S1.z = lerp(T1.z, S1.z, k); } const e = st(out, yaw1), x = lerp(lerp(f0.x, S1.x, k1) + bow(k1, f0.x, S1.x, vf?.x), e.x, k2), z = lerp(lerp(f0.z, S1.z, k1) + bow(k1, f0.z, S1.z, vf?.z), e.z, k2), y = lerp(lerp(f0.y, y1, k1), e.y, k2) + Math.sin(Math.PI * k1) * (leg ? 0.03 : 0.2) + Math.sin(Math.PI * k2) * 0.07; this.foot(out, x, y, z, w, 0.55 * Math.sin(Math.PI * k1) + 0.35 * Math.sin(Math.PI * k2)); }
      if (leg) { const k1 = smooth(0.2, 0.7, u), k2 = smooth(0.84, 0.98, u), e = S2, d = st(inn, yaw1), c1 = V().set(-side * 0.3, this.A.y + 0.62, this.A.z - 0.85).applyMatrix4(M), c2 = V().set(side * 0.5, this.A.y + 0.55, this.A.z - 0.8).applyMatrix4(M), j = 1 - k1, b0 = j * j * j, b1 = 3 * j * j * k1, b2 = 3 * j * k1 * k1, b3 = k1 * k1 * k1; this.foot(inn, lerp(i0.x * b0 + c1.x * b1 + c2.x * b2 + e.x * b3, d.x, k2), lerp(i0.y * b0 + c1.y * b1 + c2.y * b2 + e.y * b3, d.y, k2) + Math.sin(Math.PI * k2) * 0.05, lerp(i0.z * b0 + c1.z * b1 + c2.z * b2 + e.z * b3, d.z, k2), w, 0.5 * Math.sin(Math.PI * k1) + 0.3 * Math.sin(Math.PI * k2)); const g = 1 - smooth(0.46, 0.7, u); seatHand(0, g); seatHand(1, g); }
      else { const k1 = smooth(0.36, 0.68, u), k2 = smooth(0.84, 0.99, u), e = st(inn, yaw1); this.foot(inn, lerp(lerp(i0.x, S2.x, k1) + bow(k1, i0.x, S2.x, vf?.x), e.x, k2), lerp(lerp(i0.y, S2.y, k1), e.y, k2) + Math.sin(Math.PI * k1) * (0.24 + (this.stepY ? 0.1 : 0)) + Math.sin(Math.PI * k2) * 0.05, lerp(lerp(i0.z, S2.z, k1) + bow(k1, i0.z, S2.z, vf?.z), e.z, k2), w, 0.6 * Math.sin(Math.PI * k1) + 0.3 * Math.sin(Math.PI * k2)); if (!this.late) { seatHand(inn, 1 - smooth(0.14, 0.4, u)); seatHand(out, 1 - smooth(0, 0.12, u)); } if (this.dr) this.push(out, inn, u, M); }
      o.free = smooth(0.8, 1, u);
    } else {
      const bail = this.kind === 'bail', r = smooth(0, 0.26, u) * this.up, k = bail ? smooth(0, 1, u) : clamp((u - 0.2) / 0.62, 0, 1), h = bail ? 0 : 0.22 + Math.max(0, C.y - A.y) * 0.35; hip.lerpVectors(A, C, k); hip.y += r * (1 - k) + 4 * h * k * (1 - k); if (!bail) hip.y -= 0.3 * hump(0.8, 1, u) * (a.swim ? 0.3 : 1); o.sit = (1 - smooth(0.04, bail ? 0.7 : 0.3, u)) * (this.late ? 0.5 : 1); o.air = bail ? 0 : smooth(0.18, 0.34, u) * (1 - smooth(0.72, 0.84, u)); o.dip = bail || a.swim ? 0 : smooth(0.72, 0.86, u) * (1 - smooth(0.88, 1, u)) * 0.7; o.vy = (0.5 - k) * 8; o.bend = 0.3 * hump(0, 0.4, u) + 0.35 * hump(0.76, 1, u); turn = 0; end = smooth(0.02, 0.3, u); o.free = smooth(0.8, 1, u); const w = bail || a.swim ? 0 : smooth(0.74, 0.82, u) * (1 - smooth(0.97, 1, u)) * still; for (let i = 0; i < 2; i++) { const e = st(i, yaw1); if (u < 0.2 && !this.late) { const f = V().copy(F[i]).applyMatrix4(M); this.foot(i, f.x, f.y, f.z, 1 - smooth(0.05, 0.2, u), 0); } else this.foot(i, e.x, e.y, e.z, w, 0); if (!this.late) seatHand(i, 1 - smooth(0.06, 0.24, u)); }
      if (!bail && !this.into && !this.wet && u > 0.8) { this.wet = true; if (a.swim) { this.g.fx.splash(q.x, waterY(q.x, q.z, this.g.time), q.z, 1.1); this.g.sfx?.('splash', a.p); } else this.g.sfx?.('thump', a.p, 0.25); }
    }
    // upright by the time they stand, whatever slope the vehicle is on
    const y0 = v.yaw + side * turn; Q1.setFromAxisAngle(YUP, y0 + angleDiff(y0, yaw1) * end); Q0.setFromRotationMatrix(M).multiply(A0.setFromAxisAngle(YUP, wrapAngle(side * turn + angleDiff(y0, yaw1) * end))); Q0.slerp(Q1, smooth(0.12, 0.6, u)); o.m.compose(T1.set(0, -HIP * sc, 0).applyQuaternion(Q0).add(hip), Q0, ONE); return o;
  }
  /** One hand pushes the door open, the other shuts it. */
  push(out, inn, u, M) {
    if (this.v.M.slide) return; const d = this.dr, g = this.open(u), at = (i, r, w) => { if (w < 0.01) return; const h = this.o.hands[i]; if (!this.v.grip(d.row, this.side, r, d.y, T1)) T1.set(this.side * (d.x + r * d.len * Math.sin(g)), d.y, d.z - r * d.len * Math.cos(g)).applyMatrix4(M); if (h[3] > w) return; h[0] = T1.x; h[1] = T1.y; h[2] = T1.z; h[3] = w; };
    if (!this.into) { at(out, 0.7, smooth(0.02, 0.1, u) * (1 - smooth(0.24, 0.38, u))); if (!this.rolls) at(inn, 0.95, smooth(0.66, 0.8, u) * (1 - smooth(0.93, 1, u))); } else at(out, 0.7, (1 - smooth(0.12, 0.34, u)) * smooth(0, 0.06, u));
  }
}
