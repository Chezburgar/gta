// Streams the island around the camera: detailed tiles nearby, a coarse
// skyline and ground beyond, and pooled instances for every repeated prop.
import * as THREE from 'three';
import { RNG, clamp } from '../core/util.js';
import { HALF, WORLD, CHUNK, NC, DISTRICTS, LAKES } from './layout.js';
import { terrainHeight, waterLevel } from './terrain.js';
import { features, edges } from './roads.js';
import { buildPois } from './pois.js';
import { Frame } from './builders.js';
import { FID } from '../render/textures.js';
import { G, M, buildWaterMaterial } from '../render/materials.js';
import { indexTiles, tileDefs, maskCell, MASKN, buildTile, far, SEAMS } from './tilegen.js';
import { buildProps, PROPS } from './props.js';
import { runBlock } from './city.js';
import { buildFeature, buildPier } from './roadside.js';
import { digEstates } from './estates.js';
import { digHouse } from './jackpot.js';
import { Heaven } from './heaven.js';
import { Platform } from './platform.js';
import { addTile, removeTile } from './collide.js';
import { lin } from './buildings.js';

const rectDist = (d, x, z) => { const dx = Math.max(d.x0 - x, 0, x - d.x1), dz = Math.max(d.z0 - z, 0, z - d.z1); return Math.sqrt(dx * dx + dz * dz); };

class Pool {
  constructor(geo, mat, shadow) { this.geo = geo; this.mat = mat; this.shadow = shadow; this.cap = 0; this.n = 0; this.mesh = null; }
  ensure(n, scene) {
    if (n <= this.cap) return; const cap = Math.max(64, Math.ceil(n * 1.5)), old = this.mesh, m = new THREE.InstancedMesh(this.geo, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); scene.remove(old); old.dispose(); } m.frustumCulled = false; m.castShadow = this.shadow; m.receiveShadow = this.mat !== M.pool && this.mat !== M.glow; m.matrixAutoUpdate = false; if (this.mat === M.pool) m.renderOrder = 2; if (this.mat === M.glass) m.renderOrder = 7; scene.add(m); this.mesh = m; this.cap = cap;
  }
  begin() { this.n = 0; }
  block(p, scene) { this.ensure(this.n + p.n, scene); this.mesh.instanceMatrix.array.set(p.m, this.n * 16); this.mesh.instanceColor.array.set(p.c, this.n * 3); this.n += p.n; }
  one(p, i, scene) { this.ensure(this.n + 1, scene); this.mesh.instanceMatrix.array.set(p.m.subarray(i * 16, i * 16 + 16), this.n * 16); this.mesh.instanceColor.array.set(p.c.subarray(i * 3, i * 3 + 3), this.n * 3); this.n++; }
  end() { const m = this.mesh; if (!m) return; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}

export class World {
  constructor(scene, q) {
    this.scene = scene; this.live = new Map(); this.queue = []; this.job = null; this.jobDef = null; this.ready = []; this.dirty = true; this.last = { x: 1e9, z: 0, yaw: 0, t: 0 }; this.pools = new Map(); this.onTile = null; this.offTile = null; this.fx = new THREE.Group(); scene.add(this.fx); this.nearCenter = null;
    this.mask = new THREE.DataTexture(new Uint8Array(MASKN * MASKN), MASKN, MASKN, THREE.RedFormat); this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter; this.mask.unpackAlignment = 1; this.mask.needsUpdate = true; G.uMask.value = this.mask; this.setQuality(q);
  }
  setQuality(q) { this.q = q; this.radius = [360, 520, 700, 900][q]; this.clutter = [90, 130, 190, 240][q]; this.lod = [40, 60, 85, 120][q]; this.dirty = true; }

