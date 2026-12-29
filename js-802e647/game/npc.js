// Shared brains: steering a real car, fighting on foot, running away.
import * as THREE from 'three';
import { clamp, damp, angleDiff, lerp, TAU } from '../core/util.js';
import { raycast, groundAt } from '../world/collide.js';
import { useWeapon } from '../combat/combat.js';
import { GUN } from '../data/guns.js';
import { basis, FWD, LEFT, UP } from './phys.js';

const V3 = THREE.Vector3, A = new V3(), B = new V3(), T = new V3(), R = Math.random;
/** Steers a physics vehicle towards a point at a wanted speed. Returns the angle to it. */
export function steerTo(v, tx, tz, want, dt, o = {}) {
  const C = v.ctl, m = v.brain || (v.brain = { stuck: 0, rev: 0, av: 0, avT: 0 }); basis(v.q); const l = Math.hypot(FWD[0], FWD[2]) || 1, fx = FWD[0] / l, fz = FWD[2] / l, dx = tx - v.p.x, dz = tz - v.p.z, f = dx * fx + dz * fz, r = -(dx * fz - dz * fx), ang = Math.atan2(r, f), vf = v.fwd(), av = Math.abs(vf); let steer = clamp(ang * (2.4 - clamp(av / 40, 0, 1) * 0.9), -1, 1), slow = clamp(1.12 - Math.abs(ang) * 0.95, 0.2, 1); if (av < 9 && Math.abs(ang) > 1.2) slow = 0.32;
  // feelers: swing to the clearer side when something solid is ahead
  m.avT -= dt; if (m.avT <= 0) { m.avT = 0.12; m.av = 0; m.blk = 1; const y = v.p.y + 0.15, d = 7 + av * 0.85, W = v.body.W / 2; const ray = (a) => { const c = Math.cos(a), s = Math.sin(a), X = fx * c - fz * s, Z = fz * c + fx * s, h = raycast(v.p.x + fx * v.body.L * 0.35, y, v.p.z + fz * v.body.L * 0.35, X, 0, Z, d, true); return h && Math.abs(h.ny) < 0.6 ? h.t / d : 1; }; const c = Math.min(ray(0.04), ray(-0.04)); let dodge = c; if (o.cars) for (const q of v.g.vehicles.values()) { if (q === v || q === o.skip) continue; const X = q.p.x - v.p.x, Z = q.p.z - v.p.z, F = X * fx + Z * fz, S = -(X * fz - Z * fx); if (F > 0 && F < d + 3 && Math.abs(S) < W + q.body.W / 2 + 0.5 && Math.abs(q.p.y - v.p.y) < 3) { const rel = av - (q.v.x * fx + q.v.z * fz); if (rel > 1) { dodge = Math.min(dodge, F / (d + 3)); m.side = S > 0 ? -1 : 1; } } } if (dodge < 0.98) { const L2 = ray(-0.42), R2 = ray(0.42); const side = L2 === R2 ? m.side || (ang > 0 ? 1 : -1) : R2 > L2 ? 1 : -1; m.av = side * (1.15 - dodge); m.blk = lerp(0.35, 1, dodge); } }
  steer = clamp(steer * (1 - Math.min(1, Math.abs(m.av)) * 0.8) + m.av, -1, 1); let thr = clamp((want * slow * m.blk - vf) * 0.4, -1, 1); if (thr < 0 && vf < 1.4) thr = 0;
  if (av < 1 && want > 2 && thr > 0.2 && m.rev <= 0) m.stuck += dt; else m.stuck = Math.max(0, m.stuck - dt * 2); if (m.stuck > 1.3) { m.rev = 1.1 + R() * 0.8; m.stuck = 0; m.rs = R() < 0.75 ? -Math.sign(ang || 1) : Math.sign(ang || 1); m.fails = (m.fails || 0) + 1; } if (m.rev > 0) { m.rev -= dt; thr = -1; steer = m.rs; } if (av > 6) m.fails = 0;
  C.thr = thr; C.steer = damp(C.steer, steer, 11, dt); C.hand = o.hand && Math.abs(ang) > 0.9 && av > 11 ? 1 : 0; C.brk = 0; C.boost = o.boost && Math.abs(ang) < 0.2 ? 1 : 0; if (UP[1] < 0.3 && av < 2) { m.flip = (m.flip || 0) + dt; if (m.flip > 2) C.steer = Math.sign(LEFT[1]) || 1; } else m.flip = 0; return ang;
}
/** Hover and turn towards a point, for police and mission helicopters. */
export function hoverTo(v, x, y, z, faceX, faceZ, dt, low = 16) { const C = v.ctl; basis(v.q); const l = Math.hypot(FWD[0], FWD[2]) || 1, fx = FWD[0] / l, fz = FWD[2] / l, dx = x - v.p.x, dz = z - v.p.z, wx = clamp(dx * 0.5, -26, 26) - v.v.x, wz = clamp(dz * 0.5, -26, 26) - v.v.z, f = wx * fx + wz * fz, r = -(wx * fz - wz * fx); C.pitch = damp(C.pitch, clamp(f * 0.075, -0.8, 0.8), 3, dt); C.roll = damp(C.roll, clamp(r * 0.06, -0.7, 0.7), 3, dt); const a = angleDiff(v.yaw, Math.atan2(faceX - v.p.x, faceZ - v.p.z)); C.yaw = clamp(-a * 1.4, -1, 1); const gy = groundAt(v.p.x + v.v.x, v.p.z + v.v.z, 1e9).h + low; C.up = clamp((Math.max(y, gy) - v.p.y) * 0.25, -1, 1); }

