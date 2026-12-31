// The bank inside the volcano. A gate with a card reader, two key switches that want turning at almost the same
// time, a round door, and a lake of lava that comes in as soon as that door is open. It is simply there: no job, no
// rank, no marker until somebody has found it. Everybody on the island shares one and the same bank, and once the
// vault has been opened it is flooded for twenty minutes. Who guards it is in cartel.js, who takes part in heist.js:
// it begins when the gate opens or when somebody gets in from the crater.
import * as THREE from 'three';
import { clamp, damp, fmtMoney, fmtTime, TAU } from '../core/util.js';
import { makeBox, addBox, removeBox, groundAt, raycast } from '../world/collide.js';
import { PROPS } from '../world/props.js';
import { G as U, indoors } from '../render/materials.js';
import { TOP, DECK, LAVA, DOOR, GATE, BARRACKS, BALCONY, HALL, VAULT, TERRACE, PAD, LAKE, LOOT, LONG, TH, along, tube, whereIn, inCanal } from '../world/caldera.js';
import { explode, addFire } from '../combat/combat.js';
import { gunModel } from './actor.js';
import { Heist } from './heist.js';
import { Cartel } from './cartel.js';

const V3 = THREE.Vector3, A = new V3(), O = {}, R = Math.random, rr = (a, b) => a + (b - a) * R();
/** Seconds: until an empty place is manned again, between the two keys, for the drill, until the lava is in the hall, until the eruption, until it can be robbed again, until the counting tables fill up. */
const HOLD = 40, WINDOW = 24, DRILL = 95, FLOOD = 62, BLOW = 205, REOPEN = 1260, RESTOCK = 900, THERE = 150, JAMS = [0.21, 0.47, 0.76], RARE = 'last-eruption';
const RACK = { bit: LOOT.length, x: VAULT.x0 + 2.4, z: DOOR.z, y: DECK + 1.3 }, READER = [1355.7, -1715.1], KNOB = [1361.2, -1706.45], TABLES = LOOT.reduce((m, q, i) => (q.k === 'table' ? m | 1 << i : m), 0), WORD = { cashpile: ['cash', 2], goldpile: ['gold', 2.6], gems: ['diamonds', 2.1] };
/** gt gate open since, kc card there since, k0 k1 keys turned at, vd vault open since, dr drill since, dk how far, dj odd: stuck, rs tables full again at. */
const PLACE = {
  id: 'cb', name: 'Banco Caldera', x: 1450, z: -1750, pin: [GATE.x - 4, GATE.z], icon: 'bank', col: '#e2571e', secret: 'caldera', near: 580, far: 720, there: THERE, hold: HOLD, reopen: REOPEN, blow: BLOW, hunt: [5, 3], ahead: { rs: RESTOCK }, hard: 5,
  pay: '$2.7 million each', about: 'The cartel’s own bank, inside Mount Cinder. Somebody has to get through the gate, past everybody on two floors, and find both keys, or bring a very long drill and hold out. Once the vault is open, the lava comes up.', rumour: 'People say something is going on inside the volcano.',
  order: ['gt', 'al', 'kc', 'k0', 'k1', 'vd', 'dr', 'dk', 'dj', 'lt', 'gn', 'wv', 'wt', 'rs', 'go'], mask: ['lt', 'gn'], once: ['vd', 'gt', 'al', 'go'], count: ['dj', 'wv'], part: ['dk'], stir: ['go', 'gt', 'al', 'kc', 'gn', 'dr', 'wv'],
  nocab: 620, bend: [1894, -2214, -1.57], // a turn of the mountain road, 900 metres before the gate
  say: { wait: 'full of lava', busy: 'a crew is in there, the gate is shut', gone: 'You’re out, and the lava takes the rest.', out: 'The gate stays shut for you until they’re done. They could use a driver, though.', back: 'The lava has gone down. <b>Banco Caldera</b> is open for business again.', again: 'It’s over up there. <b>Banco Caldera</b> has new guards, and anybody can try again.', left: 'You left. The gate stays shut for you until this one is over.', cab: 'No cab goes further up Mount Cinder than this. It’s 900 metres to the top.' },
};
/** How far the lava has come up t seconds after the vault was opened. */
const rise = (t) => (t < 10 ? 0 : t < FLOOD ? 2 * (t - 10) / (FLOOD - 10) : Math.min(24, 2 + (t - FLOOD) * 0.27));

