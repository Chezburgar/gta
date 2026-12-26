// Anyone on foot or in a seat: movement, health, weapons in hand.
import * as THREE from 'three';
import { clamp, lerp, damp, wrapAngle, angleDiff, smooth } from '../core/util.js';
import { groundAt, pushCircle, near } from '../world/collide.js';
import { Human } from '../entities/human.js';
import { GUN } from '../data/guns.js';
import { buildGun } from '../entities/gunmesh.js';
import { machineMaterial } from '../entities/vehmat.js';
import { waterY, basis, FWD, LEFT } from './phys.js';

const V3 = THREE.Vector3, A = new V3(); const gunCache = new Map();
/** Shared model of a weapon; tint is an optional [metal, furniture] pair. */
export function gunModel(id, tint) { const k = id + (tint ? tint.join() : ''); let r = gunCache.get(k); if (r) return r; const D = GUN[id], base = gunCache.get(id), info = base ? base.info : buildGun(D.fam, D.S), mat = machineMaterial(), u = mat.userData.u; u.uP1.value.set(tint?.[0] || D.cols[0]); u.uP2.value.set(tint?.[1] || D.cols[1]); u.uFin.value.set(D.rough, D.metal ? 0.9 : 0.1, 0.55, 0); u.uLt.value[8] = 2.5; r = { id, geo: info.geo, mat, info }; gunCache.set(k, r); return r; }

export const RADIUS = 0.3;
export class Actor {
  constructor(g, look, o = {}) {
    this.g = g; this.uid = o.uid || g.newId(); this.kind = o.kind || 'ped'; this.p = new V3(o.x || 0, o.y || 0, o.z || 0); this.v = new V3(); this.yaw = o.yaw || 0; this.look = look; this.human = new Human(g.scene, look); this.maxHp = o.hp || 100; this.hp = this.maxHp; this.armor = o.armor || 0; this.dead = false; this.veh = null; this.seat = -1; this.wx = 0; this.wz = 0; this.speed = 0; this.ground = true; this.swim = false; this.crouch = false; this.aim = false; this.pitch = 0; this.aimYaw = 0; this.emote = null; this.chute = 0; this.climb = null; this.fallV = 0; this.gun = null; this.mags = {}; this.ammo = {}; this.cool = 0; this.reloadT = 0; this.bloom = 0; this.spin = 0; this.down = 0; this.owner = o.owner ?? null; this.team = o.team || null; this.mode = o.mode || 'local'; this.dist = 0; this.lookY = 0; this.height = 1.8 * (look.h || 1); this.stun = 0; this.act = 0; this.punchS = 1; this.hidden = false; this.burnT = 0;
  }
  dispose() { this.leave(true); this.human.dispose(); this.gone = true; }
  setLook(l) { this.look = l; this.human.setLook(l); this.height = 1.8 * (l.h || 1); }
  equip(id, tint) { if (id === this.gun) return; this.gun = id; this.reloadT = 0; this.spin = 0; if (id && this.mags[id] === undefined) this.mags[id] = GUN[id].mag; this.human.setGun(id ? gunModel(id, tint) : null); if (this.human.act?.k === 'reload') this.human.act = null; }
  get D() { return this.gun ? GUN[this.gun] : null; }
  chest(out = new V3()) { if (this.human.rag) return this.human.bone(2, out); return out.set(this.p.x, this.p.y + (this.crouch ? 0.85 : this.swim ? 1.3 : 1.25) * (this.look.h || 1), this.p.z); }
  head(out = new V3()) { if (this.human.rag) return this.human.bone(3, out); if (this.veh) { const s = this.veh.M.seats[this.seat] || [0, 1, 0]; return this.veh.at(s[0], s[1] + 0.78, s[2], out); } return out.set(this.p.x, this.p.y + (this.crouch ? 1.22 : 1.66) * (this.look.h || 1), this.p.z); }

