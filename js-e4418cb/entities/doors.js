// Car doors that open. The body is cut along the shut lines the first time one of its doors is needed,
// and only then gets an inside: seats, dash, floor and roof lining.
import * as THREE from 'three';
import { MeshBuf, MAT, mk } from './meshbuf.js';
import { cabin } from './carbody.js';
import { clamp, lerp } from '../core/util.js';

const SILL = 0.107, LINING = mk('#57534d', 0.92, 0), CARD = mk('#2c2b2b', 0.75, 0.02), EPS = 1e-4;
const ink = (m) => [...m.c.map((v) => Math.round(Math.sqrt(Math.max(0, v)) * 255)), 0], UNDER = ink(MAT.under), GLASS = ink(MAT.glass), LIN = { c: ink(LINING), m: [Math.round(LINING.r * 255), 0, 0, 0] };

/** Vertices with everything a machine's material reads, copied, mixed and turned round. */
class Bag {
  constructor(geo, keep) { const A = geo.attributes; this.s = { p: A.position.array, n: A.normal.array, c: A.aC.array, m: A.aM.array, u: A.uv.array }; this.p = []; this.n = []; this.c = []; this.m = []; this.u = []; this.ix = []; this.base = keep ? A.position.count : 0; this.keep = keep; this.k = 0; this.map = new Map(); }
  put(v, flip, tint) { // v: { i } for a vertex of the model, else a mixed one
    if (v.i >= 0) { if (this.keep && !flip) return v.i; const key = flip ? -v.i - 1 : v.i, h = this.map.get(key); if (h !== undefined) return h; const s = this.s, i = v.i, f = flip ? -1 : 1; this.p.push(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]); this.n.push(s.n[i * 4] * f, s.n[i * 4 + 1] * f, s.n[i * 4 + 2] * f, 0); if (tint) { this.c.push(...tint.c); this.m.push(...tint.m); } else { this.c.push(s.c[i * 4], s.c[i * 4 + 1], s.c[i * 4 + 2], s.c[i * 4 + 3]); this.m.push(s.m[i * 4], s.m[i * 4 + 1], s.m[i * 4 + 2], s.m[i * 4 + 3]); } this.u.push(s.u[i * 2], s.u[i * 2 + 1]); this.map.set(key, this.base + this.k); return this.base + this.k++; }
    const f = flip ? -1 : 1; this.p.push(v.x, v.y, v.z); this.n.push(v.n[0] * f, v.n[1] * f, v.n[2] * f, 0); this.c.push(...(tint || v).c); this.m.push(...(tint || v).m); this.u.push(v.u, v.v); return this.base + this.k++;
  }
  fan(Q, flip, tint) { const id = Q.map((v) => this.put(v, flip, tint)); for (let i = 1; i < id.length - 1; i++) if (flip) this.ix.push(id[0], id[i + 1], id[i]); else this.ix.push(id[0], id[i], id[i + 1]); }
  add(b) { const g = b.geometry(), A = g.attributes, o = this.base + this.k; for (const v of A.position.array) this.p.push(v); for (const v of A.normal.array) this.n.push(v); for (const v of A.aC.array) this.c.push(v); for (const v of A.aM.array) this.m.push(v); for (const v of A.uv.array) this.u.push(v); for (const i of g.index.array) this.ix.push(o + i); this.k += A.position.count; }
  done() {
    const g = new THREE.BufferGeometry(), s = this.s, two = (T, a, b) => { if (!this.keep) return new T(b); const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; }; g.setAttribute('position', new THREE.BufferAttribute(two(Float32Array, s.p, this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(two(Int8Array, s.n, this.n), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(two(Uint8Array, s.c, this.c), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(two(Uint8Array, s.m, this.m), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(two(Float32Array, s.u, this.u), 2));
    g.setIndex(new THREE.BufferAttribute(this.base + this.k > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** Corners of the model's triangles, and points between two of them. */
function reader(geo) {
  const A = geo.attributes, P = A.position.array, N = A.normal.array, U = A.uv.array, C = A.aC.array, S = A.aM.array, at = (a, k) => (a.i >= 0 ? (k === 'n' ? [N[a.i * 4], N[a.i * 4 + 1], N[a.i * 4 + 2]] : k === 'u' ? U[a.i * 2] : k === 'v' ? U[a.i * 2 + 1] : Array.from((k === 'c' ? C : S).subarray(a.i * 4, a.i * 4 + 4))) : a[k]);
  return [(i) => ({ i, x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2] }), (a, b, t) => { const m = at(a, 'n'), n = at(b, 'n'); let x = lerp(m[0], n[0], t), y = lerp(m[1], n[1], t), z = lerp(m[2], n[2], t); const l = 127 / (Math.hypot(x, y, z) || 1); return { i: -1, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), n: [Math.round(x * l), Math.round(y * l), Math.round(z * l)], c: at(a, 'c'), m: at(a, 'm'), u: lerp(at(a, 'u'), at(b, 'u'), t), v: lerp(at(a, 'v'), at(b, 'v'), t) }; }];
}
/** A flat face turned to look along d. */
function face(b, Q, mat, d) { const [p, q, r] = Q, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; b.poly((u[1] * v[2] - u[2] * v[1]) * d[0] + (u[2] * v[0] - u[0] * v[2]) * d[1] + (u[0] * v[1] - u[1] * v[0]) * d[2] < 0 ? Q.slice().reverse() : Q, mat); }
/** Convex outline in (z, y), either way round, as half planes with the inside positive. */
function planes(P) { let cz = 0, cy = 0; for (const p of P) { cz += p[0] / P.length; cy += p[1] / P.length; } return P.map((p, i) => { const q = P[(i + 1) % P.length]; let a = q[1] - p[1], b = p[0] - q[0]; const l = Math.hypot(a, b) || 1; a /= l; b /= l; let c = -(a * p[0] + b * p[1]); if (a * cz + b * cy + c < 0) { a = -a; b = -b; c = -c; } return [a, b, c]; }); }
/** Cuts a polygon along an outline in z and y (or z and x). Returns what is inside; the rest goes to outs. */
function clip(Q, H, outs, mix, k = 'y') {
  for (const [a, b, c] of H) { const d = Q.map((v) => { const e = a * v.z + b * v[k] + c; return Math.abs(e) < EPS ? 0 : e; }); if (d.every((e) => e >= 0)) continue; if (d.every((e) => e <= 0)) { outs.push(Q); return null; } const I = [], O = []; for (let i = 0; i < Q.length; i++) { const j = (i + 1) % Q.length, p = d[i], q = d[j]; if (p >= 0) I.push(Q[i]); if (p <= 0) O.push(Q[i]); if (p * q < 0) { const m = mix(Q[i], Q[j], p / (p - q)); I.push(m); O.push(m); } } if (O.length > 2) outs.push(O); if (I.length < 3) return null; Q = I; } return Q;
}

export { Bag, reader, clip, face, LIN, GLASS, CARD };

/**
 * s: the shell with its measurements, S: its spec, M: the finished model.
 * Returns { body, doors: [{ geo, row, side, x, z, len, up }] }, all in the model's own frame.
 */
export function cutDoors(s, S, M) {
  const L = s.lines, g = S.gh, hw = s.hw, open = !!S.open, P = (z, h) => s.pt(s.Uz(z), h), W = 0.935, beltAt = (z) => P(z, 1)[1] + 0.02, R = [], src = M.geo.attributes, ix = M.geo.index.array, Pn = src.position.array, Nn = src.normal.array, Cn = src.aC.array;
  const wall = open ? P(0, 1)[0] * 0 + s.pt(1.5, 1)[0] * 0.8 + 0.012 : 0, thick = (z, h) => (open ? Math.max(0.05, P(z, h)[0] - wall) : 0.055);
  const roofY = (z) => { const e = s.gpt(2, W); if (z >= e[2]) return s.gpt(s.gzU(z, W), W)[1]; let a = 0, b = W; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (s.gpt(2, m)[2] < z) a = m; else b = m; } return s.gpt(2, a)[1]; };
  for (let r = 0; r < L.length - 1; r++) {
    const zf = L[r], zr = L[r + 1], bf = beltAt(zf), br = beltAt(zr), low = planes([[zf, P(zf, SILL)[1]], [zr, P(zr, SILL)[1]], [zr, br + 0.4], [zf, bf + 0.4]]); let up = null; if (!open) { let top; if (r === 0) { const u = (g.A || [0.6, 0.78])[1], a = s.gpt(u, 0.02), b = s.gpt(u, W), z0 = Math.min(zf, a[2]), z1 = Math.min(z0 - 0.02, b[2]); top = z1 > zr + 0.05 ? [[z0, bf - 0.4], [z0, bf - 0.01], [z1, b[1]], [(z1 + zr) / 2, Math.max(roofY((z1 + zr) / 2), (b[1] + roofY(zr)) / 2)], [zr, roofY(zr)], [zr, br - 0.4]] : [[z0, bf - 0.4], [z0, bf - 0.01], [zr, roofY(zr)], [zr, br - 0.4]]; } else top = [[zf, bf - 0.4], [zf, roofY(zf)], [(zf + zr) / 2, Math.max(roofY((zf + zr) / 2), (roofY(zf) + roofY(zr)) / 2)], [zr, roofY(zr)], [zr, br - 0.4]]; up = planes(top); }
    const dz = zf - zr || 1, l = Math.hypot(dz, bf - br); R.push({ zf, zr, bf, br, low, up, n: [0, 0.25, 0.5, 0.75, 1].some((f) => s.hCut(s.Uz(lerp(zf, zr, f))) > SILL) ? 16 : 5, belt: [(bf - br) / l, -dz / l, 0] }); const B = R[r].belt; B[2] = -(B[0] * zf + B[1] * bf); // belt: positive below it
  }
  const lined = [], z0 = L[L.length - 1], z1 = L[0], body = new Bag(M.geo, true), doors = []; for (let r = 0; r < R.length; r++) for (const side of [1, -1]) doors.push({ row: r, side, bag: new Bag(M.geo, false), q: R[r] });
  const [V, mix] = reader(M.geo);
  // seats decide how far the inside reaches
  const seat = M.seats[0], sx = Math.abs(seat[0]), rows = M.seats.length > 2 ? 2 : 1, zFwd = Math.min(z1 + 0.26, s.zF - Math.max(s.face(0.5), s.face(1)) - 0.14), zEnd = Math.max(s.zcR, open ? -99 : s.gpt(3, 0)[2] + 0.1), zBack = Math.max(zEnd, Math.min(z0 - 0.04, seat[2] - (rows - 1) * 0.86 - 0.44));
  // the plate that closes the body below the windows is in the way once one looks inside
  let xm = open ? wall : 9, h0 = zBack, h1 = zFwd - 0.03; if (!open) { for (let i = 0; i <= 8; i++) xm = Math.min(xm, s.gpt(s.gzU(lerp(Math.max(zBack, z0), z1, i / 8), 0), 0)[0] - 0.035); for (let i = 0; i <= 20; i++) { const p = s.gpt(i / 20, 0), q = s.gpt(3 - i / 20, 0); if (p[0] <= xm + 0.02) h1 = Math.min(h1, p[2] - 0.015); if (q[0] <= xm + 0.02) h0 = Math.max(h0, q[2] + 0.015); } }
  const hatch = open || h1 < h0 + 0.1 ? null : planes([[h0, -xm], [h0, xm], [h1, xm], [h1, -xm]]), [b0, b1] = s.bIx, [g0, g1] = s.gIx || [0, 0];
  for (let k = 0; k < ix.length; k += 3) {
    const a = ix[k], b = ix[k + 1], c = ix[k + 2], za = Pn[a * 3 + 2], zb = Pn[b * 3 + 2], zc = Pn[c * 3 + 2], lo = Math.min(za, zb, zc), hi = Math.max(za, zb, zc); if (hi < Math.min(z0, zBack) || lo > zFwd) { body.ix.push(a, b, c); continue; }
    const cx = (Pn[a * 3] + Pn[b * 3] + Pn[c * 3]) / 3, cy = (Pn[a * 3 + 1] + Pn[b * 3 + 1] + Pn[c * 3 + 1]) / 3, cz = (za + zb + zc) / 3, ax = Math.abs(cx), side = cx < 0 ? -1 : 1, zz = Math.max(z0, Math.min(z1, cz)), belt = beltAt(zz);
    let left = null; if (k >= g0 && k < g1) { if (Cn[a * 4] !== GLASS[0] || Cn[a * 4 + 1] !== GLASS[1] || Cn[a * 4 + 2] !== GLASS[2]) { const e = b * 3, f = c * 3, o = a * 3, ux = Pn[e] - Pn[o], uy = Pn[e + 1] - Pn[o + 1], uz = Pn[e + 2] - Pn[o + 2], vx = Pn[f] - Pn[o], vy = Pn[f + 1] - Pn[o + 1], vz = Pn[f + 2] - Pn[o + 2]; if ((uy * vz - uz * vy) * cx + (uz * vx - ux * vz) * (cy - belt + 0.35) + (ux * vy - uy * vx) * (cz - (z0 + z1) / 2) > 0) lined.push(k); } } // (a very short roof folds over itself: not there)
    else if (k >= b0 && k < b1 && s.flat[Math.floor((k - b0) / 6)]) { left = []; if (hatch) clip([V(a), V(b), V(c)], hatch, left, mix, 'x'); else left.push([V(a), V(b), V(c)]); if (hi > z0 && lo < z1) { const L2 = left; left = []; for (const Q of L2) { const inn = [], o = clip(Q, [[0, side, -xm]], inn, mix, 'x'); for (const I of inn) body.fan(I); if (o) left.push(o); } } else { for (const Q of left) body.fan(Q); continue; } if (!left.length) continue; }
    if (k >= s.mIx[0] && k < s.mIx[1]) { if (s.mIx[2] < z1 + 0.03) doors[side > 0 ? 0 : 1].bag.fan([V(a), V(b), V(c)]); else body.ix.push(a, b, c); continue; } // a mirror goes with its door
    if (left) ; else if (hi <= z0 || lo >= z1 || ax < (cy > belt ? hw * 0.4 : open ? wall - 0.005 : hw * 0.72) || ax > hw + 0.035) { body.ix.push(a, b, c); continue; }
    const nx = (Nn[a * 4] + Nn[b * 4] + Nn[c * 4]) / 381 * side; if (Cn[a * 4] === UNDER[0] && Cn[a * 4 + 1] === UNDER[1] && Cn[a * 4 + 2] === UNDER[2] && (nx < 0.6 || Math.abs(ax - hw * 0.9) < 0.002)) { body.ix.push(a, b, c); continue; }
    let hit = !!left; left ||= [[V(a), V(b), V(c)]]; for (const d of doors) { if (d.side !== side || lo >= d.q.zf || hi <= d.q.zr) continue; const rest = []; for (const Q of left) { const n0 = rest.length, above = [], low = clip(Q, [d.q.belt], above, mix); let any = false; if (low) { const In = clip(low, d.q.low, rest, mix); if (In) { d.bag.fan(In); any = true; } } for (const U of above) { const In = d.q.up ? clip(U, d.q.up, rest, mix) : (rest.push(U), null); if (In) { d.bag.fan(In); d.bag.fan(In, true); any = true; } } if (!any) { rest.length = n0; rest.push(Q); } else hit = true; } left = rest; }
    if (!hit) body.ix.push(a, b, c); else for (const Q of left) body.fan(Q); if (hit && lined[lined.length - 1] === k) { lined.pop(); for (const Q of left) body.fan(Q, true, LIN); }
  }
  for (const k of lined) body.fan([V(ix[k]), V(ix[k + 1]), V(ix[k + 2])], true, LIN);
  // ---------------- the inside
  const ib = new MeshBuf(), H = [SILL, 0.3, 0.5, 0.7, 0.86, 1], skin = (z, h, d) => { const p = P(z, Math.max(h, s.hCut(s.Uz(z)))); return [p[0] - d, p[1], p[2]]; }, strip = (b, z, d, face, mat) => { for (let i = 0; i < H.length - 1; i++) { const A = skin(z, H[i], 0.002), B = skin(z, H[i], d(z, H[i])), C = skin(z, H[i + 1], d(z, H[i + 1])), D = skin(z, H[i + 1], 0.002); b.poly(face > 0 ? [B, A, D, C] : [A, B, C, D], mat); } };
  const jam = (z, h) => (open ? thick(z, h) : 0.1), paint = S.twoTone === 'side' || S.twoTone === 'low' ? MAT.paint2 : MAT.paint; ib.both(() => { for (let r = 0; r < R.length; r++) { const { zf, zr } = R[r]; strip(ib, zf, jam, -1, paint); strip(ib, zr, jam, 1, paint); const n = R[r].n; for (let i = 0; i < n; i++) { const a = lerp(zf, zr, i / n), b = lerp(zf, zr, (i + 1) / n); ib.poly([skin(a, SILL, 0.002), skin(b, SILL, 0.002), skin(b, SILL, 0.14), skin(a, SILL, 0.14)], paint); } } });
  if (!open) {
    const zm = (z0 + z1) / 2, fl = P(zm, SILL)[1] - 0.012, half = (z) => P(z, 0.5)[0] - 0.075, w = Math.min(half(z1), half(z0), half(zm)), wb = Math.min(w, half(zBack)), wf = Math.min(w, half(zFwd)), y = Math.max(seat[1] - 0.1, fl + 0.02), blt = P(zm, 1)[1], dip = (z) => Math.min(...[0, 0.3, 0.6, 0.9].map((f) => s.deck(w * f, z)[1])) - 0.012, bb = Math.min(blt, dip(zBack)), bf = Math.min(blt, dip(zFwd), dip(Math.min(seat[2] + 0.82, zFwd - 0.16))), seatM = S.seatMat ? MAT[S.seatMat] : MAT.seat, wells = S.noArch ? [] : [s.aR, s.aF].map((a, i) => ({ a: Math.max(zBack, a.z - a.R - 0.02), b: Math.min(zFwd, a.z + a.R + 0.02), x: P(a.z + (i ? -1 : 1) * a.R * 0.9, 0.5)[0] - 0.39, y: a.r + a.R + 0.03, f: i })).filter((h) => h.b > h.a + 0.01), well = wells.find((h) => !h.f);
    ib.poly([[wf, fl, zFwd], [w + 0.03, fl, Math.min(z1, zFwd)], [w + 0.03, fl, z0], [-w - 0.03, fl, z0], [-w - 0.03, fl, Math.min(z1, zFwd)], [-wf, fl, zFwd]].reverse(), MAT.under); ib.poly([[w, fl, z0], [wb, fl, zBack], [-wb, fl, zBack], [-w, fl, z0]].reverse(), MAT.under); ib.poly([[-wf, fl, zFwd], [wf, fl, zFwd], [wf, bf, zFwd], [-wf, bf, zFwd]].reverse(), MAT.trim); ib.poly([[-wb, fl, zBack], [wb, fl, zBack], [wb, bb, zBack], [-wb, bb, zBack]], CARD);
    ib.both(() => { for (const [a, b] of [[zFwd, z1], [z0, zBack]]) if (a - b > 0.02) ib.poly([[half(a), fl, a], [half(b), fl, b], [half(b), Math.min(blt, P(b, 1)[1] - 0.01), b], [half(a), Math.min(blt, P(a, 1)[1] - 0.01), a]].reverse(), CARD); for (const { a, b, x, y: t, f } of wells) { const q = Math.min(w, half(a), half(b)); if (q < x + 0.02) continue; ib.poly([[x, fl, b], [x, fl, a], [x, t, a], [x, t, b]].reverse(), CARD); ib.poly([[x, t, b], [x, t, a], [q, t, a], [q, t, b]].reverse(), CARD); if (f) ib.poly([[x, fl, a], [x, t, a], [q, t, a], [q, fl, a]], CARD); else ib.poly([[x, fl, b], [x, t, b], [q, t, b], [q, fl, b]].reverse(), CARD); } });
    if (R.length > 1) ib.both(() => { const z = L[1], a = P(z, 0.5)[0] - 0.07, n = 3; ib.box(a - 0.02, (fl + blt) / 2, z, 0.03, (blt - fl) / 2, 0.05, CARD); for (let i = 0; i < n; i++) { const p = s.gpt(s.gzU(z, i / n), (i / n) * W), q = s.gpt(s.gzU(z, (i + 1) / n), ((i + 1) / n) * W); ib.poly([[p[0] - 0.03, p[1], z + 0.035], [p[0] - 0.03, p[1], z - 0.035], [q[0] - 0.03, q[1], z - 0.035], [q[0] - 0.03, q[1], z + 0.035]].reverse(), CARD); } });
    { const u = (g.A || [0.6, 0.78])[1], n = 5; ib.both(() => { for (let i = 0; i < n; i++) { const p = s.gpt(u, i / n * W), q = s.gpt(u, (i + 1) / n * W); ib.poly([p, [p[0] - 0.045, p[1], p[2] + 0.012], [q[0] - 0.045, q[1], q[2] + 0.012], q], S.roofMat === 'black' ? MAT.black : paint); } }); }
    // seats no higher than the roof and the rear window leave room for
    const over = (x, z) => { for (let h = 1; h > 0; h -= 0.07) { if (z > s.gpt(0, h)[2] || z < s.gpt(3, h)[2]) continue; let a = 0, b = 3; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (s.gpt(m, h)[2] > z) a = m; else b = m; } const p = s.gpt(a, h); if (p[0] >= x) return p[1] - 0.05; } return s.deck(x, z)[1] - 0.04; };
    const back = (z, x, wide, top) => { const X = Math.abs(x), h = clamp((Math.min(top, over(X + wide * (x ? 0.5 : 0.8), z - 0.34), over(X, z - 0.4)) - y - 0.1) / 0.98, 0.2, 0.76); ib.at(x, y + 0.1, z - 0.17, () => { ib.rbox(0, Math.min(h, 0.62) / 2, 0, wide, Math.min(h, 0.62) / 2, 0.07, 0.05, seatM, { tx: wide < 0.3 ? 0.86 : 1 }); if (h > 0.68 && wide < 0.3) ib.rbox(0, h - 0.07, 0, 0.12, 0.07, 0.05, 0.03, seatM); }, -0.22); };
    const front = Math.max(seat[2], zBack + 0.36), sw = Math.min(0.25, w - sx - 0.01); for (const k of [-1, 1]) { ib.rbox(k * sx, y + 0.08, front + 0.1, sw, 0.08, 0.27, 0.05, seatM); back(front, k * sx, sw, 9); if (y - fl > 0.06) ib.box(k * sx, (fl + y) / 2, front + 0.06, 0.19, (y - fl) / 2 + 0.01, 0.2, MAT.under); }
    cabin(ib, { x: sx, y: Math.min(y, bf - 0.55), z: Math.min(seat[2], zFwd - 0.98), half: Math.min(w, half(Math.min(seat[2], zFwd - 0.98) + 0.95)) - 0.01, rows: 0 });
    const zz = Math.max(seat[2] - 0.86, zBack + 0.36); if (rows > 1 && zz < seat[2] - 0.62) { const bw = well && zz - 0.2 < well.b ? well.x - 0.01 : Math.min(w, wb) - 0.03; ib.rbox(0, y + 0.08, zz + 0.1, bw, 0.08, 0.27, 0.05, seatM); back(zz, 0, bw, y + 0.72); if (y - fl > 0.06) ib.box(0, (fl + y) / 2, zz + 0.06, bw - 0.04, (y - fl) / 2, 0.22, MAT.under); }
  }
  body.add(ib); const out = [];
  for (const d of doors) {
    const { zf, zr } = d.q, b = new MeshBuf(), e = 0.004, a0 = zf - e, a1 = zr + e, n = d.q.n, G = []; if (d.side < 0) b.mirror = true; strip(b, a0, thick, 1, paint); strip(b, a1, thick, -1, paint);
    for (let i = 0; i <= n; i++) { const z = lerp(a0, a1, i / n); G.push(H.map((h) => skin(z, h, thick(z, h)))); } if (!open) { b.patch(G, CARD, { flip: true }); const zm = lerp(zf, zr, 0.55), q = P(zm, 0.66), k = P(zf - 0.22, 0.8); b.rbox(q[0] - 0.09, q[1], zm, 0.035, 0.022, Math.min(0.24, (zf - zr) * 0.28), 0.015, MAT.trim); b.box(k[0] - 0.065, k[1], k[2], 0.012, 0.012, 0.05, MAT.chrome); }
    for (let i = 0; i < n; i++) { const z = lerp(a0, a1, i / n), w = lerp(a0, a1, (i + 1) / n); b.poly([skin(z, SILL, 0.002), skin(z, SILL, thick(z, SILL)), skin(w, SILL, thick(w, SILL)), skin(w, SILL, 0.002)], paint); }
    b.mirror = false; d.bag.add(b); const up = !!S.wingDoor; out.push({ geo: d.bag.done(), row: d.row, side: d.side, x: P(zf, 0.55)[0] - 0.02, y: P(zf, 0.6)[1], z: zf - 0.012, len: zf - zr, up });
  }
  return { body: body.done(), doors: out, dispose() { this.body.dispose(); for (const d of this.doors) d.geo.dispose(); } };
}

/**
 * The same for cabs with flat sides, lorries and buses. P: outline of the door as [z, y]; hw: where the side is; sides: which ones have it;
 * room: { y0, y1, z0, z1 } floor, ceiling, back and front of the inside; belt: where the window starts; seats: [x, y, z]; slide: a door that slides back.
 */
export function cutFlat(M, { hw, P, sides = [1, -1], room, belt, seats, slide, step }) {
  const H = planes(P), zs = P.map((p) => p[0]), ys = P.map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), cz = (z0 + z1) / 2, cy = (y0 + y1) / 2, pos = M.geo.attributes.position.array, ix = M.geo.index.array, [V, mix] = reader(M.geo), body = new Bag(M.geo, true), bags = sides.map(() => new Bag(M.geo, false)), GL = { c: GLASS, m: [30, 80, 0, 0] };
  for (let k = 0; k < ix.length; k += 3) {
    const a = ix[k], b = ix[k + 1], c = ix[k + 2], x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, ax = Math.abs(x), za = pos[a * 3 + 2], zb = pos[b * 3 + 2], zc = pos[c * 3 + 2], s = sides.indexOf(x < 0 ? -1 : 1); if (s < 0 || ax < hw - 0.09 || ax > hw + 0.03 || Math.max(za, zb, zc) <= z0 || Math.min(za, zb, zc) >= z1) { body.ix.push(a, b, c); continue; }
    const rest = [], In = clip([V(a), V(b), V(c)], H, rest, mix); if (!In) { body.ix.push(a, b, c); continue; } bags[s].fan(In); const y = In.reduce((q, v) => q + v.y, 0) / In.length; if (y > belt && Math.abs(ax - hw) < 0.002) { const up = clip(In, [[0, 1, -belt]], [], mix); if (up) bags[s].fan(up, true, GL); } for (const Q of rest) body.fan(Q);
  }
  const b = new MeshBuf(), X = hw - 0.08, n = P.length, r = room; face(b, [[X, r.y0, r.z1], [-X, r.y0, r.z1], [-X, r.y0, r.z0], [X, r.y0, r.z0]], MAT.under, [0, 1, 0]); face(b, [[X, r.y1, r.zr ?? r.z1], [-X, r.y1, r.zr ?? r.z1], [-X, r.y1, r.z0], [X, r.y1, r.z0]], LINING, [0, -1, 0]); face(b, [[X, r.y0, r.z0], [-X, r.y0, r.z0], [-X, r.y1, r.z0], [X, r.y1, r.z0]], CARD, [0, 0, 1]); face(b, [[X, r.y0, r.z1], [-X, r.y0, r.z1], [-X, r.yf ?? belt, r.z1], [X, r.yf ?? belt, r.z1]], MAT.trim, [0, 0, -1]);
  for (const s of [1, -1]) { const has = sides.includes(s), wall = (a, e, l, h) => { if (a - e > 0.01 && h - l > 0.01) face(b, [[s * X, l, a], [s * X, l, e], [s * X, h, e], [s * X, h, a]], CARD, [-s, 0, 0]); }; if (!has) { wall(r.z1, r.z0, r.y0, r.y1); continue; } wall(r.z1, z1, r.y0, belt); wall(z0, r.z0, r.y0, r.y1); wall(z1, z0, y1, r.y1); for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; face(b, [[s * (hw - 0.002), p[1], p[0]], [s * (hw - 0.002), q[1], q[0]], [s * X, q[1], q[0]], [s * X, p[1], p[0]]], MAT.trim, [0, cy - (p[1] + q[1]) / 2, cz - (p[0] + q[0]) / 2]); } }
  for (const [x, y, z] of seats) { b.rbox(x, y + 0.08, z + 0.1, 0.25, 0.08, 0.27, 0.05, MAT.seat); b.at(x, y + 0.1, z - 0.17, () => { b.rbox(0, 0.3, 0, 0.25, 0.32, 0.07, 0.05, MAT.seat, { tx: 0.86 }); b.rbox(0, 0.68, 0, 0.12, 0.08, 0.05, 0.03, MAT.seat); }, -0.2); if (y - r.y0 > 0.05) b.box(x, (r.y0 + y) / 2, z + 0.06, 0.2, (y - r.y0) / 2, 0.2, MAT.under); }
  { const [x, y, z] = seats[0]; cabin(b, { x, y, z: Math.min(z, r.z1 - 1.0), half: X - 0.01, rows: 0 }); } if (step) for (const s of sides) b.box(s * (hw - 0.25), step, cz, 0.2, 0.03, (z1 - z0) / 2 - 0.03, MAT.dark); body.add(b);
  return { body: body.done(), doors: sides.map((s, i) => { const d = new MeshBuf(), I = hw - 0.055, sm = P.map(([z, y]) => [z + Math.sign(cz - z) * 0.004, y + Math.sign(cy - y) * 0.004]); for (let k = 0; k < n; k++) { const p = sm[k], q = sm[(k + 1) % n]; face(d, [[s * hw, p[1], p[0]], [s * hw, q[1], q[0]], [s * I, q[1], q[0]], [s * I, p[1], p[0]]], slide ? MAT.trim : MAT.paint, [0, (p[1] + q[1]) / 2 - cy, (p[0] + q[0]) / 2 - cz]); } if (belt > y0 + 0.1) { face(d, [[s * I, y0, z1], [s * I, y0, z0], [s * I, belt, z0], [s * I, belt, z1]], CARD, [-s, 0, 0]); d.rbox(s * (I - 0.03), belt - 0.22, cz, 0.03, 0.022, 0.22, 0.015, MAT.trim); d.box(s * (I - 0.012), belt - 0.1, z1 - 0.2, 0.012, 0.012, 0.05, MAT.chrome); } bags[i].add(d); return { geo: bags[i].done(), row: 0, side: s, x: hw, y: belt, z: z1, len: z1 - z0, slide }; }), dispose() { this.body.dispose(); for (const d of this.doors) d.geo.dispose(); } };
}
