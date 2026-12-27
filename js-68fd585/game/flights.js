// Air traffic. Every aircraft follows a closed route and its place on it depends only on the shared
// clock, so everybody in a game sees the same planes without sending a byte. Once one is shot at,
// rammed or boarded it turns into an ordinary vehicle that obeys physics.
import * as THREE from 'three';
import { clamp, hash2, wrapAngle, angleDiff } from '../core/util.js';
import { terrainHeight } from '../world/terrain.js';
import { RNG, pickSpot, streetPaint } from './pick.js';

const G0 = 14.04, RW = 4370, TX = 4190; // field height, runway and taxiway of Halcyon International
/** [x, height above sea, z, speed]. Airliners tour the island, land, taxi back and take off again. */
const LINER = [[0, 640, -2100, 98], [-1900, 600, -1500, 98], [-3300, 520, -100, 97], [-3750, 460, 1300, 96], [-3400, 420, 2700, 94], [-2700, 385, 3800, 92], [-1700, 345, 4330, 90], [-700, 290, RW, 87], [200, 226, RW, 84], [1200, 150, RW, 80], [2100, 80, RW, 77], [2700, 34, RW, 74], [2930, G0 + 3, RW, 71], [3010, G0, RW, 69], [3200, G0, RW, 58], [3560, G0, RW, 38], [3850, G0, RW, 17], [3960, G0, RW, 9], [3994, G0, 4364, 8], [4014, G0, 4344, 8], [4020, G0, 4300, 10], [4020, G0, 4240, 9], [4012, G0, 4208, 8], [3986, G0, TX, 8], [3880, G0, TX, 15], [2880, G0, TX, 15], [2730, G0, TX, 8], [2692, G0, 4204, 7], [2680, G0, 4240, 7], [2680, G0, 4318, 2.2], [2681, G0, 4326, 0.9], [2684, G0, 4342, 5], [2700, G0, 4362, 6], [2736, G0, RW, 9], [2830, G0, RW, 26], [3040, G0, RW, 50], [3300, G0, RW, 70], [3440, G0 + 0.6, RW, 76], [3640, G0 + 17, RW, 80], [4200, 108, RW, 86], [5000, 230, 4330, 92], [5620, 320, 3950, 95], [5880, 370, 3150, 96], [5700, 430, 1800, 98], [5050, 490, 400, 98], [3800, 560, -900, 98], [2050, 620, -1750, 98]];
const SIGHTS = [[-1500, 205, 5230, 50], [-300, 190, 5380, 50], [900, 200, 5250, 50], [1700, 220, 4650, 50], [1500, 250, 3500, 50], [500, 285, 2700, 50], [-900, 290, 2550, 50], [-2000, 260, 3100, 50], [-2300, 225, 4300, 50]];
const PEAKS = [[-600, 420, 1700, 52], [-1900, 470, 500, 52], [-2500, 560, -1200, 52], [-1400, 600, -2500, 52], [500, 560, -2600, 52], [1700, 480, -1300, 52], [1500, 420, 300, 52], [600, 400, 1400, 52]];
const HOP = [[-700, 130, 5120, 34], [500, 130, 5060, 34], [1250, 145, 4500, 34], [2300, 140, 4300, 36], [2700, 150, 3700, 36], [1700, 170, 3300, 34], [800, 165, 3150, 34], [-500, 265, 2950, 34], [-1650, 190, 3400, 34], [-1900, 150, 4500, 34]];
const DESERT = [[3300, 170, 700, 36], [3900, 190, 1000, 36], [4650, 180, 500, 36], [4500, 190, -300, 36], [3600, 230, -900, 36], [2700, 210, -300, 36], [2500, 180, 900, 36], [2900, 170, 1400, 36]];
const DRIFT = [[-1650, 140, 5120, 9], [-700, 132, 5260, 9], [350, 136, 5230, 9], [1100, 140, 4900, 9], [1050, 142, 4420, 9], [640, 138, 4180, 9], [180, 140, 4420, 9], [-500, 142, 4740, 9], [-1300, 140, 4790, 9]];