/** Can a see b? Cached briefly on the watcher. */
export function sees(g, a, b, max = 90) { const m = a.ai; if ((m.eyeT ?? 0) > g.time && m.eyeOf === b) return m.eye; m.eyeT = g.time + 0.25 + R() * 0.15; m.eyeOf = b; a.head(A); if (b.veh) { A.y += 0; B.copy(b.veh.p); B.y += 0.5; } else b.chest(B); B.sub(A); const d = B.length(); if (d > max) return (m.eye = false); B.divideScalar(d); const h = raycast(A.x, A.y, A.z, B.x, B.y, B.z, d - 0.9, true); return (m.eye = !h); }
/** Set by the buildings: finds the way through doors and round counters. */
export const NAV = { via: null };
/** Walks to a point, through doors where needed. Returns the distance that is left. */
export function walkTo(a, x, z, sp, dt) { const q = NAV.via?.(a, x, z); if (!q) return straight(a, x, z, sp, dt); straight(a, q[0], q[1], sp, dt); return Math.hypot(x - a.p.x, z - a.p.z); }
/** Walks straight at a point; slides along things and hops low walls. */
function straight(a, x, z, sp, dt) { const dx = x - a.p.x, dz = z - a.p.z, l = Math.hypot(dx, dz); if (l < 0.25) { a.wx = a.wz = 0; return l; } let ux = dx / l, uz = dz / l; const m = a.ai; if (m.sdT > 0) { m.sdT -= dt; const s = m.sdD; const q = ux; ux = ux * 0.35 - uz * s; uz = uz * 0.35 + q * s; const n = Math.hypot(ux, uz); ux /= n; uz /= n; } a.wx = ux * sp; a.wz = uz * sp; a.face(Math.atan2(ux, uz), 9, dt); const real = Math.hypot(a.v.x, a.v.z); if (a.ground && real < sp * 0.35) { m.stk = (m.stk || 0) + dt; if (m.stk > 0.45) { m.stk = 0; m.bump = (m.bump || 0) + 1; if (m.bump % 2 && sp > 3 && a.jump(6)) return l; m.sdT = 0.7 + R() * 0.9; m.sdD = R() < 0.5 ? 1 : -1; } } else { m.stk = Math.max(0, (m.stk || 0) - dt); if (real > sp * 0.8 && !(m.sdT > 0)) m.bump = 0; } return l; }

