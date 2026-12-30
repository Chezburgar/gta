// A bag only holds so much. A full one goes in the trunk of whatever is standing there, and
// you carry on with an empty one. What is in the trunk belongs to whoever can open it, burns
// with the car, is gone when the one who put it there dies, and has to be carried to the fence bag by bag.
import { fmtMoney, clamp, esc } from '../core/util.js';
import * as THREE from 'three';
import { bagMesh } from '../entities/sack.js';
import { VEH } from '../data/vehicles.js';

const PV = new THREE.Vector3(), SV = new THREE.Vector3(), QV = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const R = Math.random, KS = ['cash', 'gems', 'gold', 'goods'];
/** What fits in a bag, and how far it stretches for the last thing. */
export const ROOM = 100, STRETCH = 8;
/** How much of a bag something takes, for what is piled up. */
export const spaceOf = (kind, v) => (kind === 'gold' ? (v < 100000 ? 14 : 16) : kind === 'gems' ? (v >= 900000 ? 2 : v < 1000 ? 3 : v < 12000 ? 7 : 9) : kind === 'cash' ? (v < 600 ? 2 : v < 2500 ? 4 : v < 6000 ? 6 : v < 60000 ? 12 : 14) : v >= 100000 ? 12 : 8);
/** The same for single things, by what they are. */
export const PIECES = { tv: 45, guitar: 35, canvas: 30, parcel: 14, console: 12, laptop: 8, thing: 8, jar: 6, jewelbox: 5, pills: 5, piggy: 4 };
/** How big the bag looks and how much it slows you down. */
export const heft = (r) => (r <= 0 ? 0 : r < 34 ? 1 : r < 75 ? 2 : 3);
const HOLDS = { super: 1, race: 1, sports: 2, classic: 2, muscle: 2, coupe: 2, vintage: 2, compact: 2, sedan: 3, emergency: 3, lux: 4, offroad: 4, military: 4, suv: 5, pickup: 5, van: 8, armored: 10, heavy: 12 };
/** How many bags fit in something. */
export const holds = (v) => (v.type === 'bike' ? 0 : v.type === 'tank' ? 1 : v.type === 'heli' ? 4 : v.type === 'boat' ? clamp(Math.round(v.body.L / 2), 1, 8) : v.type === 'plane' ? clamp(Math.round(v.body.L / 2.5), 2, 12) : HOLDS[v.D.cls] ?? 2);
const sum = (b) => KS.reduce((s, k) => s + (b[k] || 0), 0), num = (x, m) => { const n = Math.round(+x); return Number.isFinite(n) ? clamp(n, 0, m) : 0; };
/** Bags out of a save or from somebody else, made safe. */
const bags = (L, max) => (Array.isArray(L) ? L.slice(0, max) : []).map((b) => ({ id: String(b?.id || '').replace(/[^\w.-]/g, '').slice(0, 24) || R().toString(36).slice(2, 10), ...Object.fromEntries(KS.map((k) => [k, num(b?.[k], 9e6)])), room: num(b?.room, ROOM) })).filter((b) => sum(b) > 0);

