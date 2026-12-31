// Fences. Whatever comes out of a robbery is stolen goods until somebody has bought it: it sits in a bag on your back,
// and it is gone if you die or get arrested. Eight people around the island buy it, out of the side of a van. They take
// their cut and send the rest to your phone a little later. Once they have it, the money is yours whatever happens next.
import { heft } from './cargo.js';
import * as THREE from 'three';
import { clamp, esc, fmtMoney } from '../core/util.js';
import { groundAt, makeBox, addBox, removeBox } from '../world/collide.js';
import { nearestRoad } from '../world/roads.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { lin } from '../world/buildings.js';
import { M } from '../render/materials.js';
import { lookOf } from '../data/people.js';
import { Human } from '../entities/human.js';
import { Vehicle } from './vehicle.js';
import { pursued } from './heist.js';

const V3 = THREE.Vector3, E = new THREE.Euler(), R = Math.random, rr = (a, b) => a + (b - a) * R();
/** Where they stand, which way their counter faces, and whose voice they have. */
export const SPOTS = [
  ['Rudy', 1680.6, 4596.2, -Math.PI / 2, 'd1'], ['Lorna', 1760.1, 3524.1, Math.PI / 2, 'd2'], ['Walt', -252.5, 2317.5, -Math.PI / 2, 'd1'], ['Dolores', -2560.7, 3369, 3.4, 'd2'],
  ['Sid', 3874.9, 577.5, 4.45, 'd1'], ['Peg', -3941.3, 380.6, Math.PI, 'd2'], ['Amos', -1416.7, -4881.7, Math.PI, 'd1'], ['Trudy', -978.7, -1849.2, 4.45, 'd2'],
  // and in Los Ventura
  ['Moe', 7829.9, 3692.1, -1.6, 'd1'], ['Ines', 8369.5, 2666, -0.03, 'd2'], ['Fitz', 7232.9, 3501, 1.55, 'd1'], ['Bernice', 10438.2, 3597.4, -0.03, 'd2'], ['Gus', 7199.6, 2297.3, 1.54, 'd1'],
];
/** What they keep. Cash only has to be washed; a stolen television has to be sold. */
export const CUT = { cash: 0.1, gold: 0.12, gems: 0.15, goods: 0.25 };
export const KINDS = { cash: 'cash', gems: 'jewelry', gold: 'gold', goods: 'goods' };
const PAINT = [['#5b6166', '#2b2f33', 'matte'], ['#6d5a45', '#2e2820', 'matte'], ['#3c4c43', '#22282a', 'matte'], ['#7a7f82', '#3a3d40', 'satin']];
/** How big the bag is: nothing to see, a small one, a full one, one that hardly closes. */
export const bulk = (n) => (n < 1500 ? 0 : n < 40000 ? 1 : n < 300000 ? 2 : 3);
const DRAG = [1, 0.98, 0.93, 0.86];
/** A guess for bags from before they had a limit. */
const guess = (n) => Math.min(100, Math.max(8, Math.round(n / 6000)));
export const worth = (L) => Math.round(Object.keys(CUT).reduce((s, k) => s + (L[k] || 0) * (1 - CUT[k]), 0));
export const words = (L) => { const K = Object.keys(KINDS).filter((k) => L[k] > 0).map((k) => KINDS[k]); return K.length > 1 ? `${K.slice(0, -1).join(', ')} and ${K.at(-1)}` : K[0] || 'nothing'; };

export class Fence {
  constructor(g) {
    this.g = g; g.fence = this; this.prog = {}; this.on = null; this.sackT = 0; this.keepT = 0; this.greet = 0; const P = g.prof; if (!Array.isArray(P.due)) P.due = [];
    g.on('blips', (L) => { const n = this.g.venues?.bag > 0 ? this.closest() : null; for (const s of SPOTS) L.push({ x: s[1], z: s[2], icon: 'bag', col: '#4fbf7a', label: `${s[0]}: buys what you steal`, edge: s === n }); });
    g.on('spawned', () => this.wake());
  }
  get load() { return this.g.venues.load; }
  /** Somebody is after you: the police, whoever is still calling them, or whoever you just robbed. */
  get chased() { const g = this.g; return !!(g.heat?.level || g.heat?.pending() || pursued(g)); }
  closest() { const p = this.g.player?.p; let b = null, d = 1e9; if (p) for (const s of SPOTS) { const q = Math.hypot(s[1] - p.x, s[2] - p.z); if (q < d) { d = q; b = s; } } this.far = d; return b; }
  /** Too much on you for a cab, a bus or anything else that would carry you past all the trouble. */
  get full() { return bulk(this.g.venues?.bag || 0) > 0; }
  get drag() { return DRAG[heft(this.g.venues?.load.room || 0)]; }

