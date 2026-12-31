// What makes a face somebody's own. A face is a handful of small numbers, each an entry
// in one of these lists, so it travels cheaply and everybody sees the same person. The
// numbers steer the shaping in the vertex shader and the painting in the pixel shader
// (entities/human.js), which is why masks, hats, beards and glasses fit every face.
import { RNG } from '../core/util.js';

/** Head: width, jaw, chin length, cheekbones. */
export const SHAPES = [['Oval', 0, 0, 0, 0], ['Round', 0.95, 0.35, -0.75, 0.5], ['Square', 0.35, 1.05, 0.05, 0], ['Long', -0.8, -0.1, 1.05, -0.2], ['Heart', 0.45, -0.95, 0.2, 0.7], ['Diamond', -0.35, -0.6, 0.45, 1.25], ['Strong jaw', 0, 1.25, 0.7, 0.35], ['Full', 1.25, 0.95, -0.3, 0.9], ['Narrow', -1.15, -0.55, 0.3, 0.3], ['Broad', 1.05, 0.55, 0.25, 0.8]];
/** Nose: how far it comes out, width, hump on the bridge, how far the tip hangs. */
export const NOSES = [['Straight', 0, 0, 0, 0], ['Button', -0.45, 0.15, -0.6, -0.85], ['Broad', 0.05, 1.1, -0.2, 0.1], ['Roman', 0.45, 0.05, 1.3, 0.45], ['Long', 0.65, -0.25, 0.3, 0.9], ['Flat', -0.6, 0.9, -0.5, 0], ['Slim', 0.1, -0.75, 0.1, -0.2], ['Bulbous', 0.5, 0.75, -0.5, 0.3], ['Hooked', 0.75, 0.1, 1, 1.15], ['Turned up', 0.15, 0, -0.9, -1.15]];
/** Eyes: size, tilt, distance, heavy lids. */
export const EYES = [['Almond', 0, 0.35, 0, 0.12], ['Round', 0.75, 0, 0, 0], ['Hooded', -0.15, 0, 0, 0.75], ['Narrow', -0.45, 0.5, 0, 0.42], ['Wide-set', 0.2, 0.2, 0.95, 0.1], ['Close-set', 0, 0.1, -0.85, 0.15], ['Upturned', 0.15, 1.15, 0.1, 0.18], ['Downturned', 0.15, -0.95, 0.1, 0.25], ['Sleepy', 0.25, -0.25, 0, 0.6]];
export const EYECOLS = [['Dark brown', '#2a160c'], ['Brown', '#5b3416'], ['Amber', '#9a5f1c'], ['Hazel', '#6d6a2c'], ['Green', '#3f7a4a'], ['Blue', '#2f6f9f'], ['Grey', '#6f828c'], ['Ice blue', '#8cc0d6']];
/** Brows: thickness, slope, arch. */
export const BROWS = [['Natural', 0.1, 0, 0.3], ['Thick', 1, 0.05, 0.2], ['Thin', -0.75, 0, 0.6], ['Arched', -0.1, 0.1, 1.25], ['Flat', 0.3, -0.05, -0.1], ['Stern', 0.6, 0.75, 0.1], ['Soft', 0, -0.6, 0.3], ['Bushy', 1.7, 0.1, 0.3]];
/** Mouth: fullness, width, curve. */
export const LIPS = [['Natural', 0.1, 0, 0.1], ['Full', 0.95, 0.05, 0.1], ['Thin', -0.8, 0.1, 0], ['Wide', 0.2, 0.85, 0.35], ['Small', 0.4, -0.8, 0], ['Smiling', 0.15, 0.45, 1], ['Serious', -0.2, 0.1, -0.75], ['Pouting', 1.35, -0.35, -0.25]];
export const MARKS = ['None', 'Freckles', 'Beauty mark', 'Scar on the cheek', 'Scar through a brow', 'Scar on the chin', 'Sunburn', 'Face tattoo'];
export const MAKEUP = ['None', 'Light', 'Red lips', 'Smoky eyes', 'Bold', 'Dark'];
export const AGES = ['Twenties', 'Thirties', 'Fifties', 'Seventies'];
export const EARS = ['Medium', 'Small', 'Large'];
/** Ways of moving. a: arm swing, e: bent elbows, o: arms away from the body, h: hips swaying, y: shoulders turning, b: bounce, l: leaning forward, k: knees lifting, w: legs apart, t: toes out, s: length of a step, n: head hanging, c: chest out. */
export const WALKS = [
  ['Easy', { a: 1, e: 0, o: 0, h: 1, y: 1, b: 1, l: 0, k: 1, w: 0, t: 0.08, s: 1, n: 0, c: 0 }], ['Swagger', { a: 1.25, e: 0.18, o: 0.1, h: 1.5, y: 2, b: 1.5, l: -0.05, k: 1, w: 0.03, t: 0.22, s: 1.08, n: -0.03, c: 0.07 }], ['Brisk', { a: 1.35, e: 0.55, o: 0.02, h: 0.8, y: 1.1, b: 1.1, l: 0.06, k: 1.12, w: -0.01, t: 0.03, s: 0.88, n: -0.02, c: 0.03 }], ['Heavy', { a: 0.7, e: 0.12, o: 0.17, h: 1.9, y: 0.8, b: 1.5, l: 0.01, k: 0.9, w: 0.06, t: 0.26, s: 0.86, n: 0.02, c: -0.02 }],
  ['Laid-back', { a: 0.75, e: 0.05, o: 0.03, h: 1.1, y: 1.3, b: 0.8, l: -0.08, k: 0.9, w: 0.01, t: 0.18, s: 1.16, n: 0.06, c: -0.05 }], ['Upright', { a: 0.65, e: 0.1, o: -0.01, h: 0.5, y: 0.5, b: 0.6, l: -0.02, k: 1, w: -0.005, t: 0.04, s: 0.96, n: -0.06, c: 0.07 }], ['Bouncy', { a: 1.3, e: 0.3, o: 0.05, h: 1, y: 1.2, b: 2.6, l: 0.02, k: 1.35, w: 0, t: 0.05, s: 0.94, n: -0.04, c: 0.02 }], ['Runway', { a: 1.1, e: 0.02, o: 0.03, h: 2.3, y: 1.4, b: 0.8, l: -0.04, k: 1.05, w: -0.045, t: 0.02, s: 1.04, n: -0.05, c: 0.05 }],
  ['Tired', { a: 0.55, e: 0.05, o: 0, h: 0.8, y: 0.6, b: 0.7, l: 0.1, k: 0.8, w: 0.01, t: 0.12, s: 0.84, n: 0.16, c: -0.12 }], ['Careful', { a: 0.5, e: 0.35, o: 0.04, h: 0.7, y: 0.4, b: 0.5, l: 0.17, k: 0.72, w: 0.03, t: 0.15, s: 0.68, n: 0.02, c: -0.14 }],
];
/** What the character screen offers: field, title, names. */
export const FACE_UI = [['s', 'Face shape', SHAPES], ['n', 'Nose', NOSES], ['e', 'Eyes', EYES], ['b', 'Eyebrows', BROWS], ['l', 'Mouth', LIPS], ['r', 'Ears', EARS], ['a', 'Age', AGES], ['m', 'Marks', MARKS], ['u', 'Makeup', MAKEUP]];
const SIZE = { s: SHAPES.length, n: NOSES.length, e: EYES.length, c: EYECOLS.length, b: BROWS.length, l: LIPS.length, r: EARS.length, a: AGES.length, m: MARKS.length, u: MAKEUP.length, w: WALKS.length };
export const faceName = (k, i) => { const v = FACE_UI.find((f) => f[0] === k)[2][i]; return Array.isArray(v) ? v[0] : v; };
export const faceSize = (k) => SIZE[k];

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) || 1; }, WAY = { gang: [1, 4, 1, 0], suit: [2, 5, 0, 2], runner: [6, 2, 0], farmer: [3, 4, 0], worker: [3, 0, 8], army: [5, 2], swat: [5, 2], police: [5, 0, 1], sicario: [5, 1], merc: [5, 2], cartel: [1, 4, 5], capo: [1], guard: [5, 3], pilot: [5, 2], beach: [4, 6, 7, 0], tourist: [0, 6, 4, 9] };
/** A face for a look that has none yet. The same look always gets the same one. */
export function newFace(l) {
  const c = l.cols || {}, r = new RNG(hash([l.kind || 'me', (l.seed || 0).toFixed(3), c.skin, c.hair, l.body, l.hair].join())), f = l.body?.[0] === 'f', grey = /^#(8c8a8a|d8d6d2|b9b4ac|77767a)$/i.test(c.hair || ''), big = l.body === 'big' || l.body === 'fw', dark = /^#(84502e|653a22|4a2a19|a3683e)$/i.test(c.skin || ''), work = ['army', 'swat', 'police', 'sicario', 'merc'].includes(l.kind);
  const F = { s: r.weighted(f ? [[0, 4], [1, big ? 5 : 2], [3, 1.6], [4, 2.6], [5, 2], [8, 1.6], [7, big ? 4 : 0.4], [2, 0.7], [9, 0.6]] : [[0, 2.4], [1, big ? 4 : 1.2], [2, 2.6], [3, 1.8], [5, 1], [6, 2.4], [7, big ? 4 : 0.6], [8, 1.2], [9, 1.6]]), n: r.int(SIZE.n), e: r.int(SIZE.e), c: r.weighted(dark ? [[0, 6], [1, 3], [2, 0.5], [3, 0.4], [4, 0.2]] : [[0, 2], [1, 3], [2, 1], [3, 1.6], [4, 1.3], [5, 2], [6, 0.9], [7, 0.5]]), b: r.weighted(f ? [[0, 3], [2, 2.4], [3, 3], [4, 1], [6, 1.6], [1, 0.8], [5, 0.6]] : [[0, 3], [1, 2.6], [4, 1.8], [5, 1.8], [6, 1], [7, grey ? 3 : 0.9]]), l: r.int(SIZE.l), r: r.weighted([[0, 3], [1, 1.4], [2, 1.4]]), a: grey ? r.weighted([[2, 1], [3, 1.3]]) : r.weighted([[0, 5], [1, 5], [2, work ? 0.4 : 1.3]]), m: r.weighted([[0, 9], [1, dark ? 0.4 : 2.2], [2, f ? 1.6 : 0.7], [3, work || l.kind === 'cartel' ? 1.2 : 0.4], [4, 0.6], [5, 0.4], [6, ['beach', 'tourist', 'farmer', 'worker'].includes(l.kind) && !dark ? 2.4 : 0.1], [7, l.kind === 'gang' || l.kind === 'cartel' ? 1.6 : 0]]), u: f && !work ? r.weighted([[0, 2.5], [1, 3], [2, 1.7], [3, 1.4], [4, 1], [5, 0.5]]) : 0, w: 0, j: Math.round(r.next() * 99) };
  F.w = F.a === 3 ? r.pick([9, 9, 8, 3]) : big ? r.pick([3, 3, 4, 0]) : WAY[l.kind] ? r.pick(WAY[l.kind]) : r.weighted(f ? [[0, 3], [2, 2], [6, 1.3], [7, 2.6], [5, 1], [8, 0.8], [4, 0.6]] : [[0, 3], [1, 1.8], [2, 1.8], [4, 1.8], [5, 1], [6, 0.8], [8, 1.2]]);
  return F;
}
/** Whatever arrives, from an old save or another player, comes out as a whole face. */
export function faceOf(l) { const d = l.face && Object.keys(SIZE).every((k) => l.face[k] >= 0) ? null : newFace(l), o = {}; for (const k in SIZE) { const v = l.face?.[k]; o[k] = Number.isFinite(v) && v >= 0 ? Math.min(SIZE[k] - 1, Math.floor(v)) : d[k]; } const j = l.face?.j; o.j = Number.isFinite(j) ? Math.min(99, Math.max(0, Math.floor(j))) : d?.j ?? 50; return o; }
/** The same, as the numbers the shaders work with. Two people with the same entries still differ a little. */
export function features3(l) {
  const F = faceOf(l), r = new RNG((F.j + 1) * 7919), J = (q) => (r.next() - 0.5) * 2 * q, S = SHAPES[F.s], N = NOSES[F.n], E = EYES[F.e], B = BROWS[F.b], M = LIPS[F.l], f = l.body?.[0] === 'f', old = F.a / 3;
  return { F, head: [S[1] + J(0.25), S[2] + J(0.25) - (f ? 0.35 : 0), S[3] + J(0.25) - (f ? 0.2 : 0), S[4] + J(0.3) - old * 0.35], nose: [N[1] + J(0.2) - (f ? 0.22 : 0) + old * 0.15, N[2] + J(0.2) - (f ? 0.22 : 0), N[3] + J(0.2), N[4] + J(0.2) + old * 0.25], ear: [0, -0.16, 0.24][F.r] + J(0.05) + old * 0.12, eye: [E[1] + J(0.15) + (f ? 0.32 : 0), E[2] + J(0.12), E[3] + J(0.2), Math.min(0.85, E[4] + old * 0.22)], brow: [B[1] + J(0.12) - (f ? 0.45 : 0), B[2] + J(0.1), B[3] + J(0.15) + (f ? 0.3 : 0)], lip: [M[1] + J(0.12) + (f ? 0.35 : 0) - old * 0.3, M[2] + J(0.12), M[3] * 0.8 + 0.42 + J(0.15)], col: EYECOLS[F.c][1], age: old, build: [J(0.6), J(0.8) + old * 0.3, Math.max(0, J(0.7) + old * 0.5 - 0.1), J(0.7) - old * 0.4], walk: WALKS[F.w][1] };
}
