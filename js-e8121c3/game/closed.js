// What a robbery leaves behind. Once everybody has gone, the place is boarded up: planks
// over the doors and windows, tape, an officer outside, later somebody with a hammer. It
// only opens again when it has been repaired and restocked, so nobody robs it twice.
// All of it follows from two times that everybody on the island shares: cl, when the
// place closes, and u, when it opens again.
import * as THREE from 'three';
import { hash2, rand2 } from '../core/util.js';
import { makeBox, addBox, removeBox, groundAt, pushCircle } from '../world/collide.js';
import { PROPS } from '../world/props.js';
import { nearestRoad, edgePoint } from '../world/roads.js';
import { walkTo } from './npc.js';
import { SAY } from './peds.js';
import { inside, wx, wz, lx, lz } from './rooms.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R();
/** Seconds until a place has been put right again, when everything in it was taken. */
const SPAN = { food: 210, house: 420, bank: 600, casino: 600, museum: 600, jewel: 540, guns: 330, store: 300, gas: 300, diner: 300, arcade: 300, barber: 270, pharmacy: 300 }, USUAL = 330;
/** Changes that cost the owner something. */
export const HARM = new Set(['tl', 'at', 'cs', 'cg', 'lt', 'sf', 'vd', 'gb', 'gw', 'al']);
const NEVER = new Set(['hospital', 'police']), STAY = 26, LAW = 0.62;
Object.assign(SAY, {
  post: ['Nothing to see here. Somebody already took it.', 'It’s closed. Somebody beat you to it.', 'You look just like the sketch. The sketch is a stick figure, mind.', 'Move along. Slowly. Suspiciously slowly, now.', 'Third one this week. I should open a hardware shop.', 'They got away with everything. Even my sandwich.'],
  mend: ['Don’t lean on that. Any of that.', 'Same shop, same boards. I keep them in the van now.', 'New locks, new glass. Same people, though.', 'Open soon. Try to be surprised.', 'I only do straight. This is as straight as it gets.'],
});

