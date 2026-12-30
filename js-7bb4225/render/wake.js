// Foam left on the water: a small scrolling map around the camera that boats, swimmers and splashes paint into.
import * as THREE from 'three';
import { clamp } from '../core/util.js';

const N = 192, CELL = 0.75, SIZE = N * CELL, mod = (i) => ((i % N) + N) % N;
export const WAKE = { value: null }, WAKE_C = { value: new THREE.Vector2() }, WAKE_SIZE = SIZE;
export class Wake {
  constructor() { this.d = new Uint8Array(N * N); this.e = new Uint8Array(N * N); const t = (this.tex = new THREE.DataTexture(this.d, N, N, THREE.RedFormat)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; WAKE.value = t; this.i = this.j = 1e9; this.f = 0; this.b = 0; this.live = 0; }
  /** Paints a soft blob of foam. */
  stamp(x, z, r, a) {
    if (Math.abs(x - WAKE_C.value.x) > SIZE * 0.5 - r - 1 || Math.abs(z - WAKE_C.value.y) > SIZE * 0.5 - r - 1) return; const u = x / CELL - 0.5, v = z / CELL - 0.5, q = r / CELL, d = this.d, A = clamp(a, 0, 1) * 255;
    for (let j = Math.ceil(v - q); j <= v + q; j++) for (let i = Math.ceil(u - q); i <= u + q; i++) { const s = 1 - Math.hypot(i - u, j - v) / q; if (s <= 0) continue; const k = mod(j) * N + mod(i), w = Math.min(255, A * Math.min(1, s * 1.9)); if (w > d[k]) d[k] = w; } this.live = 9;
  }
  line(x0, z0, x1, z1, r, a) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.min(40, Math.ceil(l / (CELL * 0.8))) || 1; for (let i = 0; i < n; i++) this.stamp(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r, a); }
  update(dt, x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), d = this.d; WAKE_C.value.set(x, z); if (this.live <= 0) { this.i = i; this.j = j; return; } this.live -= dt;
    const h = N / 2; if (Math.abs(i - this.i) >= N || Math.abs(j - this.j) >= N) d.fill(0); else { for (let c = Math.min(i, this.i); c < Math.max(i, this.i); c++) { const q = mod(c + h); for (let r = 0; r < N; r++) d[r * N + q] = 0; } for (let c = Math.min(j, this.j); c < Math.max(j, this.j); c++) d.fill(0, mod(c + h) * N, mod(c + h) * N + N); } this.i = i; this.j = j;
    this.f += dt * 34; const n = Math.floor(this.f); if (n > 0) { this.f -= n; for (let k = 0; k < d.length; k++) if (d[k]) d[k] = d[k] > n ? d[k] - n : 0; }
    this.b += dt; if (this.b > 0.12) { this.b = 0; const e = this.e; e.set(d); for (let r = 0; r < N; r++) { const R = r * N, U = mod(r - 1) * N, D = mod(r + 1) * N; for (let c = 0; c < N; c++) { const L = c ? c - 1 : N - 1, Q = c < N - 1 ? c + 1 : 0, s = e[R + L] + e[R + Q] + e[U + c] + e[D + c]; if (s) d[R + c] = (e[R + c] * 5 + s * 0.75) >> 3; } } }
    this.tex.needsUpdate = true;
  }
}
