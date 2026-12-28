// Who guards the big ones (heist.js): who stands where, how they notice you, how they find their way, whom they send
// for, and the cars, boats and helicopters that come after the money.
// One player's browser runs all of them: the one with the lowest id among those who are there.
import * as THREE from 'three';
import { clamp, damp, angleDiff, TAU } from '../core/util.js';
import { groundAt, pushCircle } from '../world/collide.js';
import { terrainHeight } from '../world/terrain.js';
import { nearestRoad, gpsRoute } from '../world/roads.js';
import { lookOf } from '../data/people.js';
import { GUN } from '../data/guns.js';
import { Actor } from './actor.js';
import { at } from './traffic.js';
import { NAV, fight, walkTo, steerTo, hoverTo, sees } from './npc.js';

const V3 = THREE.Vector3, P = [0, 0, 0, 0, 0], R = Math.random; export const rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Where one can walk in a place with several floors, stairs and all. It grows from a few points outwards, a little
 * every frame, by trying every step of the way, so it needs no plan of the place.
 */
export class Walk {
  /** seeds: [[x, y, z], ...] in the world, box: { x0, z0, x1, z1, y0, y1 } it stays in, F: the frame box and squares lie along. */
  constructor(seeds, box, step = 1.2, F = null) { this.box = box; this.step = step; this.F = F; this.X = []; this.Y = []; this.Z = []; this.I = []; this.L = []; this.at = new Map(); this.fields = new Map(); this.h = 0; this.done = false; for (const [x, y, z] of seeds) { const [i, j] = this.cell(x, z); this.node(i, groundAt(x, z, y + 0.3, 0.6).h, j); } }
  /** Column and row of a point. */
  cell(x, z) { const B = this.box, S = this.step, F = this.F; if (F) { const a = x - F.x, b = z - F.z; x = a * F.c + b * F.s; z = -a * F.s + b * F.c; } return [Math.round((x - B.x0) / S), Math.round((z - B.z0) / S)]; }
  node(i, y, j) { const k = j * 4096 + i, L = this.at.get(k); if (L) for (const n of L) if (Math.abs(this.Y[n] - y) < 0.25) return n; const n = this.X.length, u = this.box.x0 + i * this.step, w = this.box.z0 + j * this.step, F = this.F; this.I.push(i, j); this.X.push(F ? F.X(u, w) : u); this.Y.push(y); this.Z.push(F ? F.Z(u, w) : w); this.L.push([]); L ? L.push(n) : this.at.set(k, [n]); return n; }
  /** How high one stands after walking from (x, y, z) to (u, w), or null when something is in the way. */
  pace(x, y, z, u, w) { const d = Math.hypot(u - x, w - z), n = Math.max(1, Math.ceil(d / 0.42)); for (let k = 1; k <= n; k++) { const a = x + (u - x) * k / n, b = z + (w - z) * k / n, h = groundAt(a, b, y + 0.08, 0.42).h; if (h < y - 0.5) return null; y = h; const q = pushCircle(a, b, 0.27, y, y + 1.7, 0.5); if (Math.hypot(q.x - a, q.z - b) > 0.1) return null; } return y; }
  /** Learns more of it for ms milliseconds. True once all of it is known. */
  grow(ms = 1.5) {
    const B = this.box, S = this.step, t = performance.now(); while (this.h < this.X.length) { const a = this.h++, x = this.X[a], y = this.Y[a], z = this.Z[a], i = this.I[a * 2], j = this.I[a * 2 + 1]; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let u = B.x0 + (i + p) * S, w = B.z0 + (j + q) * S; if (u < B.x0 || u > B.x1 || w < B.z0 || w > B.z1) continue; const F = this.F; if (F) [u, w] = [F.X(u, w), F.Z(u, w)]; const h = this.pace(x, y, z, u, w); if (h === null || h < B.y0 || h > B.y1) continue; const b = this.node(i + p, h, j + q); if (!this.L[a].includes(b)) this.L[a].push(b); } if (!(this.h & 7) && performance.now() - t > ms) return false; }
    this.done = true; return true;
  }
  /** The square one stands on. */
  near(x, y, z) { const [i, j] = this.cell(x, z); let b = -1, bd = 1e9; for (let r = 0; r < 4; r++) { for (let p = -r; p <= r; p++) for (let q = -r; q <= r; q++) { if (Math.max(Math.abs(p), Math.abs(q)) !== r) continue; for (const n of this.at.get((j + q) * 4096 + i + p) || []) { const e = Math.abs(this.Y[n] - y); if (e > 1.4) continue; const d = Math.hypot(this.X[n] - x, this.Z[n] - z) + e; if (d < bd) { bd = d; b = n; } } } if (b >= 0) break; } return b; }
  /** Steps from everywhere to one square. */
  field(to) { let F = this.fields.get(to); if (F && F.length === this.X.length) return F; F = new Int16Array(this.X.length).fill(-1); const Q = [to]; F[to] = 0; for (let h = 0; h < Q.length; h++) { const a = Q[h]; for (const b of this.L[a]) if (F[b] < 0) { F[b] = F[a] + 1; Q.push(b); } } if (this.fields.size > 48) this.fields.delete(this.fields.keys().next().value); this.fields.set(to, F); return F; }
  /** Next point for somebody on the way to (x, y, z); null when it is straight ahead or can't be reached. */
  next(a, x, y, z) {
    const p = a.p, m = a.ai || (a.ai = {}), t = performance.now(); if (m.wkT > t && Math.hypot(m.wkX - x, m.wkZ - z) < 1.5 && (!m.wk || Math.hypot(m.wk[0] - p.x, m.wk[1] - p.z) > 0.5)) return m.wk; m.wkT = t + 260 + R() * 160; m.wkX = x; m.wkZ = z; m.wk = null; const i = this.near(p.x, p.y, p.z), e = this.near(x, y, z); if (i < 0 || e < 0 || i === e) return null; const F = this.field(e); if (F[i] < 0) return null;
    const W = [i]; let j = i; for (let k = 0; k < 14 && F[j] > 0; k++) { let b = j; for (const n of this.L[j]) if (F[n] >= 0 && F[n] < F[b]) b = n; if (b === j) break; W.push(j = b); } for (const k of [W.length - 1, 9, 6, 4, 3, 2, 1]) { if (k >= W.length || k < 1) continue; const n = W[k], h = k > 1 ? this.pace(p.x, p.y, p.z, this.X[n], this.Z[n]) : this.Y[n]; if (h === null || Math.abs(h - this.Y[n]) > 0.7) continue; if (F[n] === 0) return null; return (m.wk = [this.X[n], this.Z[n]]); } return null;
  }
}

