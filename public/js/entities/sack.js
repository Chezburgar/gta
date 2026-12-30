// What somebody does with their hands while they rob a place. The duffel bag comes round
// from the back to the hip (or down onto the floor for low things), one hand holds it open,
// and the other one brings what there is to take, piece by piece. Everything follows from
// the act that is playing (see Human.play), so the same thing shows for every player.
//   bag    reach for one piece and drop it in           n: what, y: how high, q: how far
//   stow   the second half of that: it is already in the hand
//   reach  the hand is on it, but it isn't loose yet
//   unbag  the other way round, for handing things over
//   load   the whole bag, off the back and into a trunk (n: how full), and unload the other way round
//   work   0 crowbar, 1 dial, 2 wires and locks
import * as THREE from 'three';
import { clamp, lerp, damp, smooth } from '../core/util.js';
import { indoors } from '../render/materials.js';

export const HAUL = new Set(['bag', 'stow', 'reach', 'unbag', 'work', 'load', 'unload']);
/** What can go into a bag. The order travels over the network. */
export const WARES = ['cash', 'gold', 'gems', 'box', 'laptop', 'console', 'tv', 'guitar', 'jar', 'canvas', 'pills', 'chips'];
const TWO = { tv: 0.27, guitar: 0.2, canvas: 0.3, box: 0.17 }, LONG = new Set(['guitar', 'canvas', 'tv']);
/** Takes two hands. */
export const BIG = new Set(Object.keys(TWO));

