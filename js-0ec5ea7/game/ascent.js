// The golden lift of the castle in the clouds: four rails, six hundred metres and a tune to pass the
// time. The cabin is a floor that moves. Whoever stands in it can walk about, look out or dance.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { makeBox, addBox, CURB } from '../world/collide.js';
import { M } from '../render/materials.js';
import { lin } from '../world/buildings.js';
import { shape } from '../world/dwell.js';
import { plot, letters, SHAFT } from '../world/estates.js';
import { castle, goldMat } from '../world/heaven.js';

const MARBLE = lin('#f6f1e6'), RED = lin('#8e1626'), INK = lin('#101216'), WARM = [1, 0.86, 0.58], CLEAR = [0.9, 0.96, 1], TAU = Math.PI * 2;
const A = 1.1, H = 2.72, TOP = 34, HASTE = 96, SIDE = 1.27, WALL = 2.9;   // half a cabin, its height, metres a second, and the same for people in a hurry
/** What it plays on the way: [eighth note, notes...]. Chords, bass and a tune one forgets at once. */
const CH = [[54, 57, 61, 64], [54, 57, 61, 64], [55, 59, 62, 66], [55, 59, 61, 66], [57, 61, 64, 68], [57, 60, 63, 66], [55, 59, 62, 66], [55, 57, 61, 64]], BS = [[38, 45], [38, 45], [40, 47], [33, 40], [42, 49], [35, 42], [40, 47], [33, 40]];
const AIR = [[2, 78], [3, 76], [5, 78], [6, 81], [8, 79], [10, 78], [11, 76], [13, 73], [17, 74], [19, 76], [20, 78], [22, 79], [24, 78], [26, 76], [27, 73], [29, 71], [33, 73], [35, 76], [36, 78], [38, 81], [40, 84], [42, 83], [43, 81], [45, 78], [48, 79], [51, 78], [52, 76], [54, 74], [56, 76], [58, 73], [59, 71], [61, 73]], Q = 0.216;
const SONG = (() => { const L = Array.from({ length: 64 }, () => []); CH.forEach((c, b) => { for (const k of b % 2 ? [2, 5] : [0, 3, 6]) for (const m of c) L[b * 8 + k].push(['piano', m, 60, 0.085]); for (const [k, n] of [[0, 0], [3, 1], [4, 1], [7, 0]]) L[b * 8 + k].push(['piano', BS[b][n], 60, 0.2]); }); for (const [i, m] of AIR) L[i].push(['ding', m, 86, 0.16]); for (let i = 0; i < 64; i++) { L[i].push(['dr:shk', 0, 0, i % 2 ? 0.05 : 0.09]); if ([0, 3, 6, 10, 13].includes(i % 16)) L[i].push(['dr:rim', 0, 0, 0.09]); } return L; })();

let glass = null;
/** Glass one hardly sees: the view is what people come for. */
const paneMat = () => (glass ||= new THREE.MeshStandardMaterial({ color: '#dff0ff', transparent: true, opacity: 0.09, depthWrite: false, roughness: 0.05, metalness: 0.1, envMapIntensity: 1.2, side: THREE.DoubleSide }));
/** A rising sun of thin gold bars: what they put on everything back then. x: which wall, along z. */
function sunburst(B, F, x, y, r, turn) { const g = F.child(0, 0, turn), at = (t, q) => [Math.sin(t) * q, y + Math.cos(t) * q]; for (let k = -4; k <= 4; k++) { const [u, v] = at(k * 0.38, r), [a, b] = at(k * 0.38, r * 0.2); B.beam(g, a, b, x, u, v, x, 0.013, MARBLE); } for (const q of [0.2, 0.6, 1]) for (let k = -8; k < 8; k++) { const [a, b] = at(k * 0.196, r * q), [c, d] = at((k + 1) * 0.196, r * q); B.beam(g, a, b, x, c, d, x, q === 1 ? 0.02 : 0.012, MARBLE); } }
const globe = (B, F, x, y, z, r, n = 5) => { for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / n * Math.PI, b = -Math.PI / 2 + (k + 1) / n * Math.PI; B.cyl(F, x, z, Math.max(0.004, Math.cos(a) * r), Math.max(0.004, Math.cos(b) * r), y + Math.sin(a) * r, y + Math.sin(b) * r, 12, MARBLE, false); } };