export class Guards {
  /**
   * o: { tag: start of their ids, team, kind: { name: { look, hp, armor, guns, acc, speed, range, react } }, posts: [{ k, x, y, z, yaw, hold: 1 stays in
   * place as long as nobody comes round the corner, 2 always, front: talks first }], base: height to look for the ground from where a post has no y,
   * reach: metres from the nearest player at which a post is manned,
   * eye: how far they see [calm, on edge], ear, few: how many go for one player at a time [alone, with a crew], near: how far those out front let one come, say: { spot, alarm, wave, flee, chase, after, front, warn }, crew: two kinds that ride along, fleet: { cars, heli, boats, paint } }
   */
  constructor(C, o) {
    const g = C.g; this.C = C; this.g = g; this.o = o; this.men = new Map(); this.H = null; this.hostT = 0; this.mine = new RegExp(`^${o.tag}\\d+\\.`); const old = NAV.via; o.eye ||= [48, 130]; o.reach ||= 92; o.few ||= [3, 4];
    NAV.via = (a, x, z) => { const p = a.p; if (!C.on || !this.at(p)) return old ? old(a, x, z) : null; const m = a.ai; return this.way(a, x, m?.ty ?? (a.friend && g.player ? g.player.p.y : p.y), z); };
    g.on('death', (a, by) => { const m = a.ai; if (m?.hs !== this) return; this.men.delete(a.uid); if (a.mode === 'remote') return; if (m.post >= 0) C.set('gn', 1 << m.post); if (m.post >= 0) C.fallen?.(m.post, a); a.ai = { mode: 'x', fixed: false }; a.hostile = false; g.peds?.list.add(a); void by; });
    g.on('death', (a, by) => { if (a.team !== o.team || !by?.isMe || a.dist > 80) return; const q = R(), y = a.p.y + 0.4; if (q < 0.26) g.life.drop('health', a.p.x, y, a.p.z, 45); else if (q < 0.46) g.life.drop('armor', a.p.x, y, a.p.z, 40); else if (q < 0.72) g.life.drop('ammo', a.p.x, y, a.p.z, pick(['rifle', 'light', 'shell']), { n: 45 }); });
    g.on('hurtBy', (a, by) => { const m = a.ai; if (m?.hs !== this || a.mode === 'remote' || !by || by.team === o.team) return; m.foe = by; m.seen = true; m.lastT = g.time; this.rouse(a, by); });
    g.on('shot', (a, G) => { if (!C.on || !a || a.team === o.team || !this.men.size || !C.spot(a.p, 12)) return; const hear = G.silent ? 9 : o.ear || 75; for (const b of this.men.values()) if (b.mode !== 'remote' && !b.dead && far(b.p, a.p) < hear) { b.ai.foe ||= a; this.rouse(b, a); } });
  }
  /** Is this point somewhere they know their way? */
  at(p) { return this.C.spot(p, 20); }
  /** Next point on the way from where a is to (x, y, z), or null when it is straight ahead. */
  way(a, x, y, z) { return this.C.walk?.next(a, x, y, z) || null; }
  /** Something is wrong. The first one to get to the radio wakes up the whole place. */
  rouse(a) { const m = a.ai, g = this.g; if (m.hot) return; m.hot = g.time; m.radio = g.time + rr(...(this.o.radio || [3.5, 6.5])); if (R() < 0.7) g.peds.say(a, this.o.say.spot); }
  clear() { for (const a of [...this.g.actors.values()]) if (a.ai?.hs === this && a.mode !== 'remote') this.g.dropActor(a); this.men.clear(); }

