// Deepwell Nine. It stands off the beach for everybody to see, and what hangs on its cable is not a drill but eight
// pallets of gold. One gets there by boat, by swimming, on a parachute, or in a helicopter that comes in lower than
// the radar looks. Then: start the winch, keep it running while every hired gun on the platform wants it stopped,
// take what comes up, and be gone before the charges on the legs are. It sinks, and twenty minutes later somebody has
// raised it again. Who takes part: heist.js. What it looks like and where everything is: world/platform.js.
import * as THREE from 'three';
import { clamp, damp, angleDiff, fmtMoney, fmtTime, TAU } from '../core/util.js';
import { RIG, L0, L1, L2, L3, L4, HELI, POOL, TOWER, DRUM, LEVER, BREAKER, RADAR, FLAK, FLARE, DECK5, BERTH, CAGE, GOLD, STAND, LOCKER, DEEP, on, from, Cage, turret } from '../world/platform.js';
import { M } from '../render/materials.js';
import { PROPS } from '../world/props.js';
import { JETTIES } from '../world/roadside.js';
import { explode, addFire } from '../combat/combat.js';
import { gunModel } from './actor.js';
import { Heist } from './heist.js';
import { Guards, Walk } from './guards.js';
import { steerTo, hoverTo } from './npc.js';

const V3 = THREE.Vector3, A = new V3(), B = new V3(), O = {}, R = Math.random, rr = (a, b) => a + (b - a) * R(), RARE = 'deep-six';
/** Seconds: for the winch, until it goes down after the cage is up, how long going down takes, until it stands there again, and how long before that it comes back up. */
const LIFT = 110, SINK = 165, DOWN = 45, REOPEN = 1260, RAISE = 50;
/** How far the winch gets before a breaker goes, metres the guns reach, and how low one has to fly not to be seen. */
const TRIPS = [0.3, 0.66], REACH = 430, LOW = 15, VALUE = 380000, SPARE = 220000, GUNBIT = GOLD.length, LOCKBIT = GOLD.length + 1, SIDE = ['north', 'south'];
/** Where the charges are: seconds after the cage is up, x, y, z, how far they reach. */
const CHARGES = [[14, 19, L1 + 1, -9.4, 7], [23, -21, L1 + 1, 12.6, 7], [32, -23, L2 + 1.4, 10.4, 8], [42, -2.6, L1 + 2, 12, 10], [52, 24, L2 + 2, 8, 8], [61, 4, L2 + 1, -17, 7], [70, -18.4, L2 + 1, 0, 7], [79, 12, L1 + 1, 3, 8], [88, -14, L2 + 1, -7, 6], [98, -8, L2 + 1, 6.2, 7], [102.4, -22, L2 + 1, 11, 11], [112, 8, L2 + 1, 8, 8], [122, -4, L1 + 1, -9, 9], [131, 21, L3 + 1, -3, 7], [139, -8, L2 + 1, 14, 9], [147, 23, HELI + 1, -14, 10], [155, 14, L1 + 1, -14, 8], [161, 0, L2 + 1, 0, 12], [165, -21, 3, -13, 10], [165.5, 21, 3, 13, 10], [166.2, 21, 3, -13, 10], [167, -21, 3, 13, 10]], FALL = 98.6;
/** al alarm since, rd radar off since, fk guns wrecked, wc winch started at, br odd: a breaker is out, dk how far the cage is, vd the cage is up since. */
const PLACE = {
  id: 'rg', name: 'Deepwell Nine', x: RIG.x, z: RIG.z, pin: [RIG.x, RIG.z], icon: 'rig', col: '#f0b429', near: 470, far: 600, there: 300, hold: 45, blow: SINK + DOWN, reopen: REOPEN, hunt: [5, 3], hard: 4,
  pay: '$3.3 million each', about: 'A drilling platform that has never sold a barrel. What hangs on its cable is gold. Get out there by boat, or fly in below 15 metres. Start the winch, keep it running for two minutes while every hired gun on board wants it stopped, take what comes up, and be gone before the charges on the legs are.',
  order: ['al', 'rd', 'fk', 'wc', 'br', 'dk', 'vd', 'lt', 'gn', 'wv', 'wt', 'go'], mask: ['fk', 'lt', 'gn'], once: ['al', 'rd', 'wc', 'vd', 'go'], count: ['br', 'wv'], part: ['dk'], stir: ['go', 'al', 'rd', 'fk', 'wc', 'gn', 'wv'],
  nocab: 640, bend: [-868, 5034, 0],
  say: { wait: 'at the bottom of the sea', busy: 'a crew is on board', gone: 'You’re out, and Deepwell Nine is on its way to the bottom.', out: 'Nobody else gets on board until they’re done. They could use somebody in a boat, though.', back: 'They’ve raised <b>Deepwell Nine</b> again, and there is something on the cable.', again: 'It’s over out there. <b>Deepwell Nine</b> has new people on every deck, and anybody can try again.', left: 'You left. Nobody lets you back on board until this one is over.', cab: 'No cab swims. The platform is six hundred metres that way.', only: 'Only the crew that was here when it began gets on board.' },
};
/** How much lower than built it stands, t seconds after the cage came up. */
const depth = (t) => (t < SINK ? 0 : t < SINK + DOWN ? -64 * Math.pow((t - SINK) / DOWN, 1.7) : t < REOPEN - RAISE ? -64 : -64 * Math.pow(clamp((REOPEN - t) / RAISE, 0, 1), 1.3));
const post = (k, x, y, z, a, o) => { const q = on([x, y, z]); return { k, x: q.x, y, z: q.z, yaw: a - RIG.ang, ...o }; }, N = Math.PI, W = -Math.PI / 2, E = Math.PI / 2;
export const POSTS = [
  post('merc', 7, L0, -24.4, N, { front: 1 }), post('merc', 21.4, L0, -20.6, N * 1.1, { front: 1 }),
  post('merc', 8.4, L1, -13.6, N, { hold: 1 }), post('merc', -17, L1, -4.4, W), post('merc', 1, L1, 14.7, N), post('crew', 22.6, L1, 9, W), post('merc', -22.8, L1, 14.2, E),
  post('crew', 6.8, L2, 3.4, N, { hold: 1 }), post('merc', -20.4, L2, -7, 0), post('merc', 3.6, L2, 9.6, N, { hold: 1 }), post('heavy', -15.4, L2, 7.8, N * 0.8, { hold: 1 }), post('merc', 19, L2, 8.4, W), post('merc', 24, L2, -1.4, W), post('merc', -4, L2, -10.6, N, { hold: 1 }),
  post('merc', 26.6, L3, -5.2, 0, { hold: 1 }), post('skipper', 22, L4, -12, W, { hold: 1 }), post('merc', 13.1, L4, -9.6, W, { hold: 2 }), post('sniper', 16.4, HELI, -7.4, W * 0.7, { hold: 2 }), post('sniper', 28.4, HELI, -20.6, N, { hold: 2 }),
];
const KIND = {
  skipper: { look: 'merc', hp: 200, armor: 100, guns: ['barn-burner'], acc: 0.42, speed: 4.2, range: 34, react: 0.5 },
  merc: { hp: 125, armor: 45, guns: ['boarding-party', 'starling', 'barnacle-deck-rifle', 'marine-boarding-12'], acc: 0.38, speed: 4.7, range: 28, react: 0.55 },
  crew: { look: 'merc', hp: 145, armor: 90, guns: ['halberd-regular', 'halberd-pdw', 'marine-boarding-12'], acc: 0.45, speed: 5.1, range: 28, react: 0.42 },
  sniper: { look: 'merc', hp: 120, armor: 60, guns: ['kestrel-dmr'], acc: 0.54, speed: 4.4, range: 110, react: 1.1 },
  heavy: { look: 'merc', hp: 270, armor: 100, guns: ['deckhand-s-lament'], acc: 0.34, speed: 3.6, range: 36, react: 0.7 },
};

