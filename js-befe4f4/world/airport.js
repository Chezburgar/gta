// Halcyon International: a runway, eight gates, a cargo ramp, a private apron
// and six hangars, laid out in the district's own frame (x east, z south).
import { Frame } from './builders.js';
import * as B from './buildings.js';
import { signUV } from '../render/textures.js';
import { IN } from '../render/inside.js';
import { RNG } from '../core/util.js';

const { COL, PAL, lin } = B, W = [1.6, 1.6, 1.6], Y = [1.55, 1.08, 0.12], R = [1.4, 0.2, 0.14];
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', A: 'abcefg', C: 'afed', H: 'fegbc', P: 'abgfe', L: 'fed' };
/** Seven-segment figures for painted ground numbers and gate boards. bar(x0, y0, x1, y1) draws one stroke. */
export function figures(s, h, bar) {
  const w = h * 0.56, t = h * 0.15, g = h * 0.24; let x = -(s.length * (w + g) - g) / 2;
  for (const c of s) { for (const k of SEG[c] || '') { const q = { a: [x, h - t, x + w, h], g: [x, h / 2 - t / 2, x + w, h / 2 + t / 2], d: [x, 0, x + w, t], b: [x + w - t, h / 2, x + w, h], c: [x + w - t, 0, x + w, h / 2], e: [x, 0, x + t, h / 2], f: [x, h / 2, x + t, h] }[k]; bar(...q); } x += w + g; }
}
/** A car park with bays either side of driving lanes. cls: what parks there, k: how full. */
export function lot(C, F, x0, z0, x1, z1, y, rng, k = 0.5, cls = 'any') {
  C.gr.rect(F, x0, z0, x1, z1, y, 'asphalt'); const n = Math.max(1, Math.floor((x1 - x0) / 17)), m = (x1 - x0) / n, bays = Math.floor((z1 - z0 - 6) / 2.6), za = z0 + ((z1 - z0) - bays * 2.6) / 2;
  for (let i = 0; i < n; i++) for (const s of [0, 1]) {
    const e = x0 + i * m + (s ? m : 0), o = s ? -1 : 1; if ((i || s) && (i < n - 1 || !s)) C.gr.rect(F, e - 0.06, za, e + 0.06, za + bays * 2.6, y + 0.02, 'concrete', W);
    for (let j = 0; j <= bays; j++) C.gr.rect(F, Math.min(e, e + o * 4.8), za + j * 2.6 - 0.06, Math.max(e, e + o * 4.8), za + j * 2.6 + 0.06, y + 0.02, 'concrete', W);
    for (let j = 0; j < bays; j++) if (rng.chance(k)) C.spot(F.child(0, 0, 0, y), e + o * 2.5, za + (j + 0.5) * 2.6, (s ? -1 : 1) * (rng.chance(0.7) ? 1 : -1) * Math.PI / 2, cls);
  }
}