  // ---------------------------------------------------------------- coming back to the game
  /** The bag is still there after a break, and so are you: near the spot where you stopped, not at home. */
  wake() { const g = this.g, H = g.prof.haul; if (g.rules.sandbox || !H || g.venues.bag > 0) return; const n = g.cargo?.wake(H.cars); if (n) g.hud?.note(`There is <b>${fmtMoney(n)}</b> in the trunk. It’s on your map.`, 'bag', true); for (const k in KINDS) this.load[k] = Math.max(0, Math.round(+H[k] || 0)); if (g.venues.bag > 0) this.load.room = Math.min(100, Math.round(+H.room) || guess(g.venues.bag)); if (g.venues.bag > 0) g.hud?.note(`You still have <b>${fmtMoney(g.venues.bag)}</b> in the bag. Get it to a fence.`, 'bag', true); }
  /** Where to start when there is a bag to look after. */
  where() { const H = this.g.prof.haul; if (this.g.rules.sandbox || !H || !Number.isFinite(H.x) || !Number.isFinite(H.z)) return null; const h = nearestRoad(H.x, H.z, 900); if (!h) return null; const p = h.e.pts, o = h.i * 3, x = p[o] + (p[o + 3] - p[o]) * h.t, z = p[o + 2] + (p[o + 5] - p[o + 2]) * h.t, dx = p[o + 3] - p[o], dz = p[o + 5] - p[o + 2], l = Math.hypot(dx, dz) || 1, w = h.e.w / 2 + 1.2; return { x: x - dz / l * w, z: z + dx / l * w, yaw: Math.atan2(dx, dz) }; }
  /** Remembers the bag, but only once nobody is after it: leaving the game is no way out of a chase. */
  keep(p) {
    const g = this.g, P = g.prof, B = g.venues.bag; if (g.rules.sandbox) return; const hot = this.chased || p.dead || p.busted || g.venues.here?.lock, C = (g.cargo?.save() || []).filter((c) => !hot || Math.hypot(c.x - p.p.x, c.z - p.p.z) > 150), own = B > 0 && !hot; if (!own && !C.length) { if (P.haul) { P.haul = null; P.save(); } return; }
    // with nothing on you, you start next to the car
    const x = Math.round(own ? p.p.x : C[0].x), z = Math.round(own ? p.p.z : C[0].z), H = P.haul, L = own ? { ...this.load } : { cash: 0, gems: 0, gold: 0, goods: 0, room: 0 }, N = { ...L, x, z, cars: C }; if (H && Object.keys(L).every((k) => H[k] === L[k]) && Math.hypot(H.x - x, H.z - z) < 40 && JSON.stringify(H.cars || []) === JSON.stringify(C)) return; P.haul = N; P.save();
  }

  /** Write it down at the next chance. */
  keepSoon() { this.keepT = 0; }

