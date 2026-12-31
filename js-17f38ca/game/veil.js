// The castle in the clouds isn't there for everybody. It comes when its owner comes near, for the owner
// and for whoever is close to them, and it goes again once they have left: first the golden lift, out of
// the square in the garden, then the castle on its cloud. For everybody else there is a garden with
// nothing over it: nothing to see, nothing to bump into, nothing to land on.
import { clamp, smooth, esc } from '../core/util.js';
import { CURB } from '../world/collide.js';
import { G } from '../render/materials.js';
import { shape, pose } from '../world/dwell.js';
import { plot, SHAFT, DECK } from '../world/estates.js';
import { castle } from '../world/heaven.js';
import { VEIL, START, TOP, WHOLE, dress, chores, sync, sigil } from '../world/veil.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), GLOW = 1, TAU = Math.PI * 2, RING = 9.8;
/** How near an owner has to be, in metres, for it to come and for it to stay. The same from the air, and how close company has to keep to the owner. */
const NEAR = [140, 200], AIR = [480, 560], WITH = [80, 130], STEP = 0.15;
/** From here on it is built, out of sight, for people who may see it. */
const READY = 620;

export class Veil {
  constructor(g) {
    this.g = g; g.veil = this; this.k = 0; this.on = this.here = this.ripe = this.was = false; this.t = 0; this.jobs = []; this.met = new Set(); const p = castle(); if (!p) return;
    const f = plot(p), up = shape(p.label).up; this.poi = p; this.id = p.id; this.x = f.X(SHAFT.x, SHAFT.z); this.z = f.Z(SHAFT.x, SHAFT.z); this.y = f.y + CURB; this.up = up; this.top = f.y + up; this.cx = f.X(0, DECK.z); this.cz = f.Z(0, DECK.z);
    this.sign = pose(f, 7.4, 42.4, 7.4, 80, CURB); VEIL.uVp.value.set(this.x, this.z, f.y, up); this.sig = sigil(this.x, this.y + 0.09, this.z, RING); g.scene.add(this.sig); g.world.veil = this; g.on('fx', (dt) => this.draw(dt));
  }
  // ---------------------------------------------------------------- who gets to see it
  own() { return this.g.living.own(this.id); }
  /** Other people who have the key and like company. */
  *hosts() { for (const P of this.g.net?.peers.values() || []) if (P.a && !P.a.dead && P.hg && P.hm?.has(this.id)) yield P; }
  /** Up there on their own feet: on the terrace, in the rooms, on a roof or in the lift. */
  aloft(a) { return !a.veh && ((a.p.y > this.y + 40 && Math.hypot(a.p.x - this.cx, a.p.z - this.cz) < 66) || (a === this.g.player && this.g.ascent?.st === 'ride')); }
  /** Is this owner close enough? */
  by(a) { const d = Math.hypot(a.p.x - this.x, a.p.z - this.z), i = this.on ? 1 : 0; return d < NEAR[i] || (a.p.y > this.y + 120 && d < AIR[i]) || this.aloft(a); }
  want(p) {
    if (this.on && this.aloft(p)) return true; if (this.own() && this.by(p)) { this.host = null; return true; }
    for (const P of this.hosts()) if (P.pal && this.by(P.a) && Math.hypot(P.a.p.x - p.p.x, P.a.p.z - p.p.z) < WITH[this.on ? 1 : 0]) { this.host = P; return true; } return false;
  }
  /** Who came along with the owner, and who just happens to be here? Three seconds together on the way count, and so does walking up to them. */
  company(p) {
    for (const P of this.hosts()) { const a = P.a.p, d = Math.hypot(a.x - p.p.x, a.z - p.p.z), away = Math.hypot(a.x - this.x, a.z - this.z) > NEAR[0] + 10, k = (P.mate = clamp((P.mate || 0) + ((p.veh && p.veh === P.a.veh) ? 1 : d < (away ? WITH[0] : 12) ? STEP / 3 : d < WITH[1] ? 0 : -STEP / 90), 0, 1)); P.pal = P.pal ? k > 0 : k >= 1; }
  }
  /** Should it be built by now, for somebody at this place? */
  near(x, z) { if (!this.poi) return false; if (this.here) return true; const far = READY + (this.g.world.veiled ? 90 : 0), at = (u, v) => Math.hypot(u - this.x, v - this.z) < far; if (!at(x, z)) return false; if (this.own()) return true; for (const P of this.hosts()) if (at(P.a.p.x, P.a.p.z)) return true; return false; }
  /** Somebody who would be inside a wall when it comes. */
  blocks(p) { const y = p.p.y; return (y > this.top - 45 && y < this.top + 60 && Math.hypot(p.p.x - this.cx, p.p.z - this.cz) < 64) || (!!p.veh && y < this.y + 12 && Math.hypot(p.p.x - this.x, p.p.z - this.z) < 6.5); }