export class Cargo {
  constructor(g) {
    this.g = g; g.cargo = this; this.work = null; this.mine = new Set(); this.nk = 0; this.took = null; this.lying = [];
    g.on('explode', (v) => this.burn(v)); g.on('dropVehicle', (v) => this.mine.delete(v.uid)); g.on('enter', (v) => { if (g.player?.seat === 0 && v.cargo?.length) this.mine.add(v.uid); });
    g.on('death', (a) => { if (a === g.player) this.lose(); });
    g.on('busted', () => { const p = g.player; for (const v of this.cars()) if (Math.hypot(v.p.x - p.p.x, v.p.z - p.p.z) < 45) { const n = this.worth(v); this.put(v, []); g.hud?.note(`They searched the ${esc(v.D.name)} too. The <b>${fmtMoney(n)}</b> in it is gone.`, 'police'); } });
    g.on('blips', (L) => { for (const v of this.cars()) if (v !== g.player?.veh) L.push({ x: v.p.x, z: v.p.z, icon: 'bag', col: '#e8b13a', edge: true, label: `${v.cargo.length > 1 ? v.cargo.length + ' bags' : 'A bag'} in the ${v.D.name}: ${fmtMoney(this.worth(v))}` }); });
  }
  /** Everything of yours that has a bag in it. */
  cars() { const L = []; for (const u of this.mine) { const v = this.g.vehicles.get(u); if (v?.cargo?.length && !v.dead) L.push(v); else if (!v || !v.cargo?.length) this.mine.delete(u); } return L; }
  worth(v) { return (v.cargo || []).reduce((s, b) => s + sum(b), 0); }
  /** A vehicle with something in it is not cleared away behind your back. */
  hold(v) { if (!v.cargo?.length || v.dead || v.mode === 'remote') return false; if (v.isParked) this.g.unpark(v); return true; }
  clear() { for (const v of this.g.vehicles.values()) v.cargo = null; this.mine.clear(); this.work = null; this.took = null; }
  put(v, L, x) { v.cargo = L.length ? L : null; if (L.length && v.isParked) this.g.unpark(v); if (!L.length) this.mine.delete(v.uid); this.g.net?.tell({ t: 'tk', u: v.uid, b: L, x: x || 0 }); }
  /** You died: every bag you put in a trunk goes with you, wherever it is. Other people's bags stay. */
  lose() {
    const g = this.g, own = String(g.myId).replace(/[^\w.-]/g, '') + '.'; let n = 0; for (const v of g.vehicles.values()) { const L = v.cargo; if (!L?.length) continue; const rest = L.filter((b) => !b.id.startsWith(own)); if (rest.length === L.length) continue; n += this.worth(v); this.put(v, rest, 'dead'); n -= this.worth(v); }
    this.mine.clear(); this.work = null; this.took = null; g.fence?.keepSoon(); if (n > 0) g.hud?.note(`The <b>${fmtMoney(n)}</b> in the trunk is gone too.`, 'bag', true);
  }
  burn(v) { if (!v.cargo?.length) return; const n = this.worth(v), me = this.mine.has(v.uid); v.cargo = null; this.mine.delete(v.uid); if (me) this.g.hud?.note(`<b>${fmtMoney(n)}</b> burned with the ${esc(v.D.name)}.`, 'bag', true); }

