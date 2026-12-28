// The people who own the bank inside the volcano: who stands where, how they find their way through tunnel,
// hall and balconies, and where the next ones come from. Everything else about them is in guards.js.
import { clamp } from '../core/util.js';
import { groundAt, pushCircle } from '../world/collide.js';
import { DECK, LONG, BALCONY, BARRACKS, BRIDGES, BAGS, along, tube, whereIn, inCanal } from '../world/caldera.js';
import { Guards } from './guards.js';

const O = {};

// ---------------------------------------------------------------- who stands where
const bag = (i) => { const [s, q] = BAGS[i], o = along(s + 1.7, {}); return { x: o.x - o.dz * q, z: o.z + o.dx * q, y: o.y, yaw: Math.atan2(-o.dx, -o.dz) }; }, W = -Math.PI / 2;
const KIND = {
  capo: { hp: 170, armor: 90, guns: ['frontier-longhorn'], acc: 0.44, speed: 4.4, range: 30, react: 0.5 },
  guard: { hp: 120, armor: 40, guns: ['deacon-45', 'barnstorm-12'], acc: 0.36, speed: 4.4, range: 22, react: 0.6 },
  cartel: { hp: 125, armor: 45, guns: ['molotka-mt-7', 'samovar', 'kurzschluss-9'], acc: 0.4, speed: 4.8, range: 30, react: 0.55 },
  sicario: { hp: 150, armor: 95, guns: ['grackle-standard-cqb', 'grackle-standard-cqb', 'barnstorm-12'], acc: 0.47, speed: 5.2, range: 28, react: 0.4 },
  sniper: { look: 'sicario', hp: 130, armor: 70, guns: ['woodpecker-7-62'], acc: 0.55, speed: 4.4, range: 100, react: 1.1 },
  heavy: { look: 'sicario', hp: 260, armor: 100, guns: ['pig-iron-60'], acc: 0.34, speed: 3.6, range: 34, react: 0.7 },
};
/** hold: stays in place as long as nobody comes round the corner. */
export const POSTS = [
  { front: 1, k: 'capo', x: 1351.8, z: -1705.4, y: null, yaw: W }, { front: 1, k: 'guard', x: 1353.4, z: -1714.9, y: null, yaw: W }, { front: 1, k: 'guard', x: 1342.5, z: -1711.6, y: null, yaw: W * 1.3 },
  { k: 'cartel', ...bag(1), hold: 1 }, { k: 'sicario', ...bag(2), hold: 1 }, { k: 'cartel', ...bag(3), hold: 1 }, { k: 'sicario', ...bag(5), hold: 1 },
  { k: 'sniper', x: 1464.6, z: -1780.4, y: 674, yaw: 0.9, hold: 2 }, { k: 'sniper', x: 1515, z: -1721.4, y: 674, yaw: -2.6, hold: 2 },
  { k: 'cartel', x: 1503.6, z: -1778.2, y: DECK, yaw: 0.4 }, { k: 'cartel', x: 1508.2, z: -1757, y: DECK, yaw: 2.6 }, { k: 'sicario', x: 1500, z: -1746.6, y: DECK, yaw: 3 }, { k: 'cartel', x: 1476.2, z: -1767.9, y: DECK, yaw: 1.4 }, { k: 'sicario', x: 1472.2, z: -1729.9, y: DECK, yaw: 1.8 }, { k: 'cartel', x: 1483.4, z: -1741.4, y: DECK, yaw: 1.5 },
  { k: 'heavy', x: 1460.4, z: -1747, y: DECK, yaw: 1.6, hold: 1 }, { k: 'cartel', x: 1531.6, z: -1755.8, y: DECK, yaw: 1.5 }, { k: 'sicario', x: 1543.6, z: -1748, y: DECK, yaw: 1.6 },
];

