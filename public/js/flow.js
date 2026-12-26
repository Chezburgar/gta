// From the title screen into the game and back out again.
import * as THREE from 'three';
import { clamp, smooth, lerp } from './core/util.js';
import { SPAWN, VOLCANO } from './world/layout.js';
import { pois } from './world/pois.js';
import { groundAt } from './world/collide.js';
import { DAY } from './render/sky.js';
import { START_LOOK } from './data/people.js';

const wait = (ms) => new Promise((f) => setTimeout(f, ms)), P = new THREE.Vector3(), L = new THREE.Vector3();
/** Title postcards: camera from, camera to, look from, look to, hour, seconds. */
export const SHOTS = [
  { a: [-1130, 17, 5405], b: [-820, 24, 5385], p: [-560, 40, 4500], q: [-420, 62, 4300], h: 18.15, w: { cloud: 0.42, rain: 0 }, s: 17 },
  { a: [-452, 30, 4140], b: [-424, 42, 3860], p: [-420, 42, 3500], q: [-395, 60, 3300], h: 17.2, w: { cloud: 0.2, rain: 0 }, s: 14 },
  { a: [VOLCANO.x - 1500, 520, VOLCANO.z + 1500], b: [VOLCANO.x - 900, 640, VOLCANO.z + 1750], p: [VOLCANO.x, 520, VOLCANO.z], q: [VOLCANO.x, 560, VOLCANO.z], h: 18.5, w: { cloud: 0.35, rain: 0 }, s: 14 },
  { a: [3880, 84, 700], b: [3990, 74, 620], p: [3950, 60, 350], q: [3960, 60, 330], h: 20.6, w: { cloud: 0.2, rain: 0 }, s: 14 },
  { a: [2480, 26, 5190], b: [2300, 34, 5170], p: [1900, 22, 4850], q: [1790, 26, 4800], h: 7.1, w: { cloud: 0.5, rain: 0 }, s: 14 },
];
export class Flow {
  constructor(g, ui) { this.g = g; this.ui = ui; g.flow = this; this.run = 0; this.i = 0; this.keep = null; }
  shot(s) { const g = this.g; g.sky.override = s.h; g.sky.weather = s.w; const y = (q) => Math.max(q[1], groundAt(q[0], q[2], 1e9).h + 3); let t = 0; const ya = y(s.a), yb = y(s.b); g.rig.path = (dt, R) => { t += dt; const k = clamp(t / (s.s + 1), 0, 1), e = lerp(k, smooth(0, 1, k), 0.5); P.set(lerp(s.a[0], s.b[0], e), lerp(ya, yb, e), lerp(s.a[2], s.b[2], e)); L.set(lerp(s.p[0], s.q[0], e), lerp(s.p[1], s.q[1], e), lerp(s.p[2], s.q[2], e)); const c = R.cam; c.up.set(0, 1, 0); c.position.copy(P); c.lookAt(L); R.dir.copy(L).sub(P).normalize(); if (c.fov !== 46) { c.fov = 46; c.updateProjectionMatrix(); } }; g.camPos.set(...s.a); }
  /** Runs the slideshow behind the title until something else starts. */
  async title(first) { const g = this.g, id = ++this.run; if (!first) g.emit('fade', true); this.ui.open('title'); g.audio?.theme?.(true); for (let n = 0; id === this.run; n++) { const s = SHOTS[this.i++ % SHOTS.length]; if (n || !first) { g.emit('fade', true); await wait(380); if (id !== this.run) return; await g.preload((s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2); if (id !== this.run) return; } this.shot(s); if (g.traffic) g.traffic.fresh = g.peds.fresh = 3; await wait(first && !n ? 0 : 260); if (id !== this.run) return; g.emit('fade', false); await wait(s.s * 1000); } }
  place() { const P0 = this.g.prof, h = P0.spawn != null && P0.homes.includes(P0.spawn) ? pois[P0.spawn] : null; if (h) return { x: h.x + h.fx * 1.6, z: h.z + h.fz * 1.6, yaw: Math.atan2(h.fx, h.fz) }; if (!this.g.net?.on) return { ...SPAWN }; const S = pois.filter((q) => ['main', 'beach'].includes(q.d?.id) && ['clothes', 'store', 'club', 'guns'].includes(q.kind)), who = this.g.net.company(), near = who ? pois.filter((q) => Math.abs(Math.hypot(q.x - who.x, q.z - who.z) - 70) < 60) : [], L0 = near.length ? near : S, q = L0[Math.floor(Math.random() * L0.length)]; return { x: q.x + q.fx * 1.5, z: q.z + q.fz * 1.5, yaw: Math.atan2(q.fx, q.fz) }; }
  async play({ mode = 'solo', room = null }) {
    const g = this.g, ui = this.ui; if (g.input.mode === 'mouse') g.input.lock(); g.audio?.start(); g.rules = { sandbox: mode === 'sandbox' }; let err = null; if (mode === 'public' || mode === 'room') { ui.toast('Looking for the ferry…', 20000); try { await g.net.join({ mode, room }); } catch (e) { err = e; } ui.tt?.remove(); if (err) { g.net.leave(); g.input.unlock(); if (!(await ui.ask('The ferry isn’t running', `${err.message || 'The game server didn’t answer.'} You can still play solo.`, 'Play solo'))) return; } }
    this.run++; g.emit('fade', true); await wait(380); g.audio?.theme?.(false); ui.close(); if (g.rules.sandbox) { this.keep = g.prof; const o = this.keep, q = { ...structuredClone({ ...o }), guns: { 'deacon-45': {}, 'grackle-standard': {}, 'grackle-micro': {}, 'barnstorm-12': {} }, cars: [], homes: [], thrown: {} }; for (const k in q.guns) if (!g.guns[k]) delete q.guns[k]; Object.defineProperties(q, { save: { value: () => {} }, wipe: { value: () => {} }, rank: { get: () => o.rank } }); g.prof = q; }
    if (!g.net?.on) g.clockOff = ((15.4 / 24) * DAY - (Date.now() / 1000) % DAY + DAY) % DAY; g.sky.override = null; g.sky.weather = null; this.clear(); const at = this.place(); await g.preload(at.x, at.z); g.rig.path = null; g.spawnPlayer(g.prof.look || START_LOOK, at); g.player.name = g.prof.name; const w = g.prof.lastGun && g.player.has(g.prof.lastGun) ? g.prof.lastGun : Object.keys(g.prof.guns)[0]; g.player.equip(w || null, w ? g.prof.guns[w]?.tint : null); if (g.rules.sandbox) g.player.armor = 100; g.traffic.fresh = g.peds.fresh = 3; g.settled = false; g.hud.last = {}; g.hud.booted = false; g.hud.shown = g.prof.cash; ui.release(); g.net?.spawned?.(); g.emit('spawned'); await wait(320); g.emit('fade', false); this.greet();
  }
  greet() { const h = this.g.hud, sb = this.g.rules.sandbox; if (sb) h.tip('sand', 'This is the sandbox: everything is free and nothing is saved. Open your phone with [phone] for guns, vehicles, weather and heat.'); h.tip('walk', '[fwd][left][back][right] to move, [sprint] to run, [enter] to take a vehicle.'); h.tip('phone', 'Your phone is on [phone]: jobs, your garage and travel. The island map is on [map].'); h.tip('gun', 'Hold [wheel] to pick a weapon, [aim] to aim and [fire] to fire. The police notice.'); }
  /** Empties the streets before or after a session. */
  clear() { const g = this.g; g.jobs?.reset?.(); g.muscle?.list.clear(); g.heat?.clear(true); for (const v of [...g.vehicles.values()]) if (!v.isParked && v.mode !== 'remote') g.dropVehicle(v); for (const a of [...g.actors.values()]) if (a !== g.player && a.mode !== 'remote') g.dropActor(a); for (const d of [...(g.life?.drops || [])]) g.life.lose(d); g.shots.length = 0; g.fires.length = 0; g.life?.out.clear(); g.maps?.setWay(null); g.marks = []; }
  async quit() { const g = this.g; g.emit('fade', true); g.prof.lastGun = g.player?.gun; g.prof.save(true); this.ui.drop(); this.ui.hist = []; g.input.unlock(); g.input.blocked = true; await wait(400); g.net?.leave(); g.hud.show(false); this.clear(); if (g.player) { g.actors.delete(g.player.uid); g.player.dispose(); g.player = null; } g.studio?.close(); if (this.keep) { g.prof = this.keep; this.keep = null; } g.rules = {}; g.prompt = null; g.life.wait = 0; g.life.stick = null; this.title(false); }
}
