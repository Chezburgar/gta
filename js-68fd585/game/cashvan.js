// Armoured trucks: two guards, a heavy door and more money than any corner shop.
// One is usually on the road somewhere near you. Stop it, or steal it, and get the
// back open. Whoever does that first takes the bags.
import * as THREE from 'three';
import { groundAt } from '../world/collide.js';
import { lookOf } from '../data/people.js';
import { Actor } from './actor.js';
import { fight, walkTo } from './npc.js';
import { SAY } from './peds.js';

const ID = 'aegis', LOCK = 340, R = Math.random, rr = (a, b) => a + (b - a) * R(), V3 = THREE.Vector3, A = new V3(), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
SAY.van = ['Contact! Keep driving!', 'We’ve got company!', 'Foot down! Foot down!', 'They told me this route was quiet!']; SAY.vanout = ['Step away from the truck!', 'It’s insured! We’re not!', 'Nobody touches the doors!'];
let MAT = null;
export class CashVan {
  constructor(g) {
    this.g = g; g.cash = this; this.v = null; this.t = rr(40, 80); this.open = new Set(); const me = (a) => a && a === g.player;
    g.on('vehShot', (v, h, dmg, by) => { if (!this.is(v)) return; this.alarm(v, by); if (!me(by) || h.lz > -v.body.L * 0.4) return; v.lock = (v.lock ?? LOCK) - dmg; if (v.lock <= 0) this.burst(v, by); });
    g.on('blast', (x, y, z, d, rad, by) => { for (const v of this.vans()) { if (Math.hypot(v.p.x - x, v.p.y - y, v.p.z - z) > rad + 4) continue; this.alarm(v, by); this.back(v, A); if (me(by) && Math.hypot(A.x - x, A.y - y, A.z - z) < 3.6) this.burst(v, by); } });
    g.on('explode', (v, by) => { if (this.is(v) && (me(by) || (by?.kind !== 'player' && v.mode !== 'remote'))) this.burst(v, by); }); g.on('hurtBy', (a, by) => { if (a.ai?.van) this.alarm(a.ai.van, by); }); g.on('jacked', (v, o, by) => { if (this.is(v)) this.alarm(v, by); });
    g.on('bump', (a, b, sp) => { const v = this.is(a) ? a : this.is(b) ? b : null, o = v === a ? b : a; if (v && sp > 5 && o?.driver) this.alarm(v, o.driver); }); g.on('dropVehicle', (v) => this.open.delete(v.uid));
    g.on('blips', (L) => { if (g.player) for (const v of this.vans()) if (far(v.p, g.player.p) < 270) L.push({ x: v.p.x, z: v.p.z, icon: 'bag', col: '#e8a93a', label: 'Armoured truck' }); });
  }
  /** Still full? The guard at the wheel is what tells it from the ones people own. */
  is(v) { return !!v && v.id === ID && v.npc?.kind === 'guard' && !v.gone && !this.open.has(v.uid); }
  *vans() { for (const v of this.g.vehicles.values()) if (v.id === ID && this.is(v)) yield v; }
  back(v, out) { return v.at(0, 0.75, -v.body.L / 2 - 0.7, out); }
  clear() { this.v = null; this.t = rr(40, 80); this.open.clear(); }

