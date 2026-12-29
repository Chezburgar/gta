// Last One Standing. The Cauldron is a football ground until somebody rings the bell in the middle of the pitch. Then a
// fence comes up out of the grass, the stands fill, and round after round of people who want to see you lose run out of
// the tunnels, each round worse than the one before. After every round the gates open for a few seconds: walk out with
// what is in the pot, or stay for more. Whoever dies gets nothing. Who takes part: heist.js. How they fight: guards.js.
import * as THREE from 'three';
import { clamp, damp, esc, fmtMoney, TAU } from '../core/util.js';
import { DISTRICT } from '../world/terrain.js';
import { blockRect } from '../world/pois.js';
import { groundAt, makeBox, addBox, removeBox } from '../world/collide.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { lin } from '../world/buildings.js';
import { M } from '../render/materials.js';
import { SAY, heard, one } from '../data/lines.js';
import { GUN } from '../data/guns.js';
import { VARMS, useArms, aimTurret } from '../combat/vehguns.js';
import { Heist } from './heist.js';
import { Guards, Walk } from './guards.js';
import { steerTo, hoverTo, sees } from './npc.js';

const V3 = THREE.Vector3, A = new V3(), R = Math.random, rr = (a, b) => a + (b - a) * R(), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), RARE = 'extra-time', o0 = new Frame(0, 0, 0, 0);
/** The shape of the bowl: 36 pieces, and where the fence stands (1 is the outer wall). Seconds: until the first round, for walking out, from the tank's aim to its shot. */
const N = 36, EXP = 2.6, RIM = 0.592, READY = 9, REST = 24, FUSE = 1.6, LAST = 10, HIGH = 5.2, HERTZ = 4;
/** What is in the pot after each round, for everybody who is still standing. */
export const POT = [50, 120, 220, 360, 550, 800, 1150, 1650, 2400, 3500].map((v) => v * 1000);
/** Every round: its name, and who comes in which group. */
const ROUNDS = [
  ['Warm-up', [['thug', 3]], [['thug', 4]]],
  ['No guns, no manners', [['runner', 5]], [['runner', 6]]],
  ['Buckshot', [['boar', 3], ['thug', 1]], [['boar', 3], ['thug', 2]]],
  ['On two wheels', [['bike', 2]], [['bike', 2], ['thug', 3]]],
  ['The brothers', [['brother', 1], ['soldier', 2]], [['brother', 1], ['soldier', 3]]],
  ['Look up', [['sniper', 4], ['soldier', 2]], [['soldier', 4]], [['soldier', 3]]],
  ['Right of way', [['car', 2]], [['car', 2], ['boar', 4]]],
  ['Greetings from the mountain', [['sicario', 5]], [['sicario', 5]], [['capo', 1], ['sicario', 3]]],
  ['Air support', [['heli', 1], ['soldier', 3]], [['elite', 4]], [['elite', 4]]],
  ['The champion', [['tank', 1], ['elite', 2]], [['elite', 4]], [['elite', 4]]],
];
/** What they come in, who sits in it, whether more players mean more of them, which lane they keep to, how fast there and when they come at you, and for how long. */
const RIDES = {
  bike: { id: 'ash-hauler', men: ['biker', 'biker'], more: 1, r: 0.5, step: 0.34, v0: 17, v1: 20, calm: [3, 6], dash: 3.8 }, car: { id: 'hellbent', men: ['racer', 'racer'], more: 1, r: 0.5, step: 0.4, v0: 19, v1: 25, calm: [2.5, 5], dash: 4.5, paint: ['#15171b', '#ff3b1f', 'matte'] },
  heli: { id: 'osprey-utility', men: ['soldier', 'soldier'], paint: ['#23282c', '#ff6a2a', 'matte'] }, tank: { id: 'basilisk-mbt', men: ['elite'], r: 0.31, step: 0.42, v0: 6.5, paint: ['#c99a3c', '#1b1e22', 'metal'] },
};
const KIND = {
  thug: { look: 'gang', hp: 85, armor: 0, guns: ['deacon-45', 'levanter-nine', 'levanter-mini'], acc: 0.32, speed: 5, range: 32, react: 0.8 },
  runner: { look: 'gang', hp: 80, armor: 0, guns: ['cane-machete', 'home-run-derby', 'nine-iron', 'lumber-party'], acc: 0.4, speed: 5.6, range: 2, react: 0.2, rush: true },
  boar: { look: 'worker', hp: 130, armor: 30, guns: ['barnstorm-12', 'barnstorm-tactical'], acc: 0.4, speed: 5.7, range: 15, react: 0.5 },
  biker: { look: 'gang', hp: 105, armor: 20, guns: ['levanter-mini', 'levanter-nine'], acc: 0.32, speed: 4.8, range: 20, react: 0.6 }, racer: { look: 'gang', hp: 120, armor: 40, guns: ['samovar', 'barnstorm-12'], acc: 0.34, speed: 4.8, range: 22, react: 0.6 },
  brother: { look: 'capo', hp: 950, armor: 100, guns: ['deckhand-s-lament'], acc: 0.34, speed: 3.6, range: 46, react: 0.6 }, soldier: { look: 'merc', hp: 115, armor: 50, guns: ['halberd-regular', 'halberd-pdw', 'marine-boarding-12'], acc: 0.4, speed: 5, range: 38, react: 0.55 },
  sniper: { look: 'merc', hp: 95, armor: 20, guns: ['kestrel-dmr'], acc: 0.44, speed: 4, range: 106, react: 1.3, hold: true }, sicario: { look: 'sicario', hp: 130, armor: 60, guns: ['samovar', 'grackle-standard-cqb', 'barnstorm-tactical'], acc: 0.46, speed: 5.5, range: 34, react: 0.42 },
  capo: { look: 'capo', hp: 420, armor: 100, guns: ['barn-burner'], acc: 0.46, speed: 4.4, range: 40, react: 0.45 }, elite: { look: 'merc', hp: 155, armor: 100, guns: ['barn-burner', 'halberd-regular', 'marine-boarding-12'], acc: 0.48, speed: 5.2, range: 38, react: 0.42 },
};
const D = {
  id: 'cd', name: 'Last One Standing', icon: 'trophy', col: '#ff6a2a', near: 330, far: 430, hold: 14, blow: 25, reopen: 600, hunt: [0, 0], hard: 5, sort: 'dare', starts: 'somebody rings the bell',
  pay: 'Up to $3.5 million each', about: 'There is a bell in the middle of the Cauldron, the big stadium in Port Halcyon. Ring it, and nobody leaves: ten rounds of people who want to see you lose, each one worse than the one before. After every round the gates open for a few seconds. Walk out with what is in the pot, or stay and see what’s next.',
  fine: 'Nothing to sign up for. Whoever is on the pitch when the bell rings is in it, and nobody else gets in. Everybody who walks out, or is still standing at the end, gets the whole pot. Whoever dies gets nothing. No police, no cabs, no cars on the pitch.',
  order: ['al', 'go', 'wv', 'nn', 'wt', 'sp', 'sq', 'br', 'vd'], once: ['al', 'go', 'vd'], count: ['wv'], stir: ['go'],
  say: { wait: 'getting ready for the next show', busy: 'the gates are shut', gone: 'You’re out of it.', out: 'The gates stay shut until this show is over.', back: 'They’ve mopped the pitch. <b>The Cauldron</b> is ready for the next show.', again: 'The show is over. Anybody can ring the bell in <b>the Cauldron</b> again.', left: 'You left before there was anything to win.', still: 'on the pitch', cab: '', only: 'Only those who were on the pitch when the bell rang get in.' },
};

