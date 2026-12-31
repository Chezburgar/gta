// Where the police come from. No car appears out of thin air near you: it leaves a
// police station, or it was on patrol somewhere, and it drives here on the roads. Far
// away it is a point that follows the streets. Within sight range it becomes a real car.
// Also here: what they put in your way, cars across the road and spike strips.
import * as THREE from 'three';
import { clamp, lerp, TAU } from '../core/util.js';
import { edges, nearestRoad, gpsRoute } from '../world/roads.js';
import { districtAt } from '../world/terrain.js';
import { groundAt } from '../world/collide.js';
import { poisOf } from '../world/pois.js';
import { at } from './traffic.js';

const V3 = THREE.Vector3, P = [0, 0, 0, 0, 0], Q = [0, 0, 0, 0, 0], A = new V3(), R = Math.random, far2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Real from here on, a point again beyond that. */
const REAL = 300, SOON = 215, GONE = 420, BEATS = 28;
/** The longest they need, in seconds, at each level. If the nearest station is further than that, they step on it. */
const ETA = [30, 27, 26, 24, 21, 18];
const good = (e) => !e.airport && e.type !== 'dirt';
export class Dispatch {
  constructor(H) { this.H = H; this.g = H.g; this.far = []; this.beats = []; this.strips = []; this.driftT = 0; this.told = -99; this.boatT = 0; this.busy = new Map(); this.g.on('fx', (dt) => this.flares(dt)); }
  clear() { this.far.length = 0; this.boatT = 0; for (const s of this.strips) s.t = Math.min(s.t, this.g.time + 6); }
  count(k) { let n = 0; for (const u of this.far) if ((u.k === 'heli') === (k === 'heli')) n++; return n; }
  get crew() { let n = 0; for (const u of this.far) n += u.n; return n; }
  /** Somewhere on the streets, mostly in the towns. */
  corner() { for (let i = 0; i < 40; i++) { const e = edges[Math.floor(R() * edges.length)]; if (!e || !good(e) || e.len < 25) continue; at(e, 1, 0, e.len / 2, P); if (!districtAt(P[0], P[2], 40) && R() < 0.75) continue; return { x: P[0], z: P[2], t: 0 }; } return { x: 0, z: 0, t: 1e12 }; }
  /** Patrol cars nobody sees keep moving about. */
  drift(dt) { if (this.driftT > 0) { this.driftT -= dt; return; } this.driftT = 5; if (!this.beats.length) for (let i = 0; i < BEATS; i++) this.beats.push(this.corner()); const b = this.beats[Math.floor(R() * this.beats.length)], q = R() * TAU, d = 150 + R() * 350, h = nearestRoad(b.x + Math.cos(q) * d, b.z + Math.sin(q) * d, 120, good); if (h) { at(h.e, 1, 0, h.s, P); b.x = P[0]; b.z = P[2]; } }
  /** The best place to send a car from: a station, or a patrol that is free. q: where to. */
  from(q, heavy) {
    const g = this.g, p = g.player, L = []; if (this.H.pin && !heavy) { const s = this.H.spot(q, 330, 600); if (s) return { x: s[0], z: s[2], beat: true }; } for (const s of poisOf('police')) { const d = far2(s, q.p), dp = far2(s, p.p); if (dp < 45) continue; const w = Math.max(0, (this.busy.get(s) || 0) - g.time); L.push([d * 0.92 + w * 60, { x: s.x, z: s.z, poi: s }]); } if (!heavy) for (const b of this.beats) if (b.t < g.time && far2(b, p.p) > 330) L.push([far2(b, q.p) + R() * 160, { x: b.x, z: b.z, beat: b }]); if (!L.length) return null; L.sort((a, b) => a[0] - b[0]); const n = Math.min(L.length, 3); return L[R() < 0.62 ? 0 : Math.floor(R() * n)][1];
  }
  /** Sends a car. Returns false if there is nobody to send. */
  send(id, kind, n, q, heavy) {
    const g = this.g, L = this.H.level, s = this.from(q, heavy); if (!s) return false; const u = { k: 'car', id, kind, n, x: s.x, z: s.z, y: 0, dx: 0, dz: 1, i: 1, R: null, rt: 0, sp: 30, t: 0 }; this.plan(u, q); if (!u.R) return false; let len = 0; for (let i = 1; i < u.R.length; i++) len += Math.hypot(u.R[i][0] - u.R[i - 1][0], u.R[i][1] - u.R[i - 1][1]); u.sp = clamp(len / ETA[L], 26 + L * 2, 90); if (s.poi) this.busy.set(s.poi, g.time + 5 + R() * 3); if (s.beat?.t !== undefined) s.beat.t = g.time + 150; this.far.push(u);
    if (g.time - this.told > 90) { this.told = g.time; const m = Math.round(len / 50) * 50; if (m > 250) g.hud?.note(s.poi ? `A car has left the station, <b>${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'}</b> from here.` : `The nearest patrol car is <b>${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'}</b> away and turning round.`, 'police'); } return true;
  }
  sendHeli(q) { const L = [...poisOf('police')].sort((a, b) => far2(a, q.p) - far2(b, q.p)).filter((s) => far2(s, q.p) > 260), s = L[0]; if (!s) return; const d = far2(s, q.p); this.far.push({ k: 'heli', n: 2, x: s.x, z: s.z, y: 0, sp: clamp(d / 24, 45, 120), t: 0 }); }
  plan(u, q) { u.tx = q.p.x; u.tz = q.p.z; u.rt = 3 + R(); const r = gpsRoute(u.x, u.z, q.p.x, q.p.z); if (r.length < 2) { u.R = u.R || r; return; } u.R = r; u.i = 1; }
  /** Moves everybody who is still on the way. */
  update(p, dt) {
    const g = this.g, H = this.H; this.drift(dt); this.spikes(p, dt); if (!H.level) { if (this.far.length) this.clear(); return; } if (this.boatT > 0 && (this.boatT -= dt) <= 0 && (p.swim || p.veh?.type === 'boat')) H.sendBoat(H.scent(p)); const q = H.scent(p);
    for (let i = this.far.length - 1; i >= 0; i--) {
      const u = this.far[i], d = far2(u, p.p); u.t += dt; if (u.k === 'heli') { const dx = q.p.x - u.x, dz = q.p.z - u.z, l = Math.hypot(dx, dz) || 1; if (l > 40) { u.x += dx / l * u.sp * dt; u.z += dz / l * u.sp * dt; } else H.there = H.lastN; if (d < 330) { this.far.splice(i, 1); H.heli(u.x, u.z, p); } continue; }
      u.rt -= dt; if (u.rt <= 0 && Math.hypot(u.tx - q.p.x, u.tz - q.p.z) > 45) this.plan(u, q); let m = u.sp * dt, L = u.R; while (m > 0 && u.i < L.length) { const n = L[u.i], dx = n[0] - u.x, dz = n[1] - u.z, l = Math.hypot(dx, dz); if (l > 0.01) { u.dx = dx / l; u.dz = dz / l; } if (l <= m) { u.x = n[0]; u.z = n[1]; u.y = n[2] || 0; u.i++; m -= l; } else { u.x += dx / l * m; u.z += dz / l * m; u.y = lerp(u.y, n[2] || 0, m / l); m = 0; } }
      if (u.i >= L.length || Math.hypot(u.x - q.p.x, u.z - q.p.z) < 60) { H.there = H.lastN; if (d > REAL && u.i >= L.length && u.rt < -8) { const a = H.around(); this.plan(u, { p: { x: a[0], z: a[1] } }); } } if (d < REAL) this.real(u, i, d);
    }
  }
  /** Close enough to be seen: from now on it is a car like any other. */
  real(u, i, d) {
    const g = this.g, h = nearestRoad(u.x, u.z, 14, () => true); if (!h) return; at(h.e, 1, 0, h.s, P); const dir = P[3] * u.dx + P[4] * u.dz >= 0 ? 1 : -1, s = dir > 0 ? h.s : h.e.len - h.s; at(h.e, dir, h.e.T.offs[0], clamp(s, 7, Math.max(7, h.e.len - 7)), P); const [x, y, z, dx, dz] = P; if (g.vehNear(x, z, 6).length || (d > SOON && g.seen(x, y + 1, z)) || (d < 70 && g.seen(x, y + 1, z) && u.t < 25)) return;
    this.far.splice(i, 1); this.H.crew(g.addVehicle(u.id, x, z, Math.atan2(dx, dz), { y, owner: g.myId }), u.kind, u.n, Math.min(15, u.sp * 0.5));
  }
  /** A real car that lost touch goes back to being a point, it doesn't just vanish. */
  lose(v, n) { if (this.H.level && n && v.type === 'car' && !v.ai2?.hold) { const u = { k: 'car', id: v.id, kind: v.npc?.kind || 'police', n, x: v.p.x, z: v.p.z, y: v.p.y, dx: 0, dz: 1, i: 1, R: null, rt: 0, sp: 30, t: 0 }; this.plan(u, this.H.scent(this.g.player)); if (u.R) this.far.push(u); } }

