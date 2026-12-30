// Skiing: how skis glide, turn, brake and fly, the chairlift, the timed runs of Frostback
// Ridge and everybody else on the mountain. Skis work wherever there is snow.
import * as THREE from 'three';
import { clamp, lerp, damp, wrapAngle, angleDiff, fmtTime, fmtMoney } from '../core/util.js';
import { groundAt, pushCircle, surfaceKind } from '../world/collide.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { M } from '../render/materials.js';
import { lin } from '../world/buildings.js';
import { useWeapon } from '../combat/combat.js';
import { waterY } from './phys.js';
import { row } from './jobs.js';
import { LT, RT, LH, RH } from '../entities/human.js';
import { BASE, TOP, SUMMIT, LIFTS, RUNS, START, BALLS, chairU, chairAt, ropeY, onRun, alongRun, inResort, KN } from '../world/resort.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], TAU = Math.PI * 2, PULL = 11, FALL = 12.5, FLIP = 0.95, V3 = THREE.Vector3;
/** What the shop has: grip in turns, how well they glide, how fast they spin. */
export const SKIS = {
  rent: { name: 'Rental skis', col: '#8d99ae', what: 'Scratched, blunt and older than you', grip: 0.86, glide: 0.94, spin: 0.92 },
  carve: { name: 'Corduroy', col: '#e63946', what: 'They hold every turn', price: 1200, grip: 1.3, glide: 1.0, spin: 1 },
  park: { name: 'Noodle', col: '#ffd23f', what: 'Short and light. For spins and flips', price: 1500, grip: 1, glide: 0.98, spin: 1.35 },
  race: { name: 'Bad Idea', col: '#22262e', what: 'Long, stiff and very, very fast', price: 4800, grip: 1.12, glide: 1.2, spin: 0.85 },
};
export const RENT = 40;
const SEAT = -4.42, SLOT = [0, 0.74, -0.74], MED = ['', 'Bronze', 'Silver', 'Gold'], PAY = [400, 900, 2000, 6000, 7500, 6000, 7000], NR = RUNS.length;
/** The four places where people get on: up and down with each lift. */
const STOPS = LIFTS.flatMap((L) => [0, 1].map((side) => ({ L, side, at: side ? L.down + 6 : 6, job: ['lift', 'top', 'mid', 'summit'][L.no * 2 + side] })));
/** The racks in front of the lodge and by the hut halfway up: skis for hire. */
const RACKS = [[-1364.5, -2503, 7], [TOP.x + 22, TOP.z - 14, 13]];
const esc = (t) => String(t).replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;')), Q = [0, 0, 0, 0, 0], m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), E = new THREE.Euler(), P = new V3(), O = new V3(), COL = new THREE.Color(), ONE = new V3(1, 1, 1), qq = new THREE.Quaternion(), S6 = [0, 0, 0, 0, 0, 0], V1 = new V3();
let boardAt = null;

