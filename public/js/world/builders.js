// Growable vertex buffers and the local-frame helpers used to author buildings.
import * as THREE from 'three';
import { FACADES, FID, GROUNDS, GID } from '../render/textures.js';

/** A position + heading on the map. +z of the frame is the building's front. */
export class Frame {
  constructor(x, z, ang = 0, y = 0) { this.x = x; this.z = z; this.ang = ang; this.y = y; this.c = Math.cos(ang); this.s = Math.sin(ang); }
  X(a, b) { return this.x + a * this.c - b * this.s; }
  Z(a, b) { return this.z + a * this.s + b * this.c; }
  child(a, b, ang = 0, y = 0) { return new Frame(this.X(a, b), this.Z(a, b), this.ang + ang, this.y + y); }
}

const sr = (v) => v; // tints are authored in linear space

/** Walls and roofs that use the facade texture array. */
export class FacadeBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.f = []; this.ix = []; this.v = 0; }
  quad(P, nx, ny, nz, uv, layer, tint, seed, hb) {
    const { p, n, u, t, f, ix } = this;
    for (let i = 0; i < 4; i++) {
      p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); n.push(nx, ny, nz); u.push(uv[i * 2], uv[i * 2 + 1]);
      t.push(tint[0], tint[1], tint[2]); f.push(layer, seed, P[i * 3 + 1] - hb, 0);
    }
    const v = this.v; ix.push(v, v + 1, v + 2, v, v + 2, v + 3); this.v += 4;
  }
  tri(P, nx, ny, nz, uv, layer, tint, seed, hb) {
    for (let i = 0; i < 3; i++) { this.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); this.n.push(nx, ny, nz); this.u.push(uv[i * 2], uv[i * 2 + 1]); this.t.push(...tint); this.f.push(layer, seed, P[i * 3 + 1] - hb, 0); }
    this.ix.push(this.v, this.v + 1, this.v + 2); this.v += 3;
  }
  /** Vertical wall from (ax,az) to (bx,bz) in frame F, left to right as seen from outside. */
  wall(F, ax, az, bx, bz, y0, y1, name, tint, seed = 0.5, uv) {
    const A = FACADES[name], L = Math.hypot(bx - ax, bz - az), H = y1 - y0;
    let U, V;
    if (uv) [U, V] = uv; else if (A[0]) { U = Math.max(1, Math.round(L / (A[2] / A[0]))) / A[0]; V = Math.max(1, Math.round(H / (A[3] / A[1]))) / A[1]; } else { U = L / A[2]; V = H / A[3]; }
    const X0 = F.X(ax, az), Z0 = F.Z(ax, az), X1 = F.X(bx, bz), Z1 = F.Z(bx, bz), dx = (X1 - X0) / L, dz = (Z1 - Z0) / L, Y0 = F.y + y0, Y1 = F.y + y1;
    this.quad([X0, Y0, Z0, X1, Y0, Z1, X1, Y1, Z1, X0, Y1, Z0], -dz, 0, dx, [0, 0, U, 0, U, V, 0, V], FID[name], tint, seed, F.y);
  }
  /** Four walls of a box centred on (cx,cz) with half sizes a,b. */
  walls(F, cx, cz, a, b, y0, y1, name, tint, seed, skip = '') {
    if (!skip.includes('n')) this.wall(F, cx + a, cz - b, cx - a, cz - b, y0, y1, name, tint, seed + 0.11);
    if (!skip.includes('w')) this.wall(F, cx - a, cz - b, cx - a, cz + b, y0, y1, name, tint, seed + 0.23);
    if (!skip.includes('s')) this.wall(F, cx - a, cz + b, cx + a, cz + b, y0, y1, name, tint, seed + 0.37);
    if (!skip.includes('e')) this.wall(F, cx + a, cz + b, cx + a, cz - b, y0, y1, name, tint, seed + 0.49);
  }
  /** Horizontal quad facing up. */
  flat(F, cx, cz, a, b, y, name, tint, seed = 0.5) {
    const A = FACADES[name], Y = F.y + y;
    this.quad([F.X(cx - a, cz - b), Y, F.Z(cx - a, cz - b), F.X(cx - a, cz + b), Y, F.Z(cx - a, cz + b), F.X(cx + a, cz + b), Y, F.Z(cx + a, cz + b), F.X(cx + a, cz - b), Y, F.Z(cx + a, cz - b)],
      0, 1, 0, [0, 0, 0, 2 * b / A[3], 2 * a / A[2], 2 * b / A[3], 2 * a / A[2], 0], FID[name], tint, seed, F.y - 30);
  }
  /** Arbitrary sloped quad given four local corners [x,y,z]*4, counter-clockwise from outside. */
  slope(F, q, name, tint, seed = 0.5) {
    const A = FACADES[name], P = []; for (let i = 0; i < 4; i++) P.push(F.X(q[i * 3], q[i * 3 + 2]), F.y + q[i * 3 + 1], F.Z(q[i * 3], q[i * 3 + 2]));
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[9] - P[0], vy = P[10] - P[1], vz = P[11] - P[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = Math.hypot(ux, uy, uz) / A[2], V = Math.hypot(vx, vy, vz) / A[3];
    this.quad(P, nx, ny, nz, [0, 0, U, 0, U, V, 0, V], FID[name], tint, seed, F.y - 30);
  }
  /** Pitched roof. ridge along x (axis 'x') or z. */
  gable(F, cx, cz, a, b, y, h, over, axis, name, tint, wallName, wallTint) {
    const A = a + over, B = b + over, y0 = y - (axis === 'x' ? over * h / b : over * h / a);
    if (axis === 'x') {
      this.slope(F, [cx - A, y0, cz + B, cx + A, y0, cz + B, cx + A, y + h, cz, cx - A, y + h, cz], name, tint);
      this.slope(F, [cx + A, y0, cz - B, cx - A, y0, cz - B, cx - A, y + h, cz, cx + A, y + h, cz], name, tint);
      this.gend(F, [cx + a, cz + b, cx + a, cz - b, cx + a, cz], y, h, wallName, wallTint); this.gend(F, [cx - a, cz - b, cx - a, cz + b, cx - a, cz], y, h, wallName, wallTint);
    } else {
      this.slope(F, [cx + A, y0, cz + B, cx + A, y0, cz - B, cx, y + h, cz - B, cx, y + h, cz + B], name, tint);
      this.slope(F, [cx - A, y0, cz - B, cx - A, y0, cz + B, cx, y + h, cz + B, cx, y + h, cz - B], name, tint);
      this.gend(F, [cx - a, cz + b, cx + a, cz + b, cx, cz + b], y, h, wallName, wallTint); this.gend(F, [cx + a, cz - b, cx - a, cz - b, cx, cz - b], y, h, wallName, wallTint);
    }
  }
  gend(F, q, y, h, name, tint) {
    const X0 = F.X(q[0], q[1]), Z0 = F.Z(q[0], q[1]), X1 = F.X(q[2], q[3]), Z1 = F.Z(q[2], q[3]), Xm = F.X(q[4], q[5]), Zm = F.Z(q[4], q[5]), L = Math.hypot(X1 - X0, Z1 - Z0), A = FACADES[name];
    this.tri([X0, F.y + y, Z0, X1, F.y + y, Z1, Xm, F.y + y + h, Zm], -(Z1 - Z0) / L, 0, (X1 - X0) / L, [0, 0, L / A[2], 0, L / A[2] / 2, h / A[3]], FID[name], tint, 0.5, F.y);
  }
  hip(F, cx, cz, a, b, y, h, over, name, tint) {
    const A = a + over, B = b + over, r = Math.max(0, A - B), q = Math.max(0, B - A), y0 = y - over * h / Math.min(a, b);
    this.slope(F, [cx - A, y0, cz + B, cx + A, y0, cz + B, cx + r, y + h, cz + q, cx - r, y + h, cz + q], name, tint);
    this.slope(F, [cx + A, y0, cz - B, cx - A, y0, cz - B, cx - r, y + h, cz - q, cx + r, y + h, cz - q], name, tint);
    this.slope(F, [cx + A, y0, cz + B, cx + A, y0, cz - B, cx + r, y + h, cz - q, cx + r, y + h, cz + q], name, tint);
    this.slope(F, [cx - A, y0, cz - B, cx - A, y0, cz + B, cx - r, y + h, cz + q, cx - r, y + h, cz - q], name, tint);
  }
  geometry() { return geo(this, [['aTint', this.t, 3], ['aF', this.f, 4]]); }
}

