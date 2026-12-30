// Weapons bolted to vehicles.
import * as THREE from 'three';
import { clamp, wrapAngle, damp } from '../core/util.js';
import { castShot, onBullet, launch } from './combat.js';
import { basis, FWD } from '../game/phys.js';

const V3 = THREE.Vector3, A = new V3(), B = new V3(), M1 = new THREE.Matrix4();
/** aimed guns follow the crosshair, the others fire along the nose. */
export const VARMS = {
  cannon: { id: 'v:cannon', name: 'Main gun', cls: 'cannon', rpm: 24, dmg: 260, range: 700, spread: 0.1, shell: 150, aimed: true, turret: true, kick: 2, S: 'cannon' },
  coax: { id: 'v:coax', name: 'Coaxial MG', cls: 'lmg', rpm: 720, dmg: 24, range: 240, spread: 0.6, aimed: true, turret: true, kick: 0.2 },
  auto: { id: 'v:auto', name: 'Autocannon', cls: 'lmg', rpm: 330, dmg: 58, range: 320, spread: 0.35, aimed: true, turret: true, kick: 0.5 },
  mg: { id: 'v:mg', name: 'Wing guns', cls: 'lmg', rpm: 900, dmg: 26, range: 420, spread: 0.45, twin: 2.1, kick: 0.2 },
  jet: { id: 'v:jet', name: 'Rotary cannon', cls: 'mini', rpm: 1500, dmg: 38, range: 640, spread: 0.3, kick: 0.2 },
  chin: { id: 'v:chin', name: 'Chin gun', cls: 'mini', rpm: 640, dmg: 44, range: 420, spread: 0.45, aimed: true, kick: 0.2 },
  rockets: { id: 'v:rockets', name: 'Rockets', cls: 'launcher', rpm: 150, dmg: 95, range: 600, spread: 0.5, fx: 'rocket', aimed: true, kick: 0.8 },
  homing: { id: 'v:homing', name: 'Homing missiles', cls: 'launcher', rpm: 40, dmg: 150, range: 900, spread: 0.2, fx: 'homing', kick: 0.6 },
};
const SETS = { mg: ['mg'], jet: ['jet', 'homing'], rockets: ['rockets'], gunship: ['chin', 'rockets'] };
export const armsOf = (v) => v.arms || (v.arms = (v.type === 'tank' ? ['cannon', 'coax'] : v.D.turret ? ['auto'] : SETS[v.D.guns] || []).map((k) => VARMS[k]));
/** Turns turrets towards a world point. */
export function aimTurret(v, target, dt) { const p = v.parts.find((q) => q.kind === 'turret'); if (!p || !target) return; M1.copy(v.mtx).invert(); A.copy(target).applyMatrix4(M1); const y = Math.atan2(A.x - p.at[0], A.z - p.at[2]), d = wrapAngle(y - v.turY), r = (v.type === 'tank' ? 1.5 : 2.6) * dt; v.turY = wrapAngle(v.turY + clamp(d, -r, r)); v.turP = damp(v.turP, Math.atan2(A.y - p.at[1] - 0.3, Math.hypot(A.x, A.z)), 8, dt); v.turOff = Math.abs(d); }
export function mountPoint(v, W, side, out) { const m = v.M.muzzle || [0, 0.9, v.body.L / 2]; if (W.turret) { const p = v.parts.find((q) => q.kind === 'turret'); if (p) { const s = Math.sin(v.turY), c = Math.cos(v.turY); return v.at(p.at[0] + m[0] * c + m[2] * s, p.at[1] + m[1] + Math.sin(v.turP) * m[2] * 0.6, p.at[2] + m[2] * c - m[0] * s, out); } } if (W.fx && v.M.rails?.length) { const r = v.M.rails[side % v.M.rails.length]; return v.at(r[0], r[1] - 0.1, r[2] + 0.8, out); } if (W.fx) return v.at(side % 2 ? 1.4 : -1.4, 0.9, 1.4, out); if (W.twin) return v.at(side % 2 ? W.twin : -W.twin, m[1], m[2] * 0.5, out); return v.at(m[0], m[1], m[2], out); }
/** One frame of trigger for the selected mount. */
export function useArms(g, a, held, target, dt) {
  const v = a.veh, set = armsOf(v); if (!set.length) return null; const W = set[(v.arm || 0) % set.length]; v.armT = Math.max(0, (v.armT || 0) - dt); if (!held || v.armT > 0 || v.dead) return W; v.armT = 60 / W.rpm; const side = (v.armN = (v.armN || 0) + 1), mz = mountPoint(v, W, side, new V3()); basis(v.q); const dir = new V3(); if (W.aimed) dir.copy(target).sub(mz).normalize(); else dir.set(FWD[0], FWD[1], FWD[2]); if (W.turret && v.turOff > 0.25) { const y = v.yaw + v.turY; dir.set(Math.sin(y), dir.y, Math.cos(y)).normalize(); } const s = W.spread * Math.PI / 180; dir.x += (Math.random() - 0.5) * s; dir.y += (Math.random() - 0.5) * s; dir.z += (Math.random() - 0.5) * s; dir.normalize(); shoot(g, a, v, W, mz, dir); return W;
}
function shoot(g, a, v, W, mz, dir) {
  const ends = []; let mark = null; if (W.shell) { launch(g, { x: mz.x, y: mz.y, z: mz.z, vx: dir.x * W.shell, vy: dir.y * W.shell, vz: dir.z * W.shell, type: 'shell', grav: 3, by: a, dmg: W.dmg, life: 6 }); v.v.addScaledVector(dir, -0.9); g.fx.shake = Math.min(1.4, g.fx.shake + (a.isMe ? 0.7 : 0)); for (let i = 0; i < 8; i++) g.fx.p(0, mz.x, mz.y, mz.z, dir.x * 9 + (Math.random() - 0.5) * 4, dir.y * 9 + Math.random() * 2, dir.z * 9 + (Math.random() - 0.5) * 4, 1.2, 0.5, 2.6, 0.7, 0.68, 0.64, 0.5); ends.push(mz.clone().addScaledVector(dir, 40)); }
  else if (W.fx) { launch(g, { x: mz.x, y: mz.y, z: mz.z, vx: dir.x * 62 + v.v.x, vy: dir.y * 62 + v.v.y, vz: dir.z * 62 + v.v.z, type: W.fx, grav: 0, by: a, dmg: W.dmg }); ends.push(mz.clone().addScaledVector(dir, 40)); }
  else { const h = castShot(g, mz, dir, W.range * 1.6, a, v), e = h ? new V3(h.x, h.y, h.z) : mz.clone().addScaledVector(dir, 320); if (h) { mark = onBullet(g, a, W, h, dir, W.dmg); if (W.dmg > 40 && h.kind !== 'actor') g.fx.sparks(h.x, h.y, h.z, 8, h.nx, h.ny, h.nz, 1.2); } g.fx.tracer(mz, e, [3.4, 1.9, 0.7], 420, 0.06); ends.push(e); }
  g.fx.muzzle(mz, dir, W.shell ? 3.4 : 1.7, false); g.sfx?.('gun', mz, W, a); g.onShot?.(a, W, mz, ends, mark);
}
/** Replays another player's vehicle weapon. */
export function showArms(g, a, W, mz, ends) { const d = B.copy(ends[0]).sub(mz).normalize().clone(); if (W.shell || W.fx) launch(g, { x: mz.x, y: mz.y, z: mz.z, vx: d.x * (W.shell || 62), vy: d.y * (W.shell || 62), vz: d.z * (W.shell || 62), type: W.shell ? 'shell' : W.fx, grav: W.shell ? 3 : 0, by: a, dmg: 0, ghost: true, life: 6 }); else g.fx.tracer(mz, ends[0], [3.4, 1.9, 0.7], 420, 0.06); g.fx.muzzle(mz, d, W.shell ? 3.4 : 1.7, false); g.sfx?.('gun', mz, W, a); }
