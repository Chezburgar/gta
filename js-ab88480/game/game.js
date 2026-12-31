// The running game: owns every vehicle and person, and one frame of time.
import * as THREE from 'three';
import { clamp, damp, hashStr, rand2, Bus } from '../core/util.js';
import { buildTextures, TEX } from '../render/textures.js';
import { buildMaterials, G } from '../render/materials.js';
import { buildLiveries } from '../entities/vehmat.js';
import { WheelPool } from '../entities/wheels.js';
import { buildRoads, edges, edgesInBox, edgePoint } from '../world/roads.js';
import { SPAWN } from '../world/layout.js';
import { districtAt } from '../world/terrain.js';
import { inDrive } from '../world/pois.js';
import { World } from '../world/world.js';
import { groundAt, near, tileLoaded, waterLevel } from '../world/collide.js';
import { VEH } from '../data/vehicles.js';
import { Sky, DAY } from '../render/sky.js';
import { Post } from '../render/post.js';
import { FX } from '../render/fx.js';
import { Input } from '../core/input.js';
import { Rig } from './camera.js';
import { Vehicle } from './vehicle.js';
import { Actor } from './actor.js';
import { Player } from './player.js';
import { pairVehicles, waterY } from './phys.js';
import { updateCombat, explode } from '../combat/combat.js';
import { RNG, pickSpot, streetPaint, AIRSPOT, SEASPOT } from './pick.js';
import { lookOf } from '../data/people.js';