const bend = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / EXP), SEG = Array.from({ length: N + 1 }, (_, i) => [bend(Math.cos(i / N * TAU)), bend(Math.sin(i / N * TAU))]), size = (u, w) => Math.pow(Math.pow(Math.abs(u), EXP) + Math.pow(Math.abs(w), EXP), 1 / EXP);
let H = null;
/** The stadium: its middle, how far out its wall is, and the four tunnels. */
export function bowl() {
  if (H) return H; const d = DISTRICT.main, [u0, v0, u1, v1] = blockRect(d, 17, 9, 20, 12), F = new Frame(d.cx, d.cz, d.ang, d.elev).child((u0 + u1) / 2, (v0 + v1) / 2), a = (u1 - u0 - 6) / 2 - 14, b = (v1 - v0 - 6) / 2 - 14;
  const gates = [4, 13, 22, 31].map((i) => { const p = SEG[i], q = SEG[i + 1], mx = (p[0] + q[0]) / 2 * a, mz = (p[1] + q[1]) / 2 * b, tx = (q[0] - p[0]) * a, tz = (q[1] - p[1]) * b, l = Math.hypot(tx, tz), at = (k, s = 0) => { const x = mx * k + tx / l * s, z = mz * k + tz / l * s; return [F.X(x, z), F.Z(x, z)]; }, P = at(0.8), Q = at(0.5); return { i, mx, mz, ang: Math.atan2(tz, tx), half: l * RIM / 2, at, yaw: Math.atan2(Q[0] - P[0], Q[1] - P[1]) }; });
  return (H = { F, a, b, gates });
}
/** The walls that come up out of the grass: x, z, angle, half length, half width, height. Low ones in the middle, tall ones further out. */
const BLOCKS = [[6, 17, 0, 3, 0.4, 1.2, 1], [6, 33, 0.5, 1.7, 1.7, 2.7, 1], [8, 52, 0.5, 3.4, 1.3, 2.6, 0]].flatMap(([n, r, off, a, b, h, t]) => Array.from({ length: n }, (_, i) => { const q = (i + off) / n * TAU; return [Math.cos(q) * r, Math.sin(q) * r * 0.92, q + (t || i % 2 ? Math.PI / 2 : 0), a, b, h]; }));

/** The pitch as a grid. It is flat, so nothing has to be tried out: only the walls are in the way, and the tunnels lead out of it. */
class Pitch extends Walk {
  constructor({ F, a, b, gates }) {
    const S = 2; super([], { x0: -a, z0: -b, x1: a, z1: b, y0: F.y - 3, y1: F.y + 4 }, S, F); const at = new Map(), y = F.y + 0.15;
    for (let j = 0; j <= 2 * b / S; j++) for (let i = 0; i <= 2 * a / S; i++) {
      const u = -a + i * S, w = -b + j * S, k = size(u / a, w / b); if (k > 0.93 || (k > RIM - 0.01 && !gates.some((g) => { const l = Math.hypot(g.mx, g.mz); return u * g.mx + w * g.mz > 0 && Math.abs(u * g.mz - w * g.mx) / l < g.half * 0.8; }))) continue;
      if (Math.hypot(u, w) < 1.3 || BLOCKS.some(([x, z, q, p, r]) => { const c = Math.cos(q), s = Math.sin(q), dx = u - x, dz = w - z; return Math.abs(dx * c + dz * s) < p + 0.55 && Math.abs(dz * c - dx * s) < r + 0.55; })) continue; at.set(j * 4096 + i, this.node(i, y, j));
    }
    for (const [q, k] of at) for (const o of [1, -1, 4096, -4096]) { const r = at.get(q + o); if (r !== undefined) this.L[k].push(r); } this.h = this.X.length; this.done = true;
  }
}

const PLAN = new Map();
/** Who comes in round w against n players: everybody in order, with the group they come in and what they sit in. */
function plan(w, n) {
  const key = w * 100 + n; let P = PLAN.get(key); if (P) return P; P = { men: [], cars: [], q: 0 }; PLAN.set(key, P); (ROUNDS[w - 1] || []).slice(1).forEach((L, q) => {
    P.q = q + 1; for (const [k, c] of L) { const V = RIDES[k], m = V ? c + (V.more ? n - 1 >> 1 : 0) : Math.round(c * (1 + 0.45 * (n - 1))); for (let i = 0; i < m; i++) if (V) { P.cars.push({ k, q }); V.men.forEach((o, s) => P.men.push({ k: o, q, v: P.cars.length - 1, s })); } else P.men.push({ k, q, v: -1, s: i }); }
  }); return P;
}

