// The Gold Run. Every quarter of an hour a golden truck leaves Ironside Terminal with what the ships brought and drives
// right across the island to the vault of Camp Halberd: a scout in front, an armoured car and another scout behind it, a
// helicopter above. It keeps to a timetable, so it is in the same place for everybody and always on the map. Make it stop,
// get the back open, and be gone before Halberd drops something on it: they would rather blow it up than lose it.
// Who takes part: heist.js. As long as nobody is near it is only a dot on the map; the first one to come close makes it real.
import * as THREE from 'three';
import { clamp, fmtMoney, fmtTime, TAU } from '../core/util.js';
import { edges, nodes, findPath, nearestRoad } from '../world/roads.js';
import { groundAt } from '../world/collide.js';
import { indoors } from '../render/materials.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { lin } from '../world/buildings.js';
import { PROPS } from '../world/props.js';
import { explode } from '../combat/combat.js';
import { GUN } from '../data/guns.js';
import { gunModel } from './actor.js';
import { Vehicle } from './vehicle.js';
import { at, s0, s1 } from './traffic.js';
import { hoverTo, sees } from './npc.js';
import { Heist } from './heist.js';
import { Guards } from './guards.js';

const V3 = THREE.Vector3, A = new V3(), B = new V3(), P = [0, 0, 0, 0, 0], Q = [0, 0, 0, 0, 0], E = new THREE.Euler(), R = Math.random, rr = (a, b) => a + (b - a) * R(), RARE = 'exact-change', far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), MINE = /^bl(\d+)\.(.+)$/;
/** Seconds: between two departures, how long after nobody is near any more they give up, from the open doors to the air strike. */
const HP = 3400, SLOT = 900, N0 = 1998000, HOLD = 45, GRAB = 130, FROM = [1495, 4953], TO = [4066, -3731], PACE = 0.9, NEAR = 190, NOWHERE = [1e7, 1e7], slot = (t) => Math.floor(t / SLOT) - N0;
/** Who drives where: vehicle, metres in front of the truck, people in it. */
const FLEET = [['halberd-scout', 32, 3], ['aegis', 0, 2], ['halberd-wardog', -22, 4], ['halberd-scout', -44, 3]], TRUCK = 1, APC = 2, LOADS = 8, EACH = 250000, COL = ['#23282c', '#23282c', 'matte'];
/** The way there: every road with its direction, metres and seconds since the start. Worked out once, the same for everybody. */
let WAY = null;
function way() {
  if (WAY) return WAY; const near = ([x, z]) => { let b = null, d = 1e9; for (const n of nodes) { if (!n.edges.some((i) => !edges[i].airport && edges[i].type !== 'dirt')) continue; const q = Math.hypot(n.x - x, n.z - z); if (q < d) { d = q; b = n; } } return b; };
  const L = findPath(near(FROM).id, near(TO).id).map(([id, dir]) => ({ e: edges[id], dir })); let l = 0, t = 4; L.forEach((q, i) => { q.l = l; q.t = t; q.v = q.e.T.speed * PACE; l += q.e.len; t += q.e.len / q.v; const f = L[i + 1]; if (!f) return; at(q.e, q.dir, 0, s1(q.e, q.dir), P); at(f.e, f.dir, 0, s0(f.e, f.dir), Q); const k = Math.abs(P[3] * Q[4] - P[4] * Q[3]); t += k > 0.6 ? 4 : k > 0.3 ? 1.5 : 0.3; }); return (WAY = { L, len: l, T: t });
}
/** Metres it has come u seconds after leaving. */
export const metres = (u) => { const W = way(); let i = W.L.length - 1; while (i > 0 && W.L[i].t > u) i--; const q = W.L[i]; return q.l + clamp((u - q.t) * q.v, 0, q.e.len); };
/** Which road that is, and how far along it. */
const along = (d) => { const W = way(); d = clamp(d, 2, W.len - 2); let i = W.L.length - 1; while (i > 0 && W.L[i].l > d) i--; const q = W.L[i]; return { i, e: q.e, dir: q.dir, s: clamp(d - q.l, (s0(q.e, q.dir) || 0) + 1, s1(q.e, q.dir) - 1) }; };

