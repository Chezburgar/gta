// Masks, and the clothes in the trunk of your own car. Neither makes the police forget
// you. They only make you look like somebody else once nobody is watching.
import { outfit, dressed, clothes } from './likeness.js';
import { lookOf, sexOf } from '../data/people.js';
import { esc } from '../core/util.js';

export const MASK = {
  bandana: { name: 'Bandana', cost: 60, cols: ['#a4161a', '#16345c', '#141318', '#2a6b46', '#ff6b35'] },
  ski: { name: 'Balaclava', cost: 150, cols: ['#17181c', '#7d1620', '#2b3a55', '#ff2e63', '#d8d6d2'] },
  bag: { name: 'Paper bag', cost: 5, cols: ['#b98d5a', '#d9c7a4'] },
  skull: { name: 'Bone face', cost: 450, cols: ['#e9e2cf', '#1c1d22', '#c9a227'] },
  tiki: { name: 'Tiki', cost: 800, cols: ['#7a4a22', '#3d5a34', '#8a2f16'] },
  flamingo: { name: 'Flamingo', cost: 2500, cols: ['#ff7fae', '#f1f1ee', '#ffd23f'] },
};
const KEEP = 6;
export class Closet {
  constructor(g) {
    this.g = g; g.closet = this; const P = g.prof; P.masks = (Array.isArray(P.masks) ? P.masks : ['bandana']).filter((k) => MASK[k]); if (!MASK[P.mask?.k] || !P.masks.includes(P.mask.k)) P.mask = P.masks[0] ? { k: P.masks[0], c: MASK[P.masks[0]].cols[0] } : null;
    if (!Array.isArray(P.outfits)) { const f = sexOf(P.look); let q = null; for (let i = 0; i < 40; i++) { q = lookOf(['city', 'tourist', 'runner'][i % 3], Math.floor(Math.random() * 1e6)); if (sexOf(q) === f && clothes(q) !== clothes(P.look)) break; } P.outfits = [{ ...outfit(q), hat: null }]; }
    this.on = false; this.t = 0; this.work = null;
  }
  get free() { return !!this.g.rules.sandbox; }
  has(k) { return this.free || this.g.prof.masks.includes(k); }
  buy(k) { const g = this.g, P = g.prof; if (this.has(k)) return ''; if (!g.pay(MASK[k].cost)) return 'You can’t afford that.'; P.masks.push(k); P.mask = { k, c: MASK[k].cols[0] }; P.save(); g.sfx?.('buy'); return ''; }
  pick(k, c) { const P = this.g.prof; P.mask = { k, c: c || (P.mask?.k === k ? P.mask.c : MASK[k].cols[0]) }; P.save(); this.sync(); }
  /** Pulls the mask down over your face, or takes it off. */
  toggle(on = !this.on) {
    const g = this.g, p = g.player, M = g.prof.mask; if (!p || p.dead || p.busted || this.t > 0 || this.work || on === this.on) return; if (on && !M) { g.sfx?.('nope'); return g.hud?.note('You have no mask. Second Skin sells them.', 'mask'); } this.to = on; this.t = 0.42; if (!p.veh && !p.human.rag && !p.climb) p.human.play('buds', 0.85); g.sfx?.('equip', p.p, 0.4);
  }
  sync() { const p = this.g.player, M = this.g.prof.mask; if (!p?.look) return; const k = this.on && M ? M.k : undefined; if (p.look.mask === k && (!k || p.look.cols.mask === M.c)) return; const l = { ...p.look, cols: { ...p.look.cols } }; if (k) { l.mask = k; l.cols.mask = M.c; } else { delete l.mask; delete l.cols.mask; } p.setLook(l); this.g.net?.look?.(); }
  update(dt) {
    const g = this.g, p = g.player; if (!p) return; if (this.t > 0 && (this.t -= dt) <= 0) { this.on = this.to; const H = g.heat; if (this.on) { if (H?.level && H.seen) g.hud?.note('They <b>watched you put that on</b>.', 'mask'); g.hud?.tip('masked', 'With the mask on, nobody can describe your face. But a masked face near a patrol makes them curious. Press [mask] to take it off again.'); } } this.sync();
    if (g.input.hit('mask') && !(g.life?.wait > 0)) this.toggle(); const W = this.work; if (W) { W.t += dt; p.wx = p.wz = 0; if (p.dead || p.veh || p.human.rag) { this.work = null; return; } p.face(W.yaw, 9, dt); if (W.t > W.n * 0.75 && W.n < 3) { W.n++; p.human.play(W.n === 2 ? 'buds' : 'grab', 0.7); g.sfx?.('equip', p.p, 0.5); } if (W.t > 1.3 && !W.done) { W.done = true; W.f(); } if (W.t > 2) { this.work = null; g.sfx?.('door', W.v.p); } }
  }
  /** Standing behind your own car. */
  offer(p) {
    if (p.veh || this.work || p.gone) return null; for (const v of this.g.vehNear(p.p.x, p.p.z, 9)) { if (!v.car || v.type !== 'car' || v.dead || v.speed > 0.6 || Math.abs(v.p.y - p.p.y) > 1.6 || (v.owner && v.owner !== this.g.myId && v.mode === 'remote')) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = p.p.x - v.p.x, dz = p.p.z - v.p.z, a = dx * s + dz * c, b = Math.abs(dx * c - dz * s), l = -a - v.body.L / 2; if (l > -0.35 && l < 1.25 && b < v.body.W / 2 + 0.15) return { key: 'trunk', text: `[use] Open the trunk of your ${esc(v.D.name)}: clothes and masks`, f: () => this.g.ui.open('trunk', { v }) }; }
    return null;
  }
  /** Takes something out of the trunk and puts it on. That takes a moment. */
  change(v, f) { const g = this.g, p = g.player; if (this.work || p.veh || p.dead) return; if (p.gun) p.wield?.(null); this.work = { v, f, t: 0, n: 1, yaw: v.yaw }; p.human.play('grab', 0.7); g.sfx?.('drawer', p.p); }
  /** Swaps what you are wearing for one of the sets in the trunk. */
  swap(i) {
    const g = this.g, P = g.prof, p = g.player, o = P.outfits[i]; if (!o) return; const old = outfit(P.look), seen = g.heat?.level && g.heat.seen; P.look = dressed(P.look, o); P.outfits.splice(i, 1, old); P.save(); this.wear(P.look);
    if (seen) g.hud?.note('They <b>watched you change</b>. Now they’re looking for those clothes.', 'hanger'); else if (g.heat?.level) g.hud?.note(`New clothes: <b>${esc(clothes(p.look))}</b>. The old ones are in the trunk.`, 'hanger');
  }
  /** Puts the player in this look and keeps whatever is in their hands. */
  wear(look) { const g = this.g, p = g.player; if (!p) return; p.setLook(look); g.emit('wear'); this.sync(); if (p.gun) { const id = p.gun; p.gun = null; p.equip(id, g.prof.guns[id]?.tint); } g.net?.look?.(); g.sfx?.('equip', p.p); }
  /** What you had on goes in the trunk when you buy something new. */
  stash(was, now) { const P = this.g.prof, o = outfit(was), k = clothes(was); if (k === clothes(now)) return; P.outfits = [o, ...P.outfits.filter((q) => clothes(q) !== k && clothes(q) !== clothes(now))].slice(0, KEEP); P.save(); }
}