  update(dt) {
    const g = this.g, C = this.C; if (C.host) { this.hostT += dt; this.keep(dt); } else this.hostT = 0; if ((this.tkT = (this.tkT || 0) - dt) <= 0) { this.tkT = 0.4; this.turns(); }
    for (const [k, a] of this.men) { if (a.gone || a.dead) { this.men.delete(k); continue; } if (a.mode === 'remote' || !a.ai) continue; if (!C.mob.length) { a.wx = a.wz = 0; continue; } this.man(a, a.ai, dt); } this.hunt(dt); void g;
  }
  /** Three or four at a time go for the same person, the closest ones first. The others keep their heads down and wait for a gap. */
  turns() { const n = new Map(), L = [], F = this.o.few; for (const a of this.men.values()) if (a.ai?.hot && a.ai.foe && a.ai.seen && !a.dead && a.mode !== 'remote') L.push(a); L.sort((a, b) => far(a.p, a.ai.foe.p) + (a.ai.hold > 1 ? 60 : 0) - far(b.p, b.ai.foe.p) - (b.ai.hold > 1 ? 60 : 0)); for (const a of L) { const f = a.ai.foe, k = n.get(f) || 0; a.ai.go = k < (this.C.crowd.length > 1 ? F[1] : F[0]); n.set(f, k + 1); } }