/** go attacked since, ht stopped since, vd doors open since, lt what is taken, en over since, rb no truck this time. */
const D = {
  id: 'bl', name: 'The Gold Run', x: 1e7, z: 1e7, icon: 'truck', col: '#ffcf40', near: 330, far: 430, hold: HOLD, blow: GRAB + 10, reopen: 0, hunt: [3, 1], hard: 4, starts: 'somebody attacks it',
  pay: '$2 million each', about: 'A golden truck full of gold leaves Ironside Terminal every fifteen minutes and drives across the whole island to Camp Halberd, with two scouts, an armoured car and a helicopter around it. It’s on the map for as long as it’s on the road. Make it stop, get the back open and take what you can. Two minutes later Halberd blows it up, with everybody who is still there.',
  order: ['al', 'go', 'ht', 'vd', 'lt', 'gn', 'wv', 'wt', 'en', 'rb'], mask: ['lt', 'gn'], once: ['al', 'go', 'ht', 'vd', 'en'], count: ['wv'], stir: ['go'],
  say: { wait: 'loading at Ironside Terminal', busy: 'somebody else is on it', gone: 'You’re out of it. The rest goes up in smoke, or into somebody else’s car.', out: 'This one is over for you. They could use somebody with a fast car, though.', back: 'The next golden truck has left Ironside Terminal. <b>The Gold Run</b> is on the map.', again: 'The next golden truck has left Ironside Terminal. <b>The Gold Run</b> is on, and anybody can try again.', left: 'You left. This one is over for you, the next truck is anybody’s.', still: 'at it', cab: '', only: '' },
};
const KIND = {
  trooper: { look: 'merc', hp: 115, armor: 50, guns: ['halberd-regular', 'halberd-pdw', 'halberd-grunt'], acc: 0.38, speed: 4.9, range: 30, react: 0.6 },
  sergeant: { look: 'merc', hp: 165, armor: 90, guns: ['barn-burner', 'marine-boarding-12'], acc: 0.4, speed: 4.6, range: 28, react: 0.5 },
};
const o0 = new Frame(0, 0, 0, 0), SPOT = Array.from({ length: LOADS }, (_, i) => [i % 2 ? 0.5 : -0.5, -0.5 - (i >> 1) * 0.57]);
let BOARD = null;

export class Bullion extends Heist {
  constructor(g) {
    super(g, D); g.bullion = this; const t = g.now(), vd = +(g.prof.big?.bl) || 0; this.S.n = Math.max(0, slot(t)); this.S.vd = 0; if (vd && vd < t && slot(vd) === this.S.n) this.S.en = t; else if (vd && slot(vd) === this.S.n - 1) this.S.rb = 1; this.M = NOWHERE; this.last2 = null; this.due = []; this.guards = new Escort(this); const mine = (v) => !!v && this.on && MINE.test(v.uid);
    g.on('vehShot', (v, h, dmg, by) => { if (mine(v)) this.hit(by); }); g.on('hurtBy', (a, by) => { if (mine(a)) this.hit(by); }); g.on('jacked', (v, o, by) => { if (mine(v)) this.hit(by); }); g.on('explode', (v) => { if (v === this.truck && v.mode !== 'remote' && this.S.go) this.open(); });
    g.on('bump', (a, b, sp) => { const v = mine(a) ? a : mine(b) ? b : null, o = v === a ? b : a; if (v && sp > 5 && o?.driver) this.hit(o.driver); });
    g.on('blast', (x, y, z, d, rad, by) => { if (!this.on || !by || by.mode === 'remote' || by.kind !== 'player') return; for (const v of g.vehicles.values()) if (mine(v) && Math.hypot(v.p.x - x, v.p.y - y, v.p.z - z) < rad + 4) { this.hit(by); break; } const T = this.truck; if (T && !this.shutOut && !this.S.vd && this.S.go && T.at(0, 0.9, -T.body.L / 2 - 0.4, A).distanceTo(B.set(x, y, z)) < 3.5) this.open(); });
  }
  /** Seconds since this one left. */
  get run() { return this.g.time - (this.S.n + N0) * SLOT; }
  /** 0 not on the road, 1 on its way, 2 somebody has their hands on it. */
  get phase() { const S = this.S; if (S.en || S.rb) return 0; if (S.vd) return this.g.time < S.vd + GRAB + 25 ? 2 : 0; if (S.go) return 2; const u = this.run; if (u < 0) return 0; return u < way().T || (u < SLOT - 5 && this.truck && this.guards.where(this.truck) < way().len - 150) ? 1 : 0; }
  get truck() { const v = this.g.vehicles.get(`bl${this.S.n}.v${TRUCK}`); return v && !v.gone ? v : null; }
  /** Seconds until the next one leaves; after a good one Halberd leaves one out. */
  wait() { if (this.phase) return 0; return Math.max(1, (this.S.n + N0 + 1 + +!!this.S.vd) * SLOT - this.g.time); }
  get state() { const w = this.wait(), n = this.still(); return w ? `Loading at Ironside Terminal, leaves in ${Math.ceil(w / 60)} min` : this.shutOut ? 'Not for you: this one began without you' : this.S.go ? `Under attack, ${n || 'nobody'} at it` : 'On the road right now, follow the truck on the map'; }
  mid() { return this.M; }
  find() { const S = this.S, k = this.phase, v = this.truck; if (!k) return NOWHERE; if (v) return (this.last2 = [v.p.x, v.p.z]); if (S.go && this.last2) return this.last2; const q = along(metres(this.run)); at(q.e, q.dir, 0, q.s, P); return [P[0], P[2]]; }
  update(dt) { this.M = this.find(); this.D.pin = this.phase ? null : FROM; super.update(dt); this.guards.leaving(dt); }
  spot(p, e = 0) { return Math.hypot(p.x - this.M[0], p.z - this.M[1]) < NEAR + e; }
  where(p) { return Math.hypot(p.x - this.M[0], p.z - this.M[1]) < 62 ? 'road' : null; }
  there(p) { return this.spot(p, 15); }
  deep() { return false; }
  begins() { return false; }
  outside(p) { return [p.p.x, p.p.y, p.p.z]; }
  /** One after the other, by the clock. Whoever is still at it keeps the next one waiting. */
  clock(t, dt) {
    const S = this.S, g = this.g, n = slot(t), k = this.crowd.length; if (k) { S.hb = t; this.heard = k; } else if (S.go && !S.hb) S.hb = t; const busy = S.go && !S.en && t - S.hb < HOLD && t < (S.vd ? S.vd + GRAB + 25 : S.go + 1000);
    if (n > S.n && !busy) { const vd = S.vd, q = S.n; if (this.on) this.strike(); this.renew(n); this.last2 = null; if (vd && n === q + 1) this.S.rb = 1; return; } if (S.go && !S.vd && t - S.hb > HOLD) this.away();
    this.hbT = (this.hbT || 0) - dt; if (k && S.go && g.net?.on && this.hbT <= 0) { this.hbT = 2.5; if (this.crowd.includes(g.player)) this.tell({ ...this.list(), in: k, p: this.M.map(Math.round) }); }
  }