const count = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c; };
/** A sheet with everything the boards need: plywood, planks, tape and notes. Drawn once. */
let art = null;
const SIGNS = [['CLOSED', 'We were robbed.', 'Again.'], ['SORRY, SHUT', 'Somebody took the till.', 'And the pens.'], ['BACK SOON', 'Repairs. New glass.', 'Bigger lock.'], ['CLOSED', 'If you took it:', 'please bring it back.'], ['NOT TODAY', 'There is nothing left.', 'We checked.'], ['CLOSED', 'by order of', 'whoever that was.']];
function sheet() {
  if (art) return art; const c = document.createElement('canvas'), S = 1024; c.width = c.height = S; const x = c.getContext('2d'), rnd = (i, j) => rand2(i, j, 71);
  const wood = (X, Y, W, H, base, up, n, k) => { x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = base; x.fillRect(X, Y, W, H); for (let i = 0; i < n; i++) { const a = rnd(i, k), b = rnd(i, k + 7), d = (rnd(i, k + 13) - 0.5) * 14; x.strokeStyle = `rgba(${a > 0.5 ? '96,62,28' : '255,232,190'},${0.08 + b * 0.16})`; x.lineWidth = 0.8 + b * 2.2; x.beginPath(); if (up) { const q = X + a * W; x.moveTo(q, Y); x.bezierCurveTo(q + d, Y + H * 0.33, q - d, Y + H * 0.66, q + d * 0.5, Y + H); } else { const q = Y + a * H; x.moveTo(X, q); x.bezierCurveTo(X + W * 0.33, q + d * 0.4, X + W * 0.66, q - d * 0.4, X + W, q + d * 0.2); } x.stroke(); } for (let i = 0; i < 3; i++) { const a = X + (0.15 + 0.7 * rnd(i, k + 21)) * W, b = Y + (0.1 + 0.8 * rnd(i, k + 23)) * H, r = 4 + 5 * rnd(i, k + 25); x.fillStyle = 'rgba(92,56,24,.55)'; x.beginPath(); x.ellipse(a, b, up ? r * 0.7 : r * 1.5, up ? r * 1.5 : Math.min(r * 0.8, H * 0.2), 0, 0, 7); x.fill(); } x.restore(); };
  for (let i = 0; i < 2; i++) { wood(i * 256, 0, 256, 512, ['#c9a26c', '#bd9560'][i], true, 60, 3 + i * 40); x.strokeStyle = 'rgba(70,44,18,.7)'; x.lineWidth = 5; x.strokeRect(i * 256 + 2, 2, 252, 508); x.fillStyle = '#4a4338'; for (const u of [14, 128, 242]) for (const v of [14, 178, 334, 498]) { x.beginPath(); x.arc(i * 256 + u, v, 3.4, 0, 7); x.fill(); } }
  for (let i = 0; i < 3; i++) { wood(512, i * 72, 512, 68, ['#a8794a', '#b58a58', '#96683c'][i], false, 26, 200 + i * 30); x.strokeStyle = 'rgba(60,36,14,.75)'; x.lineWidth = 3; x.strokeRect(513, i * 72 + 1, 510, 66); x.fillStyle = '#3d382f'; for (const u of [16, 34, 478, 496]) { x.beginPath(); x.arc(512 + u, i * 72 + (u % 4 ? 22 : 46), 4, 0, 7); x.fill(); } }
  x.fillStyle = '#ffd21f'; x.fillRect(512, 220, 512, 40); x.fillStyle = '#17181b'; x.save(); x.beginPath(); x.rect(512, 220, 512, 40); x.clip(); for (const u of [0, 1]) for (let i = 0; i < 3; i++) { const q = 512 + u * 256 + i * 16 - 10; x.beginPath(); x.moveTo(q, 260); x.lineTo(q + 8, 260); x.lineTo(q + 26, 220); x.lineTo(q + 18, 220); x.fill(); } x.font = '800 27px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const u of [0, 1]) x.fillText(['POLICE. HANDS OFF', 'YES, YOU TOO'][u], 512 + u * 256 + 154, 241); x.restore();
  SIGNS.forEach((L, i) => { const X = 512 + (i % 2) * 256, Y = 268 + ((i / 2) | 0) * 168; x.fillStyle = i % 2 ? '#f3efe2' : '#c8a97a'; x.fillRect(X, Y, 252, 164); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 3; x.strokeRect(X + 2, Y + 2, 248, 160); x.save(); x.translate(X + 126, Y + 82); x.rotate((rnd(i, 5) - 0.5) * 0.05); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = i % 2 ? '#c0222c' : '#1c1a17'; x.font = `800 ${L[0].length > 9 ? 50 : 60}px "Barlow Condensed", sans-serif`; x.fillText(L[0], 0, -36); x.fillStyle = '#1c1a17'; x.font = '700 29px "Barlow Condensed", sans-serif'; x.fillText(L[1], 0, 18); x.fillText(L[2], 0, 50); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (art = { mat: new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }) });
}
const px = (x0, y0, x1, y1) => [x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024], PLY = [px(0, 0, 256, 512), px(256, 0, 512, 512)], PLANK = [0, 1, 2].map((i) => px(512, i * 72, 1024, i * 72 + 68)), NOTE = SIGNS.map((_, i) => { const X = 512 + (i % 2) * 256, Y = 268 + ((i / 2) | 0) * 168; return px(X, Y, X + 252, Y + 164); });
/** Boards of any size and tilt, in the room's own directions. */
class Boards {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  quad(q, n, u) { const v = this.p.length / 3; this.p.push(...q); for (let k = 0; k < 4; k++) this.n.push(...n); this.u.push(u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]); this.i.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  /** A board w by h, t thick, its back at z, turned by a. */
  put(x, y, z, w, h, t, a, u) {
    const c = Math.cos(a), s = Math.sin(a), P = (i, j, k) => [x + i * w / 2 * c - j * h / 2 * s, y + i * w / 2 * s + j * h / 2 * c, z + k]; this.quad([...P(-1, -1, t), ...P(1, -1, t), ...P(1, 1, t), ...P(-1, 1, t)], [0, 0, 1], u); if (t < 0.01) return; const e = [u[0] + 0.004, u[1] + 0.004, u[0] + 0.02, u[1] + 0.02];
    this.quad([...P(-1, 1, t), ...P(1, 1, t), ...P(1, 1, 0), ...P(-1, 1, 0)], [-s, c, 0], e); this.quad([...P(-1, -1, 0), ...P(1, -1, 0), ...P(1, -1, t), ...P(-1, -1, t)], [s, -c, 0], e); this.quad([...P(1, -1, t), ...P(1, -1, 0), ...P(1, 1, 0), ...P(1, 1, t)], [c, s, 0], e); this.quad([...P(-1, -1, 0), ...P(-1, -1, t), ...P(-1, 1, t), ...P(-1, 1, 0)], [-c, -s, 0], e);
  }
  /** Tape from one point to another, printed all along. */
  tape(x0, y0, x1, y1, z) { const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = Math.max(1, Math.ceil(l / 1.6)); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; this.put(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z, l / n, 0.115, 0.004, a, px(512, 221, 512 + 512 * Math.min(1, l / n / 1.6), 259)); } }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); const m = new THREE.Mesh(g, sheet().mat); m.castShadow = m.receiveShadow = true; return m; }
}

