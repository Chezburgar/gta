// What there is to do in Los Ventura between two robberies: the rides at the Wonderwharf (everybody sees the same
// train, because where it is follows from the clock alone), the lift up the Meridian and the walk off its edge,
// landing targets for parachutes, and ramps for people with a car they don't need any more.
import * as THREE from 'three';
import { clamp, damp, fmtMoney, angleDiff } from '../core/util.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { M } from '../render/materials.js';
import { lin } from '../world/buildings.js';
import { lookOf } from '../data/people.js';
import { Human } from '../entities/human.js';
import { groundAt } from '../world/collide.js';
import { fair, track, trainAt, onTrack, plungeAt, WHEEL, PLUNGE, STALLS, CAROUSEL, TRAINS, CARS, GAP, DECK, LIFT, meridian, targets, leaps } from '../world/ventura.js';

const R = Math.random, TAU = Math.PI * 2, V = THREE.Vector3, A = new V(), B = new V(), Z = new V(), X = new V(), Y = new V(), M1 = new THREE.Matrix4(), Q = { p: [0, 0, 0], d: [0, 0, 1], u: [0, 1, 0] };
const FARE = 10, WALK = { x: 44, z: 62.6, y: 1.12 }; // the platform of the Nosebleed
const SEATS = [-0.42, 0.42], many = (g, geo, n) => { const m = new THREE.InstancedMesh(geo, M.solid, n); m.frustumCulled = false; m.castShadow = true; m.visible = false; g.scene.add(m); return m; };
/** One car of the train, nose along +z, the rails at zero. */
function carGeo() {
  const O = new Frame(0, 0), b = new SolidBuf(), r = lin('#d7263d'), y = lin('#ffd23f'), k = lin('#1b1c1f'); b.box(O, 0, 0, 0.62, 1.05, 0.12, 0.34, k, true); b.box(O, 0, -0.95, 0.86, 0.1, 0.3, 1.25, r, true); for (const s of [-1, 1]) { b.box(O, s * 0.84, -0.1, 0.06, 0.95, 0.3, 0.86, r, true); b.box(O, s * 0.905, -0.1, 0.012, 0.9, 0.52, 0.62, y); for (const z of [-0.7, 0.7]) b.box(O, s * 0.56, z, 0.09, 0.16, -0.12, 0.14, k, true); b.box(O, s * 0.42, -0.72, 0.32, 0.1, 0.72, 1.34, lin('#4a4e57'), true); }
  b.box(O, 0, -0.42, 0.78, 0.32, 0.34, 0.72, k, true); b.box(O, 0, 0.9, 0.86, 0.1, 0.3, 0.98, r, true); b.box(O, 0, 1.02, 0.7, 0.05, 0.45, 0.8, y); b.beam(O, -0.8, 1.02, 0.18, 0.8, 1.02, 0.18, 0.045, lin('#c3c8cb')); return b.geometry();
}
/** What goes up the mast: a ring of twelve seats, three to a side. */
function ringGeo() { const O = new Frame(0, 0), b = new SolidBuf(), r = lin('#6a3fa8'), y = lin('#ffd23f'), k = lin('#1b1c1f'); for (let s = 0; s < 4; s++) { const f = O.child(0, 0, s * Math.PI / 2); b.box(f, 0, 1.75, 2.1, 0.24, 0.5, 2.7, r, true); b.box(f, 0, 1.75, 2.15, 0.3, 2.7, 2.9, y, true); for (let q = -1; q <= 1; q++) { b.box(f, q * 1.15, 2.3, 0.4, 0.3, 0.82, 1.0, k, true); b.box(f, q * 1.15, 2.04, 0.36, 0.07, 1.0, 2.1, k, true); b.beam(f, q * 1.15 - 0.3, 2.0, 2.1, q * 1.15 - 0.3, 1.3, 2.55, 0.05, y); b.beam(f, q * 1.15 + 0.3, 2.0, 2.1, q * 1.15 + 0.3, 1.3, 2.55, 0.05, y); } } return b.geometry(); }