/** A closed smooth curve through P, cut into short steps that carry time, heading, climb and bank. */
function route(P, air) {
  const n = P.length, X = [], q = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n], h0 = q(a, b), h = q(b, c), h1 = q(c, d), len = h * h, k = Math.max(2, Math.ceil(len / (b[3] < 20 ? 4 : 20)));
    const m = [0, 1, 2].map((e) => [((c[e] - b[e]) / h - (c[e] - a[e]) / (h0 + h) + (b[e] - a[e]) / h0) * h, ((d[e] - c[e]) / h1 - (d[e] - b[e]) / (h + h1) + (c[e] - b[e]) / h) * h]);
    for (let j = 0; j < k; j++) { const u = j / k, u2 = u * u, u3 = u2 * u, o = [0, 1, 2].map((e) => (2 * u3 - 3 * u2 + 1) * b[e] + (u3 - 2 * u2 + u) * m[e][0] + (3 * u2 - 2 * u3) * c[e] + (u3 - u2) * m[e][1]); if (b[1] <= G0 && c[1] <= G0) o[1] = G0; else if (!air) o[1] = Math.max(G0, o[1]); o.push(b[3] + (c[3] - b[3]) * u); X.push(o); }
  }
  // keep clear of the mountains, climbing and sinking gently
  const N = X.length, ds = X.map((p, i) => { const r = X[(i + 1) % N]; return Math.hypot(r[0] - p[0], r[2] - p[2]); }); for (const p of X) if (p[1] > 200 || air) p[1] = Math.max(p[1], terrainHeight(p[0], p[2]) + (air ? 90 : 130)); for (let k = 0; k < 2; k++) { for (let i = 0; i < 2 * N; i++) { const a = X[i % N], b = X[(i + 1) % N]; if (a[1] > 200 || air) b[1] = b[1] > 200 || air ? Math.max(b[1], a[1] - ds[i % N] * 0.12) : b[1]; } for (let i = 2 * N; i > 0; i--) { const a = X[(i + 1) % N], b = X[i % N]; if (a[1] > 200 || air) b[1] = b[1] > 200 || air ? Math.max(b[1], a[1] - ds[i % N] * 0.12) : b[1]; } }
  const S = new Float64Array(N * 8 + 8); let t = 0, yaw0 = 0; for (let i = 0; i <= N; i++) { const p = X[i % N], a = X[(i + N - 1) % N], b = X[(i + 1) % N], o = i * 8, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; let y = Math.atan2(b[0] - a[0], b[2] - a[2]); y = i ? yaw0 + angleDiff(yaw0, y) : y; yaw0 = y; S[o] = t; S[o + 1] = p[0]; S[o + 2] = p[1]; S[o + 3] = p[2]; S[o + 4] = y; S[o + 5] = Math.atan2(b[1] - a[1], l); S[o + 7] = p[3]; t += Math.hypot(ds[i % N], b[1] - p[1]) / Math.max(0.5, (p[3] + b[3]) / 2); }
  for (let i = 0; i <= N; i++) { const o = i * 8, a = ((i + N - 1) % N) * 8, b = ((i + 1) % N) * 8, w = angleDiff(S[a + 4], S[b + 4]) / Math.max(0.05, ((S[b] - S[a]) % S[N * 8] + S[N * 8]) % S[N * 8] || 1); S[o + 6] = S[o + 2] > G0 + 12 || air ? clamp(-w * S[o + 7] / 9.8, -0.5, 0.5) : 0; }
  for (let k = 0; k < 6; k++) for (const e of [5, 6]) { let was = S[(N - 1) * 8 + e]; for (let i = 0; i < N; i++) { const v = S[i * 8 + e]; S[i * 8 + e] = (was + v * 2 + S[((i + 1) % N) * 8 + e]) / 4; was = v; } S[N * 8 + e] = S[e]; }
  return { S, N, T: S[N * 8] };
}