  // ---------------------------------------------------------------- coming and going
  /** now: it is simply there, for somebody who wakes up in it. */
  begin(now) {
    const g = this.g, W = g.world, t = W.veiled; if (!t) return false; this.on = true; if (now) this.k = WHOLE;
    if (!this.here) { this.here = true; W.heaven.show(true); W.join(t); this.clear(); } this.apply(); if (now) return true;
    g.audio?.play('veilup', { vol: 0.55, world: true, send: 0.3 }); const p = g.player, H = this.host; if (Math.hypot(p.p.x - this.x, p.p.z - this.z) < 60) g.fx.shake = Math.max(g.fx.shake || 0, 0.12);
    if (!H) g.hud?.tip('veil', 'There it is. Your castle only shows itself to you and to whoever comes along, and only while you’re around.'); else if (!this.met.has(H.id)) { this.met.add(H.id); g.hud?.note(`You can see this because you came along with <b>${esc(H.name)}</b>. Stay close.`, 'home'); } return true;
  }
  leave() { const g = this.g; this.on = false; this.apply(); g.audio?.play('veildown', { vol: 0.4, world: true, send: 0.3 }); }
  /** Gone, for good or until the next time. */
  end() { const g = this.g, W = g.world; this.k = 0; this.on = false; if (!this.here) return; this.here = false; for (const v of [...g.vehicles.values()]) if (!v.seats.some(Boolean) && v.mode !== 'remote' && v.p.y > this.y + 60 && Math.hypot(v.p.x - this.cx, v.p.z - this.cz) < 70) g.dropVehicle(v); this.apply(); W.heaven.show(false); if (W.veiled) W.rest(W.veiled); }
  /** Whatever somebody left standing on the square makes room for it. */
  clear() { const g = this.g; for (const v of [...g.vehNear(this.x, this.z, 4.6)]) if (!v.seats.some(Boolean) && v.mode !== 'remote' && v.p.y < this.y + 8) { this.puff(v.p.x, v.p.y, v.p.z, 24, 1.6); g.dropVehicle(v); } }
  /** After a jump to somewhere else nobody wants to watch it come or go. */
  settle() { const p = this.g.player; if (!this.poi || !p) return; if (this.own() && p.p.y > this.y + 40 && this.aloft(p)) this.begin(true); else if (this.here && !this.want(p)) this.end(); }
  /** Somebody else goes up in something that isn't there from here: they vanish in a handful of gold dust. */
  others() {
    const g = this.g, c = g.camPos; for (const { a } of g.net?.peers.values() || []) { if (!a) continue; const h = a.p.y, up = !this.here && !a.veh && ((h > this.y + 2.2 && Math.hypot(a.p.x - this.x, a.p.z - this.z) < 1.6) || (h > this.top - 3 && h < this.top + 70 && Math.hypot(a.p.x - this.cx, a.p.z - this.cz) < 66)); if (up === !!a.veiled) continue; a.veiled = up; if (Math.hypot(a.p.x - c.x, a.p.y - c.y, a.p.z - c.z) < 140) this.puff(a.p.x, up ? a.p.y : this.y + 0.3, a.p.z, 46, 0.7, 3); }
  }
  /** Everything that belongs to it. */
  all() { const g = this.g, W = g.world, A = g.ascent; return [...(W.veiled?.meshes || []), ...W.heaven.all, ...(A?.stops || []), ...(A?.car ? [A.car, ...A.ghosts] : [])]; }
  /** Makes the picture fit how far along it is. */
  apply() {
    const W = this.g.world, H = W.heaven, k = this.k, half = this.here && (k < WHOLE || !this.on), ripe = this.here && this.on && k > TOP + 2.2; VEIL.uVt.value = k; if (ripe !== this.ripe) { this.ripe = ripe; W.dirty = true; } if (half) { dress(this.all(), true); this.magic = true; } else if (this.magic) { dress(this.all(), false); this.magic = false; H.near = null; }
    const s = this.front(); H.beam.material.uniforms.top.value = s; H.boost = 5 * (1 - smooth(TOP, WHOLE, k)); H.wisp.material.uniforms.a.value = smooth(TOP + 1, WHOLE, k);
  }
  /** How far the light has climbed, 0 to 1. */
  front() { return clamp((this.k - START - 0.2) / (TOP - START - 0.2), 0, 1); }

  update(dt) {
    const g = this.g, p = g.player; if (!this.poi) return; if (!p) return this.end(); if ((this.t -= dt) <= 0) { this.t = STEP; this.watch(p); }
    if (!this.here) return this.hint(p, dt); const k = this.k; if (this.on ? k < WHOLE : k >= 0) { this.k = this.on ? Math.min(WHOLE, k + dt) : k - dt * 2.2; if (this.k <= 0 && !this.on) return this.end(); if (this.on && k < TOP && this.k >= TOP) this.burst(p); this.apply(); }
  }
  watch(p) {
    const g = this.g, W = g.world, n = this.near(g.camPos.x, g.camPos.z), t = W.veiled; if (n !== this.was) { this.was = n; W.planAt = null; if (n && g.audio?.ctx) g.audio.need(['veilup', 'veildown']); }
    if (t && t !== this.seen && (g.ascent?.car || !g.ascent?.F)) { this.seen = t; this.jobs = this.done ? [] : chores(g.r, g.post.rt, g.scene, g.cam, [...this.all(), this.sig]); this.done = true; } if (this.jobs.length) this.jobs.shift()();
    this.company(p); this.others(); const w = !!t && this.want(p); if (w && !this.on) { if (this.here || (!this.jobs.length && !this.blocks(p))) this.begin(); } else if (!w && this.on) this.leave();
  }