export class Rides {
  constructor(g) { this.g = g; g.rides = this; this.F = null; this.crowd = []; this.t = 0; this.jump = null; this.fell = null; this.said = 0; g.on('fx', (dt) => this.draw(dt)); g.on('blips', (L) => this.blips(L)); }
  /** Everything here needs the streets first. */
  place() { if (this.F) return; this.F = fair(); this.T = meridian(); this.R = track(); }
  get rec() { const P = this.g.prof; return (P.fun ||= { aims: {}, jumps: {} }); }
  blips(L) {
    this.place(); const F = this.F, T = this.T; L.push({ x: F.x, z: F.z, icon: 'star', col: '#ff5ab4', label: 'Wonderwharf: rides and games', edge: false }, { x: T.x, z: T.z, icon: 'star', col: '#26c0ff', label: 'The Meridian: up, and off', edge: false }); const c = this.g.player?.p; if (!c || c.x < 6000) return; const D = this.rec;
    for (const q of leaps()) L.push({ x: q.x, z: q.z, icon: 'flag', col: D.jumps[q.id] ? '#8b8f94' : '#ffa62b', label: `${q.name}: ${D.jumps[q.id] ? `best ${D.jumps[q.id]} m` : 'a ramp nobody has used yet'}`, edge: false }); for (const q of targets()) L.push({ x: q.x, z: q.z, icon: 'flag', col: '#d7263d', label: `${q.name}: land in the middle`, edge: false });
  }
  lx(p) { const F = this.F, x = p.x - F.x, z = p.z - F.z; return [x * F.c + z * F.s, -x * F.s + z * F.c]; }

  // ---------------------------------------------------------------- where the seats are
  /** Puts [place, heading] of a seat into o. s: what, which, seat. */
  seat(s, o) {
    const F = this.F, t = this.g.time; if (s.k === 'train') { const T = trainAt(t, s.n); onTrack(T.s - s.c * GAP + (CARS - 1) * GAP / 2, Q); const { p, d, u } = Q, rx = d[1] * u[2] - d[2] * u[1], ry = d[2] * u[0] - d[0] * u[2], rz = d[0] * u[1] - d[1] * u[0], a = SEATS[s.i], h = 0.2, x = p[0] + rx * a + u[0] * h - d[0] * 0.34, z = p[2] + rz * a + u[2] * h - d[2] * 0.34; o.x = F.X(x, z); o.y = F.y + p[1] + ry * a + u[1] * h - d[1] * 0.34; o.z = F.Z(x, z); const X0 = d[0] * F.c - d[2] * F.s, Z0 = d[0] * F.s + d[2] * F.c; o.yaw = Math.atan2(X0, Z0); o.tilt = -Math.asin(clamp(d[1], -1, 1)); o.v = T.v; o.wait = T.wait; return o; }
    if (s.k === 'wheel') { const a = (t % 3600) * 0.09 + s.n / 16 * TAU, x = WHEEL.x + Math.cos(a) * WHEEL.r + (s.i ? 0.7 : -0.7), z = WHEEL.z; o.x = F.X(x, z); o.z = F.Z(x, z); o.y = F.y + WHEEL.y + Math.sin(a) * WHEEL.r - 1.8 - 0.95; o.yaw = -F.ang + Math.PI; o.tilt = 0; o.v = 0; return o; }
    if (s.k === 'horse') { const a = (t * 0.55) % TAU, x = CAROUSEL.x, z = CAROUSEL.z; void a; o.x = F.X(x, z); o.z = F.Z(x, z); o.y = F.y; o.yaw = 0; return o; }
    const P = plungeAt(t), a = Math.floor(s.i / 3) * Math.PI / 2, q = (s.i % 3 - 1) * 1.15, f = F.child(PLUNGE.x, PLUNGE.z, a); o.x = f.X(q, 2.3); o.z = f.Z(q, 2.3); o.y = F.y + 0.65 + P.y + 0.52; o.yaw = -f.ang; o.tilt = 0; o.v = P.drop ? 20 : 0; o.hang = P.hang; return o;
  }
  taken(s) { const o = this.seat(s, {}); for (const a of this.g.actors.values()) if (a !== this.g.player && !a.dead && Math.hypot(a.p.x - o.x, a.p.y - o.y, a.p.z - o.z) < 0.6) return true; return this.crowd.some((c) => c.s.k === s.k && c.s.n === s.n && c.s.c === s.c && c.s.i === s.i); }

