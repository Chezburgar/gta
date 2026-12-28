// Fireworks: every burst is one cloud of points that the graphics card moves by itself.
import * as THREE from 'three';

const N = 150, R = Math.random, COLS = [[1, 0.25, 0.3], [1, 0.75, 0.25], [0.3, 1, 0.55], [0.35, 0.65, 1], [0.95, 0.4, 1], [1, 0.95, 0.85]];
const VERT = 'attribute vec3 v; attribute float s; uniform float t, life, size, k; varying float a; varying float w; void main(){ float q = t / life; vec3 p = position + v * (1.0 - exp(-1.5 * t)) / 1.5 * k; p.y -= 2.6 * t * t; vec4 m = viewMatrix * (modelMatrix * vec4(p, 1.0)); a = (1.0 - q) * (1.0 - q * q) * (0.65 + 0.35 * sin(t * 31.0 + s * 40.0)); w = clamp(1.0 - t * 2.4, 0.0, 1.0); gl_PointSize = clamp(size * (0.7 + s * 0.6) / max(1.0, -m.z), 1.6, 34.0); gl_Position = projectionMatrix * m; }';
const FRAG = 'uniform vec3 col; varying float a; varying float w; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float e = clamp(1.0 - d, 0.0, 1.0); gl_FragColor = vec4(mix(col, vec3(1.0), w * 0.8 + e * e * 0.35) * (e * e * 2.2) * a, 1.0);\n#include <colorspace_fragment>\n }';

export class Fireworks {
  constructor(g) { this.g = g; this.pool = []; this.due = []; this.geo = Array.from({ length: 4 }, (_, k) => this.cloud(k)); g.on('pre', (dt) => this.tick(dt)); }
  /** Round, ring, willow or palm: only the way the points fly off differs. */
  cloud(k) { const p = new Float32Array(N * 3), v = new Float32Array(N * 3), s = new Float32Array(N); for (let i = 0; i < N; i++) { let x, y, z; if (k === 1) { const a = i / N * 6.283; x = Math.cos(a); z = Math.sin(a) * 0.86; y = Math.sin(a) * 0.5; } else { const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u); x = Math.cos(a) * q; y = u; z = Math.sin(a) * q; } const f = k === 2 ? 0.35 + R() * 0.75 : k === 3 ? (i % 5 ? 1 : 0.45) : 0.88 + R() * 0.2; v.set([x * f, y * f + (k === 2 ? 0.25 : 0), z * f], i * 3); s[i] = R(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('v', new THREE.BufferAttribute(v, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); return g; }
  burst(x, y, z, k = 1, col = COLS[Math.floor(R() * COLS.length)]) {
    let q = this.pool.find((o) => !o.visible); if (!q) { if (this.pool.length > 22) return; q = new THREE.Points(this.geo[0], new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, life: { value: 2.4 }, size: { value: 700 }, k: { value: 30 }, col: { value: new THREE.Vector3() } }, vertexShader: VERT, fragmentShader: FRAG })); q.frustumCulled = false; q.renderOrder = 8; this.g.scene.add(q); this.pool.push(q); }
    const U = q.material.uniforms; q.geometry = this.geo[Math.floor(R() * 4)]; q.position.set(0, 0, 0); q.visible = true; const P = q.geometry.attributes.position; void P; q.at = [x, y, z]; q.material.uniforms.t.value = 0; U.life.value = 2.2 + R() * 1.1; U.k.value = 34 * k; U.size.value = 620 * k; U.col.value.set(...col); q.position.set(x, y, z); q.updateMatrixWorld();
    const c = this.g.camPos, d = Math.hypot(c.x - x, c.y - y, c.z - z); this.g.audio?.play('boom', { p: { x, y, z }, vol: 0.5 * k, ref: 90, rate: 1.5 + R() * 0.5, delay: Math.min(3, d / 340) });
  }
  /** Many of them, one after the other, above a place. */
  show(x, y, z, n = 14, w = 45, k = 1, step = 0.42) { for (let i = 0; i < n; i++) this.due.push([this.g.time + i * step + R() * 0.3, x + (R() - 0.5) * 2 * w, y + (R() - 0.3) * w * 0.7, z + (R() - 0.5) * 2 * w, k * (0.75 + R() * 0.55)]); }
  tick(dt) { const t = this.g.time; if (this.due.length) { const L = this.due.filter((q) => q[0] <= t); if (L.length) { this.due = this.due.filter((q) => q[0] > t); for (const q of L) if (t - q[0] < 1.5) this.burst(q[1], q[2], q[3], q[4]); } } for (const q of this.pool) if (q.visible) { const U = q.material.uniforms; U.t.value += dt; if (U.t.value > U.life.value) q.visible = false; } }
}