// ---------------------------------------------------------------- finding the way
const X0 = 1436, Z0 = -1790, NX = 74, NZ = 40, CX = (i) => X0 + (i % NX) * 2 + 1, CZ = (i) => Z0 + Math.floor(i / NX) * 2 + 1, MOUTH = [1515, -1785];
let FREE = null; const fields = new Map(), D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Two-metre squares of the floor one can walk on. Looked up once, when the walls are there. */
function floorplan() {
  FREE = new Uint8Array(NX * NZ); fields.clear(); let n = 0; for (let i = 0; i < FREE.length; i++) { const x = CX(i), z = CZ(i), w = whereIn(x, DECK + 0.5, z); if (!w || w === 'tunnel') continue; if (inCanal(x, z) && !BRIDGES.some(([m, h]) => Math.abs(z - m) < h - 0.4)) continue; const q = pushCircle(x, z, 0.42, DECK + 0.3, DECK + 1.7); if (Math.hypot(q.x - x, q.z - z) > 0.3) continue; FREE[i] = 1; n++; } return n;
}
export const plan = () => ({ FREE, NX, NZ, CX, CZ });
const cell = (x, z) => { const i = Math.floor((x - X0) / 2), j = Math.floor((z - Z0) / 2); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
function open(x, z) { let i = cell(x, z); if (i >= 0 && FREE[i]) return i; let b = -1, bd = 40; for (let j = 0; j < FREE.length; j++) if (FREE[j]) { const d = (CX(j) - x) ** 2 + (CZ(j) - z) ** 2; if (d < bd) { bd = d; b = j; } } return b; }
/** Steps from everywhere to one square. */
function field(to) {
  let F = fields.get(to); if (F) return F; F = new Int16Array(NX * NZ).fill(-1); const Q = [to]; F[to] = 0; for (let h = 0; h < Q.length; h++) { const i = Q[h], x = i % NX, z = (i / NX) | 0; for (let k = 0; k < 4; k++) { const a = x + D8[k][0], b = z + D8[k][1], j = b * NX + a; if (a < 0 || b < 0 || a >= NX || b >= NZ || F[j] >= 0 || !FREE[j]) continue; F[j] = F[i] + 1; Q.push(j); } }
  if (fields.size > 40) fields.delete(fields.keys().next().value); fields.set(to, F); return F;
}
function down8(F, i) { const x = i % NX, z = (i / NX) | 0; let b = i, bd = F[i]; for (let k = 0; k < 8; k++) { const a = x + D8[k][0], c = z + D8[k][1], j = c * NX + a; if (a < 0 || c < 0 || a >= NX || c >= NZ || F[j] < 0) continue; if (k > 3 && (!FREE[z * NX + a] || !FREE[c * NX + x])) continue; if (F[j] < bd) { bd = F[j]; b = j; } } return b; }
function clear(x, z, u, v) { const n = Math.ceil(Math.hypot(u - x, v - z) / 0.7); for (let k = 1; k < n; k++) { const j = cell(x + (u - x) * k / n, z + (v - z) * k / n); if (j < 0 || !FREE[j]) return false; } return true; }
const W2 = [0, 0], to = (x, z) => { W2[0] = x; W2[1] = z; return W2; };
function flow(x, z, tx, tz) { const i = open(x, z), t = open(tx, tz); if (i < 0 || t < 0) return null; const F = field(t); if (F[i] <= 0) return F[i] < 0 ? null : null; let j = i, b = -1; for (let k = 0; k < 10; k++) { const n = down8(F, j); if (n === j) break; j = n; if (!clear(x, z, CX(j), CZ(j))) break; b = j; if (F[j] === 0) return null; } if (b < 0) b = down8(F, i); return to(CX(b), CZ(b)); }
const up = (x, y, z) => { if (y < DECK + 1) return -1; for (let i = 0; i < 2; i++) { const b = BALCONY[i]; if (x > b.x0 - 0.5 && x < b.x1 + 0.5 && z > Math.min(b.z0, b.foot[1]) - 1 && z < Math.max(b.z1, b.foot[1]) + 1 && (y > b.y - 1 || Math.abs(x - b.foot[0]) < 1.6)) return i; } return -1; };
/** Next point on the way from a to (x, y, z), or null when it is straight ahead. */
export function route(px, py, pz, x, y, z) {
  if (!FREE) return null; const a = whereIn(px, py + 0.5, pz, 0.6), b = whereIn(x, y + 0.5, z, 0.6); if (!a && !b) return null; const ia = a === 'hall' ? up(px, py, pz) : -1, ib = b === 'hall' ? up(x, y, z) : -1;
  if (ia >= 0) { if (ib === ia) return null; const B = BALCONY[ia]; if (py > B.y - 0.4 && Math.hypot(px - B.top[0], pz - B.top[1]) > 0.8) return to(...B.top); return to(...B.foot); }
  if (!a || a === 'tunnel') { const s = a ? tube(px, pz, 6, py).s : -3; if (b === 'tunnel') { const e = tube(x, z, 6, y).s; if (Math.abs(e - s) < 7) return null; along(clamp(s + Math.sign(e - s) * 5.5, 1, LONG), O); return to(O.x, O.z); } if (!b) { if (s < 6) return null; along(s - 5.5, O); return to(O.x, O.z); } if (s < LONG - 4) { along(Math.max(2, s + 5.5), O); return to(O.x, O.z); } if (pz < MOUTH[1] - 0.6) return to(...MOUTH); }
  if (!b || b === 'tunnel') { if (Math.hypot(px - MOUTH[0], pz - MOUTH[1]) < 3) { along(LONG - 4, O); return to(O.x, O.z); } return flow(px, pz, ...MOUTH) || to(...MOUTH); }
  if (ib >= 0) { const B = BALCONY[ib]; if (Math.hypot(px - B.foot[0], pz - B.foot[1]) < 1.5) return to(...B.top); return flow(px, pz, ...B.foot) || to(...B.foot); }
  return flow(px, pz, x, z);
}

export class Cartel extends Guards {
  constructor(C) {
    super(C, { tag: 'cb', team: 'cartel', kind: KIND, posts: POSTS, base: 709.6, crew: ['cartel', 'sicario'], fleet: { cars: ['conductor', 'big-sky', 'landgraf'], heli: 'kingfisher', paint: [0, 0, 'gloss'] },
      say: { spot: 'cal spot', alarm: 'cal alarm', flee: 'cal lava', chase: 'cal chase', after: 'The cartel wants its money back. Shake them off.' } });
  }
  at(p) { return p.x > 1326 && p.x < 1590 && p.z > -1846 && p.z < -1690 && p.y < 716; }
  way(a, x, y, z) { return route(a.p.x, a.p.y, a.p.z, x, y, z); }
  update(dt) { if (this.C.on && !FREE && this.C.solid()) floorplan(); super.update(dt); }
  /** Reinforcements: out of the barracks, or down the tunnel when the hall is watched from inside. */
  send(S, n, id) {
    const g = this.g, first = S.wv === 0, T = S.vd ? g.time - S.vd : 0; if (T > 120 || !this.due(S, n, S.vd ? 6 + 2 * n : 4 + 2 * (n - 1), S.vd ? 34 : first ? 16 : clamp(32 - n * 2.5, 20, 30))) return; this.wave(Math.min(6, 3 + (n >> 1)), !!S.vd || S.wv % 3 === 2, id);
  }
  wave(n, top, id) {
    const g = this.g, C = this.C, L = C.crowd, w = C.S.wv; let s = 0; if (top) { for (const e of [10, 60, 110]) { along(e, O); if (L.every((o) => Math.hypot(o.p.x - O.x, o.p.z - O.z) > 42 || Math.abs(o.p.y - O.y) > 14)) { s = e; break; } } if (!s && !C.S.vd) top = false; if (!s && C.S.vd) return; } if (C.S.vd && g.time > C.S.vd + 8) top = true; if (top && !s) return;
    C.set('wv', w + 1); C.set('wt', g.time); for (let j = 0; j < n; j++) { const u = `${id}w${w}_${j}`; if (g.actors.has(u)) continue; let a; if (top) { along(s + (j >> 1) * 1.6, O); const q = j & 1 ? 1.1 : -1.1; a = this.spawn(u, j ? 'sicario' : 'cartel', w * 11 + j, O.x - O.dz * q, O.y, O.z + O.dx * q, Math.atan2(O.dx, O.dz)); } else a = this.spawn(u, 'sicario', w * 11 + j, BARRACKS.x + (j % 3 - 1) * 1.05, DECK, BARRACKS.z - 1.1 - (j / 3 | 0) * 1.1, Math.PI); a.equip(a.pack); if (!j) g.peds.say(a, 'cal wave'); }
  }
  /** The two at the gate are paid to look like power station guards. They start with words. */
  front(a, m, b, d, dt) { const g = this.g; if (!b || d > 26) { m.near = Math.max(0, (m.near || 0) - dt); return; } const gun = b.aim && b.D && b.D.cls !== 'melee', C = this.C; m.near = (m.near || 0) + dt * (d < 7 ? 1.5 : d < 13 ? 1 : 0) + (gun && d < 24 ? dt * 5 : 0) + (C.S.gt && d < 9 ? dt * 4 : 0); const talk = (k, w) => { if ((this[w] || 0) > g.time) return; this[w] = g.time + 25; a.sayT = 0; g.peds.say(a, k); }; if (m.near > 1 && !m.w1) { m.w1 = true; talk('cal front', 'saidA'); } if (m.near > 8 && !m.w2) { m.w2 = true; talk('cal warn', 'saidB'); } if (m.near > 13) { for (const o of this.men.values()) if (POSTS[o.ai?.post]?.front && o.mode !== 'remote') { o.ai.foe = b; this.rouse(o, b); } } }
  /** The first ones come out of the station yard. */
  yard(p) { const d = Math.hypot(p.p.x - 1340, p.p.z + 1706); return d > 45 && d < 190 && !this.g.seen(1341, 709, -1705) ? [1341, groundAt(1341, -1705, 710, 0.5).h, -1705, W] : null; }
}