  // ---------------------------------------------------------------- what everybody sees and hears of it
  /** Somebody has laid hands on it. */
  hit(by) {
    const g = this.g; if (!by || by.kind !== 'player' || this.phase !== 1 || this.S.go) return; if (by.isMe) { if (this.shutOut) return; const H = g.heat, c = H?.crime('heist', { at: by.p }); if (c) H.later(c, rr(8, 13), 'radio', () => !this.S.en); } else if (!this.host) return; this.set('go', Math.floor(g.time * 4) / 4); this.alarm();
  }
  halt() { if (!this.S.ht && this.truck) this.set('ht', this.g.time); }
  /** Those who are there also say where it is, for the map of everybody who is not. */
  net(m) { super.net(m); const p = m.p; if (Array.isArray(p) && (m.n | 0) === this.S.n && Math.abs(+p[0]) < 9000 && Math.abs(+p[1]) < 9000) this.last2 = [+p[0], +p[1]]; }
  /** They made it through, or everybody gave up. */
  away() { const S = this.S; if (S.en || S.vd) return; this.set('en', this.g.time); }
  open() { const S = this.S; if (S.vd || !this.phase) return; this.hit(this.g.player); if (!S.go) return; this.halt(); this.set('vd', this.g.time); }
  changed(k, old) {
    const g = this.g, S = this.S, p = g.player; if (k === 'vd' && !old) this.jot(); if (k === 'go' && !old) this.enlist(); if (!this.on || !p) return; const near = this.spot(p.p, 60) && !p.dead, me = near && !this.shutOut, T = this.truck, say = (html, icon, big) => me && g.hud?.note(html, icon, big);
    if (k === 'en' && !old && !S.vd && !p.dead && this.role(p) === 1) g.hud?.note(`The golden truck got away. The next one leaves in ${Math.ceil(this.wait() / 60)} min.`, 'truck');
    if (k === 'al') { if (T?.driver && T.mode !== 'remote') g.peds?.say(T.driver, 'gold alarm'); say('They know, and they won’t stop by themselves. Shoot the golden truck until it does, get in its way, or put a hole in whoever drives it.', 'truck'); }
    else if (k === 'ht') say('<b>The truck has stopped.</b> Its doors are at the back. More of them are on the way.', 'truck', true);
    else if (k === 'vd') { g.audio?.need?.(['jets']); if (T) { g.sfx?.('vault', T.at(0, 1, -T.body.L / 2, new V3())); g.fx.sparks(A.copy(T.at(0, 1, -T.body.L / 2 - 0.3, B)).x, A.y, A.z, 30); } say(`<b>Gold.</b> And Halberd would rather blow it up than lose it. The planes are here in ${fmtTime(GRAB).replace(/\.\d$/, '')}.`, 'bag', true); if (me && this.in && g.heat?.crime('vault', { at: p.p })) g.heat.tell(p.p.x, p.p.z, 'radio'); }
    else if (k === 'lt') for (let i = 0; i <= LOADS; i++) if ((S.lt & ~old) >> i & 1) this.share(i);
  }
  share(i) {
    const g = this.g, p = g.player; if (!this.in || p.dead || this.shutOut) return; if (i === LOADS) { if (!g.prof.guns[RARE]) { g.life.give(RARE); g.hud?.note('Signed for by nobody: <b>Exact Change</b>. It pays out in buckshot.', 'guns', true); g.sfx?.('equip', p.p); } else { g.venues.carry(150000); g.hud?.note('You already own one of these. This one is worth <b>$150,000</b>.', 'bag'); } return; }
    g.venues.carry(EACH); g.hud?.note(`Gold: <b>${fmtMoney(EACH)}</b>${this.crowd.length > 1 ? ' for each of you' : ''}`, 'bag');
  }

