// Wheels: rim designs and tyres, normalised to radius 1 and width 1 with the
// axle along x and the outer face on +x. Drawn through instanced pools.
import * as THREE from 'three';
import { MeshBuf, MAT, mk, norm } from './meshbuf.js';
import { machineMaterial } from './vehmat.js';
import { lerp } from '../core/util.js';

const TYRE = { low: 0.76, mid: 0.67, high: 0.58, off: 0.55, truck: 0.62, white: 0.62, bike: 0.8, moto: 0.72, slick: 0.68 };
const RIM = mk([1, 1, 1], 0.25, 0.85, 1), LIP = mk('#d5d9dd', 0.16, 1), DISC = mk('#7d8186', 0.35, 0.9), WHITE = mk('#e8e4d8', 0.7, 0);

function lathe(b, prof, seg, mat, o = {}) { const G = []; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); G.push(prof.map(([x, r]) => [x, r * s, r * c])); } b.patch(G, mat, { wrapU: true, ...o }); }
/** Bar between two cross-sections given as [x, tangent] corner lists at radii r0 and r1. */
function bar(b, a, r0, r1, w0, w1, x0, x1, th, mat, skew = 0) { b.at(0, 0, 0, () => { const q = (r, w, x, sk) => [[x, r, sk - w], [x, r, sk + w], [x - th, r, sk + w], [x - th, r, sk - w]], A = q(r0, w0, x0, 0), B = q(r1, w1, x1, skew); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.poly([A[j], A[i], B[i], B[j]].reverse(), mat); } }, a); }
const disc = (b, x, r, mat, seg, hub = 0) => { const P = []; for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; P.push([x, r * Math.sin(t), r * Math.cos(t)]); } b.poly(P.reverse(), mat); };
const hole = (b, a, r, x, s, mat = MAT.under) => b.at(0, 0, 0, () => { const P = []; for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; P.push([x, r + s * Math.sin(t), s * Math.cos(t)]); } b.poly(P.reverse(), mat); }, a);
const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * Math.PI * 2, i); };

