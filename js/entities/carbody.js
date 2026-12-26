// Car bodies. A car is one continuous shell: a wrap-around band (nose, sides,
// tail) that rolls over into the hood and boot, with a glasshouse on top.
// Both are analytic surfaces, so lamps, grilles and vents can be laid on them.
import { MeshBuf, MAT, curve, norm, mk } from './meshbuf.js';
import { clamp, lerp, smooth } from '../core/util.js';
import { LIV } from './vehmat.js';

const Q = Math.PI / 2;

export class Shell {
  constructor(S, lo) {
    this.S = S; this.lo = lo; const L = S.L, hw = (this.hw = S.W / 2); this.zF = L / 2; this.zR = -L / 2; this.axF = L / 2 - S.fo; this.axR = this.axF - S.wb;
    this.aF = { z: this.axF, r: S.rF, R: S.rF + S.gap, n: S.archP, fl: S.flF ?? S.fl, hip: S.hipF }; this.aR = { z: this.axR, r: S.rR, R: S.rR + S.gap, n: S.archP, fl: S.flR ?? S.fl, hip: S.hipR };
    const k = S.H / S.H0, rd = S.ride || 0, sc = (a) => a.map(([t, y]) => [t, y * k + rd]); const base = curve(sc(S.top)); this.lowC = curve(sc(S.low));
    const need = [this.aF, this.aR].map((a) => { const t = (this.zF - a.z) / L; return [t, S.noArch ? 0 : Math.max(0, a.r + a.R + 0.055 - base(t))]; });
    this.top = (t) => { let y = base(t); for (const [c, h] of need) if (h > 0) y += h * Math.exp(-(((t - c) * L / 0.62) ** 2)); if (S.humpF) y += S.humpF * Math.exp(-(((t - need[0][0]) * L / 0.42) ** 2)); if (S.humpR) y += S.humpR * Math.exp(-(((t - need[1][0]) * L / 0.5) ** 2)); return y; };
    this.crown = curve(S.crown); this.plan = curve(S.plan); this.side = curve(S.side); this.face = curve(S.face); this.tail = curve(S.tail); this.zcF = this.zF - S.cF; this.zcR = this.zR + S.cR; this.g = S.gh;
    if (this.g) { const g = this.g; this.roofC = curve(g.roof.map(([t, y]) => [t, y * S.H + rd - (g.crown || 0.04)])); }
    this.b = new MeshBuf();
  }
  t(z) { return (this.zF - z) / this.S.L; }
  Uz(z) { const S = this.S; if (z > this.zcF) return 1 - Math.asin(Math.pow(clamp((z - this.zcF) / S.cF, 0, 1), S.nF / 2)) / Q; if (z < this.zcR) return 2 + Math.asin(Math.pow(clamp((this.zcR - z) / S.cR, 0, 1), S.nR / 2)) / Q; return 1 + (this.zcF - z) / (this.zcF - this.zcR); }
  /** U for a fraction of the half width on the nose (or tail). */
  Ux(f, rear) { const a = Math.acos(Math.pow(clamp(f, 0, 1), (rear ? this.S.nR : this.S.nF) / 2)); return rear ? 2 + a / Q : 1 - a / Q; }
  arch(z) { let y = -1; if (this.S.noArch) return y; for (const a of [this.aF, this.aR]) { const d = Math.abs(z - a.z); if (d <= a.R) y = Math.max(y, a.r + a.R * Math.pow(Math.max(0, 1 - Math.pow(d / a.R, a.n)), 1 / a.n)); } return y; }
  flare(z, y) { let f = 0; if (this.S.noArch) return f; for (const a of [this.aF, this.aR]) { const d = Math.hypot(z - a.z, Math.max(0, y - a.r)) - a.R; if (a.fl) f = Math.max(f, a.fl * Math.exp(-((Math.max(0, d) / (0.06 + a.fl * 0.9)) ** 2)) * (y > a.r * 0.4 ? 1 : 0)); if (a.hip) f += a.hip * Math.exp(-(((z - a.z) / 0.46) ** 2)) * Math.exp(-(((y - a.r - a.R) / 0.24) ** 2)); } return f; }
  base(U) {
    const S = this.S; let sx = 1, sz = 0, z = 0, e = 0;
    if (U < 1) { const a = Q * (1 - Math.max(0, U)); sx = Math.pow(Math.max(0, Math.cos(a)), 2 / S.nF); sz = Math.pow(Math.sin(a), 2 / S.nF); z = this.zcF + S.cF * sz; e = 1; } else if (U <= 2) z = lerp(this.zcF, this.zcR, U - 1); else { const a = Q * Math.min(1, U - 2); sx = Math.pow(Math.max(0, Math.cos(a)), 2 / S.nR); sz = Math.pow(Math.sin(a), 2 / S.nR); z = this.zcR - S.cR * sz; e = -1; }
    return { sx, sz, z, e };
  }
  hCut(U) { const { z } = this.base(U), t = this.t(z), lo = this.lowC(t); return clamp((this.arch(z) - lo) / (this.top(t) - lo), 0, 0.96); }
  /** Point on the band. h runs 0 at the sill to 1 at the shoulder. */
  pt(U, h) {
    const { sx, sz, z, e } = this.base(U), t = this.t(z), lo = this.lowC(t), y = lo + (this.top(t) - lo) * h;
    const x = (this.hw * this.plan(t) - this.side(h) + this.flare(z, y)) * sx; return [x, y, e > 0 ? z - this.face(h) * sz : e < 0 ? z + this.tail(h) * sz : z];
  }
  nrm(U, h) { const e = 0.012, a = this.pt(Math.min(3, U + e), h), b = this.pt(Math.max(0, U - e), h), c = this.pt(U, Math.min(1.02, h + e)), d = this.pt(U, h - e), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; return norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); }
  deckRow(U, f) { const S = this.S, p = this.pt(U, 1), t = this.t(p[2]), x = p[0] * f; let y = p[1] + this.crown(t) * (1 - Math.pow(Math.abs(f), S.crownP)); if (S.dome && t < S.gh.A0) y += S.dome * Math.exp(-((x / (S.domeW || 0.32)) ** 4)) * smooth(0.02, 0.1, t); return [x, y, p[2]]; }
  /** Hood / boot surface at a given x, z. */
  deck(x, z) { const S = this.S; let zz = clamp(z, this.zR + this.tail(1) + 0.002, this.zF - this.face(1) - 0.002), U; if (zz > this.zcF) { const q = clamp((zz - this.zcF) / (S.cF - this.face(1)), 0, 1); U = 1 - Math.asin(Math.pow(q, S.nF / 2)) / Q; } else if (zz < this.zcR) { const q = clamp((this.zcR - zz) / (S.cR - this.tail(1)), 0, 1); U = 2 + Math.asin(Math.pow(q, S.nR / 2)) / Q; } else U = this.Uz(zz); const e = this.pt(U, 1)[0]; const p = this.deckRow(U, clamp(Math.abs(x) / Math.max(e, 0.01), 0, 1)); return [x, p[1], z]; }
  // ------------------------------------------------------------ overlays
  /** Patch between a lower and an upper edge, each a list of [U, h]. */
  decal(lower, upper, mat, off = 0.006, n = 8, m = 2, uv) {
    const at = (A, s) => { const k = s * (A.length - 1), i = Math.min(A.length - 2, Math.floor(k)), f = k - i; return [lerp(A[i][0], A[i + 1][0], f), lerp(A[i][1], A[i + 1][1], f)]; }, G = [];
    for (let i = 0; i <= n; i++) { const a = at(lower, i / n), b = at(upper, i / n), row = []; for (let j = 0; j <= m; j++) { const U = lerp(a[0], b[0], j / m), h = lerp(a[1], b[1], j / m), p = this.pt(U, h), N = this.nrm(U, h); row.push([Math.max(0, p[0] + N[0] * off), p[1] + N[1] * off, p[2] + N[2] * off]); } G.push(row); }
    this.b.patch(G, mat, { fuse: true, uv }); return this;
  }
  rect(U0, U1, h0, h1, mat, off, n, m, uv) { return this.decal([[U0, h0], [U1, h0]], [[U0, h1], [U1, h1]], mat, off, n, m, uv); }
  /** Patch on the hood or boot, given by x and z ranges (x may be a pair of functions of s). */
  top2(x0, x1, z0, z1, mat, off = 0.006, n = 8, m = 3) { const G = [], F = (v, s) => (typeof v === 'function' ? v(s) : v); for (let i = 0; i <= n; i++) { const s = i / n, z = lerp(z0, z1, s), row = []; for (let j = 0; j <= m; j++) { const x = lerp(F(x1, s), F(x0, s), j / m), p = this.deck(x, z); row.push([p[0], p[1] + off, p[2]]); } G.push(row); } this.b.patch(G, mat, { fuse: true }); return this; }
  /** Thin line across the band at a fixed z. */
  seam(z, h0 = 0.08, h1 = 1, w = 0.007) { const a = this.Uz(z + w), c = this.Uz(z - w), h = Math.max(h0, this.hCut(this.Uz(z)) + 0.01); if (h1 > h) this.rect(a, c, h, h1, MAT.under, 0.0045, 1, 8); }

  // ------------------------------------------------------------ main surfaces
  build() {
    const S = this.S, b = this.b, lo = this.lo; const NF = lo ? 4 : 10, NR = lo ? 3 : 8, NA = lo ? 4 : 10, cols = [];
    const hard = (z) => cols.push([this.Uz(z), 1]); if (!S.noArch) for (const a of [this.aF, this.aR]) { for (let i = 0; i <= NA; i++) hard(a.z + a.R * 0.9995 * Math.cos(i / NA * Math.PI)); hard(a.z + a.R + 0.008); hard(a.z - a.R - 0.008); }
    for (let i = 0; i <= NF; i++) cols.push([i / NF, i === 0 ? 1 : 0]); for (let i = 0; i <= NR; i++) cols.push([2 + i / NR, i === NR ? 1 : 0]);
    const cz = this.cut; if (cz) for (const z of [cz[0], cz[1]]) hard(z);
    const st = lo ? 0.9 : 0.32, n = Math.ceil((this.zcF - this.zcR) / st); for (let i = 1; i < n; i++) cols.push([1 + i / n, 0]);
    cols.sort((a, c) => a[0] - c[0]); const U = []; for (let i = 0; i < cols.length; i++) { const c = cols[i]; if (!c[1]) { const p = this.base(c[0]); if (cols.some((q) => q[1] && Math.abs(this.base(q[0]).z - p.z) < 0.03 && Math.abs(this.base(q[0]).sx - p.sx) < 0.03)) continue; } if (U.length && c[0] - U[U.length - 1] < 1e-5) continue; U.push(c[0]); }
    const F = this.cut ? (lo ? [0.82, 0.4, 0] : [0.95, 0.88, 0.82, 0.6, 0.3, 0]) : lo ? [0.8, 0.4, 0] : [0.96, 0.86, 0.7, 0.5, 0.25, 0], G = [], hc = S.crease;
    for (const u of U) { const c = this.hCut(u), k = Math.max(hc, c + (1 - c) * 0.45); const hs = lo ? [c, lerp(c, k, 0.6), k, 1] : [c, lerp(c, k, 0.12), lerp(c, k, 0.4), lerp(c, k, 0.72), k - 0.018 * (1 - c), k + 0.018 * (1 - c), lerp(k, 1, 0.45), lerp(k, 1, 0.78), 1]; const row = hs.map((h) => this.pt(u, h)); for (const f of F) row.push(this.deckRow(u, f)); G.push(row); }
    const nh = lo ? 4 : 9, creaseRow = lo ? 2 : 4, two = S.twoTone; const cutF = this.cut ? nh - 1 + F.indexOf(0.82) : 1e9;
    this.flat = []; const body = (i, j) => { const m = skin(i, j); if (m) this.flat.push(j >= nh - 1); return m; }, skin = (i, j) => { if (this.cut && j >= cutF) { const z = (G[i][nh - 1][2] + G[i + 1][nh - 1][2]) / 2; if (z < cz[0] && z > cz[1]) return null; } if (two === 'low' && j < creaseRow) return MAT.paint2; if (two === 'top' && j >= nh - 1) return MAT.paint2; if (two === 'side' && j < nh - 1 && j >= creaseRow) return MAT.paint2; if (two === 'clad' && j < (lo ? 1 : 2)) return MAT.trim; return MAT.paint; };
    this.bIx = b.ix.length; b.both(() => b.patch(G, body, { fuse: true })); this.bIx = [this.bIx, b.ix.length];
    this.U = U; this.grid = G;
    // wheel wells and floor
    if (!S.noArch) for (const a of [this.aF, this.aR]) {
      const R = []; for (let i = 0; i <= NA; i++) { const z = a.z + a.R * 0.9995 * Math.cos(i / NA * Math.PI), u = this.Uz(z), p = this.pt(u, this.hCut(u)); R.push([[p[0], p[1], p[2]], [p[0] - 0.05, p[1], p[2]], [p[0] - 0.36, p[1], p[2]]]); }
      b.both(() => { b.patch(R, MAT.under, { flip: true }); b.poly([...R.map((r) => r[2]), [R[NA][2][0], 0.16, R[NA][2][2]], [R[0][2][0], 0.16, R[0][2][2]]].reverse(), MAT.under); });
      if (S.archTrim && !lo) b.both(() => { const T = R.map((r) => { const k = 1 + 0.055 / a.R; return [[r[0][0] + 0.022, a.r + (r[0][1] - a.r) * k, a.z + (r[0][2] - a.z) * k], [r[0][0] + 0.03, r[0][1], r[0][2]], [r[0][0] - 0.06, r[0][1] - 0.012, r[0][2]]]; }); b.patch(T.map((r) => [r[2], r[1], r[0], [r[0][0] - 0.06, r[0][1] + 0.01, r[0][2]]]), S.archTrim === 'paint2' ? MAT.paint2 : MAT.trim, {}); });
    }
    const y0 = this.lowC(0.5); if (S.noArch) { b.box(0, y0 + 0.06, 0, this.hw * 0.5, 0.05, S.L / 2 - 0.15, MAT.under); return; } b.box(0, y0 + 0.09, (this.axF + this.axR) / 2, this.hw * 0.9, 0.1, S.wb / 2 - Math.max(S.rF, S.rR) - 0.08, MAT.under); b.box(0, y0 + 0.14, 0.12, this.hw * 0.55, 0.11, S.L / 2 - 0.42, MAT.under);
  }
  /** Glasshouse surface: U wraps like the body, w runs from the belt (0) to the roof edge (1). */
  gpt(U, w) {
    const g = this.g, S = this.S, Z = this.gz || (this.gz = { A0: this.zF - g.A0 * S.L, A1: this.zF - g.A1 * S.L, C1: this.zF - g.C1 * S.L, C0: this.zF - g.C0 * S.L }), hr = this.hw * g.hr;
    const lev = (k) => { let sx = 1, sz = 0, z; const zf = k ? Z.A1 : Z.A0, zr = k ? Z.C1 : Z.C0, cf = g.cf * (k ? g.ctop ?? 0.7 : 1), cr = g.cr * (k ? 0.7 : 1); if (U < 1) { const a = Q * (1 - U); sx = Math.pow(Math.max(0, Math.cos(a)), 2 / g.nf); sz = Math.pow(Math.sin(a), 2 / g.nf); z = zf - cf + cf * sz; } else if (U <= 2) z = lerp(zf - cf, zr + cr, U - 1); else { const a = Q * Math.min(1, U - 2); sx = Math.pow(Math.max(0, Math.cos(a)), 2 / g.nr); sz = Math.pow(Math.sin(a), 2 / g.nr); z = zr + cr - cr * sz; } const t = this.t(z), hb = k ? hr * (g.rp ? g.rp(t) : 1) : this.hw * this.plan(t) - this.side(1) - g.hb; return [hb * sx, z, sx, sz]; };
    const B = lev(0), T = lev(1), yb = this.deck(B[0], B[1])[1] - 0.012, yt = this.roofC(this.t(T[1])), bu = (g.bulge || 0) * Math.sin(Math.PI * w); const r = w > 0.93 ? (w - 0.93) / 0.07 : 0;
    return [lerp(B[0], T[0], w) + bu * B[2] - r * r * 0.022 * B[2], lerp(yb, yt, w) + (g.arc || 0) * Math.sin(Math.PI * w) * B[3], lerp(B[1], T[1], w) + bu * 1.2 * B[3] * (U < 1 ? 1 : -1)];
  }
  gnrm(U, w) { const e = 0.015, a = this.gpt(Math.min(3, U + e), w), b = this.gpt(Math.max(0, U - e), w), c = this.gpt(U, Math.min(1, w + e)), d = this.gpt(U, Math.max(0, w - e)), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; return norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); }
  gzU(z, w = 0) { let a = 1, c = 2; for (let i = 0; i < 24; i++) { const m = (a + c) / 2; if (this.gpt(m, w)[2] > z) a = m; else c = m; } return (a + c) / 2; }
  glasshouse() {
    const S = this.S, g = this.g, b = this.b, lo = this.lo, P = [], roofM = S.roofMat === 'paint2' ? MAT.paint2 : S.roofMat === 'black' ? MAT.black : S.roofMat === 'cloth' ? MAT.trim : MAT.paint, col = (m) => (m === 'black' ? MAT.black : m === 'trim' ? MAT.trim : m === 'chrome' ? MAT.chrome : m === 'paint2' ? MAT.paint2 : m === 'roof' ? roofM : MAT.paint);
    const A = g.A || [0.6, 0.78], pil = [[A[0], A[1], col(g.Am || 'roof')]]; for (const t of g.B || []) { const u = this.gzU(this.zF - t * S.L, 0.4); pil.push([u - 0.022, u + 0.022, col(g.Bm || 'black')]); } if (g.C) pil.push([g.C[0], g.C[1], col(g.Cm || 'roof')]); for (const p of g.X || []) pil.push([p[0], p[1], col(p[2] || 'roof')]); if (S.glassy) { pil.length = 1 + (g.B || []).length; for (const u of [1.27, 1.5, 1.73]) pil.push([u - 0.02, u + 0.02, roofM]); pil.push([1.98, 2.16, roofM]); }
    const set = new Set((lo ? [0, 0.5, 1, 1.5, 2, 2.6, 3] : [0, 0.22, 0.42, 0.6, 0.72, 0.86, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.15, 2.3, 2.45, 2.62, 2.8, 3])); for (const p of pil) { for (const v of [...set]) if (v > p[0] - 0.03 && v < p[1] + 0.03 && v > 0 && v < 3) { if (v > p[0] + 0.05 && v < p[1] - 0.05) continue; set.delete(v); } set.add(p[0]); set.add(p[1]); } const U = [...set].sort((a, c) => a - c);
    const W = lo ? [0, 0.9, 1] : [0, 0.06, 0.35, 0.65, 0.91, 0.965, 1], F = lo ? [0.5, 0] : [0.92, 0.72, 0.45, 0.2, 0], gl = lo ? 1 : 4;
    for (const u of U) { const row = W.map((w) => this.gpt(u, w)), e = row[row.length - 1]; for (const f of F) row.push([e[0] * f, e[1] + (g.crown || 0.04) * (1 - f * f), e[2]]); P.push(row); }
    const mat = (i, j) => { if (j >= gl) return roofM; const u = (U[i] + U[i + 1]) / 2; if (!lo && j === 0) return MAT.trim; for (const p of pil) if (u > p[0] && u < p[1]) return p[2]; if (g.solidRear && u > g.solidRear) return roofM; return MAT.glass; };
    this.gIx = b.ix.length; b.both(() => b.patch(P, mat, { fuse: true })); this.gIx = [this.gIx, b.ix.length];
  }
  /** Windscreen only, for open cars. */
  screen(h = 0.72, end = 0.93) { const b = this.b, G = [], n = this.lo ? 3 : 7; for (let i = 0; i <= n; i++) { const u = i / n * end; G.push([0, 0.5, 1].map((w) => this.gpt(u, w * h))); } b.both(() => { b.patch(G, MAT.glassL, { fuse: true }); b.patch(G.map((r) => r.slice().reverse()), MAT.glassL, {}); b.tube([...G.map((r) => r[2]), G[n][0]], 0.018, 5, this.S.frame === 'chrome' ? MAT.chrome : MAT.black); }); }
}

