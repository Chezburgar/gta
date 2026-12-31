// What you carry to keep going: Fixazol, a tablet that brings your health back, and the
// Thunderpen, a jab of something that puts you above your best for a while. Both work
// anywhere: in a fight, behind the wheel, under water, on the way down.
import { dose } from './fun.js';

export const MEDS = {
  fix: { name: 'Fixazol', icon: 'pill', max: 5, cost: 240, key: 'heal', col: '#6fdc7b', what: 'Over half of your health, right where you stand' },
  jolt: { name: 'Thunderpen', icon: 'jolt', max: 3, cost: 900, key: 'boost', col: '#ffd23f', what: 'Extra health on top, quicker feet, and hits hurt less' },
};
/** What the courier adds when you order from the phone instead of going to a shop. */
export const FEE = 1.5;
const HEAL = 60, EXTRA = 50, WEAR = 75;
export class Meds {
  constructor(g) { this.g = g; g.meds = this; g.prof.meds = { fix: 2, jolt: 1, ...(g.prof.meds || {}) }; for (const k in MEDS) g.prof.meds[k] = Math.max(0, Math.min(MEDS[k].max, Math.floor(+g.prof.meds[k] || 0))); this.cool = 0; this.flow = 0; this.took = []; g.on('revive', () => this.sober()); }
  get free() { return !!this.g.player?.endless; }
  have(k) { return this.free ? MEDS[k].max : this.g.prof.meds[k]; }
  sober() { this.flow = 0; this.took = []; const p = this.g.player; if (p) { p.extra = 0; p.pep = p.numb = 0; } }
  /** Puts one more in the pocket. Returns what is in the way of it. */
  buy(k, far) { const g = this.g, M = MEDS[k], P = g.prof; if (this.free) return 'You never run out of these.'; if (P.meds[k] >= M.max) return `You can’t carry more than ${M.max}.`; if (!g.pay(this.price(k, far))) return 'You can’t afford that.'; P.meds[k]++; P.save(); g.sfx?.('buy'); return ''; }
  price(k, far) { return Math.round(MEDS[k].cost * (far ? FEE : 1) / 10) * 10; }
  /** How much one still does: the more of them in a short time, the less. */
  worth(k) { const t = this.g.time; this.took = this.took.filter((q) => t - q[1] < WEAR); return 0.68 ** this.took.filter((q) => q[0] === k).length; }
  use(k) {
    const g = this.g, p = g.player, M = MEDS[k], P = g.prof; if (!p || p.dead || p.busted || this.cool > 0) return false; if (this.have(k) < 1) { this.cool = 0.4; g.sfx?.('nope'); g.hud?.note(`No ${M.name} left. Shops and chemists sell it, or order some on your phone.`, M.icon); return false; }
    if (k === 'fix' && p.hp + this.flow >= p.maxHp - 0.5) { this.cool = 0.4; g.hud?.note('There’s nothing wrong with you.', M.icon); return false; } if (k === 'jolt' && (p.extra || 0) > EXTRA * 0.8) { this.cool = 0.4; g.hud?.note('Your heart is already doing its best.', M.icon); return false; }
    const w = this.worth(k); this.took.push([k, g.time]); if (!this.free) { P.meds[k]--; P.save(); } this.cool = 1.1; if (!p.veh && !p.human.rag && !p.climb) p.human.play('grab', 0.55); if (k === 'fix') { this.flow += HEAL * w; p.burnT = 0; g.sfx?.('heal', p.p); } else { p.extra = Math.min(EXTRA, (p.extra || 0) + EXTRA * w); this.exT = g.time + 14; p.hp = Math.min(p.maxHp, p.hp + 15 * w); dose(g, 'pep', 6 + 14 * w); dose(g, 'numb', 4 + 11 * w); p.breath = 30; g.audio?.play('heal', { p: p.p, vol: 0.45, rate: 1.45, ref: 6 }); g.audio?.play('zap', { p: p.p, vol: 0.18, ref: 5 }); }
    g.emit('med', k); g.hud?.med(k); g.hud?.tip('meds-' + k, k === 'fix' ? 'Every tablet does a bit less if you take several in a row. Give it a minute.' : 'The gold on your health bar is borrowed. It wears off after a while.'); return true;
  }
  update(dt) {
    const g = this.g, p = g.player; if (!p) return; this.cool -= dt; if (p.dead) { this.flow = 0; p.extra = 0; return; } if (this.flow > 0) { const n = Math.min(this.flow, dt * 42); this.flow -= n; p.hp = Math.min(p.maxHp, p.hp + n); if (p.hp >= p.maxHp) this.flow = 0; } if (p.extra > 0 && g.time > (this.exT || 0)) p.extra = Math.max(0, p.extra - dt * 3);
    if (g.life?.wait > 0) return; for (const k in MEDS) if (g.input.hit(MEDS[k].key)) this.use(k); if (p.hp < p.maxHp * 0.45 && this.have('fix') > 0) g.hud?.tip('meds', g.input.mode === 'touch' ? 'You’re hurt. Tap the tablet to take a Fixazol. The pen next to it keeps you on your feet.' : g.input.mode === 'pad' ? 'You’re hurt. Hold [wheel] and press X for a Fixazol, or Y for a Thunderpen.' : 'You’re hurt. [heal] takes a Fixazol, [boost] is the Thunderpen. Both work at any time, also at the wheel.');
  }
}