/** Vertex-coloured solids: trim, machinery, poles, awnings. Also used for glowing tubes. */
export class SolidBuf {
  constructor() { this.p = []; this.n = []; this.t = []; this.ix = []; this.v = 0; }
  quadP(P, col) {
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[9] - P[0], vy = P[10] - P[1], vz = P[11] - P[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let i = 0; i < 4; i++) { this.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); this.n.push(nx, ny, nz); this.t.push(col[0], col[1], col[2]); }
    const v = this.v; this.ix.push(v, v + 1, v + 2, v, v + 2, v + 3); this.v += 4;
  }
  quad(F, q, col) { const P = []; for (let i = 0; i < 4; i++) P.push(F.X(q[i * 3], q[i * 3 + 2]), F.y + q[i * 3 + 1], F.Z(q[i * 3], q[i * 3 + 2])); this.quadP(P, col); }
  /** Box centred at (cx, cz) spanning y0..y1, half sizes a,b. bot adds an underside. */
  box(F, cx, cz, a, b, y0, y1, col, bot = false) {
    const x0 = cx - a, x1 = cx + a, z0 = cz - b, z1 = cz + b;
    this.quad(F, [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], col); this.quad(F, [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], col);
    this.quad(F, [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], col); this.quad(F, [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], col);
    this.quad(F, [x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0], col);
    if (bot) this.quad(F, [x0, y0, z1, x0, y0, z0, x1, y0, z0, x1, y0, z1], col);
  }
  /** Vertical cylinder or cone frustum. */
  cyl(F, cx, cz, r0, r1, y0, y1, seg, col, cap = true) {
    const base = this.v, X = F.X(cx, cz), Z = F.Z(cx, cz), sl = (r0 - r1) / Math.max(0.01, y1 - y0), nl = Math.hypot(1, sl);
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.p.push(X + c * r0, F.y + y0, Z + s * r0, X + c * r1, F.y + y1, Z + s * r1); this.n.push(c / nl, sl / nl, s / nl, c / nl, sl / nl, s / nl); this.t.push(...col, ...col); }
    for (let i = 0; i < seg; i++) { const a = base + i * 2; this.ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.v += (seg + 1) * 2;
    if (cap && r1 > 0.01) { const c0 = this.v; this.p.push(X, F.y + y1, Z); this.n.push(0, 1, 0); this.t.push(...col); for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; this.p.push(X + Math.cos(t) * r1, F.y + y1, Z + Math.sin(t) * r1); this.n.push(0, 1, 0); this.t.push(...col); } for (let i = 0; i < seg; i++) this.ix.push(c0, c0 + i + 2, c0 + i + 1); this.v += seg + 2; }
  }
  /** Beam between two local points. */
  beam(F, x0, y0, z0, x1, y1, z1, r, col) {
    const A = [F.X(x0, z0), F.y + y0, F.Z(x0, z0)], B = [F.X(x1, z1), F.y + y1, F.Z(x1, z1)];
    let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let ux = Math.abs(dy) > 0.9 ? 1 : 0, uy = Math.abs(dy) > 0.9 ? 0 : 1, uz = 0;
    let rx = dy * uz - dz * uy, ry = dz * ux - dx * uz, rz = dx * uy - dy * ux; const rl = Math.hypot(rx, ry, rz) || 1; rx = rx / rl * r; ry = ry / rl * r; rz = rz / rl * r;
    ux = (ry * dz - rz * dy); uy = (rz * dx - rx * dz); uz = (rx * dy - ry * dx);
    const c = (P, a, b) => [P[0] + rx * a + ux * b, P[1] + ry * a + uy * b, P[2] + rz * a + uz * b];
    const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [a, b] = k[i], [c2, d] = k[(i + 1) % 4]; this.quadP([...c(A, a, b), ...c(B, a, b), ...c(B, c2, d), ...c(A, c2, d)], col); }
  }
  geometry() { return geo(this, [['color', this.t, 3]]); }
}