const PLAN = [[LINER, 4, 'liner', 0], [SIGHTS, 1, 'plane', 1], [PEAKS, 1, 'plane', 1], [HOP, 2, 'heli', 1], [DESERT, 1, 'heli', 1], [DRIFT, 1, 'blimp', 1]];
const E = new THREE.Euler(0, 0, 0, 'YXZ'), O = [0, 0, 0, 0, 0, 0, 0];
export class Flights {
  constructor(g) { this.g = g; g.flights = this; this.L = []; this.down = new Set(); this.on = true; let i = 0; for (const [P, n, cls, air] of PLAN) { const R = route(P, air); for (let k = 0; k < n; k++) this.L.push({ i: i++, R, cls, air, off: R.T * k / n + i * 37 * air, v: null, lap: 0 }); } }
  /** Where flight f is at time T: x, y, z, heading, climb, bank, speed. */
  at(f, T) { const { S, N, T: P } = f.R, q = T + f.off, t = ((q % P) + P) % P; f.lap = Math.floor(q / P) % 100000; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (S[m * 8] <= t) a = m; else b = m; } const o = a * 8, k = clamp((t - S[o]) / Math.max(1e-6, S[o + 8] - S[o]), 0, 1); for (let e = 0; e < 7; e++) O[e] = S[o + 1 + e] + (S[o + 9 + e] - S[o + 1 + e]) * k; return O; }
  update(dt) {
    const g = this.g, c = g.camPos, far = [700, 1000, 1500, 2100][g.q], on = this.on && (g.rules?.traffic ?? 1) > 0 && g.settled; for (const f of this.L) {
      const p = this.at(f, g.time), d = Math.hypot(p[0] - c.x, p[2] - c.z), uid = `f${f.i}_${f.lap}`; let v = f.v; if (v && (v.gone || v.flight !== f)) v = f.v = null; if (v && (v.uid !== uid || !on || d > far * 1.15)) { g.dropVehicle(v); v = f.v = null; } if (!v) { if (!on || d > far || this.down.has(uid) || g.vehicles.has(uid)) continue; v = this.make(f, p, uid); if (!v) continue; }
      const ground = !f.air && p[1] < G0 + 0.3, s = p[6], cg = v.body.cg; v.p.set(p[0], (f.air ? p[1] : p[1] + cg), p[2]); v.q.setFromEuler(E.set(-p[4] - (ground || v.type === 'heli' ? 0 : 0.035), p[3], p[5])); if (v.type === 'heli' && v.D.key !== 'blimp') v.q.setFromEuler(E.set(0.1, p[3], p[5] * 0.8)); const cp = Math.cos(p[4]); v.v.set(Math.sin(p[3]) * cp * s, Math.sin(p[4]) * s, Math.cos(p[3]) * cp * s); v.w.set(0, 0, 0); v.laneV = s; v.air = !ground; v.engine = true; v.rpm = 0.6; v.rotor = v.prop = 1; v.throttle = ground && s < 20 ? 0.3 : f.air || p[4] > 0.03 || s > 60 ? 0.85 : 0.5; v.sleep = 1;
      if (ground && f.was === false && v.dist < 500) { g.sfx?.('skid', v.p, 0.8); for (let i = 0; i < 26; i++) g.fx.p(0, v.p.x + (Math.random() - 0.5) * 7, G0 + 0.4, v.p.z + (Math.random() - 0.5) * 8, v.v.x * 0.25, 0.8 + Math.random(), 0, 2.4, 1.2, 4.5, 0.86, 0.86, 0.88, 0.55); } f.was = ground;
    }
    void dt;
  }
  make(f, p, uid) {
    const g = this.g, r = new RNG((hash2(f.i, f.lap, 77) % 1e9) + 3), D = f.cls === 'heli' ? (() => { let q; do q = pickSpot(r, 'heli', 'air'); while (q.key === 'blimp'); return q; })() : pickSpot(r, f.cls, 'air'); if (!D) return null; const v = g.addVehicle(D.id, p[0], p[2], wrapAngle(p[3]), { uid, y: p[1], paint: streetPaint(r, D), sleep: true }); if (!v) return null; v.mode = 'lane'; v.flight = f; v.big = Math.max(v.big || 1, 4.6); f.v = v; f.was = undefined; return v;
  }
  /** Somebody interfered: from now on it is a normal aircraft. */
  woke(v) { const f = v.flight, g = this.g; if (!f) return; v.flight = null; f.v = null; this.down.add(v.uid); v.rev = (v.rev || 0) + 1; v.stray = true; v.ctl.throttle = v.throttle; if (v.hp < v.maxHp * 0.6 && !v.burn) v.burn = 0.01; g.traffic?.cars.add(v); g.net?.tell?.({ t: 'fw', u: v.uid }); }
  /** Another player's game took this one over. */
  taken(uid, P) { if (this.down.has(uid)) return; this.down.add(uid); if (this.down.size > 200) this.down.delete(this.down.values().next().value); const g = this.g, v = g.vehicles.get(uid); if (v?.flight) { v.flight.v = null; v.flight = null; v.stray = true; g.net.part(v, P.id); } }
  list() { return [...this.down].slice(-40); }
}