  // ---------------------------------------------------------------- putting it in and taking it out
  /** Can you reach into this one from where you stand? Cars from behind, everything else from beside it. */
  at(v, p) {
    if (v.dead || v.gone || v.speed > 0.8 || v.locked || (v.driver && v.driver.kind !== 'player' && !v.driver.friend) || (v.personal && v.mode === 'remote' && !this.g.net?.crew.has(v.owner)) || !holds(v)) return false;
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = p.p.x - v.p.x, dz = p.p.z - v.p.z, a = dx * s + dz * c, b = Math.abs(dx * c - dz * s), hl = v.body.L / 2, hw = v.body.W / 2; if (Math.abs(v.p.y - p.p.y) > (v.type === 'car' ? 1.6 : 3)) return false;
    if (v.type === 'car') { const l = -a - hl; return l > -0.35 && l < 1.25 && b < hw + 0.15; } return Math.abs(a) < hl + 1.3 && b < Math.min(hw, 2.2) + 1.5;
  }
  find(p) { let b = null, bd = 1e9; for (const v of this.g.vehNear(p.p.x, p.p.z, 9)) if (this.at(v, p)) { const d = Math.hypot(v.p.x - p.p.x, v.p.z - p.p.z); if (d < bd) { bd = d; b = v; } } return b; }
  name(v) { return v.type === 'car' ? 'trunk' : v.type === 'boat' ? 'boat' : v.type === 'heli' ? 'helicopter' : v.type === 'plane' ? 'plane' : 'hatch'; }
  offer(p) {
    if (p.veh || p.swim || this.work || p.gone) return null; const g = this.g, L = g.venues.load, B = g.venues.bag, v = this.find(p); if (!v) return null; const n = v.cargo?.length || 0, max = holds(v), own = v.car && v.type === 'car' && g.closet, w = this.name(v); if (!B && !n) return null; let text, f;
    if (B > 0) { if (n >= max) { text = `The ${w} is full: ${max} ${max > 1 ? 'bags' : 'bag'} and not one more`; f = () => g.sfx?.('nope'); } else { text = `[use] Put the bag in the ${w}. Room for ${max - n}${n ? ' more' : max > 1 ? ' bags' : ''}`; f = () => this.start('load', v); } } else { const b = v.cargo[n - 1]; text = `[use] Take ${n > 1 ? `one of ${n} bags` : 'the bag'} out: ${fmtMoney(sum(b))}`; f = () => this.start('unload', v, b.id); }
    void L; if (own) { const T = [v.p.x, p.p.y + 0.9, v.p.z]; return { key: 'trunk', text: `${text} · hold for clothes`, T: 0.7, at: T, prog: (this.prog ||= {}), begin: () => {}, tap: f, f: () => g.ui.open('trunk', { v }), job: { to: T, w: 'none' } }; } return { key: 'trunk', text, T: 0, f };
  }
  start(k, v, id) {
    const g = this.g, p = g.player; if (this.work || p.veh || p.dead) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), hl = v.body.L / 2, hw = Math.min(v.body.W / 2, 2.2), dx = p.p.x - v.p.x, dz = p.p.z - v.p.z, a = dx * s + dz * c, b = dx * c - dz * s, u = v.type === 'car' ? -hl + 0.35 : clamp(a, -hl, hl), w = v.type === 'car' ? clamp(b, -hw * 0.5, hw * 0.5) : clamp(b, -hw + 0.3, hw - 0.3), tx = v.p.x + s * u + c * w, tz = v.p.z + c * u - s * w, q = clamp(Math.hypot(tx - p.p.x, tz - p.p.z), 0.45, 0.8), bag = v.cargo?.find((e) => e.id === id);
    if (k === 'unload' && !bag) return; const n = heft(k === 'load' ? g.venues.load.room : bag.room) || 1; v.openTrunk?.(2.6); this.work = { k, v, id, t: 0, wait: k === 'unload' && v.M.boot && v.trunk < 0.8 ? 0.34 : 0, n, q, y: v.type === 'car' ? -0.22 : -0.1, yaw: Math.atan2(tx - p.p.x, tz - p.p.z), x: v.p.x, z: v.p.z }; p.wx = p.wz = 0; p.v.x = p.v.z = 0; if (!v.M.boot) g.sfx?.('drawer', v.p);
  }
  update(dt) {
    const g = this.g, W = this.work, p = g.player; this.show(); if (!W || !p) return; const v = W.v; if (W.wait > 0) W.wait -= dt; else { if (!W.on) { W.on = true; p.human.play(W.k, 1.2, 1, W.y, { n: W.n, q: W.q, x: 0 }); } W.t += dt; } p.wx = p.wz = 0; p.face(W.yaw, 10, dt); if (p.dead || p.veh || p.human.rag || p.busted || v.gone || v.dead || Math.hypot(v.p.x - W.x, v.p.z - W.z) > 1.2) { this.work = null; return; }
    if (!W.done && W.t > (W.k === 'load' ? 0.98 : 0.24)) { W.done = true; if (!this.move(W)) { this.work = null; return; } g.sfx?.(W.k === 'load' ? 'thud' : 'rustle', v.p); } if (W.t > 1.2) { this.work = null; if (!v.M.boot) g.sfx?.('door', v.p); }
  }
  bagAt(n) { let m = this.lying[n]; if (!m) { m = this.lying[n] = bagMesh(); this.g.scene.add(m); } return m; }
  /** Open lids for everybody at work behind a car, and the bags that lie in there. */
  show() {
    const g = this.g, near = new Set(), me = g.player, cp = g.camPos; if (!cp) return; for (const P of g.net?.peers?.values() || []) { const a = P.a, k = a?.human?.act?.k; if (k === 'load' || k === 'unload') this.find(a)?.openTrunk?.(0.9); }
    if (g.ui?.cur?.name === 'trunk') g.ui.cur.arg?.v?.openTrunk?.(0.4); if (me && !me.veh) for (const v of g.vehNear(cp.x, cp.z, 40)) if (v.cargo?.length && v.vis && (v.tk || v.M.bed)) near.add(v);
    let n = 0; for (const v of near) { const S = v.tk?.S.bay, b = v.M.bed, B = S || (b && { y: b[0], z0: Math.min(b[1], b[2]) + 0.3, z1: Math.max(b[1], b[2]) - 0.25, w: 0.6, top: 0.7 }); if (!B) continue; const rows = Math.max(1, Math.floor((B.z1 - B.z0) / 0.33) + 1), cols = B.w > 0.62 ? 2 : 1; v.cargo.forEach((c, i) => { const tall = Math.floor(i / (rows * cols)); if (tall > 1) return; const m = this.bagAt(n), f = [0.7, 0.72, 0.88, 1][heft(c.room)] || 0.7, r = i % rows, q = Math.floor(i / rows) % cols; n++; m.visible = true; m.matrix.compose(PV.set(cols > 1 ? (q ? 0.31 : -0.31) : ((i * 7) % 5 - 2) * 0.03, B.y + 0.17 * f + tall * 0.26, B.z0 + r * 0.33), QV.setFromAxisAngle(UP, ((i * 5) % 7 - 3) * 0.05), SV.set(1, f, f)).premultiply(v.mtx); m.matrixWorld.copy(m.matrix); m.matrixWorldNeedsUpdate = false; }); }
    for (let i = n; i < this.lying.length; i++) this.lying[i].visible = false;
  }
  /** The moment the bag changes hands. */
  move({ k, v, id }) {
    const g = this.g, V = g.venues, L = V.load, C = v.cargo || [];
    if (k === 'load') { if (!(V.bag > 0) || C.length >= holds(v)) return false; const b = { id: `${g.myId}.${(this.nk++).toString(36)}${Math.floor(R() * 1e4).toString(36)}`.replace(/[^\w.-]/g, '').slice(0, 24), ...Object.fromEntries(KS.map((q) => [q, Math.round(L[q] || 0)])), room: Math.round(L.room || 0) }; V.bag = 0; this.mine.add(v.uid); this.put(v, [...C, b]); g.hud?.tip('trunk', 'The bag stays in there until somebody takes it out. If you die, it’s gone. At a fence, take the bags out one at a time.'); g.fence?.keepSoon(); return true; }
    const b = C.find((e) => e.id === id); if (!b || V.bag > 0) return false; for (const q of KS) L[q] = b[q] || 0; L.room = b.room; this.took = { id, t: g.time }; this.put(v, C.filter((e) => e !== b), id); g.fence?.keepSoon(); g.sfx?.('cash'); return true;
  }

  // ---------------------------------------------------------------- other players and the next time
  net(m, P) {
    const g = this.g, v = g.vehicles.get(String(m.u || '').slice(0, 48)); if (!v) return; const old = v.cargo || [], now = bags(m.b, holds(v)), T = this.took;
    // two people had a hand on the same bag: one of them has it
    if (T && g.time - T.t < 1.5 && String(P.id) < String(g.myId) && old.length >= now.length && !now.some((b) => b.id === T.id) && m.x === T.id) { this.took = null; g.venues.bag = 0; g.hud?.note(`<b>${esc(P.name)}</b> got to that bag before you.`, 'bag'); return; }
    const mine = this.mine.has(v.uid), was = this.worth(v); v.cargo = now.length ? now : null; if (now.length && v.isParked) g.unpark(v); const d = was - this.worth(v); if (mine && d > 0 && m.x !== 'dead') g.hud?.note(`<b>${esc(P.name)}</b> took ${fmtMoney(d)} out of the ${esc(v.D.name)}.`, 'bag', true); if (!now.length) this.mine.delete(v.uid);
  }
  /** What a new player hears about a vehicle. */
  fit(v, b) { const L = bags(b, holds(v)); v.cargo = L.length ? L : null; }
  save() { return this.cars().filter((v) => v.mode !== 'remote').slice(0, 6).map((v) => ({ i: v.id, k: v.car?.k || 0, c: v.paint, m: v.mods || 0, tu: v.tune || 0, x: Math.round(v.p.x * 10) / 10, y: Math.round((v.p.y - v.body.cg) * 10) / 10, z: Math.round(v.p.z * 10) / 10, a: Math.round(v.yaw * 100) / 100, b: v.cargo })); }
  /** Puts them back where they stood. */
  wake(L) {
    const g = this.g; let n = 0; for (const q of Array.isArray(L) ? L.slice(0, 6) : []) { if (!VEH[q?.i] || ![q.x, q.y, q.z].every(Number.isFinite)) continue; try { for (const o of [...g.vehNear(q.x, q.z, 1)]) if (o.isParked && !o.seats.some(Boolean)) { g.unpark(o); g.dropVehicle(o); } const c = q.k && g.prof.cars.find((e) => e.k === q.k), v = c ? g.life.bring(c, q.x, q.z, +q.a || 0, q.y + 0.05) : g.addVehicle(q.i, q.x, q.z, +q.a || 0, { y: q.y + 0.05, paint: Array.isArray(q.c) ? q.c : undefined, mods: q.m || undefined, tune: q.tu || undefined, owner: g.myId }); v.keep = true; this.fit(v, q.b); if (!v.cargo) continue; this.mine.add(v.uid); this.g.net?.tell({ t: 'tk', u: v.uid, b: v.cargo }); n += this.worth(v); } catch (e) { g.fail(e); } } return n;
  }
}
