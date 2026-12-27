// Ram-air parachute: a row of inflated cells, its lines, and how it opens and falls.
import * as THREE from 'three';
import { clamp, lerp, damp, angleDiff, smooth } from '../core/util.js';

const CELLS = 9, SUB = 4, CH = 8, SPAN = 0.98, RAD = 4.9, CHORD = 2.6, TOP = 5.9;
const PAL = [['#ff6b35', '#fff2d8', '#0b6e6e'], ['#0f8b8d', '#fff2d8', '#ffb02e'], ['#e63946', '#ffd166', '#26306b'], ['#5b3fa0', '#ff9ecf', '#fff2d8'], ['#2f9e44', '#f4f1de', '#ff6b35'], ['#1d5fd1', '#ffffff', '#ff4d6d']];
const cache = new Map(); let cloth, rope;
const foil = (u) => (1.48 * Math.sqrt(u) - 0.63 * u - 1.758 * u * u + 1.4215 * u ** 3 - 0.5075 * u ** 4) * 0.2 * CHORD;
const at = (s, u, side) => { const a = lerp(-SPAN, SPAN, s), f = (s * CELLS) % 1, puff = Math.sin(Math.PI * f), off = side > 0 ? foil(u) * (0.7 + 0.42 * puff) + 0.02 : -foil(u) * (0.22 + 0.2 * puff), r = RAD + off, e = Math.abs(2 * s - 1); return [Math.sin(a) * r, TOP - RAD + Math.cos(a) * r, (0.34 - u) * CHORD * (1 - 0.2 * e ** 4)]; };
function build(n) {
  let q = cache.get(n); if (q) return q; const pos = [], col = [], idx = [], C = PAL[n].map((h) => new THREE.Color(h)), W = CELLS * SUB, L = [];
  for (const side of [1, -1]) for (let c = 0; c < CELLS; c++) { const k = c === (CELLS - 1) / 2 || c === 0 || c === CELLS - 1 ? C[2] : C[c % 2]; const b = pos.length / 3; for (let i = 0; i <= SUB; i++) for (let j = 0; j <= CH; j++) { const u = (j / CH) ** 1.6, s = (c + Math.min(0.9999, i / SUB)) / CELLS; pos.push(...at(s, u, side)); const d = side > 0 ? 1 : 0.55; col.push(k.r * d, k.g * d, k.b * d); } for (let i = 0; i < SUB; i++) for (let j = 0; j < CH; j++) { const v = b + i * (CH + 1) + j, w = v + CH + 1; if (side > 0) idx.push(v, v + 1, w, w, v + 1, w + 1); else idx.push(v, w, v + 1, w, w + 1, v + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  for (let i = 0; i <= W; i += SUB) for (const u of [0.1, 0.42, 0.8]) { const s = Math.min(0.99999, i / W), p = at(s, u, -1), x = s < 0.5 ? -0.2 : 0.2; L.push(...p, x, 0, u < 0.3 ? 0.06 : -0.06); }
  const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); cache.set(n, (q = { g, l })); return q;
}
export class Canopy {
  constructor(scene, uid) {
    let h = 0; for (const c of String(uid)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const q = build(h % PAL.length); cloth ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }); rope ||= new THREE.LineBasicMaterial({ color: '#e9e2d0', transparent: true, opacity: 0.55 });
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; const m = new THREE.Mesh(q.g, cloth); m.castShadow = true; m.receiveShadow = true; this.root.add(m, new THREE.LineSegments(q.l, rope)); this.scene = scene; scene.add(this.root); this.k = 0; this.off = 0; this.bank = 0; this.yaw = null; this.t = Math.random() * 9;
  }
  /** Follows the jumper; returns false once it has folded up on the ground. */
  step(dt, a, on) {
    const R = this.root; this.t += dt; if (on && !this.off) {
      this.k = Math.min(1, this.k + dt / 0.75); const k = this.k, o = 1 - (1 - k) ** 3 * Math.cos(k * 7), rate = this.yaw === null ? 0 : angleDiff(this.yaw, a.yaw) / Math.max(dt, 1e-3); this.yaw = a.yaw; this.bank = damp(this.bank, clamp(-rate * 0.42, -0.5, 0.5), 4, dt); const v = Math.hypot(a.v.x, a.v.z);
      R.position.set(a.p.x, a.p.y + 1.62, a.p.z); R.rotation.set(clamp(v * 0.012 - 0.1, -0.1, 0.12) + Math.sin(this.t * 0.9) * 0.025, a.yaw, this.bank + Math.sin(this.t * 1.3) * 0.03); R.scale.set(lerp(0.12, 1, o), lerp(0.7, 1, smooth(0, 0.5, k)), lerp(0.45, 1, o)); return true;
    }
    this.off += dt; const f = smooth(0, 1.15, this.off); R.rotation.x = -f * 1.45; R.scale.set(1 - f * 0.45, 1 - f * 0.4, 1 - f * 0.75); return this.off < 1.5;
  }
  dispose() { this.scene.remove(this.root); }
}
