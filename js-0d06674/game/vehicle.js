// A vehicle in the world: model, paint, lamps, damage and who sits in it.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, hashStr } from '../core/util.js';
import { VEH, FINISH, PAINTS } from '../data/vehicles.js';
import { modelOf, splitOf, lidOf } from '../entities/models.js';
import { machineMaterial } from '../entities/vehmat.js';
import { bodyOf, stepVehicle, basis, FWD, UP, LEFT, GRAV } from './phys.js';
import { groundAt, raycast } from '../world/collide.js';
import { byDoor, flies } from './board.js';

const V3 = THREE.Vector3, M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), E1 = new THREE.Euler(), A = new V3(), B = new V3(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
export const GEARS = { car: 6, bike: 6, tank: 4 };
/** Paint record: [hex1, hex2, finish1, finish2, rim]. */
export const stockPaint = (D, seed = 0) => { const n = D.cols.length > 2 ? 0 : 0; void n; void seed; return [D.cols[0], D.cols[1] || D.cols[0], D.finish || 'metal', D.finish || 'gloss', D.rimCol || null]; };
export const paintOf = (i) => [PAINTS[i][1], PAINTS[i][2] || 'metal'];

export class Vehicle {
  constructor(g, id, o = {}) {
    this.g = g; this.id = id; this.D = VEH[id]; this.uid = o.uid || g.newId(); this.M = modelOf(id, false, o.mods || null); this.M.refs++; this.mods = o.mods || null; this.paint = o.paint || stockPaint(this.D); this.plate = hashStr(this.uid) % 16; this.body = bodyOf(this.D, this.M); const k = this.D.kind;
    this.p = new V3(o.x || 0, (o.y ?? 0) + this.body.cg, o.z || 0); this.q = new THREE.Quaternion().setFromAxisAngle(Y, o.yaw || 0); this.v = new V3(); this.w = new V3(); this.ctl = { thr: 0, steer: 0, hand: 0, brk: 0, boost: 0, pitch: 0, roll: 0, yaw: 0, up: 0, throttle: 0, lift: 0, airPitch: 0 }; this.wh = [0, 1, 2, 3].map(() => ({ on: false, comp: 0, N: 0, slip: 0, spin: 0, kind: 'road', x: 0, y: 0, z: 0 }));
    const ws = this.M.wheels || [], fr = ws.filter((w) => w.z - this.body.cz > 0), rr = ws.filter((w) => w.z - this.body.cz <= 0); this.rF = fr[0]?.r || 0.4; this.rR = rr[0]?.r || 0.4; this.ang = ws.map(() => 0); this.off = [0, 0, 0, 0]; this.steer = 0; this.slip = 0; this.lean = 0; this.leanV = 0; this.throttle = 0; this.rotor = 0; this.prop = 0; this.propA = 0; this.rotA = 0; this.flood = 0; this.tyres = 1; this.tune = o.tune || null; this.turY = 0; this.turP = 0; this.rpm = 0; this.gear = 1; this.shiftT = 0;
    this.maxHp = this.D.phys.hp * (this.tune?.armor || 1); this.hp = o.hp ?? this.maxHp; this.dead = false; this.burn = 0; this.dents = 0; this.seats = this.M.seats.map(() => null); this.mode = o.mode || 'phys'; this.owner = o.owner ?? null; this.locked = !!o.locked; this.siren = false; this.horn = 0; this.engine = false; this.sleep = o.sleep ? 1 : 0; this.age = 0; this.lo = false; this.vis = false; this.nitro = this.tune?.nitro ? 1 : 0; this.mission = null; this.lastHit = null;
    this.mat = machineMaterial(); this.u = this.mat.userData.u; this.mesh = new THREE.Mesh(this.M.geo, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.parts = []; this.mkParts(this.M); this.setPaint(this.paint); g.scene.add(this.mesh); this.mtx = this.mesh.matrix; this.fixed = false; this.scrape = 0; this.type = k; void o; this.sync(0, true);
  }
  mkParts(M) { for (const p of this.parts) this.g.scene.remove(p.mesh); this.parts = M.parts.map((p) => { const m = new THREE.Mesh(p.geo, this.mat); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; this.g.scene.add(m); return { ...p, mesh: m }; }); }
  setPaint(p) { this.paint = p; const u = this.u; u.uPlain.value = p[5] ? 1 : 0; const f = FINISH[p[2]] || FINISH.metal, s = FINISH[p[3]] || FINISH.gloss, c = new THREE.Color(p[0]); u.uP1.value.set(p[0]); u.uP2.value.set(p[1]); u.uFin.value.set(f[0], f[1], s[0], s[1]); if (p[2] === 'rust') { u.uFin.value.set(0.9, 0.05, 0.9, 0.05); this.dirt = 0.5; } const h = {}; c.getHSL(h); c.setHSL((h.h + (p[2] === 'flip' ? 0.38 : 0.08)) % 1, Math.min(1, h.s + 0.1), Math.min(0.75, h.l + 0.25)); u.uPearl.value.set(c.r, c.g, c.b, f[2] || 0); this.rim = new THREE.Color(p[4] || this.D.rimCol || '#b9bdc2'); }
  /** Opens a door (row 0 is the front one) to an angle, 0 is shut. Slowly: at its own pace. It falls shut when nobody asks for more. */
  swing(row, side, a, slowly) {
    let w = this.sw; if (!w) { if (a <= 0.001 || !this.M.cut || this.lo || !this.vis || this.dist > 60) return; this.unlid(); const S = splitOf(this.M); S.use++; w = this.sw = { S, L: S.doors.map((d) => { const m = new THREE.Mesh(d.geo, this.mat); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; this.g.scene.add(m); return { d, m, a: 0, to: 0, max: 0, t: 0 }; }) }; this.mesh.geometry = S.body; }
    for (const o of w.L) if (o.d.row === row && o.d.side === side) { if (!o.max) { const d = o.d, P = this.at(side * (d.x - 0.1), d.y, d.z - d.len * 0.85, A), x = P.x, y = P.y, z = P.z; this.at(side * (d.x + 1), d.y, d.z - d.len * 0.85, A); const h = d.up || d.slide ? null : raycast(x, y, z, A.x - x, A.y - y, A.z - z, d.len + 0.2); o.max = h ? Math.max(0.25, Math.asin(clamp((h.t - 0.16) / d.len, 0.2, 1)) * 0.92) : 1.2; } o.to = Math.min(a, o.max); o.t = 0; if (!slowly) o.a = o.to; }
  }
  /** Opens the trunk and keeps it open for a moment. It falls shut when nobody asks for more. */
  openTrunk(hold = 0.5) {
    let w = this.tk; if (!w) { if (this.sw || !this.M.boot || this.lo || !this.vis || this.dist > 60 || this.dead) return; const S = lidOf(this.M); S.use++; const m = new THREE.Mesh(S.geo, this.mat); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; this.g.scene.add(m); w = this.tk = { S, m, a: 0, t: 0 }; this.mesh.geometry = S.body; this.g.sfx?.('drawer', this.p); } w.t = Math.max(w.t, hold);
  }
  /** How far it is open, 0 to 1. */
  get trunk() { return this.tk ? this.tk.a : 0; }
  lids(dt) { const w = this.tk, S = w.S; w.t -= dt; w.a = w.t > 0 && !this.dead ? Math.min(1, w.a + dt * 3) : w.a - dt * 2.8; if (w.a <= 0) { this.unlid(); this.g.sfx?.('door', this.p, 0.8); return; } const m = w.m.matrix.copy(this.mtx).multiply(M1.makeTranslation(0, S.y, S.z)).multiply(M2.makeRotationX(S.open * smooth(0, 1, w.a))).multiply(M1.makeTranslation(0, -S.y, -S.z)); w.m.matrixWorld.copy(m); w.m.visible = this.vis; }
  unlid() { const w = this.tk; if (!w) return; this.tk = null; w.S.use--; this.g.scene.remove(w.m); if (this.mesh.geometry === w.S.body) this.mesh.geometry = this.M.geo; }
  /** 1 for the left side of the vehicle, -1 for the right one. */
  sideOf(p) { return (p.x - this.p.x) * Math.cos(this.yaw) - (p.z - this.p.z) * Math.sin(this.yaw) >= 0 ? 1 : -1; }
  /** Where a hand takes hold of an open door: r runs from the hinge (0) to its edge (1). */
  grip(row, side, r, y, out) { for (const o of this.sw?.L || []) if (o.d.row === row && o.d.side === side) return out.set(side * (o.d.x - 0.07), y, o.d.z - o.d.len * r).applyMatrix4(o.m.matrix); return null; }
  doors(dt) { let on = 0; for (const o of this.sw.L) { const d = o.d; o.t += dt; if (o.t > 0.5) o.to = 0; if (o.a !== o.to) o.a = o.a < o.to ? Math.min(o.to, o.a + dt * 5) : Math.max(o.to, o.a - dt * 3); if (o.a > 0 || o.to > 0) on++; else o.max = 0; const m = o.m.matrix.copy(this.mtx); if (d.slide) { const k = o.a / 1.08; m.multiply(M1.makeTranslation(d.side * Math.min(0.09, k * 0.5), 0, -d.len * 0.96 * smooth(0.1, 1, k))); o.m.matrixWorld.copy(m); o.m.visible = this.vis; continue; } m.multiply(M1.makeTranslation(d.side * d.x, d.up ? d.y : 0, d.z)); if (d.up) m.multiply(M2.makeRotationY(-d.side * o.a * 0.16)).multiply(M2.makeRotationX(o.a * 0.95)); else m.multiply(M2.makeRotationY(-d.side * o.a)); m.multiply(M1.makeTranslation(-d.side * d.x, d.up ? -d.y : 0, -d.z)); o.m.matrixWorld.copy(m); o.m.visible = this.vis; } if (!on) this.shut(); }
  /** All doors shut: back to the whole body. */
  shut() { const w = this.sw; if (!w) return; this.sw = null; w.S.use--; for (const o of w.L) this.g.scene.remove(o.m); if (this.mesh.geometry === w.S.body) this.mesh.geometry = this.M.geo; }
  refit(mods, paint) { if (paint) this.setPaint(paint); this.shut(); this.unlid(); this.M.refs--; this.mods = mods; this.M = modelOf(this.id, false, mods); this.M.refs++; this.mesh.geometry = this.M.geo; this.mkParts(this.M); this.lo = false; }
  setLod(lo) { if (lo === this.lo) return; if (this.sw) this.shut(); this.unlid(); this.lo = lo; const m = lo ? modelOf(this.id, true) : this.M; this.mesh.geometry = m.geo; if (this.M.parts.length) this.mkParts(m); this.mesh.castShadow = !lo; }
  dispose() { this.shut(); this.unlid(); this.g.scene.remove(this.mesh); for (const p of this.parts) this.g.scene.remove(p.mesh); this.mat.dispose(); this.M.refs--; this.gone = true; for (const a of this.seats) if (a) a.veh = null; }

  get driver() { return this.seats[0]; }
  get yaw() { const q = this.q; return Math.atan2(2 * (q.x * q.z + q.y * q.w), 1 - 2 * (q.x * q.x + q.y * q.y)); }
  get speed() { return this.v.length(); }
  fwd() { basis(this.q); return this.v.x * FWD[0] + this.v.y * FWD[1] + this.v.z * FWD[2]; }
  setPose(x, y, z, yaw) { this.p.set(x, y + this.body.cg, z); this.q.setFromAxisAngle(Y, yaw); this.v.set(0, 0, 0); this.w.set(0, 0, 0); }
  wake() { this.sleep = 0; if (this.mode === 'lane') { this.mode = 'phys'; if (this.flight) this.g.flights.woke(this); else this.g.traffic?.onWake(this); } }
  /** Brings the matrix up to date with where the body is right now. */
  pose() { const m = this.mtx, b = this.body; m.compose(this.p, this.q, A.set(1, 1, 1)).multiply(M1.makeTranslation(0, -b.cg, -b.cz)); if (this.type === 'bike') m.multiply(M2.makeRotationZ(this.leanV)); return m; }
  /** Model space point to world. */
  at(x, y, z, out = new V3()) { return out.set(x, y, z).applyMatrix4(this.mtx); }

  step(h, t) {
    if (this.sleep > 0.8 && !this.driver) return; stepVehicle(this, h, t);
    if (!this.driver && !this.burn && this.v.lengthSq() < 0.05 && this.w.lengthSq() < 0.04 && (this.on > 2 || this.onHull > 2 || this.type === 'boat')) this.sleep += h; else if (this.type !== 'boat' || this.v.lengthSq() > 0.2) this.sleep = 0;
  }
  /** Called by physics on any knock. dv is the change of speed in m/s. */
  impact(dv, x, y, z, nx, ny, nz, kind, other) {
    if (this.g.onImpact) this.g.onImpact(this, dv, x, y, z, nx, ny, nz, kind, other); if (this.mode === 'remote') return; const free = kind === 'prop' ? 9 : 3.2; if (dv < free) return;
    const armour = this.D.phys.hp > 2000 ? 0.35 : 1; let d = Math.pow(dv - free, 1.35) * 9 * armour; if (kind === 'ground') d *= 0.5; this.damage(d, other?.driver || null, 'crash'); if (dv > 4.5) this.dent(x, y, z, Math.min(0.34, dv * 0.017));
    if (this.type === 'bike' && dv > 7.5 && (kind === 'wall' || kind === 'car' || (kind === 'ground' && UP[1] < 0.6))) this.g.throwRider?.(this, dv); if (this.driver?.onCrash) this.driver.onCrash(dv);
  }
  dent(x, y, z, k) { const D = this.u.uDent.value[this.dents++ % 6]; M1.copy(this.mtx).invert(); A.set(x, y, z).applyMatrix4(M1); D.set(clamp(A.x, -this.body.W / 2, this.body.W / 2), clamp(A.y, 0.35, this.body.H * 0.8), clamp(A.z, -this.body.L / 2, this.body.L / 2), Math.min(0.42, k)); this.g.net?.dent(this, D); }
  damage(n, by, kind) {
    if (this.dead || n <= 0) return; if (this.mode === 'remote') { this.g.net?.hitVehicle(this, n, by, kind); return; } if (this.god || (this.mates && by?.team === this.mates)) return; this.hp -= n; if (by) this.lastHit = by; if (kind === 'bullet' && this.mode === 'lane') this.g.traffic?.scare(this); if (this.flight && this.hp < this.maxHp * 0.6) this.wake(); if (this.hp <= 0 && !this.burn) { this.burn = 0.01; if (kind === 'blast' || this.type === 'heli' || this.type === 'plane') this.burn = 4.5; } if (this.hp < -this.maxHp * 0.35) this.explode(by);
  }
  repair() { this.hp = this.maxHp; this.burn = 0; this.dead = false; this.flood = 0; this.tyres = 1; this.dents = 0; for (const d of this.u.uDent.value) d.set(0, 0, 0, 0); this.u.uBurn.value = 0; this.dirt = 0; }
  explode(by) { if (this.dead) return; this.dead = true; this.hp = 0; this.burn = 0; this.engine = false; this.siren = false; this.u.uBurn.value = 1; this.wake(); this.v.y += 5.5 + Math.random() * 2; this.w.x += (Math.random() - 0.5) * 3.4; this.w.z += (Math.random() - 0.5) * 3.4; this.deadT = 0; this.g.onExplode?.(this, by || this.lastHit); }

  /** Lamps, wheels, smoke and matrices for this frame. */
  sync(dt, force) {
    const g = this.g, m = this.mtx, C = this.ctl, k = this.type, b = this.body; this.age += dt; if (k === 'bike') this.leanV = damp(this.leanV, this.driver ? this.lean : this.fell ? 1.2 : 0.16, 12, dt); this.pose(); if (this.sw) this.doors(dt); if (this.tk) this.lids(dt); const wm = this.mesh.matrixWorld; wm.copy(m); this.mesh.matrixWorldNeedsUpdate = false;
    const cp = g.camPos, d = cp ? Math.hypot(this.p.x - cp.x, this.p.y - cp.y, this.p.z - cp.z) : 0; this.dist = d; const show = d < g.vehDraw * (this.big ??= k === 'plane' || k === 'heli' ? clamp(b.L / 9, 1.3, 4) : k === 'boat' ? clamp(b.L / 9, 1, 2.5) : 1) || force; if (show !== this.vis) { this.vis = show; this.mesh.visible = show; for (const p of this.parts) p.mesh.visible = show; } if (this.dead) { this.deadT += dt; if (this.deadT < 16 && show) g.fx.wreck(this, dt); } else if (this.burn) { this.burn += dt; if (show) g.fx.engineFire(this, dt); if (this.burn > 6.5 && this.mode !== 'remote') this.explode(); } else if (this.hp < this.maxHp * 0.42 && show) g.fx.engineSmoke(this, dt, 1 - this.hp / (this.maxHp * 0.42));
    if (!show) return; this.setLod(d > g.vehLod * Math.min(2, this.big));
    // engine revs, gears and spinning parts
    const drv = this.driver, on = this.engine && !this.dead, vf = this.mode === 'lane' ? this.laneV || 0 : this.fwd(), av = Math.abs(vf), top = this.D.phys.top; if (k === 'car' || k === 'bike' || k === 'tank') { const n = 6, gr = clamp(Math.ceil(Math.pow(av / top, 0.72) * n), 1, n); if (gr !== this.gear) { if (gr > this.gear && C.thr > 0.2) this.shiftT = 0.14; this.gear = gr; } this.shiftT = Math.max(0, this.shiftT - dt); const lo = Math.pow((gr - 1) / n, 1 / 0.72) * top, hi = Math.pow(gr / n, 1 / 0.72) * top, f = clamp((av - lo * 0.72) / (hi - lo * 0.72), 0, 1.05); const free = this.air || (this.slip > 0.5 && C.thr > 0.5) ? 1 : 0; this.rpm = damp(this.rpm, on ? Math.max(0.14 + Math.abs(C.thr) * 0.08, lerp(f, 1, free * 0.7)) : 0, this.shiftT > 0 ? 9 : 7, dt); } else if (k === 'boat') this.rpm = damp(this.rpm, on ? 0.15 + Math.abs(C.thr) * 0.55 + av / top * 0.3 : 0, 3, dt); else this.rpm = damp(this.rpm, k === 'heli' ? this.rotor : on ? 0.2 + this.throttle * 0.8 : 0, 3, dt);
    this.propA += (this.prop * 26 + (k === 'boat' && this.D.key === 'airboat' && on ? 8 + this.rpm * 30 : 0)) * dt; this.rotA += this.rotor * 27 * dt; for (const p of this.parts) { const pm = p.mesh.matrix; pm.copy(m).multiply(M1.makeTranslation(p.at[0], p.at[1], p.at[2])); if (p.kind === 'steer') { A.set(0, Math.cos(p.rake || 0), -Math.sin(p.rake || 0)); pm.multiply(M2.makeRotationAxis(A, this.steer * 0.9)); } else if (p.kind === 'prop') pm.multiply(M2.makeRotationZ(this.propA * (p.dir || 1))); else if (p.kind === 'rotor') pm.multiply(M2.makeRotationY(this.rotA * (p.dir || 1))); else if (p.kind === 'trotor') pm.multiply(M2.makeRotationX(this.rotA * 1.7)); else if (p.kind === 'turret') pm.multiply(M2.makeRotationY(this.turY)); p.mesh.matrixWorld.copy(pm); }
    // wheels
    const ws = this.M.wheels; if (ws && ws.length) for (let i = 0; i < ws.length; i++) { const w = ws[i], front = w.z - b.cz > 0, c = (front ? 0 : 2) + (w.x > 0.05 ? 0 : w.x < -0.05 ? 1 : 0), o = this.wh[c]; let y = 0; if (this.mode !== 'lane' && k !== 'bike') { const T = o.on ? clamp(o.comp, -0.11, 0.17) : -0.1; if (i < 4) this.off[i] = damp(this.off[i], T, 26, dt); y = i < 4 ? this.off[i] : this.off[c] || 0; } this.ang[i] += (this.mode === 'lane' ? vf : o.on ? o.spin : vf + (C.thr > 0.5 && !this.dead ? C.thr * 8 : 0)) / w.r * dt; E1.set(this.ang[i], 0, 0); if (k === 'bike' && w.steer && this.parts[0]?.kind === 'steer') { const p = this.parts[0]; M3.copy(p.mesh.matrix).multiply(M1.makeTranslation(w.x - p.at[0], w.y - p.at[1], w.z - p.at[2])); } else { M3.copy(m).multiply(M1.makeTranslation(w.x, w.y + y, w.z)); if (w.steer && this.steer) M3.multiply(M2.makeRotationY(this.steer)); } if (w.side < 0) M3.multiply(RY); M2.makeRotationX(w.side < 0 ? -this.ang[i] : this.ang[i]); M3.multiply(M2).scale(A.set(w.w, w.r, w.r)); g.wheels.put(w.key, M3, this.rim, this.lo); }
    // lamps
    const L = this.u.uLt.value, n = g.night, T = g.time, lit = on || (this.mode === 'lane' && !this.dead), hd = lit && (n > 0.25 || this.headlights) ? 1 : 0, bk = lit && (C.brk > 0.1 || C.hand || (C.thr < 0 && vf > 0.5) || (this.mode === 'lane' && this.braking)); L[1] = hd ? 7 : 0.05; L[10] = lit ? 2.6 : 0; L[2] = bk ? 4.6 : hd ? 1.5 : 0.05; L[5] = lit && C.thr < 0 && vf < 0.5 ? 3 : 0; L[8] = lit ? 2 : 0; L[9] = n > 0.25 ? 2 : 0.1; const bl = (T * 1.5) % 1 < 0.5 ? 4 : 0; L[3] = this.ind > 0 || this.hazard ? bl : 0; L[4] = this.ind < 0 || this.hazard ? bl : 0; if (this.siren) { const s = (T * 2.2) % 1; L[6] = s < 0.5 ? 9 * (((s * 8) | 0) % 2 ? 0.2 : 1) : 0.1; L[7] = s >= 0.5 ? 9 * (((s * 8) | 0) % 2 ? 0.2 : 1) : 0.1; } else L[6] = L[7] = 0.05; L[11] = this.tune?.neon ? 3 : 0; this.lit = hd; this.braked = bk;
    if (this.dirt === undefined) this.dirt = 0; if (this.mode !== 'lane' && av > 3 && (this.surf === 'dirt' || this.surf === 'grass' || this.surf === 'sand')) this.dirt = Math.min(0.9, this.dirt + dt * av * 0.0009); if (g.wet > 0.4) this.dirt = Math.max(0, this.dirt - dt * 0.01); this.u.uDirt.value = this.dirt; if (d < 260) g.fx.vehicle(this, dt, hd, bk, vf); void drv; void smooth;
  }
  /** Seat frame for an occupant: feeds Human.update. */
  seatPose(i) { const s = this.M.seats[i], M = this.M, st = this.steer, r = { mat: this.mtx, at: [s[0], s[1], s[2]], seat: s[3] || true, lean: 0 }; if (i === 0) { if (M.bars) { const c = Math.cos(st * 0.9), n = Math.sin(st * 0.9), hz = this.parts[0]?.kind === 'steer' ? this.parts[0].at[2] : M.bars[2], f = (x) => { const dz = M.bars[2] - hz; return [x * c + dz * n - s[0], M.bars[1] - s[1] + 0.03, hz + dz * c - x * n - s[2]]; }; r.hands = [f(M.bars[0]), f(-M.bars[0])]; } else { const a = st * 2.2, q = 0.17; r.hands = [[Math.cos(a) * q, 0.36 + Math.sin(a) * q, 0.44], [-Math.cos(a) * q, 0.36 - Math.sin(a) * q, 0.44]]; } } if (M.pegs) r.feet = [M.pegs[0], M.pegs[1] - s[1], M.pegs[2] - s[2]]; else if (M.open && M.floor !== undefined && !s[3]) r.feet = [0.12, M.floor + 0.04 - s[1], 0.64]; return r; }
  /** Where to stand to open this door: next to its rear edge, clear of the swing. near: whoever wants in, so their side counts. */
  door(i, out = new V3(), near = null) { const s = this.M.seats[i] || [0.5, 0.5, 0]; let side = this.M.exit || (s[0] >= -0.01 ? 1 : -1); if (near && !this.M.exit) { basis(this.q); side = (near.x - this.p.x) * LEFT[0] + (near.z - this.p.z) * LEFT[2] >= 0 ? 1 : -1; } if (flies(this)) { const d = byDoor(this.M, side); return this.at(d[0], 0.2, d[1], out); } const x = side * (this.body.W / 2 + 0.55); const D = this.M.doors; return this.at(x, 0.2, D && !this.M.slide ? D[i > 1 && D.length > 2 ? 2 : 1] - 0.1 : i < 2 && this.M.doorZ !== undefined ? this.M.doorZ : s[2], out); }
}
const RY = new THREE.Matrix4().makeRotationY(Math.PI); void B; void X; void Z; void Q1; void LEFT; void GRAV; void groundAt;