  alarm(v, by) { const m = (v.cash ||= {}); if (by && by !== v.driver && !m.crew?.includes(by)) m.by = by; if (by && by === this.g.player && !m.told) { const H = this.g.heat, c = H?.crime('heist', { at: v.p, ref: v }); if (c) { m.told = true; H.later(c, rr(5, 9), 'radio', () => (m.crew ? m.crew.some((a) => !a.dead && !a.gone && !a.human.rag) : v.driver?.kind === 'guard' && !v.driver.dead)); } } if (m.at) return; m.at = this.g.time; if (v.ai) v.ai.rush = 25; if (v.mode !== 'remote' && v.driver && v.driver.kind !== 'player') this.g.peds?.say(v.driver, 'van'); }
  update(dt) {
    const g = this.g, p = g.player; if (!p) return; for (const v of this.vans()) if (far(v.p, p.p) < 90 && g.seen(v.p.x, v.p.y + 1, v.p.z)) { g.hud?.tip('van', 'An armoured truck. Make it stop, mind the guards and get the back doors open. The bags inside are for whoever picks them up.'); break; }
    const v = this.v; if (!v) { this.t -= dt; if (this.t > 0 || !g.traffic?.on || g.rules.traffic === 0) return; this.t = 5; for (const o of this.vans()) if (far(o.p, p.p) < 450) return; this.send(); return; }
    if (v.gone || v.mode === 'remote') return this.done(); const m = v.cash, d = far(v.p, p.p); if (v.hp < m.hp - 1) this.alarm(v, v.lastHit); m.hp = v.hp; const over = v.dead || !this.is(v); if (d > 340 || (over && d > 80 && !g.seen(v.p.x, v.p.y + 1, v.p.z))) return this.done(d > 340);
    if (v.driver?.kind === 'player') m.out = true; if (m.at && !m.halt && !m.out) { m.still = v.speed < 1.4 ? (m.still || 0) + dt : 0; if (m.still > 1.2 || v.hp < v.maxHp * 0.62 || !v.tyres || v.dead) m.halt = true; }
    if (m.halt && !m.out) { v.crew = null; if (v.mode === 'lane') v.wake?.(); Object.assign(v.ctl, { thr: 0, steer: 0, hand: 1, boost: 0 }); if (v.speed < 2.5 || v.dead) { m.out = true; for (const a of m.crew) if (!a.dead && !a.gone) { a.leave(false); a.equip(a.pack); a.hostile = !!m.by?.isMe; if (R() < 0.7) g.peds?.say(a, 'vanout'); } g.sfx?.('door', v.p); } }
    if (m.out) { if (!v.driver) v.ctl.hand = 1; this.crew(v, m, dt); }
  }
  /** The guards on foot: they fight for the truck, then get back in if there is anything left to guard. */
  crew(v, m, dt) {
    const g = this.g, L = m.crew.filter((a) => !a.dead && !a.gone && a.mode !== 'remote'), by = m.by, on = by && !by.dead && !by.gone && far(by.p, v.p) < 90; m.calm = on ? 0 : (m.calm || 0) + dt; let ready = 0; for (const a of L) { if (a.veh && a.veh !== v) { a.leave(false); continue; } if (a.veh || a.human.rag) { if (a.veh) ready++; continue; } a.hostile = !!on && by.isMe; if (on) { fight(g, a, by, dt, { acc: 0.36, speed: 4.6, range: 26, react: 0.6 }); continue; } a.aim = false; a.crouch = false; const i = m.crew.indexOf(a), s = v.door(i, A); if (m.calm > 4 && this.is(v) && !v.dead && v.driver?.kind !== 'player' && walkTo(a, s.x, s.z, 3.4, dt) < 0.8) { a.equip(null); a.enter(v, i); } else if (m.calm <= 4) a.wx = a.wz = 0; }
    if (m.calm > 4 && (!this.is(v) || v.dead || v.driver?.kind === 'player')) { for (const a of L) if (!a.veh) this.free(a); m.crew = L.filter((a) => a.veh); } else if (L.length && ready === L.length && v.seats[0] && v.ai) { m.at = m.still = 0; m.out = m.halt = false; m.by = null; v.crew = v.seats[0]; v.engine = true; }
  }
  free(a) { a.ai = null; a.hostile = false; a.equip(null); this.g.peds?.adopt(a, 'walk', a.p.x, a.p.z); }
  /** Puts one on the road, out of sight. */
  send() {
    const g = this.g, v = g.traffic.spawn(false, { id: ID, npc: { kind: 'guard', seed: Math.floor(R() * 8) } }); if (!v) return; if (far(v.p, g.player.p) > 300) return g.dropVehicle(v); const m = (v.cash = { crew: [], hp: v.hp }); v.keep = true; this.v = v; this.arm(g.traffic.crew(v), v, m, 'grackle-standard-cqb');
    const b = new Actor(g, lookOf('guard', Math.floor(R() * 12)), { kind: 'ped', owner: g.myId, x: v.p.x, y: v.p.y, z: v.p.z }); b.sort = 'guard'; g.actors.set(b.uid, b); b.veh = v; b.seat = 1; v.seats[1] = b; this.arm(b, v, m, 'barnstorm-12'); return v;
  }
  arm(a, v, m, gun) { a.hp = a.maxHp = 130; a.armor = 60; a.pack = gun; a.ai = { mode: 'van', fixed: true, van: v }; m.crew.push(a); }
  /** Nothing more to do with this one. The next is a few minutes away. */
  done(gone) { const g = this.g, v = this.v; this.v = null; this.t = rr(90, 170); if (!v || v.gone) return; v.keep = false; for (const a of v.cash?.crew || []) if (!a.dead && !a.gone && a.mode !== 'remote') { if (gone || a.veh) g.dropActor(a); else this.free(a); } if (gone && v.mode !== 'remote' && v.driver?.kind !== 'player') g.dropVehicle(v); }