export class Rig extends Heist {
  constructor(g) {
    super(g, PLACE); g.rigger = this; g.on('blips', (L) => { for (const [x, z] of JETTIES) L.push({ x, z, icon: 'boat', col: '#7fd1ff', label: 'Boats', edge: false }); }); this.ck = 0; this.bt = null; this.guards = new Mercs(this); this.aim = [0, 0].map(() => ({ yaw: 0, up: 0.5, t: 0, n: 0 }));
    g.on('blast', (x, y, z, d, rad, by) => { if (!this.on || (by && by.mode === 'remote') || (by?.isMe && this.shutOut)) return; FLAK.forEach((q, i) => { on(q, A); if (!(this.S.fk >> i & 1) && Math.hypot(A.x - x, A.y + 1 - y, A.z - z) < Math.min(5, rad * 0.75)) { this.set('fk', 1 << i); if (by?.isMe) this.alarm(); } }); });
    g.on('blips', (L) => { if (!this.on || !this.in || this.shutOut || g.player.dead) return; const S = this.S, put = (q, icon, label, col = '#ffd23f') => { on(q, A); L.push({ x: A.x, z: A.z, icon, col, label, edge: true }); }; if (S.vd) return; if (!S.wc) put(LEVER, 'target', 'The winch'); else if (S.br & 1) put(BREAKER[S.br >> 1], 'gear', `The ${SIDE[S.br >> 1]} breaker, lower deck`, '#ff5a36'); if (!S.rd && S.fk !== 3) put(RADAR, 'eye', 'Radar, in the control room', '#7fd1ff'); });
  }
  /** How much lower than built it stands now. */
  sunk() { const S = this.S; return S.vd ? depth(this.g.time - S.vd) : 0; }
  /** Its rectangle on the map, with the landing, at any height that matters. */
  spot(p, e = 0) { from(p, O); return p.y < 62 + e && p.y > -9 - e && O.x > -33 - e && O.x < 33 + e && O.z > -34 - e && O.z < 26 + e; }
  where(p) { from(p, O); const y = p.y - this.g.world.rig.y; if (this.g.world.rig.y < -20 || p.y < 0.1 || Math.abs(O.x) > 33 || O.z < -27.6 || O.z > 23 || y > HELI + 5) return null; return y < L1 - 1.5 ? 'landing' : y < L2 - 1 ? 'low' : y < L3 - 1 ? 'main' : y < HELI - 1 ? 'house' : 'top'; }
  /** Past the landing. */
  deep(p) { const w = this.where(p); return !!w && w !== 'landing'; }
  begins(p) { return this.deep(p.p) || (!!this.S.al && this.crowd.length > 0); }
  outside() { on([7, L0, -23], A); return [A.x, L0 + 0.1, A.z]; }
  /** When it goes down, everybody runs for the boats. */
  danger() { const S = this.S; if (!S.vd || this.g.time - S.vd < SINK - 26) return null; on([13, L0, -24], B); return [B.x, L0, B.z]; }
  touchy(b) { return !!b.veh && b.p.y > 3; }

  // ---------------------------------------------------------------- what everybody sees and hears of it
  changed(k, old) {
    const g = this.g, S = this.S, p = g.player; if (k === 'vd' && !old) this.jot(); if (k === 'go' && !old) this.enlist(); if (!this.on || !p) return; const near = !!this.in || this.spot(p.p, 60), say = (html, icon, big) => near && g.hud?.note(html, icon, big), at = (q) => on(q, new V3());
    if (k === 'al') { if (near) g.sfx?.('nope'); say('<b>Boarders!</b> The alarm is on. This far out nobody calls the police. They have their own helicopters.', 'bell', true); } else if (k === 'rd') { g.sfx?.('unlock', at(RADAR)); say('The radar is off. The big guns outside don’t see a thing any more.', 'eye', true); } else if (k === 'fk') FLAK.forEach((q, i) => { if ((S.fk & ~old) >> i & 1) { at(q); on(q, A); g.fx.boom(A.x, A.y + 1.2, A.z, 1); g.sfx?.('boom', A.clone(), 0.8); say(S.fk === 3 ? 'Both guns are scrap. The sky is open.' : 'One gun down, one to go.', 'target'); } });
    else if (k === 'wc') { g.sfx?.('clunk', at(LEVER)); say('The winch is running, and every deck can hear it. Whatever is down there takes <b>two minutes</b> to come up.', 'rig', true); this.alarm(); } else if (k === 'br') { const i = (S.br - 1) >> 1, q = at(BREAKER[clamp(i, 0, 1)]); if (S.br & 1) { g.sfx?.('zap', q); g.fx.sparks(q.x, q.y + 1.5, q.z, 30); say(`The winch has stopped. The <b>${SIDE[i]} breaker</b> is out, down on the lower deck.`, 'gear', true); } else { g.sfx?.('clunk', q); say('Power is back. The winch is running again.', 'gear'); } }
    else if (k === 'vd') { g.sfx?.('vault', at([TOWER.x, L2 + 1, 0])); if (near) g.fx.shake = Math.max(g.fx.shake || 0, 0.5); say(`It’s up: <b>eight pallets of gold</b>. And somebody just armed the charges on the legs. If they can’t have it, nobody can. <b>2:45</b> until she goes down.`, 'rig', true); } else if (k === 'lt') for (let i = 0; i <= LOCKBIT; i++) if ((S.lt & ~old) >> i & 1) this.share(i);
  }
  /** Everybody of the crew who is on board gets the whole of it. */
  share(i) {
    const g = this.g, p = g.player; if (!this.in || p.dead || this.shutOut) return; if (i === GUNBIT) { if (!g.prof.guns[RARE]) { g.life.give(RARE); g.hud?.note('Somebody paid for this one in advance: <b>Deep Six</b>. No shop has ever seen it.', 'guns', true); g.sfx?.('equip', p.p); } else { g.venues.carry(150000, 'goods') && g.hud?.note('You already own one. The case it came in is worth <b>$150,000</b>.', 'bag'); } return; }
    const v = i === LOCKBIT ? SPARE : VALUE; g.venues.carry(v, i === LOCKBIT ? 'cash' : 'gold') && g.hud?.note(`${i === LOCKBIT ? 'The captain’s savings' : 'Gold'}: <b>${fmtMoney(v)}</b>${this.crowd.length > 1 ? ' for each of you' : ''}`, 'bag');
  }