  // ---------------------------------------------------------------- the deal
  say(k, now) { const a = this.who; if (!a) return; if (now) a.sayT = 0; this.g.peds?.say(a, k); }
  offer(p) {
    const g = this.g, o = this.on; if (!o || p.veh || Math.hypot(p.p.x - o.sx, p.p.z - o.sz) > 2.3 || Math.abs(p.p.y - o.y) > 1.6) return null; const n = o.s[0], B = g.venues.bag, T = [o.px, o.y + 1.35, o.pz], act = (key, text, t, f, begin) => ({ key, text, T: t, at: T, prog: this.prog, begin: begin || (() => {}), f, job: { to: [o.px, o.y + 1.02, o.pz], w: 'unbag', k: Object.keys(KINDS).reduce((a, k) => (this.load[k] > this.load[a] ? k : a), 'cash') } });
    if (g.heat?.level || g.heat?.pending()) return act('hot', `[use] ${n} won’t deal while the police are after you`, 0, () => this.say('deal hot')); if (pursued(g)) return act('hot', `[use] ${n} won’t deal while somebody is after you`, 0, () => this.say('deal hot'));
    const near = !(B > 0) && g.cargo?.cars().find((v) => Math.hypot(v.p.x - o.px, v.p.z - o.pz) < 60); if (!(B > 0)) return act('none', near ? `[use] Talk to ${n}. Your bags are still in the ${near.D.name}` : `[use] Talk to ${n}`, 0, () => this.say('deal none')); const w = worth(this.load); return act('sell', `Hold [use] to hand over ${words(this.load)}: ${fmtMoney(w)} for you, ${n} keeps ${fmtMoney(B - w)}`, 2 + this.load.room * 0.035, () => this.sell(o), () => { this.say('deal look', true); g.sfx?.('drawer', p.p); });
  }
  sell(o) {
    const g = this.g, P = g.prof, p = g.player, B = g.venues.bag, w = worth(this.load), k = bulk(B); if (!(B > 0)) return; g.venues.bag = 0; P.haul = null; g.emit('sold', B); g.sfx?.('grab', p.p); this.say(k > 2 ? 'deal big' : k < 1 ? 'deal small' : 'deal done', true); this.thanks = k > 2 || k < 1 ? g.time + 5 : 0; this.gone = g.time;
    if (g.rules.sandbox) { g.hud?.note(`${o.s[0]} has it. Money means nothing in the sandbox, but it felt good.`, 'cash'); return; }
    P.due.push({ n: o.s[0], a: w, b: B, at: Date.now() + (12 + Math.min(33, w / 30000) + rr(0, 5)) * 1000 }); P.save(true); g.hud?.note(`${o.s[0]} has it. <b>${fmtMoney(w)}</b> is on its way to your phone.`, 'phone', true); if (g.maps?.way && Math.hypot(g.maps.way.x - o.s[1], g.maps.way.z - o.s[2]) < 60) g.maps.setWay(null);
  }
  /** The money comes in. */
  settle() {
    const g = this.g, P = g.prof, t = Date.now(); if (g.rules.sandbox || !P.due?.length || g.player?.dead) return; const q = P.due.find((d) => !(d.at > t && d.at < t + 3e5)); if (!q) return; P.due = P.due.filter((d) => d !== q); const a = Math.max(0, Math.round(+q.a || 0)), b = +q.b || a, s = P.stats;
    s.robbed = (s.robbed || 0) + b; g.line?.write(1, q.n, a, 'For the thing'); g.earn(a, { xp: 60 + Math.min(9000, b * 0.012) }); g.sfx?.('msg'); g.sfx?.('goal'); if (a >= 100000) g.hud?.banner(fmtMoney(a), `${esc(q.n)} paid up`, '', 5000); g.hud?.note(`<b>${esc(q.n)}</b> sent you <b>${fmtMoney(a)}</b>.`, 'cash', true);
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, p = g.player; if (!p || !g.venues) return; const B = g.venues.bag, k = bulk(B), t = g.time, on = B > 0 ? Math.max(1, heft(g.venues.load.room)) : 0; this.settle();
    // the bag on your back, for everybody to see
    if (!p.dead && (p.look.duf || 0) !== on) { const l = { ...p.look, cols: p.look.cols }; if (on) l.duf = on; else delete l.duf; p.setLook(l); g.net?.look?.(); }
    if ((this.keepT -= dt) <= 0) { this.keepT = 2; this.keep(p); }
    if (k && !p.veh && !p.dead && t > this.sackT) { this.sackT = t + 1.5; for (const a of g.peds?.list || []) if (a.sort === 'civ' && !a.dead && !a.veh && a.dist < 6 && a.ai && !['flee', 'cower', 'fight', 'call', 'hands'].includes(a.ai.mode) && !(a.sayT > t)) { this.sackT = t + rr(14, 32); if (R() < 0.6) g.peds.say(a, 'sack'); break; } }
    const s = this.closest(), o = this.on; if (o && (o.s !== s || this.far > 210)) this.strike(); if (!this.on && s && this.far < 150) this.build(s); if (this.on) this.live(dt, p);
  }
  live(dt, p) {
    const g = this.g, o = this.on, a = this.who, t = g.time, d = Math.hypot(p.p.x - o.px, p.p.z - o.pz), H = this.man; a.dist = d; H.visible = d < 120 && !g.cine; const near = d < 9 && !p.dead; const y = near ? Math.atan2(p.p.x - o.px, p.p.z - o.pz) : o.s[3]; let f = Math.atan2(Math.sin(y - o.s[3]), Math.cos(y - o.s[3])); f = clamp(f, -1.2, 1.2); this.turn += (f - this.turn) * Math.min(1, dt * 4);
    if (H.mesh.visible) H.update(dt, { x: o.px, y: o.y, z: o.pz, yaw: o.s[3] + this.turn, ground: true, emote: null });
    if (!near || p.veh) { if (d > 14) this.greet = 0; return; } if (this.chased) { if (this.greet !== 2) { this.greet = 2; this.say('deal hot', true); } return; }
    if (p.aim && d < 7 && t > (this.gunT || 0)) { this.gunT = t + 9; this.say('deal gun', true); return; } if (this.thanks && t > this.thanks) { this.thanks = 0; this.say('deal done', true); return; } if (!this.greet && d < 6) { this.greet = 1; if (g.venues.bag > 0) this.say('deal hi', true); } if (this.gone && t - this.gone > 11) { this.gone = 0; this.say('deal bye'); }
  }