  // ---------------------------------------------------------------- the light show
  puff(x, y, z, n, r, up = 2.4) { const fx = this.g.fx; for (let i = 0; i < n; i++) { const a = R() * TAU, q = Math.sqrt(R()) * r; fx.p(GLOW, x + Math.cos(a) * q, y + rr(0, 0.6), z + Math.sin(a) * q, rr(-0.3, 0.3), rr(0.3, 1) * up, rr(-0.3, 0.3), rr(0.8, 2), rr(0.05, 0.13), 0.02, 2.6, 1.6, 0.5, 1, { add: 1, drag: 0.5, wind: 0.2 }); } }
  /** The light has reached the clouds. */
  burst(p) { const g = this.g, d = Math.hypot(p.p.x - this.x, p.p.z - this.z); this.flash = 1; if (d < 90) g.fx.light(this.x, this.y + 5, this.z, 1, 0.75, 0.35, 160, 0.9); }
  /** Called every frame while the picture is made. */
  draw(dt) {
    const S = this.sig; S.visible = this.here; if (!this.here) return; const g = this.g, fx = g.fx, k = this.k, n = G.uNight.value, c = g.camPos, U = S.material.uniforms, half = this.magic, s = this.front(), d = Math.hypot(c.x - this.x, c.z - this.z); if (half) sync();
    U.t.value = g.time % 1000; U.grow.value = smooth(0, 1.5, k) * 1.1; U.k.value = smooth(0, 0.5, k) * (1.9 - 1.1 * n) * (1 - 0.9 * smooth(TOP + 0.5, WHOLE - 0.4, k)) * (1 + 0.12 * Math.sin(g.time * 7));
    if (half && k < TOP + 1.4 && d < 220) { this.acc = Math.min(20, (this.acc || 0) + dt * (this.on ? 70 : 45)); while (this.acc > 1) { this.acc--; const a = R() * TAU, q = R() < 0.6 ? RING * rr(0.93, 0.98) : rr(0.4, 3.6); fx.p(GLOW, this.x + Math.cos(a) * q, this.y + 0.15, this.z + Math.sin(a) * q, -Math.sin(a) * 0.8, rr(1.5, this.on ? 9 : 4), Math.cos(a) * 0.8, rr(0.9, 2.4), rr(0.06, 0.16), 0.02, 2.6, 1.6, 0.5, 1, { add: 1, drag: 0.4 }); } }
    if (half && s > 0 && s < 1) { const y = this.y + s * this.up, l = Math.hypot(d, y - c.y); for (const [m, a] of [[0.05, 1], [0.16, 0.45], [0.012, 1]]) fx.glow(this.x, y, this.z, 1.4 + l * m, 3.2, 2.1, 0.8, a); for (let i = 0; i < 5; i++) fx.glow(this.x + rr(-1.4, 1.4), y - R() * 40 * s, this.z + rr(-1.4, 1.4), 0.4 + l * 0.008, 2.6, 1.6, 0.5, R()); }
    if (this.flash > 0) { this.flash -= dt * 0.75; const a = Math.max(0, this.flash) ** 2, l = Math.hypot(d, this.top - c.y); fx.glow(this.x, this.top, this.z, 30 + l * 0.5 * (1.4 - a), 2.6, 1.8, 0.9, a * 0.8); }
    if (half && k > TOP && Math.hypot(d, this.top - c.y) < 420) for (let i = 0; i < 6; i++) { const a = R() * TAU, q = (k - TOP) / 0.021 * rr(0.75, 1), l = Math.hypot(d, this.top - c.y); if (q < 62) fx.glow(this.x + Math.cos(a) * q, this.top + rr(-6, 14), this.z + Math.sin(a) * q, 0.4 + l * 0.01, 2.6, 1.7, 0.6, R()); }
  }
  /** Something about this square isn't quite right. */
  hint(p, dt) { this.ht = (this.ht ?? 4) - dt; if (this.ht > 0) return; this.ht = rr(5, 9); if (this.g.loading || p.p.y > this.y + 20 || Math.hypot(p.p.x - this.x, p.p.z - this.z) > 26) return; this.puff(this.x, this.y + 0.1, this.z, 7, 1.3, 1.2); this.g.audio?.play('ding', { p: { x: this.x, y: this.y + 1, z: this.z }, vol: 0.05, rate: 1.5, ref: 9, send: 0.5 }); }
}
