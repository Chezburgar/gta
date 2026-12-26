// Bodyguards: they follow you, ride along and shoot at whoever is after you.
import { GUN } from '../data/guns.js';
import { groundAt } from '../world/collide.js';
import { fight, walkTo, sees } from './npc.js';

const NAMES = ['Tiny', 'Dolores', 'Bruno', 'Mercy', 'Kai', 'Lupe', 'Otto', 'Nadia'];
export class Muscle {
  constructor(g) { this.g = g; g.muscle = this; this.list = new Set(); this.foe = null; g.on('hurtBy', (a, by) => { if (!by || by === a || this.list.has(by)) return; if ((a === g.player || this.list.has(a)) && by !== g.player) this.mark(by); else if (by === g.player && !a.friend && (a.gun || a.kind === 'player')) this.mark(a); }); g.on('death', (a) => { if (this.list.delete(a)) g.hud?.note(`${a.name} is down.`, 'skull'); if (a === this.foe) this.foe = null; }); g.on('dropActor', (a) => this.list.delete(a)); g.on('revive', () => { for (const a of this.list) this.near(a); }); }
  mark(a) { if (a.dead || (a.kind === 'player' && a.team && a.team === this.g.player.team)) return; this.foe = a; this.foeT = this.g.time + 14; }
  near(a) { const g = this.g, p = g.player, k = [...this.list].indexOf(a) + 1; a.leave(true); if (a.human.rag) a.human.endRag(); a.down = 0; const x = p.p.x - Math.sin(p.yaw + k) * 2.4, z = p.p.z - Math.cos(p.yaw + k) * 2.4; a.p.set(x, groundAt(x, z, p.p.y + 1, 0.8).h, z); }
  hire() { const g = this.g, p = g.player, x = p.p.x - Math.sin(p.yaw) * 3, z = p.p.z - Math.cos(p.yaw) * 3, a = g.addPed('guard', x, z, { hp: 220, armor: 60, owner: g.myId, y: groundAt(x, z, p.p.y + 1, 0.8).h }); a.name = NAMES[Math.floor(Math.random() * NAMES.length)]; a.friend = true; a.team = p.team || 'me'; a.ai = { mode: 'muscle', fixed: true }; a.equip('grackle-standard-cqb'); this.list.add(a); g.hud?.note(`<b>${a.name}</b> is watching your back.`, 'people'); return a; }
  clear() { for (const a of [...this.list]) { this.list.delete(a); a.friend = false; a.ai = null; this.g.peds?.adopt(a, 'walk', a.p.x, a.p.z); } }
  update(dt) {
    const g = this.g, p = g.player; if (!p || !this.list.size) return; if (this.foe && (this.foe.dead || this.foe.gone || this.foeT < g.time || this.foe.p.distanceTo(p.p) > 90)) this.foe = null; if (!this.foe) { let bd = 40; for (const a of g.actors.values()) if (a.hostile && !a.dead && !a.friend && a.kind !== 'player') { const d = a.p.distanceTo(p.p); if (d < bd) { bd = d; this.foe = a; this.foeT = g.time + 8; } } }
    const f = this.foe; for (const a of this.list) { if (a.dead || a.gone || a.human.rag) continue; const v = p.veh, d = a.p.distanceTo(p.p); if (d > 140 && !p.dead) { this.near(a); continue; } if (a.veh) { a.aim = false; if (a.veh !== v && a.veh.speed < 4) { a.leave(false); continue; } if (f && !a.veh.M.closed && g.heat) { const m = a.ai; m.gt = (m.gt ?? 0.4) - dt; if (m.gt <= 0) { m.gt = 0.16 + Math.random() * 0.35; if (sees(g, a, f, 60)) g.heat.shot(a, a.veh, a.veh.at((Math.random() < 0.5 ? 1 : -1) * (a.veh.body.W / 2 + 0.15), a.veh.body.H * 0.66, 0.3, a.p.clone()), f, GUN['deacon-45'], 0.6); } } continue; }
      if (v && !v.dead && d < 60) { const s = v.seats.findIndex((q, i) => i > 0 && !q); if (s > 0 && v.speed < 7) { a.aim = false; const l = walkTo(a, v.p.x, v.p.z, 6.2, dt); if (l < v.body.W / 2 + 1.9 || l < v.body.L / 2 + 0.7) a.enter(v, s); continue; } }
      if (f && f.p.distanceTo(a.p) < 70) { fight(g, a, f, dt, { acc: 0.42, speed: 5.4, range: 34, react: 0.25 }); continue; } a.aim = false; if (d > 3.4) walkTo(a, p.p.x, p.p.z, d > 9 ? 6.6 : p.running ? 6 : 3.4, dt); else { a.wx = a.wz = 0; a.face(p.yaw + Math.PI * 0.9, 2, dt); } } }
}