  // ---------------------------------------------------------------- the parts of it
  build() {
    const g = this.g, m = (this.mat ||= indoors(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.35 }))); this.on = true; BOARD ||= (() => { const b = new SolidBuf(), K = lin('#1b1e22'), S = lin('#ffc21a'); b.box(o0, 0, -1.2, 1.06, 1.2, 0.3, 0.38, K); for (const s of [-1, 1]) { b.box(o0, s * 1.02, -1.2, 0.05, 1.2, 0.38, 0.46, S); b.box(o0, s * 0.8, -2.2, 0.06, 0.06, 0, 0.3, K); } return b.geometry(); })();
    const T = (this.tray = new THREE.Group()), add = (geo, mat, x, y, z, k) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, y, z); q.scale.setScalar(k); q.castShadow = q.receiveShadow = true; T.add(q); return q; }; add(BOARD, m, 0, 0, 0, 1); this.gold = SPOT.map(([x, z]) => add(PROPS.goldpile.hi, m, x, 0.38, z, 0.86)); const q = gunModel(RARE); this.gun = add(q.geo, q.mat, 0, 1.5, -0.45, 1.6); T.visible = false; g.scene.add(T); this.parts.push(T); this.due.length = 0;
  }
  strike() { const g = this.g; for (const m of this.parts) g.scene.remove(m); this.parts = []; this.fly(9); this.on = this.host = false; this.in = null; this.crowd = []; this.mob = []; this.due.length = 0; this.side(''); this.guards.clear(); }
  frame(t, dt, p) {
    const g = this.g, S = this.S, T = this.truck, fx = g.fx, e = S.vd ? S.vd + GRAB : 0; if (this.host && this.guards.hostT > 0.8) { if (!T && this.phase === 1 && !S.go) this.guards.line(); else if (T && S.go && !S.ht && this.guards.hostT > 1.5 && T.dead) this.halt(); }
    const live = !!T && !!S.vd && t < e; this.tray.visible = live && T.speed < 2.5; if (T && S.vd && !T.bared) { T.bared = true; g.cash?.opened(T); } if (this.tray.visible) { T.at(0, 0, -T.body.L / 2 - 0.02, this.tray.position); this.tray.quaternion.copy(T.q); this.gold.forEach((m, i) => { m.visible = !(S.lt >> i & 1); }); this.gun.visible = !(S.lt >> LOADS & 1); this.gun.rotation.y = t * 0.9; this.gun.position.y = 1.42 + Math.sin(t * 2) * 0.05; if (R() < dt * 6) fx.glow(this.tray.position.x + rr(-0.8, 0.8), this.tray.position.y + 0.8, this.tray.position.z + rr(-0.8, 0.8), 0.3, 3, 2.2, 0.8, 0.7); if (t > S.vd + 6 && R() < dt * 16) { T.at(0, T.body.H + 0.1, 0.4, A); fx.p(0, A.x, A.y, A.z, rr(-0.3, 0.3), rr(2, 3.4), rr(-0.3, 0.3), rr(2.6, 4.2), 0.5, rr(2.6, 4.4), 0.85, 0.12, 0.08, 0.5, { wind: 1 }); } }
    if (!e || !T) return; if (t > e - 5 && t < e && this.jetN !== S.n) { this.jetN = S.n; g.audio?.play?.('jets', { p: A.copy(T.p).clone().setY(T.p.y + 60), vol: 1, ref: 170, world: true }); if (this.in) g.hud?.note('That whistling is for you. <b>Get away from the truck!</b>', 'plane', true); }
    this.fly(t - e, T, dt); if (t > e - 1.1 && t < e) { const k = (e - t) / 1.1, a = this.S.n * 2.4; for (let i = 0; i < 3; i++) { A.copy(T.p).add(B.set(-Math.sin(a) * 104 * k + i * 2 - 2, 52 * k * (2 - k), -Math.cos(a) * 104 * k + (i & 1) * 2)); fx.glow(A.x, A.y, A.z, 2.4, 5, 2.6, 0.8, 1); fx.p(0, A.x, A.y, A.z, 0, 0, 0, 1.6, 0.6, 2.6, 0.8, 0.8, 0.82, 0.5, {}); } } if (t > e && this.boomN !== S.n) { this.boomN = S.n; if (t < e + 4) for (let i = 0; i < 5; i++) this.due.push([t + i * 0.28, i]); }
    for (let i = this.due.length; i--;) if (t > this.due[i][0]) { const [, k] = this.due.splice(i, 1)[0]; explode(g, T.p.x + (k ? rr(-5, 5) : 0), T.p.y + 0.4, T.p.z + (k ? rr(-5, 5) : 0), k ? 160 : 420, k ? 8 : 14, null, { quiet: true }); if (!k && T.mode !== 'remote' && !T.dead) T.damage(1e6, null, 'blast'); }
  }
  /** The plane that drops it: low over the road, once, seconds from now k. */
  fly(k, T, dt) {
    let j = this.jet; if (k < -3.4 || k > 3.6 || !T) { if (j) j.dispose(); this.jet = null; return; } const a = this.S.n * 2.4, d = (k + 0.55) * 190, u = Math.max(0, k + 0.2), y = Math.max(T.p.y, groundAt(T.p.x + Math.sin(a) * d, T.p.z + Math.cos(a) * d, 1e9).h - 14) + 52 + u * u * 16; j ||= this.jet = new Vehicle(this.g, 'shrike', { uid: 'bl-jet', y, paint: COL }); j.p.set(T.p.x + Math.sin(a) * d, y, T.p.z + Math.cos(a) * d); j.q.setFromEuler(E.set(-Math.min(0.5, u * 0.17), a, 0, 'YXZ')); j.v.set(Math.sin(a) * 190, 0, Math.cos(a) * 190); j.engine = j.air = true; j.throttle = 1; j.sync(dt);
  }
  told(t) {
    const S = this.S, g = this.g; let h = ''; if (this.in && !this.shutOut && !g.jobs?.cur && S.vd) { const l = S.vd + GRAB - t; let n = 0; for (let i = 0; i < LOADS; i++) if (!(S.lt >> i & 1)) n++; if (l > 0) h = `<h4>Air strike in</h4><div class="big">${fmtTime(l)}</div><p>${n ? `${n} of ${LOADS} loads left` : 'Nothing left. Go!'}</p>`; } this.side(h);
    const T = this.truck; if (T && !S.go && !g.prof.seen.gold && far(T.p, g.player.p) < 150 && g.seen(T.p.x, T.p.y + 1, T.p.z)) { g.prof.seen.gold = 1; g.prof.save(); g.hud?.tip('gold1', 'The golden truck there really is full of gold, on its way to Camp Halberd. Stop it, get the back open, and be quick: they would rather blow it up than lose it.'); }
  }
  /** Those on foot get away from it when the planes come. */
  danger(a) { const S = this.S, T = this.truck; if (!S.vd || !T || this.g.time < S.vd + GRAB - 13) return null; const x = a.p.x - T.p.x, z = a.p.z - T.p.z, l = Math.hypot(x, z) || 1; return l > 45 ? null : [T.p.x + x / l * 60, a.p.y, T.p.z + z / l * 60]; }

  // ---------------------------------------------------------------- hands on
  offer(p) {
    const T = this.truck, S = this.S, g = this.g, t = g.time; if (!T || !this.phase || p.veh || T.speed > 1.6 || far(T.p, p.p) > 8 || Math.abs(T.p.y - p.p.y) > 4) return null; const L = T.body.L / 2, to = (x, y, z) => { T.at(x, y, -L + z, A); return [A.x, A.y, A.z]; }, near = (q, r) => Math.hypot(q[0] - p.p.x, q[2] - p.p.z) < r;
    if (!S.vd) { const q = to(0, 1.1, 0); if (!near(to(0, 1, -0.75), 1.5)) return null; if (this.shutOut) return this.act('no', this.locked(), 0, q, () => {}); const n = g.net?.on ? this.ready() : 0; return this.act('cut', `Hold [use] to cut the doors open. Explosives are quicker${n > 1 && !S.go ? `. ${n} of you are here` : ''}`, 12, q, () => this.open(), { sfx: 'tick', begin: () => this.hit(p) }); }
    if (t > S.vd + GRAB || t < S.vd + 0.8) return null; let b = -1, bd = 1.75, bq = null; SPOT.forEach(([x, z], i) => { if (S.lt >> i & 1) return; const q = to(x, 0.7, z), d = Math.hypot(q[0] - p.p.x, q[2] - p.p.z); if (d < bd) { bd = d; b = i; bq = q; } }); const u = to(0, 1.4, -0.45), gun = !(S.lt >> LOADS & 1) && near(u, 1.7) && (b < 0 || b < 2); if (b < 0 && !gun) return null; if (this.shutOut) return this.act('no', this.locked(), 0, bq || u, () => {});
    return gun ? this.act('rack', 'Hold [use] to take the gun', 1.2, u, () => this.set('lt', 1 << LOADS)) : this.act('au' + b, 'Hold [use] to take the gold', 1.7, bq, () => this.set('lt', 1 << b));
  }
  locked() { const n = this.still(); return this.role(this.g.player) === 2 ? 'You’re out of this one. The next truck is anybody’s' : `This one began without you${n ? `. ${n} at it` : ''}`; }
}