  // -------------------------------------------------------------- movement
  step(dt) {
    if (this.veh) { const v = this.veh; this.p.copy(v.p); this.p.y -= v.body.cg; this.v.copy(v.v); this.ground = true; return; } if (this.human.rag) { this.p.copy(this.human.pos); this.p.y -= 0.15; return; }
    const p = this.p, v = this.v, t = this.g.time; if (this.climb) { const c = this.climb; c.t += dt / c.d; const k = Math.min(1, c.t); p.x = lerp(c.x0, c.x1, smooth(0.45, 1, k)); p.z = lerp(c.z0, c.z1, smooth(0.45, 1, k)); p.y = lerp(c.y0, c.y1, smooth(0, 0.7, k)); v.set(0, 0, 0); if (k >= 1) { this.climb = null; this.ground = true; } return; }
    const wl = waterY(p.x, p.z, t), rate = this.swim ? 3.2 : this.ground ? 13 : this.chute ? 1.2 : 1.7, st = this.stun > 0 ? 0 : 1; this.stun = Math.max(0, this.stun - dt); v.x = damp(v.x, this.wx * st, rate, dt); v.z = damp(v.z, this.wz * st, rate, dt);
    if (this.swim) { const k = wl - 1.42; v.y = damp(v.y, clamp((k - p.y) * 4, -2.5, 2.5) + (this.dive || 0), 6, dt); } else if (this.chute) { v.y = damp(v.y, this.chuteFast ? -9 : -4.6, 1.6, dt); } else v.y = Math.max(-62, v.y - 18.5 * dt);
    const ox = p.x, oz = p.z; let x = ox + v.x * dt, z = oz + v.z * dt; const h = this.height * (this.crouch ? 0.68 : 1), c = pushCircle(x, z, RADIUS, p.y, p.y + h, this.ground ? 0.48 : 0.2); x = c.x; z = c.z; if (c.hit && dt > 0) { const nx = (x - ox) / dt, nz = (z - oz) / dt; if (Math.hypot(nx, nz) < Math.hypot(v.x, v.z)) { v.x = nx; v.z = nz; } this.blocked = c.hit; } else this.blocked = null;
    // cars and other people are solid too
    for (const q of this.g.vehNear(x, z, 9)) { const B = q.body, lo = q.p.y - B.cg; if (p.y > lo + B.H * 0.9 || p.y + h < lo + 0.2 || (q.type === 'boat' && p.y > lo + 0.2)) continue; basis(q.q); const l = Math.hypot(FWD[0], FWD[2]) || 1, fx = FWD[0] / l, fz = FWD[2] / l, dx = x - q.p.x, dz = z - q.p.z, a = dx * fx + dz * fz + B.cz, b = dx * fz - dz * fx, ha = B.L / 2, hb = B.W / 2, ca = clamp(a, -ha, ha), cb = clamp(b, -hb, hb); let na = a - ca, nb = b - cb; const d2 = na * na + nb * nb; if (d2 >= RADIUS * RADIUS) continue; let pen; if (d2 > 1e-8) { const d = Math.sqrt(d2); na /= d; nb /= d; pen = RADIUS - d; } else { na = 0; nb = b < 0 ? -1 : 1; pen = hb - Math.abs(b) + RADIUS; } const wx = fx * na + fz * nb, wz = fz * na - fx * nb; x += wx * pen; z += wz * pen; const rx = -wx, rz = -wz, vn = (q.v.x - v.x) * wx + (q.v.z - v.z) * wz; void rx; void rz; if (vn > 3.6 && !this.g.sameSide?.(this, q)) { this.hitByVehicle(q, vn); return; } }
    const g = groundAt(x, z, p.y, this.ground ? 0.52 : 0.3); let gy = g.h; if (g.kind === 'land' && gy - p.y > 0.06 && gy - p.y > Math.hypot(x - ox, z - oz) * 1.35 + 0.02 && this.ground) { x = ox; z = oz; gy = groundAt(x, z, p.y, 0.52).h; v.x *= 0.2; v.z *= 0.2; } this.surf = g.kind; p.x = x; p.z = z; p.y += v.y * dt;
    const depth = wl - gy; if (depth > 1.3 && p.y < wl - 1.0) { if (!this.swim) { if (v.y < -6) { this.g.fx.splash(p.x, wl, p.z, 1.6); this.g.sfx?.('splash', p); } this.swim = true; this.chute = 0; this.ground = false; this.fallV = 0; } if (p.y < gy) p.y = gy; return; } this.swim = false;
    if (p.y <= gy + (this.ground && v.y <= 0 ? 0.36 : 0.001)) { if (!this.ground) { const f = -v.y; if (f > 14.5 && depth < 0.8) this.fall(f); else if (f > 5) this.landed?.(f); this.chute = 0; } p.y = gy; v.y = Math.max(0, v.y); this.ground = true; this.air = 0; } else { this.ground = false; this.air = (this.air || 0) + dt; this.fallV = v.y; } this.alt = p.y - gy; if (this.v.y < -50 && this.p.y < -80) this.p.y = gy;
  }
  jump(k = 6.6) { if (this.swim || !this.ground || this.climb) return false; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), top = groundAt(this.p.x + fx * 0.75, this.p.z + fz * 0.75, this.p.y + 2.35, 0), dy = top.h - this.p.y; if (dy > 0.55 && dy <= 2.35 && top.kind !== 'land') { const X = this.p.x + fx * 0.8, Z = this.p.z + fz * 0.8, c = pushCircle(X, Z, 0.26, top.h + 0.1, top.h + 1.7, 0.2); if (Math.hypot(c.x - X, c.z - Z) < 0.5) { this.climb = { x0: this.p.x, y0: this.p.y, z0: this.p.z, x1: c.x, y1: top.h, z1: c.z, t: 0, d: 0.32 + dy * 0.19 }; this.human.play('climb', this.climb.d); return true; } } this.v.y = k; this.ground = false; this.p.y += 0.05; return true; }
  fall(f) { const d = Math.pow(f - 13.5, 1.45) * 5; this.hurt(d, null, 'fall'); if (!this.dead && f > 17) this.knock([this.v.x, -2, this.v.z]); }
  /** Knocked off their feet, gets up again later. */
  knock(vel, hit, t = 1.6) { if (this.veh || this.god) return; if (this.mode === 'remote' && !this.dead) { this.g.net?.knock(this, vel, hit, t); return; } if (!this.human.rag) this.human.ragdoll(vel, hit, (x, z, y) => groundAt(x, z, y + 0.4, 0.3).h); else if (hit) this.human.ragPush(hit.x, hit.y, hit.z, hit.ix * 9, hit.iy * 9, hit.iz * 9); this.down = Math.max(this.down, t); this.human.rag.water = waterY(this.p.x, this.p.z, this.g.time); this.climb = null; this.chute = 0; }
  rise() { this.down = 0; const r = this.human; if (!r.rag) return; this.p.set(r.pos.x, groundAt(r.pos.x, r.pos.z, r.pos.y + 0.5, 0.5).h, r.pos.z); this.v.set(0, 0, 0); r.endRag(); const id = this.gun; if (id) { this.gun = null; this.equip(id); } }
  hitByVehicle(q, vn) { const dv = this.g.fx; void dv; const s = q.v, k = clamp(vn, 4, 40); const by = q.driver || null; this.knock([s.x * 0.95, 1.5 + k * 0.17, s.z * 0.95], { x: this.p.x, y: this.p.y + 0.6, z: this.p.z, ix: s.x * 0.3, iy: k * 0.12, iz: s.z * 0.3 }, 2.2); this.g.sfx?.('thump', this.p, clamp(k / 20, 0.3, 1)); if (q.mode !== 'remote' && q.mode !== 'lane') { const m = 70 / (q.body.m + 70); q.v.multiplyScalar(1 - m * 1.5); } this.hurt(k > 5 ? Math.pow(k - 4, 1.35) * 2.6 : 2, by, 'car', q); }

  // -------------------------------------------------------------- health
  hurt(n, by, kind, src) {
    if (this.dead || n <= 0 || this.god) return; if (this.mode === 'remote') { this.g.net?.hitActor(this, n, by, kind); return; } if (this.armor > 0 && kind !== 'fall' && kind !== 'drown' && kind !== 'fire') { const a = Math.min(this.armor, n * 0.75); this.armor -= a; n -= a; } this.hp -= n; this.lastBy = by || this.lastBy; this.hurtT = this.g.time; this.onHurt?.(n, by, kind, src); if (this.hp <= 0) this.die(by, kind); }
  die(by, kind) { if (this.dead) return; this.dead = true; this.hp = 0; this.aim = false; this.deadT = 0; const v = this.veh; if (v) { if (v.M.open) { this.leave(true); this.knock([v.v.x * 0.7, 2.5, v.v.z * 0.7]); } } else if (!this.human.rag) { const h = this.lastHit; this.knock([this.v.x, this.v.y * 0.5, this.v.z], h && this.g.time - h.t < 0.2 ? h : null, 1e9); } this.down = 1e9; this.onDie?.(by, kind); this.g.onDeath?.(this, by, kind); }

  // -------------------------------------------------------------- vehicles
  enter(v, seat = 0) { if (v.seats[seat]) return false; this.leave(true); this.veh = v; this.seat = seat; v.seats[seat] = this; this.emote = null; this.chute = 0; this.climb = null; this.crouch = false; if (seat === 0) { v.engine = true; if (v.mode === 'lane') v.wake(); v.sleep = 0; v.fell = false; if (v.type === 'plane') v.ctl.throttle = v.throttle; } this.reloadT = 0; this.swim = false; return true; }
  leave(quiet) { const v = this.veh; if (!v) return; const s = this.seat; v.seats[s] = null; this.veh = null; this.seat = -1; if (s === 0) { Object.assign(v.ctl, { thr: 0, steer: 0, hand: 0, boost: 0, brk: 0, pitch: 0, roll: 0, yaw: 0, up: 0, lift: 0, airPitch: 0 }); if (v.type === 'plane' && v.on) v.ctl.throttle = 0; } if (quiet) return; const d = v.door(s, A); const side = Math.sign((d.x - v.p.x) * 1) || 1; void side; let y = Math.max(groundAt(d.x, d.z, v.p.y + 0.6, 0.4).h, -20); const wl = waterY(d.x, d.z, this.g.time); if (v.type === 'boat' && y < wl - 1.2) y = wl - 1.2; if (v.p.y - y > 5) y = v.p.y - 0.4; const c = pushCircle(d.x, d.z, RADIUS, y + 0.1, y + 1.7, 0.4); this.p.set(c.x, y, c.z); this.v.copy(v.v).multiplyScalar(0.9); this.ground = v.p.y - y < 3; this.yaw = v.yaw; this.human.visible = true; if (v.v.length() > 9 && this.ground) this.knock([v.v.x * 0.9, 1.5, v.v.z * 0.9], null, 1.3); }

  /** Feeds the body model for this frame. */
  sync(dt) {
    const H = this.human, cp = this.g.camPos, d = cp ? Math.hypot(this.p.x - cp.x, this.p.y - cp.y, this.p.z - cp.z) : 0; this.dist = d; if (this.dead) this.deadT += dt; else if (this.down > 0) { this.down -= dt; if (this.down <= 0) this.rise(); } if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload?.(); } this.cool = Math.max(0, this.cool - dt); this.bloom = damp(this.bloom, 0, 5, dt);
    const v = this.veh, show = d < this.g.actorDraw && !this.hidden && !(v && !v.M.open && !(this.aim && this.gun)); if (H.mesh.visible !== show) H.visible = show; if (!show) { H.pos.copy(this.p); return; } H.setLod(d > this.g.actorLod); if (d > 90 && !v && (this.g.frame + (this.uid.length % 2)) % 2) { H.skipped = (H.skipped || 0) + dt; return; } dt += H.skipped || 0; H.skipped = 0;
    if (v) { const s = v.seatPose(this.seat); s.x = this.p.x; s.y = this.p.y; s.z = this.p.z; s.yaw = v.yaw; s.lean = v.type === 'bike' ? v.leanV * 0.4 : 0; if (this.aim && this.gun) { s.aim = true; s.pitch = this.pitch; const rel = wrapAngle(this.aimYaw - v.yaw); s.look = rel; s.twist = rel; } H.update(dt, s); if (!v.M.open) H.mesh.visible = false; return; }
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), vf = this.v.x * sn + this.v.z * cs, vs = -this.v.x * cs + this.v.z * sn; H.update(dt, { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.yaw, vf, vs, vy: this.v.y, ground: this.ground || !!this.climb, crouch: this.crouch, swim: this.swim, aim: this.aim, pitch: this.pitch, look: this.lookY, chute: this.chute > 0, emote: this.emote });
  }
  /** Turns towards a heading at a limited rate. */
  face(yaw, rate, dt) { this.yaw = wrapAngle(this.yaw + clamp(angleDiff(this.yaw, yaw), -rate * dt, rate * dt)); }
}
void near; void LEFT;