// ---------------------------------------------------------------- what it is made of, put together once
let SHAPES = null;
function shapes() {
  if (SHAPES) return SHAPES; const { a, b, gates } = bowl(), K = lin('#8b9096'), Y = lin('#f2b705'), DK = lin('#1c1f24'), OR = lin('#ff6a2a').map((v) => v * 1.6), GO = lin('#ffc23a'), St = lin('#5a6068');
  const blocks = new SolidBuf(), strip = new SolidBuf(); for (const [x, z, q, p, r, h] of BLOCKS) { const f = o0.child(x, z, q); blocks.box(f, 0, 0, p, r, 0, h, h > 2 ? lin('#4b5259') : K); blocks.box(f, 0, 0, p + 0.05, r + 0.05, h - 0.14, h, DK); const n = Math.round(p * 2 / 0.9); for (let i = 0; i < n; i++) if (i % 2) for (const s of [-1, 1]) blocks.box(f, -p + (i + 0.5) * p * 2 / n, s * (r + 0.012), p / n, 0.012, 0.1, 0.34, Y); for (const s of [-1, 1]) strip.box(f, 0, s * (r + 0.06), p * 0.94, 0.02, h - 0.1, h - 0.05, OR); }
  const fence = new SolidBuf(); for (let i = 0; i < N; i++) { if (i % 9 === 4) continue; const P = SEG[i], Q = SEG[i + 1], x0 = P[0] * a * RIM, z0 = P[1] * b * RIM, x1 = Q[0] * a * RIM, z1 = Q[1] * b * RIM, l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 1.15); for (let k = 0; k < n; k++) { const t = k / n; fence.box(o0.child(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(z1 - z0, x1 - x0)), 0, 0, k ? 0.03 : 0.09, k ? 0.03 : 0.09, 0, k ? HIGH - 0.1 : HIGH + 0.2, k ? St : DK); } for (const y of [1.5, 3.3, HIGH - 0.1]) fence.beam(o0, x0, y, z0, x1, y, z1, 0.045, DK); }
  const w = gates[0].half, gate = new SolidBuf(), sign = new SolidBuf(); for (let x = -w; x <= w + 0.01; x += w / 9) gate.box(o0, x, 0, 0.06, 0.06, 0, HIGH, GO); for (const y of [0.25, 1.8, 3.4, HIGH - 0.1]) gate.box(o0, 0, 0, w, 0.09, y - 0.08, y + 0.08, DK, true); for (const s of [-1, 1]) { gate.box(o0, s * w, 0, 0.22, 0.22, 0, HIGH + 0.3, DK); sign.box(o0, s * w, 0, 0.24, 0.24, HIGH + 0.32, HIGH + 0.62, OR); }
  // the bell, and the cup above it that nobody ever gets to take home
  const post = new SolidBuf(), cup = new SolidBuf(), wood = lin('#5b3a22'); post.box(o0, 0, 0, 0.55, 0.55, 0, 1.1, DK); post.box(o0, 0, 0, 0.62, 0.62, 0, 0.16, GO); post.box(o0, 0, 0, 0.6, 0.6, 1.04, 1.1, GO); for (const s of [-1, 1]) { post.box(o0, 0, s * 0.57, 0.26, 0.03, 0.5, 0.98, wood); post.box(o0, s * 0.57, 0, 0.03, 0.26, 0.5, 0.98, wood); }
  for (const [x, z] of [[0, 0.62], [0, -0.62], [0.62, 0], [-0.62, 0]]) { cup.cyl(o0.child(x, z), 0, 0, 0.15, 0.12, 0.64, 0.74, 14, GO, false); cup.cyl(o0.child(x, z), 0, 0, 0.12, 0.03, 0.74, 0.82, 14, GO); } cup.cyl(o0, 0, 0, 0.3, 0.2, 1.1, 1.2, 20, GO); cup.cyl(o0, 0, 0, 0.09, 0.07, 1.2, 1.52, 12, GO, false); cup.cyl(o0, 0, 0, 0.12, 0.44, 1.52, 2.1, 24, GO, false); cup.cyl(o0, 0, 0, 0.47, 0.47, 2.1, 2.16, 24, GO); for (const s of [-1, 1]) { cup.beam(o0, s * 0.42, 2, 0, s * 0.72, 1.98, 0, 0.035, GO); cup.beam(o0, s * 0.72, 1.98, 0, s * 0.66, 1.66, 0, 0.035, GO); cup.beam(o0, s * 0.66, 1.66, 0, s * 0.26, 1.6, 0, 0.035, GO); }
  // the scoreboard hangs from the roof on four long cables
  const cube = new SolidBuf(), neon = new SolidBuf(), y0 = 13.6, y1 = 21.4, c0 = 6.6; cube.box(o0, 0, 0, c0 + 0.35, c0 + 0.35, y0, y0 + 0.4, DK, true); cube.box(o0, 0, 0, c0 + 0.35, c0 + 0.35, y1 - 0.4, y1, DK, true); cube.box(o0, 0, 0, c0, c0, y0, y1, DK); for (const s of [-1, 1]) for (const c of [-1, 1]) { cube.box(o0, s * (c0 + 0.18), c * (c0 + 0.18), 0.2, 0.2, y0, y1, St); cube.beam(o0, s * c0, y1, c * c0, s * a * 0.74 * 0.766, 25.2, c * b * 0.74 * 0.766, 0.05, DK); } neon.box(o0, 0, 0, c0 + 0.43, c0 + 0.43, y0 + 0.41, y0 + 0.53, OR); neon.box(o0, 0, 0, c0 + 0.43, c0 + 0.43, y1 - 0.53, y1 - 0.41, OR);
  // one of the people in the stands, with their arms down and with their arms up
  const fan = (up) => { const f = new SolidBuf(), W = [1, 1, 1]; f.box(o0, 0, 0, 0.23, 0.13, 0.6, 1.42, W); for (const s of [-1, 1]) f.box(o0, s * 0.29, 0, 0.055, 0.06, up ? 1.3 : 0.86, up ? 1.95 : 1.4, W); return f.geometry(); }, head = new SolidBuf(); head.box(o0, 0, 0, 0.105, 0.115, 1.46, 1.72, [1, 1, 1]);
  return (SHAPES = Object.fromEntries(Object.entries({ blocks, strip, fence, gate, sign, post, cup, cube, neon, head }).map(([k, v]) => [k, v.geometry()]).concat([['fan', fan(false)], ['wild', fan(true)]])));
}

export class Cauldron extends Heist {
  constructor(g) {
    const B = bowl(); super(g, { ...D, x: B.F.x, z: B.F.z, pin: [B.F.x, B.F.z] }); g.cauldron = this; this.B = B; this.foe = []; this.rise = this.ex = this.hum = this.cntT = 0; this.gy = [0, 0, 0, 0]; this.bars = [null, null, null, null]; this.cols = []; this.shots = []; this.guards = new Lineup(this);
    this.mcA = { uid: 'mc-midnight', vc: 'mc', kind: 'ped', sort: 'civ', look: { body: 'm', voice: 0 }, p: new V3(), dist: 0, sayT: 0, head(v) { return v.copy(this.p); } };
    g.on('blips', (L) => { if (!this.on || !this.S.go || this.shutOut) return; for (const a of this.foe) if (!a.dead) L.push({ x: a.p.x, z: a.p.z, icon: 'dot', col: '#ff2e63', edge: this.foe.length < 5 }); });
    g.on('death', (a) => { if (!this.on || !this.S.go) return; if (a.team === 'ring') { this.ex = Math.min(1, this.ex + 0.22); if (R() < 0.2) this.cheer(0.7); } else if (a.kind === 'player' && this.spot(a.p)) { this.cheer(0.9, 0.72); this.mc('ring dead'); } });
  }
  /** Where a point is: 0 in the middle, 1 at the outer wall. */
  k(p) { const { F, a, b } = this.B, x = p.x - F.x, z = p.z - F.z; return size((x * F.c + z * F.s) / a, (z * F.c - x * F.s) / b); }
  spot(p, e = 0) { const y = p.y - this.B.F.y; return y > -4 && y < 48 + e && this.k(p) < RIM + 0.01 + e / 130; }
  where(p) { return p.y < this.B.F.y + 30 && this.k(p) < RIM + 0.01 ? 'pitch' : null; }
  there(p) { return p.y < this.B.F.y + 8 && this.k(p) < RIM; }
  deep(p) { return p.y < this.B.F.y + 24 && this.k(p) < RIM - 0.02; }
  near() { return false; }
  begins() { return false; }
  /** The tunnel somebody is closest to. */
  exit(p) { let b = null, bd = 1e9; for (const d of this.B.gates) { const [x, z] = d.at(0.7), q = Math.hypot(x - p.x, z - p.z); if (q < bd) { bd = q; b = d; } } return b; }
  outside(p) { const [x, z] = this.exit(p.p).at(1.08); return [x, groundAt(x, z, this.B.F.y + 2).h + 0.1, z]; }
  clean(k, v, t) { return k === 'nn' || k === 'sp' ? clamp(Math.floor(+v) || 0, 0, 2000) : super.clean(k, v, t); }
  /** How many there were when this round began. */
  get size() { return clamp(this.S.nn - this.S.wv * 100, 1, 16); }
  /** Are the gates open for whoever has had enough? */
  rest(t) { const S = this.S; return !!S.wv && !S.vd && S.br > S.wt && t < S.br + REST + 1; }
  /** The two tunnels a group comes out of. */
  doors(w, q) { const i = (w + q) % 4; return [i, (i + 2) % 4]; }
  wide(i, t) { const S = this.S, q = S.sp - S.wv * 10 - 1; return this.rest(t) || (!!S.wv && q >= 0 && t < S.sq + (S.wv === LAST && !q ? 15 : 9) && this.doors(S.wv, q).includes(i)); }
  /** Nobody can be fetched out of here while the gates are shut. */
  hot() { const p = this.g.player, S = this.S; return this.on && !!p && !!S.go && !S.vd && this.role(p) === 1 && this.k(p.p) < RIM && !this.rest(this.g.time); }
  get state() { const n = this.g.prof.stats.best.ring; return super.state + (n ? `. Your best: ${n >= LAST ? 'all ten rounds' : `round ${n}`}` : ''); }
  round(w) { const t = this.g.time; this.set('nn', w * 100 + clamp(this.crowd.length, 1, 16)); this.set('wv', w); this.set('wt', Math.floor(t * HERTZ) / HERTZ); }