/** Halberd's people in and around the truck, and those they send after it. */
class Escort extends Guards {
  constructor(C) { super(C, { tag: 'bl', team: 'gold', kind: KIND, posts: [], eye: [60, 115], ear: 70, crew: ['trooper', 'sergeant'], fleet: { cars: ['halberd-scout'], heli: 'osprey-utility', paint: COL }, say: { spot: 'gold spot', alarm: 'gold alarm', wave: 'gold wave', flee: 'gold flee', chase: 'gold chase', front: 'gold spot', warn: 'gold spot', after: 'Halberd wants its gold back. Shake them off.' } }); }
  at() { return false; }
  off = new Set();
  empty(v) { return v.driver?.kind !== 'player' && !v.seats.some((a) => a?.kind === 'player'); }
  /** Metres along the way, for one of the convoy. */
  where(v) { const a = v.ai, q = a?.e && way().L.find((w) => w.e === a.e && w.dir === a.dir); return q ? q.l + (a.turn ? a.e.len : a.s || 0) : -1; }
  seat(v, uid, i, seed) { const a = this.spawn(uid, i === 1 ? 'sergeant' : 'trooper', seed, v.p.x, v.p.y, v.p.z, v.yaw); a.veh = v; a.seat = i; v.seats[i] = a; if (!i) v.crew = a; return a; }
  /** All of them at once, in a row, where the timetable says they are. */
  line() {
    const g = this.g, C = this.C, id = `bl${C.S.n}.`, d = metres(C.run); FLEET.forEach(([k, off, men], i) => {
      if (g.vehicles.has(id + 'v' + i)) return; const q = along(d + off), T = q.e.T; at(q.e, q.dir, T.offs[0], q.s, P); for (const o of g.vehNear(P[0], P[2], 2)) if (o.mode !== 'remote' && this.empty(o) && !o.keep && !o.mission && !o.personal) g.dropVehicle(o); const v = g.addVehicle(k, P[0], P[2], Math.atan2(P[3], P[4]), { y: P[1], uid: id + 'v' + i, owner: g.myId, mode: 'lane', paint: i === TRUCK ? ['#e0a92e', '#e0a92e', 'metal', 'gloss', '#ffd76a'] : COL });
      Object.assign(v, { engine: true, npc: { kind: 'merc', seed: i }, keep: true, mates: 'gold' }); if (i === TRUCK) v.hp = v.maxHp = HP; v.ai = { e: q.e, dir: q.dir, lane: 0, off: T.offs[0], s: q.s, sp: T.speed * PACE, temper: PACE, next: null, turn: null, hold: 0, y: P[1], way: way().L, prio: true }; g.traffic.cars.add(v); g.traffic.place(v, 0.016); for (let j = 0; j < Math.min(men, v.seats.length); j++) this.seat(v, `${id}c${i}${j}`, j, i * 7 + j * 3 + C.S.n);
    });
    if (g.vehicles.has(id + 'h')) return; const q = along(d); at(q.e, q.dir, 0, q.s, P); const h = g.addVehicle('osprey-utility', P[0] + 14, P[2] + 10, Math.atan2(P[3], P[4]), { y: P[1] + 30, uid: id + 'h', owner: g.myId, paint: COL }); Object.assign(h, { engine: true, keep: true, rotor: 1, npc: { kind: 'merc', seed: 5 } }); for (let j = 0; j < 2; j++) this.seat(h, `${id}ch${j}`, j, j + 3); h.v.set(P[3] * 14, 0, P[4] * 14);
  }
  /** The closest player somebody at p can go for. */
  prey(p, r) { let b = null, d = r; for (const o of this.C.mob) { const q = far(o.p, p); if (!o.dead && q < d) { d = q; b = o; } } return b; }
  update(dt) {
    super.update(dt); const g = this.g, C = this.C, S = C.S, t = g.time; if (!C.on) return; const T = C.truck, H = C.host && this.hostT > 1;
    for (const v of [...g.vehicles.values()]) { const q = MINE.exec(v.uid); if (!q || v.gone) continue; if (q[2] === 'v' + TRUCK && v.maxHp !== HP) { v.hp *= HP / v.maxHp; v.maxHp = HP; } if (v.mode === 'remote') { if (H && +q[1] === S.n && C.phase && this.empty(v)) g.net?.claim(v); continue; } if (+q[1] !== S.n || !C.phase) { this.letGo(v); continue; } if (v.dead || !this.empty(v)) { if (+q[2][1] === TRUCK && q[2][0] === 'v' && S.go && !S.ht) C.halt(); continue; } v.keep = true; v.mates = 'gold'; const k = q[2][0]; if (k === 'v') this.ride(v, +q[2][1], T, t, dt); else if (k === 'h') this.air(v, T, t, dt); else this.chase(v, t, dt); }
    if ((this.tidyT = (this.tidyT || 0) - dt) <= 0) { this.tidyT = 1; for (const a of [...this.men.values()]) if (a.mode !== 'remote' && !a.veh && !a.dead && !this.prey(a.p, 170) && !g.seen(a.p.x, a.p.y + 1, a.p.z)) g.dropActor(a); }
  }
  /** One of the four on the road. Before anything has happened they keep to the timetable, afterwards they put their foot down. */
  ride(v, i, T, t, dt) {
    const g = this.g, C = this.C, S = C.S, a = (v.ai ||= { e: null, temper: 1, calm: 0.05, rush: 0 }), m = (v.gold ||= { still: 0, gt: 1.5 }); a.way = way().L; a.prio = true;
    if (!S.ht && !(a.out && S.go)) {
      a.out = false; this.hurry(v, m, dt, i ? 26 : 80); if (!i) this.front(v, m, dt); if (!S.go) { const d = this.where(v); a.temper = i || d < 0 ? 1.18 : clamp(PACE * (1 + (metres(C.run) + FLEET[0][1] - d) / 130), 0.5, 1.22); return; } a.temper = 1.2; if (v === T) { if (this.where(v) > way().len - 130) return C.away(); const dr = v.driver; m.still = v.speed < 1.4 ? m.still + dt : 0; if (m.still > 1.3 || a.out || v.hp < v.maxHp * 0.6 || !v.tyres || !dr || dr.dead || v.flood > 1) return C.halt(); }
    } else { if (v === T && !S.ht) return C.halt(); v.crew = null; if (v.mode === 'lane') v.wake(); Object.assign(v.ctl, { thr: v.fwd() > 3 ? -1 : 0, steer: 0, hand: 1, boost: 0 }); if (v.speed < 2.6) for (const q of [...v.seats]) if (q && !q.dead && q.mode !== 'remote' && !(i === APC && q.seat === 1)) { q.leave(false); if (q.ai) q.ai.hot = t; q.equip(q.pack); if (R() < 0.3) g.peds?.say(q, 'gold spot'); } }
    const p = this.prey(v.p, 85); if (!p) return; if (i === APC) return this.turret(v, v.seats[1], m, p, dt); if (v === T || v.M.closed) return; for (const q of v.seats) if (q && q !== v.driver && !q.dead && q.mode !== 'remote' && sees(g, q, p, 75)) this.lean(q, p, dt);
  }
  ahead(v, o, r, w) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), x = o.p.x - v.p.x, z = o.p.z - v.p.z, f = x * s + z * c; return f > 1 && f < r && Math.abs(z * s - x * c) < w; }
  /** Cars in front of it get a move on, whatever the lights say. */
  hurry(v, m, dt, r) { if ((m.ft = (m.ft || 0) - dt) > 0) return; m.ft = 0.4; for (const o of this.g.traffic.cars) if (o !== v && o.ai && !o.ai.prio && o.mode !== 'remote' && this.ahead(v, o, r, 3.2)) { o.ai.rush = Math.max(o.ai.rush || 0, 2.5); o.ai.hold = 0; } }
  /** Nobody stands in the way of the first one for long: a player who blocks the road is told once. */
  front(v, m, dt) {
    const g = this.g, C = this.C;
    if (v.speed > 3) { m.wait = 0; return; } if ((m.hn = (m.hn || 1.5) - dt) <= 0) { m.hn = rr(2, 3.5); v.horn = 0.9; } const p = C.S.go || v.speed > 0.7 ? null : C.mob.find((q) => this.ahead(v, q.veh || q, 22, 5)); if (!p) return; const w = m.wait || 0; m.wait = w + dt; if (w < 6 && m.wait >= 6) { g.peds?.say(v.driver, 'gold block'); if (p.isMe) g.hud?.note('They want to get past. If you stay where you are, they’ll take it for a robbery.', 'truck'); } if (m.wait > 18) C.hit(p);
  }
  /** The gun on the roof of the armoured car: eight at a time, then a pause. */
  turret(v, a, m, p, dt) { if (!a || a.dead || a.mode === 'remote') return; m.gt -= dt; if (m.gt > 0) return; m.bn = (m.bn || 0) + 1; m.gt = m.bn % 8 ? 0.13 : 2.3 + R() * 1.2; if (sees(this.g, a, p, 95)) this.g.heat.shot(a, v, v.at(0, v.body.H + 0.25, 0.6, new V3()), p, GUN.samovar, 1.5); }
  /** Up there with the truck, then around it. When the planes come it is somewhere else. */
  air(v, T, t, dt) {
    const S = this.C.S, m = (v.hunt ||= { men: v.seats.filter(Boolean), ph: R() * TAU, gt: 2 }), dr = v.driver; if (!dr || dr.dead || !T) return; if (S.vd && t > S.vd + GRAB - 14) return hoverTo(v, v.p.x + 120, T.p.y + 60, v.p.z + 90, v.p.x + 200, v.p.z + 150, dt);
    if (!S.go) return hoverTo(v, T.p.x + T.v.x * 1.7, T.p.y + 27, T.p.z + T.v.z * 1.7, T.p.x + T.v.x * 8 + Math.sin(T.yaw), T.p.z + T.v.z * 8 + Math.cos(T.yaw), dt); m.ph = (m.ph || 0) + dt * 0.2; const p = this.prey(T.p, 130), h = groundAt(v.p.x, v.p.z, 1e9).h; hoverTo(v, T.p.x + T.v.x + Math.cos(m.ph) * 34, Math.max(T.p.y, h) + 21, T.p.z + T.v.z + Math.sin(m.ph) * 34, p ? p.p.x : T.p.x, p ? p.p.z : T.p.z, dt); if (p) this.strafe(v, v.seats[1], m, p, far(v.p, p.p), dt);
  }
  /** Those who come later: right up to whoever is closest, then out. */
  chase(v, t, dt) { const g = this.g, m = (v.hunt ||= { men: v.seats.filter(Boolean), rt: 0, route: null }); if (!v.driver) { v.ctl.hand = 1; v.ctl.thr = 0; if (!v.seats.some(Boolean) && !this.prey(v.p, 130) && !g.seen(v.p.x, v.p.y, v.p.z)) g.dropVehicle(v); return; } if (!m.p || m.p.dead || m.p.gone || far(m.p.p, v.p) > 320) m.p = this.prey(v.p, 1e9); if (m.p) this.drive(v, m.p, dt); void t; }
  send(S, n, id) {
    const g = this.g, C = this.C, w = S.wv; if ((S.vd && g.time > S.vd + GRAB - 20) || !this.due(S, n, S.vd ? 40 : 6 + 2 * n, S.vd ? 26 : w ? clamp(44 - 4 * n, 28, 40) : 24, 8 + 2 * n)) return; const L = C.crowd.filter((a) => !a.dead), p = L[Math.floor(R() * L.length)]; if (!p) return;
    for (let k = 0; k < 14; k++) { const a = R() * TAU, d = rr(95, 165), h = nearestRoad(p.p.x + Math.sin(a) * d, p.p.z + Math.cos(a) * d, 60, (e) => !e.airport); if (!h) continue; at(h.e, 1, 2, h.s, P); if (Math.hypot(P[0] - p.p.x, P[2] - p.p.z) < 80 || g.seen(P[0], P[1] + 1, P[2]) || g.vehNear(P[0], P[2], 4).length) continue; const o = P[3] * (p.p.x - P[0]) + P[4] * (p.p.z - P[2]) > 0 ? 1 : -1, yaw = Math.atan2(P[3] * o, P[4] * o), v = g.addVehicle('halberd-scout', P[0], P[2], yaw, { y: P[1], uid: `${id}w${w}v`, owner: g.myId, paint: COL }); Object.assign(v, { engine: true, keep: true, npc: { kind: 'merc', seed: 2 } }); C.set('wv', w + 1); C.set('wt', g.time); for (let j = 0; j < Math.min(v.seats.length, 3 + +(n > 2)); j++) this.seat(v, `${id}w${w}_${j}`, j, w * 5 + j); g.traffic?.cars.delete(v); v.hunt = { men: v.seats.filter(Boolean), rt: 0, route: null, p }; v.v.set(Math.sin(yaw) * 13, 0, Math.cos(yaw) * 13); g.peds?.say(v.driver, 'gold wave'); return; }
  }
  /** Not theirs any more, or nobody's: it drives on like any other car, and is gone once nobody looks. */
  letGo(v) { const g = this.g; if (v.freed) return; v.freed = true; v.keep = false; v.npc = { kind: 'army', seed: 1 }; if (v.ai) { v.ai.way = null; v.ai.prio = false; } if (!this.empty(v)) return; if (!g.seen(v.p.x, v.p.y, v.p.z) || g.camPos.distanceTo(v.p) > 230) return g.dropVehicle(v); if (v.type === 'heli') { if (!v.driver) g.traffic.crew(v); this.off.add(v); } else g.traffic?.cars.add(v); }
  /** A helicopter that is done here doesn't vanish in front of anybody, it flies off. */
  leaving(dt) { const g = this.g; for (const v of this.off) { const d = v.driver; if (v.gone || v.dead || v.mode === 'remote' || !d || d.kind === 'player' || d.dead) { this.off.delete(v); continue; } hoverTo(v, v.p.x + Math.sin(v.yaw) * 90, v.p.y + 9, v.p.z + Math.cos(v.yaw) * 90, v.p.x + Math.sin(v.yaw) * 200, v.p.z + Math.cos(v.yaw) * 200, dt); if (!g.seen(v.p.x, v.p.y, v.p.z) || g.camPos.distanceTo(v.p) > 330) { this.off.delete(v); g.dropVehicle(v); } } }
  clear() { super.clear(); for (const v of [...this.g.vehicles.values()]) if (v.mode !== 'remote' && MINE.test(v.uid)) this.letGo(v); }
}