export function airport(C, d) {
  const F = new Frame(d.cx, d.cz, d.ang, d.elev), rng = new RNG(31), y = 0.04, G = C.gr, white = COL.white;
  const line = (x0, z0, x1, z1, w = 0.3, c = Y, h = 0.075) => G.rect(F, Math.min(x0, x1) - w / 2, Math.min(z0, z1) - w / 2, Math.max(x0, x1) + w / 2, Math.max(z0, z1) + w / 2, h, 'concrete', c);
  const paint = (s, x, z, h, c = W, up = 1) => figures(s, h, (a, b, p, q) => G.rect(F, x + Math.min(a * up, p * up), z - Math.max(b * up, q * up), x + Math.max(a * up, p * up), z - Math.min(b * up, q * up), 0.08, 'concrete', c));
  const box = (x, z, a, b, y0, y1, c) => { C.pb.box(F, x, z, a, b, y0, y1, c, y0 > 0.5); return C.box(F, x, z, a, b, y0, y1); };
  G.rect(F, -1150, -470, 1000, -60, y - 0.02, 'concrete', [0.95, 0.95, 0.93]); G.rect(F, -900, -60, 900, 95, y, 'concrete', [0.9, 0.9, 0.9]); G.rect(F, -1110, 95, 1110, 125, y, 'asphalt');
  C.gr.strip(F.X(-1110, 290), F.y + y, F.Z(-1110, 290), F.X(1110, 290), F.y + y, F.Z(1110, 290), 52, 'runway');
  // runway paint: thresholds, numbers, aiming points, edge lights
  for (const e of [-1, 1]) {
    for (let k = 0; k < 10; k++) G.rect(F, e * 1090 - 14, 268.6 + k * 4.4, e * 1090 + 14, 271 + k * 4.4, 0.075, 'concrete', W); const X = e * 1058; figures(e < 0 ? '09' : '27', 11, (a, b, p, q) => G.rect(F, X - e * 5.5 + Math.min(b * e, q * e), 290 + Math.min(-e * a, -e * p), X - e * 5.5 + Math.max(b * e, q * e), 290 + Math.max(-e * a, -e * p), 0.075, 'concrete', W));
    for (const z of [-1, 1]) { G.rect(F, e * 760 - 24, 290 + z * 11 - 3, e * 760 + 24, 290 + z * 11 + 3, 0.075, 'concrete', W); for (let k = 0; k < 3; k++) G.rect(F, e * 900 - 11, 290 + z * (7 + k * 3.4) - 0.9, e * 900 + 11, 290 + z * (7 + k * 3.4) + 0.9, 0.075, 'concrete', W); }
    for (let k = 0; k < 4; k++) { C.pb.box(F, e * 720, 330 + k * 9, 0.7, 0.4, 0.4, 0.8, COL.dark); C.gb.box(F, e * 720 - e * 0.72, 330 + k * 9, 0.03, 0.3, 0.45, 0.75, lin(k < 2 ? '#ff3020' : '#fff4d0')); }
    for (let k = 0; k < 6; k++) C.gb.box(F, e * 1113, 268 + k * 8.8, 0.25, 0.25, 0, 0.35, lin('#30ff60'));
  }
  for (let x = -1100; x <= 1100; x += 50) for (const z of [262, 318]) C.gb.box(F, x, z, 0.18, 0.18, 0, 0.35, lin(Math.abs(x) > 1000 ? '#ff5030' : '#ffe9b0'));
  for (let x = -1100; x <= 1100; x += 55) C.gb.box(F, x, 126.5, 0.14, 0.14, 0, 0.3, lin('#3a6cff'));
  // taxiways
  line(-1090, 110, 1090, 110, 0.35); for (const [x, n] of [[-1080, 'A'], [-420, 'C'], [260, 'P'], [1080, 'H']]) { G.rect(F, x - 14, 125, x + 14, 266, y, 'asphalt'); line(x, 110, x, 290, 0.35); for (let k = 0; k < 4; k++) if (k < 2) line(x - 13.5, 248 + k * 1.1, x + 13.5, 248 + k * 1.1, 0.35); else for (let i = 0; i < 9; i++) line(x - 13 + i * 3, 248 + k * 1.1, x - 11.4 + i * 3, 248 + k * 1.1, 0.35); paint(n, x + 7, 240, 4, Y); C.pb.box(F, x + 18, 246, 1.3, 0.15, 0.3, 1.5, COL.red); figures('27', 0.8, (a, b, p, q) => C.gb.box(F, x + 18 + (a + p) / 2, 246.17, Math.abs(p - a) / 2, 0.02, 0.5 + b, 0.5 + q, white)); for (let z = 135; z < 262; z += 21) for (const e of [-1, 1]) C.gb.box(F, x + e * 15.5, z, 0.14, 0.14, 0, 0.3, lin('#3a6cff')); }

  // ---------------------------------------------------------------- terminal
  C.fb.walls(F, 0, -225, 210, 26, 0, 17, 'lobby', lin('#e9eef0'), 0.3); C.box(F, 0, -225, 210, 26, 0, 17); C.far(F, 0, -225, 210, 26, 0, 18, 'lobby', white, 0.4);
  for (let i = 0; i < 14; i++) { const x = -195 + i * 30, h = 20.5 + 2.5 * Math.sin(i / 13 * Math.PI), P = (k) => { const t = k / 6; return [-262 + t * 74, 17.6 + Math.sin(t * Math.PI) * (h - 17.6)]; }; for (let k = 0; k < 6; k++) { const [z0, y0] = P(k), [z1, y1] = P(k + 1); C.fb.slope(F, [x - 15, y0, z0, x - 15, y1, z1, x + 15, y1, z1, x + 15, y0, z0], 'roofMetal', white); C.pb.quad(F, [x - 15, y0 - 0.4, z0, x + 15, y0 - 0.4, z0, x + 15, y1 - 0.4, z1, x - 15, y1 - 0.4, z1], COL.steel); C.ramp(F, x, y0, z0, x, y1, z1, 15.1, 'roof', 0.4); } for (const z of [-260, -190]) { C.pb.beam(F, x - 15, 0, z, x - 8, 17.6, z * 0.996, 0.3, white); C.pb.beam(F, x + 1, 0, z, x - 6, 17.6, z * 0.996, 0.3, white); C.circ(F, x - 15, z, 0.4, 0, 8); C.circ(F, x + 1, z, 0.4, 0, 8); } } // a wave of a roof
  C.pb.quad(F, [-210, 17, -199, 210, 17, -199, 210, 19.6, -199, -210, 19.6, -199], white); C.pb.quad(F, [210, 17, -251, -210, 17, -251, -210, 19.4, -251, 210, 19.4, -251], white);
  for (const [z, r] of [[-250.7, Math.PI], [-199.3, 0]]) { const f = F.child(0, z, r); C.pb.box(f, 0, 0.35, 46, 0.35, 9.6, 15.4, lin('#0e2f38')); C.rm.tex(f, 0, 12.5, 0.74, 88, 5, IN['HALCYON INTERNATIONAL'], [1, 1, 1], 1.5); }
  C.pb.box(F, 0, -258, 190, 6, 6.4, 7, white, true); C.slab(F, 0, -258, 190, 6, 6.4, 7).over = true; for (let x = -180; x <= 180; x += 24) { C.pb.cyl(F, x, -262.5, 0.28, 0.28, 0, 6.4, 8, COL.steel); C.circ(F, x, -262.5, 0.3, 0, 6.4); C.gb.box(F, x + 12, -257, 2.4, 0.3, 6.32, 6.4, lin('#fff0d0')); } G.rect(F, -206, -275, 206, -251, 0.05, 'plaza', [1, 1, 1]); G.rect(F, -380, -292, 380, -276, 0.05, 'asphalt'); line(-378, -284, 378, -284, 0.2, W); for (let k = 0; k < 11; k++) C.spot(F, -170 + k * 34, -278.6, Math.PI / 2, rng.chance(0.35) ? 'ramp' : 'any'); for (let k = 0; k < 9; k++) if (rng.chance(0.8)) C.inst('bench', F, -160 + k * 40, -268, 0.05, 0, 1, null, 0.8);
  // gates
  const digits = (f, s, h, y0, z) => figures(s, h, (a, b, p, q) => C.gb.box(f, (a + p) / 2, z, Math.abs(p - a) / 2, 0.03, y0 + b, y0 + q, lin('#ffcf3a')));
  for (let k = 0; k < 8; k++) {
    const x = -175 + k * 50, bx = x - 9; line(x, 110, x, -188, 0.35); line(x - 2, -188, x + 2, -188, 0.5); paint(String(k + 1), x + 5, -120, 4.4, Y); for (const e of [-1, 1]) { line(x + e * 19, -146, x + e * 19, -196, 0.2, R); line(x + e * 19, -146, x + e * 4, -146, 0.2, R); }
    if (rng.chance(0.86)) C.spot(F, x, -171.5, Math.PI, 'liner'); const f = F.child(bx, -199);
    C.pb.box(f, 0, 1.6, 2.6, 1.9, 2.6, 6.6, white, true); C.pb.box(f, 0, 9.6, 1.55, 7.6, 2.9, 5.7, lin('#dfe5e8'), true); for (const e of [-1, 1]) C.gb.box(f, e * 1.56, 9.6, 0.02, 7.2, 4.0, 5.0, lin('#7fa8b8').map((v) => v * 0.35)); C.pb.box(f, 3.3, 17.9, 3.4, 1.75, 2.7, 5.9, white, true); C.pb.box(f, 6.4, 17.9, 0.45, 1.9, 2.5, 5.8, COL.dark, true); C.slab(f, 0, 8.8, 2, 9, 2.7, 5.9); C.slab(f, 3.4, 17.9, 3.5, 1.8, 2.6, 5.9).over = true;
    for (const e of [-0.8, 0.8]) C.pb.cyl(f, e, 15.6, 0.22, 0.22, 0.4, 2.8, 8, COL.steel); C.pb.box(f, 0, 15.6, 1.5, 0.35, 0.05, 0.8, COL.dark); C.circ(f, 0, 15.6, 1.1, 0, 2.8); C.pb.box(f, 0, 1.6, 2, 1.6, 0, 2.6, COL.conc); C.box(f, 0, 1.6, 2, 1.6, 0, 6.6); C.gb.box(f, 3.3, 19.67, 0.3, 0.02, 5.2, 5.6, lin('#ff4030'));
    const s = F.child(x + 3, -198.8); C.pb.box(s, 0, 0.2, 1.5, 0.15, 7.6, 10.4, lin('#15181c')); digits(s, String(k + 1), 2, 8, 0.37);
    // baggage carts, cones and a power unit
    if (k % 2) { const cx = x + 12, n = 2 + rng.int(3); for (let i = 0; i < n; i++) { const z = -186 + i * 3.6; C.pb.box(F, cx, z, 0.8, 1.35, 0.42, 0.56, COL.dark, true); C.pb.box(F, cx, z, 0.8, 1.35, 2.0, 2.06, lin('#2f5d9a'), true); for (const [a, b] of [[-0.75, -1.3], [0.75, -1.3], [-0.75, 1.3], [0.75, 1.3]]) C.pb.box(F, cx + a, z + b, 0.03, 0.03, 0.5, 2, COL.steel); for (let j = 0; j < 5; j++) C.pb.box(F, cx + rng.range(-0.4, 0.4), z + rng.range(-0.9, 0.9), rng.range(0.2, 0.32), rng.range(0.3, 0.45), 0.56, rng.range(0.85, 1.5), lin(rng.pick(['#7a1a22', '#17305f', '#2f7d32', '#25282d', '#c4801c', '#8a4fc8']))); C.box(F, cx, z, 0.85, 1.4, 0, 2.1); } }
    for (const [a, b] of [[-15.5, -160], [15.5, -160], [0, -191]]) C.inst('cone', F, x + a, b, 0.03, 0, 1, null, 0.2);
  }
  for (let k = 0; k < 5; k++) C.spot(F, -205 + k * 100, -196, Math.PI / 2, 'ramp'); for (const z of [-92, -84]) for (let x = -440; x < 440; x += 9) line(x, z, x + 5, z, 0.2, W);

  // ---------------------------------------------------------------- tower, car park, fire station
  C.pb.cyl(F, 330, -190, 5.5, 4, 0, 42, 14, COL.conc); C.fb.walls(F, 330, -190, 8, 8, 42, 48, 'glassGrid', PAL.glass[0], 0.4); C.pb.box(F, 330, -190, 9, 9, 48, 49, white, true); C.pb.box(F, 330, -190, 9, 9, 41.4, 42, white, true); C.gb.box(F, 330, -190, 0.4, 0.4, 49, 54, lin('#ff2a1a')); C.circ(F, 330, -190, 5.2, 0, 41.4); C.box(F, 330, -190, 9, 9, 41.4, 49); C.far(F, 330, -190, 6, 6, 0, 48, 'glassGrid', PAL.glass[0], 0.4);
  for (let k = 0; k < 7; k++) { const n = k * Math.PI / 3.5; C.pb.beam(F, 330 + Math.cos(n) * 4.2, 40, -190 + Math.sin(n) * 4.2, 330 + Math.cos(n) * 8.6, 41.6, -190 + Math.sin(n) * 8.6, 0.3, COL.conc); } C.gb.box(F, 330, -182.95, 5, 0.03, 39.9, 40.3, lin('#26e0ff'));
  lot(C, F, -374, -385, 374, -300, 0.05, rng, 0.42); for (let k = 0; k < 14; k++) { const x = -390 + k * 60; C.lamp(F, Math.abs(x) > 374 ? x : -374 + 17 * Math.round((x + 374) / 17), -342.5, y, 0, 'lamp'); } // on the lines between four bays
  for (let k = 0; k < 12; k++) C.tree('palm', F, -400 + k * 72, -296, y, rng, 1);
  { const f = F.child(430, -110); B.warehouse(C, f, { w: 46, d: 24, h: 8.5, seed: 9, tint: lin('#c4402c') }); for (const x of [-12, 0, 12]) C.spot(f, x, 18.5, 0, 'rescue'); C.sb.put(f, 0, 7, 12.4, 14, 1.6, signUV(11)); G.rect(F, 404, -92, 456, -60, 0.05, 'asphalt'); }

  // ---------------------------------------------------------------- hangars and the private apron
  for (let k = 0; k < 6; k++) { const back = k > 2, f = F.child(560 + (k % 3) * 95, back ? -300 : -190, back ? Math.PI : 0); B.hangar(C, f, { w: 70, d: 58, tint: [PAL.metal[0], PAL.metal[2] || PAL.metal[1], PAL.metal[1]][k % 3] }); C.spot(f, -9, -4, 0, k === 1 ? 'flyboat' : k % 2 ? 'bizjet' : 'toy'); C.spot(f, 11, 6, 0.12, 'toy'); if (k === 4) C.spot(f, 18, -16, 0, 'heli'); figures(String(k + 1), 3.2, (a, b, p, q) => C.pb.box(f, (a + p) / 2, 29.35, Math.abs(p - a) / 2, 0.06, 15.2 + b, 15.2 + q, white)); line(560 + (k % 3) * 95, back ? -329 : -160, 560 + (k % 3) * 95, back ? -400 : 110, 0.3); }
  line(465, -400, 750, -400, 0.3); line(465, -400, 465, 110, 0.3); for (let k = 0; k < 9; k++) { const x = 520 + k * 34; line(x, 40, x, 110, 0.25); line(x - 3, 40, x + 3, 40, 0.3); if (rng.chance(0.9)) C.spot(F, x, 38, 0, k === 2 || k === 6 ? 'bizjet' : k % 4 === 3 ? 'toy' : 'plane'); if (rng.chance(0.8)) C.spot(F, x + 17, -4, 0, k % 4 === 1 ? 'bizjet' : 'plane'); }
  for (let k = 0; k < 4; k++) { const x = 348 + (k % 2) * 44, z = 8 + (k >> 1) * 48; G.disc(F.X(x, z), F.y + 0.06, F.Z(x, z), 11, 24, 'asphalt', [0.9, 0.9, 0.95]); figures('H', 7, (a, b, p, q) => G.rect(F, x + a, z - 3.5 + b, x + p, z - 3.5 + q, 0.08, 'concrete', W)); for (let i = 0; i < 12; i++) C.gb.box(F, x + Math.cos(i / 6 * Math.PI) * 11.4, z + Math.sin(i / 6 * Math.PI) * 11.4, 0.15, 0.15, 0, 0.25, lin('#40ff80')); C.spot(F, x, z, rng.range(-0.4, 0.4), k === 3 ? 'medevac' : 'heli'); }
  // blimp mast
  { const x = -560, z = 40; C.pb.beam(F, x, 0, z, x, 7.6, z, 0.35, COL.red); C.pb.box(F, x, z, 2.4, 2.4, 0, 1, COL.conc); C.box(F, x, z, 2.4, 2.4, 0, 1); C.circ(F, x, z, 0.4, 0, 7.6); C.gb.box(F, x, z, 0.3, 0.3, 7.6, 8.2, lin('#ff3a20')); C.spot(F, x - 21, z, Math.PI / 2 * -1, 'blimp'); }

  // ---------------------------------------------------------------- cargo and remote stands
  for (const x of [-820, -735]) { line(x, 110, x, 20, 0.35); C.spot(F, x, 5, 0, 'cargo'); } for (const [x, c] of [[-650, 'cargo'], [-470, 'jumbo'], [-390, 'liner'], [-320, 'liner'], [-250, 'liner']]) { if (c !== 'cargo') { line(x, 110, x, 15, 0.35); C.spot(F, x, -8, 0, c); } } C.spot(F, 150, 12, 0, 'jumbo'); line(150, 110, 150, 20, 0.35); C.spot(F, 230, 0, 0, 'liner'); line(230, 110, 230, 20, 0.35);
  for (let x = -640; x < -300; x += 28) for (let z = -230; z < -160; z += 22) { if (rng.chance(0.5)) B.containerStack(C, F, x, z, 1 + rng.int(2), rng); }
  for (const [x, s] of [[-780, 4], [-960, 6]]) { const f = F.child(x, -210); B.warehouse(C, f, { w: 90, d: 46, h: 11, seed: s }); C.rm.tex(f, 0, 9, 23.3, 26, 3.2, IN['AIR CARGO'], [1, 1, 1], 1.1); for (let k = 0; k < 3; k++) C.spot(f, -30 + k * 30, 31, 0, 'ramp'); } for (let k = 0; k < 7; k++) C.inst('crate', F, -900 + rng.range(0, 200), -165 + rng.range(-6, 6), 0.03, rng.range(0, 2), 1.3, null, 0.75);
  // windsocks, radar and the fence line
  for (const [x, z] of [[-1000, 225], [980, 225]]) { C.pb.cyl(F, x, z, 0.09, 0.07, 0, 6, 6, white); C.circ(F, x, z, 0.12, 0, 6); for (let i = 0; i < 5; i++) { const o = 0.3 + i * 0.62; C.pb.beam(F, x + o, 5.8 - i * 0.12, z, x + o + 0.62, 5.68 - i * 0.12, z, 0.34 - i * 0.045, i % 2 ? white : lin('#e2641c')); } }
  { const x = -40, z = 190; C.pb.box(F, x, z, 3, 3, 0, 3.4, white); C.box(F, x, z, 3, 3, 0, 3.4); C.pb.beam(F, x, 3.4, z, x, 9, z, 0.4, COL.red); C.pb.box(F, x, z, 5, 0.25, 8.6, 11, COL.steel, true); for (let i = 0; i < 9; i++) C.pb.box(F, x - 4.4 + i * 1.1, z + 0.3, 0.05, 0.1, 8.7, 10.9, white); }
}