  // ---------------------------------------------------------------- what everybody sees and hears of it
  /** The voice from the loudspeakers. */
  mc(k) { const g = this.g, L = SAY[k], p = g.player, a = this.mcA; if (!L || !this.on || !p || p.dead || this.k(p.p) > 1.1 || a.sayT > g.time) return; const V = g.audio?.voices, q = V?.pick(a, k) || { t: one(heard(L, g.prof.set.adult)), sec: 0 }; a.p.copy(p.p).y += 10; a.sayT = g.time + (q.sec || 2) + 0.5; g.hud?.note(`“${esc(q.t)}”`, 'mic'); V?.speak?.(a, q, { horn: true }); }
  cheer(v = 1, rate = 1) { const g = this.g, p = g.player; if (!p) return; const k = clamp(1.5 - this.k(p.p), 0, 1); if (k > 0.02) g.audio?.play?.('cheer', { vol: 0.42 * v * k, rate: rate * rr(0.94, 1.06), world: true }); }
  crew(L) { const old = { ...this.S.c }; super.crew(L); for (const id in this.S.c) if (this.S.c[id] === 2 && old[id] === 1) { const P = this.g.net?.peers.get(id); if (P?.a && !P.a.dead) this.mc('ring out'); } }
  net(m) { super.net(m); const q = m.z; if (Array.isArray(q) && (m.n | 0) === this.S.n && this.on && q.length === 4 && q.every(Number.isFinite) && Math.hypot(q[0] - this.D.x, q[2] - this.D.z) < 160) this.aimed(...q, true); }
  /** The tank has made up its mind where to shoot. */
  aimed(x, y, z, t, heard) { if (!heard) this.tell({ z: [x, y, z, t] }); const s = { x, y, z, t: Math.min(t, this.g.time + 4) }; this.shots.push(s); if (this.shots.length > 4) this.shots.shift(); if (this.g.player && far(s, this.g.player.p) < 12) this.g.sfx?.('beep', this.g.player.p); }
  changed(k, old) {
    const g = this.g, S = this.S, p = g.player, t = g.time; if (k === 'go' && !old) this.enlist(); if (k === 'vd' && !old) { this.jot(); if (this.on && p && !p.dead && this.role(p) === 1 && this.k(p.p) < RIM + 0.05) this.won(); } if (!this.on || !p) return; const me = !p.dead && this.role(p) === 1 && this.k(p.p) < 1;
    if (k === 'go' && !old) { this.ex = 1; g.audio?.need?.(['crowd', 'cheer', 'ringside']); g.sfx?.('ringside', p.p); setTimeout(() => this.cheer(1), 900); this.mc('ring open'); }
    else if (k === 'wt' && S.wt > old) { this.ex = 1; this.cheer(0.9); if (me) { g.hud?.banner(`Round ${S.wv}`, ROUNDS[S.wv - 1]?.[0] || '', 'act', 2300); g.sfx?.('ringside', p.p); this.mc(`ring w${S.wv}`); if (S.wv === LAST) g.hud?.note('Red circles on the grass: that’s where the big gun is about to hit. Don’t be there.', 'target', true); } }
    else if (k === 'br' && S.br > old) { this.ex = 1; this.cheer(1); if (!me) return; g.sfx?.('win', p.p); this.supplies(); g.hud?.note(`<b>Round ${S.wv} is over.</b> The gates are open: walk out with <b>${fmtMoney(POT[S.wv - 1])}</b>, or stay for more.`, 'trophy'); if (t - S.br < 3) this.mc('ring rest'); }
  }
  /** Something for everybody who stays, around the bell. */
  supplies() { const g = this.g, S = this.S, F = this.B.F, L = [['armor', 60], ['health', 60], ['ammo', 'rifle', 110], ['ammo', 'light', 110], ['ammo', 'shell', 30], ['ammo', 'long', 15]]; if (S.wv === LAST - 1) L.push(['gun', 'rpg-dva', 1], ['ammo', 'boom', 5]); if (S.wv > 4) L.push(['armor', 60], ['health', 60]); L.forEach(([k, v, n], i) => { const q = i / L.length * TAU, x = Math.cos(q) * 3.2, z = Math.sin(q) * 3.2; g.life.drop(k, F.X(x, z), F.y + 1, F.Z(x, z), v, { n, life: REST + 40 }); }); }
  /** Out of the gate, with what is in the pot. */
  leave(n) { const g = this.g, pot = POT[n - 1] || 0, B = g.prof.stats.best; this.mark(2); this.over = this.S.n + 1; if (!pot) { g.hud?.note(D.say.left, 'lock'); return; } B.ring = Math.max(B.ring || 0, n); g.earn(pot, { xp: 120 * n }); g.hud?.banner(fmtMoney(pot), `You walked out after round ${n}`, '', 5200); g.sfx?.('win', g.player.p); this.mc('ring out'); }
  won() {
    const g = this.g, p = g.player, { F, gates } = this.B, B = g.prof.stats.best, first = !g.prof.guns[RARE]; B.ring = LAST; this.ex = 1.6; g.earn(POT[LAST - 1] + (first ? 0 : 250000), { xp: 4000 }); g.hud?.banner(fmtMoney(POT[LAST - 1]), 'Last one standing', '', 7000); g.sfx?.('goal', p.p); this.cheer(1.2); setTimeout(() => this.cheer(1.2, 1.1), 2600); this.mc('ring won');
    if (first) { g.life.give(RARE); g.hud?.note('The crowd throws flowers, shoes and this: <b>Extra Time</b>. No shop has ever seen it.', 'guns', true); } else g.hud?.note('You already have the gun, so the crowd threw in another <b>$250,000</b>.', 'cash', true); const f = g.living?.lux?.fire?.(); if (f?.show) for (const d of gates) { const [x, z] = d.at(0.5); f.show(x, F.y + 1, z, 14, 3, 1, 0.45); }
  }

