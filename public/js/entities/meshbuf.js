// Mesh builder for machines: cars, bikes, boats, aircraft and guns.
// Every vertex carries a tint, a paint slot, roughness, metalness and a lamp id,
// so a whole vehicle is a single draw call with a single material.
import * as THREE from 'three';
import { lin } from '../world/buildings.js';

/** k: 0 fixed colour, 1 main paint, 2 second paint. l: lamp id (see LAMP). liv: samples the livery atlas. */
export const mk = (c, r, m, k = 0, l = 0, liv = 0) => ({ c: typeof c === 'string' ? lin(c) : c, r, m, k, l, liv });
export const LAMP = { none: 0, head: 1, tail: 2, left: 3, right: 4, rev: 5, sirenA: 6, sirenB: 7, always: 8, night: 9, drl: 10, neon: 11 };
export const MAT = {
  paint: mk([1, 1, 1], 0.3, 0.4, 1), paint2: mk([1, 1, 1], 0.3, 0.4, 2), black: mk('#0d0e10', 0.22, 0.1), trim: mk('#17181b', 0.72, 0), under: mk('#08080a', 0.95, 0), chrome: mk('#d9dde2', 0.12, 1), steel: mk('#8d9299', 0.38, 0.9), dark: mk('#33363b', 0.45, 0.8),
  glass: mk('#1b242b', 0.05, 0.55), glassL: mk('#5a7480', 0.05, 0.5), lens: mk('#c9d2d8', 0.12, 0.7), smoked: mk('#3a0d10', 0.12, 0.35), rubber: mk('#111113', 0.9, 0), seat: mk('#2a2624', 0.8, 0), tan: mk('#a06a3c', 0.7, 0), red: mk('#a81c1c', 0.6, 0), wood: mk('#8a5a34', 0.6, 0), carbon: mk('#1a1b1e', 0.32, 0.35), gold: mk('#c99a3c', 0.25, 1), copper: mk('#a8653c', 0.35, 0.9), white: mk('#e9e9e4', 0.45, 0), alu: mk('#b8bcc2', 0.3, 0.95), olive: mk('#4d5338', 0.85, 0.05), yellow: mk('#e5b019', 0.5, 0), orange: mk('#e2641c', 0.5, 0),
  head: mk([0.62, 0.6, 0.55], 0.12, 0.5, 0, 1), xenon: mk([0.5, 0.56, 0.62], 0.12, 0.5, 0, 1), yellowHead: mk([0.8, 0.6, 0.2], 0.12, 0.4, 0, 1), tail: mk([0.5, 0.01, 0.014], 0.14, 0.15, 0, 2), rev: mk([0.6, 0.62, 0.64], 0.2, 0.3, 0, 5), drl: mk([0.75, 0.82, 0.9], 0.2, 0.2, 0, 10), sirenA: mk([0.75, 0.02, 0.03], 0.2, 0.1, 0, 6), sirenB: mk([0.02, 0.08, 0.8], 0.2, 0.1, 0, 7), taxi: mk([1, 0.78, 0.25], 0.4, 0, 0, 9), amber: mk([0.95, 0.42, 0.03], 0.25, 0.1, 0, 8),
};
const L = mk([0.9, 0.36, 0.04], 0.2, 0.2, 0, 3), R = mk([0.9, 0.36, 0.04], 0.2, 0.2, 0, 4); L.mir = R; R.mir = L; MAT.ind = L; MAT.indR = R;
MAT.livery = mk([1, 1, 1], 0.45, 0.05, 0, 0, 1); MAT.liveryP = mk([1, 1, 1], 0.32, 0.3, 1, 0, 1); MAT.liveryQ = mk([1, 1, 1], 0.32, 0.3, 2, 0, 1);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class MeshBuf {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.u = []; this.ix = []; this.v = 0; this.stack = []; this.M = null; this.mirror = false; }
  /** Run f with an extra transform applied. */
  at(x, y, z, f, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    const old = this.M; this.M = old ? old.clone().multiply(m) : m; f(this); this.M = old; return this;
  }
  /** Run f twice: as is, and mirrored left to right. */
  both(f) { f(this, 1); const o = this.mirror; this.mirror = !o; f(this, -1); this.mirror = o; return this; }
  vert(P, N, mat, u = 0, v = 0) {
    let [x, y, z] = P, [a, b, c] = N; const M = this.M;
    if (M) { const e = M.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; const sx = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, sy = e[4] ** 2 + e[5] ** 2 + e[6] ** 2, sz = e[8] ** 2 + e[9] ** 2 + e[10] ** 2; a /= sx; b /= sy; c /= sz; const A = e[0] * a + e[4] * b + e[8] * c, B = e[1] * a + e[5] * b + e[9] * c, C = e[2] * a + e[6] * b + e[10] * c, l = Math.hypot(A, B, C) || 1; x = X; y = Y; z = Z; a = A / l; b = B / l; c = C / l; }
    if (this.mirror) { x = -x; a = -a; if (mat.mir) mat = mat.mir; }
    this.p.push(x, y, z); this.n.push(a, b, c); this.c.push(mat.c[0], mat.c[1], mat.c[2], mat.k / 3); this.m.push(mat.r, mat.m, mat.l / 16, mat.liv ? 1 : 0); this.u.push(u, v); return this.v++;
  }
  tri(a, b, c) { if (this.mirror) this.ix.push(a, c, b); else this.ix.push(a, b, c); }
  /** Smooth surface through a grid of points G[i][j]. mat may be a function(i, j) per cell; null cells are skipped. */
  patch(G, mat, o = {}) {
    const nu = G.length, nv = G[0].length, N = G.map((r) => r.map(() => [0, 0, 0])), fl = o.flip ? -1 : 1;
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const a = G[i][j], b = G[i + 1][j], c = G[i + 1][j + 1], d = G[i][j + 1], k = cross(sub(c, a), sub(d, b)); for (const [p, q] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { const t = N[p][q]; t[0] += k[0] * fl; t[1] += k[1] * fl; t[2] += k[2] * fl; }
    }
    if (o.wrapU) for (let j = 0; j < nv; j++) { const a = N[0][j], b = N[nu - 1][j]; for (let e = 0; e < 3; e++) a[e] = b[e] = a[e] + b[e]; }
    if (o.wrapV) for (let i = 0; i < nu; i++) { const a = N[i][0], b = N[i][nv - 1]; for (let e = 0; e < 3; e++) a[e] = b[e] = a[e] + b[e]; }
    if (o.fuse) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) if (Math.abs(G[i][j][0]) < 1e-4) N[i][j][0] = 0; // centre line of a mirrored shell
    const fn = typeof mat === 'function', seen = new Map();
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const m = fn ? mat(i, j) : mat; if (!m) continue; let g = seen.get(m); if (!g) seen.set(m, (g = new Int32Array(nu * nv).fill(-1)));
      const id = (p, q) => { const k = p * nv + q; if (g[k] < 0) g[k] = this.vert(G[p][q], norm(N[p][q]), m, o.uv ? o.uv[0] + (o.uv[2] - o.uv[0]) * p / (nu - 1) : 0, o.uv ? o.uv[1] + (o.uv[3] - o.uv[1]) * q / (nv - 1) : 0); return g[k]; };
      const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1); if (o.flip) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
    }
    return this;
  }
  /** Flat polygon (convex), counter-clockwise seen from outside. */
  poly(P, mat, uv) { const n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))); const id = P.map((p, i) => this.vert(p, n, mat, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0)); for (let i = 1; i < P.length - 1; i++) this.tri(id[0], id[i], id[i + 1]); return this; }
  /** Box by centre and half sizes; tx/tz shrink the top. bev adds a small chamfer on the vertical and top edges. */
  box(x, y, z, a, b, c, mat, o = {}) {
    const tx = o.tx ?? 1, tz = o.tz ?? 1, oz = o.oz || 0, ox = o.ox || 0, q = (i, j, k) => [x + i * a * (j > 0 ? tx : 1) + (j > 0 ? ox : 0), y + j * b, z + k * c * (j > 0 ? tz : 1) + (j > 0 ? oz : 0)]; const s = o.skip || '';
    if (o.bev) { const e = Math.min(o.bev, a * 0.9, b * 0.9, c * 0.9); return this.rbox(x, y, z, a, b, c, e, mat, o); }
    if (!s.includes('f')) this.poly([q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1)], mat, o.uv); if (!s.includes('b')) this.poly([q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1)], mat, o.uv); if (!s.includes('l')) this.poly([q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1)], mat, o.uv); if (!s.includes('r')) this.poly([q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1)], mat, o.uv);
    if (!s.includes('t')) this.poly([q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1)], mat); if (!s.includes('u')) this.poly([q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1)], mat); return this;
  }
  /** Box with chamfered edges. */
  rbox(x, y, z, a, b, c, e, mat, o = {}) {
    const tx = o.tx ?? 1, tz = o.tz ?? 1, ring = (h, i) => { const kx = h > y ? tx : 1, kz = h > y ? tz : 1, oz = h > y ? o.oz || 0 : 0, A = a * kx - i, C = c * kz - i, r = e; return [[A - r, C], [A, C - r], [A, -C + r], [A - r, -C], [-A + r, -C], [-A, -C + r], [-A, C - r], [-A + r, C]].map(([p, q]) => [x + p, h, z + q + oz]); };
    const R = [ring(y - b, e), ring(y - b + e, 0), ring(y + b - e, 0), ring(y + b, e)];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.poly([R[k][j], R[k][i], R[k + 1][i], R[k + 1][j]].reverse(), mat); }
    this.poly(R[3], mat); this.poly(R[0].slice().reverse(), mat); return this;
  }
  /** Tube through points; r is a radius or an array of radii. */
  tube(P, r, seg, mat, o = {}) {
    const n = P.length, rad = (i) => (typeof r === 'number' ? r : r[Math.min(i, r.length - 1)]), G = []; let up = null;
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], d = norm(o.closed ? sub(P[(i + 1) % (n - 1)], P[(i - 1 + n - 1) % (n - 1)]) : sub(b, a)); if (!up) up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const s = norm(cross(d, up)); up = norm(cross(s, d)); const row = []; for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2 + (o.twist || 0), c = Math.cos(t) * rad(i) * (o.sx || 1), q = Math.sin(t) * rad(i) * (o.sy || 1); row.push([P[i][0] + s[0] * c + up[0] * q, P[i][1] + s[1] * c + up[1] * q, P[i][2] + s[2] * c + up[2] * q]); } G.push(row);
    }
    if (o.hard) { for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) this.poly([G[i][k], G[i + 1][k], G[i + 1][k + 1], G[i][k + 1]], mat); } else this.patch(G, mat, { wrapV: true });
    if (!o.open && !o.closed) { if (rad(0) > 1e-4) this.poly(G[0].slice(0, seg), o.cap || mat); if (rad(n - 1) > 1e-4) this.poly(G[n - 1].slice(0, seg).reverse(), o.cap || mat); } return this;
  }
  cyl(a, b, r0, r1, seg, mat, o) { return this.tube([a, b], [r0, r1], seg, mat, o); }
  /** Superellipsoid: e = 1 round, smaller = boxier. */
  ball(x, y, z, a, b, c, mat, o = {}) {
    const nu = o.nu || 12, nv = o.nv || 8, e = o.e || 1, f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e), G = []; const v0 = o.v0 ?? -1, v1 = o.v1 ?? 1;
    for (let i = 0; i <= nu; i++) { const t = i / nu * Math.PI * 2, row = []; for (let j = 0; j <= nv; j++) { const q = (v0 + (v1 - v0) * j / nv) * Math.PI / 2; row.push([x + a * f(Math.cos(q)) * f(Math.cos(t)), y + b * f(Math.sin(q)), z + c * f(Math.cos(q)) * f(Math.sin(t))]); } G.push(row); }
    return this.patch(G, mat, { wrapU: true, flip: true });
  }
  /** Ring in the plane facing +z (or +x with ax). */
  torus(x, y, z, R, r, mat, o = {}) { const nu = o.nu || 18, P = []; for (let i = 0; i <= nu; i++) { const t = (o.a0 || 0) + ((o.a1 ?? Math.PI * 2) - (o.a0 || 0)) * i / nu; P.push(o.ax === 'x' ? [x, y + Math.sin(t) * R, z + Math.cos(t) * R] : o.ax === 'y' ? [x + Math.cos(t) * R, y, z + Math.sin(t) * R] : [x + Math.cos(t) * R, y + Math.sin(t) * R, z]); } return this.tube(P, r, o.seg || 6, mat, { closed: o.a1 === undefined, sx: o.sx, sy: o.sy }); }
  /** Disc facing +z by default, or along any normal. */
  disc(x, y, z, r, mat, seg = 14, d = [0, 0, 1], sy = 1) { const u = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), w = cross(d, u), P = []; for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r * sy; P.push([x + u[0] * c + w[0] * s, y + u[1] * c + w[1] * s, z + u[2] * c + w[2] * s]); } return this.poly(P, mat); }
  /** 2D outline [z, y] extruded across x from x0 to x1, optional chamfer. Outline runs counter-clockwise seen from +x. */
  extrude(pts, x0, x1, mat, o = {}) {
    let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; } const P = A < 0 ? pts : pts.slice().reverse(); // clockwise in (z,y) = counter-clockwise from +x
    const b = o.bev || 0, n = P.length, inset = b ? P.map((p, i) => { const a = P[(i - 1 + n) % n], c = P[(i + 1) % n], d0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, d1 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, n0 = [(p[1] - a[1]) / d0, -(p[0] - a[0]) / d0], n1 = [(c[1] - p[1]) / d1, -(c[0] - p[0]) / d1]; let k = 1 + n0[0] * n1[0] + n0[1] * n1[1]; k = b / Math.max(0.35, k); return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k]; }) : P;
    const xs = b ? [[x1, inset], [x1 - b, P], [x0 + b, P], [x0, inset]] : [[x1, P], [x0, P]];
    for (let k = 0; k < xs.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [X, a] = xs[k], [Y, c] = xs[k + 1]; this.poly([[X, a[i][1], a[i][0]], [X, a[j][1], a[j][0]], [Y, c[j][1], c[j][0]], [Y, c[i][1], c[i][0]]].reverse(), mat); }
    const tri = earcut(inset); const cap = (X, s, mt) => { const id = inset.map((p) => this.vert([X, p[1], p[0]], [s, 0, 0], mt)); for (const t of tri) if (s > 0) this.tri(id[t[0]], id[t[1]], id[t[2]]); else this.tri(id[t[0]], id[t[2]], id[t[1]]); }; cap(x1, 1, o.side || mat); cap(x0, -1, o.side || mat); return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.v, u8 = (a) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(a[i] * 255))); return o; };
    const nn = new Int8Array(n * 4); for (let i = 0; i < n; i++) { nn[i * 4] = Math.round(this.n[i * 3] * 127); nn[i * 4 + 1] = Math.round(this.n[i * 3 + 1] * 127); nn[i * 4 + 2] = Math.round(this.n[i * 3 + 2] * 127); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(u8(this.c.map((v, i) => (i % 4 === 3 ? v : Math.sqrt(Math.max(0, v))))), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(u8(this.m), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.ix), 1) : new THREE.BufferAttribute(new Uint16Array(this.ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** Small ear clipper for simple outlines given clockwise in (z, y). Returns index triples, counter-clockwise from +x. */
function earcut(P) {
  const id = P.map((_, i) => i), out = [], ar = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[c][0] - P[a][0]) * (P[b][1] - P[a][1]);
  let guard = 0; while (id.length > 3 && guard++ < 2000) { let ok = false; for (let i = 0; i < id.length; i++) { const a = id[(i - 1 + id.length) % id.length], b = id[i], c = id[(i + 1) % id.length]; if (ar(a, b, c) > -1e-12) continue; let clear = true; for (const k of id) if (k !== a && k !== b && k !== c && ar(a, b, k) <= 1e-12 && ar(b, c, k) <= 1e-12 && ar(c, a, k) <= 1e-12) { clear = false; break; } if (!clear) continue; out.push([a, b, c]); id.splice(i, 1); ok = true; break; } if (!ok) { id.splice(0, 1); } }
  if (id.length === 3) out.push([id[0], id[1], id[2]]); return out;
}
/** Monotone cubic through [x, y] points. */
export function curve(pts) {
  const n = pts.length, X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i] || 1e-6));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1]; };
}