const RIMS = {
  five(b, R) { ring(5, (a) => bar(b, a, 0.1, R, 0.115, 0.1, 0.34, 0.43, 0.14, RIM)); },
  six(b, R) { ring(6, (a) => bar(b, a, 0.1, R, 0.075, 0.115, 0.36, 0.42, 0.14, RIM)); },
  ten(b, R) { ring(10, (a) => bar(b, a, 0.1, R, 0.035, 0.032, 0.35, 0.44, 0.12, RIM)); },
  split(b, R) { ring(5, (a) => { bar(b, a, 0.1, R * 0.5, 0.1, 0.08, 0.34, 0.38, 0.13, RIM); bar(b, a, R * 0.48, R, 0.045, 0.04, 0.38, 0.43, 0.13, RIM, 0.17); bar(b, a, R * 0.48, R, 0.045, 0.04, 0.38, 0.43, 0.13, RIM, -0.17); }); },
  mesh(b, R) { ring(12, (a) => { bar(b, a, 0.12, R, 0.022, 0.02, 0.34, 0.4, 0.08, RIM, 0.2); bar(b, a, 0.12, R, 0.022, 0.02, 0.34, 0.4, 0.08, RIM, -0.2); }); lathe(b, [[0.3, R - 0.06], [0.42, R - 0.02]], 20, LIP); },
  turbine(b, R) { ring(14, (a) => bar(b, a, 0.12, R, 0.02, 0.045, 0.36, 0.42, 0.12, RIM, 0.16)); },
  dish(b, R) { ring(5, (a) => bar(b, a, 0.12, R * 0.72, 0.12, 0.085, 0.16, 0.12, 0.12, RIM)); lathe(b, [[0.02, R * 0.72], [0.44, R]], 24, LIP); lathe(b, [[0.0, R * 0.7], [0.08, R * 0.76]], 24, RIM); },
  wire(b, R) { ring(18, (a, i) => { bar(b, a, 0.09, R, 0.009, 0.007, i % 2 ? 0.4 : 0.12, 0.3, 0.02, LIP, i % 4 < 2 ? 0.12 : -0.12); }); b.cyl([0.1, 0, 0], [0.46, 0, 0], 0.09, 0.07, 10, LIP); b.box(0.46, 0, 0, 0.02, 0.05, 0.17, LIP); },
  cap(b, R) { lathe(b, [[0.42, 0.001], [0.42, R * 0.22], [0.36, R * 0.34], [0.39, R * 0.55], [0.42, R * 0.75], [0.36, R * 0.93], [0.38, R]], 22, LIP); ring(10, (a) => bar(b, a, R * 0.4, R * 0.7, 0.012, 0.02, 0.4, 0.425, 0.03, MAT.dark)); },
  steel(b, R) { lathe(b, [[0.3, 0.001], [0.3, R * 0.3], [0.2, R * 0.42], [0.24, R * 0.75], [0.32, R]], 20, RIM); ring(8, (a) => hole(b, a, R * 0.62, 0.236, 0.055)); lathe(b, [[0.36, 0.001], [0.35, R * 0.2], [0.29, R * 0.26]], 14, LIP); },
  bead(b, R) { lathe(b, [[0.2, 0.001], [0.2, R * 0.38], [0.12, R * 0.5], [0.14, R * 0.8], [0.36, R * 0.92], [0.44, R]], 20, RIM); ring(8, (a) => hole(b, a, R * 0.65, 0.145, 0.07)); ring(16, (a) => b.at(0, 0, 0, () => b.box(0.43, R * 0.97, 0, 0.018, 0.014, 0.014, LIP), a)); b.cyl([0.15, 0, 0], [0.34, 0, 0], 0.13, 0.11, 10, MAT.dark); },
  truck(b, R) { lathe(b, [[0.5, 0.001], [0.5, R * 0.2], [0.36, R * 0.3], [0.3, R * 0.42], [0.12, R * 0.6], [0.14, R * 0.84], [0.42, R]], 20, RIM); ring(10, (a) => hole(b, a, R * 0.71, 0.128, 0.05)); ring(10, (a) => b.at(0, 0, 0, () => b.box(0.32, R * 0.36, 0, 0.03, 0.018, 0.018, LIP), a)); },
  aero(b, R) { lathe(b, [[0.42, 0.001], [0.43, R * 0.3], [0.41, R * 0.97], [0.38, R]], 22, RIM); ring(5, (a) => { b.at(0, 0, 0, () => b.poly([[0.436, R * 0.36, 0.05], [0.432, R * 0.86, 0.2], [0.432, R * 0.86, 0.06], [0.436, R * 0.36, -0.01]], MAT.under), a); }); },
  three(b, R) { ring(3, (a) => { bar(b, a, 0.1, R, 0.16, 0.24, 0.34, 0.43, 0.14, RIM, 0.12); }); },
  fan(b, R) { lathe(b, [[0.4, 0.001], [0.4, R * 0.25], [0.43, R * 0.94], [0.4, R]], 24, RIM); ring(20, (a) => bar(b, a, R * 0.3, R * 0.9, 0.006, 0.012, 0.43, 0.445, 0.02, MAT.under)); },
  holes(b, R) { lathe(b, [[0.36, 0.001], [0.36, R * 0.3], [0.32, R * 0.6], [0.38, R * 0.95], [0.4, R]], 24, RIM); ring(7, (a) => hole(b, a, R * 0.63, 0.345, 0.115)); },
  star(b, R) { ring(5, (a) => { bar(b, a, 0.06, R, 0.2, 0.03, 0.38, 0.4, 0.12, RIM); }); },
  blade(b, R) { ring(5, (a) => { bar(b, a, 0.1, R, 0.05, 0.03, 0.4, 0.42, 0.16, RIM, 0.3); bar(b, a + 0.3, 0.1, R, 0.04, 0.022, 0.36, 0.38, 0.12, MAT.black, 0.3); }); },
  cross(b, R) { ring(4, (a) => { bar(b, a, 0.08, R, 0.13, 0.17, 0.36, 0.41, 0.14, RIM); }); lathe(b, [[0.3, R - 0.1], [0.43, R - 0.01]], 22, RIM); },
  gold(b, R) { ring(8, (a) => { bar(b, a, 0.1, R * 0.55, 0.05, 0.045, 0.33, 0.35, 0.1, RIM); bar(b, a, R * 0.52, R, 0.024, 0.02, 0.35, 0.41, 0.1, RIM, 0.12); bar(b, a, R * 0.52, R, 0.024, 0.02, 0.35, 0.41, 0.1, RIM, -0.12); }); lathe(b, [[0.28, R - 0.07], [0.44, R]], 22, LIP); },
  spoke(b, R) { ring(16, (a, i) => bar(b, a, 0.08, R, 0.006, 0.005, i % 2 ? 0.3 : -0.3, 0, 0.012, LIP, i % 4 < 2 ? 0.1 : -0.1)); b.cyl([-0.4, 0, 0], [0.4, 0, 0], 0.075, 0.075, 8, LIP); },
  cast(b, R) { ring(6, (a) => { bar(b, a, 0.08, R, 0.05, 0.035, 0.16, 0.16, 0.32, RIM); }); b.cyl([-0.4, 0, 0], [0.4, 0, 0], 0.13, 0.13, 10, RIM); },
};
export const RIM_NAMES = Object.keys(RIMS);
const cache = new Map();
/** key is "rim|tyre", e.g. "five|low". */
export function wheelGeometry(key, lo = false) {
  const k = key + (lo ? '!' : ''); let g = cache.get(k); if (g) return g; const [rim, ty] = key.split('|'), b = new MeshBuf(), ri = TYRE[ty] || 0.7, seg = lo ? 10 : ty === 'off' ? 24 : 26, bike = ty === 'bike' || ty === 'moto';
  if (bike) lathe(b, [[0.3, ri], [0.46, lerp(ri, 1, 0.4)], [0.42, 0.93], [0.22, 0.99], [0, 1], [-0.22, 0.99], [-0.42, 0.93], [-0.46, lerp(ri, 1, 0.4)], [-0.3, ri]], seg, MAT.rubber);
  else lathe(b, [[0.42, ri], [0.5, lerp(ri, 1, 0.4)], [0.48, 0.93], [0.42, 0.982], [0.3, 1], [-0.3, 1], [-0.42, 0.982], [-0.48, 0.93], [-0.5, lerp(ri, 1, 0.4)], [-0.42, ri]], seg, MAT.rubber);
  if (ty === 'off' && !lo) ring(20, (a, i) => b.at(0, 0, 0, () => { for (const s of [-1, 1]) b.box(s * (i % 2 ? 0.3 : 0.38), 1.0, 0, i % 2 ? 0.13 : 0.12, 0.035, 0.075, MAT.rubber, { skip: 'u' }); }, a));
  if (ty === 'white') lathe(b, [[0.506, ri + 0.06], [0.512, ri + 0.2]], seg, WHITE);
  if (lo) { lathe(b, [[0.32, 0.001], [0.3, ri * 0.4], [0.36, ri]], seg, RIM); if (bike) lathe(b, [[-0.36, ri], [-0.3, ri * 0.4], [-0.32, 0.001]], seg, RIM); }
  else { lathe(b, [[-0.4, ri - 0.05], [0.3, ri - 0.06], [0.42, ri - 0.035], [0.45, ri - 0.012], [0.43, ri + 0.012]], seg, RIM); if (!bike) { disc(b, -0.06, ri - 0.05, MAT.under, 18); disc(b, 0.02, ri * 0.72, DISC, 20); b.cyl([0.02, 0, 0], [0.3, 0, 0], 0.12, 0.1, 10, RIM); } else lathe(b, [[-0.43, ri + 0.012], [-0.45, ri - 0.012], [-0.42, ri - 0.035], [-0.3, ri - 0.06]], seg, RIM); (RIMS[rim] || RIMS.five)(b, ri - 0.04); if (!bike && !['cap', 'steel', 'truck', 'aero', 'fan', 'wire', 'bead'].includes(rim)) b.cyl([0.28, 0, 0], [0.4, 0, 0], 0.085, 0.07, 12, MAT.dark); }
  g = b.geometry(); cache.set(k, g); return g;
}

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
/** All wheels in view, one instanced mesh per design. */
export class WheelPool {
  constructor(scene) { this.scene = scene; this.m = new Map(); this.mat = machineMaterial(true); this.mat.userData.u.uFin.value.set(0.28, 0.85, 0.3, 0.5); }
  begin() { for (const e of this.m.values()) e.n = 0; }
  put(key, matrix, col, lo) {
    const k = lo ? key + '!' : key; let e = this.m.get(k); if (!e) this.m.set(k, (e = { n: 0, cap: 0, mesh: null, g: wheelGeometry(key, lo) }));
    if (e.n >= e.cap) { const cap = Math.max(16, e.cap * 2), old = e.mesh, g = new THREE.BufferGeometry(); for (const a in e.g.attributes) g.setAttribute(a, e.g.attributes[a]); g.setIndex(e.g.index); g.boundingSphere = e.g.boundingSphere; const col2 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute('iCol', col2); const m = new THREE.InstancedMesh(g, this.mat, cap); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); col2.array.set(old.geometry.attributes.iCol.array); this.scene.remove(old); old.dispose(); } this.scene.add(m); e.mesh = m; e.cap = cap; }
    matrix.toArray(e.mesh.instanceMatrix.array, e.n * 16); const a = e.mesh.geometry.attributes.iCol; a.array[e.n * 3] = col.r; a.array[e.n * 3 + 1] = col.g; a.array[e.n * 3 + 2] = col.b; e.n++;
  }
  end() { for (const e of this.m.values()) if (e.mesh) { e.mesh.count = e.n; e.mesh.visible = e.n > 0; if (e.n) { e.mesh.instanceMatrix.needsUpdate = true; e.mesh.geometry.attributes.iCol.needsUpdate = true; } } }
  dispose() { for (const e of this.m.values()) if (e.mesh) { this.scene.remove(e.mesh); e.mesh.dispose(); } this.m.clear(); }
}
export { norm, _c, _m, _q, _p, _s, _e };