  // ---------------------------------------------------------------- in your way
  /** The road ahead, d metres on. Tries a few turnings and takes the one most in line with where the player is going. */
  ahead(p, d) {
    const g = this.g, T = g.traffic, h = nearestRoad(p.p.x, p.p.z, 14, good); if (!h) return null; const fx = Math.sin(p.veh.yaw), fz = Math.cos(p.veh.yaw); at(h.e, 1, 0, h.s, P); const dir = P[3] * fx + P[4] * fz > 0 ? 1 : -1; let best = null, bs = 0.35;
    for (let k = 0; k < 4; k++) { const w = { e: h.e, dir, lane: 0, off: 0, s: dir > 0 ? h.s : h.e.len - h.s }, f = { ind: 0 }; for (let l = 0; l < d; l += 24) T.go(f, w, 24, Q); for (let i = 0; w.turn && i < 6; i++) T.go(f, w, 9, Q); if (w.turn || !good(w.e)) continue; const dx = Q[0] - p.p.x, dz = Q[2] - p.p.z, l = Math.hypot(dx, dz), s = (dx * fx + dz * fz) / (l || 1); if (l > 130 && s > bs) { bs = s; best = { e: w.e, p: Q.slice() }; } } return best;
  }
  /** Cars across the road, a spike strip, or both. Only where a station or a patrol is near enough to have done it. */
  block(p) {
    const g = this.g, H = this.H, L = H.level, a = this.ahead(p, 235 + p.veh.speed * 2.2); if (!a) return false; const [x, y, z, dx, dz] = a.p, w = a.e.w; if (g.seen(x, y, z) && Math.hypot(x - p.p.x, z - p.p.z) < 150) return false; if (![...poisOf('police'), ...this.beats].some((s) => Math.hypot(s.x - x, s.z - z) < 1300)) return false;
    const kind = L < 3 ? 'spikes' : L > 3 && R() < 0.5 ? 'both' : R() < 0.5 ? 'spikes' : 'cars', put = (o, back, yaw, id) => { const cx = x - dz * o + dx * back, cz = z + dx * o + dz * back; if (g.vehNear(cx, cz, 3).length) return; const v = g.addVehicle(id, cx, cz, yaw, { y, owner: g.myId }); H.crew(v, L > 3 ? 'swat' : 'police', 1, 0); v.ai2.hold = true; const m = v.driver; if (m) { m.leave(true); m.p.set(cx + dx * 2.4, y + 0.1, cz + dz * 2.4); m.ground = true; m.ai.hold = true; m.yaw = Math.atan2(-dx, -dz); } };
    if (kind !== 'spikes') for (const s of w > 15 ? [-1, 0, 1] : [-1, 1]) put(s * (w > 15 ? 5.4 : 2.7), kind === 'both' ? 26 : 0, Math.atan2(-dz, dx), s ? 'pursuit-sedan' : 'pursuit-suv');
    if (kind !== 'cars') { const side = R() < 0.5 ? 1 : -1, len = Math.max(5, w - 3.4); this.strip({ x: x + dz * side * 1.7, y, z: z - dx * side * 1.7, dx, dz, w: len }, true); if (kind === 'spikes') put(side * -1 * (w / 2 + 0.2), 7, Math.atan2(-dx, -dz), 'pursuit-sedan'); } g.emit('roadblock', kind); return true;
  }
  /** Lays a spike strip across the road. dx, dz: the direction of the road. */
  strip(o, mine) {
    const g = this.g; if (this.strips.length > 7) this.lift(this.strips[0]); const n = Math.round(o.w / 1.0), w = n * 1.0, S = { ...o, w, t: g.time + 75, mine, k: new Map(), m: new THREE.Mesh(spikes(n), (this.mat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 }))) }; const yaw = Math.atan2(o.dx, o.dz), hl = groundAt(o.x + o.dz * w / 2, o.z - o.dx * w / 2, o.y + 1.5).h, hr = groundAt(o.x - o.dz * w / 2, o.z + o.dx * w / 2, o.y + 1.5).h; S.y = (hl + hr) / 2; S.m.position.set(o.x, S.y + 0.015, o.z); S.m.rotation.set(0, yaw, Math.abs(hl - hr) < 2 ? Math.atan2(hl - hr, w) : 0, 'YXZ'); S.m.receiveShadow = true; g.scene.add(S.m); this.strips.push(S); if (mine) g.net?.tell?.({ t: 'sk', x: +o.x.toFixed(2), y: +S.y.toFixed(2), z: +o.z.toFixed(2), a: +yaw.toFixed(4), w }); return S;
  }
  /** Another player's police laid one. */
  net(m) { const n = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null), x = n(m.x, -1e4, 1e4), y = n(m.y, -100, 3000), z = n(m.z, -1e4, 1e4), a = n(m.a, -7, 7), w = n(m.w, 3, 30); if ([x, y, z, a, w].includes(null)) return; this.strip({ x, y, z, dx: Math.sin(a), dz: Math.cos(a), w }, false); }
  /** Burning road flares at both ends, so that you can see it coming. */
  flares(dt) { const g = this.g, c = g.camPos; for (const s of this.strips) { const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < 260) for (const k of [-1, 1]) { const o = k * (s.w / 2 + 0.35), f = 0.75 + 0.25 * Math.sin(g.time * 23 + k * 2) * Math.sin(g.time * 7.1); g.fx.glow(s.x - s.dz * o, s.y + 0.16, s.z + s.dx * o, 1.1 + d * 0.012, 2.6 * f, 0.5 * f, 0.22 * f, 0.95); if (d < 90 && R() < dt * 5) g.fx.p(0, s.x - s.dz * o, s.y + 0.25, s.z + s.dx * o, 0.15, 0.7, 0.1, 1.6, 0.18, 0.9, 0.75, 0.6, 0.58, 0.22, { drag: 0.6 }); } } }
  lift(s) { const i = this.strips.indexOf(s); if (i >= 0) this.strips.splice(i, 1); this.g.scene.remove(s.m); }
  /** Whose wheels go over one? Only the player's own vehicle is looked at here, every player looks after their own. */
  spikes(p, dt) {
    if (!this.strips.length) return; const g = this.g, v = p.veh && p.seat === 0 ? p.veh : null; for (const s of [...this.strips]) {
      const d = Math.hypot(s.x - p.p.x, s.z - p.p.z); if (d > 480 || (g.time > s.t && (d > 60 || g.time > s.t + 40))) { this.lift(s); continue; } if (d < 130 && d > 25 && v) g.hud?.tip('spikes', 'Spikes on the road! They tear your tyres apart. There is a gap at one end.'); if (!v || d > 30 || !(v.type === 'car' || v.type === 'bike') || !v.tyres || v.cop || v.D.phys.hp >= 2000) { s.k.clear(); continue; }
      const L = v.M.wheels?.length ? v.M.wheels : [{ x: 0, y: 0.3, z: v.body.L * 0.35 }, { x: 0, y: 0.3, z: -v.body.L * 0.35 }]; L.forEach((w, i) => { v.at(w.x || 0, 0, w.z, A); const f = (A.x - s.x) * s.dx + (A.z - s.z) * s.dz, l = (A.x - s.x) * s.dz - (A.z - s.z) * s.dx, o = s.k.get(i); s.k.set(i, f); if (o === undefined || Math.sign(o) === Math.sign(f) || Math.abs(o - f) > 12 || Math.abs(l) > s.w / 2 + 0.15 || Math.abs(A.y - s.y) > 1.1 || !v.tyres) return; v.tyres = 0; g.sfx?.('pop', v.p); g.fx?.sparks(A.x, s.y + 0.1, A.z, 14); g.net?.sendVeh?.(v, 'tyre'); if (g.fx) g.fx.shake = Math.max(g.fx.shake || 0, 0.5); g.hud?.note('<b>Spike strip.</b> Your tyres are in shreds. Any garage or petrol station can fix that.', 'spikes'); g.emit('spiked', v); });
    }
  }
}
const cache = new Map();
/** A strip n metres long: two rails, crossed struts and rows of steel spikes. */
function spikes(n) {
  let g = cache.get(n); if (g) return g; const p = [], c = [], N = [], tri = (a, b, d, k) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; for (const q of [a, b, d]) { p.push(...q); N.push(x / l, y / l, z / l); c.push(...k); } }, quad = (a, b, d, e, k) => { tri(a, b, d, k); tri(a, d, e, k); };
  const bar = (x0, z0, x1, z1, w, h, k) => { const l = Math.hypot(x1 - x0, z1 - z0), ox = (z1 - z0) / l * w, oz = -(x1 - x0) / l * w, a = [x0 + ox, 0, z0 + oz], b = [x1 + ox, 0, z1 + oz], d = [x1 - ox, 0, z1 - oz], e = [x0 - ox, 0, z0 - oz], up = (q) => [q[0], h, q[2]]; quad(up(a), up(b), up(d), up(e), k); quad(a, b, up(b), up(a), k); quad(d, e, up(e), up(d), k); quad(up(e), up(d), up(b), up(a), k); };
  const Y = [0.55, 0.42, 0.02], K = [0.035, 0.035, 0.04], S = [0.62, 0.64, 0.68], h = n / 2; for (let i = 0; i < n; i++) { const x = -h + i, col = i % 2 ? Y : K; bar(x, -0.2, x + 1, 0.2, 0.026, 0.035, col); bar(x, 0.2, x + 1, -0.2, 0.026, 0.035, col); for (const z of [-0.2, 0.2]) bar(x, z, x + 1, z, 0.034, 0.036, i % 2 ? K : Y); for (const [sx, sz] of [[0.02, -0.2], [0.02, 0.2], [0.25, -0.1], [0.25, 0.1], [0.5, 0], [0.5, -0.2], [0.5, 0.2], [0.75, -0.1], [0.75, 0.1]]) { const X = x + sx, r = 0.022, T = [X, 0.135, sz], B = [[X - r, 0.03, sz - r], [X + r, 0.03, sz - r], [X + r, 0.03, sz + r], [X - r, 0.03, sz + r]]; for (let q = 0; q < 4; q++) tri(B[(q + 1) % 4], B[q], T, S); } }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); cache.set(n, g); return g;
}
export { GONE };