/** Everything indoors: colours times a picture atlas, lit by the room's own lamps. g: how much lamp light a surface shows. */
export class RoomBuf extends SolidBuf {
  constructor() { super(); this.u = []; this.gl = []; this.g = 0.62; }
  pad() { while (this.gl.length < this.v) { this.gl.push(this.g); this.u.push(0.984, 0.985); } }
  quadP(P, col) { this.pad(); super.quadP(P, col); this.pad(); }
  /** Runs f with another lamp level. */
  lit(g, f) { this.pad(); const o = this.g; this.g = g; f(this); this.pad(); this.g = o; }
  /** Quad with a picture: four local corners from bottom left as seen from the front. */
  texq(F, q, uv, col = WHITE, g = this.g) { this.pad(); const n = this.gl.length, o = this.g; this.g = g; this.quad(F, q, col); this.g = o; const U = [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]]; for (let i = 0; i < 8; i++) this.u[n * 2 + i] = U[i]; }
  /** Upright picture facing the frame's +z. */
  tex(F, cx, cy, z, w, h, uv, col, g) { this.texq(F, [cx - w / 2, cy - h / 2, z, cx + w / 2, cy - h / 2, z, cx + w / 2, cy + h / 2, z, cx - w / 2, cy + h / 2, z], uv, col, g); }
  /** Wall from (ax,az) to (bx,bz), left to right as seen from inside, a little darker towards the floor. */
  wall(F, ax, az, bx, bz, y0, y1, col) { const c0 = this.t.length; this.quad(F, [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], col); if (y0 < 0.6) for (let i = 0; i < 6; i++) this.t[c0 + i] *= 0.7; }
  /** Glowing panel facing down, and a lit window facing +z. */
  lamp(F, cx, cz, a, b, y, col = LAMP) { this.lit(3.2, () => this.quad(F, [cx - a, y, cz + b, cx - a, y, cz - b, cx + a, y, cz - b, cx + a, y, cz + b], col)); }
  lamp2(F, cx, z, w, h, y0, y1 = y0 + h, col = LAMP) { this.lit(1.7, () => this.quad(F, [cx - w / 2, y0, z, cx + w / 2, y0, z, cx + w / 2, y1, z, cx - w / 2, y1, z], col)); }
  geometry() { this.pad(); return geo(this, [['color', this.t, 3], ['aG', this.gl, 1]]); }
}
const LAMP = [1, 0.93, 0.8];