  // ---------------------------------------------------------------- the parts of it
  build() {
    const g = this.g, { F, a, b, gates } = this.B, Z = shapes(), G = (this.grp = new THREE.Group()); this.on = true; this.gold ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide }); G.position.set(F.x, F.y, F.z); G.rotation.y = -F.ang;
    const add = (geo, mat, to = G) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = mat !== M.glow; to.add(m); return m; }; this.low = new THREE.Group(); this.mBlocks = add(Z.blocks, M.solid, this.low); add(Z.strip, M.glow, this.low); G.add(this.low); this.mFence = add(Z.fence, M.solid); this.mGates = gates.map((d) => { const q = new THREE.Group(); add(Z.gate, M.solid, q); add(Z.sign, M.glow, q); q.position.set(d.mx * RIM, 0, d.mz * RIM); q.rotation.y = -d.ang; G.add(q); return q; }); add(Z.post, M.solid); add(Z.cup, this.gold); add(Z.cube, M.solid).castShadow = false; add(Z.neon, M.glow);
    if (!this.tex) { const c = document.createElement('canvas'); c.width = 512; c.height = 288; this.pen = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.face = new THREE.MeshBasicMaterial({ map: this.tex }); this.face.color.setScalar(1.5); this.plane = new THREE.PlaneGeometry(12.6, 7); this.ringGeo = new THREE.RingGeometry(3.7, 4.6, 40).rotateX(-Math.PI / 2); this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.12), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }); }
    for (let i = 0; i < 4; i++) { const m = add(this.plane, this.face); m.castShadow = m.receiveShadow = false; m.rotation.y = i * Math.PI / 2; m.position.set(Math.sin(m.rotation.y) * 6.66, 17.5, Math.cos(m.rotation.y) * 6.66); } this.rings = [0, 1].map(() => { const m = new THREE.Mesh(this.ringGeo, this.ringMat); m.visible = false; g.scene.add(m); this.parts.push(m); return m; }); g.scene.add(G); this.parts.push(G);
    this.walk ||= new Pitch(this.B); this.bell ||= makeBox(F.x, F.z, F.ang, 0.6, 0.6, F.y, F.y + 1.6, 'metal'); addBox(this.bell); const S = this.S, up = S.go && !S.vd ? 1 : 0; this.rise = up; this.gy = up ? [1, 1, 1, 1] : [0, 0, 0, 0]; this.bk = ''; this.fans = null; this.walls ||= [...BLOCKS.map(([x, z, q, p, r, h]) => makeBox(F.X(x, z), F.Z(x, z), F.ang + q, p, r, F.y - 0.2, F.y + h, 'concrete')), ...SEG.slice(0, N).flatMap((P, i) => { if (i % 9 === 4) return []; const Q = SEG[i + 1], x = (P[0] + Q[0]) / 2 * a * RIM, z = (P[1] + Q[1]) / 2 * b * RIM, dx = (Q[0] - P[0]) * a * RIM, dz = (Q[1] - P[1]) * b * RIM; return [makeBox(F.X(x, z), F.Z(x, z), F.ang + Math.atan2(dz, dx), Math.hypot(dx, dz) / 2 + 0.1, 0.12, F.y - 0.2, F.y + HIGH, 'metal')]; })];
    this.gbox ||= gates.map((d) => makeBox(F.X(d.mx * RIM, d.mz * RIM), F.Z(d.mx * RIM, d.mz * RIM), F.ang + d.ang, d.half + 0.2, 0.16, F.y - 0.2, F.y + HIGH, 'metal'));
  }
  solid(v) { if (v === !!this.cols.length) return; if (v) this.cols = this.walls.map(addBox); else { this.cols.forEach(removeBox); this.cols = []; } }
  bar(i, v) { if (v === !!this.bars[i]) return; if (v) this.bars[i] = addBox(this.gbox[i]); else { removeBox(this.bars[i]); this.bars[i] = null; } }
  strike() { const g = this.g; for (const m of this.parts) g.scene.remove(m); this.parts = []; if (this.fans) for (const f of this.fans) f.dispose(); this.fans = null; this.solid(false); this.bars.forEach((_, i) => this.bar(i, false)); removeBox(this.bell); this.shots.length = 0; this.foe = []; this.on = this.host = false; this.in = null; this.crowd = []; this.mob = []; this.side(''); this.guards.clear(); }
  renewed() { this.foe = []; this.shots.length = 0; this.guards.calm = 0; }
  /** The people in the stands: three crowds that jump at different times. */
  seats() {
    const g = this.g, { a, b } = this.B, Z = shapes(), n = [800, 1700, 2800, 4200][g.q] || 1700, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), p = new V3(), up = new V3(0, 1, 0), C = new THREE.Color(), TOPS = ['#ff2e63', '#ffb52e', '#1fb5a8', '#f1ead9', '#3a86ff', '#ff6b35', '#22262e', '#8a4fc8', '#d6254d', '#e8e2d6'], SKIN = ['#8d5a3c', '#c98f66', '#e6b48c', '#5c3a26', '#f0c8a4']; this.fanMat ||= new THREE.MeshLambertMaterial({ vertexColors: true }); this.fans = [0, 1, 2].map((i) => {
      const k = Math.round(n / 3), f = new THREE.Group(), body = new THREE.InstancedMesh(i === 1 ? Z.wild : Z.fan, this.fanMat, k), head = new THREE.InstancedMesh(Z.head, this.fanMat, k); for (let j = 0; j < k; j++) {
        let e, r; do { e = Math.floor(R() * N); r = Math.floor(R() * 13); } while (r % 5 === 4 || (e % 9 === 4 && r < 6)); const t = rr(0.06, 0.94), P = SEG[e], Q = SEG[e + 1], c = 0.6 + 0.35 * (r + 0.42) / 14, x = (P[0] + (Q[0] - P[0]) * t) * a * c, z = (P[1] + (Q[1] - P[1]) * t) * b * c, h = 1.4 + 17.2 * r / 13, v = rr(0.9, 1.08); q.setFromAxisAngle(up, Math.atan2(-x, -z) + rr(-0.3, 0.3)); m.compose(p.set(x, h, z), q, s.set(v, v, v)); body.setMatrixAt(j, m); head.setMatrixAt(j, m); body.setColorAt(j, C.set(TOPS[Math.floor(R() * TOPS.length)])); head.setColorAt(j, C.set(SKIN[Math.floor(R() * SKIN.length)]));
      } f.add(body, head); f.dispose = () => { body.dispose(); head.dispose(); }; this.grp.add(f); return f;
    });
  }
  /** What the scoreboard says: a line, something big, another line. */
  draw([a, b, c]) {
    const x = this.pen, big = String(b).length; x.fillStyle = '#07090c'; x.fillRect(0, 0, 512, 288); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ff6a2a'; x.font = '700 40px "Bebas Neue", Impact, sans-serif'; x.fillText(a, 256, 46, 480); x.fillStyle = '#fff3d6'; x.font = `700 ${big > 9 ? 92 : big > 6 ? 108 : 132}px "Bebas Neue", Impact, sans-serif`; x.fillText(b, 256, 148, 484); x.fillStyle = '#ffc93c'; x.font = '700 46px "Bebas Neue", Impact, sans-serif'; x.fillText(c, 256, 244, 480); x.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 288; y += 4) x.fillRect(0, y, 512, 1.4); this.tex.needsUpdate = true;
  }
  board(t) {
    const S = this.S, w = this.wait(), T = !S.go ? (w ? ['Next show in', `${Math.ceil(w / 60)} min`, 'Bring a friend'] : ['Last one standing', fmtMoney(POT[LAST - 1]), 'Ring the bell']) : S.vd ? ['Last one standing', fmtMoney(POT[LAST - 1]), 'What a night'] : !S.wv ? ['Nobody leaves', String(Math.max(0, Math.ceil(S.go + READY - t))), 'Get ready'] : this.rest(t) ? [`Round ${S.wv} is over`, fmtMoney(POT[S.wv - 1]), `Leave or stay: ${Math.max(0, Math.ceil(S.br + REST - t))}`] : [`Round ${S.wv} of ${LAST}`, `${this.left} left`, `Pot ${fmtMoney(POT[S.wv - 1])}`], k = T.join('|'); if (k !== this.bk) { this.bk = k; this.draw(T.map((s) => s.toUpperCase())); }
  }
  /** How many of this round are still to be dealt with, those who haven't come out yet included. */
  get left() { const S = this.S; if (!S.wv) return 0; const P = plan(S.wv, this.size), q = S.sp - S.wv * 10; let n = this.foe.length; for (const m of P.men) if (m.q >= q) n++; return n; }

  frame(t, dt, p) {
    const g = this.g, S = this.S, { F, gates } = this.B, fx = g.fx, live = !!S.go && !(S.vd && t > S.vd + 7), k = this.k(p.p), mine = this.role(p) === 1 && !p.dead; if ((this.cntT -= dt) <= 0) { this.cntT = 0.25; const id = `cd${S.n}.w`; this.foe = [...g.actors.values()].filter((a) => !a.dead && !a.gone && a.uid.startsWith(id)); }
    this.rise = clamp(this.rise + (live ? dt : -dt) / 2.4, 0, 1); const e = this.rise * this.rise * (3 - 2 * this.rise); this.low.position.y = (e - 1) * 3; this.mFence.position.y = (e - 1) * (HIGH + 0.4); this.low.visible = this.mFence.visible = this.rise > 0; this.solid(live && this.rise > 0.86); if (this.rise > 0 && this.rise < 1 && live) { fx.shake = Math.max(fx.shake, 0.12); if (R() < dt * 40) { const q = BLOCKS[Math.floor(R() * BLOCKS.length)]; fx.p(0, F.X(q[0], q[1]) + rr(-2, 2), F.y + 0.2, F.Z(q[0], q[1]) + rr(-2, 2), rr(-1, 1), rr(0.5, 2), rr(-1, 1), 1.4, 0.6, 2.2, 0.5, 0.46, 0.38, 0.5); } }
    gates.forEach((d, i) => { const shut = live && !this.wide(i, t), v = (this.gy[i] = clamp(this.gy[i] + (shut ? dt : -dt) / 1.1, 0, 1)), m = this.mGates[i]; m.visible = v > 0; m.position.y = (v * v * (3 - 2 * v) - 1) * (HIGH + 0.8); this.bar(i, shut && v > 0.55); });
    if (live && !this.fans) this.seats(); this.ex = damp(this.ex, live ? 0.22 : 0, 0.45, dt); if (this.fans) this.fans.forEach((f, i) => { f.visible = this.rise > 0.25; f.position.y = Math.abs(Math.sin(t * (4.4 + i * 0.8) + i * 2)) * (0.03 + this.ex * 0.36) - (1 - e) * 1.6; }); if (live && (this.hum -= dt) <= 0) { this.hum = 4; const v = (0.1 + this.ex * 0.2) * clamp(1.5 - k, 0, 1); if (v > 0.01) g.audio?.play?.('crowd', { vol: v, rate: rr(0.95, 1.05), world: true }); }
    this.board(t); if (S.wv && !S.vd && t > S.sq && t < S.sq + 2.2) for (const i of this.doors(S.wv, Math.max(0, S.sp - S.wv * 10 - 1))) for (const s of [-1, 1]) if (R() < dt * 34) { const [x, z] = gates[i].at(RIM - 0.02, s * (gates[i].half + 0.5)); fx.p(3, x, F.y + 0.4, z, rr(-0.6, 0.6), rr(8, 13), rr(-0.6, 0.6), rr(0.4, 0.8), 0.7, 1.9, 1, 1, 1, 0.95, { add: 0.8, drag: 1.1 }); }
    this.shots = this.shots.filter((s) => t < s.t + 0.25); this.rings.forEach((m, i) => { const s = this.shots[i]; m.visible = !!s; if (!s) return; const q = clamp((s.t - t) / FUSE, 0, 1); m.position.set(s.x, F.y + 0.36, s.z); m.scale.setScalar(0.55 + q * 0.75); });
    if (!live || !mine) return; if (k < RIM + 0.03) { if (g.heat) g.heat.safe = Math.max(g.heat.safe, t + 1.5); return; } if (S.vd || k > 1.4) return;
    if (!S.wv) return void (k > 0.64 && this.leave(0)); if (this.rest(t)) return void (k > 0.64 && this.leave(S.wv)); if (t < S.wt + 4) return this.leave(S.wv - 1); const [x, z] = this.exit(p.p).at(0.55); if (p.veh) p.leave(true); p.p.set(x, F.y + 0.3, z); p.v.set(0, 0, 0); this.last = null; g.hud?.note('Nobody leaves during a round.', 'lock');
  }
  told(t, p) {
    const S = this.S, g = this.g; let h = ''; if (S.go && !S.vd && this.role(p) === 1 && !p.dead && !g.jobs?.cur) { const c = (s) => `0:${String(Math.max(0, Math.ceil(s))).padStart(2, '0')}`; h = !S.wv ? `<h4>First round in</h4><div class="big">${c(S.go + READY - t)}</div>` : this.rest(t) ? `<h4>The gates are open</h4><div class="big">${c(S.br + REST - t)}</div><p>Walk out with <b>${fmtMoney(POT[S.wv - 1])}</b>, or stay. After round ${S.wv + 1} it’s ${fmtMoney(POT[S.wv])}</p>` : `<h4>Round ${S.wv} of ${LAST}</h4><div class="big">${this.left} left</div><p>${fmtMoney(POT[S.wv - 1])} if you live</p>`; } this.side(h);
    if (!S.go && !g.prof.seen.ring && this.k(p.p) < 0.5) { g.prof.seen.ring = 1; g.prof.save(); g.hud?.tip('ring1', 'See the bell under the cup? Ring it, and the gates shut: ten rounds, and the pot grows with every one. You can walk out after each of them, or die trying to get more.'); }
  }

  // ---------------------------------------------------------------- hands on
  offer(p) {
    const S = this.S, F = this.B.F, g = this.g; if (p.veh || S.go || g.jobs?.cur || Math.hypot(p.p.x - F.x, p.p.z - F.z) > 2.3) return null; const w = this.wait(), n = g.net?.on ? this.ready() : 0, T = [F.x, F.y + 1.1, F.z]; if (w) return this.act('no', `The next show begins in ${Math.ceil(w / 60)} min`, 0, T, () => {});
    return this.act('bell', `Hold [use] to ring the bell. Ten rounds, and you can walk out after each${n > 1 ? `. ${n} of you are here` : ''}`, 1.4, T, () => this.ring());
  }
  ring() {
    const g = this.g, F = this.B.F, t = Math.floor(g.time * HERTZ) / HERTZ, no = (s, i) => g.hud?.note(s, i); if (this.S.go) return; if (g.heat?.level) return no('Lose the police first. They’re not on the guest list.', 'police');
    for (const v of [...g.vehNear(F.x, F.z, 95)]) { if (v.gone || this.k(v.p) > RIM || v.p.y > F.y + 25) continue; if (v.dead && v.mode !== 'remote') g.dropVehicle(v); else return no('Get everything with wheels off the pitch first.', 'cars'); } this.set('go', t); this.set('al', t);
  }
}