  // ---------------------------------------------------------------- getting on and off
  offer(p) {
    if (p.p.x < 6100 || p.veh || p.swim || p.dead || !p.ground) return null; this.place(); const g = this.g, T = this.T, dx = p.p.x - T.x, dz = p.p.z - T.z;
    if (dx * dx + dz * dz < 400) { const u = dx * T.c + dz * T.s, v = -dx * T.s + dz * T.c, up = p.p.y > T.y + 200; if (up ? Math.hypot(u, v - LIFT.high[1]) < 2.6 : Math.hypot(u, v - LIFT.low[1]) < 3.4) return { text: up ? '[use] Take the elevator down' : '[use] Take the elevator to the top', f: () => this.lift(p, !up) }; if (up && !this.toldTop) { this.toldTop = true; g.hud?.tip('meridian', 'Walk off one of the orange boards and press [jump] in the air for your parachute. The red and white targets below pay by how close you land.'); } return null; }
    const [x, z] = this.lx(p.p); if (Math.abs(x) > 160 || Math.abs(z) > 90) return null;
    if (Math.abs(x - WALK.x) < 17.5 && Math.abs(z - WALK.z) < 3 && p.p.y > this.F.y + 0.7) { for (let n = 0; n < TRAINS; n++) { const w = trainAt(g.time, n); if (w.wait > 0.6) return { text: `[use] Ride The Nosebleed for $${FARE}`, f: () => this.board(p, 'train', n) }; } let w = 99; for (let n = 0; n < TRAINS; n++) { const L = this.R.lap; w = Math.min(w, L - (g.time + n * L / TRAINS) % L); } return { text: `The next train is here in ${Math.ceil(w)} seconds`, f() {} }; }
    if (Math.hypot(x - WHEEL.x, z - WHEEL.z - 7.4) < 7 && p.p.y > this.F.y + 0.6) return { text: `[use] Ride the big wheel for $${FARE}`, f: () => this.board(p, 'wheel') };
    if (Math.max(Math.abs(x - PLUNGE.x), Math.abs(z - PLUNGE.z)) < 5.6) { const w = plungeAt(g.time).wait; return w > 0.8 ? { text: `[use] Ride The Plunge for $${FARE}`, f: () => this.board(p, 'mast') } : { text: 'The Plunge is up there right now. Watch your head', f() {} }; }
    for (const [sx, sz, n] of STALLS) if (Math.abs(x - sx) < 2.8 && z > sz + 0.8 && z < sz + 3.4) return n >= 0 ? { text: `[use] Play ${['Crab Attack', 'Lava Run', 'Wrong Way'][n]}`, f: () => g.ui.open('cab', { n }) } : { text: '[use] Something hot from the stall for $8', f: () => { if (!g.pay(8)) return g.life.poor(); p.hp = Math.min(p.maxHp, p.hp + 35); p.human.play('grab', 0.5); g.sfx?.('heal', p.p); } };
    if (Math.hypot(x - 112, z + 42) < 4) return { text: '[use] Play Crab Attack', f: () => g.ui.open('cab', { n: 0 }) }; return null;
  }
  board(p, k, n = 0) {
    const g = this.g, L = []; if (p.seatAt || this.going) return; if (k === 'train') for (let c = 0; c < CARS; c++) for (let i = 0; i < 2; i++) L.push({ k, n, c, i }); else if (k === 'mast') for (let i = 0; i < 12; i++) L.push({ k, n: 0, i }); else { const t = (g.time + 0.4) % 3600; let b = 0, bd = 9; for (let q = 0; q < 16; q++) { const a = t * 0.09 + q / 16 * TAU, d = Math.abs(angleDiff(a, -Math.PI / 2)); if (d < bd) { bd = d; b = q; } } for (let i = 0; i < 2; i++) L.push({ k, n: b, i }); }
    const s = L.find((q) => !this.taken(q)); if (!s) return g.ui.toast('Every seat is taken.'); if (!g.pay(FARE)) return g.life.poor(); const F = this.F, out = k === 'train' ? [WALK.x - 6, WALK.y, WALK.z] : k === 'wheel' ? [WHEEL.x + 3, 1.1, WHEEL.z + 7.8] : [PLUNGE.x, 0.15, PLUNGE.z - 9.4];
    this.going = true; g.emit('fade', true); if (p.gun) p.wield(null); setTimeout(() => { this.going = false; if (p !== g.player || p.dead || p.veh || p.seatAt) return g.emit('fade', false); const o = this.seat(s, {}); p.seatAt = { ...o, ox: F.X(out[0], out[2]), oy: F.y + out[1], oz: F.Z(out[0], out[2]), emote: 'sit', ride: s, t0: g.time, off: () => this.canOff(p), leave: () => { p.rideTilt = 0; } }; this.carry(p); g.rig.yaw = p.yaw; g.rig.pitch = -0.08; g.rig.snap = true; p.crouch = false; g.sfx?.('mount', p.p); g.emit('fade', false); g.hud?.tip('ride', '[use] lets you off again. The trains only stop at the platform.'); }, 420);
  }
  /** One can always get off, just not halfway down a hill: then it waits for the platform. */
  canOff(p) { const s = p.seatAt, g = this.g; if (!s) return true; if (s.ride.k === 'wheel') return this.leave(p); const w = s.ride.k === 'train' ? trainAt(g.time, s.ride.n).wait > 0 : plungeAt(g.time).wait > 0; if (w) return this.leave(p); s.want = !s.want; g.ui.toast(s.want ? 'You get off at the next stop.' : 'One more time, then.'); return false; }
  leave(p) { const g = this.g; g.emit('fade', true); setTimeout(() => g.emit('fade', false), 380); g.rig.snap = true; void p; return true; }
  /** Keeps whoever sits in a ride in their seat. */
  carry(p) {
    const s = p?.seatAt; if (!s?.ride) return; const g = this.g; this.seat(s.ride, s); if (p.dead || p.human.rag) { p.seatAt = null; return; } p.p.set(s.x, s.y, s.z); p.yaw = s.yaw; p.rideTilt = s.tilt || 0; p.air = 0; if (s.py !== undefined) { g.rig.yaw += angleDiff(s.py, s.yaw); g.rig.pitch -= (s.tilt - s.pt) * 0.85; } s.py = s.yaw; s.pt = s.tilt; /* the eyes go where the seat goes */ const k = s.ride.k;
    if (s.want && (k === 'train' ? s.wait > 0 : k === 'mast' && plungeAt(g.time).wait > 0)) { this.leave(p); this.drop(p); return; }
    if (((k === 'train' && s.v > 23) || (k === 'mast' && s.v)) && g.time - this.said > 16) { this.said = g.time; g.mouth?.say('me jump'); }
  }
  drop(p) { const s = p.seatAt; if (!s) return; p.seatAt = null; p.emote = null; p.upAt = this.g.time; s.leave?.(); p.p.set(s.ox, s.oy, s.oz); p.v.set(0, 0, 0); }
  /** Up to the deck of the Meridian, or back. */
  lift(p, up) { const g = this.g, T = this.T, q = up ? LIFT.high : [0, LIFT.low[1] + 0.6]; if (this.going) return; this.going = true; g.audio?.play('chime', { vol: 0.4, world: true }); g.teleport(T.X(q[0], q[1]), T.Z(q[0], q[1]), -T.ang, T.y + (up ? DECK + 0.02 : 0.17)).finally(() => { this.going = false; }); }