export class Caldera extends Heist {
  constructor(g) {
    super(g, PLACE); g.caldera = this; this.gk = this.vk = this.bk = this.tk = 0; this.bombs = []; this.guards = this.cartel = new Cartel(this);
    g.on('blast', (x, y, z, d, rad, by) => { if (!this.on || (by && by.mode === 'remote') || (by?.isMe && this.shutOut)) return; const S = this.S; if (!S.gt && Math.hypot(x - GATE.x, y - TOP - 1.5, (z - GATE.z) * 0.45) < 4.2) { this.set('gt', g.time); this.alarm(); } if (!S.vd && by?.isMe && Math.hypot(x - DOOR.x, y - DECK - 2, z - DOOR.z) < 4) { g.sfx?.('clang', A.set(DOOR.x, DECK + 2, DOOR.z)); g.hud?.note('Not even a scratch. That door wants its <b>two keys</b>, or a very long drill.', 'lock'); this.alarm(); } });
  }
  level() { const S = this.S, t = this.g.time; if (!S.vd) return LAVA; return LAVA + rise(t - S.vd) * clamp((S.vd + REOPEN - t) / 90, 0, 1); }
  there(p) { return Math.hypot(p.x - GATE.x, p.z - GATE.z) < THERE || Math.hypot(p.x - PAD.x0, p.z - DOOR.z) < 90 || this.spot(p); }
  outside() { return [1343, groundAt(1343, -1710, 709.6, 0.5).h, -1710]; }
  where(p) { return whereIn(p.x, p.y + 0.5, p.z, 0.4); }
  begins(p) { return (this.S.gt && this.crowd.length) || this.deep(p.p); }
  /** An open gate makes them nervous. */
  touchy() { return !!this.S.gt; }
  /** The captain has the card on him. */
  fallen(i) { if (i === 0 && !this.S.kc) this.set('kc', this.g.time); }
  /** Where they run to when the lava comes, or null as long as it is dry. */
  danger(a) { return this.level() > a.p.y - 0.6 ? [GATE.x + 6, 707, GATE.z] : null; }

  /** What a change looks and sounds like to those who are there. */
  changed(k, old) {
    const g = this.g, S = this.S, p = g.player; if (k === 'vd' && !old) this.jot(); if (k === 'go' && !old) this.enlist(); if (!this.on || !p) return; const near = !!this.in || this.spot(p.p, 20), say = (html, icon, big) => near && g.hud?.note(html, icon, big), at = (x, y, z) => new V3(x, y, z);
    if (k === 'gt') g.sfx?.('shutter', at(GATE.x, TOP + 3, GATE.z)); else if (k === 'al') { if (near) g.sfx?.('nope'); say('The <b>alarm</b> is on. Nobody here calls the police. They have something worse.', 'bell', true); } else if (k === 'kc') say('The captain dropped his <b>keycard</b>. The reader is on the wall next to the gate.', 'lock');
    else if (k === 'k0' || k === 'k1') { const i = k === 'k0' ? 0 : 1, o = S[i ? 'k0' : 'k1'], K = BALCONY[i].key; g.sfx?.('unlock', at(K[0], 675, K[1])); if (S.vd) return; if (o && Math.abs(o - S[k]) < WINDOW) { if (this.in) this.set('vd', g.time); } else say(`One key is turned. The other one has to follow within <b>${WINDOW} seconds</b>.`, 'lock'); }
    else if (k === 'vd') { g.sfx?.('vault', at(DOOR.x, DECK + 2, DOOR.z)); if (near) g.fx.shake = Math.max(g.fx.shake || 0, 0.7); say('The vault is open, and <b>the lava is coming up</b>. It’s all in there because of that: nobody has ever had the time.', 'bank', true); } else if (k === 'dj') { const D = at(DOOR.x + 0.6, DECK + 1.6, DOOR.z); if (S.dj & 1) { g.sfx?.('clang', D); say('The drill is stuck.', 'lock'); } else g.sfx?.('clunk', D); } else if (k === 'lt') for (let i = 0; i <= RACK.bit; i++) if ((S.lt & ~old) >> i & 1) this.share(i);
  }
  /** Everybody who is inside gets the whole of it. Nobody has to fight over a pile. */
  share(i) {
    const g = this.g, p = g.player, q = LOOT[i]; if (!this.in || this.in === 'tunnel' || p.dead || this.shutOut) return; if (!q) { if (!g.prof.guns[RARE]) { g.life.give(RARE); g.hud?.note('The boss’s own revolver: <b>Last Eruption</b>. No shop has ever seen one.', 'guns', true); g.sfx?.('equip', p.p); } else { g.venues.carry(150000, 'goods') && g.hud?.note('A second one. You take the gold plating: <b>$150,000</b>', 'bag'); } return; }
    g.venues.carry(q.v, { cashpile: 'cash', goldpile: 'gold' }[q.kind] || 'gems') && g.hud?.note(`${{ cashpile: 'Cash', goldpile: 'Gold', gems: 'Diamonds' }[q.kind]}: <b>${fmtMoney(q.v)}</b>${this.crowd.length > 1 ? ' for each of you' : ''}`, 'bag');
  }
  /** On the premises: the station yard, the tunnel or anywhere behind it. */
  spot(p, e = 0) { return p.y < 716 + e && p.y > 655 && ((p.x > 1330 - e && p.x < 1360 && p.z > -1734 - e && p.z < -1692 + e && p.y > 700) || !!whereIn(p.x, p.y + 0.5, p.z, 1)); }
  solid() { return !!raycast(1470, DECK + 6, -1720, 0, 0, 1, 12, true) && !!this.parts.length; }

