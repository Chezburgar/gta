// The people who own the bank inside the volcano: who stands where, how they notice you, how they find
// their way through tunnel, hall and balconies, and the cars that come after the money.
// One player's browser runs all of them: the one with the lowest id among those who are there.
import * as THREE from 'three';
import { clamp, damp, angleDiff, TAU } from '../core/util.js';
import { groundAt, pushCircle } from '../world/collide.js';
import { nearestRoad, gpsRoute } from '../world/roads.js';
import { DECK, LONG, BALCONY, BARRACKS, BRIDGES, BAGS, HALL, GATE, along, down, tube, whereIn, inCanal } from '../world/caldera.js';
import { lookOf } from '../data/people.js';
import { GUN } from '../data/guns.js';
import { Actor } from './actor.js';
import { at } from './traffic.js';
import { NAV, fight, walkTo, steerTo, hoverTo, sees } from './npc.js';
import { SAY } from './peds.js';

const V3 = THREE.Vector3, A = new V3(), P = [0, 0, 0, 0, 0], O = {}, R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
Object.assign(SAY, {
  'cal front': ['Private power station. Turn around.', 'Tours are cancelled. Since 1987.', 'Geothermal stuff in there. Very boring. Goodbye.', 'Nothing to see here but steam.', 'You’re lost. Trust me on that.'],
  'cal warn': ['I won’t say it again. Leave.', 'You have five seconds to find another view.', 'The boss doesn’t want visitors. Neither do I.'],
  'cal spot': ['Who let YOU in?!', 'Intruder!', 'Wrong volcano, friend!', 'You’re not on the list!'],
  'cal alarm': ['Hit the alarm! HIT IT!', 'Lock it down! LOCK IT DOWN!', 'Everybody down here! NOW!'],
  'cal wave': ['Keep them away from that door!', 'Feed them to the lake!', 'Double pay for whoever ends this!', 'Protect the vault!'],
  'cal lava': ['Who opened the vault?! THE LAVA!', 'Forget the money! RUN!', 'A bank in a volcano. I SAID it was stupid!', 'My other job was in a cheese shop!'],
  'cal chase': ['That’s OUR money!', 'Nobody robs the Caldera!', 'Pull over and we’ll only be a little bit angry!'],
});
SAY.idle.push('Trucks go up to that power station every night. Come down empty.', 'My cousin works at Cinder Geothermal. Drives a gold car. On a technician’s wage!', 'The volcano hums at night. My neighbour says it’s counting money.');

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
/** Alone, one is up against three at a time, and they miss more. Every further player makes them better. */
const EASE = [0.6, 0.6, 0.8, 0.92, 1];
/** hold: stays in place as long as nobody comes round the corner. */
export const POSTS = [
  { k: 'capo', x: 1351.8, z: -1705.4, y: null, yaw: W }, { k: 'guard', x: 1353.4, z: -1714.9, y: null, yaw: W }, { k: 'guard', x: 1342.5, z: -1711.6, y: null, yaw: W * 1.3 },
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

export class Cartel {
  constructor(C) {
    const g = C.g; this.C = C; this.g = g; this.men = new Map(); this.H = null; this.hostT = 0; this.waveT = 0; const old = NAV.via, V = [0, 0, 0];
    NAV.via = (a, x, z) => { const p = a.p; if (!C.on || p.x < 1326 || p.x > 1590 || p.z < -1846 || p.z > -1690 || p.y > 716) return old ? old(a, x, z) : null; const m = a.ai; V[1] = m?.ty ?? (a.friend && g.player ? g.player.p.y : p.y); return route(p.x, p.y, p.z, x, V[1], z); };
    g.on('death', (a, by) => { const m = a.ai; if (!m?.cal) return; this.men.delete(a.uid); if (a.mode === 'remote') return; if (m.post >= 0) C.set('gn', 1 << m.post); if (m.post === 0 && !C.S.kc) C.set('kc', g.time); a.ai = { mode: 'x', fixed: false }; a.hostile = false; g.peds?.list.add(a); void by; });
    g.on('death', (a, by) => { if (a.team !== 'cartel' || !by?.isMe || a.dist > 80) return; const q = R(), y = a.p.y + 0.4; if (q < 0.26) g.life.drop('health', a.p.x, y, a.p.z, 45); else if (q < 0.46) g.life.drop('armor', a.p.x, y, a.p.z, 40); else if (q < 0.72) g.life.drop('ammo', a.p.x, y, a.p.z, pick(['rifle', 'light', 'shell']), { n: 45 }); });
    g.on('hurtBy', (a, by) => { const m = a.ai; if (!m?.cal || a.mode === 'remote' || !by || by.team === 'cartel') return; m.foe = by; m.seen = true; m.lastT = g.time; this.rouse(a, by); });
    g.on('shot', (a, G) => { if (!C.on || !a || a.team === 'cartel' || !this.men.size || !C.spot(a.p, 12)) return; const hear = G.silent ? 9 : 75; for (const b of this.men.values()) if (b.mode !== 'remote' && !b.dead && far(b.p, a.p) < hear) { b.ai.foe ||= a; this.rouse(b, a); } });
  }
  /** Something is wrong. The first one to get to the radio wakes up the whole mountain. */
  rouse(a, by) { const m = a.ai, g = this.g; if (m.hot) return; m.hot = g.time; m.radio = g.time + rr(3.5, 6.5); void by; if (R() < 0.7) g.peds.say(a, 'cal spot'); }
  clear() { for (const a of [...this.g.actors.values()]) if (a.ai?.cal && a.mode !== 'remote') this.g.dropActor(a); this.men.clear(); }

  update(dt) {
    const g = this.g, C = this.C, S = C.S; if (C.on && !FREE && C.solid()) floorplan(); if (C.host) { this.hostT += dt; this.keep(dt); } else this.hostT = 0;
    if ((this.tkT = (this.tkT || 0) - dt) <= 0) { this.tkT = 0.4; this.turns(); }
    for (const [k, a] of this.men) { if (a.gone || a.dead) { this.men.delete(k); continue; } if (a.mode === 'remote' || !a.ai) continue; if (!C.crowd.length || (!g.world.live?.size && 0)) { a.wx = a.wz = 0; continue; } this.man(a, a.ai, dt); } this.hunt(dt); void S;
  }
  /** Three or four at a time go for the same person, the closest ones first. The others keep their heads down and wait for a gap. */
  turns() { const n = new Map(), L = []; for (const a of this.men.values()) if (a.ai?.hot && a.ai.foe && a.ai.seen && !a.dead && a.mode !== 'remote') L.push(a); L.sort((a, b) => far(a.p, a.ai.foe.p) + (a.ai.hold > 1 ? 60 : 0) - far(b.p, b.ai.foe.p) - (b.ai.hold > 1 ? 60 : 0)); for (const a of L) { const f = a.ai.foe, k = n.get(f) || 0; a.ai.go = k < (this.C.crowd.length > 1 ? 4 : 3); n.set(f, k + 1); } }
  // ---------------------------------------------------------------- filling the posts
  keep(dt) {
    const g = this.g, C = this.C, S = C.S, L = C.crowd, id = 'cb' + S.n + '.'; this.kt = (this.kt || 0) - dt; if (this.kt > 0) return; this.kt = 0.3;
    // whoever is here runs them, not somebody at the other end of the island
    for (const a of g.actors.values()) { if (a.dead || !a.uid.startsWith?.('cb')) continue; if (a.mode === 'remote') { if (g.net?.on) g.net.claim(a); if (a.mode === 'remote') continue; } if (!a.uid.startsWith(id)) { if (!g.seen(a.p.x, a.p.y + 1, a.p.z)) g.dropActor(a); continue; } if (!a.ai?.cal) this.fit(a); this.men.set(a.uid, a); } if (this.hostT < 0.7) return;
    if (!S.vd || g.time < S.vd + 2) POSTS.forEach((q, i) => { if (S.gn >> i & 1 || g.actors.has(id + i)) return; let d = 1e9; for (const o of L) d = Math.min(d, Math.hypot(o.p.x - q.x, o.p.z - q.z)); if (d < 92) this.post(q, i, id + i); });
    if (!S.al) return; const n = L.length, T = S.vd ? g.time - S.vd : 0, most = S.vd ? 6 + 2 * n : 4 + 2 * (n - 1); if (S.wv >= most || this.men.size > 11 + 2 * n || !L.some((o) => C.spot(o.p))) return; const first = S.wv === 0, gap = S.vd ? 34 : first ? 16 : clamp(32 - n * 2.5, 20, 30); if (g.time - Math.max(S.wt, S.al) < gap || T > 120) return; this.wave(Math.min(6, 3 + (n >> 1)), !!S.vd || S.wv % 3 === 2, id);
  }
  fit(a) { const k = a.uid.split('.')[1], w = k[0] === 'w', i = w ? -1 : +k, q = POSTS[i], K = w ? (a.sort === 'sicario' ? KIND.sicario : KIND.cartel) : KIND[q?.k] || KIND.cartel; a.team = 'cartel'; a.ai = { mode: 'cartel', cal: true, fixed: true, post: i, K, hold: q?.hold || 0, hot: w || this.C.S.al ? this.g.time : 0, radio: 1e12, scan: rr(0, 0.4), yaw: q?.yaw ?? a.yaw, t: rr(1, 5) }; a.pack ||= pick(K.guns); if (w) a.ai.wave = true; this.g.peds?.list.delete(a); }
  spawn(uid, kind, seed, x, y, z, yaw) { const g = this.g, K = KIND[kind], a = g.addPed(K.look || kind, x, z, { uid, seed, y, yaw, owner: g.myId, hp: K.hp, armor: K.armor }); a.pack = K.guns[seed % K.guns.length]; a.team = 'cartel'; this.fit(a); a.ai.K = K; this.men.set(uid, a); return a; }
  post(q, i, uid) { const y = q.y ?? groundAt(q.x, q.z, 709.6, 0.5).h, a = this.spawn(uid, q.k, (this.C.S.n * 31 + i * 7) % 997, q.x, y, q.z, q.yaw); a.ai.home = [q.x, y, q.z]; if (i > 2 || this.C.S.al) a.equip(a.pack); return a; }
  /** Reinforcements: out of the barracks, or down the tunnel when the hall is watched from inside. */
  wave(n, top, id) {
    const g = this.g, C = this.C, L = C.crowd, w = C.S.wv; let s = 0; if (top) { for (const e of [10, 60, 110]) { along(e, O); if (L.every((o) => Math.hypot(o.p.x - O.x, o.p.z - O.z) > 42 || Math.abs(o.p.y - O.y) > 14)) { s = e; break; } } if (!s && !C.S.vd) top = false; if (!s && C.S.vd) return; } if (C.S.vd && g.time > C.S.vd + 8) top = true; if (top && !s) return;
    C.set('wv', w + 1); C.set('wt', g.time); for (let j = 0; j < n; j++) { const u = `${id}w${w}_${j}`; if (g.actors.has(u)) continue; let a; if (top) { along(s + (j >> 1) * 1.6, O); const q = j & 1 ? 1.1 : -1.1; a = this.spawn(u, j ? 'sicario' : 'cartel', w * 11 + j, O.x - O.dz * q, O.y, O.z + O.dx * q, Math.atan2(O.dx, O.dz)); } else a = this.spawn(u, 'sicario', w * 11 + j, BARRACKS.x + (j % 3 - 1) * 1.05, DECK, BARRACKS.z - 1.1 - (j / 3 | 0) * 1.1, Math.PI); a.equip(a.pack); if (!j) g.peds.say(a, 'cal wave'); }
  }

  // ---------------------------------------------------------------- one of them
  man(a, m, dt) {
    const g = this.g, C = this.C, S = C.S, t = g.time; if (a.human.rag || a.veh || (a.out && !a.out.free)) return; m.scan -= dt; if (m.scan <= 0) { m.scan = rr(0.22, 0.4); this.look(a, m, 0.3); }
    if (m.hot && !S.al && t > m.radio) { C.set('al', t); g.peds.say(a, 'cal alarm'); } if (S.al && !m.hot && (m.post > 2 || (m.foe && far(m.foe.p, a.p) < 40))) m.hot = t;
    const f = m.foe; if (!m.hot || !f || f.dead || f.gone) return this.wait(a, m, dt); a.hostile = true; if (a.gun !== a.pack) a.equip(a.pack); m.ty = f.p.y; const K = m.K, d = far(f.p, a.p);
    if (C.level() > a.p.y - 0.6 && !m.panic) { m.panic = true; if (R() < 0.6) g.peds.say(a, 'cal lava'); } if (m.panic && d > 14) { a.aim = a.crouch = false; m.ty = 707; walkTo(a, GATE.x + 6, GATE.z, 6.2, dt); return; }
    if (m.seen) m.lostT = t; if (m.hold && !m.seen && (m.hold > 1 || t - (m.lostT || m.hot) < 26)) { const h = m.home; if (h && Math.hypot(h[0] - a.p.x, h[2] - a.p.z) > 1.2 && Math.abs(h[1] - a.p.y) < 1.5) { a.aim = a.crouch = false; walkTo(a, h[0], h[2], 3.4, dt); return; } a.wx = a.wz = 0; a.aim = true; a.crouch = m.hold < 2 && Math.sin(t * 0.7 + m.yaw) > -0.2; a.pitch = damp(a.pitch, 0, 5, dt); a.face(m.lastX !== undefined && t - (m.lostT || 0) < 12 ? Math.atan2(m.lastX - a.p.x, m.lastZ - a.p.z) : m.yaw, 5, dt); return; }
    if (m.seen && !m.go && d < 45) { a.aim = true; a.crouch = d > 6; a.wx = a.wz = 0; a.pitch = damp(a.pitch, 0, 5, dt); a.face(Math.atan2(f.p.x - a.p.x, f.p.z - a.p.z), 6, dt); return; }
    const n = Math.min(4, C.crowd.length); fight(g, a, f, dt, { acc: K.acc * EASE[n], speed: K.speed, range: K.range, react: K.react * (n < 2 ? 1.4 : 1), hold: !!m.hold });
  }
  /** Who is there, and can this one see them? */
  look(a, m, dt) {
    const g = this.g, C = this.C, S = C.S; let b = null, bd = 1e9; const awake = m.hot || S.al; for (const o of C.crowd) { const p = o.p, d = Math.hypot(p.x - a.p.x, p.z - a.p.z) + Math.abs(p.y - a.p.y) * 1.5; if (d > (awake ? 130 : 48)) continue; m.eyeT = 0; const s = sees(g, a, o, 110), w = d + (s ? 0 : 60) - (o === m.foe ? 8 : 0); if (!awake && !s) continue; if (w < bd) { bd = w; b = o; m.s2 = s; } } if (m.foe && m.foe.kind !== 'player' && !m.foe.dead && !m.foe.gone && far(m.foe.p, a.p) < 40 && bd > 25) { m.seen = sees(g, a, m.foe, 60); return; }
    m.foe = b; m.seen = !!b && !!m.s2; if (!b || awake || m.post < 3) { m.spot = 0; if (m.post >= 0 && m.post < 3 && !awake) this.front(a, m, b, bd, dt); return; }
    const off = Math.abs(angleDiff(a.yaw, Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z))); m.spot = off < 1.5 || bd < 6 ? (m.spot || 0) + dt * (b.crouch ? 0.6 : 1) * clamp(1.9 - bd / 32, 0.35, 2) : Math.max(0, (m.spot || 0) - dt); if (m.spot > 0.62) this.rouse(a, b);
  }
  /** The two at the gate are paid to look like power station guards. They start with words. */
  front(a, m, b, d, dt) { const g = this.g; if (!b || d > 26) { m.near = Math.max(0, (m.near || 0) - dt); return; } const gun = b.aim && b.D && b.D.cls !== 'melee', C = this.C; m.near = (m.near || 0) + dt * (d < 7 ? 1.5 : d < 13 ? 1 : 0) + (gun && d < 24 ? dt * 5 : 0) + (C.S.gt && d < 9 ? dt * 4 : 0); const talk = (k, w) => { if ((this[w] || 0) > g.time) return; this[w] = g.time + 25; a.sayT = 0; g.peds.say(a, k); }; if (m.near > 1 && !m.w1) { m.w1 = true; talk('cal front', 'saidA'); } if (m.near > 8 && !m.w2) { m.w2 = true; talk('cal warn', 'saidB'); } if (m.near > 13) { for (const o of this.men.values()) if (o.ai?.post < 3 && o.mode !== 'remote') { o.ai.foe = b; this.rouse(o, b); } } }
  /** Nothing going on: back to the post, look around, shift from one foot to the other. */
  wait(a, m, dt) {
    const g = this.g, h = m.home, b = m.foe; a.hostile = false; a.aim = false; a.crouch = false; m.ty = h?.[1]; if (m.wave || !h) { a.wx = a.wz = 0; if (!m.foe && m.wave) { const o = this.C.crowd[0]; if (o) { m.ty = o.p.y; walkTo(a, o.p.x, o.p.z, 4.6, dt); } } return; } if (Math.hypot(h[0] - a.p.x, h[2] - a.p.z) > 0.9) { walkTo(a, h[0], h[2], 1.7, dt); return; }
    a.wx = a.wz = 0; m.t -= dt; if (m.t <= 0) { m.t = rr(3, 8); m.off = rr(-0.9, 0.9); a.emote = a.gun ? null : R() < 0.3 ? 'fold' : null; } const y = b && m.post < 3 && far(b.p, a.p) < 18 ? Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z) : m.yaw + (m.off || 0); a.face(y, 2.4, dt); void g;
  }

  // ---------------------------------------------------------------- after the money
  /** Is anybody still behind you? */
  get chased() { const H = this.H; return !!H && this.g.time < H.end && (H.left > 0 || H.cars.some((v) => this.alive(v))); }
  alive(v) { const p = this.g.player; return !v.gone && !v.dead && (v.hunt.men.some((a) => !a.dead && !a.gone)) && far(v.p, p.p) < 340; }
  start(n) { const g = this.g; if (this.H || (g.player.veh && g.player.seat !== 0 && g.player.veh.driver?.kind === 'player')) return; this.H = { left: n, t: 5, cars: [], end: g.time + 175 }; g.hud?.note('The cartel wants its money back. Shake them off.', 'cars', true); }
  hunt(dt) {
    const H = this.H, g = this.g, p = g.player; if (!H) return; if (!p || p.dead || g.time > H.end || (!H.left && !H.cars.some((v) => this.alive(v)))) { H.over = (H.over || 0) + dt; if (H.over < 1.5 && p && !p.dead) return; for (const v of H.cars) this.scrap(v, true); H.cars = H.cars.filter((v) => !v.gone); if (!H.cars.length || p?.dead || H.over > 60) { this.H = null; } H.left = 0; return; } H.over = 0;
    const air = p.veh && (p.veh.type === 'heli' || p.veh.type === 'plane') && p.veh.p.y > groundAt(p.p.x, p.p.z, p.p.y).h + 14; H.t -= dt; if (H.t <= 0 && H.left > 0 && H.cars.filter((v) => this.alive(v)).length < 2) { H.t = 3; if (air ? this.sendHeli(H) : this.sendCar(H)) { H.t = rr(13, 20); H.left -= air ? 2 : 1; H.left = Math.max(0, H.left); } }
    for (const v of H.cars) if (!this.scrap(v)) (v.type === 'heli' ? this.fly(v, p, dt) : this.drive(v, p, dt)); H.cars = H.cars.filter((v) => !v.gone); for (const v of H.cars) for (const a of v.hunt.men) if (!a.veh && !a.dead && !a.gone && a.mode !== 'remote') { a.hostile = true; if (a.gun !== a.pack) a.equip(a.pack); const d = far(a.p, p.p); if (d > 150 && !g.seen(a.p.x, a.p.y + 1, a.p.z)) { g.dropActor(a); continue; } fight(g, a, p, dt, { acc: 0.4, speed: 5, range: 28, react: 0.5 }); }
  }
  /** Out of the way once they have lost you, or once there is only a wreck left. */
  scrap(v, all) { const g = this.g, p = g.player, d = far(v.p, p?.p || v.p), out = !g.seen(v.p.x, v.p.y, v.p.z); if (v.gone) return true; if (v.driver?.kind === 'player') { v.keep = false; for (const a of v.hunt.men) if (a.veh === v && !a.dead) a.leave(false); return true; } if (d > 340 || (out && d > (all ? 60 : 110) && (all || v.dead || !this.alive(v)))) { const L = v.hunt.men.filter((a) => a.veh === v || (all && !a.dead)); g.dropVehicle(v); for (const a of L) if (!a.gone) g.dropActor(a); return true; } return v.dead; }
  crew(v, n, H) { const g = this.g; v.hunt = { men: [], rt: 0, route: null }; v.engine = true; v.keep = true; v.sleep = 0; v.npc = { kind: 'cartel', seed: 1 }; g.traffic?.cars.delete(v); for (let i = 0; i < Math.min(n, v.seats.length); i++) { const k = i ? 'sicario' : 'cartel', K = KIND[k], a = new Actor(g, lookOf(k, Math.floor(R() * 40)), { kind: 'ped', owner: g.myId, hp: K.hp, armor: 40, x: v.p.x, y: v.p.y, z: v.p.z }); a.sort = k; a.team = 'cartel'; a.ai = { mode: 'hunt', fixed: true }; a.pack = pick(K.guns); g.actors.set(a.uid, a); a.veh = v; a.seat = i; v.seats[i] = a; v.hunt.men.push(a); } H.cars.push(v); g.peds?.say(v.driver, 'cal chase'); return v; }
  sendCar(H) {
    const g = this.g, p = g.player, v0 = p.veh, fx = v0 ? Math.sin(v0.yaw) : 0, fz = v0 ? Math.cos(v0.yaw) : 0, id = pick(['conductor', 'big-sky', 'landgraf']), n = H.cars.length ? 3 : 4;
    const put = (x, y, z, yaw, sp) => { if (g.vehNear(x, z, 4).length) return null; const v = g.addVehicle(id, x, z, yaw, { y, owner: g.myId, paint: [0, 0, 'gloss'] }); this.crew(v, n, H); v.v.set(Math.sin(yaw) * sp, 0, Math.cos(yaw) * sp); return v; };
    // the first ones come out of the station yard
    const dy = Math.hypot(p.p.x - 1340, p.p.z + 1706); if (dy > 45 && dy < 190 && !g.seen(1341, 709, -1705)) { const v = put(1341, groundAt(1341, -1705, 710, 0.5).h, -1705, W, 4); if (v) return v; }
    for (let k = 0; k < 10; k++) { const d = 75 + R() * 60, q = (v0 && v0.speed > 5 ? Math.atan2(-fx, -fz) + (R() - 0.5) * 1.5 : R() * TAU), h = nearestRoad(p.p.x + Math.sin(q) * d, p.p.z + Math.cos(q) * d, 50, (e) => !e.airport); if (!h) continue; at(h.e, 1, 2, h.s, P); if (Math.hypot(P[0] - p.p.x, P[2] - p.p.z) < 55 || g.seen(P[0], P[1] + 1, P[2])) continue; const dir = P[3] * (p.p.x - P[0]) + P[4] * (p.p.z - P[2]) > 0 ? 1 : -1; const v = put(P[0], P[1], P[2], Math.atan2(P[3] * dir, P[4] * dir), Math.min(22, 8 + (v0?.speed || 0) * 0.7)); if (v) return v; } return null;
  }
  sendHeli(H) { const g = this.g, p = g.player, q = R() * TAU, x = p.p.x + Math.cos(q) * 190, z = p.p.z + Math.sin(q) * 190, v = g.addVehicle('kingfisher', x, z, Math.atan2(p.p.x - x, p.p.z - z), { y: Math.max(groundAt(x, z, 1e9).h + 40, p.p.y + 20), owner: g.myId, paint: [0, 0, 'gloss'] }); this.crew(v, 2, H); v.rotor = 1; v.hunt.ph = R() * TAU; return v; }
  drive(v, p, dt) {
    const g = this.g, m = v.hunt, C = v.ctl, dr = v.driver, d = far(v.p, p.p); if (!dr || dr.dead || !dr.ai || dr.kind === 'player') { if (v.speed < 6) for (const a of m.men) if (a.veh === v && !a.dead) a.leave(false); return; } const pv = p.veh, same = Math.abs(v.p.y - p.p.y) < 7; m.st = (m.st || 0) - dt; if (m.st <= 0) { m.st = 0.3; m.sees = d < 75 && sees(g, dr, p, 90); }
    if ((!pv || pv.speed < 3) && d < 20 && same) { m.near = (m.near || 0) + dt; if (m.near > 0.3) { C.thr = v.speed > 3 ? -1 : 0; C.hand = 1; C.steer = 0; if (v.speed < 3.5) for (const a of m.men) if (a.veh === v && !a.dead) a.leave(false); return; } } else m.near = 0;
    let gx = p.p.x, gz = p.p.z, want = 36; if (m.sees && pv && d < 60) { const k = clamp(d / 28, 0, 1.1); gx += pv.v.x * k; gz += pv.v.z * k; want = clamp(pv.speed + 5 + d * 0.35, 8, 60); m.route = null; } else if (m.sees) want = clamp(d * 0.75, 6, 22); else { m.rt -= dt; if (!m.route || m.rt <= 0) { m.rt = 2.5 + R(); m.route = gpsRoute(v.p.x, v.p.z, gx, gz); m.i = 0; } const L = m.route; while (m.i < L.length - 1 && Math.hypot(L[m.i][0] - v.p.x, L[m.i][1] - v.p.z) < 9 + v.speed * 0.35) m.i++; if (m.i < L.length - 1) { [gx, gz] = L[m.i]; const n = L[m.i + 1], t = Math.abs(angleDiff(Math.atan2(gx - v.p.x, gz - v.p.z), Math.atan2(n[0] - gx, n[1] - gz))); want = t > 0.5 ? 13 : 34; } else want = clamp(d * 0.6, 8, 26); }
    steerTo(v, gx, gz, want, dt, { cars: true, skip: pv, hand: true }); if (v.brain.fails > 6 && d < 60) for (const a of m.men) if (a.veh === v) a.leave(false); if (m.sees && d < 48 && !v.M.closed) for (const a of m.men) if (a !== dr && a.veh === v && !a.dead) this.lean(a, p, dt);
  }
  /** Out of the window with it. */
  lean(a, p, dt) { const m = a.ai, v = a.veh; m.gt = (m.gt ?? 1 + R()) - dt; if (m.gt > 0) return; m.gt = 0.3 + R() * 0.5 + (R() < 0.22 ? 2 : 0); this.g.heat.shot(a, v, v.at((R() < 0.5 ? 1 : -1) * (v.body.W / 2 + 0.15), v.body.H * 0.66, 0.3, new V3()), p, GUN['levanter-nine'], 1.3); }
  fly(v, p, dt) { const m = v.hunt, d = far(v.p, p.p), a = v.seats[1], dr = v.driver; if (!dr || dr.dead) return; m.ph += dt * 0.2; hoverTo(v, p.p.x + Math.cos(m.ph) * 34, p.p.y + 9, p.p.z + Math.sin(m.ph) * 34, p.p.x, p.p.z, dt); if (!a || a.dead || d > 110) return; m.gt = (m.gt ?? 2) - dt; if (m.gt > 0) return; m.bn = (m.bn || 0) + 1; m.gt = m.bn % 6 ? 0.15 : 2.4 + R(); if (sees(this.g, a, p, 120)) this.g.heat.shot(a, v, v.at((R() < 0.5 ? 1 : -1) * 1.2, 0.8, 0.4, new V3()), p, GUN['samovar'], 1.6); }
}
export { HALL, A as TMP, down };