  /** Loading steps; yields a label now and then. */
  *load() {
    buildPois(); indexTiles(); buildProps(); yield 'planting trees'; yield* this.farGround(); yield* this.farCity(); this.farSea(); digEstates(); digHouse(); yield 'filling the sea'; this.heaven = new Heaven(this.scene, this.q < 1); this.rig = new Platform(this.scene); yield 'hanging a castle in the sky';
    this.signal = new Pool(new THREE.CircleGeometry(0.14, 12), M.signal, false); this.blade = turbineGeo(); this.wheel = wheelGeo(); this.beam = beamMat();
  }
  *farGround() {
    const st = this.q > 0 ? 32 : 64, N = WORLD / st, T = 8, per = N / T; const H = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) { for (let i = 0; i <= N; i++) { const x = -HALF + i * st, z = -HALF + j * st, h = terrainHeight(x, z), wl = waterLevel(x, z); H[j * (N + 1) + i] = h < wl ? wl + (h - wl) * 2.4 - 1.5 : h; } if (j % 24 === 23) yield 'shaping mountains'; }
    const at = (i, j) => H[clamp(j, 0, N) * (N + 1) + clamp(i, 0, N)], idx = []; far.h = (x, z) => { const fx = clamp((x + HALF) / st, 0, N), fz = clamp((z + HALF) / st, 0, N), i = Math.min(N - 1, fx | 0), j = Math.min(N - 1, fz | 0), u = fx - i, v = fz - j; return u + v < 1 ? at(i, j) * (1 - u - v) + at(i + 1, j) * u + at(i, j + 1) * v : at(i + 1, j + 1) * (u + v - 1) + at(i, j + 1) * (1 - u) + at(i + 1, j) * (1 - v); }; for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) { const o = j * (per + 1) + i; idx.push(o, o + per + 1, o + 1, o + 1, o + per + 1, o + per + 2); } const index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
      const V = (per + 1) ** 2, pos = new Float32Array(V * 3), nor = new Int8Array(V * 4); let k = 0; for (let j = 0; j <= per; j++) for (let i = 0; i <= per; i++, k++) { const I = a * per + i, J = b * per + j, nx = at(I - 1, J) - at(I + 1, J), nz = at(I, J - 1) - at(I, J + 1), l = Math.hypot(nx, 2 * st, nz); pos[k * 3] = -HALF + I * st; pos[k * 3 + 1] = at(I, J); pos[k * 3 + 2] = -HALF + J * st; nor[k * 4] = nx / l * 127; nor[k * 4 + 1] = 2 * st / l * 127; nor[k * 4 + 2] = nz / l * 127; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(index); g.computeBoundingSphere(); const m = new THREE.Mesh(g, M.terrainFar); m.matrixAutoUpdate = false; this.scene.add(m);
    }
    yield 'shaping mountains';
  }
  *farCity() {
    const nop = () => {}, buf = { quad: nop, tri: nop, wall: nop, walls: nop, flat: nop, slope: nop, gable: nop, gend: nop, hip: nop, box: nop, cyl: nop, beam: nop, quadP: nop, put: nop, rect: nop, strip: nop, kerb: nop, disc: nop, vert: () => 0, ix: { push: nop }, lit: nop, tex: nop, texq: nop, lamp: nop, lamp2: nop }; let out = [], cell = 0;
    const C = { t: { fx: [] }, fb: buf, pb: buf, gb: buf, sb: buf, gr: buf, rm: buf, gl: buf, room: () => ({}), pane: nop, lid: nop, box: () => ({}), slab: () => ({}), wedge: nop, ramp: () => ({}), circ: nop, view: nop, inst: nop, lamp: nop, spot: nop, surf: nop, tree: (a, b, c, d, e, r) => { r.next(); r.next(); r.next(); r.next(); r.next(); }, far: (F, cx, cz, a, b, y0, y1, name, tint, seed) => { const q = (v) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255); out.push(F.X(cx, cz), F.y + y0, F.Z(cx, cz), F.c, a, y1 - y0, b, F.s, FID[name] ?? 0, seed, q(tint[0]) * 65536 + q(tint[1]) * 256 + q(tint[2]), cell); } };
    const base = new THREE.BoxGeometry(1, 1, 1), flush = () => {
      if (!out.length) return; const n = out.length / 12, g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.normal = base.attributes.normal; g.attributes.uv = base.attributes.uv; const A = new THREE.InstancedInterleavedBuffer(new Float32Array(out), 12); for (const [k, o] of [['iA', 0], ['iB', 4], ['iC', 8]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(A, 4, o)); g.instanceCount = n;
      const b = new THREE.Box3(); for (let i = 0; i < out.length; i += 12) { b.expandByPoint(V.set(out[i] - 30, out[i + 1], out[i + 2] - 30)); b.expandByPoint(V.set(out[i] + 30, out[i + 1] + out[i + 5], out[i + 2] + 30)); } g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, M.farBuild); m.matrixAutoUpdate = false; this.scene.add(m); this.farCount = (this.farCount || 0) + n; out = [];
    };
    const byD = new Map(); for (const t of tileDefs) for (const j of t.jobs) { const k = j.d.id; if (!byD.has(k)) byD.set(k, []); byD.get(k).push([t, j]); }
    for (const [, l] of byD) { let i = 0; for (const [t, j] of l) { cell = maskCell(t); runBlock(C, j); if (++i % 40 === 0) { if (l.length > 400) flush(); yield 'raising towers'; } } flush(); yield 'raising towers'; }
    for (const t of tileDefs) { cell = maskCell(t); for (const f of t.feats) buildFeature(C, f); if (t.pier) buildPier(C); } flush();
    // the long bridges between the islands, seen from afar: a deck and its pillars
    for (const e of edges) { if (!e.rural || e.len < 1500 || !e.bridge[e.n >> 1]) continue; const p = e.pts, put = (x, y0, y1, z, dx, dz, a, b, v) => { cell = maskCell(tileDefs[clamp(Math.floor((z + HALF) / CHUNK), 0, NC - 1) * NC + clamp(Math.floor((x + HALF) / CHUNK), 0, NC - 1)]); const q = Math.round(Math.sqrt(v) * 255); out.push(x, y0, z, dx, a, y1 - y0, b, dz, FID.panel, 0, q * 65793, cell); };
      for (let i = 0; i < e.n - 1; i++) { if (!e.bridge[i] && !e.bridge[i + 1]) continue; const k = i * 3, dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], l = Math.hypot(dx, dz), y = (p[k + 1] + p[k + 4]) / 2; put(p[k] + dx / 2, y - 1.6, y - 0.12, p[k + 2] + dz / 2, dx / l, dz / l, l / 2 + 0.1, e.w / 2 + 0.3, 0.3); const g = terrainHeight(p[k], p[k + 2]); if (i % 3 === 1 && p[k + 1] - g > 4.5) for (const s of [-1, 1]) { const o = s * e.w * 0.275; put(p[k] - dz / l * o, Math.max(g, -24) - 2, p[k + 1] - 1.6, p[k + 2] + dx / l * o, dx / l, dz / l, 0.8, 0.8, 0.45); } } flush(); }
    yield 'raising towers';
  }
  farSea() {
    this.seaNear = buildWaterMaterial(false); this.seaFar = buildWaterMaterial(true); const g = new THREE.BufferGeometry(), P = [0, 0, 0], I = [], N = 48, D = [40, 100, 220, 450, 900, 1800, 3600, 7200, 14000, 27000]; D.forEach((r, k) => { for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = 1 + k * N, n = (i + 1) % N; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (k) I.push(c + i - N, c + n - N, c + i, c + i, c + n - N, c + n); else I.push(0, c + n, c + i); } }); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = (this.ocean = new THREE.Mesh(g, this.seaFar)); m.frustumCulled = false; m.matrixAutoUpdate = false; this.scene.add(m); // rings around the camera: one huge sheet loses precision up close
    for (const l of LAKES) { const c = new THREE.CircleGeometry(l.r * 1.22, 40); c.rotateX(-Math.PI / 2); c.translate(l.x, l.level, l.z); const k = new THREE.Mesh(c, this.seaFar); k.matrixAutoUpdate = false; this.scene.add(k); }
  }

  // ---------------------------------------------------------------- streaming
  plan(x, z) {
    const R = this.radius, want = []; const i0 = clamp(Math.floor((x - R + HALF) / CHUNK), 0, NC - 1), i1 = clamp(Math.floor((x + R + HALF) / CHUNK), 0, NC - 1), j0 = clamp(Math.floor((z - R + HALF) / CHUNK), 0, NC - 1), j1 = clamp(Math.floor((z + R + HALF) / CHUNK), 0, NC - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = tileDefs[j * NC + i], q = rectDist(d, x, z); if (q < R) want.push([q, d]); }
    for (let k = NC * NC; k < tileDefs.length; k++) { const d = tileDefs[k], q = rectDist(d, x, z); if (d.veil ? this.veil?.near(x, z) : q < R) want.push([q + 20, d]); }
    want.sort((a, b) => a[0] - b[0]); const set = new Set(want.map((w) => w[1])); this.queue = want.map((w) => w[1]).filter((d) => !this.live.has(d) && d !== this.jobDef && d !== this.veiled?.def && !this.ready.some((t) => t.def === d));
    for (const [d, t] of this.live) if (!set.has(d) && !d.veil && rectDist(d, x, z) > R + 90) this.drop(d, t);
    if (this.veiled && !set.has(this.veiled.def)) { const t = this.veiled; this.veiled = null; if (t.live) this.drop(t.def, t); else t.dispose(); }
    if (this.jobDef && !set.has(this.jobDef)) { this.job = this.jobDef = null; }
  }
  drop(d, t) { this.live.delete(d); this.offTile?.(t); t.dispose(); for (const o of t.objs || []) { this.fx.remove(o); } removeTile(t); this.setMask(d, 0); this.seams(d); this.dirty = true; }
  /** Opens the strips towards the distant ground on every side of the loaded area, and shuts them between loaded tiles. */
  seams(d) {
    if (d.lot) return; const at = (i, j) => (i < 0 || j < 0 || i >= NC || j >= NC ? null : tileDefs[j * NC + i]);
    for (const [a, b] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]) { const n = at(d.i + a, d.j + b), t = n && this.live.get(n); if (!t?.seam) continue; const m = [[0, -1], [1, 0], [0, 1], [-1, 0]].reduce((s, [p, q], k) => s | (this.live.has(at(n.i + p, n.j + q)) ? 0 : 1 << k), 0); t.seam.visible = m > 0; if (m) t.seam.geometry.setIndex(SEAMS[m]); }
  }
  setMask(d, v) { this.mask.image.data[maskCell(d)] = v; this.mask.needsUpdate = true; }
  show(t) {
    const add = (geo, mat, o = {}) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; if (o.order) m.renderOrder = o.order; this.scene.add(m); t.meshes.push(m); return m; };
    const g = t.geo; add(g.terrain, M.terrain, { cast: t.maxH - t.minH > 25 }); if (g.seam) { t.seam = add(g.seam, M.terrain); t.seam.visible = false; } add(g.ground, M.ground, { order: 1 }); add(g.facade, M.facade, { cast: true }); add(g.prop, M.solid, { cast: true }); add(g.sign, M.sign); add(g.glow, M.glow, { recv: false }); add(g.water, this.seaNear, { recv: false, order: 5 }); add(g.room, M.room, { cast: true }); add(g.glass, M.glass, { recv: false, order: 7 }); add(g.cave, M.cave); add(g.lava, M.lava, { recv: false }); t.geo = null;
    t.objs = []; for (const f of t.fx) { let o = null; if (f.k === 'rotor') { o = new THREE.Mesh(this.blade, M.prop); o.position.set(f.x, f.y, f.z); o.rotation.y = f.yaw; o.castShadow = true; o.userData.spin = [2, 0.9 + (f.x % 1) * 0.3]; } else if (f.k === 'wheel') { o = new THREE.Group(); const w = new THREE.Mesh(this.wheel[0], M.prop), n = new THREE.Mesh(this.wheel[1], M.glow); w.castShadow = true; o.add(w, n); const cab = []; for (let k = 0; k < 16; k++) { const c = new THREE.Mesh(this.wheel[2][k % 4], M.prop); c.userData.a = k / 16 * 6.2832; o.add(c); cab.push(c); } o.userData.wheel = { w, n, cab, r: f.r }; o.position.set(f.x + (f.ox || 0), f.y, f.z); o.scale.setScalar(f.sc || 1); o.rotation.y = f.yaw || 0; } else if (f.k === 'beam') { o = new THREE.Mesh(BEAM, this.beam); o.position.set(f.x, f.y, f.z); o.userData.spin = [1, 0.5]; o.renderOrder = 6; } if (o) { this.fx.add(o); t.objs.push(o); } }
    if (t.def.veil) { this.veiled = t; for (const m of t.meshes) m.visible = false; } else this.join(t);
  }
  /** From now on it is part of the world. */
  join(t) { this.live.set(t.def, t); t.live = true; addTile(t); this.setMask(t.def, 255); this.seams(t.def); this.dirty = true; if (t.def.veil) for (const m of t.meshes) m.visible = true; this.onTile?.(t); }
  /** Out of sight and out of reach again, but still built. */
  rest(t) { if (!t.live) return; this.live.delete(t.def); t.live = false; this.offTile?.(t); removeTile(t); this.setMask(t.def, 0); for (const m of t.meshes) m.visible = false; this.dirty = true; }
  /** Is this one still on its way? Then so is everything that stands around in it. */
  sleeps(t) { return !!t.def.veil && !this.veil?.ripe; }
  /** Works on tile generation for up to `budget` ms. Returns tiles still missing. */
  stream(x, z, budget) {
    if (!this.planAt || Math.hypot(x - this.planAt[0], z - this.planAt[1]) > 24) { this.planAt = [x, z]; this.plan(x, z); }
    const end = performance.now() + budget; if (this.ready.length) this.show(this.ready.shift());
    while (performance.now() < end) {
      if (!this.job) { const d = this.queue.shift(); if (!d) break; this.jobDef = d; this.job = buildTile(d); }
      const r = this.job.next(); if (r.done) { this.ready.push(r.value); this.job = this.jobDef = null; if (budget > 30) this.show(this.ready.shift()); else break; }
    }
    return this.queue.length + (this.job ? 1 : 0) + this.ready.length;
  }

  // ---------------------------------------------------------------- props
  pool(type, lo) { const k = lo ? type + '~' : type; let p = this.pools.get(k); if (!p) { const d = PROPS[type]; this.pools.set(k, (p = new Pool(lo ? d.lo : d.hi, M[d.mat], d.shadow))); } return p; }
  gather(x, z, yaw, half) {
    for (const p of this.pools.values()) p.begin(); this.signal.begin(); const sc = this.scene, fx = Math.sin(yaw), fz = Math.cos(yaw), cs = Math.cos(Math.min(3.1, half)), night = G.uNight.value > 0.02; const sig = [];
    for (const t of this.live.values()) {
      const d = t.def, q = rectDist(d, x, z); if (!t.props.size || this.sleeps(t)) continue; const cx = (d.x0 + d.x1) / 2 - x, cz = (d.z0 + d.z1) / 2 - z, L = Math.hypot(cx, cz), rad = Math.hypot(d.x1 - d.x0, d.z1 - d.z0) / 2;
      if (q > 60) { const back = L > rad ? Math.asin(rad / L) : 3.2, ang = Math.acos(clamp((cx * fx + cz * fz) / (L || 1), -1, 1)); if (ang - back > half) continue; } void cs;
      for (const [type, p] of t.props) {
        const def = PROPS[type]; if (!def || (def.near && q > this.clutter) || (def.mat === 'pool' && (!night || q > 420))) continue;
        if (!def.lo) { if (def.near && d.lot) { this.split(p, type, x, z, this.clutter); continue; } this.pool(type).block(p, sc); continue; }
        if (q > this.lod) { this.pool(type, true).block(p, sc); continue; } const a = this.pool(type), b = this.pool(type, true), R2 = this.lod * this.lod, m = p.m; for (let i = 0; i < p.n; i++) { const dx = m[i * 16 + 12] - x, dz = m[i * 16 + 14] - z; (dx * dx + dz * dz < R2 ? a : b).one(p, i, sc); }
      }
      if (t.signals.length && q < 330) sig.push(t);
    }
    for (const p of this.pools.values()) p.end();
    // traffic light lenses
    let n = 0; for (const t of sig) n += t.signals.length / 9 * 2; const S = this.signal; if (n) { S.ensure(n, sc); let k = 0; if (!S.iS || S.iS.array.length < S.cap * 2) { S.iS = new THREE.InstancedBufferAttribute(new Float32Array(S.cap * 2), 2); S.iS.setUsage(THREE.DynamicDrawUsage); S.geo.setAttribute('iS', S.iS); } const A = S.mesh.instanceMatrix.array, I = S.iS.array; for (const t of sig) { const s = t.signals; for (let i = 0; i < s.length; i += 9) for (let h = 0; h < 2; h++) { const c = Math.cos(s[i + 3]), q = Math.sin(s[i + 3]), o = k * 16, X = h ? 6 : 0; A.set([c, 0, q, 0, 0, 1, 0, 0, -q, 0, c, 0, s[i + X], s[i + X + 1], s[i + X + 2], 1], o); I[k * 2] = s[i + 4]; I[k * 2 + 1] = s[i + 5]; k++; } } S.n = k; S.iS.needsUpdate = true; } else S.n = 0; S.end();
  }
  split(p, type, x, z, R) { const a = this.pool(type), m = p.m; for (let i = 0; i < p.n; i++) { const dx = m[i * 16 + 12] - x, dz = m[i * 16 + 14] - z; if (dx * dx + dz * dz < R * R) a.one(p, i, this.scene); } }
  /** Knocks out one prop. Returns its transform so the caller can throw debris. */
  /** Puts something broken or taken back in its place. */
  mend(c, o) { const p = c.prop.t.props?.get(c.prop.type); c.dead = false; if (p) { p.m.set(o.m, c.prop.n * 16); this.dirty = true; } }
  breakProp(c) { const r = c.prop; if (!r || c.dead) return null; c.dead = true; const p = r.t.props.get(r.type), m = p.m.slice(r.n * 16, r.n * 16 + 16), col = p.c.slice(r.n * 3, r.n * 3 + 3); p.m.fill(0, r.n * 16, r.n * 16 + 16); for (const [ty, n] of r.also || []) r.t.props.get(ty).m.fill(0, n * 16, n * 16 + 16); this.dirty = true; return { type: r.type, m, col }; }

  update(cam, yaw, fov, dt, time) {
    const l = this.last, x = cam.x, z = cam.z; l.t += dt; const turned = Math.abs(Math.atan2(Math.sin(yaw - l.yaw), Math.cos(yaw - l.yaw)));
    if (this.dirty || turned > 0.16 || Math.hypot(x - l.x, z - l.z) > 7 || l.t > 2) { this.dirty = false; l.x = x; l.z = z; l.yaw = yaw; l.t = 0; this.gather(x, z, yaw, fov / 2 + 0.3); }
    for (const o of this.fx.children) { const u = o.userData; if (u.spin) { if (u.spin[0] === 2) o.rotation.z = time * u.spin[1]; else o.rotation.y = time * u.spin[1]; } else if (u.wheel) { const w = u.wheel, a = time * 0.09; w.w.rotation.z = w.n.rotation.z = a; for (const c of w.cab) { const q = c.userData.a + a; c.position.set(Math.cos(q) * w.r, Math.sin(q) * w.r - 1.2, 0); } } }
    this.heaven?.tick(cam); this.rig?.tick(cam); const oc = this.ocean; oc.position.set(Math.round(cam.x / 32) * 32, 0, Math.round(cam.z / 32) * 32); oc.updateMatrix(); oc.matrixWorld.copy(oc.matrix); this.beam.uniforms.k.value = G.uNight.value; const f = this.scene.fog; for (const m of [this.seaNear, this.seaFar]) { m.uniforms.fogColor.value.copy(f.color); m.uniforms.fogDensity.value = f.density; }
  }
}
const V = new THREE.Vector3(), O = new Frame(0, 0, 0, 0);
import { SolidBuf } from './builders.js';
function turbineGeo() { const b = new SolidBuf(), w = [0.86, 0.87, 0.86]; for (let k = 0; k < 3; k++) { const a = k * 2.0944, s = Math.sin(a), c = Math.cos(a); for (let i = 0; i < 6; i++) { const r0 = 1 + i * 3.8, r1 = r0 + 3.8, w0 = 1.25 - i * 0.18, w1 = w0 - 0.18, P = (r, q, z) => [c * r - s * q, s * r + c * q, z]; b.quadP([...P(r0, -w0 * 0.35, 0.1), ...P(r1, -w1 * 0.35, 0.1), ...P(r1, w1 * 0.65, 0.3), ...P(r0, w0 * 0.65, 0.3)], w); b.quadP([...P(r0, w0 * 0.65, 0.3), ...P(r1, w1 * 0.65, 0.3), ...P(r1, -w1 * 0.35, 0.1), ...P(r0, -w0 * 0.35, 0.1)], w); } } b.beam(O, 0, 0, -0.6, 0, 0, 1.2, 0.9, w); return b.geometry(); }
function wheelGeo() {
  const b = new SolidBuf(), n = new SolidBuf(), R = 23, w = lin('#f4f1ea'), P = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; const N = 32; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, c = (i + 1) / N * 6.2832; for (const z of [-1.5, 1.5]) { b.beam(O, ...P(a, R, z), ...P(c, R, z), 0.17, w); b.beam(O, ...P(a, R - 2.2, z), ...P(c, R - 2.2, z), 0.1, w); if (i % 2 === 0) b.beam(O, 0, 0, z * 0.6, ...P(a, R, z), 0.08, w); n.beam(O, ...P(a, R + 0.25, z), ...P(c, R + 0.25, z), 0.09, i % 4 < 2 ? lin('#ff2e63') : lin('#ffb52e')); if (i % 4 === 0) n.beam(O, ...P(a, 3, z * 0.7), ...P(a, R - 2.4, z), 0.06, lin('#26e0ff')); } if (i % 2 === 0) b.beam(O, ...P(a, R, -1.5), ...P(a, R, 1.5), 0.1, w); }
  const cab = ['#ff6b35', '#0d8a93', '#ffd23f', '#ff5d8f'].map((h) => { const c = new SolidBuf(), k = lin(h); c.box(O, 0, 0, 1.05, 1.05, -1.3, -0.35, k, true); c.box(O, 0, 0, 1.2, 1.2, 0.75, 0.95, k, true); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.box(O, x * 0.95, z * 0.95, 0.06, 0.06, -0.4, 0.8, w); return c.geometry(); }); return [b.geometry(), n.geometry(), cab];
}
const BEAM = (() => { const g = new THREE.BufferGeometry(), p = [], a = []; for (const s of [1, -1]) for (const [x, y] of [[1, 0], [0, 1]]) { const L = 260 * s, w = 14; p.push(0, 0, 0, L, -w * y, -w * x, L, w * y, w * x); a.push(1, 0, 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 1)); return g; })();
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'attribute float a; varying float v; void main(){ v = a; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying float v; uniform float k; void main(){ gl_FragColor = vec4( vec3( 1.0, 0.92, 0.7 ) * v * v * 0.5 * k, 1.0 ); }' });
export { rectDist, RNG, features };