  // ---------------------------------------------------------------- the parts that move
  build() {
    const g = this.g, S = this.S, M = (this.mat ||= indoors(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }))), add = (geo, x, y, z, yaw = 0, k = 1, mat = M) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; g.scene.add(m); this.parts.push(m); return m; }; this.on = true;
    this.gate = add(PROPS.shutter.hi, GATE.x, TOP, GATE.z, -Math.PI / 2); this.gcol = null; this.gk = S.gt ? 1 : 0; this.back = add(PROPS.shutter.hi, BARRACKS.x, DECK, BARRACKS.z + 0.03, Math.PI); this.back.scale.set(BARRACKS.w, BARRACKS.h, 1); this.bk = 0; this.sea = add(PROPS.shutter.hi, TERRACE.x1 - 0.5, DECK, DOOR.z + 1, Math.PI / 2); this.tk = 0; this.sea.visible = false;
    const side = 2.2, H = (this.door = new THREE.Group()), leaf = new THREE.Mesh(PROPS.vaultdoor.hi, M); leaf.scale.setScalar(1.7); leaf.position.set(side, 0, 0); leaf.castShadow = leaf.receiveShadow = true; H.add(leaf); H.position.set(DOOR.x + 0.9, DECK + 2.1, DOOR.z + side); g.scene.add(H); this.parts.push(H); this.vk = S.vd ? 1 : 0; this.vcol = null; this.piles = LOOT.map((q, i) => add(q.kind === 'gems' ? gems() : PROPS[q.kind].hi, q.x, q.y, q.z, (i * 0.7) % 0.5 - 0.25, q.kind === 'gems' ? 1 : 1.12));
    const box = (w, h, d, col) => { const b = new THREE.BoxGeometry(w, h, d), c = new THREE.Color(col), n = b.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); b.setAttribute('color', new THREE.BufferAttribute(a, 3)); return b; };
    add(box(0.8, 1.05, 0.8, '#2a262b'), RACK.x, DECK + 0.525, RACK.z); add(box(0.86, 0.06, 0.86, '#c99a3c'), RACK.x, DECK + 1.06, RACK.z); this.rcol = addBox(makeBox(RACK.x, RACK.z, 0, 0.42, 0.42, DECK, DECK + 1.1, 'metal')); const q = gunModel(RARE); this.gun = add(q.geo, RACK.x, RACK.y, RACK.z, 0, 1.7, q.mat);
    add(box(0.12, 0.42, 0.3, '#24262a'), READER[0], TOP + 1.32, READER[1]); add(box(0.3, 0.42, 0.12, '#24262a'), KNOB[0], TOP + 1.3, KNOB[1]); this.shut();
  }
  strike() { const g = this.g; this.dim?.remove(); this.dim = null; for (const m of this.parts) { g.scene.remove(m); m.geometry && m.geometry.type === 'BoxGeometry' && m.geometry.dispose(); } this.parts = []; if (this.rig) this.rig = null; for (const k of ['gcol', 'vcol', 'rcol', 'tcol']) if (this[k]) { removeBox(this[k]); this[k] = null; } this.on = this.host = false; this.in = null; this.crowd = []; this.mob = []; this.cartel.clear(); U.uAlarm.value = 0; }
  /** Walls where something is shut. */
  shut() { const no = this.shutOut, g = no || this.gk < 0.45, v = this.vk < 0.5; if (no !== !!this.tcol) { if (no) this.tcol = addBox(makeBox(TERRACE.x1 - 0.4, DOOR.z + 1, 0, 0.22, 14.2, DECK - 1, TERRACE.y1 + 0.5, 'metal')); else { removeBox(this.tcol); this.tcol = null; } } if (g !== !!this.gcol) { if (g) this.gcol = addBox(makeBox(GATE.x, GATE.z, 0, 0.16, 3.85, TOP - 0.5, TOP + TH + 0.3, 'metal')); else { removeBox(this.gcol); this.gcol = null; } } if (v !== !!this.vcol) { if (v) this.vcol = addBox(makeBox(DOOR.x + 0.9, DOOR.z, 0, 0.3, 2.15, DECK, DECK + 4.3, 'metal')); else { removeBox(this.vcol); this.vcol = null; } } }

  always(t, dt, d) { U.uLava.value = this.level(); this.erupt(t, dt, d); }
  inside() { const g = this.g; g.mouth?.sneak(); if (!g.prof.seen.caldera && this.in !== 'pad') this.found(); if (this.in !== 'pad' && this.in !== 'terrace') g.indoor = true; }
  frame(t, dt, p) { this.move(t, dt, p); this.burn(dt, p); this.show(t, p); }
  /** Properly inside, not just on the doorstep. */
  deep(p) { const w = this.in; return w === 'hall' || w === 'vault' || (w === 'terrace' && p.x < TERRACE.x1 - 1.2) || (w === 'tunnel' && tube(p.x, p.z, 6, p.y)?.s > 4.5); }
  found() { const g = this.g; g.prof.seen.caldera = 1; g.prof.save(); g.hud?.postcard('Banco Caldera', 'You were never here'); g.hud?.tip('caldera2', `So that’s where all the money goes. Two key switches, up on the balconies, open the vault. They have to be turned within ${WINDOW} seconds of each other: bring a friend, run like mad, or bring patience and use the drill.`); }
  /** What was on the counting tables stays gone for a while. */
  kept(Q, S) { if (!S.vd) { Q.lt = S.lt & TABLES; Q.rs = S.rs; } }
  work(t, dt) {
    const S = this.S; if (S.rs && t > S.rs) { S.lt &= ~TABLES; S.rs = 0; }
    if (this.host && S.dr && !S.vd && !(S.dj & 1)) { const k = this.dk = Math.max(this.dkN === S.n ? this.dk || 0 : 0, S.dk) + dt / DRILL; this.dkN = S.n; const j = JAMS[S.dj >> 1]; if (j && k > j) { this.set('dk', +k.toFixed(3)); this.set('dj', S.dj + 1); } else if (k >= 1) this.set('vd', t); else if ((this.dkT = (this.dkT || 0) - dt) <= 0) { this.dkT = 0.8; this.set('dk', +k.toFixed(3)); } }
  }
  move(t, dt, p) {
    const S = this.S, g = this.g, cold = S.vd && t > S.vd + BLOW + 20, no = this.shutOut, by = no && this.crowd.some((a) => Math.hypot(a.p.x - GATE.x, a.p.z - GATE.z) < 13 && a.p.y > 700); this.gk = clamp(this.gk + (S.gt && !(cold && !this.in) && (!no || by) ? dt / 2.6 : -dt / 2.6), 0, 1); this.tk = clamp(this.tk + (no ? dt : -dt) / 1.8, 0, 1); this.sea.visible = this.tk > 0.01; if (this.sea.visible) { const k = this.tk * this.tk * (3 - 2 * this.tk); this.sea.scale.set(28, 8 * k + 0.05, 1); this.sea.position.y = DECK + 8 * (1 - k); } const e = this.gk * this.gk * (3 - 2 * this.gk); this.gate.scale.set(7.6, 5.25 * (1 - e) + 0.12, 1); this.gate.position.y = TOP + 5.25 * e; this.gate.visible = e < 0.99;
    this.vk = damp(this.vk, S.vd ? 1 : 0, 0.8, S.vd && t - S.vd < 1.4 ? 0 : dt); this.door.rotation.y = Math.PI / 2 - this.vk * 1.95; this.door.children[0].rotation.z = S.vd ? clamp((t - S.vd) / 1.4, 0, 1) * 2.6 : 0; const b = S.wv && t - S.wt < 7 ? 1 : 0; this.bk = clamp(this.bk + (b ? dt / 0.7 : -dt / 2), 0, 1); this.back.scale.y = BARRACKS.h * (1 - this.bk) + 0.05; this.back.position.y = DECK + BARRACKS.h * this.bk; this.shut();
    if (b && t - S.wt < 1.2 && R() < dt * 26) g.fx.p(0, BARRACKS.x + rr(-1.5, 1.5), DECK + rr(0.3, 2.4), BARRACKS.z - rr(0.4, 1.6), 0, 0.4, -1.4, 1.8, 0.7, 2.4, 0.5, 0.3, 0.26, 0.6, { drag: 0.8 });
    const near = p.p.x > 1420 && p.p.y < 690, y = t * 0.8; for (let i = 0; i < this.piles.length; i++) this.piles[i].visible = near && !(S.lt >> i & 1); this.gun.visible = near && !(S.lt >> RACK.bit & 1); this.gun.rotation.y = y; this.gun.position.y = RACK.y + Math.sin(y * 1.7) * 0.03;
    if (S.dr && !S.vd) this.drill(dt, t); else if (this.rig) { g.scene.remove(this.rig); this.parts.splice(this.parts.indexOf(this.rig), 1); this.rig = null; }
  }
  drill(dt, t) {
    const g = this.g, x = DOOR.x + 1.75, y = DECK + 1.75; if (!this.rig) { const m = (this.rig = new THREE.Group()), M = (geo, col, a, b, c, rz = 0) => { const q = new THREE.Mesh(geo, indoors(new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.4 }))); q.position.set(a, b, c); q.rotation.z = rz; q.castShadow = true; m.add(q); }; M(new THREE.BoxGeometry(0.62, 0.36, 0.34), '#ff7a1a', 0.35, 0, 0); M(new THREE.CylinderGeometry(0.06, 0.035, 0.5, 8), '#c3c8cb', -0.12, 0, 0, Math.PI / 2); M(new THREE.BoxGeometry(0.34, 0.1, 0.1), '#17181b', 0.35, 0.22, 0); for (const k of [-1, 1]) M(new THREE.BoxGeometry(0.06, 1.75, 0.06), '#3b4147', 0.36, -0.86, k * 0.4); m.position.set(x, y, DOOR.z); g.scene.add(m); this.parts.push(m); }
    if (this.S.dj & 1) { if (R() < dt * 5) g.fx.p(0, x + 0.2, y + 0.2, DOOR.z, 0, 0.7, 0, 1.6, 0.15, 0.8, 0.3, 0.3, 0.32, 0.6, {}); return; } g.venues.drills.push({ x, y, z: DOOR.z }); this.rig.position.y = y + Math.sin(t * 90) * 0.004; if (R() < dt * 26) g.fx.sparks(DOOR.x + 1.3, y, DOOR.z, 2, 1, 0.4, 0, 0.6);
  }

  // ---------------------------------------------------------------- lava
  /** Is this point in the lava? */
  wet(p, lv) { if (p.y > lv + 0.03 || p.y < 655) return false; if (Math.hypot(p.x - LAKE.x, p.z - LAKE.z) < LAKE.r + Math.max(0, lv - LAVA) * 2) return true; const w = whereIn(p.x, p.y + 0.3, p.z, 0.4); return !!w && w !== 'pad'; }
  burn(dt, p) {
    const g = this.g, lv = this.level(), fx = g.fx; if (Math.hypot(p.p.x - 1540, p.p.z + 1750) > 420) return; for (const a of g.actors.values()) { if (a.mode === 'remote' || a.dead || a.p.y > lv + 0.05 || a.p.x < 1354) continue; if (a.veh ? !this.wet(a.veh.p, lv) : !this.wet(a.p, lv)) continue; a.burnT = 1.2; a.hurt((a.isMe ? 62 : 90) * dt, null, 'lava'); if (R() < dt * 20) fx.p(3, a.p.x + rr(-0.4, 0.4), a.p.y + rr(0.2, 1.5), a.p.z + rr(-0.4, 0.4), 0, 2.4, 0, 0.6, 0.7, 0.2, 1, 1, 1, 1, { add: 1 }); }
    for (const v of g.vehicles.values()) { if (v.mode === 'remote' || v.dead || v.p.x < 1354) continue; A.copy(v.p); A.y -= v.body.cg - 0.15; if (this.wet(A, lv)) { v.damage(1100 * dt, v.lastHit, 'fire'); if (R() < dt * 30) fx.p(3, v.p.x + rr(-1.4, 1.4), v.p.y, v.p.z + rr(-1.4, 1.4), 0, 4, 0, 0.8, 1.4, 0.4, 1, 1, 1, 1, { add: 1 }); } }
    // eyes under the surface see nothing but the lava itself
    const cp = g.camPos, dive = lv > LAVA + 0.5 && cp.y < lv + 0.25 && this.wet(cp, lv + 0.25); if (dive !== !!this.dim) { this.dim ? (this.dim.remove(), (this.dim = null)) : (this.dim = document.createElement('div')); if (dive) { this.dim.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 40%,#ffb52e,#e2420f 45%,#5a0f06)'; g.r?.domElement ? g.r.domElement.after(this.dim) : g.el.prepend(this.dim); } }
    // bubbles and sparks where it lies, embers in the air
    if (this.in || g.camPos.y < 700) { const n = lv > DECK - 0.4 ? 26 : 12; if (R() < dt * n) { const c = g.camPos, q = R() * TAU, r = 5 + R() * 34, x = c.x + Math.cos(q) * r, z = c.z + Math.sin(q) * r; A.set(x, lv - 0.3, z); const hall = x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1; if (hall ? inCanal(x, z) || lv > DECK : this.wet(A, lv)) { fx.glow(x, lv + 0.1, z, 1.2 + R(), 3, 0.9, 0.2, 0.9); for (let i = 0; i < 4; i++) fx.p(1, x, lv + 0.1, z, rr(-1, 1), rr(2, 5), rr(-1, 1), rr(0.6, 1.5), 0.14, 0.03, 3, 1.1, 0.25, 1, { add: 1, grav: 4, drag: 0.3 }); } } }
  }
  /** The mountain has had enough: first dust from the ceiling, then the real thing, for the whole island to see. */
  erupt(t, dt, d) {
    const S = this.S, g = this.g, fx = g.fx, p = g.player, e = S.vd ? t - S.vd : -1; if (e > 0 && e < BLOW && this.in && (this.rum = (this.rum ?? 4) - dt) <= 0) { this.rum = rr(2.5, 7) * (1.15 - e / BLOW * 0.7); fx.shake = Math.max(fx.shake || 0, 0.2 + e / BLOW * 0.4); g.audio?.play?.('boom', { vol: 0.25 + e / BLOW * 0.3, rate: 0.4 }); for (let i = 0; i < 5; i++) { const x = p.p.x + rr(-9, 9), z = p.p.z + rr(-9, 9), w = whereIn(x, p.p.y + 1, z); if (w) fx.p(6, x, p.p.y + rr(3.5, 5), z, 0, -1, 0, 1.6, 0.16, 0.12, 0.3, 0.24, 0.22, 1, { grav: 9, hit: 1 }); if (w) fx.p(0, x, p.p.y + 4.4, z, 0, -0.8, 0, 2.6, 0.5, 2.2, 0.5, 0.42, 0.38, 0.35, {}); } }
    e >= BLOW - 1 && e < BLOW + 45 ? this.blow(t, dt, e - BLOW, d) : (this.blew = false); this.bombs = this.bombs.filter((b) => { b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); if (b.p.distanceTo(g.camPos) < 1500) { fx.p(3, b.p.x, b.p.y, b.p.z, rr(-1, 1), rr(-1, 1), rr(-1, 1), 0.7, b.k * 2.4, b.k * 0.6, 1, 1, 1, 1, { add: 1 }); if (R() < 0.5) fx.p(0, b.p.x, b.p.y, b.p.z, 0, 0, 0, 2.6, b.k, b.k * 4, 0.2, 0.17, 0.16, 0.5, {}); } if (b.v.y > 0 || b.p.y > groundAt(b.p.x, b.p.z, 1e9).h) return b.p.y > -5; explode(g, b.p.x, b.p.y + 0.4, b.p.z, 60, 5, null, { quiet: true }); if (b.near) addFire(g, b.p.x, groundAt(b.p.x, b.p.z, 1e9).h, b.p.z, 1.8, 9, null); return false; });
  }
  blow(t, dt, e, d) {
    const g = this.g, fx = g.fx, p = g.player, x = LAKE.x, z = LAKE.z, y = this.level(); if (!this.blew && e >= 0) { this.blew = true; g.hud?.note('<b>Mount Cinder is erupting.</b> Probably fine.', 'fire', true); g.audio?.play?.('boom', { vol: clamp(1.4 - d / 5000, 0.35, 1.2), rate: 0.32, delay: Math.min(6, d / 700) }); g.audio?.play?.('boom', { vol: clamp(1.1 - d / 5000, 0.25, 1), rate: 0.5, delay: Math.min(6, d / 700) + 0.5 }); if (this.in && !p.dead) { explode(g, p.p.x - 1.5, p.p.y + 0.5, p.p.z, 90, 9, null, { quiet: true }); p.burnT = 4; } if (this.on && this.S.gt) for (let i = 0; i < 26; i++) fx.p(3, GATE.x - 1, TOP + rr(0.5, 4.5), GATE.z + rr(-3, 3), rr(-34, -12), rr(-1, 6), rr(-5, 5), rr(0.7, 1.5), 1.5, 5, 1, 1, 1, 1, { add: 1, drag: 1 }); }
    const k = e < 0 ? 0.3 : clamp(1 - e / 44, 0, 1); fx.shake = Math.max(fx.shake || 0, k * clamp(1.2 - d / 1600, 0, 0.8)); // big enough to be seen from the other end of the island
    const many = (f) => { f *= dt; return Math.floor(f) + (R() < f % 1 ? 1 : 0); }; for (let i = many(30 * k); i > 0; i--) { const q = R() * TAU, r = R() * 45, u = 45 + R() * 115 * k; fx.p(3, x + Math.cos(q) * r, y + 6, z + Math.sin(q) * r, Math.cos(q) * u * 0.2, u, Math.sin(q) * u * 0.2, rr(2.6, 5.4), rr(24, 46), rr(8, 16), 1, 1, 1, 1, { add: 1, grav: 14, drag: 0.05, vr: rr(-0.4, 0.4) }); } if (e > 0) for (let i = many(6.5 * k + 0.6); i > 0; i--) fx.p(0, x + rr(-40, 40), y + rr(30, 150), z + rr(-40, 40), rr(-4, 4), rr(26, 54), rr(-4, 4), rr(11, 18), rr(60, 95), rr(190, 320), 0.17, 0.14, 0.14, 0.8, { drag: 0.05, wind: 1.5, vr: rr(-0.12, 0.12) }); for (let i = many(5 * k); i > 0; i--) fx.p(1, x + rr(-50, 50), y + rr(20, 60), z + rr(-50, 50), 0, rr(20, 60), 0, rr(2, 3.4), rr(170, 260), rr(240, 380), 1.5, 0.46, 0.1, 0.5, { add: 1, drag: 0.1 });
    if (R() < dt * 6) fx.light(x, y + 60, z, 1, 0.42, 0.12, 900 * k, 0.35); this.bmT = (this.bmT || 0) - dt; if (e > 0 && e < 30 && d < 1300 && this.bmT <= 0 && this.bombs.length < 12) { this.bmT = rr(0.35, 1.1); const aim = d < 1000 && R() < 0.4, q = R() * TAU, r = aim ? 10 + R() * 55 : 0, tx = aim ? p.p.x + Math.cos(q) * r : x + Math.cos(q) * rr(180, 760), tz = aim ? p.p.z + Math.sin(q) * r : z + Math.sin(q) * rr(180, 760), T = rr(7, 10), gy = groundAt(tx, tz, 1e9).h; this.bombs.push({ k: rr(0.7, 1.7), near: aim, p: new V3(x, y + 10, z), v: new V3((tx - x) / T, (gy - y - 10) / T + 6.5 * T, (tz - z) / T) }); }
  }
  /** Lamps on the reader and the switches, the bells, the light that turns red. */
  show(t, p) {
    const S = this.S, g = this.g, fx = g.fx, al = S.al || (S.vd && t < S.vd + BLOW); U.uAlarm.value = damp(U.uAlarm.value, al ? 1 : 0, 3, 0.016); const blink = (t * 3 | 0) & 1; if (Math.hypot(p.p.x - GATE.x, p.p.z - GATE.z) < 40 && p.p.y > 695) { const ok = S.gt || S.kc; fx.glow(READER[0] - 0.09, TOP + 1.42, READER[1], 0.16, ok ? 0.3 : 3, ok ? 3 : 0.3, 0.3, 1); fx.glow(KNOB[0], TOP + 1.4, KNOB[1] - 0.09, 0.16, 0.3, 3, 0.6, 1); }
    if (p.p.y < 692) BALCONY.forEach((b, i) => { const on = S.vd || t - S['k' + i] < WINDOW, w = !S.vd && t - S['k' + (1 - i)] < WINDOW; if (on || !w || blink) fx.glow(b.key[0], 675.35, b.key[1] + (i ? -0.24 : 0.24), w && !on ? 0.5 : 0.24, on ? 0.3 : w ? 3 : 2.4, on ? 3 : w ? 2 : 0.4, 0.3, 1); });
    if (al && (this.in || this.spot(p.p))) { const q = tube(p.p.x, p.p.z, 6, p.p.y); if (this.in === 'tunnel' && q) { along(clamp(q.s + 12, 4, LONG), O); g.venues.bells.push({ x: O.x, y: O.y + 4.6, z: O.z, r: null }); } else g.venues.bells.push({ x: 1490, y: 680, z: -1750, r: null }); }
  }
  /** The one clock that matters, for those inside. */
  told(t) {
    const S = this.S, g = this.g; let h = ''; if (this.in && !g.jobs?.cur) { const e = S.vd ? t - S.vd : 0; if (S.vd && e < FLOOD) h = `<h4>Lava in the hall</h4><div class="big">${fmtTime(FLOOD - e)}</div>`; else if (S.vd && e < BLOW) h = `<h4>Get out</h4><div class="big">${fmtTime(BLOW - e)}</div>`; else if (!S.vd) { const k = Math.max(S.k0, S.k1), l = WINDOW - (t - k); if (k && l > 0) h = `<h4>${S.k0 > S.k1 ? 'South-east' : 'North-west'} balcony</h4><div class="big">${fmtTime(l)}</div>`; } } this.side(h);
  }

  // ---------------------------------------------------------------- hands on
  offer(p) {
    if (!this.on || !this.spot(p.p, 4)) return null; const g = this.g, S = this.S, t = g.time, y = p.p.y, near = (a, b, h, r) => Math.abs(h - y) < 1.7 && Math.hypot(a - p.p.x, b - p.p.z) < r, mk = (...a) => this.act(...a);
    if (near(READER[0] - 0.5, READER[1], TOP, 1.5)) { const at = [READER[0], TOP + 1.3, READER[1]], w = this.wait(); if (w) return mk('hot', `The gate glows red. Too hot for another ${Math.ceil(w / 60)} minutes`, 0, at, () => {}); if (this.shutOut) return mk('no', this.locked(), 0, at, () => {}); if (S.gt) return null; const n = g.net?.on ? this.ready() : 0, all = n > 1 ? `. ${n} of you are here, nobody can follow later` : ''; if (S.kc) return mk('card', `Hold [use] to use the captain’s keycard${all}`, 0.9, at, () => { this.set('gt', g.time); g.sfx?.('unlock', p.p); }); return mk('wire', `Hold [use] to hotwire the gate. They will notice. The captain has a card${all}`, 10, at, () => { this.set('gt', g.time); this.alarm(); }, { half: () => this.cartel.men.forEach((a) => { if (a.mode !== 'remote' && a.ai?.post < 3) { a.ai.foe = p; this.cartel.rouse(a); } }) }); }
    if (near(KNOB[0], KNOB[1] - 0.6, TOP, 1.5) && !S.gt && this.in) return mk('knob', '[use] Open the gate', 0, [KNOB[0], TOP + 1.3, KNOB[1]], () => this.set('gt', g.time)); if (this.shutOut) return y < 690 && this.in === 'pad' && p.p.x < TERRACE.x1 + 2.6 ? mk('no', this.locked(), 0, [TERRACE.x1, DECK + 1.6, p.p.z], () => {}) : null; if (y > 690 || !this.in) return null;
    for (let i = 0; i < 2; i++) { const b = BALCONY[i]; if (S.vd || !near(b.key[0], b.key[1] + (i ? -0.7 : 0.7), b.y, 1.5)) continue; const at = [b.key[0], b.y + 1, b.key[1]], a = WINDOW - (t - S['k' + i]), o = WINDOW - (t - S['k' + (1 - i)]); if (a > 0) return mk('k', `This one is turned. ${Math.ceil(a)} seconds left for the other one`, 0, at, () => {}); return mk('key' + i, o > 0 ? 'Hold [use] to turn the second key' : `Hold [use] to turn the key. The other one has to follow within ${WINDOW} seconds`, 1.2, at, () => { this.alarm(); this.set('k' + i, g.time); }); }
    if (!S.vd && near(DOOR.x + 2.2, DOOR.z, DECK, 1.9)) { const at = [DOOR.x, DECK + 1.6, DOOR.z]; if (!S.dr) return mk('drill', 'Two keys up on the balconies open this. Or hold [use] to set up a drill', 2.6, at, () => { this.alarm(); this.set('dr', g.time); g.sfx?.('clang', p.p); }); if (S.dj & 1) return mk('jam', 'The drill is stuck. Hold [use] to free it', 1.8, at, () => this.set('dj', S.dj + 1)); return mk('dk', `The drill is through ${Math.round(S.dk * 100)}% of the door`, 0, at, () => {}); }
    const open = S.vd && t > S.vd + 2; let b = null, bd = 9; LOOT.forEach((q, i) => { if (S.lt >> i & 1 || (q.k === 'vault' && !open) || !near(q.sx, q.sz, DECK, 1.35)) return; const d = Math.hypot(q.sx - p.p.x, q.sz - p.p.z); if (d < bd) { bd = d; b = i; } }); if (b !== null) { const q = LOOT[b], [w, T] = WORD[q.kind]; return mk('l' + b, `Hold [use] to take the ${w}`, q.k === 'table' ? 1.7 : T, [q.x, q.y, q.z], () => this.take(b)); }
    if (open && !(S.lt >> RACK.bit & 1) && near(RACK.x + 0.9, RACK.z, DECK, 1.3)) return mk('rack', 'Hold [use] to take the golden revolver', 1.4, [RACK.x, RACK.y, RACK.z], () => this.take(RACK.bit)); return null;
  }
  /** Why it stays shut. */
  locked() { const n = this.still(), me = this.role(this.g.player) === 2; return n ? `${me ? 'You’re out of this one' : 'It has begun without you'}. ${n} still in there` : 'Bolted from the inside. They need a moment to clean up'; }
  take(i) { const S = this.S; if (S.lt >> i & 1) return; this.alarm(); if (i < RACK.bit && LOOT[i].k === 'table' && !S.rs) this.set('rs', this.g.time + RESTOCK); this.set('lt', 1 << i); }
}