/** The cabin. Floor at zero, one door to the street (+z), one to the castle. */
function cabin() {
  const F = new Frame(0, 0), pb = new SolidBuf(), au = new SolidBuf(), gb = new SolidBuf(), gl = new SolidBuf();
  pb.box(F, 0, 0, A, A, -0.14, 0, MARBLE, true); au.cyl(F, 0, 0, 0.9, 0.9, 0, 0.006, 36, MARBLE); pb.cyl(F, 0, 0, 0.84, 0.84, 0.002, 0.012, 36, RED); for (let k = 0; k < 8; k++) { const t = k / 8 * TAU, p = (r, q) => [Math.sin(q) * r, 0.017, Math.cos(q) * r]; au.quad(F, [0, 0.017, 0, ...p(0.2, t - 0.39), ...p(k % 2 ? 0.5 : 0.76, t), ...p(0.2, t + 0.39)], MARBLE); }
  for (const s of [-1, 1]) {
    au.box(F, s * A, 0, 0.035, A + 0.03, -0.18, 0.07, MARBLE, true); au.box(F, 0, s * A, A + 0.03, 0.035, -0.18, 0.008, MARBLE, true); gl.box(F, s * 1.07, 0, 0.008, 1.0, 0.07, H - 0.02, CLEAR); sunburst(au, F, 1.05, 0.1, 0.86, s > 0 ? -Math.PI / 2 : Math.PI / 2); au.beam(F, s * 0.99, 1.02, -0.98, s * 0.99, 1.02, 0.98, 0.026, MARBLE); for (const z of [-0.9, 0, 0.9]) au.beam(F, s * 0.99, 1.02, z, s * 1.06, 0.97, z, 0.014, MARBLE); au.box(F, s * 1.06, 0, 0.02, 1.0, 1.9, 1.94, MARBLE); for (const z of [-0.5, 0, 0.5]) au.beam(F, s * 1.06, 1.02, z, s * 1.06, 1.92, z, 0.01, MARBLE);
    au.box(F, 0, s * 1.07, 1.05, 0.03, 2.33, H, MARBLE, true); pb.box(F, 0, s * 1.045, 0.36, 0.025, 2.4, 2.64, INK); for (const z of [-1, 1]) { const x = s * 1.05, u = z * 1.05; au.cyl(F, x, u, 0.052, 0.052, 0, H, 10, MARBLE); au.cyl(F, x, u, 0.09, 0.055, 0, 0.16, 10, MARBLE); au.cyl(F, x, u, 0.055, 0.09, H - 0.16, H, 10, MARBLE); globe(au, F, x, 1.36, u, 0.08); globe(au, F, s * 1.12, H + 0.24, z * 1.12, 0.11); }
  }
  // the ceiling with its lamp, and a crown on top of it
  au.box(F, 0, 0, A + 0.08, A + 0.08, H, H + 0.13, MARBLE); pb.box(F, 0, 0, A, A, H - 0.012, H, MARBLE, true); au.cyl(F, 0, 0, 0.56, 0.62, H - 0.07, H - 0.012, 28, MARBLE, false); gb.cyl(F, 0, 0, 0.55, 0.55, H - 0.05, H - 0.03, 28, WARM); gb.quad(F, [-0.38, H - 0.055, -0.38, 0.38, H - 0.055, -0.38, 0.38, H - 0.055, 0.38, -0.38, H - 0.055, 0.38], WARM); for (let k = 0; k < 16; k++) { const t = k / 16 * TAU; gb.box(F, Math.cos(t) * 0.92, Math.sin(t) * 0.92, 0.022, 0.022, H - 0.05, H - 0.012, WARM, true); }
  au.cyl(F, 0, 0, 1.12, 0.96, H + 0.13, H + 0.24, 28, MARBLE, false); au.cyl(F, 0, 0, 0.96, 0.3, H + 0.24, H + 0.66, 28, MARBLE, false); au.cyl(F, 0, 0, 0.3, 0.02, H + 0.66, H + 1.12, 16, MARBLE, false); globe(au, F, 0, H + 0.8, 0, 0.15); for (let k = 0; k < 12; k++) { const t = k / 12 * TAU, c = Math.cos(t), s = Math.sin(t); au.beam(F, c * 1.02, H + 0.2, s * 1.02, c * 1.1, H + 0.5, s * 1.1, 0.022, MARBLE); globe(au, F, c * 1.11, H + 0.54, s * 1.11, 0.045, 3); }
  // two buttons: up and down
  au.box(F, 0.985, 0.7, 0.02, 0.09, 1.16, 1.48, MARBLE); gb.box(F, 0.96, 0.7, 0.012, 0.03, 1.36, 1.42, [0.5, 1, 0.7]); gb.box(F, 0.96, 0.7, 0.012, 0.03, 1.22, 1.28, [1, 0.62, 0.2]);
  return [[pb, M.solid], [au, goldMat()], [gb, M.glow], [gl, paneMat()]];
}
/** What stands round the shaft at either stop. front: which side the doors are on. */
function landing(front, name) {
  const F = new Frame(0, 0), au = new SolidBuf(), gb = new SolidBuf(), gl = new SolidBuf(), g = F.child(0, 0, front > 0 ? 0 : Math.PI);
  for (const t of [Math.PI / 2, -Math.PI / 2, Math.PI]) { const k = g.child(0, 0, t); au.box(k, 0, SIDE, SIDE, 0.045, 0, 0.12, MARBLE); au.box(k, 0, SIDE, SIDE, 0.03, 1.12, 1.17, MARBLE); au.box(k, 0, SIDE, SIDE, 0.05, WALL - 0.1, WALL + 0.06, MARBLE, true); gl.box(k, 0, SIDE, SIDE - 0.06, 0.008, 0.12, WALL - 0.1, CLEAR); sunburst(au, k, SIDE, 0.14, 0.94, 0); for (const u of [-0.62, 0, 0.62]) au.beam(k, u, 1.15, SIDE, u, WALL - 0.08, SIDE, 0.013, MARBLE); for (const u of [-1.02, 1.02]) au.beam(k, u, 0.1, SIDE, u, 1.14, SIDE, 0.013, MARBLE); }
  au.box(g, 0, SIDE, SIDE, 0.06, 2.62, WALL + 0.06, MARBLE, true); for (const s of [-1, 1]) { au.box(g, s * 1.2, SIDE, 0.05, 0.05, 0, 2.62, MARBLE); globe(au, g, s * SIDE, WALL + 0.2, SIDE, 0.15); }
  // the dial over the door: where is it now?
  const y = WALL + 0.12, z = SIDE + 0.03, at = (t, r) => [-Math.cos(t) * r, y + Math.sin(t) * r]; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI, b = (k + 1) / 24 * Math.PI, [p, q] = at(a, 0.62), [u, v] = at(b, 0.62); au.beam(g, p, q, z, u, v, z, 0.028, MARBLE); } au.beam(g, -0.64, y, z, 0.64, y, z, 0.028, MARBLE); for (let k = 0; k <= 7; k++) { const t = 0.14 + k / 7 * (Math.PI - 0.28), [p, q] = at(t, 0.52); gb.box(g, p, z, 0.022, 0.014, q - 0.022, q + 0.022, k === 7 ? [1, 0.8, 0.3] : WARM); } gl.quad(g, [-0.6, y, z - 0.02, 0.6, y, z - 0.02, 0.43, y + 0.44, z - 0.02, -0.43, y + 0.44, z - 0.02], [0.2, 0.22, 0.28]);
  if (name) letters(gb, g, name, 0, y + 0.86, z, 0.42, [1, 0.82, 0.42], 0.028); return [[au, goldMat()], [gb, M.glow], [gl, paneMat()]];
}
/** One half of a folding gate, w wide, h high, hinged at x = 0. Squeezed sideways it is folded. */
function gate(w, h) { const F = new Frame(0, 0), au = new SolidBuf(), n = 4, m = 6, X = (i) => 0.02 + i / n * (w - 0.04), Y = (j) => 0.05 + j / m * (h - 0.1); for (let i = 0; i <= n; i++) au.beam(F, X(i), 0.03, 0, X(i), h - 0.03, 0, i === n ? 0.022 : 0.011, MARBLE); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const up = (i + j) % 2 === 0; au.beam(F, X(i), Y(up ? j : j + 1), 0.012, X(i + 1), Y(up ? j + 1 : j), 0.012, 0.008, MARBLE); } for (const y of [0.03, h - 0.03]) au.beam(F, 0, y, 0, w, y, 0, 0.018, MARBLE); globe(au, F, w - 0.04, 1.05, 0.03, 0.035, 4); return au.geometry(); }