export class Closed {
  constructor(V) {
    this.V = V; this.g = V.g; this.cars = new Map(); const g = this.g, out = () => { for (const r of V.hot) if ((r.guilty || r.rob?.mine) && inside(r, g.player.p, 30)) this.leave(r); };
    g.on('death', (a) => { if (a && a === g.player) out(); }); g.on('busted', out);
  }
  // ---------------------------------------------------------------- when
  /** Seconds until a place opens again; 0 when it is open. */
  left(id) { const S = this.V.state.get(id), t = this.g.time; return S && S.cl > 0 && t >= S.cl && t < S.u ? S.u - t : 0; }
  /** Is an officer still standing there? */
  watched(id) { const S = this.V.state.get(id); return !!this.left(id) && this.g.time - S.cl < (S.u - S.cl) * LAW; }
  /** How long the repairs take: a missing tip jar is quicker than an empty vault. */
  span(r, S) { const n = count(S.tl) + count(S.at) + count(S.cs | S.cg) + count(S.lt) * 2 + count(S.gb) + count(S.gw) + count(S.gn) * 2 + (S.sf ? 2 : 0) + (S.vd ? 3 : 0) + (S.al ? 1 : 0); return (SPAN[r.kind] || USUAL) * (0.6 + 0.4 * Math.min(1, n / 5)); }
  /** Something was taken or broken: the place closes as soon as they have gone. */
  hurt(r) { const S = this.V.st(r.id), t = this.g.time; if (NEVER.has(r.kind) || r.closed || this.left(r.id) || S.cl - t > STAY - 6 || (S.cl && !this.V.crowdIn(r, 1.5))) return; this.V.set(r, 'cl', Math.round(t + STAY)); }
  /** Whoever robbed it is dead or on the way to the station. */
  leave(r) { const S = this.V.st(r.id), t = this.g.time; if (!S.cl || S.cl < t + 6) return; for (const P of this.V.players()) if (P !== this.g.player && !P.dead && inside(r, P.p, 1.5)) return; this.V.set(r, 'cl', Math.round(t + 5)); }