  // ---------------------------------------------------------------- landing and flying
  update(dt) {
    const g = this.g, p = g.player; if (!p) return; this.carry(p); this.t -= dt; if (this.t <= 0) { this.t = 0.5; this.place(); if ((this.on ||= g.time) + 100 < g.time && p.p.x < 6100 && !g.jobs?.cur) g.hud?.tip('ventura', 'There is a second island now. Three bridges in the east take you to Los Ventura, the biggest city around.'); this.near = Math.hypot(g.camPos.x - this.F.x, g.camPos.z - this.F.z) < 420; this.people(); } if (p.p.x < 6100) { this.jump = this.hung = null; return; }
    // under a parachute: how far from the middle do the feet touch down?
    if (p.chute > 0) { this.hung = { t: g.time, h: Math.max(this.hung?.h || 0, p.alt || 0) }; } else if (this.hung) { const h = this.hung; if (p.ground && g.time - h.t < 0.6 && h.h > 25 && !p.dead) this.landed(p); if (p.ground || p.swim || p.dead || g.time - h.t > 2) this.hung = null; }
    this.ramp(p);
  }
  landed(p) {
    const g = this.g, D = this.rec; for (const q of targets()) { const d = Math.hypot(p.p.x - q.x, p.p.z - q.z); if (d > 14.5 || Math.abs(p.p.y - q.y) > 2) continue; const n = d < 3 ? 4000 : d < 5.5 ? 2200 : d < 8 ? 1200 : d < 11 ? 700 : 350, first = d < 3 && !D.aims[q.id]; if (first) D.aims[q.id] = 1; const pay = n + (first ? 10000 : 0); g.earn(pay, { xp: d < 3 ? 120 : 40 }); g.hud?.banner(d < 3 ? 'Bullseye' : `${d.toFixed(1)} meters off`, `${q.name}: ${fmtMoney(pay)}`, d < 3 ? 'gold' : ''); g.sfx?.(d < 3 ? 'goal' : 'till', p.p); g.emit('trick'); g.prof.save?.(); return; }
  }
  /** Off a ramp, and how far. */
  ramp(p) {
    const g = this.g, v = p.veh, J = this.jump; if (!v || p.seat !== 0 || (v.type !== 'car' && v.type !== 'bike')) { this.jump = null; return; }
    if (!J) { for (const q of leaps()) { const dx = v.p.x - q.x, dz = v.p.z - q.z, a = dx * q.dx + dz * q.dz, b = dx * q.dz - dz * q.dx; if (a < q.l * 0.6 || a > q.l + 9 || Math.abs(b) > 4.5) continue; if (v.v.x * q.dx + v.v.z * q.dz < 11) continue; this.jump = { q, x: q.x + q.dx * q.l, z: q.z + q.dz * q.l, t: g.time, air: 0 }; break; } return; }
    const y = groundAt(v.p.x, v.p.z, v.p.y + 0.5).h, up = v.p.y - v.body.cg - y, flying = up > 0.7; J.air = flying ? J.air + 1 / 60 : J.air; if (flying) { J.flew = true; J.t = g.time; return; } if (!J.flew) { if (g.time - J.t > 1.6) this.jump = null; return; } if (g.time - J.t < 0.12) return; this.jump = null;
    const d = Math.round(Math.hypot(v.p.x - J.x, v.p.z - J.z)); if (d < 12 || v.dead) return; const D = this.rec, old = D.jumps[J.q.id] || 0, first = !old, best = d > old; if (best) D.jumps[J.q.id] = d; const n = Object.keys(D.jumps).length, N = leaps().length, pay = Math.round((first ? 3500 : best ? 900 : 200) + d * 14) + (first && n === N ? 50000 : 0); g.earn(pay, { xp: first ? 90 : 20 }); g.hud?.banner(`${d} meters`, `${J.q.name}: ${fmtMoney(pay)}${first ? n === N ? '. That was the last of the ramps' : `. ${n} of ${N} ramps` : best ? '. A new best' : ''}`, first || best ? 'gold' : ''); g.sfx?.('goal', v.p); g.emit('trick'); g.prof.save?.();
  }