  // ---------------------------------------------------------------- getting it open
  /** Within reach of the back doors? */
  offer(p) { for (const v of this.vans()) { if (v.dead || v.speed > 1.5 || far(v.p, p.p) > 9) continue; this.back(v, A); if (Math.hypot(A.x - p.p.x, A.z - p.p.z) > 1.35 || Math.abs(p.p.y - v.p.y) > 2.5) continue; const m = (v.cash ||= {}), c = v.at(0, 0.75, -v.body.L / 2, A); return { key: 'van', text: 'Hold [use] to force the doors. Explosives are quicker', T: 7, at: [c.x, c.y, c.z], prog: (m.prog ||= {}), begin: () => this.alarm(v, p), f: () => this.burst(v, p) }; } return null; }
  burst(v, by) {
    if (!this.is(v)) return; const g = this.g, q = this.back(v, new V3()), n = 4 + Math.floor(R() * 3); this.opened(v); g.net?.tell({ t: 'cv', u: v.uid }); g.sfx?.('vault', q); g.fx.sparks(q.x, q.y + 0.6, q.z, 26);
    for (let i = 0; i < n; i++) { const a = v.yaw + Math.PI + rr(-0.75, 0.75), d = 0.35 + i * 0.45, x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; g.venues.spill(x, groundAt(x, z, q.y + 0.6, 0.6).h + 0.22, z, rr(2500, 4000), 260); } if (by === g.player && g.heat) { g.heat.crime('van', { at: v.p }); g.heat.tell(v.p.x, v.p.z, 'alarm'); }
  }
  /** The doors swing out. */
  opened(v) {
    this.open.add(v.uid); if (v.gone || !v.mesh) return; MAT ||= [new THREE.MeshStandardMaterial({ color: '#33434d', roughness: 0.5, metalness: 0.45 }), new THREE.MeshBasicMaterial({ color: '#06080a' }), new THREE.MeshStandardMaterial({ color: '#79a86b', roughness: 0.9 })];
    const z = -v.body.L / 2, w = v.body.W * 0.37, y0 = 0.72, h = Math.max(0.8, v.body.H - y0 - 0.35), add = (geo, m, x, y, zz, ry = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, zz); q.rotation.y = ry; v.mesh.add(q); }; add(new THREE.PlaneGeometry(w * 2, h), MAT[1], 0, y0 + h / 2, z - 0.015, Math.PI); for (const s of [-1, 1]) add(new THREE.BoxGeometry(w, h, 0.07).translate(-s * w / 2, 0, 0), MAT[0], s * w, y0 + h / 2, z - 0.03, s * 1.9); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.34, 0.12, 0.05), MAT[2], (i - 2) * 0.24, y0 + 0.07 + (i % 2) * 0.13, z - 0.03, Math.PI);
  }
  net(m) { const v = this.g.vehicles.get(String(m.u || '')); if (v && this.is(v)) this.opened(v); }
}