// ---------------------------------------------------------------- shapes
/** One ski under the middle of a boot, tip forward (+z). White, so that every pair can have its own color. */
function skiGeo() {
  const B = new SolidBuf(), F = new Frame(0, 0), W = [1, 1, 1], K = lin('#1b1d22'), S = [[-0.72, 0.05, 0.035], [-0.62, 0.05, 0.004], [0, 0.043, 0], [0.62, 0.052, 0.004], [0.8, 0.052, 0.045], [0.93, 0.035, 0.12], [0.99, 0.012, 0.175]], h = 0.018;
  for (let i = 0; i < S.length - 1; i++) { const [z, w, y] = S[i], [q, v, u] = S[i + 1]; B.quad(F, [-w, y + h, z, -v, u + h, q, v, u + h, q, w, y + h, z], i === 2 ? [0.75, 0.75, 0.75] : W); B.quad(F, [w, y, z, v, u, q, -v, u, q, -w, y, z], K); B.quad(F, [w, y + h, z, v, u + h, q, v, u, q, w, y, z], K); B.quad(F, [-w, y, z, -v, u, q, -v, u + h, q, -w, y + h, z], K); }
  B.box(F, 0, 0.13, 0.036, 0.05, 0.018, 0.075, K); B.box(F, 0, -0.17, 0.036, 0.05, 0.018, 0.085, K); return B.geometry();
}
/** A pole, held at the top, pointing down. */
function poleGeo() { const B = new SolidBuf(), F = new Frame(0, 0), K = lin('#22262e'), S = lin('#c9d1d8'); B.cyl(F, 0, 0, 0.016, 0.019, -0.09, 0.07, 6, K); B.cyl(F, 0, 0, 0.006, 0.009, -1.13, -0.09, 5, S); B.cyl(F, 0, 0, 0.045, 0.012, -1.05, -1.03, 8, K); return B.geometry(); }
/** A chair for three, hanging from the rope at zero. */
function chairGeo() {
  const B = new SolidBuf(), F = new Frame(0, 0), S = lin('#5b6670'), D = lin('#1c2026'), Y = lin('#2f8fd6'), W = 1.18; B.box(F, 0, 0, 0.09, 0.3, -0.16, 0.12, S, true); B.beam(F, 0, -0.1, 0, 0, -1.7, -0.1, 0.04, S); B.beam(F, 0, -1.7, -0.1, 0, -2.7, -0.52, 0.04, S); B.beam(F, -W, -2.72, -0.52, W, -2.72, -0.52, 0.036, S);
  for (const s of [-1, 1]) { B.beam(F, s * W, -2.72, -0.52, s * W, -3.86, -0.36, 0.03, S); B.beam(F, s * W, -3.86, -0.36, s * W, -3.9, 0.22, 0.03, S); B.beam(F, s * W, -3.3, -0.42, s * W * 0.98, -3.42, 0.42, 0.024, S); B.beam(F, s * 0.4, -3.42, 0.42, s * 0.4, -4.42, 0.5, 0.02, S); }
  B.box(F, 0, -0.07, W - 0.02, 0.27, -3.92, -3.82, D, true); for (const y of [-3.72, -3.46, -3.2]) { const z = lerp(-0.34, -0.45, (y + 3.8) / 0.68); B.box(F, 0, z, W, 0.02, y - 0.06, y + 0.06, Y, true); } B.beam(F, -W, -3.42, 0.42, W, -3.42, 0.42, 0.026, S); B.beam(F, -0.95, -4.42, 0.5, 0.95, -4.42, 0.5, 0.022, S); return B.geometry();
}
/** Both sides of the rope, from tower to tower. */
function ropeGeo() { const B = new SolidBuf(), F = new Frame(0, 0), K = lin('#22262b'); for (const LIFT of LIFTS) for (const o of [-LIFT.half, LIFT.half]) { const at = (s) => [LIFT.x0 + LIFT.dx * s - LIFT.dz * o, ropeY(s, LIFT), LIFT.z0 + LIFT.dz * s + LIFT.dx * o]; for (let s = 0; s < LIFT.len; s += 7) B.beam(F, ...at(s), ...at(Math.min(LIFT.len, s + 7)), 0.03, K); } return B.geometry(); }
/** A lumpy ball of snow, one meter across the middle to the edge. */
function ballGeo() { const G = new THREE.IcosahedronGeometry(1, 2), P = G.attributes.position, C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = Math.sin(x * 7 + 1) * Math.sin(y * 6 + 2) * Math.sin(z * 8), k = 1 + n * 0.09; P.setXYZ(i, x * k, y * k, z * k); const mud = Math.sin(x * 5 + 2) * Math.sin(y * 7) * Math.sin(z * 5 + 1) > 0.18; C.set(mud ? [0.2, 0.15, 0.11] : [0.5 + n * 0.14, 0.64 + n * 0.12, 0.84], i * 3); } G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.deleteAttribute('uv'); G.computeVertexNormals(); return G; }
const many = (g, geo, n) => { const m = new THREE.InstancedMesh(geo, M.solid, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; g.scene.add(m); return m; };

export class Ski {
  constructor(g) {
    this.g = g; g.ski = this; boardAt = STOPS.map((q) => chairAt(q.at, [], q.L)); this.rent = false; this.rec = new WeakMap(); this.crowd = []; this.staff = []; this.t = 0; this.run = null; this.near = false; this.first = true; this.gone = 0; this.last = RUNS.map(() => 0); this.marks = new WeakMap(); this.board1 = null; g.on('fx', (dt) => this.draw(dt));
    g.on('death', (a) => { if (a.isMe) { this.rent = false; this.off(a); } }); g.on('busted', () => { this.rent = false; if (g.player) this.off(g.player); }); g.on('hurtBy', (a, by) => { if (a.ski && a.mode !== 'remote' && by) this.scare(a, by); });
  }
  build() { const g = this.g; this.skis = many(g, skiGeo(), 96); this.poles = many(g, poleGeo(), 96); this.skis.setColorAt(0, COL.set('#ffffff')); const n = LIFTS.reduce((a, L) => a + L.chairs, 0); this.chairs = many(g, chairGeo(), n); this.chairs.count = n; this.balls = many(g, ballGeo(), BALLS.length); this.balls.count = BALLS.length; this.rope = new THREE.Mesh(ropeGeo(), M.solid); this.rope.castShadow = false; g.scene.add(this.rope); }

  // ---------------------------------------------------------------- on and off
  /** The pair you would put on now. */
  get mine() { const S = this.g.prof.skis; return S?.on && S.own?.[S.on] ? S.on : this.rent ? 'rent' : this.g.rules.sandbox ? 'race' : null; }
  snowy(x, z) { return surfaceKind(x, z, 'land') === 'snow'; }
  on(p, id = this.mine) { if (p.sk || !id) return; p.sk = { id, air: 0, steer: 0, spin: 0, turned: 0, flips: 0, slip: 0, vy: 0, T: SKIS[id] }; p.emote = 'ski'; p.crouch = false; if (p.isMe) { this.wear(p, id); this.g.sfx?.('clunk', p.p); this.g.hud?.tip('ski', '[left] and [right] steer, [fwd] pushes, [back] brakes. Hold [sprint] to tuck and go fast, [jump] to jump.'); this.g.hud?.tip('ski2', 'In the air, left and right spin you round and back does a flip. Land straight.'); } }
  /** Others see the color of your skis. */
  wear(p, id) { const c = SKIS[id].col; if (p.look.skis !== c) p.look.skis = c; }
  off(p) { const k = p.sk; if (!k) return; p.sk = null; if (p.emote?.startsWith('ski')) p.emote = null; if (p.isMe) { this.run = null; p.wx = p.wz = 0; } }
  /** What [use] does here: skis on, skis off, the lift, a pair for hire. */
  offer(p) {
    const g = this.g, k = p.sk; if (p.veh || p.swim || p.seatAt) return null; if (k?.lift) return k.u0 !== undefined && !k.jumpy ? { text: `[use] Skip the ride · [jump] Jump off`, f: () => this.skip(p) } : null;
    if (!this.near && !k) { const id = this.mine; if (!id || !p.ground || g.time - (this.askT || 0) < 0.3) return null; if (!this.snowy(p.p.x, p.p.z)) return null; return { text: `[use] Put on your skis`, f: () => this.on(p) }; }
    const sp = Math.hypot(p.v.x, p.v.z); if (p.ground && sp < 8) for (let i = 0; i < 4; i++) { const b = boardAt[i]; if (Math.hypot(b[0] - p.p.x, b[2] - p.p.z) < 3.4 && Math.abs(p.p.y - b[1] - SEAT) < 2.5) return { text: ['[use] Take the lift up', '[use] Take the lift down to the lodge', '[use] Take the lift to the summit. Experts only', '[use] Take the lift down'][i], f: () => this.hop(p, i) }; }
    if (k) return sp < 3 && p.ground ? { text: '[use] Take off your skis', f: () => { this.off(p); g.sfx?.('clunk', p.p); } } : null; const id = this.mine; if (id && this.snowy(p.p.x, p.p.z) && p.ground) return { text: `[use] Put on your ${id === 'rent' ? 'rental skis' : 'skis'}`, f: () => this.on(p) };
    if (!id) for (const [x, z, r] of RACKS) if (Math.hypot(p.p.x - x, p.p.z - z) < r) return { text: `[use] Rent skis for $${RENT}`, f: () => this.hire(p) }; return null;
  }
  hire(p) { const g = this.g; if (!g.pay(RENT)) return g.life.poor(); this.rent = true; g.sfx?.('buy'); if (this.snowy(p.p.x, p.p.z)) this.on(p); else g.ui.toast('Yours until you leave the mountain.'); }

  // ---------------------------------------------------------------- the lift
  /** Onto the next chair. stop: which of the four STOPS. */
  hop(p, stop) {
    const g = this.g, { L, side, at, job } = STOPS[stop]; let b = 0, bd = 1e9; for (let i = 0; i < L.chairs; i++) { const d = Math.abs(chairU(i, g.time, L) - at); if (d < bd) { bd = d; b = i; } } if (!p.sk) p.sk = { bare: true, T: SKIS.rent, air: 0, steer: 0, slip: 0, vy: 0 }; const k = p.sk; k.lift = true; k.L = L; k.c = b; k.side = side; k.w = 0; k.x0 = p.p.x; k.y0 = p.p.y; k.z0 = p.p.z; k.u0 = at; k.slot = SLOT.findIndex((o) => !this.taken(L, b, o, p)); if (k.slot < 0) k.slot = 0; if (p.gun && p.isMe) p.wield(null); p.v.set(0, 0, 0); p.emote = k.bare ? 'sit' : 'skilift';
    if (p.isMe) { this.run = null; g.sfx?.('mount', p.p); const o = this.staff.find((a) => a.job === job && !a.gone && !a.dead); if (o) { o.sayT = 0; g.peds.say(o, k.bare && !side ? 'lift bare' : 'liftie'); } }
  }
  taken(L, c, o, not) { chairAt(chairU(c, this.g.time, L), Q, L); const x = Q[0] + Q[4] * o, z = Q[2] - Q[3] * o; for (const a of this.g.actors.values()) if (a !== not && !a.dead && Math.hypot(a.p.x - x, a.p.z - z) < 0.45 && Math.abs(a.p.y - Q[1] - SEAT) < 1) return true; return false; }
  /** Sitting on a chair. */
  ride(p, k, dt) {
    const g = this.g, L = k.L, u = chairU(k.c, g.time, L); chairAt(u, Q, L); const o = SLOT[k.slot], x = Q[0] + Q[4] * o, z = Q[2] - Q[3] * o, y = Q[1] + SEAT; k.w = Math.min(1, k.w + dt * 2.6); const w = k.w * k.w * (3 - 2 * k.w), sp = P.set(x - p.p.x, y - p.p.y, z - p.p.z).length() / Math.max(dt, 1e-3); p.p.set(lerp(k.x0, x, w), lerp(k.y0, y, w), lerp(k.z0, z, w)); p.v.set(Q[3], 0, Q[4]).multiplyScalar(Math.min(12, sp)); p.yaw = k.w < 1 ? wrapAngle(p.yaw + angleDiff(p.yaw, Math.atan2(Q[3], Q[4])) * w) : Math.atan2(Q[3], Q[4]); p.ground = true; p.air = 0; p.emote = k.bare ? 'sit' : 'skilift'; k.u = u; const end = k.side ? L.down + L.len - 4 : L.len - 4; if (k.w >= 1 && u > end && u < end + 20) this.alight(p, 3.4);
  }
  /** Off the chair at a station, or in the middle of nowhere. */
  alight(p, push = 0) { const k = p.sk, y = groundAt(p.p.x, p.p.z, p.p.y + 0.6, 0.6).h; k.lift = false; delete k.u0; p.v.set(Math.sin(p.yaw) * push, 0, Math.cos(p.yaw) * push); if (push) { p.p.y = y; k.vy = 0; p.ground = true; } else { p.ground = false; k.air = 0.2; p.v.y = 1.5; } if (k.bare) { p.sk = null; p.emote = null; } else p.emote = 'ski'; }
  skip(p) { const g = this.g, k = p.sk; if (k.jumpy) return; k.jumpy = true; g.emit('fade', true); setTimeout(async () => { if (g.player === p && !p.dead && p.sk === k && k.lift) { const s = k.side, L = k.L, bare = k.bare, id = k.id, r = s ? [L.x0 - L.dx * 11, L.z0 - L.dz * 11] : [L.x1 + L.dx * 9, L.z1 + L.dz * 9]; this.off(p); p.sk = null; await g.teleport(r[0], r[1], Math.atan2(s ? -L.dx : L.dx, s ? -L.dz : L.dz)); if (!bare) this.on(p, id); } g.emit('fade', false); }, 420); }

  // ---------------------------------------------------------------- your input
  drive(p, inp, dt) {
    const g = this.g, k = p.sk, rig = g.rig; p.running = false; p.crouch = false; p.wx = p.wz = 0; p.lookY = clamp(angleDiff(p.yaw, rig.yaw), -1.1, 1.1) * 0.7; if (k.lift) { p.ads = p.aim = false; if (inp.hit('jump') && k.w >= 1 && !k.jumpy) { g.sfx?.('jump', p.p); this.alight(p); } if (rig.idle > 1.5) rig.yaw = wrapAngle(rig.yaw + angleDiff(rig.yaw, p.yaw) * (1 - Math.exp(-1.4 * dt))); return true; }
    const [mx, my] = inp.move(), G = p.D, armed = G && G.cls !== 'melee', free = p.reloadT <= 0; k.mx = mx; k.my = my; k.tuck = inp.held('sprint') && my > -0.3; if (inp.hit('jump')) k.pop = g.time; if (inp.hit('roll') || inp.hit('crouch')) k.kick = my > 0.3 ? 1 : -1;
    // guns work from skis too
    p.ads = free && inp.held('aim') && !!armed; const fire = inp.held('fire'), press = inp.hit('fire'); p.hot = armed && free && (fire || press) ? 1.1 : Math.max(0, p.hot - dt); p.aim = free && !!armed && (p.ads || p.hot > 0); if (p.aim) { p.chest(O); O.y += 0.17; p.aimYaw = Math.atan2(p.target.x - O.x, p.target.z - O.z); p.pitch = clamp(Math.atan2(p.target.y - O.y, Math.hypot(p.target.x - O.x, p.target.z - O.z)), -1.2, 1.2); } if (free && armed && !p.busy) useWeapon(g, p, fire, press, p.target, dt);
    const sp = Math.hypot(p.v.x, p.v.z); if (rig.idle > 0.5 && !p.ads && sp > 2) { const to = Math.atan2(p.v.x, p.v.z), s = 1 - Math.exp(-(p.ground ? 3.2 : 1.6) * clamp(sp / 9, 0.3, 1) * dt); rig.yaw = wrapAngle(rig.yaw + angleDiff(rig.yaw, to) * s); rig.pitch = damp(rig.pitch, clamp(Math.atan2(p.v.y, sp) * 0.75, -0.6, 0.2) - 0.12, 2.4, dt); }
    if (inp.hit('enter')) { if (sp < 4 && p.nearest()) { this.off(p); p.tryEnter(false); } } return true;
  }

  // ---------------------------------------------------------------- moving
  /** Instead of walking. True when that was it for this frame. */
  step(p, dt) {
    const k = p.sk; if (p.human.rag || p.dead) { if (p.isMe && !p.dead && !k.lift && !k.bare) this.back = { id: k.id, t: this.g.time }; this.off(p); p.sk = null; return false; } if (p.veh || p.entering) { this.off(p); return false; } if (k.lift) { this.ride(p, k, dt); return true; } if (k.npc) return this.glide(p, k, dt); if (p.climb) p.climb = null;
    const n = clamp(Math.ceil(Math.hypot(p.v.x, p.v.y, p.v.z) * dt / 0.45), 1, 8), h = dt / n; for (let i = 0; i < n && p.sk === k && !p.human.rag; i++) this.slide(p, k, h); if (p.sk !== k || p.human.rag) return true;
    const sp = Math.hypot(p.v.x, p.v.z), brk = p.ground && k.my < -0.25 && sp > 0.6; p.emote = k.flip ? (k.flip.d < 0 ? 'skiback' : 'skifront') : !p.ground && k.air > 0.16 ? 'skiair' : brk ? 'skibrake' : k.tuck && sp > 5 ? 'skituck' : k.my > 0.25 && sp < 5.5 ? 'skipush' : 'ski'; p.alt = p.p.y - groundAt(p.p.x, p.p.z, p.p.y, 0.6).h; p.air = p.ground ? 0 : k.air; p.fallV = p.v.y;
    if (p.isMe) { if (waterY(p.p.x, p.p.z, this.g.time) - p.p.y > 0.7) { this.off(p); return true; } if (p.ground && !this.snowy(p.p.x, p.p.z)) { k.bare2 = (k.bare2 || 0) + dt; if (k.bare2 > 0.8 && sp < 1.2) { this.off(p); this.g.ui.toast('No snow here. You take your skis off.'); } } else k.bare2 = 0; if (this.g.venues?.here && !this.g.venues.here.out) this.off(p); } return true;
  }
  slide(p, k, h) {
    const g = this.g, q = p.p, v = p.v, T = k.T, H = (x, z) => groundAt(x, z, q.y + 0.25, 0.65).h, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), d = 0.9;
    if (p.ground) {
      const gx = (H(q.x + d, q.z) - H(q.x - d, q.z)) / (2 * d), gz = (H(q.x, q.z + d) - H(q.x, q.z - d)) / (2 * d), n = 1 + gx * gx + gz * gz, snow = groundAt(q.x, q.z, q.y + 0.25, 0.65).kind === 'land' && (this.wet !== undefined && this.wetT > g.time ? this.wet : ((this.wetT = g.time + 0.1), (this.wet = this.snowy(q.x, q.z)))), ax = -PULL * gx / n, az = -PULL * gz / n; let f = v.x * sn + v.z * cs, s = v.x * cs - v.z * sn; const af = ax * sn + az * cs, as = ax * cs - az * sn, sp = Math.hypot(f, s), brk = k.my < -0.25 ? -k.my : 0;
      k.steer = damp(k.steer, k.mx || 0, 7, h); const rate = lerp(2.7, 1.12, clamp(sp / 27, 0, 1)) * (k.tuck ? 0.62 : 1) * (brk ? 1.3 : 1) * T.grip ** 0.4; p.yaw = wrapAngle(p.yaw - k.steer * rate * h); if (k.sw) { const a = angleDiff(p.yaw, Math.atan2(v.x, v.z)); p.yaw = wrapAngle(p.yaw + clamp(a, -9 * h, 9 * h)); if (Math.abs(a) < 0.1 || sp < 2) k.sw = false; }
      // along the skis they glide, across them the edges bite: a clean turn keeps most of the speed
      const was = f * f + s * s, hold = Math.abs(s) < 0.8 ? 0.12 : 1; f += af * h; s += as * hold * h; const bite = (k.sw ? 1 : 11 * T.grip) + (k.sw ? 0 : Math.abs(s) * 2.4), s1 = Math.sign(s) * Math.max(0, Math.abs(s) - bite * h); if (!brk && !k.sw) f = Math.sign(f || 1) * Math.sqrt(f * f + (s * s - s1 * s1) * 0.86); s = s1;
      const mu = snow ? 0.028 * PULL / T.glide : 6.5, air = (k.tuck ? 0.0032 : 0.0058 + Math.abs(k.steer) * 0.001) / T.glide, stop = mu + air * f * f + (brk ? (6 + sp * 0.18) * brk : 0); f = Math.sign(f) * Math.max(0, Math.abs(f) - stop * h); if (k.my > 0.25 && f < 5.2 && !brk) f += 3.4 * k.my * h; void was; k.slip = Math.abs(s) + (brk ? sp * 0.35 : 0) + Math.abs(k.steer) * sp * 0.09; k.snow = snow; v.x = f * sn + s * cs; v.z = f * cs - s * sn;
      const x0 = q.x, z0 = q.z, l = Math.hypot(v.x, v.z); if (!this.solid(p, k, h)) return; const y = groundAt(q.x, q.z, q.y + 0.25, 0.65).h, up = l > 0.5 ? (y - H(q.x - v.x / l * 0.8, q.z - v.z / l * 0.8)) / 0.8 * l : 0, now = (y - q.y) / h; void x0; void z0;
      // over the lip of a ramp: a jump just before it adds to it
      if (l > 6) for (const K of KN) { const t = (q.x - K.x) * K.dx + (q.z - K.z) * K.dz, go = v.x * K.dx + v.z * K.dz; if (t < -0.4 || t - go * h >= -0.4 || go < 5 || Math.abs((q.x - K.x) * K.dz - (q.z - K.z) * K.dx) > K.w - 2.8) continue; v.y = (K.drop ? 1.5 : Math.min(20, l) * 0.105 * Math.min(K.h, 6.8)) + (k.pop && g.time - k.pop < 0.3 ? 1.6 : 0); k.pop = 0; this.lift(p, k); k.big = K.big; this.puff(q, v, 8); if (p.isMe) g.sfx?.('jump', q); return; }
      if (k.pop && g.time - k.pop < 0.18) { k.pop = 0; v.y = (k.vy > 0 ? k.vy : k.vy * 0.6) + 4.9; this.lift(p, k); g.sfx?.('jump', q); return; } if (k.vy - now > 2.7 && l > 6) { v.y = k.vy; this.lift(p, k); return; } if (q.y - y > 1.2) { v.y = Math.min(0, k.vy); this.lift(p, k); return; }
      k.vy = lerp(k.vy, up, 1 - Math.exp(-26 * h)); v.y = k.vy; q.y = y; k.air = 0; return;
    }
    // in the air
    k.air += h; k.slip = 0; v.y -= FALL * h; k.spin = damp(k.spin, -(k.mx || 0) * 5.6 * T.spin, 7, h); p.yaw = wrapAngle(p.yaw + k.spin * h); k.turned += k.spin * h; const high = q.y - H(q.x, q.z); if (k.kick || (k.my < -0.6 && k.air > 0.12)) { if (!k.flip && (high > 1 || v.y > 2.5)) { k.flip = { d: k.kick || -1, t: 0 }; g.sfx?.('roll', q); } k.kick = 0; } if (k.flip) { k.flip.t += h / FLIP * T.spin ** 0.5; if (k.flip.t >= 1) { k.flips++; k.flip = null; } } if (!this.solid(p, k, h)) return; q.y += v.y * h; const y = H(q.x, q.z); if (q.y <= y) this.land(p, k, y, H);
  }
  lift(p, k) { p.ground = false; k.big = false; k.air = 0; k.turned = 0; k.flips = 0; k.flip = null; k.kick = 0; k.from = p.p.clone(); p.p.y += 0.02; }
  /** Walls, trees, cars and people. False when that ended the ride. */
  solid(p, k, h) {
    const g = this.g, q = p.p, v = p.v, x = q.x + v.x * h, z = q.z + v.z * h, c = pushCircle(x, z, 0.32, q.y, q.y + 1.6, p.ground ? 0.5 : 0.3); let nx = c.x - x, nz = c.z - z; const l = Math.hypot(nx, nz); q.x = c.x; q.z = c.z; if (l > 1e-4) { nx /= l; nz /= l; const vn = -(v.x * nx + v.z * nz); if (vn > 7.5) { this.crash(p, vn, nx, nz); return false; } if (vn > 0) { v.x += nx * vn * 1.25; v.z += nz * vn * 1.25; if (vn > 3 && p.isMe) g.sfx?.('thump', q, 0.4); } }
    for (const a of g.vehNear(q.x, q.z, 8)) { const B = a.body, lo = a.p.y - B.cg; if (q.y > lo + B.H || q.y + 1.6 < lo) continue; const s = Math.sin(a.yaw), o = Math.cos(a.yaw), dx = q.x - a.p.x, dz = q.z - a.p.z, u = dx * s + dz * o + B.cz, w = dx * o - dz * s; if (Math.abs(u) > B.L / 2 + 0.3 || Math.abs(w) > B.W / 2 + 0.3) continue; const rel = Math.hypot(a.v.x - v.x, a.v.z - v.z); if (rel > 6) { if (Math.hypot(a.v.x, a.v.z) > 6) { p.hitByVehicle(a, rel); return false; } this.crash(p, rel, -v.x / (rel || 1), -v.z / (rel || 1)); return false; } const r = Math.sign(w) || 1, e = B.W / 2 + 0.31 - Math.abs(w); q.x += o * r * e; q.z -= s * r * e; v.multiplyScalar(0.6); }
    if (p.isMe) for (const a of g.actors.values()) { if (a === p || a.dead || a.veh || a.human.rag || a.kind === 'player' || a.dist > 8 || a.sk?.lift || Math.abs(a.p.y - q.y) > 1.4) continue; const dx = a.p.x - q.x, dz = a.p.z - q.z, d = Math.hypot(dx, dz); if (d > 0.72) continue; const rel = Math.hypot(v.x - a.v.x, v.z - a.v.z); if (rel > 4.5) { a.knock([v.x * 0.7, 2, v.z * 0.7], null, 1.5); g.sfx?.('thump', q, 0.5); v.multiplyScalar(0.72); } else { q.x -= dx / (d || 1) * (0.72 - d); q.z -= dz / (d || 1) * (0.72 - d); } } return true;
  }
  land(p, k, y, H) {
    const g = this.g, q = p.p, v = p.v, d = 0.9, gx = (H(q.x + d, q.z) - H(q.x - d, q.z)) / (2 * d), gz = (H(q.x, q.z + d) - H(q.x, q.z - d)) / (2 * d), hit = -(v.y - gx * v.x - gz * v.z) / Math.sqrt(1 + gx * gx + gz * gz), sp = Math.hypot(v.x, v.z), off = sp > 4 ? Math.abs(angleDiff(p.yaw, Math.atan2(v.x, v.z))) : 0; q.y = y; if (k.flip) { if (k.flip.t < 0.8) return this.crash(p, 8 + hit * 0.3, 0, 0); k.flips++; k.flip = null; }
    if (hit > (k.big ? 31 : 17) || (off > 1.15 && off < 2.2 && sp > 8)) return this.crash(p, Math.max(6, hit * 0.8), 0, 0); p.ground = true; k.vy = gx * v.x + gz * v.z; v.y = k.vy; k.slip = hit; if (off >= 2.2) k.sw = true; if (hit > 2) { g.sfx?.('land', q, clamp(hit / 14, 0.2, 1)); this.puff(q, v, clamp(hit * 1.6, 4, 22)); } if (p.isMe) { if (hit > 9) g.fx.shake = Math.max(g.fx.shake, 0.35); this.score(p, k); } k.air = 0;
  }
  /** What that jump was worth. */
  score(p, k) {
    const g = this.g, half = Math.round(Math.abs(k.turned) / Math.PI), len = k.from ? Math.hypot(p.p.x - k.from.x, p.p.z - k.from.z) : 0, B = g.prof.stats.best; if (k.air < 0.45 || (!half && !k.flips && len < 24)) return; const name = [k.flips ? (k.flips > 1 ? 'Double flip' : 'Flip') : '', half ? `${half * 180}` : ''].filter(Boolean).join(' ') || `${Math.round(len)} m jump`, pts = half * 40 + k.flips * 90 + Math.round(len), best = pts > (B.ski || 0); if (best) B.ski = pts; if (!(this.payT > g.time)) { this.payT = g.time + 2; g.life?.addXp(3 + pts * 0.04); } g.emit('trick');
    g.hud?.note(`<b>${name}</b>, ${pts} points${best && B.ski > 60 ? '. Your best yet' : ''}`, 'star'); g.sfx?.('goal'); this.cheer(p, 'ski trick', 30);
  }
  /** Somebody close by has something to say about it. */
  cheer(p, key, r, not) { const g = this.g; let b = null, bd = r; for (const a of g.actors.values()) { if (a.kind === 'player' || a === not || a.dead || a.human.rag || a.veh || !(a.ski || a.job || g.peds.list.has(a)) || a.sort === 'police') continue; const d = Math.hypot(a.p.x - p.p.x, a.p.z - p.p.z); if (d < bd) { bd = d; b = a; } } if (b && R() < 0.8) { b.sayT = 0; g.talk?.later(rr(0.3, 0.8), () => g.peds.say(b, key)); } }
  crash(p, hit, nx, nz) {
    const g = this.g, v = p.v, k = p.sk, hurt = clamp((hit - 6) * 1.5, 1, 24), to = [v.x * 0.55 + nx * 3, clamp(hit * 0.22, 1.5, 4), v.z * 0.55 + nz * 3]; this.puff(p.p, v, 26); g.sfx?.('thump', p.p, clamp(hit / 14, 0.4, 1)); const id = k.id; if (p.isMe) { if (this.run) { const on = this.run.i > 2; g.hud?.note(`${this.run.r.name}: you fell${on ? '. The clock keeps running' : ''}`, 'x'); if (!on) this.run = null; } this.back = { id, t: g.time }; g.emit('tumble'); g.fx.shake = Math.max(g.fx.shake, 0.5); this.cheer(p, 'ski fall', 40); }
    p.ground = true; k.flip = null; k.air = 0; const low = p.hp - hurt < 8; if (!low) p.hurt(hurt, null, 'fall'); if (p.dead) return; p.upT = -99; p.knock(to, null, 1.3); if (p.human.rag) { p.sk = null; if (p.emote?.startsWith('ski')) p.emote = null; } else v.set(0, 0, 0);
  }
  puff(q, v, n) { const f = this.g.fx; for (let i = 0; i < n; i++) f.p(0, q.x + rr(-0.5, 0.5), q.y + 0.05, q.z + rr(-0.5, 0.5), v.x * rr(0.1, 0.5) + rr(-2, 2), rr(0.6, 3.2), v.z * rr(0.1, 0.5) + rr(-2, 2), rr(0.4, 1), 0.12, rr(0.4, 1.1), 0.95, 0.97, 1, 0.6, { grav: 5, drag: 1.6 }); }

  // ---------------------------------------------------------------- everybody else on the mountain
  /** Somebody who skis for fun: down a run in easy turns, up with the lift, again. */
  glide(a, k, dt) {
    const g = this.g, r = RUNS[k.run]; if (k.st === 'walk') { const dx = k.tx - a.p.x, dz = k.tz - a.p.z, l = Math.hypot(dx, dz), v = Math.min(4.6, 1 + l); if (l < 0.8) { if (k.to === 'lift') { if (this.free(a)) this.hop(a, 0), (a.sk.npc = true); else a.v.set(0, 0, 0); a.emote = a.sk?.lift ? 'skilift' : 'ski'; return true; } k.st = 'run'; k.s = k.s0; k.v = 4; } else { a.face(Math.atan2(dx, dz), 4, dt); a.v.set(dx / l * v, 0, dz / l * v); a.p.x += a.v.x * dt; a.p.z += a.v.z * dt; a.emote = 'skipush'; a.p.y = groundAt(a.p.x, a.p.z, a.p.y + 0.5, 0.8).h; } a.ground = true; return true; }
    const p = g.player, me = p && !p.dead ? alongRun(r, p.p.x, p.p.z) : null, end = r.len - 24, go = k.s > end ? 3 : k.pace * (k.stop > 0 ? 0 : 1); k.stop = Math.max(0, (k.stop || 0) - dt); if (!k.stop && R() < dt * 0.012 && k.s > 90 && k.s < end - 80) k.stop = rr(3, 8); k.v = damp(k.v, go, go < k.v ? 1.1 : 0.5, dt); k.s += k.v * dt; k.ph += k.v * dt / k.wave * TAU; let off = Math.sin(k.ph) * k.amp * r.hw + k.mid * r.hw; if (me && me.dist < 60) { const ds = me.s - k.s; if (ds > -14 && ds < 16 && Math.abs(me.d - off) < 4.5) { k.dodge = damp(k.dodge || 0, off > me.d ? 5 : -5, 2.4, dt); if (ds > 2 && k.v > 5 && Math.hypot(p.p.x - a.p.x, p.p.z - a.p.z) < 14 && (k.sayT || 0) < g.time) { k.sayT = g.time + 14; g.peds.say(a, 'ski pass'); } } } k.dodge = damp(k.dodge || 0, 0, 0.7, dt); off = clamp(off + (k.dodge || 0), -r.hw, r.hw);
    const [x, y, z] = onRun(r, k.s, off), dx = x - a.p.x, dz = z - a.p.z, l = Math.hypot(dx, dz); if (l > 6) { a.p.x = x; a.p.z = z; } else { const w = Math.min(1, 9 * dt); a.p.x += dx * w; a.p.z += dz * w; } const vx = dx * Math.min(9, 1 / dt), vz = dz * Math.min(9, 1 / dt); a.v.set(l > 6 ? 0 : vx, 0, l > 6 ? 0 : vz); if (k.v > 0.6 && l > 0.02) a.face(Math.atan2(dx, dz), 5, dt); a.p.y = a.dist < 170 ? groundAt(a.p.x, a.p.z, a.p.y + 1.5, 1.5).h : y; if (Math.abs(a.p.y - y) > 6) a.p.y = y; a.ground = true; a.emote = k.stop > 0 && k.v > 1.5 ? 'skibrake' : k.v > 14 ? 'skituck' : k.s < 60 && k.v < 5 ? 'skipush' : 'ski';
    if (k.v > 6 && a.dist < 26 && R() < dt * 0.05) g.peds.say(a, 'ski run'); if (k.s >= r.len - 6) { const b = boardAt[0], LIFT = LIFTS[0]; k.st = 'walk'; k.to = 'lift'; k.tx = b[0] - LIFT.dx * 3 + rr(-0.5, 0.5); k.tz = b[2] - LIFT.dz * 3 + rr(-0.5, 0.5); } return true;
  }
  free(a) { const L = LIFTS[0]; let b = 0, bd = 1e9; for (let i = 0; i < L.chairs; i++) { const d = Math.abs(chairU(i, this.g.time, L) - 6); if (d < bd) { bd = d; b = i; } } return bd < 1.2 && SLOT.some((o) => !this.taken(L, b, o, a)) && (this.lastC !== b || R() < 0.4) && ((this.lastC = b), true); }
  /** Down another run after the ride. */
  again(a) { const k = a.sk, i = pick([0, 0, 0, 1, 1, 2]), r = RUNS[i]; Object.assign(k, { npc: true, run: i, st: 'walk', to: 'run', s0: 26, v: 3, ph: rr(0, TAU), amp: rr(0.3, 0.62), mid: rr(-0.3, 0.3), wave: rr(46, 78), pace: rr(...[[7.5, 12], [10, 15], [12, 18]][i]) }); const [x, , z] = onRun(r, 26, Math.sin(k.ph) * k.amp * r.hw + k.mid * r.hw); k.tx = x; k.tz = z; }
  spawn() {
    const g = this.g, c = g.camPos, up = R() < 0.42, k = { npc: true, id: 'rent', T: SKIS.rent, air: 0, steer: 0, slip: 0, vy: 0 }, a0 = { sk: k }; this.again(a0); k.st = 'run'; const r = RUNS[k.run]; k.s = rr(60, r.len - 60); k.v = k.pace * 0.8; let x, y, z; const L = LIFTS[0]; if (up) { k.L = L; k.c = Math.floor(R() * L.chairs); const u = chairU(k.c, g.time, L); if (u < 30 || u > L.len - 40) return; chairAt(u, Q, L); x = Q[0]; y = Q[1] + SEAT; z = Q[2]; } else [x, y, z] = onRun(r, k.s, Math.sin(k.ph) * k.amp * r.hw + k.mid * r.hw); const d = Math.hypot(x - c.x, z - c.z); if (d < (this.first ? 14 : 45) || (!this.first && d < 160 && g.seen(x, y + 1, z))) return;
    const pal = up && R() < 0.6 ? 2 : 1; for (let i = 0; i < pal; i++) { const a = g.addPed('ski', x, z, { seed: Math.floor(R() * 1e5), y, yaw: 0, owner: g.myId }); a.ski = true; a.ai = { mode: 'ski', fixed: true, brave: R() }; a.sk = i ? { ...k } : k; a.look.skis = pick(['#e63946', '#2f7fd6', '#ffd23f', '#14b8b0', '#ff5d8f', '#f1f1ee', '#ff7a1a', '#8ac926']); if (up) { if (this.taken(L, k.c, SLOT[i], a) && !i) { g.dropActor(a); return; } Object.assign(a.sk, { lift: true, side: 0, w: 1, x0: x, y0: y, z0: z, slot: i }); a.emote = 'skilift'; } else a.emote = 'ski'; this.crowd.push(a); }
  }
  /** Hit, robbed or shot at: skis off, away. */
  scare(a, by) { if (!a.ski) return; const k = a.sk; if (k?.lift) return; a.ski = false; this.off(a); a.sk = null; this.crowd = this.crowd.filter((q) => q !== a); this.g.peds.adopt(a, 'flee', by?.p?.x ?? a.p.x, by?.p?.z ?? a.p.z, by); }
  /** The people who work here: by the lift, at the top and on the learners' slope. */
  crew() {
    const g = this.g, [ix, , iz] = onRun(RUNS[0], RUNS[0].len - 34, 11), W = [...STOPS.map(({ L, side, job }, i) => { const b = boardAt[i]; return side ? [job, b[0] + L.dz * 2.1, b[2] - L.dx * 2.1, b[0], b[2]] : [job, b[0] - L.dz * 2.1 + L.dx * 1.5, b[2] + L.dx * 2.1 + L.dz * 1.5, b[0], b[2]]; }), ['teach', ix, iz, ix + 5, iz - 9]]; for (const [job, x, z, fx, fz] of W) { if (this.staff.some((a) => a.job === job && !a.gone && !a.dead) || (this[job + 'T'] || 0) > g.time) continue; const y = groundAt(x, z, { top: TOP.y, mid: TOP.y, summit: SUMMIT.y }[job] + 8 || BASE.y + 12, 1).h; if ([...g.actors.values()].some((a) => a.mode === 'remote' && a.sort === 'ski' && Math.hypot(a.p.x - x, a.p.z - z) < 1.6)) continue; const c = g.camPos; if (!this.first && Math.hypot(x - c.x, z - c.z) < 60 && g.seen(x, y + 1, z)) continue; const a = g.addPed('ski', x, z, { seed: { lift: 7, top: 21, teach: 40, mid: 33, summit: 58 }[job], y, yaw: Math.atan2(fx - x, fz - z), owner: g.myId }); a.look = structuredClone(a.look); Object.assign(a.look, { top: 'jacket', pat: 8, hat: 'beanie', bot: 'cargo' }); Object.assign(a.look.cols, { top: '#d62839', acc: '#f1f1ee', bot: '#22262e', inner: '#f1f1ee' }); a.setLook(a.look); a.job = job; a.ai = { mode: 'idle', fixed: true, post: [x, z], t: 1e9, brave: 0.4 }; g.peds.list.add(a); this.staff.push(a); }
  }
  clear() { for (const a of [...this.crowd, ...this.staff]) if (!a.gone && !a.dead && a.mode !== 'remote') this.g.dropActor(a); this.crowd = []; this.staff = []; this.first = true; }

  // ---------------------------------------------------------------- each frame
  update(dt) {
    const g = this.g, p = g.player, c = g.camPos, d = Math.hypot(c.x + 1090, c.z + 3020), was = this.near; this.near = d < 880; if (!p) { if (was && !this.near) this.clear(); return; }
    if (this.rent && !this.near && !p.dead && Math.hypot(p.p.x + 1090, p.p.z + 3020) > 1120) { this.rent = false; if (p.sk?.id === 'rent') this.off(p); g.ui.toast('You left your rental skis at the resort.'); }
    // back on your feet after a fall: the skis go on again
    const b = this.back; if (b && !p.human.rag && !p.dead) { if (g.time - b.t > 0.4 && p.ground) { this.back = null; if (!p.veh && !p.sk && g.time - b.t < 30 && this.mine && this.snowy(p.p.x, p.p.z)) this.on(p, b.id); } } if (p.dead) this.back = null;
    if (!this.near) { if (d > 1120 && (this.crowd.length || this.staff.length)) this.clear(); } else {
      this.t -= dt; if (this.t <= 0) { this.t = this.first ? 0 : 0.5; for (const a of this.crowd) if (a.human.rag || a.dead) this.scare(a, null); this.crowd = this.crowd.filter((a) => !a.gone && !a.dead && a.ski); for (const a of this.staff) if ((a.dead || a.gone) && !a.lost) { a.lost = true; this[a.job + 'T'] = g.time + 300; } this.staff = this.staff.filter((a) => !a.lost); this.crew(); const late = g.sky.hour < 6 || g.sky.hour > 23 ? 0.45 : 1; let n = 0; for (const a of g.actors.values()) if (a.sort === 'ski' && !a.dead && a.emote?.startsWith('ski')) n++; const want = Math.round([8, 12, 17, 22][g.q] * late * (g.rules.peds ?? 1)); for (let i = 0; i < (this.first ? 30 : 1) && n < want; i++) { const L = this.crowd.length; this.spawn(); n += this.crowd.length - L; } this.first = false; }
      for (const a of this.crowd) if (a.sk && a.sk.npc && !a.sk.lift && a.sk.u !== undefined) { delete a.sk.u; this.again(a); }
      if ((this.chatT || 0) < g.time && !p.dead) { this.chatT = g.time + rr(4, 9); const L = this.crowd.filter((a) => a.sk?.lift && a.dist < 28); if (L.length && R() < 0.75) g.peds.say(pick(L), 'lift'); else { const t = this.staff.find((a) => a.job === 'teach' && a.dist < 16); if (t) g.peds.say(t, 'ski teach'); } }
    }
    const A = p.p; if (p.sk && !p.sk.lift && !p.dead) this.time(p); else if (this.run && !p.sk && !this.back) this.run = null; this.roll(p); for (let i = 0; i < NR; i++) this.last[i] = this.near ? alongRun(RUNS[i], A.x, A.z).s : 0;
  }
  /** The clock starts at the gate, without anybody asking. */
  time(p) {
    const g = this.g, A = p.p; if (!this.near) return; const T = this.run; if (!T) { for (let i = 0; i < NR; i++) { const r = RUNS[i], q = alongRun(r, A.x, A.z), s0 = START[i], l = this.last[i]; if (l < s0 && q.s >= s0 && q.s - l < 6 && Math.abs(q.d) < 6.2 && q.dist < 12) { this.run = { i, r, t0: g.time, s: q.s, out: 0, k: 0 }; g.sfx?.('tink', A); g.hud?.note(`<b>${esc(r.name)}</b>: the clock is running`, 'race'); return; } } return; }
    const q = alongRun(T.r, A.x, A.z); if (q.s > T.s + 55) { g.hud?.note('You cut the corner. The clock stopped.', 'x'); this.run = null; return; } T.out = Math.abs(q.d) > T.r.hw + 16 ? T.out + 1 / 60 : 0; if (T.out > 4) { g.hud?.note('You left the run. The clock stopped.', 'x'); this.run = null; return; } T.s = Math.max(T.s, q.s); if (q.s >= T.r.len - 16 && Math.abs(q.d) < 13) this.finish(T, g.time - T.t0);
  }
  finish(T, t) {
    const g = this.g, id = 'ski-' + T.r.id, B = g.prof.stats.best, old = B[id], K = (g.prof.medals ||= {}), had = K[id] | 0, m = T.r.pars.filter((x) => t <= x).length, val = [0, 1, 2.2, 4.5], base = PAY[T.i], best = !old || t < old; let pay = base * (0.12 + m * 0.06); this.run = null; if (m > had) { pay += base * (val[m] - val[had]); K[id] = m; } if (best) B[id] = Math.round(t * 100) / 100; g.earn(Math.round(pay / 5) * 5, { xp: 20 + m * 25 }); g.sfx?.(m ? 'win' : 'goal'); g.emit('raced', m > 0 || best); g.hud.banner(m ? `${MED[m]} medal` : fmtTime(t), `${m ? fmtTime(t) + '. ' : ''}${best && old ? `${(old - t).toFixed(2)} s quicker than before` : best ? `Your first time on ${T.r.name}` : `Your best is ${fmtTime(old)}`}`, '', 4200); g.prof.save(); if (g.player) this.cheer(g.player, m > 1 ? 'ski fast' : 'ski trick', 45);
  }
  /** The card at the side of the screen: the clock, or what the gate ahead is about. */
  board() {
    const g = this.g, p = g.player, T = this.run; if (!p || p.dead || !this.near || g.jobs?.cur) return ''; if (T) { const t = g.time - T.t0, m = T.r.pars.filter((x) => t <= x).length; return `<h4>${esc(T.r.name)}</h4><div class="big">${fmtTime(t)}</div>${row('Still to go', `${Math.max(0, Math.round((T.r.len - 16 - T.s) / 10) * 10)} m`)}${m ? row(`<i class="md m${m}"></i>${MED[m]} until`, fmtTime(T.r.pars[m - 1]), true) : row('Too late for a medal', '')}`; }
    if (!p.sk || p.sk.lift) return ''; let b = -1, bd = 26; for (let i = 0; i < NR; i++) { const [x, , z] = onRun(RUNS[i], START[i]), d = Math.hypot(x - p.p.x, z - p.p.z); if (d < bd && this.last[i] < START[i]) { bd = d; b = i; } } if (b < 0) return ''; const r = RUNS[b], id = 'ski-' + r.id, B = g.prof.stats.best[id], had = (g.prof.medals || {})[id] | 0; return `<h4>${esc(r.name)}</h4><p>${r.level}, ${Math.round(r.len / 10) * 10} m. Ski through the gate and the clock starts.${b > 2 ? ' It keeps running when you fall.' : ''}</p>${[3, 2, 1].map((i) => row(`<i class="md m${i}"></i>${MED[i]}`, fmtTime(r.pars[i - 1]), had === i)).join('')}${B ? row('Your best', fmtTime(B)) : ''}`;
  }

  // ---------------------------------------------------------------- balls of snow that roll across a run
  /** Where one is now: [x, z, size, how far it has rolled, dirX, dirZ]. The same for everybody, like the chairs. */
  ball(b, out) { const r = RUNS[b.run], w = r.hw + 9, k = (((this.g.time + b.late) / b.every) % 1 + 1) % 1, o = (k * 2 - 1) * w * b.dir, q = onRun(r, b.s, o), z = 1.55 * Math.min(1, k * 9, (1 - k) * 9); out[0] = q[0]; out[1] = q[2]; out[2] = z; out[3] = k * 2 * w; out[4] = -q[4] * b.dir; out[5] = q[3] * b.dir; return out; }
  /** Yours to dodge. */
  roll(p) {
    const k = p.sk; if (!this.near || !k || k.lift || p.dead || p.human.rag) return; for (const b of BALLS) { const [x, z, s, , dx, dz] = this.ball(b, S6); if (s < 0.6) continue; const ex = p.p.x - x, ez = p.p.z - z, l = Math.hypot(ex, ez); if (l > s + 0.35) continue; const y = groundAt(x, z, p.p.y + 3, 3).h; if (p.p.y > y + s * 1.9) continue; const v = 2 * (RUNS[b.run].hw + 9) / b.every; p.v.x = p.v.x * 0.4 + dx * v; p.v.z = p.v.z * 0.4 + dz * v; this.crash(p, 14, ex / (l || 1), ez / (l || 1)); return; }
  }
  rollers() { BALLS.forEach((b, i) => { const [x, z, s, far, dx, dz] = this.ball(b, S6), r = RUNS[b.run], y = groundAt(x, z, onRun(r, b.s)[1] + 6, 6).h; m1.compose(P.set(x, y + s * 0.92, z), qq.setFromAxisAngle(O.set(dz, 0, -dx), far / 1.55), V1.setScalar(Math.max(0.001, s))); this.balls.setMatrixAt(i, m1); if (s > 1 && R() < 0.5 && Math.hypot(x - this.g.camPos.x, z - this.g.camPos.z) < 160) this.g.fx.p(0, x - dx * 1.2 + rr(-0.8, 0.8), y + 0.3, z - dz * 1.2 + rr(-0.8, 0.8), dx * 2 + rr(-1, 1), rr(1, 3.4), dz * 2 + rr(-1, 1), rr(0.5, 1.1), 0.25, rr(0.7, 1.5), 0.95, 0.97, 1, 0.6, { grav: 4, drag: 1.6 }); }); this.balls.instanceMatrix.needsUpdate = true; }

  // ---------------------------------------------------------------- looks
  /** Slope, lean and flips for the body of anybody on skis: worked out here from what everybody sees. */
  lean(a, s) {
    const g = this.g, t = g.time; let r = this.rec.get(a); if (!r) this.rec.set(a, (r = { t, yaw: a.yaw, tilt: 0, bank: 0, e: a.emote, t0: t, pa: 0.5, py: 0 })); const dt = clamp(t - r.t, 0.001, 0.2), sp = Math.hypot(a.v.x, a.v.z); if (a.emote !== r.e) { r.e = a.emote; r.t0 = t; } const e = a.emote, w = wrapAngle(a.yaw - r.yaw) / dt; r.yaw = a.yaw; r.t = t; if (e === 'skilift') { r.tilt = r.bank = 0; s.ground = true; return s; } const fly = e === 'skiair' || e === 'skiback' || e === 'skifront';
    let tilt = 0; if (!fly) { if (a.dist < 130) { const q = 0.75, sn = Math.sin(a.yaw) * q, cs = Math.cos(a.yaw) * q; tilt = -Math.atan((groundAt(a.p.x + sn, a.p.z + cs, a.p.y + 0.4, 0.7).h - groundAt(a.p.x - sn, a.p.z - cs, a.p.y + 0.4, 0.7).h) / (2 * q)); } } else tilt = clamp(-Math.atan2(a.v.y, Math.max(4, sp)) * 0.7, -0.6, 0.6); r.tilt = damp(r.tilt, clamp(tilt, -0.9, 0.9), fly ? 4 : 13, dt); r.bank = damp(r.bank, fly ? 0 : clamp(-w * sp / 13, -0.78, 0.78), 6, dt); s.tilt = r.tilt; s.bank = r.bank; s.ground = true; s.vf = 0; s.vs = 0; if (!fly) s.y += 0.05;
    if (e === 'skiback' || e === 'skifront') { const k = clamp((t - r.t0) / FLIP, 0, 1), f = (e === 'skiback' ? -1 : 1) * TAU * k * k * (3 - 2 * k), h = 0.95; s.tilt += f; s.y += h * (1 - Math.cos(f)); s.x -= Math.sin(a.yaw) * h * Math.sin(f); s.z -= Math.cos(a.yaw) * h * Math.sin(f); } if (a.aim) s.twist = clamp(angleDiff(a.yaw, a.aimYaw), -2, 2); return s;
  }
  draw(dt) {
    const g = this.g, c = g.camPos, far = Math.hypot(c.x + 1130, c.z + 3020); if (!this.skis) { if (far > 1900 && !g.player?.sk) return; this.build(); } const lift = far < 1700; this.chairs.visible = this.rope.visible = lift; this.chairs.castShadow = far < 850; this.balls.visible = this.near;
    if (lift) { let j = 0; for (const L of LIFTS) for (let i = 0; i < L.chairs; i++) { chairAt(chairU(i, g.time, L), Q, L); E.set(0, Math.atan2(Q[3], Q[4]), 0); m1.compose(P.set(Q[0], Q[1], Q[2]), qq.setFromEuler(E), ONE); this.chairs.setMatrixAt(j++, m1); } this.chairs.instanceMatrix.needsUpdate = true; } if (this.near) this.rollers(); let n = 0, loud = null, ld = 34; const S = this.skis, L = this.poles;
    for (const a of g.actors.values()) {
      const e = a.emote; if (!e || !e.startsWith('ski') || a.dead || a.human.rag || !a.human.mesh.visible || n > 94) continue; const H = a.human, m = H.mesh.matrix, r = this.rec.get(a), turn = e === 'skibrake' ? 0.95 : 0; if (r) { r.py = damp(r.py, turn, 11, dt); const pa = { skituck: 1.32, skiair: 0.75, skiback: 1.1, skifront: 1.1, skilift: 0.35, skibrake: 0.75, skipush: 0.35 + Math.sin(H.t * 5.6 - 1.2) * 0.45 }[e] ?? 0.62; r.pa = damp(r.pa, pa, 11, dt); } const py = r?.py || 0, pa = r?.pa ?? 0.6; COL.set(a.look.skis || a.look.cols?.acc || '#e63946');
      for (const [i, foot, hand] of [[0, LT + 2, LH], [1, RT + 2, RH]]) { const F = H.P[foot], h = H.P[hand], s = i ? -1 : 1; E.set(e === 'skilift' ? 0.12 : 0, py, 0); m2.compose(P.set(F[0], F[1] - 0.105, F[2] + 0.03), qq.setFromEuler(E), ONE); m1.multiplyMatrices(m, m2); S.setMatrixAt(n, m1); S.setColorAt(n, COL); if (a.aim && a.gun) m1.makeScale(0, 0, 0); else { E.set(pa, py * 0.4, s * (e === 'skilift' ? 0.02 : 0.1)); m2.compose(P.set(h[0], h[1] - 0.07, h[2] + 0.03), qq.setFromEuler(E), ONE); m1.multiplyMatrices(m, m2); } L.setMatrixAt(n, m1); n++; }
      if (e !== 'skilift' && a.dist < 60) this.trail(a, dt); if (!a.isMe && e !== 'skilift' && a.dist < ld) { ld = a.dist; loud = a; }
    } S.count = L.count = n; if (n) { S.instanceMatrix.needsUpdate = L.instanceMatrix.needsUpdate = true; S.instanceColor.needsUpdate = true; } this.sound(loud, ld);
  }
  /** Two lines in the snow, and what the edges throw up. */
  trail(a, dt) {
    const g = this.g, fx = g.fx, e = a.emote, sp = Math.hypot(a.v.x, a.v.z), k = this.rec.get(a), sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), y = a.p.y + 0.02, up = e === 'skiair' || e === 'skiback' || e === 'skifront' || (a.sk && !a.sk.npc && !a.ground), slip = e === 'skibrake' ? sp * 0.5 : a.sk && !a.sk.npc ? a.sk.slip : Math.abs(k?.bank || 0) * sp * 0.4; let M0 = this.marks.get(a); if (up || sp < 0.4 || a.sk?.snow === false) { this.marks.delete(a); return; } if (!M0) this.marks.set(a, (M0 = [a.p.x, y, a.p.z])); const dx = a.p.x - M0[0], dz = a.p.z - M0[2], l = Math.hypot(dx, dz); if (l > 1.1) { if (l < 5 && a.dist < 45) { const ox = -dz / l * 0.11, oz = dx / l * 0.11, w = e === 'skibrake' ? 0.7 : 0.09; for (const s of e === 'skibrake' ? [0] : [-1, 1]) fx.mark(0, M0[0] + ox * s, M0[1], M0[2] + oz * s, a.p.x + ox * s, y, a.p.z + oz * s, w, 0.5, 0.58, 0.72, 0.42); } this.marks.set(a, [a.p.x, y, a.p.z]); }
    const n = clamp((slip - 1) * 7 + sp * 0.35, 0, 70) * dt * (a.isMe ? 1 : 0.5); for (let i = 0; i < Math.floor(n) + (R() < n % 1 ? 1 : 0); i++) { const s = (k?.bank || 0) > 0 ? 1 : -1, q = clamp(slip / 9, 0.15, 1.3), b = rr(-0.7, 0.3); fx.p(0, a.p.x + sn * b, y + 0.03, a.p.z + cs * b, a.v.x * 0.45 + cs * s * q * rr(0.5, 4) + rr(-0.5, 0.5), rr(0.3, 1) + q * rr(0.6, 2.6), a.v.z * 0.45 - sn * s * q * rr(0.5, 4) + rr(-0.5, 0.5), rr(0.35, 0.8), 0.08, rr(0.22, 0.5) + q * 0.4, 0.95, 0.97, 1, 0.45, { grav: 6, drag: 1.8 }); }
  }
  sound(o, d) { const A = this.g.audio, L = A?.lp; if (!L?.snow) return; const p = this.g.player, k = p?.sk, on = k && !k.lift && p.ground && !p.dead, sp = p ? Math.hypot(p.v.x, p.v.z) : 0; L.snow.set(on ? clamp(sp / 22, 0, 1) * 0.16 + clamp(k.slip / 9, 0, 1) * 0.42 : 0, 0.75 + clamp(sp / 40, 0, 0.6) + clamp((k?.slip || 0) / 24, 0, 0.3), 0, 0, 0.05); const v = o ? Math.hypot(o.v.x, o.v.z) : 0; L.snow2.set(o ? clamp(v / 16, 0, 1) * (1 - d / 34) ** 2 * 0.3 : 0, 0.85, 0, 0, 0.1); const near = this.near && Math.min(...LIFTS.flatMap((L) => [[L.x0, L.z0], [L.x1, L.z1]]).map(([x, z]) => Math.hypot(this.g.camPos.x - x, this.g.camPos.z - z))); L.motor.set(near !== false && near < 60 ? (1 - near / 60) ** 2 * 0.22 : 0, 0.7, 0, 0, 0.2); }
}
void fmtMoney;