  // ---------------------------------------------------------------- filling the posts
  keep(dt) {
    const g = this.g, C = this.C, S = C.S, o = this.o, id = o.tag + S.n + '.'; this.kt = (this.kt || 0) - dt; if (this.kt > 0) return; this.kt = 0.3;
    // whoever is here runs them, not somebody at the other end of the island
    for (const a of g.actors.values()) { if (a.dead || !this.mine.test(a.uid)) continue; if (a.mode === 'remote') { if (g.net?.on) g.net.claim(a); if (a.mode === 'remote') continue; } if (!a.uid.startsWith(id)) { if (!g.seen(a.p.x, a.p.y + 1, a.p.z)) g.dropActor(a); continue; } if (a.ai?.hs !== this) this.fit(a); this.men.set(a.uid, a); } if (this.hostT < 0.7) return;
    if (!S.vd || g.time < S.vd + 2) o.posts.forEach((q, i) => { if (S.gn >> i & 1 || g.actors.has(id + i)) return; let d = 1e9; for (const o of C.mob) d = Math.min(d, Math.hypot(o.p.x - q.x, o.p.z - q.z)); if (d > o.reach || ((q.front || o.open) && d < 45 && g.time - C.newT < 15 && g.seen(q.x, (q.y ?? 0) + 1.4, q.z))) return; this.post(q, i, id + i); });
    if (S.al) this.send(S, C.crowd.length, id);
  }
  /** Sends for more of them, if it is time. Each place has its own way of getting them in. */
  send(S, n, id) { void S; void n; void id; }
  /** Notes a wave; false when it isn't time for one yet. most: how many there are, gap: seconds between them. */
  due(S, n, most, gap, cap = 11 + 2 * n) { const g = this.g; if (S.wv >= most || this.men.size > cap || !this.C.crowd.some((o) => this.C.spot(o.p))) return false; return g.time - Math.max(S.wt, S.al) >= gap; }
  fit(a) { const o = this.o, k = a.uid.split('.')[1], w = !/^\d+$/.test(k), i = w ? -1 : +k, q = o.posts[i], K = o.kind[w ? this.sortOf(a) : q?.k] || Object.values(o.kind)[0]; a.team = o.team; a.ai = { mode: o.team, cal: true, hs: this, fixed: true, post: i, K, hold: q?.hold || 0, hot: w || this.C.S.al ? this.g.time : 0, radio: 1e12, scan: rr(0, 0.4), yaw: q?.yaw ?? a.yaw, t: rr(1, 5) }; if (q) a.ai.home = [q.x, a.p.y, q.z]; a.pack ||= pick(K.guns); if (w) a.ai.wave = true; this.g.peds?.list.delete(a); }
  /** Which kind somebody is who came with a wave. */
  sortOf(a) { const K = this.o.kind; return K[a.sort] ? a.sort : Object.keys(K).find((k) => K[k].look === a.sort); }
  spawn(uid, kind, seed, x, y, z, yaw) { const g = this.g, K = this.o.kind[kind], a = g.addPed(K.look || kind, x, z, { uid, seed, y, yaw, owner: g.myId, hp: K.hp, armor: K.armor }); a.pack = K.guns[seed % K.guns.length]; a.team = this.o.team; this.fit(a); a.ai.K = K; this.men.set(uid, a); return a; }
  post(q, i, uid) { const y = q.y ?? groundAt(q.x, q.z, this.o.base, 0.5).h, a = this.spawn(uid, q.k, (this.C.S.n * 31 + i * 7) % 997, q.x, y, q.z, q.yaw); a.ai.home = [q.x, y, q.z]; if (!q.front || this.C.S.al) a.equip(a.pack); return a; }