/** Seats, dash and wheel for open cars. z is the driver's hip, y the seat base. */
export function cabin(b, o) {
  const { x = 0.38, y = 0.32, z = 0, m = MAT.seat, rows = 1, dash = true, bench = false } = o; for (let r = 0; r < rows; r++) for (const s of bench ? [0] : [-1, 1]) { const w = bench ? x * 2.1 : 0.25, zz = z - r * (o.pitch || 0.85); b.rbox(s * x, y + 0.08, zz + 0.1, w, 0.08, 0.27, 0.05, m); b.at(s * x, y + 0.1, zz - 0.17, () => { b.rbox(0, 0.3, 0, w, 0.32, 0.07, 0.05, m, { tx: bench ? 1 : 0.86 }); if (!bench) b.rbox(0, 0.68, 0, 0.12, 0.08, 0.05, 0.03, m); }, -0.22); }
  if (dash) { const X = o.half || x + 0.32; b.rbox(0, y + 0.4, z + 0.82, X, 0.13, 0.16, 0.05, MAT.trim); b.at(x, y + 0.46, z + 0.56, () => { b.torus(0, 0, 0, 0.18, 0.016, MAT.trim, { nu: 16, seg: 5 }); b.box(0, 0, 0, 0.16, 0.018, 0.008, MAT.dark); b.cyl([0, 0, 0], [0, 0, 0.3], 0.025, 0.03, 6, MAT.trim); }, 0.42); }
}
/** Open tub inside the body. */
export function tub(b, x, z0, z1, y0, y1, m = MAT.trim) { b.poly([[x, y0, z0], [x, y0, z1], [-x, y0, z1], [-x, y0, z0]].reverse(), MAT.under); b.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]].reverse(), m); b.poly([[-x, y0, z0], [-x, y1, z0], [-x, y1, z1], [-x, y0, z1]], m); b.poly([[-x, y0, z0], [x, y0, z0], [x, y1, z0], [-x, y1, z0]], m); b.poly([[x, y0, z1], [-x, y0, z1], [-x, y1, z1], [x, y1, z1]], m); }
export { LIV, mk };