  // ---------------------------------------------------------------- what it looks like
  /** The openings: [middle, width, bottom, top, kind, distance from the middle of the room]. */
  holes(r) { return r.holes || []; }
  scan(r) {
    const V = this.V, S = V.st(r.id), on = this.left(r.id) > 0; if (on && !r.closed) this.close(r); else if (!on && r.closed) this.open(r); if (!on) return; const g = this.g, k = (g.time - S.cl) / Math.max(1, S.u - S.cl), law = k < LAW;
    if (r.closed.law !== law) { const old = r.closed.cast; r.closed.law = law; r.closed.cast = this.cast(r, law); for (const q of old) this.dismiss(q); this.patrol(r, law); } for (const q of r.closed.cast) this.keep(r, q); if (r.closed.spot) this.swap(r.closed.spot, true);
    // whatever is standing in the way leaves the opening open for now
    for (const b of r.closed.L) if (!b.up && b.at <= g.time) this.board(r, b); const M = r.closed.men; if (M.length && r.closed.L.every((b) => b.up || g.time > b.at + 6)) { for (const a of M) if (!a.gone && !a.dead && a.mode !== 'remote') g.dropActor(a); M.length = 0; } else for (const a of M) if (a.mode !== 'remote') { a.wx = a.wz = 0; a.emote = null; }
  }
  /** Everybody goes home and the hammering starts. */
  close(r) {
    const g = this.g, V = this.V, S = V.st(r.id), fx = !r.fresh && g.time - S.cl < 20 && r.d < 90, G = new THREE.Group(); G.position.set(r.x, r.y, r.z); G.rotation.y = -Math.atan2(r.s, r.c); g.scene.add(G); r.rob = r.look = null; r.guilty = r.told = false; r.crime = null;
    r.closed = { G, L: [], cols: [], cast: [], law: null, t: 0, spot: null }; const H = this.holes(r).map((h, i) => ({ h, i, up: false, at: 0 })); H.sort((a, b) => (a.h[4] === 'w' ? 0 : 1) - (b.h[4] === 'w' ? 0 : 1) || a.h[0] - b.h[0]); H.forEach((b, i) => { b.at = fx ? g.time + 0.4 + i * 0.75 : 0; }); r.closed.L = H; for (const b of H) if (!b.at) this.board(r, b);
    r.closed.men = r.men.map((q) => q.a).filter(Boolean); for (const q of r.men) q.a = null; r.men = []; if (r.leaf && !fx) r.sw = 0; for (const [k, it] of V.items) if (inside(r, { x: it.x, y: r.y + 0.5, z: it.z }, r.out ? -0.6 : 0)) { g.life.lose(it.d); V.items.delete(k); }
    if (fx && !g.player?.dead && r.d < 70) g.hud?.tip('closed', 'After a robbery a place stays shut until it has been repaired and restocked. The map shows which ones are closed.');
  }
  /** Boards over one opening, unless something is still in it. */
  board(r, b) {
    const g = this.g, C = r.closed, [x, w, y0, y1, k, z = r.b] = b.h, X = wx(r, x, z), Z = wz(r, x, z), ang = Math.atan2(r.s, r.c); if (k !== 'w') { for (const v of g.vehNear(X, Z, w / 2 + 0.4)) if (!v.gone && Math.abs(lz(r, v.p.x, v.p.z) - z) < v.body.L / 2 + 0.5 && Math.abs(lx(r, v.p.x, v.p.z) - x) < w / 2 + 1.2) return; for (const a of g.actors.values()) if (!a.gone && !a.dead && !a.veh && Math.abs(lz(r, a.p.x, a.p.z) - z) < 0.55 && Math.abs(lx(r, a.p.x, a.p.z) - x) < w / 2 + 0.2 && Math.abs(a.p.y - r.y) < 2) return; }
    b.up = true; r.nav = null; const Q = new Boards(), q = (n) => rand2(r.id * 13 + b.i, n, 47), h = y1 - y0;
    if (k === 'b') { const m = new THREE.Mesh(PROPS.shutter.hi, this.V.metal()); m.castShadow = m.receiveShadow = true; m.position.set(x, y0, z - 0.04); m.scale.set(w, h, 1); C.G.add(m); Q.tape(x - w / 2, y0 + h * 0.18, x + w / 2, y0 + h * 0.62, z + 0.05); Q.tape(x - w / 2, y0 + h * 0.6, x + w / 2, y0 + h * 0.26, z + 0.055); if (w > 3) this.note(r, Q, x, Math.min(y1 - 0.5, y0 + 1.75), z + 0.07, 0.95); }
    else if (k === 'f') { const Y = (y0 + y1) / 2, u = (i) => PLY[hash2(r.id + i, 1, 5) & 1]; for (let i = 0; i < 4; i++) Q.put(x + (i - 1.5) * w / 4, Y, z + (i % 2) * 0.01, w / 4 + 0.04, h, 0.022, (q(i) - 0.5) * 0.02, u(i)); for (const e of [-1, 1]) Q.quad([x + e * w / 2, y0, z, x + e * w / 2, y0, z - 0.4, x + e * w / 2, y1, z - 0.4, x + e * w / 2, y1, z], [e, 0, 0], u(e + 5)); for (const [f, a] of [[0.24, 0.03], [0.74, -0.04]]) Q.put(x, y0 + h * f, z + 0.035, w + 0.2, 0.17, 0.03, a, PLANK[f > 0.5 ? 1 : 2]); Q.tape(x - w / 2, y0 + 0.2, x + w / 2, y1 - 0.2, z + 0.075); this.note(r, Q, x - 0.9, Y, z + 0.07, 0.8); }
    else if (k === 'h') { Q.tape(x - w / 2 - 0.12, y0 + 0.35, x + w / 2 + 0.12, y0 + h * 0.86, z + 0.06); Q.tape(x - w / 2 - 0.12, y0 + h * 0.8, x + w / 2 + 0.12, y0 + 0.5, z + 0.065); this.note(r, Q, x, y0 + 1.42, z + 0.075, 0.5); }
    else {
      const n = Math.max(1, Math.round(w / 1.25)), s = w / n; for (let i = 0; i < n; i++) { const u = PLY[hash2(r.id + i, b.i, 5) & 1]; Q.put(x - w / 2 + (i + 0.5) * s + (q(i) - 0.5) * 0.05, (y0 + y1) / 2 + (q(i + 20) - 0.5) * 0.06, z + 0.045 + (i % 2) * 0.012, s + 0.05, h + 0.12, 0.022, (q(i + 40) - 0.5) * 0.025, u); }
      const m = Math.max(1, Math.round(w / 3.2)); for (let i = 0; i < m; i++) { const c = x - w / 2 + (i + 0.5) * w / m, l = w / m + 0.35, L = k === 'w' ? [[0.3, 0.05], [0.72, -0.06]] : [[0.16, 0.03], [0.42, -0.07], [0.88, 0.05]]; L.forEach(([f, a], j) => Q.put(c + (q(i * 5 + j + 60) - 0.5) * 0.12, y0 + h * f, z + 0.08 + j * 0.004, l, 0.19, 0.032, a + (q(i * 5 + j + 80) - 0.5) * 0.07, PLANK[hash2(r.id, i * 5 + j, 9) % 3])); }
      if (k !== 'w') { Q.tape(x - w / 2 - 0.2, y0 + h * 0.32, x + w / 2 + 0.2, y0 + h * 0.56, z + 0.13); Q.tape(x - w / 2 - 0.2, y0 + h * 0.6, x + w / 2 + 0.2, y0 + h * 0.29, z + 0.135); this.note(r, Q, x, y0 + 1.72, z + 0.128, 0.72); }
    }
    b.mesh = Q.mesh(); C.G.add(b.mesh); const o = makeBox(X - (0.02 * -r.s), Z - 0.02 * r.c, ang, w / 2 + 0.02, 0.13, r.y + y0 - 0.05, r.y + y1 + 0.02, k === 'b' ? 'metal' : 'wood'); addBox(o); C.cols.push(o); if (!b.at) return; g.sfx?.(k === 'b' ? 'shutter' : 'knock', { x: X, y: r.y + 1.4, z: Z }); if (k !== 'b') { g.sfx?.('tick', { x: X, y: r.y + 1.4, z: Z }); g.fx?.dust?.(X - r.s * 0.2, r.y + y0 + 0.3, Z + r.c * 0.2, 4, 0.7, 0.6, 0.45); }
  }
  note(r, Q, x, y, z, w) { const n = NOTE[hash2(r.id, Math.floor(this.V.st(r.id).cl / 10), 3) % NOTE.length]; Q.put(x, y, z, w, w * 0.65, 0.004, (rand2(r.id, 3, 5) - 0.5) * 0.16, n); }
  /** Boards off, lights on, everything back on the shelves. */
  open(r) {
    const g = this.g, C = r.closed; if (!C) return; r.closed = null; g.scene.remove(C.G); for (const b of C.L) b.mesh?.geometry.dispose(); for (const o of C.cols) removeBox(o); r.nav = null; for (const a of C.men) if (!a.gone && !a.dead && a.mode !== 'remote') g.dropActor(a); for (const q of C.cast) this.dismiss(q); if (C.spot) { this.cars.delete(C.spot.id); this.swap(C.spot, false); } if (r.on) { r.men = this.V.cast(r); if (r.d < 60) g.sfx?.('chime', { x: wx(r, 0, r.b), y: r.y + 2, z: wz(r, 0, r.b) }); }
  }
  /** Out of range: nothing left behind. */
  drop(r) { const g = this.g, C = r.closed; if (!C) return; r.closed = null; g.scene.remove(C.G); for (const b of C.L) b.mesh?.geometry.dispose(); for (const o of C.cols) removeBox(o); r.nav = null; for (const a of C.men) if (!a.gone && !a.dead && a.mode !== 'remote') g.dropActor(a); for (const q of C.cast) { const a = g.actors.get(q.uid); if (a && a.mode !== 'remote' && a.ai?.stay) g.dropActor(a); } if (C.spot) this.cars.delete(C.spot.id); }