// ---------------------------------------------------------------- shapes
const C = (c) => new THREE.Color(c);
class Shape {
  constructor() { this.p = []; this.c = []; this.i = []; }
  add(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = geo.clone().rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), a = g.attributes.position, n = this.p.length / 3, k = C(col); for (let j = 0; j < a.count; j++) { this.p.push(a.getX(j), a.getY(j), a.getZ(j)); this.c.push(k.r, k.g, k.b); } const ix = g.index; for (let j = 0; j < (ix ? ix.count : a.count); j++) this.i.push(n + (ix ? ix.getX(j) : j)); return this; }
  box(w, h, d, col, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz); }
  cyl(a, b, h, col, x, y, z, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(a, b, h, 10), col, x, y, z, rx, ry, rz); }
  ball(r, col, x, y, z) { return this.add(new THREE.OctahedronGeometry(r, 0), col, x, y, z); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }
}
const wad = (s, x, y, z, ry = 0) => s.box(0.156, 0.03, 0.068, '#6f9c62', x, y, z, 0, ry).box(0.034, 0.032, 0.07, '#f2ead2', x, y, z, 0, ry);
const bar = (s, x, y, z, ry = 0) => s.add(new THREE.CylinderGeometry(0.036, 0.05, 0.19, 4, 1).rotateY(Math.PI / 4).rotateZ(Math.PI / 2), '#e8b13a', x, y, z, 0, ry);
const MAKE = {
  cash: (s) => { wad(s, 0, 0, 0); wad(s, 0.012, 0.032, 0.006, 0.12); wad(s, -0.008, 0.064, -0.004, -0.09); }, gold: (s) => bar(s, 0, 0, 0),
  gems: (s) => { for (let i = 0; i < 15; i++) { const a = i / 14 * Math.PI * 1.7 + 0.45; s.ball(i % 7 === 0 ? 0.017 : 0.0095, i % 7 === 0 ? '#7fe3ff' : '#f6dd93', Math.sin(a) * 0.062, -0.05 + Math.cos(a) * 0.09, Math.sin(i * 2) * 0.006); } s.ball(0.021, '#e2447a', 0, -0.152, 0.004); s.ball(0.014, '#f4f8ff', 0.05, 0.03, 0.02); },
  box: (s) => s.box(0.32, 0.2, 0.23, '#b98a57').box(0.06, 0.203, 0.233, '#d9c08f'), laptop: (s) => s.box(0.33, 0.022, 0.23, '#8d939b').box(0.05, 0.024, 0.05, '#d8dde2'),
  console: (s) => s.box(0.29, 0.065, 0.2, '#1c1f26').box(0.292, 0.012, 0.202, '#34c5b0').box(0.1, 0.03, 0.06, '#e8e6df', 0.05, 0.05, 0.02), tv: (s) => s.box(0.58, 0.35, 0.035, '#15171b').box(0.55, 0.32, 0.037, '#2b4257').box(0.2, 0.012, 0.12, '#15171b', 0, -0.19, 0),
  guitar: (s) => s.cyl(0.15, 0.15, 0.07, '#a4491f', 0, -0.2, 0, Math.PI / 2).cyl(0.115, 0.115, 0.07, '#a4491f', 0, 0, 0, Math.PI / 2).cyl(0.045, 0.045, 0.073, '#1a120c', 0, -0.06, 0, Math.PI / 2).box(0.05, 0.5, 0.03, '#3b2415', 0, 0.3, 0.01).box(0.08, 0.13, 0.03, '#20130b', 0, 0.58, 0),
  jar: (s) => s.cyl(0.062, 0.062, 0.14, '#cfe0dc').cyl(0.056, 0.056, 0.1, '#c08a3c', 0, -0.018, 0).cyl(0.05, 0.05, 0.02, '#c9ccd0', 0, 0.078, 0), canvas: (s) => s.box(0.62, 0.46, 0.03, '#c99a3d').box(0.54, 0.38, 0.034, '#2f5d73').box(0.24, 0.16, 0.036, '#e0713f', 0.06, -0.05, 0).ball(0.05, '#f4d58a', -0.12, 0.08, 0),
  pills: (s) => { for (const [x, z] of [[-0.035, 0], [0.035, 0.012]]) s.cyl(0.03, 0.03, 0.075, '#e8792f', x, 0, z).cyl(0.031, 0.031, 0.022, '#f6f4ee', x, 0.048, z); }, chips: (s) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) s.cyl(0.024, 0.024, 0.0085, ['#c4243a', '#1f58b5', '#1c1c22'][j], (j - 1) * 0.052, i * 0.0095 - 0.02, (j % 2) * 0.03); },
  // tools, and what lies on top in the bag
  crow: (s) => s.cyl(0.011, 0.011, 0.56, '#b3202c', 0, 0.28, 0).box(0.032, 0.07, 0.01, '#8b1620', 0, 0.01, 0.012, 0.4).box(0.02, 0.075, 0.014, '#8b1620', 0, 0.565, 0.022, 0.9),
  'heap cash': (s) => { for (let i = 0; i < 15; i++) wad(s, ((i * 7) % 11 - 5) * 0.03, 0.012 * (i % 4) - Math.abs((i * 7) % 11 - 5) * 0.004, ((i * 5) % 7 - 3) * 0.022, i * 1.9); }, 'heap gold': (s) => { for (let i = 0; i < 9; i++) bar(s, ((i * 5) % 9 - 4) * 0.036, 0.022 * (i % 3), (i % 4 - 1.5) * 0.045, (i % 3 - 1) * 0.5); },
  'heap gems': (s) => { for (let i = 0; i < 44; i++) s.ball(0.01 + (i % 5) * 0.004, ['#f6dd93', '#7fe3ff', '#e2447a', '#f4f8ff', '#e8b13a', '#5fd08a'][i % 6], ((i * 7) % 17 - 8) * 0.022, (i % 4) * 0.011, ((i * 5) % 9 - 4) * 0.018); }, 'heap goods': (s) => s.box(0.24, 0.08, 0.16, '#b98a57', -0.09, 0, 0, 0, 0.3).box(0.2, 0.05, 0.13, '#1c1f26', 0.12, 0.02, 0.01, 0.1, -0.4).box(0.16, 0.03, 0.11, '#8d939b', 0.02, 0.05, -0.02, 0.2, 0.9),
};
const made = new Map(), shape = (k) => { let g = made.get(k); if (!g) { const s = new Shape(); MAKE[k](s); made.set(k, (g = s.done())); } return g; };

/** A bag lying somewhere, in a trunk. */
export const bagMesh = () => { const m = new THREE.Mesh(bagShape('#16181d', '#e8b13a'), cloth()); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };

/** The bag with its zip open: canvas outside, a dark inside, two handles and two straps round it. Its long side is x, and the rim is at y = 0.1. */
function bagShape(dark, acc) {
  const key = dark + acc; let g = made.get(key); if (g) return g; const s = new Shape(), L = 0.29, W = 0.142, N = 20, p = [], ix = [], out = C(dark).lerp(C('#4a4f5a'), 0.22), inn = C('#08090b'), rim = C('#2c3038'), col = [];
  for (const [y, a, b, c] of [[-0.17, 0.02, 0.02, out], [-0.168, 0.84, 0.66, out], [-0.13, 0.98, 0.93, out], [-0.04, 1.02, 1.06, out], [0.05, 0.99, 0.98, out], [0.096, 0.95, 0.84, rim], [0.1, 0.9, 0.76, rim], [0.05, 0.9, 0.84, inn], [-0.06, 0.92, 0.9, inn], [-0.13, 0.6, 0.6, inn], [-0.135, 0.01, 0.01, inn]]) for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, u = Math.cos(t), v = Math.sin(t), f = (q) => Math.sign(q) * Math.pow(Math.abs(q), 0.62); p.push(f(u) * L * a, y - (y > 0.09 ? u * u * 0.012 : 0), f(v) * W * b); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < 10; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; ix.push(a, a + N, b, b, a + N, b + N); } s.p = p; s.c = col; s.i = ix;
  for (const x of [-0.13, 0.13]) for (const z of [-1, 1]) s.box(0.034, 0.25, 0.008, acc, x, -0.035, z * W * 1.045, z * 0.03); for (const z of [-1, 1]) { for (const x of [-0.13, 0.13]) s.box(0.026, 0.07, 0.007, acc, x, 0.115, z * (W * 0.93 + 0.01), z * 0.5); s.box(0.26, 0.024, 0.009, acc, 0, 0.142, z * (W * 0.93 + 0.025), z * 0.5); }
  made.set(key, (g = s.done())); return g;
}
let matA, matB; const cloth = () => (matA ||= indoors(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide }))), shiny = () => (matB ||= indoors(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }))), SHINE = new Set(['gold', 'gems', 'heap gold', 'heap gems', 'console', 'laptop', 'crow', 'chips']);
const Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();

// ---------------------------------------------------------------- the bag in use
export class Sack {
  constructor(H) { this.H = H; this.w = 0; this.r = 0; this.low = 0; this.flr = 0; this.y = 1; this.q = 0.5; this.x = 0; this.n = 0; this.idle = 0; this.put = 0; this.side = null; this.M = new THREE.Matrix4(); this.kind = 0; }
  mesh(k, geo, key) { let m = this[k]; if (!m) { m = this[k] = new THREE.Mesh(geo, cloth()); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.H.scene.add(m); } if (m.geometry !== geo) m.geometry = geo; m.material = SHINE.has(key) ? shiny() : cloth(); return m; }
  dispose() { for (const k of ['bag', 'thing', 'heap']) if (this[k]) { this.H.scene.remove(this[k]); this[k] = null; } }
  hide() { for (const k of ['bag', 'thing', 'heap']) if (this[k]) this[k].visible = false; }
  get open() { return this.w > 0.25; }