  // ---------------------------------------------------------------- the van, the table and whoever is behind it
  build(s) {
    const g = this.g, i = SPOTS.indexOf(s), [, X, Z, dir, vc] = s, y = groundAt(X, Z, 1e9).h, YAW = dir - Math.PI / 2, F = new Frame(X, Z, -YAW, y), v = new Vehicle(g, 'courier', { uid: 'fence-van', x: X, y: y + 0.9, z: Z, yaw: YAW, paint: PAINT[i % PAINT.length] }), W = v.body.W / 2, L = v.body.L / 2, h = v.body.H; g.extras.add(v); v.p.set(X, y + (v.rest ?? 0) + 0.02, Z); v.q.setFromEuler(E.set(0, YAW, 0)); v.sync(0, true); v.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(v.mesh), low = box.min.y - y; if (Number.isFinite(low)) { v.p.y -= low - 0.02; v.sync(0, true); } const top = Math.min(2.7, box.max.y - box.min.y), S = new SolidBuf(), n = new SolidBuf(), o = new Frame(0, 0, 0, 0), WD = lin('#7a5636'), DK = lin('#24282d'), TP = lin(['#2f6a57', '#7d4a2a', '#3a4f73', '#6b2f3a'][i % 4]), CB = lin('#a9824f'), GR = lin('#5c6a4a'), LT = lin('#d9dde0');
    // a sheet from the roof of the van to two poles, a lamp under it, and a folding table to put things on
    const tx = W + 2.5; for (const q of [-1.7, 1.7]) S.cyl(o, tx, q, 0.03, 0.03, 0, 2.3, 8, DK); for (let k = 0; k < 6; k++) { const a = k / 6, b = (k + 1) / 6, H = (u) => top + (2.32 - top) * u - Math.sin(u * Math.PI) * 0.12; const x0 = W - 0.05 + a * 2.6, x1 = W - 0.05 + b * 2.6, D = TP.map((q) => q * 0.6); S.quad(o, [x0, H(a), 1.85, x1, H(b), 1.85, x1, H(b), -1.85, x0, H(a), -1.85], TP); S.quad(o, [x0, H(a) - 0.012, -1.85, x1, H(b) - 0.012, -1.85, x1, H(b) - 0.012, 1.85, x0, H(a) - 0.012, 1.85], D); }
    S.beam(o, W + 1.35, 2.35, 0, W + 1.35, 2.05, 0, 0.012, DK); S.cyl(o, W + 1.35, 0, 0.13, 0.04, 1.93, 2.06, 10, DK); n.box(o, W + 1.35, 0, 0.05, 0.05, 1.88, 1.94, lin('#ffdf9e').map((q) => q * 2.4));
    const bx = W + 1.55; S.box(o, bx, 0, 0.36, 0.95, 0.84, 0.88, WD); for (const a of [-0.3, 0.3]) for (const b of [-0.85, 0.85]) S.beam(o, bx + a, 0.84, b, bx - a * 0.6, 0, b, 0.02, DK); S.box(o, bx, 0.5, 0.15, 0.15, 0.88, 0.94, DK); S.box(o, bx, 0.5, 0.13, 0.13, 0.96, 0.98, LT); S.box(o, bx + 0.05, -0.55, 0.12, 0.2, 0.88, 0.95, lin('#4e7a52')); S.box(o, bx + 0.02, -0.5, 0.1, 0.16, 0.95, 1.0, lin('#5f8f62')); S.box(o, bx - 0.12, 0.05, 0.09, 0.13, 0.88, 0.93, DK);
    // what other people brought today
    S.box(o, W + 0.55, -2.15, 0.36, 0.42, 0, 0.62, CB); S.box(o, W + 0.5, -2.1, 0.3, 0.33, 0.62, 1.1, CB); S.box(o, W + 1.3, -2.3, 0.3, 0.3, 0, 0.46, GR); S.box(o, W + 0.42, 1.95, 0.08, 0.52, 0.42, 1.06, DK); S.box(o, W + 0.51, 1.95, 0.012, 0.47, 0.46, 1.02, lin('#0c1118')); S.box(o, W + 0.45, 1.95, 0.24, 0.4, 0, 0.42, CB); S.box(o, W + 0.9, 2.55, 0.28, 0.28, 0, 0.4, lin('#8a3b2a')); S.cyl(o, W + 0.9, 2.55, 0.1, 0.05, 0.4, 0.72, 10, lin('#c9a227'));
    const G = new THREE.Group(); G.position.set(X, y, Z); G.rotation.y = YAW; const a = new THREE.Mesh(S.geometry(), M.solid), b = new THREE.Mesh(n.geometry(), M.glow); a.castShadow = a.receiveShadow = true; G.add(a, b); g.scene.add(G); const px = F.X(W + 0.8, 0), pz = F.Z(W + 0.8, 0), cols = [makeBox(X, Z, -YAW, W, L, y - 0.3, y + h + 0.4, 'metal'), makeBox(F.X(bx, 0), F.Z(bx, 0), -YAW, 0.36, 0.95, y - 0.2, y + 0.9, 'wood'), makeBox(F.X(W + 0.8, -2.2), F.Z(W + 0.8, -2.2), -YAW, 0.65, 0.45, y - 0.2, y + 0.8, 'wood')].map(addBox);
    const f = vc === 'd2', Q = lookOf('worker', 900 + i * 37), look = { ...Q, body: f ? 'f' : i % 4 ? 'big' : 'm', h: f ? 0.97 : 1.03, hair: f ? ['bun', 'bob', 'pony', 'curly'][(i >> 1) % 4] : ['bald', 'buzz', 'side', 'short'][(i >> 1) % 4], beard: f ? null : i % 4 ? 'long' : 'short', glasses: i % 3 ? null : 'shades', hat: [null, null, 'cap', null, null, 'straw', 'beanie', null][i % 8], top: ['jacket', 'hoodie', 'shirt', 'jacket'][i % 4], bot: 'cargo', pat: 0, vest: null, pack: null, mask: undefined, cols: { ...Q.cols, hair: ['#8c8a8a', '#7a3b22', '#d8d6d2', '#b9b4ac'][i % 4], top: ['#3a3f38', '#5a2e38', '#6d7f8a', '#4a3a2c'][i % 4], bot: '#2b2e33', shoe: '#1a1a1c' }, voice: f ? 1 : 0 };
    this.man = new Human(g.scene, look); this.turn = 0; this.greet = 0; this.who = { uid: 'fence-' + i, vc, kind: 'ped', sort: 'civ', look, p: new V3(px, y, pz), v: new V3(), dist: 99, sayT: 0, human: this.man, head(q) { return q.copy(this.p).setY(this.p.y + 1.62); } }; this.on = { s, y, v, G, geos: [a.geometry, b.geometry], cols, px, pz, sx: F.X(W + 2.45, 0), sz: F.Z(W + 2.45, 0) };
  }
  strike() { const g = this.g, o = this.on; this.on = null; g.audio?.voices?.stop(this.who); g.extras.delete(o.v); o.v.dispose(); g.scene.remove(o.G); o.geos.forEach((q) => q.dispose()); o.cols.forEach(removeBox); this.man.dispose(); this.man = this.who = null; }
}