  // ---------------------------------------------------------------- who is outside
  /** The way in, for people: the middle of the door and the way it faces. */
  front(r) { if (r.out) { const [x, , , , , z] = r.holes[0]; return { x: wx(r, x, z), z: wz(r, x, z), nx: -r.s, nz: r.c, w: 3 }; } const d = r.doors.find((o) => o.k !== 'b') || r.doors[0], l = Math.hypot(d.ox - d.x, d.oz - d.z) || 1; return { d, x: d.x, z: d.z, nx: (d.ox - d.x) / l, nz: (d.oz - d.z) / l, w: Math.min(d.w, 3) }; }
  cast(r, law) {
    const F = this.front(r), L = [], tx = -F.nz, tz = F.nx, add = (id, kind, job, side, out, back) => { for (const s of [side, -side, side * 1.5, -side * 1.5]) { const x = F.x + F.nx * out + tx * s, z = F.z + F.nz * out + tz * s, h = groundAt(x, z, r.y + 1.2, 1).h; if (Math.abs(h - r.y) > 0.9 || pushCircle(x, z, 0.34, h + 0.2, h + 1.7, 0.3).hit || L.some((q) => Math.hypot(q.x - x, q.z - z) < 0.9)) continue; L.push({ id, kind, job, x, z, y: h, yaw: Math.atan2(F.nx, F.nz) + (back ? Math.PI : 0), uid: `r${r.id}_${id}`, bit: 1 << (id.charCodeAt(1) - 48 + (law ? 0 : 4)), w: 0 }); return; } };
    if (law) { add('p0', 'police', 'post', F.w / 2 + 0.75, 1.15); if ((SPAN[r.kind] || USUAL) >= 540) add('p1', 'police', 'post', -F.w / 2 - 0.75, 1.15); } else add('q0', 'worker', 'mend', r.lock ? 0.35 : F.w * 0.22, 0.82, true); return L;
  }
  /** Somebody stands there, but never appears out of thin air in front of you. */
  keep(r, q) {
    const g = this.g, S = this.V.st(r.id), a = g.actors.get(q.uid); if (S.pk & q.bit) return; if (a) { if (a.mode === 'remote') return; if (a.dead) this.V.set(r, 'pk', q.bit); else if (!a.ai || (!a.ai.stay && a.ai.mode !== 'cop' && a.ai.mode !== 'fight' && a.ai.mode !== 'flee' && a.ai.mode !== 'call')) this.fit(a, q); return; }
    if (r.d > 118 || !g.player || (r.d < 74 && g.time - r.onT > 1.5 && g.seen(q.x, q.y + 1, q.z))) return; if (g.net?.on) { for (const P of g.net.peers.values()) { const d = P.a ? Math.hypot(P.x - r.x, P.z - r.z) : 1e9; if (d < 118 && (d < r.d - 1 || (Math.abs(d - r.d) <= 1 && P.id < g.myId))) { q.w += 0.25; if (q.w < 3) return; } } q.w = 0; }
    this.fit(g.addPed(q.kind, q.x, q.z, { uid: q.uid, seed: hash2(r.id, q.bit, 29) % 12, y: q.y, yaw: q.yaw, owner: g.myId, hp: q.kind === 'police' ? 105 : 100 }), q);
  }
  fit(a, q) { a.room = undefined; a.emote = null; a.ai = { mode: q.job === 'post' ? 'idle' : 'script', t: 30, brave: q.job === 'post' ? 1 : 0.15, post: [q.x, q.z], stay: q, say: rr(2, 7), beat: 0 }; if (q.kind === 'police') a.pack = 'deacon-45'; this.g.peds?.list.add(a); }
  /** Work done: they walk off down the street like anybody else. */
  dismiss(q) { const a = this.g.actors.get(q.uid); if (!a || a.dead || a.mode === 'remote' || !a.ai?.stay) return; a.emote = null; a.ai = { mode: 'idle', t: 0.5 + R() * 2, brave: a.ai.brave }; }
  /** A patrol car at the kerb, in the space closest to the door. */
  patrol(r, on) { const C = r.closed, g = this.g; if (!on) { if (C.spot) { this.cars.delete(C.spot.id); this.swap(C.spot, false); C.spot = null; } return; } const F = this.front(r), x = F.x + F.nx * 5, z = F.z + F.nz * 5; let b = null, bd = 24; for (const s of g.curb(x, z, 34)) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd && (s.x - F.x) * F.nx + (s.z - F.z) * F.nz > 1.5 && (!this.cars.has(s.id) || this.cars.get(s.id) === s)) { bd = d; b = s; } } if (!b) b = this.space(r, F); if (!b) return; C.spot = b; this.cars.set(b.id, b); }
  /** No parking space there: two wheels up on the kerb, or somewhere in front of the building. */
  space(r, F) {
    const id = 94e7 + r.id, P = [0, 0, 0, 0, 0], free = (x, z, y, yaw, w) => { const s = Math.sin(yaw), c = Math.cos(yaw), H = []; for (const k of [-1.7, 0, 1.7]) { if (pushCircle(x + s * k, z + c * k, w, y + 0.3, y + 1.6, 0.2).hit) return null; for (const e of [-0.8, 0.8]) H.push(groundAt(x + s * k + c * e, z + c * k - s * e, y + 0.8, 0.8).h); } return Math.max(...H) - Math.min(...H) < 0.3 ? { id, x, z, y: H.reduce((a, b) => a + b) / 6, yaw, cls: 'police' } : null; }, h = nearestRoad(F.x + F.nx * 5, F.z + F.nz * 5, 14, (e) => !e.rural && !e.airport && !e.bridge);
    if (h) { const e = h.e; edgePoint(e, h.s, P); const k = (F.x - P[0]) * -P[4] + (F.z - P[2]) * P[3] > 0 ? 1 : -1; for (const d of [5, -5, 6, -6, 4, -4, 7, -7, 8, -8, 9, -9, 3, -3, 10, -10, 11, -11, 2, 0, -2, 12, -12, 13, -13, 14, -14]) { const s = h.s + d; if (s < e.trimA + 5 || s > e.len - e.trimB - 5) continue; edgePoint(e, s, P); const o = e.w / 2 - 0.05, b = free(P[0] - P[4] * k * o, P[2] + P[3] * k * o, P[1], Math.atan2(P[3] * k, P[4] * k), 0.98); if (b) return b; } return null; }
    const n = Math.atan2(F.nx, F.nz); for (const out of [6.5, 8, 9.5, 11, 13]) for (const side of [6, -6, 8, -8, 4, -4, 10, -10, 0]) for (const t of [1.2, 1.57, 0.5]) { const x = F.x + F.nx * out - F.nz * side, z = F.z + F.nz * out + F.nx * side, q = nearestRoad(x, z, 14); if (q && q.d < q.e.w / 2 + 1.6) continue; const b = free(x, z, r.y, n + t, 1.15); if (b && Math.abs(b.y - r.y) < 0.8) return b; } return null;
  }
  /** Spaces that only exist because of a robbery. */
  *extra() { for (const s of this.cars.values()) if (s.id < 95e7 && s.id >= 94e7) yield s; }
  /** On the kerb a car leans. */
  settle(v) { const y = v.yaw, s = Math.sin(y), c = Math.cos(y), h = (f, l) => groundAt(v.p.x + s * f + c * l, v.p.z + c * f - s * l, v.p.y + 0.4, 0.8).h, a = 1.35, b = v.body.W * 0.42, FL = h(a, b), FR = h(a, -b), BL = h(-a, b), BR = h(-a, -b); v.p.y = (FL + FR + BL + BR) / 4 + v.body.cg; v.q.setFromEuler(new THREE.Euler(-Math.atan2(FL + FR - BL - BR, 4 * a), y, Math.atan2(FL + BL - FR - BR, 4 * b), 'YXZ')); }
  /** Changes what is parked in a space while nobody is looking. */
  swap(s, cop) { const g = this.g, v = g.parked.get(s.id); if (!v || v.gone || !v.isParked || !!v.beat === cop || v.p.distanceTo(g.camPos) < 16 || (v.p.distanceTo(g.camPos) < 95 && g.seen(v.p.x, v.p.y, v.p.z))) return; g.parked.delete(s.id); g.dropVehicle(v); g.parkT = 0; }

  // ---------------------------------------------------------------- every frame
  tick(r, S, dt) {
    const g = this.g, p = g.player, t = g.time; if (!r.closed) { // somebody still inside keeps the door open, and so does a drill that is still turning
      if (S.cl > t && S.cl - t < 13 && p && !p.dead && (inside(r, p.p, 1.5) || (r.drill && S.dr && !S.vd && t - S.dr < 170 && r.d < 60))) this.V.set(r, 'cl', Math.round(t + STAY)); return; }
    for (const q of r.closed.cast) {
      const a = g.actors.get(q.uid), m = a?.ai; if (!a || a.dead || a.mode === 'remote' || !m?.stay || a.human.rag) continue; const near = p && !p.dead && !p.veh && a.dist < 7 && !g.heat?.level; m.say -= dt; if (near && m.say < 0) { m.say = rr(14, 30); g.peds.say(a, q.job); }
      if (m.mode === 'walk' || (m.mode === 'idle' && Math.hypot(a.p.x - q.x, a.p.z - q.z) > 0.7)) { m.mode = 'script'; m.back = true; } if (m.mode !== 'script') continue;
      if (Math.hypot(a.p.x - q.x, a.p.z - q.z) > 0.45) { a.emote = null; walkTo(a, q.x, q.z, 1.6, dt); continue; } a.wx = a.wz = 0; a.face(q.yaw, 6, dt); if (q.job === 'post') { m.mode = 'idle'; m.t = 30; continue; } m.beat -= dt; if (m.beat > 0) continue; m.n = (m.n || 0) + 1; m.beat = m.n % 5 ? 0.62 : rr(1.6, 3.4); a.human.play('grab', 0.42, 1); g.sfx?.(m.n % 5 ? 'knock' : 'drawer', a.p);
    }
    if (r.closed.spot) { const v = g.parked.get(r.closed.spot.id); if (v?.beat && v.isParked && !v.dead) this.flash(v); }
  }
  /** The lights on the roof, without the noise. */
  flash(v) { const g = this.g, m = v.M, d = v.dist; if (d > 160) return; const p = m.siren || [0, v.body.H + 0.1, 0], t = (g.time * 1.4) % 1, s = t < 0.5, f = ((t * 8) | 0) % 2 ? 0.35 : 1; v.at(p[0] + (s ? 0.42 : -0.42), p[1], p[2], A); g.fx.glow(A.x, A.y, A.z, (1.8 + g.night * 2.2) * f + d * 0.012, s ? 2.4 : 0.1, 0.1, s ? 0.1 : 2.8, 0.85 * f); }
  /** What the notice says to somebody standing in front of the door, or stuck behind it. */
  near(p) {
    for (const r of this.V.hot) { if (!r.closed || r.d > 40) continue; if (!r.out && !p.veh && inside(r, p.p, -0.1)) { const F = this.front(r); return { text: '[use] Squeeze out between the boards', f: () => { p.p.set(F.x + F.nx * 1.3, r.y + 0.1, F.z + F.nz * 1.3); p.v.set(0, 0, 0); this.g.rig.snap = true; } }; } const s = this.V.st(r.id), v = p.veh; if (v && (p.seat !== 0 || v.speed > 5)) continue; for (const d of r.doors) { if (v && d.k !== 'b') continue; if (Math.abs(p.p.y - r.y) > 2.5 || Math.hypot((r.out ? r.serve.x : d.x) - p.p.x, (r.out ? r.serve.z : d.z) - p.p.z) > (v ? 7.5 : 2.1)) continue; const t = Math.max(1, Math.ceil(s.u - this.g.time)); return { text: `${r.lock ? 'Sealed by the police' : 'Closed after a robbery'}. ${r.lock ? 'They are back' : 'Opens again'} in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }; } } return null;
  }
  /** For the map. */
  word(id) { const t = this.left(id); return t ? `closed, opens in ${t > 90 ? Math.round(t / 60) + ' min' : Math.ceil(t) + ' s'}` : ''; }
}
const A = new THREE.Vector3();