  /** Before the bones: how far along everything is, and how the body leans. p is the pose. */
  pose(p, a, dt, o) {
    const on = a && HAUL.has(a.k), t = on ? a.t : 0; if (on) { this.idle = 0; this.y = damp(this.y, clamp(a.y + 1, 0.05, 1.9), 14, dt); this.q = damp(this.q, clamp(a.q || 0.55, 0.25, 0.85), 14, dt); this.x = damp(this.x, a.x || 0, 14, dt); if (a.k !== 'load' && a.k !== 'unload') this.kind = a.n || 0; if (a !== this.last) { this.last = a; this.done = false; } } else this.idle += dt;
    const tool = on && a.k === 'work', bag = on ? !tool : this.idle < 0.3 && !this.tool; if (on) this.tool = tool; const mv = on && (a.k === 'load' || a.k === 'unload'); if (mv && a.k === 'unload' && t < 0.2) this.w = 1; if (mv) { this.gone = a.k === 'load' && t > 0.8; this.c = damp(this.c || 0, 1, a.k === 'load' ? 12 : 40, dt); } else { this.c = damp(this.c || 0, 0, 11, dt); if (this.gone) { this.w = 0; this.gone = false; } } this.mv = mv; this.w = clamp(this.w + (bag ? dt / 0.3 : -dt / 0.36), 0, 1);
    const u = !on ? 0 : a.k === 'stow' ? 0.46 + t * 0.54 : t; this.u = u; const r = !on ? 0 : a.k === 'reach' || tool ? 1 : a.k === 'load' ? smooth(0.36, 0.74, t) * (1 - smooth(0.84, 1, t)) : a.k === 'unload' ? smooth(-0.1, 0.14, t) * (1 - smooth(0.3, 0.62, t)) : a.k === 'unbag' ? smooth(0.22, 0.6, t) * (1 - smooth(0.74, 1, t)) : smooth(0, 0.4, u) * (1 - smooth(0.5, 0.8, u)); this.r = damp(this.r, r, 26, dt);
    const busy = on ? !tool : this.idle < 0.2 && !this.tool, big = on && !tool && !mv && TWO[WARES[this.kind]]; this.flr = damp(this.flr, busy && !mv && (big || this.y < 0.78 || (!on && this.flr > 0.5)) ? 1 : 0, 11, dt); // (the bag stands on the floor for low things, and for what takes two hands)
    this.low = damp(this.low, on || this.idle < 0.2 ? Math.max(clamp((0.92 - this.y) / 0.5, 0, 1), this.flr * (1 - r) * 0.9) * (1 - o.move * 0.75) : 0, 11, dt); const e = Math.max(this.r, 0), k = smooth(0, 1, this.w), W = Math.max(k, this.r);
    if (this.low > 0.01) o.crouch(this.low * 0.96); const sy = 1.42 - this.low * 0.4, d = Math.hypot(this.x + 0.185, sy - this.y, this.q), need = clamp((d - 0.47) / 0.42, 0, 1) * e, turn = 0.3 * e + 0.26 * k * (1 - e);
    const add = (b, x, y2 = 0) => { p[b * 3] += x; p[b * 3 + 1] += y2; }; add(0, need * 0.3); add(10, -need * 0.3); add(13, -need * 0.3); p[50] -= need * 0.07; add(1, need * 0.42 + 0.06 * k, turn * 0.4); add(2, need * 0.28 + 0.08 * k + 0.4 * this.flr * k * (1 - e), turn * 0.6); p[9] = lerp(p[9], clamp((1.45 - this.y) * 0.55, -0.1, 0.55) * e + 0.42 * k * (1 - e) - need * 0.45 - this.low * 0.25, W); p[10] = lerp(p[10], 0.55 * k * (1 - e) - turn * e * 0.8, W);
    if (tool && a.n !== 1) { const s = Math.sin(o.t * (a.n ? 9 : 5.2)); add(1, a.n ? 0 : s * 0.07); add(2, a.n ? s * 0.012 : s * 0.05); }
  }
  /** After the bones: the hands, the bag, and what is in between. */
  hands(a, o) {
    const H = this.H, k = smooth(0, 1, this.w), e = this.r, B = H.P, ik = H.ik.bind(H), on = a && HAUL.has(a.k), name = WARES[this.kind] || 'cash', T = [this.x, this.y, this.q], t = o.t;
    if (this.tool && e > 0.02 && !(k > 0.5)) {
      this.hideBag(); const n = on ? a.n : this.kind; if (n === 0) { const s = Math.sin(t * 5.2), dx = -0.16, dy = 0.12 + s * 0.2, dz = -0.9, l = Math.hypot(dx, dy, dz); D.set(dx / l, dy / l, dz / l); const at = (f, y) => [T[0] + D.x * f, T[1] + D.y * f + y, T[2] + D.z * f]; ik(7, at(0.47, 0.05), [-0.8, -0.6, -0.2], -1, e); ik(4, at(0.3, 0.05), [0.8, -0.6, -0.1], -1, e); const m = this.mesh('thing', shape('crow'), 'crow'); m.visible = o.show && e > 0.3; m.matrix.compose(P.set(T[0], T[1], T[2]), Q.setFromUnitVectors(Y, D), S.setScalar(1)); this.set(m, o); return; }
      const j = n === 1 ? [Math.sin(t * 2.6) * 0.035, Math.cos(t * 2.6) * 0.035, 0] : [Math.sin(t * 8.3) * 0.018, Math.sin(t * 11.1) * 0.014, Math.sin(t * 6.1) * 0.014]; ik(7, [T[0] - 0.05 + j[0], T[1] + 0.03 + j[1], T[2] - 0.09 + j[2]], [-0.8, -0.7, -0.2], -1, e); ik(4, n === 1 ? [T[0] + 0.2, T[1] + 0.12, T[2] - 0.07] : [T[0] + 0.07 - j[1], T[1] + 0.01 + j[2], T[2] - 0.09 - j[0]], [0.8, -0.7, -0.2], -1, e); if (this.thing) this.thing.visible = false; return;
    }
    if (k < 0.004 && !on) return; const hip = B[0][1] - 0.95, pack = this.pack;
    // where the bag is: on the back, on its way round the left side, or in front with its mouth open
    const fl = smooth(0, 1, this.flr), fx = lerp(0.3, 0.33, fl), fy = lerp(0.93 + hip, 0.172, fl), fz = lerp(0.17, 0.38, fl), bx = 0, by = B[2][1] - 0.02, bz = B[2][2] - 0.25, m1 = 1 - k, x = m1 * m1 * bx + 2 * m1 * k * 0.62 + k * k * fx, y = m1 * m1 * by + 2 * m1 * k * (by + fy) / 2 + k * k * fy, z = m1 * m1 * bz + 2 * m1 * k * -0.1 + k * k * fz, yaw = lerp(Math.PI, Math.PI + 1.3 - fl * 0.55, k), fat = [0.62, 0.78, 0.92, 1.06][pack] || 0.62, jolt = this.jolt || 0, sc = (pack ? 1 : lerp(0.35, 1, smooth(0, 0.6, k)));
    const mc = this.c || 0; if (mc > 0.02) { this.carry(a, o, [x, y, z], yaw, sc, mc, hip); return; }
    const bag = this.mesh('bag', bagShape(this.dark, this.acc)); bag.visible = o.show; bag.matrix.compose(P.set(x, y - jolt * 0.02, z), Q.setFromEuler(E.set((1 - k) * -1.2, yaw, Math.sin(t * 7) * 0.03 * jolt)), S.set(sc, sc * lerp(fat, 1, k), sc * lerp(fat, 1 + jolt * 0.05, k))); this.set(bag, o);
    const full = clamp([0, 0.3, 0.6, 0.85][pack] + this.n * 0.045, 0, 1), hk = 'heap ' + (this.kind === 0 || this.kind === 8 || this.kind === 11 ? 'cash' : this.kind === 1 ? 'gold' : this.kind === 2 ? 'gems' : 'goods'), heap = this.mesh('heap', shape(hk), hk); heap.visible = o.show && full > 0.02 && k > 0.4; heap.matrix.compose(P.set(x, y + lerp(-0.085, 0.052, full), z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(lerp(0.8, 1, full), 1, lerp(0.62, 1, full))); this.set(heap, o);
    // the left hand has the rim, unless both are needed for what comes next
    const wide = TWO[name], cs = Math.cos(yaw), sn = Math.sin(yaw), rim = (u, h) => [x + cs * u, y + h, z - sn * u], half = wide && on && a.k !== 'work' ? e : 0, up = lerp(0.12, 0.3, wide ? 1 : 0.35), M = [x - 0.05, y + up, z - 0.02], arc = Math.sin(Math.PI * e) * 0.1; const g = rim(0.18, 0.12), L = wide ? [T[0] + wide, T[1] + 0.02, T[2] - 0.06] : T;
    ik(4, [lerp(g[0], L[0], half), lerp(g[1], L[1], half) + half * (1 - half) * 0.3, lerp(g[2], L[2], half)], [0.9, -0.55, -0.25], -1, Math.max(k, half)); ik(7, [lerp(M[0], T[0] - (wide || 0), e), lerp(M[1], T[1] + 0.055, e) + arc, lerp(M[2], T[2] - 0.075, e)], [-0.85, -0.6, -0.15], -1, Math.max(k, e));
    // the thing itself: from the hand into the bag, or out of it
    const u = this.u, v = on && a.k === 'unbag', has = on && (v ? a.t > 0.16 && a.t < 0.7 : a.k !== 'reach' && u > 0.44 && u < 0.93), th = this.mesh('thing', shape(name), name); th.visible = o.show && has; if (!has) return; const f = v ? 0 : smooth(0.8, 0.93, u), q = H.Q[9], R = B[9], X = B[6]; P.set(0, -0.1, 0.035).applyQuaternion(Q.set(q[0], q[1], q[2], q[3])); let hx = R[0] + P.x, hy = R[1] + P.y, hz = R[2] + P.z; if (wide) { const j = Math.max(half, 0); hx = lerp(hx + wide * 0.6, (R[0] + X[0]) / 2, j); hy = lerp(hy, (R[1] + X[1]) / 2 - 0.03, j); hz = lerp(hz + 0.02, (R[2] + X[2]) / 2 + 0.07, j); }
    if (f > 0) { hx = lerp(hx, x, f); hz = lerp(hz, z, f); hy = lerp(hy, y - (wide ? 0.05 : 0.03), f); } const tip = LONG.has(name) ? 1 - smooth(0.2, 0.9, e) : 0, z2 = (wide ? lerp(1, 0.62, Math.max(f, tip * 0.6)) : 1) * (1 - f * 0.25); th.matrix.compose(P.set(hx, hy, hz), Q.setFromEuler(E.set(name === 'gems' ? 0 : -0.15 + f * 0.6, lerp(0.15, yaw - Math.PI, tip), LONG.has(name) && name !== 'guitar' ? tip * 1.4 : 0)), S.setScalar(z2)); this.set(th, o);
    if (!v && u > 0.9 && !this.done) { this.done = true; this.n++; this.jolt = 1; }
  }
  /** The whole bag in both hands, on its way into a trunk or out of one. */
  carry(a, o, at, yaw, sc, c, hip) {
    const e = this.r, T = [this.x, this.y, this.q + 0.08], F = [0, 0.98 + hip, 0.38], p = at.map((q, i) => lerp(lerp(q, F[i], c), T[i], this.mv ? e : 0)), t = this.mv ? a.t : 1, seen = !this.gone && !(this.mv && a.k === 'unload' && t < 0.12), w = lerp(yaw, Math.PI, c), fat = [0.7, 0.72, 0.88, 1][this.pack] || 0.7, bag = this.mesh('bag', bagShape(this.dark, this.acc)); bag.visible = o.show && seen; bag.matrix.compose(P.set(p[0], p[1] - 0.03, p[2]), Q.setFromEuler(E.set(-0.1 * e, w, 0)), S.set(sc, sc * fat, sc * fat)); this.set(bag, o); if (this.heap) this.heap.visible = false; if (this.thing) this.thing.visible = false;
    const H = this.H, k = this.mv ? smooth(0.05, 0.25, a.k === 'load' ? t : 1) * (1 - smooth(0.9, 1, t) * (a.k === 'load' ? 1 : 0)) : c, cs = Math.cos(w), sn = Math.sin(w), end = (u) => [p[0] + cs * u, p[1] + 0.03, p[2] - sn * u - 0.03]; H.ik(4, end(-0.25 * sc), [0.9, -0.5, -0.2], -1, k); H.ik(7, end(0.25 * sc), [-0.9, -0.5, -0.2], -1, k);
  }
  hideBag() { if (this.bag) this.bag.visible = false; if (this.heap) this.heap.visible = false; }
  set(m, o) { m.matrix.premultiply(o.m); m.matrixWorld.copy(m.matrix); m.matrixWorldNeedsUpdate = false; }
}