const V3 = THREE.Vector3, A = new V3(), LIST = [];
const TIER = { draw: [190, 270, 360, 460], lod: [32, 46, 62, 85], adraw: [95, 135, 175, 220], alod: [13, 19, 27, 38], parked: [16, 30, 46, 60] };
export class Game extends Bus {
  constructor(el, prof, base = './') {
    super(); this.el = el; this.prof = prof; this.base = base; this.q = prof.set.q; this.time = 0; this.clockOff = 0; this.frame = 0; this.nid = 1; this.myId = prof.id; this.vehicles = new Map(); /* and those that are only scenery, for this player alone */ this.extras = new Set(); this.actors = new Map(); this.shots = []; this.fires = []; this.wet = 0; this.night = 0; this.rules = {}; this.running = false; this.paused = false; this.camPos = new V3(); this.camVel = new V3(); this.parked = new Map(); this.usedSpots = new Map(); this.systems = []; this.indoor = false; this.cine = false; this.studio = null; this.stats = { fps: 60, ms: 16, sim: 0 };
    const r = (this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: 'high-performance', stencil: false })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; if (this.q == null) this.q = this.guess(); this.scale = 1; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 16000); this.input = new Input(el); this.applySet();
    r.debug.onShaderError = (gl, p, vs, fs) => { const e = gl.getShaderInfoLog(vs) + '\n' + gl.getShaderInfoLog(fs) + '\n' + gl.getProgramInfoLog(p); const src = gl.getShaderSource(gl.getShaderInfoLog(vs) ? vs : fs).split('\n'), m = /ERROR: 0:(\d+)/.exec(e); console.error('SHADER ' + e + (m ? '\n' + src.slice(Math.max(0, m[1] - 3), +m[1] + 1).join('\n') : '')); };
  }
  /** First guess at a quality level from the graphics card's name. */
  guess() { let n = ''; try { const gl = this.r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); n = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch { /* unknown */ } const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches; if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 0; if (phone) return /apple|adreno.*(7[3-9]\d|8\d\d)|mali-g7[1-9]/i.test(n) ? 1 : 0; if (/intel/i.test(n) && !/arc|iris.*xe/i.test(n)) return 1; if (/(rtx|rx ?[67]\d{3}|m[1-9] (pro|max|ultra)|radeon pro)/i.test(n)) return 3; return 2; }
  applySet() { const s = this.prof.set; this.input.sens = s.sens; this.input.invert = s.invert; }
  setQuality(q) { this.q = q; this.prof.set.q = q; this.vehDraw = TIER.draw[q]; this.vehLod = TIER.lod[q]; this.actorDraw = TIER.adraw[q]; this.actorLod = TIER.alod[q]; if (!this.world) return; this.world.setQuality(q); this.world.planAt = null; this.sky.setShadows(q); this.post.setQuality(q); this.resize(true); }
  resize(force) { const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), max = [1, 1, 1.5, 2][this.q], pr = Math.min(devicePixelRatio || 1, max) * this.scale * [0.8, 1, 1, 1][this.q]; if (!force && w === this.W && h === this.H && pr === this.PR) return; this.W = w; this.H = h; this.PR = pr; this.r.setPixelRatio(1); const pw = Math.round(w * pr), ph = Math.round(h * pr); this.r.setSize(pw, ph, false); this.el.style.width = w + 'px'; this.el.style.height = h + 'px'; this.post?.size(pw, ph); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  /** Loading as a series of [fraction, label] steps. */
  async load(report) {
    const breathe = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }), run = async (gen, a, b, label, n) => { let i = 0, last = performance.now(); for (;;) { const s = gen.next(); if (s.done) break; i++; if (performance.now() - last > 14) { report(a + (b - a) * (1 - Math.exp(-i / n)), label); await breathe(); last = performance.now(); } } report(b, label); await breathe(); };
    report(0.01, 'Unpacking the brochure'); await Promise.all(['80px Shrikhand', '800 80px "Barlow Condensed"', '700 80px "Barlow Condensed"', '600 20px "Barlow Condensed"', '500 20px "Barlow Condensed"'].map((f) => document.fonts.load(f).catch(() => 0))); TEX.map = await new THREE.TextureLoader().loadAsync(this.base + (document.documentElement.dataset.pics || 'img/') + 'ground.webp'); TEX.map.colorSpace = THREE.SRGBColorSpace; TEX.map.anisotropy = 4;
    await run(buildTextures(this.q), 0.04, 0.3, 'Painting walls and pavements', 14); buildMaterials(); buildLiveries(); await run(buildRoads(), 0.3, 0.46, 'Surveying the roads', 30); this.world = new World(this.scene, this.q); this.sky = new Sky(this.scene, this.r, this.q); this.post = new Post(this.r, this.q); this.wheels = new WheelPool(this.scene); this.fx = new FX(this, this.q); this.rig = new Rig(this); this.setQuality(this.q); await run(this.world.load(), 0.46, 0.8, 'Raising the volcano', 60);
    this.world.onTile = (t) => this.tileOn(t); this.world.offTile = (t) => this.tileOff(t); this.sky.onThunder = (d) => this.emit('thunder', d);
  }
  /** Streams the surroundings of a point completely. */
  async preload(x, z, report, a = 0.8, b = 1) { this.loading = (this.loading || 0) + 1; try { await this.fill(x, z, report, a, b); } finally { this.loading--; } }
  async fill(x, z, report, a, b) { const w = this.world, id = (this.fillId = (this.fillId || 0) + 1); w.planAt = null; let n0 = 0, last = performance.now(); for (let i = 0; i < 4000; i++) { if (id !== this.fillId) return; const left = w.stream(x, z, 24); if (left <= 0) break; n0 = Math.max(n0, left); if (performance.now() - last > 30) { report?.(a + (b - a) * (1 - left / n0), 'Building the neighbourhood'); await new Promise((f) => setTimeout(f)); last = performance.now(); } } report?.(b, 'Ready'); }

  newId() { return this.myId + '-' + (this.nid++).toString(36); }
  now() { return Date.now() / 1000 + this.clockOff; }
  // -------------------------------------------------------------- entities
  addVehicle(id, x, z, yaw, o = {}) { const y = o.y ?? Math.max(groundAt(x, z, 1e9).h, VEH[id]?.kind === 'boat' ? waterLevel(x, z) ?? -99 : -99); const v = new Vehicle(this, id, { ...o, x, y, z, yaw }); this.vehicles.set(v.uid, v); return v; }
  dropVehicle(v) { if (v.gone || this.cargo?.hold(v)) return; const L = v.seats.filter(Boolean); for (const a of L) a.leave(true); this.vehicles.delete(v.uid); this.emit('dropVehicle', v); v.dispose(); /* whoever was only there to drive it goes with it */ for (const a of L) if (a.kind !== 'player' && a.ai?.mode === 'drive' && a.mode !== 'remote' && !a.mission) this.dropActor(a); }
  addActor(a) { this.actors.set(a.uid, a); return a; }
  addPed(kind, x, z, o = {}) { const a = new Actor(this, o.look || lookOf(kind, o.seed ?? (Math.random() * 1e6) | 0), { ...o, x, z, y: o.y ?? groundAt(x, z, 1e9).h }); a.sort = kind; this.actors.set(a.uid, a); return a; }
  dropActor(a) { if (a.gone) return; this.actors.delete(a.uid); this.emit('dropActor', a); a.dispose(); }
  vehNear(x, z, r) { LIST.length = 0; for (const v of this.vehicles.values()) { const dx = v.p.x - x, dz = v.p.z - z, q = r + v.body.reach; if (dx * dx + dz * dz < q * q) LIST.push(v); } return LIST; }
  spawnPlayer(look, at) { if (this.player) { this.actors.delete(this.player.uid); this.player.dispose(); } const p = (this.player = new Player(this, look, { uid: this.myId, x: at.x, y: at.y ?? groundAt(at.x, at.z, 1e9).h, z: at.z, yaw: at.yaw || 0 })); this.actors.set(p.uid, p); this.rig.yaw = at.yaw || 0; this.rig.pitch = -0.1; this.rig.snap = true; this.rig.view = this.prof.view ?? 1; return p; }
  /** Moves the player anywhere, streaming the place in first. If two of these overlap, the later one counts. */
  async teleport(x, z, yaw = 0, y) { const p = this.player; p.leave(true); p.endOut(); p.human.rag && p.human.endRag(); p.climb = null; p.entering = null; this.emit('fade', true); const id = (this.moveId = (this.moveId || 0) + 1); await this.preload(x, z); if (id !== this.moveId) return; p.p.set(x, y ?? groundAt(x, z, 1e9).h, z); this.cam.position.set(x, p.p.y + 2, z); this.settled = false; this.parkT = 0; if (this.traffic) this.traffic.fresh = this.peds.fresh = 3; p.v.set(0, 0, 0); p.yaw = yaw; p.ground = true; p.swim = false; p.chute = 0; this.rig.yaw = yaw; this.rig.pitch = -0.1; this.rig.snap = true; this.veil?.settle(); this.emit('fade', false); }

  // -------------------------------------------------------------- parked cars
  tileOn(t) { void t; this.parkT = 0; }
  tileOff(t) { for (const s of t.spots) { const v = this.parked.get(s.id); if (v) { this.parked.delete(s.id); if (!v.gone && v.isParked) this.dropVehicle(v); } } }
  park(dt) {
    this.parkT = (this.parkT ?? 0) - dt; if (this.parkT > 0) return; this.parkT = 0.35; const p = this.camPos, R = this.q ? 150 : 110, RA = [240, 380, 520, 640][this.q], maxA = [12, 22, 34, 44][this.q], max = TIER.parked[this.q], C = []; let air = 0; for (const [id, v] of this.parked) { if (v.gone || !v.isParked) { this.parked.delete(id); continue; } const fly = AIRSPOT.has(v.spot.cls); if (fly) air++; if (Math.hypot(v.p.x - p.x, v.p.z - p.z) > (fly ? RA : R) * 1.25) { this.parked.delete(id); this.dropVehicle(v); } }
    const near2 = [...this.curb(p.x, p.z, R)]; for (const t of this.world.live.values()) if (!this.world.sleeps(t)) near2.push(...t.spots); if (this.venues) near2.push(...this.venues.closed.extra()); for (let s of near2) { if (this.venues?.closed.cars.has(s.id)) s = { ...s, cls: 'police', k: 1, beat: true }; const d = Math.hypot(s.x - p.x, s.z - p.z), fly = AIRSPOT.has(s.cls); if (d > (fly ? RA : R) || this.parked.has(s.id) || (this.usedSpots.get(s.id) || 0) > this.time) continue; const uid = 'p' + s.id; if (this.vehicles.has(uid)) continue; const f = s.k ?? (s.cls === 'any' || s.cls === 'house' ? 0.52 : s.cls === 'show' || s.cls === 'boss' || s.cls === 'cartel' || fly || SEASPOT.has(s.cls) ? 1 : 0.72); if (rand2(s.id % 9973, (s.id / 9973) | 0, 31) > f) continue; C.push([d, s]); } if (!C.length) { this.settled = true; return; } C.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [d, s] of C) { const fly = AIRSPOT.has(s.cls); if (n >= (this.settled ? 3 : 12)) break; if (fly ? air >= maxA : !s.beat && this.parked.size - air >= max) continue; if (d < 26 && this.settled && this.seen(s.x, s.y + 1, s.z)) continue; if (!tileLoaded(s.x, s.z)) continue; const rs = this.vehNear(s.x, s.z, 1.2); if (rs.length) continue; this.parkOne(s); n++; if (fly) air++; } this.settled = true;
  }
  /** Kerbside spaces along ordinary streets, worked out once per street. */
  *curb(x, z, R) {
    for (const id of edgesInBox(x - R, z - R, x + R, z + R)) { const e = edges[id]; if (e.type !== 'street' || e.rural || e.bridge || e.airport) continue; if (!e.curb) { e.curb = []; const P = [0, 0, 0, 0, 0, 0], a = (e.trimA || 0) + 9, b = e.len - (e.trimB || 0) - 9; let n = 0; for (let s = a; s < b; s += 6.7) for (const k of [1, -1]) { edgePoint(e, s, P); const o = e.w / 2 - 1.15, yaw = Math.atan2(P[3] * k, P[4] * k), x = P[0] - P[4] * k * o, z = P[2] + P[3] * k * o, id = 9e8 + e.id * 200 + n++; if (!inDrive(x, z)) e.curb.push({ x, y: P[1], z, yaw, cls: 'any', id, k: 0.4 }); } } yield* e.curb; }
  }
  parkOne(s) { const r = new RNG((s.id * 2654435761) >>> 0 || 7), did = districtAt(s.x, s.z, 40)?.id || 'rural', D = pickSpot(r, s.cls, did), sea = SEASPOT.has(s.cls), v = this.addVehicle(D.id, s.x, s.z, s.yaw + (s.cls === 'any' && r.chance(0.25) ? Math.PI : 0), { uid: 'p' + s.id, y: sea ? waterY(s.x, s.z, this.time) : s.y, paint: s.cls === 'skyheli' ? ['#1b1d22', '#d9a441', 'metal', 'gloss', null] : streetPaint(r, D), sleep: !sea, locked: !sea && s.cls !== 'boss' && s.cls !== 'skyheli' && r.chance(s.cls === 'police' || s.cls === 'show' || s.cls === 'rich' ? 0.9 : 0.5) }); v.isParked = true; v.spot = s; v.beat = !!s.beat; if (!sea) v.p.y = groundAt(s.x, s.z, s.y + 2, 1).h + v.body.cg; if (v.beat) this.venues.closed.settle(v); this.parked.set(s.id, v); return v; }
  /** Someone drove off with it: it stops being scenery. */
  unpark(v) { if (!v.isParked) return; v.isParked = false; this.parked.delete(v.spot.id); this.usedSpots.set(v.spot.id, this.time + 420); this.emit('unpark', v); }
  /** Is this point inside the camera's view and close? */
  seen(x, y, z) { const c = this.camPos; A.set(x - c.x, y - c.y, z - c.z); const d = A.length(); return d < 6 || A.divideScalar(d).dot(this.rig.dir) > 0.55; }

  // -------------------------------------------------------------- physics hooks
  /** tough: the windows of a home nobody has let you into. far: somebody else broke it, somewhere else. */
  breakProp(col, v, V, by, far) { if (col.tough && !far) return null; const o = this.world.breakProp(col); if (!o) return null; if (col.kind === 'glass') { col.was = o; this.fx.shatter(o, v); this.sfx?.('glass', A.set(col.x, col.y0 + 0.8, col.z)); this.emit('broke', col, v, V, o.type, by || V?.driver); return o; } this.fx.throwProp(o, v, groundAt(col.x, col.z, (V?.p.y ?? 0) + 1).h); this.sfx?.('prop', A.set(col.x, (V?.p.y ?? 0), col.z), o.type); this.emit('broke', col, v, V, o.type, by || V?.driver); return o; }
  breakNear(x, y, z, R, by) { const L = []; near(x, z, R, (b) => b.prop && L.push(b), (c) => c.prop && L.push(c)); for (const c of L) if (!c.dead && Math.abs((c.y0 + 0.5) - y) < 5 && Math.hypot(c.x - x, c.z - z) < R) { A.set(c.x - x, 0, c.z - z).normalize().multiplyScalar(14); this.breakProp(c, A.clone(), null, by); } }
  onImpact(v, dv, x, y, z, nx, ny, nz, kind) { if (dv < 1.2) return; const loud = clamp(dv / 14, 0.05, 1); if (v.crashT > this.time) return; v.crashT = this.time + 0.12; if (v.dist < 160) { this.sfx?.(kind === 'prop' ? 'knock' : 'crash', v.p, loud); if (kind !== 'ground' && dv > 2.5) this.fx.sparks(x, y, z, Math.min(16, dv * 1.4), nx, 0.5, nz, 0.7 + loud); if (dv > 6 && kind !== 'prop') for (let i = 0; i < 6; i++) this.fx.p(6, x, y + 0.3, z, nx * 3 + (Math.random() - 0.5) * 6, 2 + Math.random() * 3, nz * 3 + (Math.random() - 0.5) * 6, 1, 0.07, 0.05, 0.5, 0.6, 0.65, 1, { grav: 13, vr: 16 }); } if (v === this.player?.veh) { this.fx.shake = Math.min(1.2, this.fx.shake + dv * 0.055); this.emit('crash', dv); } }
  throwRider(v, dv) { for (const a of [...v.seats]) if (a && a.mode !== 'remote') { const s = v.v.clone(); a.leave(true); a.p.y += 0.6; a.knock([s.x * 0.8 + (Math.random() - 0.5) * 2, 3 + dv * 0.18, s.z * 0.8 + (Math.random() - 0.5) * 2], null, 2.2); a.hurt(Math.pow(Math.max(0, dv - 6), 1.25) * 3.2, null, 'crash'); } v.fell = true; }
  onExplode(v, by) { explode(this, v.p.x, v.p.y, v.p.z, 130, 7.5, by); for (const a of [...v.seats]) if (a && a.mode !== 'remote') { a.leave(true); a.p.y += 0.8; a.knock([v.v.x + (Math.random() - 0.5) * 9, 9, v.v.z + (Math.random() - 0.5) * 9], null, 1e3); a.hurt(999, by, 'blast'); } this.emit('explode', v, by); }
  onHit(by, a, n, head) { if (by === this.player) this.emit('hit', a, n, head); this.emit('hurtBy', a, by, n); }
  onDeath(a, by, kind) { this.emit('death', a, by, kind); }
  onShot(a, W, mz, ends, mark) { this.emit('shot', a, W, mz, ends, mark); }
  onNoise(x, z, r, by) { this.emit('noise', x, z, r, by); }
  onBlast(x, y, z, dmg, R, by) { this.emit('blast', x, y, z, dmg, R, by); }
  onThrow(a, s) { this.emit('thrown', a, s); }
  onFire(x, y, z, r, t, by) { this.emit('fire', x, y, z, r, t, by); }
  onMelee(a, got, W) { this.emit('melee', a, got, W); }
  onEnter(v, seat) { this.unpark(v); this.emit('enter', v, seat); }
  onLeave(v) { this.emit('leave', v); }
  onCrime(k, by, v) { this.emit('crime', k, by, v); }
  evict(v, seat, by) { const o = v.seats[seat]; if (!o) return; const y = v.yaw; o.leave(true); const d = v.door(seat, A), s = Math.sign((d.x - v.p.x) * Math.cos(y) - (d.z - v.p.z) * Math.sin(y)) || 1; if (v.M.doors) v.swing(v.M.doors.length > 2 && seat > 1 ? 1 : 0, s, 1.08); o.p.set(d.x, groundAt(d.x, d.z, v.p.y + 0.5, 0.4).h, d.z); o.yaw = y; o.knock([Math.cos(y) * s * 3.4 + v.v.x, 1.5, -Math.sin(y) * s * 3.4 + v.v.z], null, 1.1); this.emit('jacked', v, o, by); }
  detonate() { let n = 0; for (const s of this.shots) if (s.type === 'stick' && s.by === this.player && s.stuck) { s.go = true; n++; } if (n) this.emit('detonate'); return n > 0; }

  // -------------------------------------------------------------- one frame
  physics(dt) {
    const n = clamp(Math.ceil(dt * 75), 1, 5), h = dt / n, act = (this.act = []), all = this.all || (this.all = []), P = []; all.length = 0;
    for (const v of this.vehicles.values()) { all.push(v); if (v.mode === 'phys') { v.ox = v.p.x; v.oz = v.p.z; if (v.sleep < 0.8 || v.driver) act.push(v); } else { const dx = v.p.x - v.lx, dz = v.p.z - v.lz, ok = dx * dx + dz * dz < 64; v.ox = ok ? v.lx : v.p.x; v.oz = ok ? v.lz : v.p.z; } } // traffic and other players' vehicles have moved already
    for (const a of act) for (const b of all) { if (a === b || (b.mode === 'phys' && (b.sleep < 0.8 || b.driver) && b.uid < a.uid)) continue; const dx = a.p.x - b.p.x, dz = a.p.z - b.p.z, R = a.body.reach + b.body.reach + 1 + (a.v.length() + b.v.length()) * dt * 1.2; if (dx * dx + dz * dz < R * R) P.push(a, b); }
    for (let i = 0; i < n; i++) { for (const v of act) if (!v.gone) v.step(h, this.time); for (let k = 0; k < P.length; k += 2) this.meetPair(P[k], P[k + 1], h); if (!i) for (const v of all) if (v.mode !== 'phys') { v.ox = v.p.x; v.oz = v.p.z; } }
    for (const v of all) { v.lx = v.p.x; v.lz = v.p.z; }
  }
  /** Contact between two vehicles; the first one is awake. */
  meetPair(a, b, h) {
    if (a.gone || b.gone) return; const rem = b.mode === 'remote', lane = b.mode === 'lane', bx = b.v.x, bz = b.v.z, sp = pairVehicles(a, b, h); if (!sp) return; if (rem) { if (sp > 0.6 && this.net?.bumped(a, b)) b.sleep = 0; else if (b.net) { b.net.px = clamp(b.net.px + b.v.x - bx, -25, 25); b.net.pz = clamp(b.net.pz + b.v.z - bz, -25, 25); } }
    if (!rem && sp > 0.6) { if (lane) b.wake(); b.sleep = 0; if (b.mode === 'phys' && !this.act.includes(b)) this.act.push(b); } if (sp > 2) this.emit('bump', a, b, sp);
  }
  tick(dt) {
    this.frame++; const T = this.now(); this.time = T; G.uTime.value = T % 3600; G.uClock.value = T % 2800; const p = this.player, inp = this.input, t0 = performance.now(); inp.driving = !!p?.veh; inp.frame(dt); this.emit('pre', dt); if (p) p.control(dt); for (const s of this.systems) s.update(dt); this.physics(dt); for (const a of this.actors.values()) if (a.mode !== 'remote') a.step(dt); updateCombat(this, dt); this.emit('post', dt); this.stats.sim = performance.now() - t0;
  }
  draw(dt) {
    const p = this.player, t = this.time, fx = this.fx, cam = this.cam, W = this.world; if (this.studio?.on) { this.studio.render(dt); return; } fx.begin(); const look = this.input.look(); if (p) this.rig.update(dt, p, look, { back: !!p.veh && this.input.held('roll') }); else this.rig.path?.(dt, this.rig); A.copy(cam.position); if (this.camPos.lengthSq()) this.camVel.lerp(A.clone().sub(this.camPos).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 90), Math.min(1, dt * 8)); this.camPos.copy(cam.position); W.stream(this.camPos.x, this.camPos.z, this.q > 1 ? 4 : 5); this.park(dt); const focus = p ? (p.veh ? p.veh.p : p.p) : A.copy(this.camPos).addScaledVector(this.rig.dir, 60); const alt = Math.max(0, this.camPos.y - 40); this.sky.sea = p ? this.rig.sea : 0; this.sky.update(t, dt, focus, cam.position, alt); this.night = this.sky.night; this.wet = this.sky.wet; const yaw = Math.atan2(this.rig.dir.x, this.rig.dir.z), hf = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); W.update(this.camPos, yaw, hf, dt, G.uTime.value);
    this.wheels.begin(); for (const v of this.vehicles.values()) v.sync(dt); for (const v of this.extras) v.sync(dt); this.wheels.end(); for (const a of this.actors.values()) a.sync(dt); const mv = p?.veh; fx.headlights(mv && p.seat === 0 ? mv : null, mv?.lit ? this.night * 0.8 + 0.2 : 0); this.emit('fx', dt); fx.update(dt, cam); const u = this.post.u; u.time.value = t % 100; const sp = mv ? clamp((mv.speed - 26) / 60, 0, 1) : p?.sk ? clamp((Math.hypot(p.v.x, p.v.z) - 14) / 30, 0, 0.8) : 0; u.speed.value = damp(u.speed.value, this.q > 0 ? sp * 0.9 + (mv?.ctl.boost ? 0.5 : 0) : 0, 4, dt); u.hurt.value = damp(u.hurt.value, p ? (p.dead ? 0.5 : clamp(1 - p.hp / (p.maxHp * 0.42), 0, 1) * 0.55 + Math.max(0, 0.35 - (t - (p.hurtT || -9))) * 1.4) : 0, 8, dt); u.grey.value = damp(u.grey.value, p?.dead ? 0.85 : 0, 3, dt); u.expo.value = damp(u.expo.value, 1 + this.night * 0.22, 2, dt); this.r.info.reset(); this.post.render(this.scene, cam);
  }
  /** Runs the loop; dt is capped so a stall never explodes the physics. */
  start() { if (this.running) return; this.running = true; let last = performance.now(), acc = 0, cnt = 0, slow = 0; const loop = (now) => { if (!this.running) return; requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0.001, 0.05); try { if (this.loading) { this.emit('ui', dt); this.input.end(); return; } if (!this.paused) this.tick(dt); this.draw(dt); this.emit('ui', dt); } catch (e) { this.fail(e); } this.input.end(); acc += raw; cnt++; if (acc > 1) { this.stats.fps = Math.round(cnt / acc); this.stats.ms = acc / cnt * 1000; if (this.prof.set.auto !== false && document.visibilityState === 'visible' && acc < 2.5) { const f = this.stats.fps; slow = f < 40 ? slow + 1 : f > 57 ? Math.min(0, slow) - 1 : 0; if (slow >= 3 && this.scale > 0.56) { this.scale = Math.max(0.55, this.scale - 0.1); slow = 0; } else if (slow <= -12 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); slow = 0; } } acc = cnt = 0; this.resize(); } }; requestAnimationFrame(loop); }
  fail(e) { this.errs = (this.errs || 0) + 1; if (this.errs < 6) console.error(e); this.lastErr = e; }
}
export { SPAWN, DAY, hashStr, V3 };