  // ---------------------------------------------------------------- the parts that move
  build() {
    const g = this.g, S = this.S; this.on = true; g.world.rig.hard(true); this.cage = new Cage(g.scene); this.ck = S.vd ? 1 : S.dk; this.cage.set(this.high()); this.cage.hard(true); const add = (geo, mat, k = 1) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; g.scene.add(m); this.parts.push(m); return m; };
    this.piles = GOLD.map((q, i) => { const m = add(PROPS.goldpile.hi, M.prop, 1.55); m.rotation.y = -RIG.ang + (i % 2) * 1.57 + 0.1 * (i % 3); return m; }); const q = gunModel(RARE); this.gun = add(q.geo, q.mat, 1.5); this.cable = add(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshStandardMaterial({ color: '#1c2226', roughness: 0.6 })); this.drum = add(new THREE.CylinderGeometry(1.0, 1.0, 4.1, 20, 1), new THREE.MeshStandardMaterial({ color: '#59646a', roughness: 0.5, metalness: 0.6, flatShading: true })); this.drum.rotation.order = 'YXZ';
    this.ropes = [0, 1].map(() => { const m = add(new THREE.CylinderGeometry(0.028, 0.028, 1, 5), this.cable.material); m.visible = false; return m; }); this.guns = FLAK.map((q) => { const t = turret(); on(q, t.base.position); g.scene.add(t.base); this.parts.push(t.base); return t; }); this.walk = null; this.box = { x0: -31.9, z0: -27.5, x1: 32, z1: 22, y0: 0.5, y1: 33 };
  }
  strike() { const g = this.g; for (const m of this.parts) { g.scene.remove(m); if (m.geometry && m.geometry.type === 'CylinderGeometry') m.geometry.dispose(); } this.parts = []; this.cage?.drop(g.scene); this.cage = null; this.walk = null; g.world.rig.hard(false); this.on = this.host = false; this.in = null; this.crowd = []; this.mob = []; this.guards.clear(); }
  /** Where the floor of the cage is. */
  high() { const k = this.ck; return DEEP + (CAGE.y - DEEP) * k; }
  work(t, dt) {
    const S = this.S; if (!this.host || !S.wc || S.vd || S.br & 1) return; const k = (this.dk = Math.max(this.dkN === S.n ? this.dk || 0 : 0, S.dk) + dt / LIFT), j = TRIPS[S.br >> 1]; this.dkN = S.n; if (j && k > j) { this.set('dk', +k.toFixed(3)); this.set('br', S.br + 1); } else if (k >= 1) { this.set('dk', 1); this.set('vd', t); } else if ((this.dkT = (this.dkT || 0) - dt) <= 0) { this.dkT = 0.8; this.set('dk', +k.toFixed(3)); }
  }

  /** What one sees of it from the beach: the flame, the explosions, and how it goes down. */
  always(t, dt, d, p) {
    const g = this.g, S = this.S, w = g.world.rig, fx = g.fx, T = S.vd ? t - S.vd : -1, y = this.sunk(), lean = T > FALL && T < REOPEN - 60 ? (T - FALL < 3.2 ? 1.3 * Math.pow((T - FALL) / 3.2, 2.4) : 1.3 + 0.03 * Math.exp(-(T - FALL - 3.2) * 2) * Math.sin((T - FALL - 3.2) * 9)) : 0; w.set(y, lean); if (this.on) w.hard(y > -55);
    if (y > -30 && d < 5000 && !(T > 60)) { on(FLARE, A); A.y += y; const k = 0.8 + 0.2 * Math.sin(t * 7) + R() * 0.15; fx.glow(A.x, A.y + 1.4, A.z, 5.5 * k, 3, 1.3, 0.35, 0.8); if (d < 700) { fx.fire(A.x, A.y - 0.2, A.z, 0.9, dt); if (R() < dt * 3) fx.p(0, A.x, A.y + 3, A.z, 0, 2, 0, 5, 1, 5, 0.2, 0.2, 0.2, 0.28, { wind: 1.6 }); } }
    if (T < 0) { this.bt = null; return; } if (this.bt === null || T < this.bt) this.bt = T; const last = this.bt; this.bt = T; if (d > 2600) return;
    for (const [s, x, h, z, r] of CHARGES) { if (T < s - 3.2 || last > s) continue; on([x, h, z], A); A.y += y; if (T < s) { if (d < 160) { const n = Math.floor((s - T) * (s - T < 1.2 ? 7 : 3)); if (n & 1) fx.glow(A.x, A.y, A.z, 0.9, 3.4, 0.25, 0.15, 1); if (n !== this.bn && n & 1) g.sfx?.('beep', A.clone()); this.bn = n; } continue; } if (last <= s) { explode(g, A.x, A.y, A.z, 82, r, null, { quiet: true }); if (d < 260 && s < SINK - 8) addFire(g, A.x, A.y - 0.9 - (h % 1), A.z, 2, Math.min(34, SINK - T), null); if (d < 400) fx.light(A.x, A.y + 2, A.z, 1, 0.6, 0.3, 60, 0.4); } }
    if (T > FALL && last <= FALL && d < 500) { on([TOWER.x, L2 + 6, 0], A); g.sfx?.('crumple', A.clone()); g.audio?.play?.('thunder', { p: A.clone(), vol: 0.8, ref: 60, rate: 0.7 }); }
    if (T > SINK && T < SINK + DOWN + 4) { if (last <= SINK) { for (const f of g.fires) if (Math.hypot(f.x - RIG.x, f.z - RIG.z) < 60) f.t = Math.min(f.t, 2); if (d < 700) g.hud?.note(this.in ? '<b>She’s going down.</b> Into the water, now.' : 'Deepwell Nine is going down.', 'rig', true); } const n = d < 700 ? 26 : 8; for (let i = 0; i < n * dt * 3; i++) { const q = R() * TAU, u = Math.cos(q) * rr(16, 34), v = Math.sin(q) * rr(14, 26); on([u, 0, v], A); if (R() < 0.35) fx.splash(A.x, 0.1, A.z, rr(1.4, 3)); else fx.p(0, A.x, rr(0, 2), A.z, rr(-1, 1), rr(3, 9), rr(-1, 1), rr(1.2, 2.6), rr(1.5, 3), rr(5, 9), 0.9, 0.96, 1, 0.34, { grav: 5 }); } if (d < 600) { fx.shake = Math.max(fx.shake || 0, clamp(0.5 - d / 500, 0, 0.4)); if ((this.grT = (this.grT || 0) - dt) <= 0) { this.grT = rr(1.5, 3.5); on([rr(-20, 20), 5, rr(-10, 10)], A); g.sfx?.(R() < 0.5 ? 'crumple' : 'clang', A.clone()); g.audio?.play?.('boom', { p: A.clone(), ref: 40, vol: 0.4, rate: 0.35 }); } } }
    if ((y < -1 && y > -62) || (this.on && T > FALL && T < FALL + 4)) for (const v of g.vehicles.values()) if (v.mode !== 'remote' && Math.hypot(v.p.x - RIG.x, v.p.z - RIG.z) < 50) { v.sleep = 0; v.wake?.(); }
    void p;
  }
  frame(t, dt, p) {
    const g = this.g, S = this.S, w = g.world.rig; if (!this.walk && w.up && w.y === 0) { const f = (x, y, z) => { on([x, y, z], A); return [A.x, y, A.z]; }; this.walk = new Walk([f(6, L0, -22), f(-15, L1, -8), f(0, L2, 6), f(24, L3, -5), f(20, L4, -12), f(18, HELI, -9)], this.box, 0.9, RIG); } if (this.walk && !this.walk.done && w.y === 0) this.walk.grow(this.crowd.length ? 1.6 : 0.8);
    // the cage follows the clock of whoever runs it, but moves evenly
    const run = S.wc && !S.vd && !(S.br & 1), to = S.vd ? 1 : S.dk; if (run) this.ck += dt / LIFT; this.ck = Math.abs(this.ck - to) > 0.03 ? to : run ? Math.min(this.ck, to + 0.012, TRIPS[S.br >> 1] ?? 1) : damp(this.ck, to, 3, dt); const h = this.high() + w.y; this.cage.set(h); on([TOWER.x, h, 0], A); const top = L2 + TOWER.h - 5 + w.y, ck = this.cable; ck.visible = w.lean < 0.02 && w.y > -40; ck.position.set(A.x, (h + CAGE.h + 1.6 + top) / 2, A.z); ck.scale.set(1, Math.max(0.1, top - h - CAGE.h - 1.6), 1); on([DRUM.x, L2 + 1.55, DRUM.z], this.drum.position); this.drum.position.y += w.y; this.drum.rotation.set(Math.PI / 2, 0, 0); this.drum.rotation.y = -RIG.ang; if (run) this.spin = (this.spin || 0) + dt * 2.2; this.drum.rotateY(this.spin || 0);
    this.piles.forEach((m, i) => { const q = GOLD[i]; m.visible = !(S.lt >> i & 1); on([TOWER.x + q[0], h + 0.04, q[1]], m.position); }); this.gun.visible = !(S.lt >> GUNBIT & 1); on([TOWER.x + STAND[0], h + 1.32 + Math.sin(t * 1.4) * 0.03, STAND[1]], this.gun.position); this.gun.rotation.y = t * 0.8;
    if (run) { on([DRUM.x, L2 + 1.4, DRUM.z], A); g.venues.drills.push({ x: A.x, y: A.y, z: A.z, rate: 0.42 }); on([TOWER.x, 0, 0], A); if (h > -3.5 && h < 3 && R() < dt * 26) g.fx.splash(A.x + rr(-3, 3), 0.1, A.z + rr(-3, 3), rr(0.8, 1.8)); if (h > 0 && h < 17) for (let i = 0; i < 3; i++) if (R() < dt * 40) g.fx.p(7, A.x + rr(-3.6, 3.6), h - 0.3, A.z + rr(-3.6, 3.6), 0, -1, 0, 1.4, 0.05, 0.03, 0.8, 0.92, 1, 0.7, { grav: 10 }); if (h < -2 && R() < dt * 20) g.fx.p(0, A.x + rr(-3, 3), 0.2, A.z + rr(-3, 3), 0, 0.5, 0, 1.2, 0.3, 1.4, 0.9, 0.97, 1, 0.4, {}); }
    this.flak(t, dt); this.show(t, p); let k = 0; for (const v of g.vehicles.values()) { if (k > 1 || v.type !== 'heli' || v.speed > 6 || !this.guards.mine.test(v.uid) || !/h\d+$/.test(v.uid) || !this.spot(v.p, 6)) continue; from(v.p, O); const y0 = (O.x > 13.5 && O.z < -5 ? HELI : L2) + w.y; if (v.p.y - y0 > 14) continue; const m = this.ropes[k++], y1 = v.p.y - 0.8; m.visible = true; m.position.set(v.p.x + Math.cos(v.yaw) * 1.5, (y0 + y1) / 2, v.p.z - Math.sin(v.yaw) * 1.5); m.scale.y = Math.max(0.2, y1 - y0); } for (; k < 2; k++) this.ropes[k].visible = false;
  }
  /** Two guns that look at the sky. They see anything that flies higher than a palm tree, until the radar is off. */
  flak(t, dt) {
    const g = this.g, S = this.S, w = g.world.rig, live = !S.rd && w.y > -1 && !(S.vd && t - S.vd > SINK); let v = null, bd = REACH; if (live && S.fk !== 3) for (const q of g.vehicles.values()) { if ((q.type !== 'heli' && q.type !== 'plane') || q.dead || q.driver?.kind !== 'player' || q.p.y < LOW + 4) continue; const d = Math.hypot(q.p.x - RIG.x, q.p.z - RIG.z); if (d < bd) { bd = d; v = q; } } const mine = v && v === g.player.veh; if (mine && !g.player.dead && t > (this.airT || 0)) { this.airT = t + 60; g.sfx?.('nope'); g.hud?.note('<b>“This is closed airspace.”</b> Their guns go by radar, and the radar sees nothing below 15 metres.', 'heli', true); this.airA = t + 2.2; }
    this.guns.forEach((G, i) => {
      const a = this.aim[i], dead = S.fk >> i & 1; on(FLAK[i], A); A.y += w.y; G.base.position.copy(A); let want = Math.sin(t * 0.13 + i * 2) * 1.6, up = 0.5; if (v && !dead) { B.copy(v.p).addScaledVector(v.v, clamp(bd / 320, 0, 1.4)); want = Math.atan2(B.x - A.x, B.z - A.z); up = Math.atan2(B.y - A.y - 1.3, Math.hypot(B.x - A.x, B.z - A.z)); } if (dead) up = -0.22; else a.yaw += clamp(angleDiff(a.yaw, want), -dt * 1.5, dt * 1.5); a.up = damp(a.up, clamp(up, -0.22, 1.35), 3, dt); a.kick = damp(a.kick || 0, 0, 14, dt); G.base.rotation.y = a.yaw; G.tilt.rotation.x = -a.up; G.tilt.children[0].position.z = -a.kick; G.burn(dead);
      if (dead) { if (R() < dt * 4) g.fx.p(0, A.x, A.y + 1.4, A.z, rr(-0.3, 0.3), 1.6, rr(-0.3, 0.3), 3.4, 0.7, 3, 0.13, 0.13, 0.14, 0.6, { wind: 1 }); return; } if (!v || Math.abs(angleDiff(a.yaw, want)) > 0.12 || t < (mine ? this.airA || 0 : 0)) return; a.t -= dt; if (a.t > 0) return; a.n++; a.t = a.n % 6 ? 0.13 : 1.1 + R() * 0.5; a.kick = 0.32;
      const c = Math.cos(a.up), dir = B.set(Math.sin(a.yaw) * c, Math.sin(a.up), Math.cos(a.yaw) * c).clone(), side = a.n & 1 ? 0.45 : -0.45, m = new V3(A.x + dir.x * 4 + Math.cos(a.yaw) * side, A.y + 1.4 + dir.y * 4, A.z + dir.z * 4 - Math.sin(a.yaw) * side), er = 3 + v.speed * 0.13 + bd * 0.012, X = new V3(v.p.x + rr(-er, er), v.p.y + rr(-er, er) * 0.7, v.p.z + rr(-er, er)); g.fx.tracer(m, X); g.fx.muzzle(m, dir, 2.2); g.audio?.play?.('boom', { p: m, vol: 0.5, ref: 45, rate: 1.9 }); g.fx.glow(X.x, X.y, X.z, 3, 3, 1.8, 0.8, 1); for (let j = 0; j < 4; j++) g.fx.p(0, X.x + rr(-0.6, 0.6), X.y + rr(-0.6, 0.6), X.z + rr(-0.6, 0.6), rr(-1, 1), rr(-0.6, 0.8), rr(-1, 1), rr(1.6, 3), 0.8, 3.4, 0.12, 0.12, 0.13, 0.75, { wind: 0.6 });
      if (v.mode !== 'remote') { const e = X.distanceTo(v.p); if (e < 9) { const f = 1 - e / 9; v.damage(150 * f, null, 'blast'); v.w.x += rr(-0.5, 0.5) * f; v.w.z += rr(-0.5, 0.5) * f; if (mine) g.fx.shake = Math.max(g.fx.shake || 0, 0.5 * f); } }
    });
  }
  /** Lamps on the things one can use, sparks where something is broken. */
  show(t, p) {
    const S = this.S, g = this.g, fx = g.fx; if (!this.spot(p.p, 30)) return; const y = g.world.rig.y, blink = (t * 3 | 0) & 1; if (!S.wc && blink) { on([LEVER[0], L2 + 1.35, LEVER[2]], A); fx.glow(A.x, A.y + y, A.z, 0.4, 3, 1.6, 0.3, 1); } BREAKER.forEach((q, i) => { const bad = S.br & 1 && S.br >> 1 === i; on([q[0] - (i ? 0.2 : -0.2), L1 + 1.98, q[2]], A); if (bad ? blink : !S.vd) fx.glow(A.x, A.y + y, A.z, bad ? 0.7 : 0.2, bad ? 3.4 : 0.4, bad ? 0.3 : 2.6, 0.3, 1); if (bad && R() < 0.06) fx.sparks(A.x, A.y - 0.5 + y, A.z, 5); }); if (!S.rd) { on([RADAR[0], L4 + 1.3, -19.7], A); fx.glow(A.x, A.y + y, A.z, 0.3, 0.3, 2.8, 0.8, 0.9); }
    if (S.al && t - S.al < 120 && !(S.vd && t - S.vd > SINK + 8)) { on([21.5, HELI - 1, -7], A); g.venues.bells.push({ x: A.x, y: A.y + y, z: A.z, r: null }); }
  }
  told(t) {
    const S = this.S, g = this.g; let h = ''; if ((this.in || this.spot(g.player.p, 30)) && !this.shutOut && !g.jobs?.cur) { if (S.vd) { const e = t - S.vd; if (e < SINK) h = `<h4>Going down in</h4><div class="big">${fmtTime(SINK - e)}</div>`; } else if (S.wc) h = S.br & 1 ? `<h4>Winch</h4><div class="big">Stopped</div><p>${SIDE[S.br >> 1]} breaker, lower deck</p>` : `<h4>Winch</h4><div class="big">${Math.round(Math.max(S.dk, this.ck) * 100)}%</div>`; } this.side(h);
    if (!S.go && !g.prof.seen.rig && this.spot(g.player.p, 330)) { g.prof.seen.rig = 1; g.prof.save(); g.hud?.tip('rig1', 'Deepwell Nine has been drilling for nine years and never sold a barrel. What hangs on its cable is gold. There are boats at the jetty on the beach, a landing for them out here, and stairs from there up to the winch in the middle. In the air, stay below 15 metres: the big guns go by radar.'); }
  }

  // ---------------------------------------------------------------- hands on
  offer(p) {
    if (!this.on || !this.spot(p.p, 4) || p.p.y < 0.4) return null; const g = this.g, S = this.S, t = g.time, dy = g.world.rig.y; from(p.p, O); const x = O.x, z = O.z, y = p.p.y - dy, near = (q, r, h = q[1]) => Math.abs(h - y) < 1.8 && Math.hypot(q[0] - x, q[2] - z) < r, mk = (key, text, T, q, f, o) => { on(q, A); return this.act(key, text, T, [A.x, A.y + dy, A.z], f, o); };
    if (this.shutOut) return this.where(p.p) === 'landing' && Math.hypot(15 - x, -20.3 - z) < 2.4 ? mk('no', this.locked(), 0, [15.5, L0 + 1.4, -20.3], () => {}) : null; if (dy < -1) return null;
    if (!S.vd && near(LEVER, 1.9)) { const q = [LEVER[0], L2 + 1.05, LEVER[2] - 0.2]; if (!S.wc) { const n = g.net?.on ? this.crowd.length : 0; return mk('lever', `Hold [use] to start the winch. They will hear it on every deck${n > 1 ? `. ${n} of you are here` : ''}`, 1.8, q, () => this.set('wc', g.time)); } return mk('lv', S.br & 1 ? `No power. The ${SIDE[S.br >> 1]} breaker is out, on the lower deck` : `On its way up: ${Math.round(S.dk * 100)}%`, 0, q, () => {}); }
    for (let i = 0; i < 2; i++) if (near(BREAKER[i], 1.7)) { const q = [BREAKER[i][0], L1 + 1.5, BREAKER[i][2]]; if (S.br & 1 && S.br >> 1 === i) return mk('brk', 'Hold [use] to put the breaker back in', 3, q, () => { if (S.br & 1) this.set('br', S.br + 1); }); if (S.wc && !S.vd) return mk('bk', 'This one is fine', 0, q, () => {}); }
    if (!S.rd && near([RADAR[0], L4, -18.7], 1.6)) return mk('radar', 'Hold [use] to switch off the radar. Without it the big guns are blind', 2.2, [RADAR[0], L4 + 1.2, -19.7], () => this.set('rd', g.time)); if (!(S.lt >> LOCKBIT & 1) && near([LOCKER[0], L4, LOCKER[2] - 0.9], 1.4)) return mk('lock', 'Hold [use] to break open the captain’s locker', 4, [LOCKER[0], L4 + 1.2, LOCKER[2]], () => { this.alarm(); this.set('lt', 1 << LOCKBIT); g.sfx?.('clang', p.p); });
    for (let i = 0; i < 2; i++) if (!(S.fk >> i & 1) && near([FLAK[i][0], L2, FLAK[i][2]], 3.4)) return mk('flak' + i, 'Hold [use] to wreck the gun. Explosives are quicker', 4.5, [FLAK[i][0], L2 + 2, FLAK[i][2]], () => { this.set('fk', 1 << i); this.alarm(); });
    if (S.vd && t > S.vd + 1.5) { const h = CAGE.y; let b = -1, bd = 1.75; GOLD.forEach((q, i) => { if (S.lt >> i & 1 || Math.abs(h - y) > 1.6) return; const d = Math.hypot(TOWER.x + q[0] - x, q[1] - z); if (d < bd) { bd = d; b = i; } }); if (!(S.lt >> GUNBIT & 1) && near([TOWER.x + STAND[0], h, STAND[1]], 1.3) && (b < 0 || Math.hypot(TOWER.x + STAND[0] - x, STAND[1] - z) < bd)) return mk('rack', 'Hold [use] to take the gun out of its case', 1.4, [TOWER.x + STAND[0], h + 1.2, STAND[1]], () => this.set('lt', 1 << GUNBIT)); if (b >= 0) return mk('au' + b, 'Hold [use] to take the gold', 2.7, [TOWER.x + GOLD[b][0], h + 0.7, GOLD[b][1]], () => this.set('lt', 1 << b)); }
    return null;
  }
  locked() { const n = this.still(), me = this.role(this.g.player) === 2; return n ? `${me ? 'You’re out of this one' : 'It has begun without you'}. ${n} still on board` : 'They’re counting heads up there. Give them a moment'; }
}