  // ---------------------------------------------------------------- one of them
  man(a, m, dt) {
    const g = this.g, C = this.C, S = C.S, t = g.time; if (a.human.rag || a.veh || (a.out && !a.out.free)) return; m.scan -= dt; if (m.scan <= 0) { m.scan = rr(0.22, 0.4); this.look(a, m, 0.3); }
    if (m.hot && !S.al && t > m.radio) { C.set('al', t); g.peds.say(a, this.o.say.alarm); } if (S.al && !m.hot && (!m.front || (m.foe && far(m.foe.p, a.p) < 40))) m.hot = t;
    const f = m.foe; if (!m.hot || !f || f.dead || f.gone) return this.wait(a, m, dt); a.hostile = true; if (a.gun !== a.pack) a.equip(a.pack); m.ty = f.p.y; const K = m.K, d = far(f.p, a.p), W = C.danger?.(a); if (W && !m.panic) { m.panic = true; if (R() < 0.6) g.peds.say(a, this.o.say.flee); } if (m.panic && W && d > 14) { a.aim = a.crouch = false; m.ty = W[1]; walkTo(a, W[0], W[2], 6.2, dt); return; }
    if (m.seen) m.lostT = t; if (m.hold && !m.seen && (m.hold > 1 || t - (m.lostT || m.hot) < 26)) { const h = m.home; if (h && Math.hypot(h[0] - a.p.x, h[2] - a.p.z) > 1.2 && Math.abs(h[1] - a.p.y) < 1.5) { a.aim = a.crouch = false; walkTo(a, h[0], h[2], 3.4, dt); return; } a.wx = a.wz = 0; a.aim = true; a.crouch = m.hold < 2 && Math.sin(t * 0.7 + m.yaw) > -0.2; a.pitch = damp(a.pitch, 0, 5, dt); a.face(m.lastX !== undefined && t - (m.lostT || 0) < 12 ? Math.atan2(m.lastX - a.p.x, m.lastZ - a.p.z) : m.yaw, 5, dt); return; }
    if (m.seen && !m.go && d < 45) { a.aim = true; a.crouch = d > 6; a.wx = a.wz = 0; a.pitch = damp(a.pitch, 0, 5, dt); a.face(Math.atan2(f.p.x - a.p.x, f.p.z - a.p.z), 6, dt); return; }
    const n = Math.min(4, C.crowd.length); fight(g, a, f, dt, { acc: K.acc * EASE[n], speed: K.speed, range: K.range, react: K.react * (n < 2 ? 1.4 : 1), hold: !!m.hold });
  }
  /** Who is there, and can this one see them? */
  look(a, m, dt) {
    const g = this.g, C = this.C, S = C.S, E = this.o.eye; let b = null, bd = 1e9; const awake = m.hot || S.al; m.front = this.o.posts[m.post]?.front; for (const o of C.mob) { const p = o.p, d = Math.hypot(p.x - a.p.x, p.z - a.p.z) + Math.abs(p.y - a.p.y) * 1.5; if (d > (awake ? E[1] : E[0])) continue; m.eyeT = 0; const s = sees(g, a, o, E[1] - 20), w = d + (s ? 0 : 60) - (o === m.foe ? 8 : 0); if (!awake && !s) continue; if (w < bd) { bd = w; b = o; m.s2 = s; } } if (m.foe && m.foe.kind !== 'player' && !m.foe.dead && !m.foe.gone && far(m.foe.p, a.p) < 40 && bd > 25) { m.seen = sees(g, a, m.foe, 60); return; }
    m.foe = b; m.seen = !!b && !!m.s2; if (!b || awake || m.front) { m.spot = 0; if (m.front && !awake) this.front(a, m, b, bd, dt); return; }
    const off = Math.abs(angleDiff(a.yaw, Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z))); m.spot = off < 1.5 || bd < 6 ? (m.spot || 0) + dt * (b.crouch ? 0.6 : 1) * clamp(1.9 - bd / (E[0] * 0.67), 0.35, 2) : Math.max(0, (m.spot || 0) - dt); if (m.spot > (this.o.slow || 0.62)) this.rouse(a, b);
  }
  /** Those out front start with words. C.touchy: something nobody should be doing in front of them. */
  front(a, m, b, d, dt) {
    const g = this.g, P = this.o.posts, T = this.o.say, D = this.o.near || 26; if (!b || d > D) { m.near = Math.max(0, (m.near || 0) - dt); return; } const gun = b.aim && b.D && b.D.cls !== 'melee', k = D / 26; m.near = (m.near || 0) + dt * (d < 7 * k ? 1.5 : d < 13 * k ? 1 : 0) + (gun && d < 24 * k ? dt * 5 : 0) + (d < 12 && this.C.touchy?.(b) ? dt * 4 : 0); const talk = (s, w) => { if ((this[w] || 0) > g.time) return; this[w] = g.time + 25; a.sayT = 0; g.peds.say(a, s); };
    if (m.near > 1 && !m.w1) { m.w1 = true; talk(T.front, 'saidA'); } if (m.near > 8 && !m.w2) { m.w2 = true; talk(T.warn, 'saidB'); } if (m.near > 13) { for (const o of this.men.values()) if (P[o.ai?.post]?.front && o.mode !== 'remote') { o.ai.foe = b; this.rouse(o); } }
  }
  /** Nothing going on: back to the post, look around, shift from one foot to the other. */
  wait(a, m, dt) {
    const h = m.home, b = m.foe; a.hostile = false; a.aim = false; a.crouch = false; m.ty = h?.[1]; if (m.wave || !h) { a.wx = a.wz = 0; if (!m.foe && m.wave) { const o = this.C.crowd[0]; if (o) { m.ty = o.p.y; walkTo(a, o.p.x, o.p.z, 4.6, dt); } } return; } if (Math.hypot(h[0] - a.p.x, h[2] - a.p.z) > 0.9) { walkTo(a, h[0], h[2], 1.7, dt); return; } const beat = this.o.posts[m.post]?.beat;
    a.wx = a.wz = 0; m.t -= dt; if (m.t <= 0) { m.t = rr(3, 8); m.off = rr(-0.9, 0.9); a.emote = a.gun ? null : R() < 0.3 ? 'fold' : null; if (beat) { m.bi = ((m.bi ?? 0) + 1) % beat.length; const q = beat[m.bi]; m.home = [q[0], q[1], q[2]]; m.t = rr(5, 9); } } const y = b && m.front && far(b.p, a.p) < 18 ? Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z) : m.yaw + (m.off || 0); a.face(y, 2.4, dt);
  }

  // ---------------------------------------------------------------- after the money
  /** Is anybody still behind you? */
  get chased() { const H = this.H; return !!H && this.g.time < H.end && (H.left > 0 || H.cars.some((v) => this.alive(v))); }
  alive(v) { const p = this.g.player; return !v.gone && !v.dead && (v.hunt.men.some((a) => !a.dead && !a.gone)) && far(v.p, p.p) < 340; }
  start(n) { const g = this.g; if (!n || this.H || (g.player.veh && g.player.seat !== 0 && g.player.veh.driver?.kind === 'player')) return; this.H = { left: n, t: 5, cars: [], end: g.time + 175 }; if (this.o.say.after) g.hud?.note(this.o.say.after, 'cars', true); }
  hunt(dt) {
    const H = this.H, g = this.g, p = g.player; if (!H) return; if (!p || p.dead || g.time > H.end || (!H.left && !H.cars.some((v) => this.alive(v)))) { H.over = (H.over || 0) + dt; if (H.over < 1.5 && p && !p.dead) return; for (const v of H.cars) this.scrap(v, true); H.cars = H.cars.filter((v) => !v.gone); if (!H.cars.length || p?.dead || H.over > 60) { this.H = null; } H.left = 0; return; } H.over = 0; const F = this.o.fleet;
    const air = p.veh && (p.veh.type === 'heli' || p.veh.type === 'plane') && p.veh.p.y > groundAt(p.p.x, p.p.z, p.p.y).h + 14, sea = !air && F.boats && terrainHeight(p.p.x, p.p.z) < -2.5; H.t -= dt; if (H.t <= 0 && H.left > 0 && H.cars.filter((v) => this.alive(v)).length < 2) { H.t = 3; if (air ? this.sendHeli(H) : sea ? this.sendBoat(H) : this.sendCar(H)) { H.t = rr(13, 20); H.left -= air ? 2 : 1; H.left = Math.max(0, H.left); } }
    for (const v of H.cars) if (!this.scrap(v)) (v.type === 'heli' ? this.fly(v, p, dt) : v.type === 'boat' ? this.sail(v, p, dt) : this.drive(v, p, dt)); H.cars = H.cars.filter((v) => !v.gone); for (const v of H.cars) for (const a of v.hunt.men) if (!a.veh && !a.dead && !a.gone && a.mode !== 'remote') { a.hostile = true; if (a.gun !== a.pack) a.equip(a.pack); const d = far(a.p, p.p); if (d > 150 && !g.seen(a.p.x, a.p.y + 1, a.p.z)) { g.dropActor(a); continue; } fight(g, a, p, dt, { acc: 0.4, speed: 5, range: 28, react: 0.5 }); }
  }
  /** Out of the way once they have lost you, or once there is only a wreck left. */
  scrap(v, all) { const g = this.g, p = g.player, d = far(v.p, p?.p || v.p), out = !g.seen(v.p.x, v.p.y, v.p.z); if (v.gone) return true; if (v.driver?.kind === 'player') { v.keep = false; for (const a of v.hunt.men) if (a.veh === v && !a.dead) a.leave(false); return true; } if (d > 340 || (out && d > (all ? 60 : 110) && (all || v.dead || !this.alive(v)))) { const L = v.hunt.men.filter((a) => a.veh === v || (all && !a.dead)); g.dropVehicle(v); for (const a of L) if (!a.gone) g.dropActor(a); return true; } return v.dead; }
  /** Puts n of them into a vehicle. */
  board(v, n, L) { const g = this.g, o = this.o, [K1, K2] = o.crew; v.hunt = { men: [], rt: 0, route: null }; v.engine = true; v.keep = true; v.sleep = 0; v.npc = { kind: o.team, seed: 1 }; g.traffic?.cars.delete(v); for (let i = 0; i < Math.min(n, v.seats.length); i++) { const k = i ? K2 : K1, K = o.kind[k], a = new Actor(g, lookOf(K.look || k, Math.floor(R() * 40)), { kind: 'ped', owner: g.myId, hp: K.hp, armor: 40, x: v.p.x, y: v.p.y, z: v.p.z }); a.sort = K.look || k; a.team = o.team; a.ai = { mode: 'hunt', fixed: true }; a.pack = pick(K.guns); g.actors.set(a.uid, a); a.veh = v; a.seat = i; v.seats[i] = a; v.hunt.men.push(a); } L?.push(v); return v; }
  crew(v, n, H) { this.board(v, n, H.cars); this.g.peds?.say(v.driver, this.o.say.chase); return v; }
  /** Where the first ones start from, or null: [x, y, z, yaw]. */
  yard(p) { void p; return null; }
  sendCar(H) {
    const g = this.g, p = g.player, v0 = p.veh, fx = v0 ? Math.sin(v0.yaw) : 0, fz = v0 ? Math.cos(v0.yaw) : 0, F = this.o.fleet, id = pick(F.cars), n = H.cars.length ? 3 : 4;
    const put = (x, y, z, yaw, sp) => { if (g.vehNear(x, z, 4).length) return null; const v = g.addVehicle(id, x, z, yaw, { y, owner: g.myId, paint: F.paint }); this.crew(v, n, H); v.v.set(Math.sin(yaw) * sp, 0, Math.cos(yaw) * sp); return v; }, q0 = this.yard(p); if (q0) { const v = put(...q0, 4); if (v) return v; }
    for (let k = 0; k < 10; k++) { const d = 75 + R() * 60, q = (v0 && v0.speed > 5 ? Math.atan2(-fx, -fz) + (R() - 0.5) * 1.5 : R() * TAU), h = nearestRoad(p.p.x + Math.sin(q) * d, p.p.z + Math.cos(q) * d, 50, (e) => !e.airport); if (!h) continue; at(h.e, 1, 2, h.s, P); if (Math.hypot(P[0] - p.p.x, P[2] - p.p.z) < 55 || g.seen(P[0], P[1] + 1, P[2])) continue; const dir = P[3] * (p.p.x - P[0]) + P[4] * (p.p.z - P[2]) > 0 ? 1 : -1; const v = put(P[0], P[1], P[2], Math.atan2(P[3] * dir, P[4] * dir), Math.min(22, 8 + (v0?.speed || 0) * 0.7)); if (v) return v; } return null;
  }
  sendHeli(H) { const g = this.g, p = g.player, q = R() * TAU, x = p.p.x + Math.cos(q) * 190, z = p.p.z + Math.sin(q) * 190, F = this.o.fleet, v = g.addVehicle(F.heli, x, z, Math.atan2(p.p.x - x, p.p.z - z), { y: Math.max(groundAt(x, z, 1e9).h + 40, p.p.y + 20), owner: g.myId, paint: F.paint }); this.crew(v, 2, H); v.rotor = 1; v.hunt.ph = R() * TAU; return v; }
  /** Out of the dark, over open water. */
  sendBoat(H) { const g = this.g, p = g.player, F = this.o.fleet; for (let k = 0; k < 14; k++) { const q = R() * TAU, d = rr(130, 190), x = p.p.x + Math.sin(q) * d, z = p.p.z + Math.cos(q) * d; if (terrainHeight(x, z) > -3 || g.seen(x, 1, z) || g.vehNear(x, z, 6).length) continue; const yaw = Math.atan2(p.p.x - x, p.p.z - z), v = g.addVehicle(pick(F.boats), x, z, yaw, { y: 0.6, owner: g.myId, paint: F.paint }); this.crew(v, 3, H); v.v.set(Math.sin(yaw) * 16, 0, Math.cos(yaw) * 16); return v; } return null; }
  sail(v, p, dt) { const dr = v.driver, d = far(v.p, p.p), pv = p.veh, m = v.hunt; if (!dr || dr.dead || dr.kind === 'player') return; const k = pv && d < 90 ? clamp(d / 26, 0, 1.2) : 0; m.ph ??= R() < 0.5 ? 1 : -1; const a = Math.atan2(v.p.x - p.p.x, v.p.z - p.p.z) + m.ph * 0.5, r = 10; steerTo(v, p.p.x + (k ? pv.v.x * k : 0) + Math.sin(a) * r, p.p.z + (k ? pv.v.z * k : 0) + Math.cos(a) * r, d < 24 ? (pv ? pv.speed : 5) : 30, dt); m.st = (m.st || 0) - dt; if (m.st <= 0) { m.st = 0.3; m.sees = d < 80 && sees(this.g, dr, p, 90); } if (m.sees) for (const a of m.men) if (a !== dr && a.veh === v && !a.dead) this.lean(a, p, dt); }
  drive(v, p, dt) {
    const g = this.g, m = v.hunt, C = v.ctl, dr = v.driver, d = far(v.p, p.p); if (!dr || dr.dead || !dr.ai || dr.kind === 'player') { if (v.speed < 6) for (const a of m.men) if (a.veh === v && !a.dead) a.leave(false); return; } const pv = p.veh, same = Math.abs(v.p.y - p.p.y) < 7; m.st = (m.st || 0) - dt; if (m.st <= 0) { m.st = 0.3; m.sees = d < 75 && sees(g, dr, p, 90); }
    if ((!pv || pv.speed < 3) && d < 20 && same) { m.near = (m.near || 0) + dt; if (m.near > 0.3) { C.thr = v.speed > 3 ? -1 : 0; C.hand = 1; C.steer = 0; if (v.speed < 3.5) for (const a of m.men) if (a.veh === v && !a.dead) a.leave(false); return; } } else m.near = 0;
    let gx = p.p.x, gz = p.p.z, want = 36; if (m.sees && pv && d < 60) { const k = clamp(d / 28, 0, 1.1); gx += pv.v.x * k; gz += pv.v.z * k; want = clamp(pv.speed + 5 + d * 0.35, 8, 60); m.route = null; } else if (m.sees) want = clamp(d * 0.75, 6, 22); else { m.rt -= dt; if (!m.route || m.rt <= 0) { m.rt = 2.5 + R(); m.route = gpsRoute(v.p.x, v.p.z, gx, gz); m.i = 0; } const L = m.route; while (m.i < L.length - 1 && Math.hypot(L[m.i][0] - v.p.x, L[m.i][1] - v.p.z) < 9 + v.speed * 0.35) m.i++; if (m.i < L.length - 1) { [gx, gz] = L[m.i]; const n = L[m.i + 1], t = Math.abs(angleDiff(Math.atan2(gx - v.p.x, gz - v.p.z), Math.atan2(n[0] - gx, n[1] - gz))); want = t > 0.5 ? 13 : 34; } else want = clamp(d * 0.6, 8, 26); }
    steerTo(v, gx, gz, want, dt, { cars: true, skip: pv, hand: true }); if (v.brain.fails > 6 && d < 60) for (const a of m.men) if (a.veh === v) a.leave(false); if (m.sees && d < 48 && !v.M.closed) for (const a of m.men) if (a !== dr && a.veh === v && !a.dead) this.lean(a, p, dt);
  }
  /** Out of the window with it. */
  lean(a, p, dt) { const m = a.ai, v = a.veh; m.gt = (m.gt ?? 1 + R()) - dt; if (m.gt > 0) return; m.gt = 0.3 + R() * 0.5 + (R() < 0.22 ? 2 : 0); this.g.heat.shot(a, v, v.at((R() < 0.5 ? 1 : -1) * (v.body.W / 2 + 0.15), v.body.H * 0.66, 0.3, new V3()), p, GUN['levanter-nine'], 1.3); }
  fly(v, p, dt) { const m = v.hunt, d = far(v.p, p.p), a = v.seats[1], dr = v.driver; if (!dr || dr.dead) return; m.ph += dt * 0.2; hoverTo(v, p.p.x + Math.cos(m.ph) * 34, p.p.y + 9, p.p.z + Math.sin(m.ph) * 34, p.p.x, p.p.z, dt); this.strafe(v, a, m, p, d, dt); }
  strafe(v, a, m, p, d, dt) { if (!a || a.dead || d > 110) return; m.gt = (m.gt ?? 2) - dt; if (m.gt > 0) return; m.bn = (m.bn || 0) + 1; m.gt = m.bn % 6 ? 0.15 : 2.4 + R(); if (sees(this.g, a, p, 120)) this.g.heat.shot(a, v, v.at((R() < 0.5 ? 1 : -1) * 1.2, 0.8, 0.4, new V3()), p, GUN['samovar'], 1.6); }
}
/** Alone, one is up against three at a time, and they miss more. Every further player makes them better. */
const EASE = [0.6, 0.6, 0.8, 0.92, 1];