  // ---------------------------------------------------------------- everybody else, and what moves
  /** Other people on the rides. They are only there to be looked at. */
  people() {
    const g = this.g, want = this.near ? [0, 10, 18, 26][g.q] : 0; while (this.crowd.length > want) this.crowd.pop().h.dispose(); if (this.crowd.length >= want) return; const k = R(), s = k < 0.55 ? { k: 'train', n: Math.floor(R() * TRAINS), c: Math.floor(R() * CARS), i: Math.floor(R() * 2) } : k < 0.8 ? { k: 'wheel', n: Math.floor(R() * 16), i: Math.floor(R() * 2) } : { k: 'mast', n: 0, i: Math.floor(R() * 12) }; const P = g.player?.seatAt?.ride; if (P && P.k === s.k && P.n === s.n && P.c === s.c && P.i === s.i) return; if (this.taken(s)) return;
    const look = lookOf(['tourist', 'beach', 'city'][Math.floor(R() * 3)], Math.floor(R() * 1e6)); this.crowd.push({ s, h: new Human(g.scene, look), o: {} });
  }
  build() { const g = this.g; this.cars = many(g, carGeo(), TRAINS * CARS); this.ring = new THREE.Mesh(ringGeo(), M.solid); this.ring.castShadow = true; g.scene.add(this.ring); }
  draw(dt) {
    const g = this.g, on = !!this.near; if (!on && !this.cars) return; if (!this.cars) this.build(); this.cars.visible = this.ring.visible = on; if (!on) return; const F = this.F, t = g.time; let i = 0;
    for (let n = 0; n < TRAINS; n++) { const T = trainAt(t, n); for (let c = 0; c < CARS; c++) { onTrack(T.s - c * GAP + (CARS - 1) * GAP / 2, Q); const { p, d, u } = Q, rot = (q, o) => o.set(q[0] * F.c - q[2] * F.s, q[1], q[0] * F.s + q[2] * F.c); rot(d, Z); rot(u, Y); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); M1.makeBasis(X, Y, Z).setPosition(F.X(p[0], p[2]), F.y + p[1] + 0.05, F.Z(p[0], p[2])); this.cars.setMatrixAt(i++, M1); } }
    this.cars.instanceMatrix.needsUpdate = true; this.ring.position.set(F.X(PLUNGE.x, PLUNGE.z), F.y + 0.65 + plungeAt(t).y, F.Z(PLUNGE.x, PLUNGE.z)); this.ring.rotation.y = -F.ang;
    for (const c of this.crowd) { const o = this.seat(c.s, c.o), d = Math.hypot(o.x - g.camPos.x, o.z - g.camPos.z); c.h.pos.set(o.x, o.y, o.z); c.h.update(dt, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, tilt: o.tilt || 0, vf: 0, vs: 0, vy: 0, ground: true, emote: o.v > 12 ? 'hands' : 'sit', armed: 'none', aim: false, pitch: 0, dist: d }, d); }
    void A; void B; void damp;
  }
}