class Lineup extends Guards {
  constructor(C) { super(C, { tag: 'cd', team: 'ring', kind: KIND, posts: [], base: bowl().F.y + 1, eye: [130, 130], ear: 200, few: [3, 4], radio: [0.1, 0.2], crew: ['thug', 'thug'], fleet: { cars: ['hellbent'], heli: 'osprey-utility' }, say: { spot: 'ring spot', alarm: 'ring spot', wave: 'ring spot', flee: 'ring spot', chase: 'ring spot' } }); }
  sortOf(a) { const q = /w(\d+)_(\d+)$/.exec(a.uid); return (q && plan(+q[1], this.C.size).men[+q[2]]?.k) || 'thug'; }
  fit(a) { super.fit(a); const m = a.ai; if (m.K.hold) { m.hold = 2; m.home = [a.p.x, a.p.y, a.p.z]; } }
  /** Whoever is up on the roof stays exactly where they are. */
  man(a, m, dt) { super.man(a, m, dt); if (m.K?.hold) a.wx = a.wz = 0; }
  /** Those without a gun don't wait for their turn. */
  turns() { super.turns(); for (const a of this.men.values()) if (a.ai?.K?.rush) a.ai.go = true; }
  /** One round after the other. Within a round, the next group comes when most of the last one is gone. */
  send(S, n, id) {
    const C = this.C, t = this.g.time; if (!S.go || S.vd || !n) return; if (!S.wv) { if (t > S.go + READY) C.round(1); return; } if (S.br > S.wt) { if (t > S.br + REST) C.round(S.wv + 1); return; }
    const P = plan(S.wv, C.size), q = Math.max(0, S.sp - S.wv * 10), live = C.foe.length; if (q < P.q && (q ? (live <= 1 + n && t - S.sq > 7) || t - S.sq > 22 : t > S.wt + 1.5)) { this.squad(P, q, id); C.set('sq', Math.floor(t * HERTZ) / HERTZ); C.set('sp', S.wv * 10 + q + 1); this.calm = 0; return; }
    if (q < P.q || live) { this.calm = 0; if (q >= P.q && live < 4 && t - S.sq > 150) for (const a of C.foe) if (!a.veh && a.mode !== 'remote' && !this.g.seen(a.p.x, a.p.y + 1, a.p.z)) this.g.dropActor(a); return; } this.calm = (this.calm || 0) + 0.3; if (this.calm > 1.1) C.set(S.wv >= LAST ? 'vd' : 'br', t);
  }
  squad(P, q, id) {
    const g = this.g, C = this.C, S = C.S, { F, a: ha, b: hb, gates } = C.B, w = S.wv, G = C.doors(w, q).map((i) => gates[i]), cars = {}, mix = P.cars.some((c) => c.q === q) && P.men.some((m) => m.q === q && m.v < 0); let nv = 0, nm = 0; P.cars.forEach((c, i) => { if (c.q === q) { cars[i] = this.park(c, `${id}x${w}_${i}`, mix ? G[1] : G[nv % 2], mix ? (nv % 2 ? 2.4 : -2.4) : (nv >> 1) * 4.8 - (nv > 1 ? 2.4 : 0), nv >> (mix ? 1 : 2), i); nv++; } });
    P.men.forEach((m, i) => {
      if (m.q !== q) return; const uid = `${id}w${w}_${i}`, seed = S.n * 31 + w * 17 + i * 7; let a; if (m.v >= 0) { const v = cars[m.v]; a = this.spawn(uid, m.k, seed, v.p.x, v.p.y, v.p.z, v.yaw); a.veh = v; a.seat = m.s; v.seats[m.s] = a; }
      else if (m.k === 'sniper') { const u = m.s % 4, k = 0.754, s = (m.s >> 2) * 9, x = [0, 1, 0, -1][u] * ha * k + (u % 2 ? 0 : s), z = [1, 0, -1, 0][u] * hb * k + (u % 2 ? s : 0); a = this.spawn(uid, m.k, seed, F.X(x, z), groundAt(F.X(x, z), F.Z(x, z), F.y + 28).h, F.Z(x, z), Math.atan2(F.x - F.X(x, z), F.z - F.Z(x, z))); }
      else { const d = mix ? G[0] : G[nm % 2], h = mix ? nm : nm >> 1, [x, z] = d.at(0.655 + h * 0.017, h % 2 ? 2.3 : -2.3); nm++; a = this.spawn(uid, m.k, seed, x, groundAt(x, z, F.y + 1.5).h, z, d.yaw); if (nm === 1) g.peds?.say(a, 'ring spot'); } a.equip(a.pack);
    });
  }
  /** Puts one of their vehicles into a tunnel, or into the sky. */
  park(c, uid, d, side, row, i) {
    const g = this.g, F = this.C.B.F, V = RIDES[c.k], sky = c.k === 'heli'; let [x, z] = d.at(sky ? 1.7 : c.k === 'tank' ? 0.72 : 0.8 + row * 0.05, side); const v = g.addVehicle(V.id, x, z, d.yaw, { y: sky ? F.y + 66 : groundAt(x, z, F.y + 1.5).h + 0.1, uid, owner: g.myId, paint: V.paint }); Object.assign(v, { engine: true, keep: true, sleep: 0, npc: { kind: 'merc', seed: i }, mates: 'ring' }); g.traffic?.cars.delete(v); if (sky) v.rotor = 1; if (c.k === 'tank') this.tin(v); return v;
  }
  /** Bullets do get through this one, it just takes a while. */
  tin(v) { const h = 3000 * (1 + 0.55 * (this.C.size - 1)); if (v.maxHp !== h) { v.hp *= h / v.maxHp; v.maxHp = h; } }
  prey(p, r) { let b = null, d = r; for (const o of this.C.crowd) { const q = far(o.p, p); if (!o.dead && q < d) { d = q; b = o; } } return b; }
  update(dt) {
    super.update(dt); const g = this.g, C = this.C, S = C.S, t = g.time; if (!C.on) return;
    for (const v of [...g.vehicles.values()]) {
      const q = CAR.exec(v.uid); if (!q || v.gone) continue; const w = +q[2], c = w === S.wv ? plan(w, C.size).cars[+q[3]] : null, player = v.seats.some((a) => a?.kind === 'player'); if (c?.k === 'tank') this.tin(v); if (v.mode === 'remote') { if (C.host && this.hostT > 1 && !player) g.net?.claim(v); continue; } if (player) { v.keep = false; continue; } v.keep = true; v.mates = 'ring';
      const L = v.seats.filter((a) => a && !a.dead); if (+q[1] !== S.n || (!L.length && (v.idle = (v.idle || 0) + dt) > (w === S.wv ? 40 : 6) && (v.idle > 60 || !g.seen(v.p.x, v.p.y, v.p.z)))) { g.dropVehicle(v); for (const a of L) if (!a.gone) g.dropActor(a); continue; } if (L.length) this.steer(v, c?.k || 'car', L, dt);
    }
    // nobody stays behind in a tunnel whose gate has shut
    if ((this.inT = (this.inT || 0) - dt) <= 0) { this.inT = 1; if (C.host) for (const a of this.men.values()) { const m = a.ai; if (a.veh || a.dead || a.mode === 'remote' || !m || m.K?.hold) continue; const k = C.k(a.p); m.out = k > RIM ? (m.out || 0) + 1 : 0; if (m.out > 11 && t > S.sq + 15) { m.out = 0; const [x, z] = C.exit(a.p).at(0.56, rr(-3, 3)); a.p.set(x, C.B.F.y + 0.3, z); a.v.set(0, 0, 0); } } }
  }
  /** Round and round, and every now and then straight at somebody. */
  steer(v, k, L, dt) {
    const g = this.g, { F, a, b } = this.C.B, dr = v.driver, V = RIDES[k], m = (v.ring ||= { d: R() < 0.5 ? 1 : -1, t: rr(...(V.calm || [4, 6])), on: false, gt: 2.5 }), p = this.prey(v.p, 500); if (v.dead || !dr || dr.dead || v.flood > 1 || v.brain?.fails > 7) { Object.assign(v.ctl, { thr: 0, hand: 1, steer: 0 }); if (v.speed < 5 || v.dead) for (const q of L) if (q.veh === v) q.leave(false); return; }
    if (!p) { Object.assign(v.ctl, { thr: 0, hand: 1, steer: 0 }); return; } if (k === 'heli') { v.hunt ||= { men: L, ph: R() * TAU, gt: 2 }; this.circle(v, p, dt); return; } const d = far(v.p, p.p), o = p.veh || p; if (V.dash) { m.t -= dt; if (m.on ? m.t <= 0 || d < 3.4 : m.t <= 0) { m.on = !m.on; m.t = m.on ? V.dash : rr(...V.calm); if (!m.on) { if (R() < 0.4) m.d = -m.d; const l = Math.hypot(v.v.x, v.v.z) || 1, X = v.p.x - F.x + v.v.x / l * 60, Z = v.p.z - F.z + v.v.z / l * 60; m.q = Math.atan2((Z * F.c - X * F.s) / b, (X * F.c + Z * F.s) / a); m.qt = 5; } } }
    let x, z, s = V.v0; if (m.on) { const e = clamp(d / V.v1, 0, 1.2); x = p.p.x + o.v.x * e; z = p.p.z + o.v.z * e; s = V.v1; } else { m.qt = this.C.k(v.p) > V.r - 0.08 ? 0 : (m.qt || 0) - dt; const dx = v.p.x - F.x, dz = v.p.z - F.z, q = m.qt > 0 ? m.q : Math.atan2((dz * F.c - dx * F.s) / b, (dx * F.c + dz * F.s) / a) + m.d * V.step, u = Math.cos(q) * a * V.r, w = Math.sin(q) * b * V.r; x = F.X(u, w); z = F.Z(u, w); }
    if (this.C.k(v.p) > RIM - 0.025) { [x, z] = this.C.exit(v.p).at(0.46); s = Math.min(s, 15); } steerTo(v, x, z, s, dt, { cars: true, skip: p.veh, hand: k === 'car' }); if (k === 'tank') return this.cannon(v, m, p, dt); if (d < 60) for (const q of L) if (q !== dr && q.veh === v && sees(g, q, p, 75)) this.gunner(q, v, p, dt);
  }
  /** Whoever sits behind the driver empties a magazine, and then needs a moment. */
  gunner(a, v, p, dt) { const m = a.ai; m.gt = (m.gt ?? 1 + R()) - dt; if (m.gt > 0) return; m.bn = (m.bn || 0) + 1; m.gt = m.bn % 5 ? 0.16 : 1.5 + R() * 1.3; this.g.heat.shot(a, v, v.at((R() < 0.5 ? 1 : -1) * (v.body.W / 2 + 0.15), v.body.H * 0.66, 0.3, new V3()), p, GUN['levanter-nine'], 0.8); }
  /** The helicopter stays above the roof and goes round the middle, not round one player: the stands are higher than they look. */
  circle(v, p, dt) { const m = v.hunt, F = this.C.B.F; m.ph += dt * 0.24; hoverTo(v, F.x + Math.cos(m.ph) * 46, F.y + 29, F.z + Math.sin(m.ph) * 42, p.p.x, p.p.z, dt, 14); this.strafe(v, v.seats[1], m, p, far(v.p, p.p), dt); }
  /** The big gun. It shows where it is going to hit, and a moment later it does. */
  cannon(v, m, p, dt) {
    const g = this.g, t = g.time, dr = v.driver; v.arms ||= [{ ...VARMS.cannon, dmg: 150 }]; if (m.at) { aimTurret(v, m.at, dt); if (t < m.at.t) return; useArms(g, dr, true, m.at, dt); m.at = null; m.gt = rr(1.8, 3) / (1 + 0.15 * (this.C.crowd.length - 1)); return; } useArms(g, dr, false, null, dt); aimTurret(v, p.chest(A), dt); if ((m.gt -= dt) > 0 || v.turOff > 0.6 || !sees(g, dr, p, 170)) return;
    const o = p.veh || p; m.at = new V3(p.p.x + o.v.x * 0.8, p.p.y + 0.25, p.p.z + o.v.z * 0.8); m.at.t = t + FUSE; this.C.aimed(m.at.x, m.at.y, m.at.z, m.at.t);
  }
  clear() { super.clear(); const g = this.g; for (const v of [...g.vehicles.values()]) if (CAR.test(v.uid) && v.mode !== 'remote' && !v.seats.some((a) => a?.kind === 'player')) g.dropVehicle(v); }
}
const CAR = /^cd(\d+)\.x(\d+)_(\d+)$/;