export class Ascent {
  constructor(g) {
    this.g = g; g.ascent = this; const p = castle(); if (!p) return; const f = plot(p), up = shape(p.label).up, F = (this.F = f.child(SHAFT.x, SHAFT.z)); this.poi = p; this.Y = [f.y + CURB + 0.14, f.y + up]; this.st = 'rest'; this.at = this.to = 0; this.y = this.Y[0]; this.v = 0; this.k = [0, 0]; this.lead = null; this.ghosts = []; this.beat = -1; this.told = ''; this.here = false; this.hard = [];
    // the walls round both stops, the two gates, and the floor and the roof that travel
    const box = (F, x, z, a, b, y0, y1, o) => { const q = addBox(Object.assign(makeBox(F.X(x, z), F.Z(x, z), F.ang, a, b, y0, y1, 'glass'), { sheer: true, over: true, dead: true }, o)); this.hard.push(q); return q; }; this.gates = [0, 1].map((i) => { const y = this.Y[i], s = i ? -1 : 1; for (const [x, z, a, b] of [[SIDE, 0, 0.06, SIDE], [-SIDE, 0, 0.06, SIDE], [0, -s * SIDE, SIDE, 0.06]]) box(F, x, z, a, b, y - 0.05, y + WALL); box(F, 0, s * SIDE, SIDE, 0.06, y + 2.62, y + WALL, { slab: true }); for (const q of [-1, 1]) box(F, q * 1.2, s * SIDE, 0.06, 0.06, y, y + 2.62); return box(F, 0, s * SIDE, 1.18, 0.05, y - 0.05, y + 2.6); });
    this.floor = box(F, 0, 0, A + 0.05, A + 0.05, this.y - 0.14, this.y, { slab: true, floor: 'walk', kind: 'metal' }); this.roof = box(F, 0, 0, A, A, this.y + H, this.y + H + 0.2, { slab: true, kind: 'metal' }); g.on('post', () => this.keep());
  }
  // ---------------------------------------------------------------- building
  mesh(parts, geo) { const m = new THREE.Group(); for (const [b, mat] of parts) { const o = new THREE.Mesh(b.geometry ? b.geometry() : b, mat); o.castShadow = mat === goldMat(); o.receiveShadow = mat !== M.glow && mat !== glass; if (mat === glass) o.renderOrder = 4; m.add(o); } m.rotation.y = -this.F.ang; void geo; return m; }
  leaves(m, geo, y, z, x) { return [-1, 1].map((s) => { const o = new THREE.Mesh(geo, goldMat()); o.castShadow = true; o.position.set(s * x, y, z); o.scale.x = -s; m.add(o); return o; }); }
  build() {
    const c = this.F, S = this.g.scene, G1 = gate(1.03, 2.3), G2 = gate(1.17, 2.6), hand = (() => { const F = new Frame(0, 0), b = new SolidBuf(); b.beam(F, 0, 0, 0, -0.5, 0, 0, 0.018, MARBLE); globe(b, F, 0, 0, 0, 0.06, 4); return b.geometry(); })(); this.parts = cabin(); this.G1 = G1;
    this.stops = [0, 1].map((i) => { const s = i ? -1 : 1, m = this.mesh(landing(s, i ? '' : 'HEAVEN')); m.position.set(c.x, this.Y[i], c.z); m.L = this.leaves(m, G2, 0, s * SIDE, 1.17); m.hand = new THREE.Mesh(hand, goldMat()); m.hand.position.set(0, WALL + 0.12, s * (SIDE + 0.06)); m.hand.rotation.y = i ? Math.PI : 0; const h = new THREE.Group(); h.position.copy(m.hand.position); h.rotation.y = m.hand.rotation.y; m.hand.position.set(0, 0, 0); m.hand.rotation.y = 0; h.add(m.hand); m.add(h); S.add(m); return m; });
    this.car = this.cage(); S.add(this.car);
  }
  /** A cabin to look at. The first one is ours, others come when other people ride. */
  cage() { const m = this.mesh(this.parts), t = (this.tex ||= (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 84; const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x; })()), mat = (this.dim ||= new THREE.MeshBasicMaterial({ map: t })); m.L = [this.leaves(m, this.G1, 0.01, 1.07, 1.04), this.leaves(m, this.G1, 0.01, -1.07, 1.04)]; for (const s of [-1, 1]) { const o = new THREE.Mesh((this.pg ||= new THREE.PlaneGeometry(0.62, 0.2)), mat); o.position.set(0, 2.52, s * 1.017); o.rotation.y = s > 0 ? Math.PI : 0; m.add(o); } return m; }
  show(text) { if (this.told === text || !this.tex) return; this.told = text; const c = this.tex.image, x = c.getContext('2d'); x.fillStyle = '#0b0d10'; x.fillRect(0, 0, 256, 84); x.fillStyle = '#ffc65a'; x.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 45); this.tex.needsUpdate = true; }
  open(L, k) { for (const o of L) o.scale.x = Math.sign(o.scale.x) * (1 - 0.86 * k); }

  // ---------------------------------------------------------------- riding
  /** Where somebody is, seen from the middle of the shaft. */
  local(q) { const F = this.F, x = q.x - F.x, z = q.z - F.z; return [x * F.c + z * F.s, -x * F.s + z * F.c]; }
  has(a, r = 0.98) { const [u, v] = this.local(a.p); return !a.veh && !a.dead && Math.abs(u) < r && Math.abs(v) < r; }
  offer(p) { if (!this.here || !this.car || !p.ground || !this.has(p, 0.9) || Math.abs(p.p.y - this.y) > 0.6) return null; if (this.st === 'ride') return this.rode < 6 ? { text: 'Hold [use] to go faster', f() {} } : null; return this.st === 'rest' ? { text: this.at ? '[use] Down to the island' : '[use] Up to the castle', f: () => this.go(null) } : null; }
  go(lead) { const g = this.g, p = g.player; if (this.st !== 'rest') return; this.st = 'ride'; this.lead = lead; this.to = this.at ? 0 : 1; this.v = 0; this.rode = 0; this.dir = this.to ? 1 : -1; p.climb = null; g.audio?.play('chime', { vol: 0.4, world: true }); g.sfx?.('gate', p.p); this.beat = -1; this.t0 = g.time + 0.9; this.pals = [...(g.muscle?.list || [])].filter((a) => a.p.distanceTo(p.p) < 12); }
  /** The floor and everything on it are h higher from now on. */
  raise(h, ride) { this.y += h; this.floor.y0 += h; this.floor.y1 = this.y; this.floor.y0 = this.y - 0.14; this.roof.y0 = this.y + H; this.roof.y1 = this.roof.y0 + 0.2; if (!ride) return; const p = this.g.player; p.p.y += h; if (p.human.rag) { p.human.pos.y += h; for (const L of [p.human.rag.p, p.human.rag.o]) for (const q of L) q[1] += h; } }
  /** Nobody leaves while it moves. */
  keep() { if (this.st !== 'ride') return; const p = this.g.player, F = this.F; if (p.veh || p.human.rag) return; const [u, v] = this.local(p.p), a = clamp(u, -0.76, 0.76), b = clamp(v, -0.76, 0.76); if (a !== u || b !== v) { p.p.x = F.X(a, b); p.p.z = F.Z(a, b); } if (p.p.y < this.y) { p.p.y = this.y; p.v.y = Math.max(0, p.v.y); p.ground = true; } }
  rest(i) { this.st = 'rest'; this.at = this.to = i; this.v = 0; this.lead = null; this.raise(this.Y[i] - this.y, false); this.g.player.lift = 0; }
  update(dt) {
    const g = this.g, p = g.player, V = g.veil; if (!this.F || !p) return; const d = Math.hypot(p.p.x - this.F.x, p.p.z - this.F.z), here = V.here && d < 600; if (!this.car && (V.was || V.here) && d < 600) { this.build(); this.show('0 m'); for (const m of [...this.stops, this.car]) m.visible = false; }
    if (here !== this.here) { this.here = here; for (const b of this.hard) b.dead = !here; for (const m of [...this.stops, this.car]) m.visible = here; if (!here) { for (const m of this.ghosts) m.visible = false; if (this.st !== 'rest') this.rest(this.at); } } if (!here) return;
    const lvl = Math.abs(p.p.y - this.Y[0]) < 14 ? 0 : Math.abs(p.p.y - this.Y[1]) < 14 ? 1 : -1, K = this.k; let open = 0;
    if (this.st === 'rest') {
      this.floor.dead = this.roof.dead = false; const i = this.at, pal = [...g.actors.values()].filter((a) => a.mode === 'remote' && a.kind === 'player' && !a.dead && !a.veh); if (lvl === i && d < 6) open = 1; else for (const a of pal) if (Math.abs(a.p.y - this.y) < 3 && Math.hypot(a.p.x - this.F.x, a.p.z - this.F.z) < 5) open = 1;
      if (lvl >= 0 && lvl !== i && d < 18) { open = 0; if (K[i] < 0.05) { this.st = 'glide'; this.to = lvl; const s = lvl ? -1 : 1; this.raise(this.Y[lvl] + s * Math.min(46, Math.abs(this.y - this.Y[lvl])) - this.y, false); this.floor.dead = this.roof.dead = true; } }
      if (this.has(p, 0.95) && Math.abs(p.p.y - this.y) < 0.7) { const a = pal.find((a) => this.has(a, 1.1) && Math.abs(a.p.y - this.y) < 7 && Math.abs(a.v.y) > 1.5 && (a.v.y > 0) === !i); if (a) this.go(a); }
    } else if (this.st === 'glide') { const y = this.Y[this.to], n = damp(this.y, y, 1.9, dt); this.raise(Math.abs(y - n) < 0.02 ? y - this.y : n - this.y, false); if (this.y === y) { this.rest(this.to); g.audio?.play('ding', { p: { x: this.F.x, y: y + 2.5, z: this.F.z }, vol: 0.5, ref: 6 }); } }
    else this.travel(dt, p, d);
    for (const i of [0, 1]) { const want = this.st === 'rest' && this.at === i ? open : 0, o = K[i]; K[i] = clamp(o + clamp(want - o, -dt / 0.75, dt / 0.75), 0, 1); if (K[i] !== o && (o === 0 || o === 1) && this.st !== 'ride') g.sfx?.('gate', { x: this.F.x, y: this.Y[i] + 1, z: this.F.z }); this.gates[i].dead = K[i] > 0.4; this.open(this.stops[i].L, K[i]); this.open(this.car.L[i], K[i]); this.stops[i].children.at(-1).children[0].rotation.z = -(0.14 + clamp((this.y - this.Y[0]) / (this.Y[1] - this.Y[0]), 0, 1) * (Math.PI - 0.28)); }
    this.car.position.set(this.F.x, this.y, this.F.z); this.others(p); this.show((this.st === 'ride' ? (this.dir > 0 ? '▲ ' : '▼ ') : '') + Math.round(this.y - this.Y[0]) + ' m');
  }
  travel(dt, p, d) {
    const g = this.g, Y = this.Y[this.to], shut = this.k[this.at] < 0.03; this.rode += dt; if (d > 4 || p.veh || Math.abs(p.p.y - this.y) > 9) return this.rest(Math.abs(this.y - this.Y[0]) < Math.abs(this.y - this.Y[1]) ? 0 : 1); if (!shut && !this.lead) return;
    const L = this.lead, rest = Math.abs(Y - this.y); let h; if (L && !L.gone && !L.dead && this.has(L, 1.3)) { h = L.v.y * dt + (L.p.y - this.y) * Math.min(1, dt * 7); if (h * this.dir < 0) h = 0; if (rest < 3) h = this.dir * Math.max(Math.abs(h), 1.2 * dt); } else { this.lead = null; const fast = g.input.held('use') && this.rode > 1.2, top = fast ? HASTE : TOP, up = fast ? 26 : 10; this.v = Math.min(this.v < top ? Math.min(top, this.v + up * dt) : Math.max(top, this.v - 40 * dt), Math.sqrt(2 * (this.v > 45 ? 24 : 12) * rest) + 0.12); h = this.dir * this.v * dt; }
    if (Math.abs(h) >= rest) h = Y - this.y; this.raise(h, true); p.lift = h / Math.max(dt, 1e-3); this.play(); if (this.y === Y || Math.abs(this.y - Y) < 1e-3) this.arrive(p);
  }
  arrive(p) { const g = this.g, up = this.to === 1; this.rest(this.to); g.audio?.play('ding', { vol: 0.5, world: true }); if (up) [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, i) => g.audio?.play('piano', { vol: 0.2, world: true, rate: 2 ** ((m - 60) / 12), delay: 0.15 + i * 0.07, send: 0.3 })); for (const a of this.pals || []) if (!a.dead && !a.gone) g.muscle.near(a); this.pals = null; if (up) g.hud?.tip('heaven', 'Two boards on the edge of the terrace have no railing. [jump] in the air opens the parachute.'); void p; }
  /** Music while you wait. Not for people who brought their own. */
  play() { const g = this.g, S = g.prof.set, t = g.time; if (!g.audio?.ctx || (S.buds && S.radio >= 0)) return; const n = Math.floor((t + 0.25 - this.t0) / Q); while (this.beat < n) { this.beat++; const at = this.t0 + this.beat * Q; if (at < t - 0.1) continue; for (const [k, m, r, vol] of SONG[this.beat % 64]) g.audio.play(k, { vol, world: true, rate: r ? 2 ** ((m - r) / 12) : 1, delay: Math.max(0, at - t), send: 0.12 }); } }
  /** Cabins for other people who are on their way. */
  others(p) { const g = this.g, L = []; for (const a of g.actors.values()) { if (a === p || a.kind !== 'player' || a.mode !== 'remote' || !this.has(a, 1.25)) continue; const y = a.p.y; if (y < this.Y[0] + 0.7 || y > this.Y[1] - 0.7 || (this.st === 'ride' && Math.abs(y - this.y) < 3) || L.some((q) => Math.abs(q - y) < 3)) continue; L.push(y); } while (this.ghosts.length < Math.min(3, L.length)) { const m = this.cage(); for (const q of m.L) this.open(q, 0); this.g.scene.add(m); this.ghosts.push(m); } this.ghosts.forEach((m, i) => { m.visible = i < L.length; if (m.visible) m.position.set(this.F.x, L[i], this.F.z); }); }
}
