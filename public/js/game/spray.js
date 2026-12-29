// Second Coat: drive in, the shutter comes down, and a different car drives out.
import { clamp } from '../core/util.js';
import * as THREE from 'three';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), C = new THREE.Color();
export const COAT = 400;
export class Spray {
  constructor(g) { this.g = g; g.spray = this; this.work = null; }
  /** Papers for something that was never yours. */
  fee(D) { return Math.round(clamp(D.price * 0.1, 250, 75000) / 10) * 10; }
  /** Makes whatever you are standing next to officially yours. */
  register(v, paint = v.paint, mods = v.mods, tune = v.tune || {}) { const g = this.g, L = g.life, c = L.own(v.id, paint.slice(), mods, { ...tune }); c.st = 1; v.car = c; c.uidv = v.uid; v.locked = false; v.owner = g.myId; v.spot = null; L.out.set(c, v); L.addXp(80); g.prof.save(); return c; }
  shut(r, on) { this.g.venues.set(r, 'sh', on ? 1 : 0); this.g.sfx?.('shutter', { x: r.shut.x, y: r.shut.y + 2, z: r.shut.z }); }
  /** Are the police looking, or do they know you are in here? */
  watched() { const H = this.g.heat; return !!H?.level && (H.seen || H.known >= 0 || !!H.pin); }
  start(r, v, o) { if (this.work) return; this.work = { r, v, o, t: 0, puff: 0, hiss: 0, clean: !this.watched() }; this.shut(r, true); }
  update(dt) {
    const g = this.g, W = this.work; if (!W) return; const { v, r, o } = W, p = g.player; if (v.gone || v.dead || p.dead || !r.on) { this.work = null; if (r.on) this.shut(r, false); return; } W.t += dt; Object.assign(v.ctl, { thr: 0, steer: 0, hand: 1, boost: 0 }); v.v.x *= 0.9; v.v.z *= 0.9; p.wx = p.wz = 0;
    if (W.t > 1.5 && W.t < 4.6) { C.set(o.paint[0]); W.puff += dt * (W.t < 3.4 ? 110 : 60); const L = v.body.L / 2, w = v.body.W / 2 + 0.6, c = Math.cos(v.yaw), s = Math.sin(v.yaw); while (W.puff > 1) { W.puff--; const f = rr(-L, L), q = (R() < 0.5 ? -1 : 1) * w, y = rr(0.3, v.body.H + 0.3); g.fx.p(0, v.p.x + s * f + c * q, v.p.y + y, v.p.z + c * f - s * q, -c * q * 0.5, 0.25, s * q * 0.5, 1.5, 0.5, 2.3, C.r, C.g, C.b, 0.5, { drag: 1.4 }); } W.hiss -= dt; if (W.hiss <= 0) { W.hiss = 0.42; g.sfx?.('spray', v.p); } }
    if (W.t > 3.2 && !W.done) { W.done = true; v.setPaint(o.paint.slice()); v.repair(); if (v.car) { v.car.paint = o.paint.slice(); g.prof.save(); } }
    if (W.t > 4.9 && !W.up) { W.up = true; this.shut(r, false); const hot = g.heat?.level; if (hot && W.clean) { g.heat.clear(false, true); g.heat.book.length = g.heat.due.length = 0; g.heat.safe = g.time + 4; } else g.hud?.note(hot ? 'Lovely colour. The police saw you drive in, though.' : 'Lovely colour. Nobody saw a thing.', 'spray'); }
    if (W.t > 6.1) this.work = null;
  }
}
