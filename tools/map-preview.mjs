// Renders a top-down PNG of the generated island. Usage: node tools/map-preview.mjs out.png [size] [cx cz span]
import zlib from 'node:zlib';
import fs from 'node:fs';
import { buildRoadsNow, edges, nodes, roadStats, features, circuit } from '../public/js/world/roads.js';
import { terrainHeight, biome, waterLevel, districtAt, toLocal } from '../public/js/world/terrain.js';
import { WORLD } from '../public/js/world/layout.js';

const [, , out = 'map.png', size = '1024', cx = '0', cz = '0', span = String(WORLD)] = process.argv;
const N = +size, sp = +span, X0 = +cx - sp / 2, Z0 = +cz - sp / 2;
let t = Date.now(); buildRoadsNow(); console.log('roads', Date.now() - t, 'ms', roadStats());
const buf = new Uint8Array(N * N * 3), H = new Float32Array((N + 1) * (N + 1));
t = Date.now();
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = terrainHeight(X0 + (i / N) * sp, Z0 + (j / N) * sp);
console.log('heights', ((Date.now() - t) / ((N + 1) ** 2) * 1000).toFixed(2), 'us each');
const col = [0, 0, 0], wt = [0, 0, 0, 0], l = [0, 0], st = sp / N;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = X0 + (i / N) * sp, z = Z0 + (j / N) * sp, o = j * (N + 1) + i, h = H[o];
  const gx = (H[o + 1] - h) / st, gz = (H[o + N + 1] - h) / st, sl = Math.hypot(gx, gz);
  let r, g, b; const wl = waterLevel(x, z);
  if (h < wl) { const d = Math.min(1, (wl - h) / 26); r = 0.12 + 0.2 * (1 - d); g = 0.42 + 0.3 * (1 - d); b = 0.55 + 0.18 * (1 - d); }
  else { biome(x, z, h, sl, col, wt);[r, g, b] = col; const s = 1 - (gx * 0.6 + gz * 0.6) * 0.9; const k = Math.max(0.35, Math.min(1.45, s)); r *= k; g *= k; b *= k; }
  const D = districtAt(x, z);
  if (D && h > 0) { r = 0.62; g = 0.6; b = 0.57; if (D.us) { toLocal(D, x, z, l); for (const q of D.special) if (l[0] > D.us[q.i0] && l[0] < D.us[q.i1] && l[1] > D.vs[q.j0] && l[1] < D.vs[q.j1]) { r = 0.4; g = 0.62; b = 0.36; } } }
  const k = (j * N + i) * 3; buf[k] = Math.min(255, r * 255); buf[k + 1] = Math.min(255, g * 255); buf[k + 2] = Math.min(255, b * 255);
}
const dot = (x, z, w, c) => { const px = (x - X0) / st, pz = (z - Z0) / st, r = Math.max(0.6, w / st / 2); for (let j = Math.floor(pz - r); j <= pz + r; j++) for (let i = Math.floor(px - r); i <= px + r; i++) if (i >= 0 && j >= 0 && i < N && j < N) { const k = (j * N + i) * 3; buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]; } };
const C = { street: [250, 250, 250], avenue: [255, 226, 140], highway: [235, 96, 50], road: [252, 244, 222], dirt: [176, 122, 70] };
for (const e of edges) for (let i = 0; i < e.n - 1; i++) { const o = i * 3, p = e.pts, L = Math.hypot(p[o + 3] - p[o], p[o + 5] - p[o + 2]), n = Math.ceil(L / st) + 1; for (let k = 0; k <= n; k++) { const u = k / n; dot(p[o] + (p[o + 3] - p[o]) * u, p[o + 2] + (p[o + 5] - p[o + 2]) * u, e.w, e.bridge && e.bridge[i] ? [40, 40, 60] : C[e.type]); } }
for (let i = 0; i < circuit.pts.length - 1; i++) for (let k = 0; k < 12; k++) dot(circuit.pts[i][0] + (circuit.pts[i + 1][0] - circuit.pts[i][0]) * k / 12, circuit.pts[i][1] + (circuit.pts[i + 1][1] - circuit.pts[i][1]) * k / 12, 15, [30, 30, 30]);
for (const f of features) dot(f.x, f.z, 26, f.landmark ? [255, 0, 160] : [80, 40, 160]);
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const h = Buffer.alloc(8); h.writeUInt32BE(d.length); h.write(ty, 4); const cb = Buffer.concat([h.subarray(4), d]); const e = Buffer.alloc(4); e.writeUInt32BE(crc(cb)); return Buffer.concat([h, d, e]); };
const raw = Buffer.alloc(N * (N * 3 + 1)); for (let j = 0; j < N; j++) Buffer.from(buf.buffer, j * N * 3, N * 3).copy(raw, j * (N * 3 + 1) + 1);
const ih = Buffer.alloc(13); ih.writeUInt32BE(N, 0); ih.writeUInt32BE(N, 4); ih[8] = 8; ih[9] = 2;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
