// Trunk lids and tailgates. Like the doors, the lid is cut out of the finished body the first time somebody opens it,
// and only then is there a trunk inside: floor, walls and the backs of the rear seats.
import { MeshBuf, MAT } from './meshbuf.js';
import { Bag, reader, clip, face, LIN, GLASS, CARD } from './doors.js';
import { clamp } from '../core/util.js';

const GL = { c: GLASS, m: [30, 80, 0, 0] }, DARK = { c: [44, 43, 43, 0], m: LIN.m }, THICK = 0.022;

/**
 * s: the shell with its measurements, S: its spec, M: the finished model.
 * Returns { body, geo, y, z, open, bay }: the body without its lid, the lid, its hinge, how far it opens, and where bags lie.
 */
export function cutTrunk(s, S, M) {
  const hw = s.hw, g = S.gh, zR = s.zR, Cz = s.zF - g.C0 * S.L, Tz = s.zF - g.C1 * S.L, gate = !S.open && Cz - zR < 0.45, lo = s.lowC(1), hi = s.top(1), py = s.pt(3, S.plateR ?? (S.chromeB ? 0.42 : 0.4))[1], y0 = lo + (hi - lo) * (gate ? 0.36 : 0.5), yl = Math.max(Math.abs(y0 - py) > 0.1 ? y0 : !gate && py + 0.1 < hi - 0.13 ? py + 0.1 : py - 0.1, S.chromeB ? lo + (hi - lo) * (S.bumpH || 0.24) + 0.09 : 0), zp = s.pt(3, S.plateR ?? (S.chromeB ? 0.42 : 0.4))[2], zh = gate ? Tz + 0.1 : Math.min(Cz, S.open ? s.cut[1] : Cz) - 0.035;
  let w = 0.86 * Math.min(s.pt(2, 1)[0], gate ? 9 : s.pt(s.Uz(zh), 1)[0]); const lamp = S.tl ? S.tl[0] * hw - 0.012 : 9; if (lamp > hw * 0.58) w = Math.min(w, lamp);
  // where the tail is at some distance from the middle
  const tail = (x, h) => { let a = 2, b = 3; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (s.pt(m, h)[0] > x) a = m; else b = m; } return s.pt(a, h)[2]; }, zq = Math.max(tail(w, 0.4), tail(w, 0.7), tail(w, 1)) + 0.03, yb = gate ? s.deck(0, Cz)[1] - 0.02 : 0, yr = gate ? s.gpt(3, 1)[1] : 0;
  const seat = M.seats[M.seats.length - 1], zi = gate ? clamp(seat[2] - 0.5, tail(0, 0.4) + 0.5, zR + 1.3) : zh, fl = Math.max(s.lowC(0.5) + 0.26, yl - (gate ? 0.12 : 0.26)), wd = gate ? Math.min(w, s.gpt(2, 0)[0] - 0.03, s.gpt(s.gzU(Math.min(zi, s.gpt(2, 0)[2] + 0.4), 0), 0)[0] - 0.03) : 0;
  const X = [[0, 1, w], [0, -1, w]], line = (() => { const a = yb - yr, b = Tz - Cz, l = Math.hypot(a, b) || 1, n = [a / l, b / l]; const c = -(n[0] * (Cz + 0.1) + n[1] * yb), k = n[0] * (zR - 2) + n[1] * yb + c > 0 ? 1 : -1; return [n[0] * k, n[1] * k, c * k]; })();
  const src = M.geo.attributes, P = src.position.array, C = src.aC.array, ix = M.geo.index.array, [V, mix] = reader(M.geo), body = new Bag(M.geo, true), lid = new Bag(M.geo, false), [b0, b1] = s.bIx, [g0, g1] = s.gIx || [0, 0], ib = new MeshBuf(), lb = [];
  const is = (a, c) => C[a * 4] === c[0] && C[a * 4 + 1] === c[1] && C[a * 4 + 2] === c[2], off = (v, d) => { const m = mix(v, v, 0); return { ...m, x: m.x - m.n[0] / 127 * d, y: m.y - m.n[1] / 127 * d, z: m.z - m.n[2] / 127 * d }; }, wide = (Q, rest) => (Q ? clip(Q, X, rest, mix, 'x') : null);
  const take = (Q, rest) => { if (!gate) return [wide(clip(Q, [[0, 1, -yl], [-1, 0, zh]], rest, mix), rest)].filter(Boolean); const low = [], up = clip(Q, [[0, 1, -yb]], low, mix); return [up && wide(clip(up, [line], rest, mix), rest), ...low.map((q) => wide(clip(q, [[0, 1, -yl], [-1, 0, zq]], rest, mix), rest))].filter(Boolean); };
  const on = (v, k) => Math.abs(k === 0 ? Math.abs(v.x) - w : k === 1 ? v.y - yl : k === 2 ? v.z - zh : line[0] * v.z + line[1] * v.y + line[2]) < 3e-4, cx0 = [0, (yl + hi) / 2, (zR + zi) / 2];
  const wheel = S.x.includes('spare') ? [(lo + hi) / 2 + 0.12, S.rR * 1.1] : S.x.includes('continental') ? [s.top(0.97) - 0.22, 0.36] : null, fins = S.x.includes('fin') || S.tailS === 'fin', zMax = gate ? Math.max(zi, zh) : zh;
  for (let k = 0; k < ix.length; k += 3) {
    const a = ix[k], b = ix[k + 1], c = ix[k + 2], z = [P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]], zc = (z[0] + z[1] + z[2]) / 3, yc = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, xc = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, band = k >= b0 && k < b1, glass = k >= g0 && k < g1, flat = band && s.flat[Math.floor((k - b0) / 6)], keep = () => { body.ix.push(a, b, c); if (gate && glass && !is(a, GLASS)) body.fan([V(a), V(b), V(c)], true, LIN); };
    if (gate && flat && Math.max(...z) > Cz) { // the plate below the windows is in the way once one looks inside
      const rest = [], in1 = clip(clip([V(a), V(b), V(c)], [[0, 1, wd], [0, -1, wd]], rest, mix, 'x') || [], [[1, 0, -Cz]], rest, mix); if (in1?.length) { const front = clip(in1, [[1, 0, -zi]], [], mix); if (front) body.fan(front, false, DARK); for (const Q of rest) for (const I of [Q]) { const r2 = [], T = take(I, r2); for (const t of T) lid.fan(t); for (const q of r2) body.fan(q); } continue; }
    }
    if (!band && !glass && zc < zp - 0.004 && zc > zp - 0.06 && Math.abs(yc - py) < 0.06 && [a, b, c].every((i) => Math.abs(P[i * 3]) < 0.172)) { (yl < py + 0.05 ? lid : body).fan([V(a), V(b), V(c)]); continue; } // the plate stays in one piece
    if (S.chromeB && !band && !glass && zc < zq && yc < lo + (hi - lo) * (S.bumpH || 0.24) + 0.15) { keep(); continue; } // nor does the bumper go up
    if (wheel && zc < zR + 0.02 && Math.hypot(xc, yc - wheel[0]) < wheel[1]) { lid.fan([V(a), V(b), V(c)]); continue; }
    if (Math.min(...z) >= zMax || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) <= yl) { keep(); continue; }
    if (!band && !glass) { const y = s.deck(clamp(xc, -hw * 0.8, hw * 0.8), clamp(zc, zR, s.zF))[1]; if ((yc < y - 0.04 && zc > zq + 0.06) || (S.open && zc > zh - 0.3 && Math.abs(yc - y - 0.006) > 0.012)) { keep(); continue; } if (!fins && yc > y + 0.025 && (gate ? line[0] * zc + line[1] * yc + line[2] > 0 : zc < zh)) { lid.fan([V(a), V(b), V(c)]); continue; } }
    const rest = [], In = take([V(a), V(b), V(c)], rest); if (!In.length) { keep(); continue; } for (const Q of rest) { body.fan(Q); if (gate && glass && !is(a, GLASS)) body.fan(Q, true, LIN); }
    for (const Q of In) {
      lid.fan(Q); if (!band && !glass) continue; const I = Q.map((v) => off(v, THICK)); lid.fan(I, true, is(a, GLASS) ? GL : DARK);
      for (let i = 0; i < Q.length; i++) {
        const j = (i + 1) % Q.length, p = Q[i], q = Q[j], e = [0, 1, gate ? 3 : 2].find((n) => on(p, n) && on(q, n)); if (e === undefined || (e === 3 && Math.max(p.y, q.y) < yb - 1e-3)) continue; const A = [p, q, I[j], I[i]].map((v) => [v.x, v.y, v.z]); lb.push(A);
        const pp = [p.x, p.y, p.z], qq = [q.x, q.y, q.z], sx = p.x < 0 ? 1 : -1; // and the trunk falls away from the edge of the hole
        if (e === 0 && !gate) face(ib, [pp, qq, [q.x, fl, q.z], [p.x, fl, p.z]], CARD, [sx, 0, 0]); else if (e === 0 && p.y <= yb + 1e-3 && q.y <= yb + 1e-3) face(ib, [pp, qq, [q.x, q.y, zi], [p.x, p.y, zi]], CARD, [sx, 0, 0]); else if (e === 1) face(ib, [pp, qq, [q.x, fl, q.z], [p.x, fl, p.z]], CARD, [0, 0, 1]); else if (e === 2) face(ib, [pp, qq, [q.x, fl, q.z], [p.x, fl, p.z]], CARD, [0, 0, -1]); else if (e === 3) face(ib, [pp, qq, [I[j].x, I[j].y, I[j].z], [I[i].x, I[i].y, I[i].z]], MAT.trim, [cx0[0] - p.x, cx0[1] - p.y, -1]);
      }
    }
  }
  // floor, wheel wells and seat backs
  const a = s.aR, wx = S.noArch ? 9 : s.pt(s.Uz(a.z), 0.5)[0] - 0.39, z1 = Math.min(zi, a.z + a.R + 0.02), z0 = a.z - a.R - 0.02, arch = a.r + a.R + 0.03, wells = !S.noArch && z0 < zi - 0.02 && wx < w, zt = tail(0, 0.4) + 0.01;
  face(ib, [[w, fl, zi], [-w, fl, zi], [-w, fl, zt], [w, fl, zt]], MAT.under, [0, 1, 0]);
  if (gate) { const t = Math.min(yb + 0.24, yr - 0.15); face(ib, [[wd, fl, zi], [-wd, fl, zi], [-wd, t, zi], [wd, t, zi]], CARD, [0, 0, -1]); for (const k of [1, -1]) face(ib, [[k * w, fl, zi], [k * w, fl, zq], [k * w, yl, zq], [k * w, yl, zi]], CARD, [-k, 0, 0]); if (S.seatMat || M.seats.length > 2) for (const k of [-1, 1]) ib.rbox(k * wd * 0.5, (yb + fl) / 2 + 0.12, zi + 0.02, wd * 0.46, Math.max(0.1, (t - fl) / 2), 0.05, 0.04, S.seatMat ? MAT[S.seatMat] : MAT.seat); }
  if (wells) { const zb = Math.max(z0, zt + 0.02), t = Math.min(arch, (gate ? yb : s.deck(w, Math.min(zi, a.z))[1]) - 0.02); if (t > fl + 0.02) for (const k of [1, -1]) { face(ib, [[k * wx, fl, z1], [k * wx, fl, zb], [k * wx, t, zb], [k * wx, t, z1]], CARD, [-k, 0, 0]); face(ib, [[k * wx, t, z1], [k * wx, t, zb], [k * w, t, zb], [k * w, t, z1]], CARD, [0, 1, 0]); face(ib, [[k * wx, fl, zb], [k * wx, t, zb], [k * w, t, zb], [k * w, fl, zb]], CARD, [0, 0, -1]); } }
  body.add(ib); const rb = new MeshBuf(), paint = S.twoTone === 'side' || S.twoTone === 'low' ? MAT.paint2 : MAT.paint; for (const A of lb) { rb.poly(A, paint); rb.poly(A.slice().reverse(), paint); } if (lb.length) lid.add(rb);
  const y = gate ? yr - 0.01 : s.deck(0, zh)[1] - 0.01;
  return { body: body.done(), geo: lid.done(), y, z: zh, open: gate ? Math.atan2(y - yl, zh - zR) + 0.12 : 1.2, bay: { y: wells && wx < 0.3 ? Math.max(fl, arch) : fl, z0: zt + 0.2, z1: zi - 0.16, w: wells && wx >= 0.3 ? Math.min(w, wx) : w, top: gate ? yr - fl : hi - fl }, dispose() { this.body.dispose(); this.geo.dispose(); } };
}