/** Atlas-textured quads for shop signs and billboards. */
export class SignBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.ix = []; this.v = 0; }
  /** Sign board facing the frame's +z, centred at (cx, cy). */
  put(F, cx, cy, z, w, h, uv, flip = false) {
    const a = w / 2, s = flip ? -1 : 1, X0 = F.X(cx - a * s, z), Z0 = F.Z(cx - a * s, z), X1 = F.X(cx + a * s, z), Z1 = F.Z(cx + a * s, z), y0 = F.y + cy - h / 2, y1 = F.y + cy + h / 2;
    const L = Math.hypot(X1 - X0, Z1 - Z0), nx = -(Z1 - Z0) / L, nz = (X1 - X0) / L;
    this.p.push(X0, y0, Z0, X1, y0, Z1, X1, y1, Z1, X0, y1, Z0); for (let i = 0; i < 4; i++) this.n.push(nx, 0, nz);
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    const v = this.v; this.ix.push(v, v + 1, v + 2, v, v + 2, v + 3); this.v += 4;
  }
  geometry() { return geo(this, []); }
}

/** Flat paving that uses the ground texture array. */
export class GroundBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.l = []; this.ix = []; this.v = 0; }
  vert(x, y, z, u, v, layer, tint, nx = 0, ny = 1, nz = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.t.push(tint[0], tint[1], tint[2]); this.l.push(layer); return this.v++; }
  /** Surface patch in a frame, texture in metres. */
  rect(F, x0, z0, x1, z1, y, name, tint = WHITE, rot = false) {
    const s = 1 / GROUNDS[name], L = GID[name], Y = F.y + y, uv = (a, b) => (rot ? [b * s, a * s] : [a * s, b * s]);
    const q = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([a, b]) => this.vert(F.X(a, b), Y, F.Z(a, b), ...uv(a, b), L, tint));
    this.ix.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  /** Road strip across width w from (x0,z0) to (x1,z1): u across, v along. */
  strip(x0, y0, z0, x1, y1, z1, w, name, v0 = 0, tint = WHITE) {
    const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L * w / 2, nz = (x1 - x0) / L * w / 2, s = 1 / GROUNDS[name], l = GID[name], v1 = v0 + L * s;
    const a = this.vert(x0 - nx, y0, z0 - nz, 0, v0, l, tint), b = this.vert(x0 + nx, y0, z0 + nz, 1, v0, l, tint), c = this.vert(x1 + nx, y1, z1 + nz, 1, v1, l, tint), d = this.vert(x1 - nx, y1, z1 - nz, 0, v1, l, tint);
    this.ix.push(a, b, c, a, c, d); return v1;
  }
  /** Short vertical face, used for kerbs. */
  kerb(F, x0, z0, x1, z1, y0, y1, tint = KERB) {
    const X0 = F.X(x0, z0), Z0 = F.Z(x0, z0), X1 = F.X(x1, z1), Z1 = F.Z(x1, z1), L = Math.hypot(X1 - X0, Z1 - Z0), nx = -(Z1 - Z0) / L, nz = (X1 - X0) / L, l = GID.concrete;
    const a = this.vert(X0, F.y + y0, Z0, 0, 0, l, tint, nx, 0, nz), b = this.vert(X1, F.y + y0, Z1, L * 0.1, 0, l, tint, nx, 0, nz), c = this.vert(X1, F.y + y1, Z1, L * 0.1, 0.05, l, tint, nx, 0, nz), d = this.vert(X0, F.y + y1, Z0, 0, 0.05, l, tint, nx, 0, nz);
    this.ix.push(a, b, c, a, c, d);
  }
  disc(x, y, z, r, seg, name, tint = WHITE) {
    const s = 1 / GROUNDS[name], l = GID[name], c = this.vert(x, y, z, x * s, z * s, l, tint), first = this.v;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; this.vert(X, y, Z, X * s, Z * s, l, tint); }
    for (let i = 0; i < seg; i++) this.ix.push(c, first + i + 1, first + i);
  }
  geometry() { return geo(this, [['aTint', this.t, 3], ['aL', this.l, 1]]); }
}
export const WHITE = [1, 1, 1], KERB = [0.8, 0.8, 0.78];

function geo(b, extra) {
  if (!b.v) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
  if (b.u) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.u), 2));
  for (const [k, a, n] of extra) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
  g.setIndex(b.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.ix), 1) : new THREE.BufferAttribute(new Uint16Array(b.ix), 1));
  return g;
}