/** A tray of cut stones. */
let GEMS = null;
export function gems() {
  if (GEMS) return GEMS; const P = [], N = [], C = [], tri = (a, b, c, k) => { const u = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const q of [a, b, c]) { P.push(q.x, q.y, q.z); N.push(u.x, u.y, u.z); C.push(k.r, k.g, k.b); } }, T = ['#dff6ff', '#7fe0ff', '#ff5c8a', '#5dffb0', '#fff0b0', '#c89bff'].map((c) => new THREE.Color(c));
  const box = new THREE.BoxGeometry(0.62, 0.05, 0.44).toNonIndexed(), q = box.attributes.position, k0 = new THREE.Color('#1c1420'); for (let i = 0; i < q.count; i += 3) tri(...[0, 1, 2].map((j) => new V3(q.getX(i + j), q.getY(i + j) + 0.025, q.getZ(i + j))), k0);
  for (let n = 0; n < 17; n++) { const s = 0.045 + (n * 37 % 11) / 11 * 0.05, a = n * 2.4, r = 0.03 + Math.sqrt(n / 17) * 0.2, c = new V3(Math.cos(a) * r * 1.25, 0.05 + s * 0.8 + (n < 5 ? 0.09 : 0), Math.sin(a) * r * 0.85), k = T[n % T.length], ring = (y, m, o) => Array.from({ length: 6 }, (_, i) => new V3(c.x + Math.cos(i / 6 * TAU + o) * s * m, c.y + y * s, c.z + Math.sin(i / 6 * TAU + o) * s * m)), t = ring(0.55, 0.6, a), g = ring(0.15, 1, a), tip = new V3(c.x, c.y - s * 0.9, c.z), top = new V3(c.x, c.y + s * 0.55, c.z); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, b = k.clone().multiplyScalar(0.8 + (i % 3) * 0.25); tri(top, t[j], t[i], k); tri(t[i], t[j], g[j], b); tri(t[i], g[j], g[i], b); tri(g[i], g[j], tip, b.clone().multiplyScalar(0.7)); } }
  GEMS = new THREE.BufferGeometry(); GEMS.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); GEMS.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); GEMS.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return GEMS;
}