/** Armed person against a target. o: {range, acc, speed, hold} */
export function fight(g, a, t, dt, o = {}) {
  if (a.out && !a.out.free) return; const m = a.ai, G = a.D; a.emote = null; const dx = t.p.x - a.p.x, dz = t.p.z - a.p.z, d = Math.hypot(dx, dz) || 0.01, see = sees(g, a, t, 110), sp = o.speed || 4.6, range = o.range || (G ? clamp(G.range * 0.4, 7, 42) : 1.3); if (see) { m.lastX = t.p.x; m.lastZ = t.p.z; m.lastT = g.time; }
  if (!G || G.cls === 'melee') { a.aim = false; if (d > 1.35) walkTo(a, t.p.x, t.p.z, sp * 1.15, dt); else { a.wx = a.wz = 0; a.face(Math.atan2(dx, dz), 10, dt); } if (d < 1.9 && !t.veh) { m.sw = (m.sw ?? 0.3) - dt; if (m.sw <= 0) { m.sw = 0.75 + R() * 0.7; useWeapon(g, a, true, true, t.p, dt); } } return; }
  if (!see || d > range * 1.25) { a.aim = false; a.crouch = false; const far = !see && m.lastT && g.time - m.lastT > 0.5; const l = walkTo(a, far ? m.lastX : t.p.x, far ? m.lastZ : t.p.z, sp, dt); if (far && l < 1.5) m.lastT = 0; m.warm = Math.max(0, (m.warm || 0) - dt); return; }
  a.aim = true; m.warm = (m.warm || 0) + dt; t.chest(T); if (t.veh) T.y += 0.35; const chest = a.chest(A); a.face(Math.atan2(T.x - a.p.x, T.z - a.p.z), 7, dt); a.pitch = damp(a.pitch, Math.atan2(T.y - chest.y - 0.15, d), 10, dt);
  m.st = (m.st ?? 0) - dt; if (m.st <= 0 || m.mv === undefined) { m.st = 1.1 + R() * 2.2; const k = R(); m.mv = o.hold ? 0 : k < 0.36 ? 1 : k < 0.72 ? -1 : 0; m.in = d < range * 0.35 ? -1 : d > range * 0.8 ? 1 : R() < 0.3 ? 1 : 0; a.crouch = !m.mv && !m.in && R() < 0.5; } const ux = dx / d, uz = dz / d, s = 2.3; a.wx = (-uz * m.mv + ux * m.in) * s; a.wz = (ux * m.mv + uz * m.in) * s;
  // bursts, with aim that settles the longer they have a clear view
  m.bT = (m.bT ?? 0.5 + R() * 0.5) - dt; const facing = Math.abs(angleDiff(a.yaw, Math.atan2(dx, dz))) < 0.3; let held = false; if (m.bT <= 0 && facing && (m.warm > (o.react ?? 0.55))) { held = true; m.bN = (m.bN ?? Math.ceil((G.auto ? 0.45 + R() * 0.6 : 0.2 + R() * 0.5) / Math.max(0.05, 60 / G.rpm))); if (m.bN <= 0) { m.bT = (G.auto ? 0.55 : 0.4) + R() * 0.9 + (G.rpm < 90 ? 0.9 : 0); m.bN = undefined; held = false; } } if (held) { const acc = clamp((o.acc ?? 0.45) + Math.min(0.25, m.warm * 0.04), 0, 0.95), er = (1 - acc) * (0.35 + d * 0.055) * (1 + clamp(Math.hypot(t.v.x, t.v.z) / 9, 0, 1.4)) * (t.crouch ? 1.15 : 1), q = R() * TAU, e = Math.sqrt(R()) * er; T.x += Math.cos(q) * e * -uz; T.z += Math.cos(q) * e * ux; T.y += Math.sin(q) * e * 0.6; const press = !G.auto && a.cool <= 0; if (useWeapon(g, a, true, press || G.auto, T, dt)) m.bN--; } else if (a.mags[a.gun] <= 0) useWeapon(g, a, false, true, T, dt);
}
/** Runs from a point, keeping to open ground. */
export function flee(g, a, x, z, dt, sp = 5.6) { const m = a.ai; m.fT = (m.fT ?? 0) - dt; if (m.fT <= 0 || (a.blocked && R() < dt * 5)) { m.fT = 0.8 + R() * 1.4; const base = Math.atan2(a.p.x - x, a.p.z - z); let best = base, bs = -1; for (let i = 0; i < 5; i++) { const q = base + (i ? (R() - 0.5) * 2.2 : 0), h = raycast(a.p.x, a.p.y + 0.8, a.p.z, Math.sin(q), 0, Math.cos(q), 12, true), s = (h ? h.t : 12) - Math.abs(q - base) * 2; if (s > bs) { bs = s; best = q; } } m.fA = best; } a.emote = null; a.aim = false; a.wx = Math.sin(m.fA) * sp; a.wz = Math.cos(m.fA) * sp; a.face(m.fA, 10, dt); }
/** Arms an NPC with something sensible. */
export const ARMS = { gang: ['samovar', 'deacon-45', 'levanter-nine', 'molotka-mt-7'], cop: ['deacon-45'], heavy: ['grackle-standard-cqb'] };
export { GUN };