/** The people on board, and those who come when the alarm rings: out of their bunks, down a rope, or over the rail. */
class Mercs extends Guards {
  constructor(C) {
    super(C, { tag: 'rg', team: 'merc', kind: KIND, posts: POSTS, base: 60, eye: [56, 140], ear: 60, reach: 120, near: 44, crew: ['crew', 'merc'], fleet: { cars: ['halberd-scout', 'landgraf'], heli: 'osprey-utility', boats: ['coastwatch-rib', 'bluefin-40'], paint: [6, 6, 'matte'] },
      say: { front: 'rig front', warn: 'rig warn', spot: 'rig spot', alarm: 'rig alarm', wave: 'rig wave', flee: 'rig flee', chase: 'rig chase', after: 'They want their gold back. Shake them off.' } }); this.queue = []; this.seen = new Map();
  }
  update(dt) {
    super.update(dt); const g = this.g, C = this.C, t = g.time; for (let i = this.queue.length; i--;) if (t > this.queue[i].t) { const q = this.queue.splice(i, 1)[0]; if (C.host) q.f(); }
    for (const v of g.vehicles.values()) { if (!this.mine.test(v.uid)) continue; if (v.mode === 'remote') { if (C.host && this.hostT > 1 && (v.npc || /p\d$/.test(v.uid)) && this.empty(v) && this.C.spot(v.p, 30)) g.net?.claim(v); continue; } if (/[hb]\d+$/.test(v.uid) && v.npc) this.bring(v, dt); }
    for (const a of this.men.values()) { const m = a.ai; if (a.mode === 'remote' || !m) continue; if (m.slide) this.glide(a, m, dt); else if (!a.veh && a.p.y < -0.5) { m.wet = (m.wet || 0) + dt; if (m.wet > 7 && (m.wet > 30 || !g.seen(a.p.x, a.p.y + 1, a.p.z))) g.dropActor(a); } else m.wet = 0; } if (C.S.vd && t > C.S.vd + SINK + 12) for (const a of [...this.men.values()]) if (a.mode !== 'remote' && !a.dead && !g.seen(a.p.x, a.p.y + 1, a.p.z)) g.dropActor(a);
    if (C.host && this.hostT > 1) this.moor();
  }
  empty(v) { return v.driver?.kind !== 'player' && !v.seats.some((a) => a?.kind === 'player'); }
  /** Everybody goes, and so does what they came in. What a player has driven off with is theirs. */
  clear() { super.clear(); const g = this.g; this.queue.length = 0; for (const v of [...g.vehicles.values()]) { if (v.mode === 'remote' || !this.mine.test(v.uid)) continue; v.npc = v.hv = null; v.keep = false; if (this.empty(v) && (this.C.spot(v.p, 40) || (/[hb]\d+$/.test(v.uid) && v.driver) || v.type === 'heli' && v.p.y > 40)) { for (const a of [...v.seats]) if (a) g.dropActor(a); g.dropVehicle(v); } } }
  man(a, m, dt) { super.man(a, m, dt); if (m.slide) { a.wx = a.wz = 0; } }
  /** Down a rope or over a rail: from a to b in T seconds. */
  glide(a, m, dt) { const s = m.slide; s.t += dt; const k = clamp(s.t / s.T, 0, 1); a.p.set(s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k + s.h * 4 * k * (1 - k), s.a[2] + (s.b[2] - s.a[2]) * k); a.v.set(0, 0, 0); a.fallV = 0; if (k >= 1 || a.human.rag) m.slide = null; }
  /** Two boats at the landing and a helicopter on top, for whoever is quicker. What has been taken stays gone until the next time. */
  moor() {
    const g = this.g, S = this.C.S; if ((this.moorT = (this.moorT || 0) - 1 / 60) > 0) return; this.moorT = 1; if (this.moorN !== S.n) { this.moorN = S.n; this.used = new Set(); } if (g.world.rig.y < -0.5 || S.vd) return; const id = `rg${S.n}.`;
    [['skipjack', ...BERTH[0], 0.3, Math.PI / 2], ['dinghy-mcdinghy', ...BERTH[1], 0.3, -Math.PI / 2], ['osprey-utility', DECK5[0], DECK5[2], HELI + 0.05, Math.PI * 1.2]].forEach(([k, x, z, y, a], i) => { const u = `${id}p${i}`, v = g.vehicles.get(u); on([x, y, z], A); if (v) { if (v.dead || Math.hypot(v.p.x - A.x, v.p.z - A.z) > 14) this.used.add(i); return; } if (this.used.has(i) || (S.go && g.time - S.go > 20)) { this.used.add(i); return; } if (g.vehNear(A.x, A.z, 5).length || (g.seen(A.x, A.y + 1, A.z) && Math.hypot(g.camPos.x - A.x, g.camPos.z - A.z) < 90 && g.time - this.C.newT < 20)) return; const q = g.addVehicle(k, A.x, A.z, a - RIG.ang, { y: A.y, uid: u, owner: g.myId, paint: i === 2 ? this.o.fleet.paint : undefined }); q.keep = true; });
  }
  send(S, n, id) {
    const g = this.g, T = S.vd ? g.time - S.vd : 0; if (T > 112) return; const w = S.wv; if (!this.due(S, n, S.vd ? 50 : (S.wc ? 6 : 2) + 2 * n, S.vd ? 27 : w ? clamp(40 - 3 * n, 25, 36) : 11, 11 + 3 * n)) return; const k = S.vd ? ['boat', 'heli'][w % 2] : ['bunks', 'heli', 'boat'][w % 3], m = Math.min(6, 3 + (n >> 1)); this.C.set('wv', w + 1); this.C.set('wt', g.time); this[k](w, m, id);
  }
  /** Out of the doors of the house. */
  bunks(w, n, id) { const g = this.g, D = [[16.4, L2, -6.1], [26, L3, -6.1]], d = (q) => { on(q, A); let b = 1e9; for (const o of this.C.crowd) b = Math.min(b, o.p.distanceTo(A)); return b + (g.seen(A.x, A.y + 1, A.z) ? 0 : 30); }, q = d(D[0]) > d(D[1]) ? D[0] : D[1]; on(q, A); const x = A.x, y = q[1], z = A.z; for (let j = 0; j < n; j++) this.queue.push({ t: g.time + j * 1.1, f: () => { const u = `${id}w${w}_${j}`; if (g.actors.has(u)) return; const a = this.spawn(u, j ? 'crew' : 'merc', w * 11 + j, x, y, z, -RIG.ang); a.equip(a.pack); if (!j) { g.sfx?.('door', a.p); g.peds.say(a, 'rig wave'); } } }); }
  /** Seats somebody in what brings them. */
  aboard(v, i, u, kind, seed) { const a = this.spawn(u, kind, seed, v.p.x, v.p.y, v.p.z, v.yaw); a.equip(a.pack); a.veh = v; a.seat = i; v.seats[i] = a; return a; }
  own(v, m) { v.hv = m; v.engine = true; v.keep = true; v.sleep = 0; v.npc = { kind: this.o.team, seed: 1 }; this.g.traffic?.cars.delete(v); }
  heli(w, n, id) { const g = this.g, q = R() * Math.PI * 1.1 - 0.4, x = RIG.X(Math.cos(q) * 420, Math.sin(q) * 420), z = RIG.Z(Math.cos(q) * 420, Math.sin(q) * 420), v = g.addVehicle(this.o.fleet.heli, x, z, Math.atan2(RIG.x - x, RIG.z - z), { y: 74, uid: `${id}h${w}`, owner: g.myId, paint: this.o.fleet.paint }); this.own(v, { k: 'heli', w, n, out: 0, t: 0, age: 0, id }); v.rotor = 1; this.aboard(v, 0, `${id}w${w}_8`, 'merc', w); this.aboard(v, 1, `${id}w${w}_9`, 'crew', w + 1); }
  boat(w, n, id) { const g = this.g, s = R() < 0.5 ? -1 : 1, q = -Math.PI / 2 + s * rr(0.4, 1.2), x = RIG.X(Math.cos(q) * 330, Math.sin(q) * 330), z = RIG.Z(Math.cos(q) * 330, Math.sin(q) * 330), v = g.addVehicle('coastwatch-rib', x, z, Math.atan2(RIG.x - x, RIG.z - z), { y: 0.5, uid: `${id}b${w}`, owner: g.myId, paint: this.o.fleet.paint }); this.own(v, { k: 'boat', w, n, out: 0, t: 0, age: 0, id, s }); v.v.set(Math.sin(v.yaw) * 14, 0, Math.cos(v.yaw) * 14); for (let j = 0; j < Math.min(n, v.seats.length); j++) this.aboard(v, j, `${id}w${w}_${j}`, j ? 'crew' : 'merc', w * 7 + j); }
  /** Taken over from somebody who has left: what was it doing? */
  guess(v) { const [, id, k, w] = v.uid.match(/^(rg\d+\.)([hb])(\d+)$/); return { k: k === 'h' ? 'heli' : 'boat', w: +w, n: 4, out: k === 'h' ? [0, 1, 2, 3, 4, 5].filter((j) => this.g.actors.has(`${id}w${w}_${j}`)).length : 0, t: 0.5, age: 20, id, s: 1 }; }
  bring(v, dt) {
    const g = this.g, C = this.C, m = (v.hv ||= this.guess(v)), dr = v.driver; m.age += dt; if (v.dead || !dr || dr.dead || dr.kind === 'player') { if (m.k === 'boat' && !v.dead && v.speed < 8) this.over(v, m, dt); if (dr?.kind === 'player') { v.npc = null; v.keep = false; } return; } let foe = null, fd = 110; for (const o of C.crowd) { const d = o.p.distanceTo(v.p); if (d < fd) { fd = d; foe = o; } }
    if (m.k === 'boat') { const x = m.s < 0 ? 1.4 : 26.6; on([x, 0, -22.4], A); const d = Math.hypot(v.p.x - A.x, v.p.z - A.z); if (m.done) { v.ctl.thr = 0; if (dr && !dr.veh) return; return; } steerTo(v, A.x, A.z, d < 40 ? clamp(d * 0.45, 2.4, 14) : 27, dt); if (d < 5.5 || (d < 14 && v.speed < 1.5 && m.age > 14)) { v.ctl.thr = v.fwd() > 1 ? -1 : 0; if (v.speed < 6) this.over(v, m, dt); } if (foe && d > 20) for (const a of v.seats) if (a && a !== dr && !a.dead) this.lean(a, foe, dt); if (m.age > 75 && !m.out) { for (const a of [...v.seats]) if (a) g.dropActor(a); g.dropVehicle(v); } return; }
    const pad = !g.vehicles.get(`${m.id}p2`) && !(C.S.vd && g.time - C.S.vd > 110), D = pad ? [DECK5[0], HELI + 5.4, DECK5[2]] : [-20.5, L2 + 7.6, -7.4]; on(D, A); const d = Math.hypot(v.p.x - A.x, v.p.z - A.z); if (m.st !== 'out') { hoverTo(v, A.x, d > 26 ? A.y + 12 : A.y, A.z, RIG.x, RIG.z - 1, dt, 3); if (d < 3.6 && Math.abs(v.p.y - A.y) < 3 && v.speed < 5) { m.t -= dt; if (m.t <= 0) { m.t = 0.75; if (m.out < m.n) this.rope(v, m, m.out++, pad ? HELI : L2); else m.st = 'out'; } } if (m.age > 70) m.st = 'out'; this.strafe(v, v.seats[1], (v.seats[1]?.ai ? v.seats[1].ai : m), foe || dr, foe ? fd : 999, dt); return; }
    const q = Math.atan2(v.p.z - RIG.z, v.p.x - RIG.x); hoverTo(v, v.p.x + Math.cos(q) * 80, 90, v.p.z + Math.sin(q) * 80, v.p.x + Math.cos(q) * 200, v.p.z + Math.sin(q) * 200, dt); if (Math.hypot(v.p.x - g.camPos.x, v.p.z - g.camPos.z) > 400 || (Math.hypot(v.p.x - RIG.x, v.p.z - RIG.z) > 260 && !g.seen(v.p.x, v.p.y, v.p.z))) { for (const a of [...v.seats]) if (a) g.dropActor(a); g.dropVehicle(v); }
  }
  rope(v, m, i, y) { const g = this.g, x = v.p.x + Math.cos(v.yaw) * 1.5, z = v.p.z - Math.sin(v.yaw) * 1.5, u = `${m.id}w${m.w}_${i}`; if (g.actors.has(u)) return; const a = this.spawn(u, i ? 'crew' : 'merc', m.w * 11 + i, x, v.p.y - 1.8, z, v.yaw); a.equip(a.pack); a.ai.slide = { t: 0, T: Math.max(0.4, (v.p.y - 1.8 - y) / 5), a: [x, v.p.y - 1.8, z], b: [x, y + 0.02, z], h: 0 }; if (!i) g.peds.say(a, 'rig wave'); }
  /** From the boat over to the landing. */
  over(v, m, dt) { const g = this.g; m.t -= dt; if (m.t > 0) return; m.t = 0.55; const i = v.seats.map((a, j) => (a && !a.dead && a.kind !== 'player' ? j : -1)).filter((j) => j >= 0).pop(); if (i === undefined) { m.done = true; v.npc = null; v.engine = false; v.keep = false; return; } from(v.p, O); if (O.z > -10 || O.z < -36 || O.x < -8 || O.x > 36) return; const a = v.seats[i], tx = O.x < 14 ? rr(5.2, 7.4) : rr(20.6, 22.8), tz = rr(-25, -20); m.out++; a.leave(true); on([tx, L0 + 0.02, tz], B); a.p.set(v.p.x, v.p.y + 0.6, v.p.z); a.ai.slide = { t: 0, T: 0.95, a: [v.p.x, v.p.y + 0.5, v.p.z], b: [B.x, L0 + 0.02, B.z], h: 1.3 }; if (m.out === 1) g.peds.say(a, 'rig wave'); }
}
