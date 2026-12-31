// Most Wanted. Channel 6 pays anybody who can stay alive on television for six minutes with every police car on the
// island behind them. The clock only runs while the helicopter has something to film: out in the open, on dry land, and
// on the move. The longer it runs, the more there is in it, and it can all be had at the van, or lost on the way there.
// Everybody does this for themselves: whoever goes live has their own clock, their own police and their own helicopter.
import * as THREE from 'three';
import { clamp, damp, esc, fmtMoney, TAU } from '../core/util.js';
import { groundAt, raycast, makeBox, addBox, removeBox } from '../world/collide.js';
import { SolidBuf, Frame } from '../world/builders.js';
import { lin } from '../world/buildings.js';
import { M } from '../render/materials.js';
import { SAY, heard, one } from '../data/lines.js';
import { Vehicle } from './vehicle.js';

const V3 = THREE.Vector3, A = new V3(), UP = new V3(0, 1, 0), E = new THREE.Euler(), Q = new THREE.Quaternion(), R = Math.random, rr = (a, b) => a + (b - a) * R(), RARE = 'prime-time';
/** Where the van stands, and which way it faces. */
const X = -806, Z = 5053, YAW = Math.PI / 2 - 0.02;
/** What the show is worth after every full minute, and how hot it gets with each of them. */
export const PAY = [100, 250, 450, 750, 1250, 2000].map((v) => v * 1000);
const LEVEL = [3, 4, 5, 5, 5, 5], FULL = PAY.length, READY = 6, DULL = 15, CUT = 45, PAUSE = 1200;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Wanted {
  constructor(g) {
    this.g = g; g.wanted = this; this.on = false; this.known = true; this.run = null; this.sided = false; this.prog = {}; this.parts = []; this.fly = null; this.talkT = 0; (g.big ||= []).push(this);
    this.D = { id: 'mw', name: 'Most Wanted', icon: 'tv', col: '#ff2e63', sort: 'dare', hard: 4, pin: [X, Z], pay: 'Up to $2 million each', about: 'Channel 6 has a van on the beach and a helicopter in the air, and they need a star. Go live, and every police car on the island comes for you while everybody watches. The longer you stay on camera, the more they pay: up to six minutes.', fine: 'Nothing to sign up for. The clock only runs while the helicopter can see you: outside, on dry land and on the move. Bring the money home by going back to the van after any full minute, or by lasting all six. Get killed or arrested, and you get nothing. Friends can go live too, each with their own clock.' };
    this.vicky = { uid: 'tv-vicky', vc: 'tv', kind: 'ped', sort: 'civ', look: { body: 'f', voice: 3 }, p: new V3(), dist: 0, sayT: 0, head(v) { return v.copy(this.p); } };
    g.on('blips', (L) => { const w = this.wait(); L.push({ x: X, z: Z, icon: 'tv', col: this.D.col, label: w ? `${this.D.name}: off the air for another ${Math.ceil(w / 60)} min` : this.D.name, edge: !!this.run?.min }); });
    g.on('busted', () => this.lose('bust')); g.on('death', (a) => a === g.player && this.lose('dead'));
  }
  // ---------------------------------------------------------------- what the rest of the game asks of it
  mid() { return [X, Z]; }
  bend() { return null; }
  hot() { return !!this.run; }
  /** Nothing to tell somebody who has just joined: every show belongs to one player. */
  list() { return 0; }
  wait() { const v = +this.g.prof.big?.mw || 0, t = this.g.now(); return v && t > v && t - v < PAUSE ? v + PAUSE - t : 0; }
  get state() { const r = this.run, w = this.wait(), n = this.g.prof.stats.best.air || 0; return (r ? `You’re live: ${clock(r.air)} on camera` : w ? `Off the air for another ${Math.ceil(w / 60)} min` : 'Open to anybody, right now') + (n ? `. Your best: ${n >= FULL ? 'all six minutes' : `${n} ${n > 1 ? 'minutes' : 'minute'}`}` : ''); }
  /** Somebody else on the island has just gone live. */
  net(m) { const g = this.g, s = String(m?.who || '').slice(0, 18); if (m?.live && s) g.hud?.note(`<b>${esc(s)}</b> is live on Channel 6, with every police car on the island behind them.`, 'tv'); }
  mc(k) { const g = this.g, L = SAY[k], p = g.player, a = this.vicky; if (!L || !p || a.sayT > g.time) return; const V = g.audio?.voices, q = V?.pick(a, k) || { t: one(heard(L, g.prof.set.adult)), sec: 0 }; a.p.copy(p.p).y += 14; a.sayT = g.time + (q.sec || 2.4) + 0.6; this.talkT = g.time + rr(15, 26); g.hud?.note(`“${esc(q.t)}”`, 'mic'); V?.speak?.(a, q, { horn: true }); }
  side(h) { if (h || this.sided) this.g.hud?.side(h); this.sided = !!h; }
  offer(p) {
    const g = this.g, r = this.run, T = [this.sx, this.y + 1.5, this.sz]; if (p.veh || g.jobs?.cur || Math.hypot(p.p.x - this.sx, p.p.z - this.sz) > 3) return null; const act = (key, text, t, f) => ({ key, text, T: t, at: T, prog: this.prog, begin: () => {}, f });
    if (r) return r.min ? act('out', `Hold [use] to take ${fmtMoney(PAY[r.min - 1])} and go off the air`, 1.6, () => this.win()) : null; const w = this.wait(); if (w) return act('no', `Off the air for another ${Math.ceil(w / 60)} min`, 0, () => {}); return act('go', 'Hold [use] to go live. Six minutes, and the whole police force', 1.4, () => this.live());
  }

  // ---------------------------------------------------------------- the show
  live() {
    const g = this.g, H = g.heat, p = g.player; if (this.run) return; if (!H || g.rules.noHeat) { g.hud?.note('There are no police around here. That would make very dull television.', 'tv'); return; } this.run = { t: g.time + READY, air: 0, off: 0, min: 0, why: '', x: p.p.x, z: p.p.z, still: 0, on: false, mt: 0 }; g.audio?.need?.(['cheer']);
    g.hud?.note(`<b>You’re on in ${READY} seconds.</b> Get to something fast. The helicopter has to see you: stay outside, stay on land, and keep moving.`, 'tv', true); g.sfx?.('beep', p.p); this.mc('tv live');
  }
  end() { const H = this.g.heat; this.run = null; H.pin = 0; this.side(''); }
  /** Off the air with the money: everybody goes home. */
  win() {
    const g = this.g, r = this.run, p = g.player, all = r.min >= FULL, pot = PAY[r.min - 1], B = g.prof.stats.best, first = all && !g.prof.guns[RARE]; B.air = Math.max(B.air || 0, r.min); this.end(); g.heat.clear(true); g.emit('heat', 0, false); g.heat.safe = g.time + 12; (g.prof.big ||= {}).mw = Math.round(g.now()); g.earn(pot + (all && !first ? 150000 : 0), { xp: 300 * r.min + (all ? 1500 : 0) });
    g.hud?.banner(fmtMoney(pot), all ? 'Most wanted, never caught' : `${r.min} ${r.min > 1 ? 'minutes' : 'minute'} of fame`, '', 6500); g.sfx?.(all ? 'goal' : 'win', p.p); g.audio?.play?.('cheer', { vol: 0.4, world: true }); this.vicky.sayT = 0; this.mc(all ? 'tv won' : 'tv out');
    if (first) { g.life.give(RARE); g.hud?.note('Channel 6 sends the star of the show a present: <b>Prime Time</b>. No shop has ever seen it.', 'guns', true); } else if (all) g.hud?.note('You already have the gun, so they put another <b>$150,000</b> on top.', 'cash', true); g.prof.save();
  }
  lose(why) { const g = this.g, r = this.run; if (!r) return; const B = g.prof.stats.best; B.air = Math.max(B.air || 0, r.min); this.end(); this.vicky.sayT = 0; if (r.t < g.time) this.mc(`tv ${why}`); if (r.min) g.hud?.note(why === 'cut' ? `They cut to the cooking show. The <b>${fmtMoney(PAY[r.min - 1])}</b> went with it.` : `There goes the <b>${fmtMoney(PAY[r.min - 1])}</b>.`, 'tv'); else if (why === 'cut') g.hud?.note('They cut to the cooking show. You never even made it to a minute.', 'tv'); }
  /** Why the helicopter has nothing to show, or ''. */
  blind(p, r) {
    const v = p.veh, y = v ? v.p.y + v.body.H * 0.5 + 0.4 : p.p.y + 2.1, g = this.g; if (v?.type === 'boat' || p.swim) return 'sea'; if ((v?.air || p.chute > 0 || v?.type === 'heli' || v?.type === 'plane') && (v ? v.p.y : p.p.y) > groundAt(p.p.x, p.p.z, p.p.y).h + 9) return 'air';
    if (raycast(p.p.x, y, p.p.z, 0, 1, 0, 90, true)) return 'roof'; if (this.fly && Math.hypot(this.fly.p.x - p.p.x, this.fly.p.z - p.p.z) > 175) return 'far'; return g.time - r.still > DULL ? 'dull' : '';
  }
  update(dt) {
    const g = this.g, p = g.player, r = this.run, t = g.time; if (!p) return; const d = Math.hypot(p.p.x - X, p.p.z - Z); if (!this.on && d < 260) this.build(); else if (this.on && d > 330) this.strike(); if (this.on) this.board(t); if (!r) { this.chopper(dt, null); return; }
    if (g.jobs?.cur) return this.lose('cut'); const H = g.heat; if (t < r.t) { const n = Math.ceil(r.t - t); this.side(`<h4>Live in</h4><div class="big">0:0${n}</div><p>Outside, on land, on the move</p>`); if (n !== r.n && n < 4) { r.n = n; g.sfx?.('beep', p.p); } this.chopper(dt, p); return; }
    if (!r.go) { r.go = true; r.still = t; r.x = p.p.x; r.z = p.p.z; H.safe = 0; H.pin = LEVEL[0]; H.mark(p.p); g.hud?.banner('You’re live', 'Channel 6, all over the island', 'act', 2400); g.sfx?.('horn', p.p, 0.5); g.net?.tell({ t: 'hs', h: 'mw', live: 1, who: g.prof.name }); }
    this.chopper(dt, p); if (Math.hypot(p.p.x - r.x, p.p.z - r.z) > 26) { r.x = p.p.x; r.z = p.p.z; r.still = t; } if ((r.ct = (r.ct || 0) - dt) <= 0) { r.ct = 0.2; r.why = this.blind(p, r); }
    // the police watch television too: as long as you are on it, they know where you are
    if (r.why) { r.off += dt; if (r.off > 1.6 && !r.told) { r.told = true; this.mc(r.why === 'dull' ? 'tv slow' : 'tv off'); } if (r.off > CUT) return this.lose('cut'); } else { r.off = 0; r.told = false; r.air += dt; if ((r.mt -= dt) <= 0) { r.mt = 0.6; H.mark(p.p); } if (t > this.talkT) this.mc('tv chat'); }
    if (r.min >= 4) H.block = Math.min(H.block, 8); const n = Math.floor(r.air / 60); if (n > r.min) { r.min = n; if (n >= FULL) return this.win(); H.pin = LEVEL[n]; g.hud?.banner(fmtMoney(PAY[n - 1]), n === FULL - 1 ? 'One minute left' : `${n} ${n > 1 ? 'minutes' : 'minute'} on camera`, 'act', 2400); g.sfx?.('win', p.p); this.vicky.sayT = 0; this.mc(n === FULL - 1 ? 'tv last' : 'tv min'); if (n === 1) g.hud?.note(`That’s <b>${fmtMoney(PAY[0])}</b>. Stay on for more, or get back to the van and take it.`, 'tv', true); }
    const W = { roof: 'Get out from under that roof', air: 'Get back on the ground', sea: 'Get back on dry land', far: 'Too fast for the helicopter', dull: 'They want to see you move' }[r.why], S = Math.max(0, Math.ceil(CUT - r.off)); this.side(r.why && r.off > 0.8 ? `<h4>Off camera</h4><div class="big">${clock(r.air)}</div><p><b>${W}</b>. They cut to something else in ${S} s</p>` : `<h4>● Live on Channel 6</h4><div class="big">${clock(r.air)}</div><p>${r.min ? `<b>${fmtMoney(PAY[r.min - 1])}</b> at the van. ` : ''}${fmtMoney(PAY[r.min])} at ${r.min + 1}:00</p>`);
  }
  /** The eye in the sky. It is only there for whoever is on television, and nothing can hit it. */
  chopper(dt, p) {
    const g = this.g; let f = this.fly; if (!f) { if (!p) return; const q = R() * TAU, x = p.p.x + Math.sin(q) * 230, z = p.p.z + Math.cos(q) * 230; f = this.fly = new Vehicle(g, 'eye-on-halcyon', { uid: 'tv-eye', x, y: p.p.y + 90, z, yaw: q + Math.PI }); f.rotor = 1; f.engine = true; f.ph = q; f.away = 0; g.extras.add(f); this.cone ||= new THREE.Mesh(new THREE.CylinderGeometry(0.35, 5.5, 1, 26, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#fff1cf', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); g.scene.add(this.cone); }
    if (!p) { f.away += dt; if (f.away > 9) { f.dispose(); g.extras.delete(f); g.scene.remove(this.cone); this.fly = null; return; } } else f.away = 0; f.ph += dt * 0.17; const T = p || g.player, o = T.veh || T, k = clamp(Math.hypot(o.v.x, o.v.z) / 30, 0, 1), far = p ? 15 : 400, x = T.p.x + o.v.x * 0.5 + Math.sin(f.ph) * far, z = T.p.z + o.v.z * 0.5 + Math.cos(f.ph) * far;
    // over the roofs that are in the way, and back down into the street
    const top = Math.max(groundAt(f.p.x, f.p.z, 1e9).h, groundAt(f.p.x + f.v.x * 0.9, f.p.z + f.v.z * 0.9, 1e9).h), y = Math.max(T.p.y + 33 + k * 8 + (p ? 0 : 60), top + 11), vx = clamp((x - f.p.x) * 1.1, -64, 64), vz = clamp((z - f.p.z) * 1.1, -64, 64), ax = vx - f.v.x, az = vz - f.v.z, l = Math.hypot(ax, az) || 1, c = Math.min(l, 26 * dt) / l;
    f.v.x += ax * c; f.v.z += az * c; f.v.y = damp(f.v.y, clamp((y - f.p.y) * 1.3, -14, 34), 4, dt); f.p.addScaledVector(f.v, dt); const yaw = Math.atan2(T.p.x - f.p.x, T.p.z - f.p.z) + 0.5, sx = Math.sin(yaw), cx = Math.cos(yaw); f.lean = damp(f.lean || 0, clamp((f.v.x * sx + f.v.z * cx) / 90, -0.4, 0.4), 2, dt); f.q.slerp(Q.setFromEuler(E.set(f.lean, yaw, clamp(-(f.v.x * cx - f.v.z * sx) / 110, -0.35, 0.35), 'YXZ')), 1 - Math.exp(-3 * dt)); f.rotor = 1;
    const m = this.cone, n = g.sky?.night ?? 0, q = p && this.run?.go && !this.run.why ? 0.028 + n * 0.1 : 0; m.material.opacity = damp(m.material.opacity, q, 3, dt); m.visible = m.material.opacity > 0.004; m.position.copy(f.p).y -= 1.2; A.copy(T.p).sub(m.position); const L = A.length(); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, A.negate().normalize());
  }

  // ---------------------------------------------------------------- the van
  build() {
    const g = this.g, y = (this.y = groundAt(X, Z, 1e9).h), F = (this.F = new Frame(X, Z, -YAW, y)), v = new Vehicle(g, 'courier', { uid: 'tv-van', x: X, y: y + 0.9, z: Z, yaw: YAW, paint: ['#f4f1ea', '#d6254d', 'gloss'] }), W = v.body.W / 2, L = v.body.L / 2, h = v.body.H; this.on = true; this.van = v; g.extras.add(v); v.p.set(X, y + (v.rest ?? 0) + 0.02, Z); v.q.setFromEuler(E.set(0, YAW, 0)); v.sync(0, true); v.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(v.mesh), low = box.min.y - y; if (Number.isFinite(low)) { v.p.y -= low - 0.02; v.sync(0, true); } const top = (this.top = box.max.y - box.min.y); const s = new SolidBuf(), n = new SolidBuf(), o = new Frame(0, 0, 0, 0), DK = lin('#23272d'), LT = lin('#d9dde0'), RD = lin('#ff2e63').map((k) => k * 1.8), WM = lin('#fff0cf').map((k) => k * 1.6);
    // the mast with its dish, the big screen on the side, two lamps on stands, a camera on three legs, and cables on the sand
    s.cyl(o, 0, -L * 0.35, 0.09, 0.07, top - 0.1, top + 3.6, 10, LT); s.cyl(o, 0, -L * 0.35, 0.05, 0.04, top + 3.6, top + 5.4, 8, LT); s.beam(o, 0, top + 3.4, -L * 0.35, 0.5, top + 3.9, -L * 0.35 - 0.3, 0.05, DK); n.box(o, 0, -L * 0.35, 0.07, 0.07, top + 5.4, top + 5.56, RD);
    s.box(o, W + 0.42, -0.2, 0.07, 1.75, 1.15, 3.2, DK, true); for (const q of [-1.6, 1.2]) s.beam(o, W - 0.1, top - 0.1, q, W + 0.42, 3.15, q, 0.03, DK); for (const [px, pz] of [[W + 3.4, -3], [W + 3.7, 2.4]]) { s.cyl(o, px, pz, 0.03, 0.03, 0, 2.5, 6, DK); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU; s.beam(o, px, 0.7, pz, px + Math.sin(q) * 0.6, 0, pz + Math.cos(q) * 0.6, 0.02, DK); } s.box(o, px + 0.1, pz, 0.12, 0.34, 2.3, 2.75, DK); n.box(o, px - 0.03, pz, 0.02, 0.3, 2.34, 2.71, WM); }
    const cx = W + 4.4, cz = -0.4; for (let i = 0; i < 3; i++) { const q = i / 3 * TAU + 0.4; s.beam(o, cx, 1.35, cz, cx + Math.sin(q) * 0.55, 0, cz + Math.cos(q) * 0.55, 0.025, DK); } s.box(o, cx, cz, 0.32, 0.13, 1.36, 1.68, DK, true); s.box(o, cx - 0.42, cz, 0.12, 0.09, 1.42, 1.62, lin('#3b4048'), true); n.box(o, cx + 0.2, cz + 0.14, 0.03, 0.01, 1.6, 1.64, RD); s.beam(o, W + 0.4, 0.03, 0.4, cx, 0.03, cz, 0.03, DK); s.beam(o, W + 0.4, 0.03, -1, W + 3.4, 0.03, -3, 0.03, DK); s.box(o, W + 0.8, -2.6, 0.3, 0.45, 0, 0.5, lin('#c8402f')); s.box(o, W + 0.8, -2.6, 0.3, 0.45, 0.5, 0.56, LT);
    const G = (this.grp = new THREE.Group()); G.position.set(X, y, Z); G.rotation.y = YAW; const a = new THREE.Mesh(s.geometry(), M.solid), b = new THREE.Mesh(n.geometry(), M.glow); a.castShadow = a.receiveShadow = true; G.add(a, b); this.dish ||= new THREE.LatheGeometry([0, 0.3, 0.6, 0.9, 1.15].map((k) => new THREE.Vector2(k, k * k * 0.36)), 26); this.white ||= new THREE.MeshStandardMaterial({ color: '#eceff0', roughness: 0.5, side: THREE.DoubleSide }); const c0 = new THREE.Mesh(this.dish, this.white); c0.position.set(0.5, top + 3.9, -L * 0.35 - 0.3); c0.rotation.set(0.3, 0, -0.95); c0.castShadow = true; G.add(c0); if (!this.tex) { const c = document.createElement('canvas'); c.width = 512; c.height = 300; this.pen = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.face = new THREE.MeshBasicMaterial({ map: this.tex }); this.face.color.setScalar(1.35); } const w = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.95), this.face); w.position.set(W + 0.5, 2.17, -0.2); w.rotation.y = Math.PI / 2; G.add(w); g.scene.add(G); this.geos = [a.geometry, b.geometry, w.geometry]; this.bk = '';
    this.sx = F.X(W + 1.9, -0.2); this.sz = F.Z(W + 1.9, -0.2); this.cols = [makeBox(X, Z, -YAW, W, L, y - 0.3, y + h + 0.4, 'metal'), makeBox(F.X(W + 0.42, -0.2), F.Z(W + 0.42, -0.2), -YAW, 0.1, 1.75, y + 1.1, y + 3.2, 'metal'), makeBox(F.X(cx, cz), F.Z(cx, cz), -YAW, 0.35, 0.35, y, y + 1.7, 'metal')].map(addBox);
  }
  strike() { const g = this.g; this.on = false; g.extras.delete(this.van); this.van.dispose(); g.scene.remove(this.grp); this.geos.forEach((q) => q.dispose()); this.cols.forEach(removeBox); this.cols = []; }
  board(t) {
    const r = this.run, w = this.wait(), T = r ? (t < r.t ? ['On air in', String(Math.ceil(r.t - t)), 'Good luck'] : ['● Live', clock(r.air), r.min ? `${fmtMoney(PAY[r.min - 1])} waiting here` : 'Most wanted']) : w ? ['Off the air', `${Math.ceil(w / 60)} min`, 'Back after the break'] : ['Most wanted', fmtMoney(PAY[FULL - 1]), 'Six minutes. All the police.'], k = T.join('|'); if (k === this.bk) return; this.bk = k; const x = this.pen; x.fillStyle = '#0a0d14'; x.fillRect(0, 0, 512, 300); x.fillStyle = '#ff2e63'; x.fillRect(0, 0, 512, 62); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '700 42px "Bebas Neue", Impact, sans-serif'; x.fillText('CHANNEL', 20, 34); x.beginPath(); x.arc(180, 32, 25, 0, TAU); x.fill(); x.fillStyle = '#ff2e63'; x.textAlign = 'center'; x.fillText('6', 180, 35); x.fillStyle = '#fff'; x.textAlign = 'right'; x.fillText(T[0].toUpperCase(), 494, 34); x.textAlign = 'center'; x.fillStyle = '#ffe9b8'; x.font = `700 ${T[1].length > 7 ? 118 : 140}px "Bebas Neue", Impact, sans-serif`; x.fillText(T[1].toUpperCase(), 256, 156, 490); x.fillStyle = '#ffc93c'; x.font = '700 40px "Bebas Neue", Impact, sans-serif'; x.fillText(T[2].toUpperCase(), 256, 258, 490); this.tex.needsUpdate = true;
  }
}
