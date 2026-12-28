// The small things along the kerb: bins to go through, papers to buy, letters to fish
// out, parking meters, drinks and cash machines to open the hard way, benches and buses.
// What is petty stays petty: only somebody who sees it calls it in. Cash machines ring.
import { fmtMoney } from '../core/util.js';
import { near, groundAt } from '../world/collide.js';
import { DISTRICTS } from '../world/layout.js';
import { pois } from '../world/pois.js';
import { AMMO } from '../data/guns.js';
import { weigh } from './fun.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], WAIT = 540;
export const NEWS = ['LOCAL MAN STILL ON HOLD WITH BANK', 'VOLCANO “PROBABLY FINE”, SAYS MAN SELLING HOUSE NEXT TO VOLCANO', 'CRAB BITES TOURIST. CRAB APOLOGISES', 'POLICE BUY FASTER CARS, LOSE THEM', 'NEW HOTEL OPENS. OLD HOTEL CLOSES. SAME HOTEL', 'MUSEUM INSISTS SKELETON IS “MOSTLY ORIGINAL”', 'MAYOR OPENS ROAD, CLOSES ROAD, BLAMES ROAD', 'STUDY: COCONUTS HEAVIER THAN THEY LOOK', 'BUS ARRIVES ON TIME. INVESTIGATION LAUNCHED', 'SEAGULL WANTED FOR ARMED ROBBERY', 'ISLAND RUNS OUT OF PARKING, ADDS METERS', 'GOLF CART REACHES 40. OWNER “SCARED BUT PROUD”', 'DINER PIE PASSES INSPECTION ON THIRD TRY', 'CASINO CONFIRMS HOUSE STILL WINNING', 'POWER STATION ON VOLCANO YET TO PRODUCE ANY POWER', 'CINDER GEOTHERMAL ORDERS NINTH ARMOURED TRUCK “FOR STEAM”'];
const JUNK = ['A banana skin. A classic.', 'Half a map. The wrong half.', 'Somebody’s diary. Boring.', 'Eleven chopsticks. No, twelve.', 'A raccoon looks at you. You look at the raccoon. You close the lid.', 'Yesterday’s pie. Even the bin didn’t want it.', 'A very small umbrella.', 'A sign that says “This way”.'];
const T = {
  bin: { text: 'Hold [use] to go through the bin', T: 1.1, r: 1.25 }, dumpster: { text: 'Hold [use] to climb into the dumpster', T: 2.2, r: 2.0 }, mailbox: { text: 'Hold [use] to fish out the letters', T: 2.6, r: 1.25, crime: 'petty' }, meter: { text: 'Hold [use] to break open the meter', T: 2.0, r: 1.15, crime: 'petty' },
  newsbox: { text: '[use] Buy a paper for $2', T: 0, r: 1.35 }, vend: { text: '[use] Buy a can for $3 · hold to break it open', T: 3.4, r: 1.35, crime: 'petty' }, cashbox: { text: '[use] Look at your balance · hold to break it open', T: 7, r: 1.35, crime: 'cashbox' }, bench: { text: '[use] Sit down', T: 0, r: 1.4 }, busstop: { text: '[use] Wait for the bus', T: 0, r: 2.3 },
};

export class Street {
  constructor(g) { this.g = g; g.street = this; this.done = new Map(); this.prog = {}; this.t = 0; this.hit = null; this.ring = []; }
  key(q) { return `${q.type}:${Math.round(q.x * 2)}:${Math.round(q.z * 2)}`; }
  /** The closest thing one can do something with. */
  find(p) {
    let b = null, bd = 9; const x = p.p.x, z = p.p.z, y = p.p.y, see = (c) => { const k = c.prop || c.what, t = k && T[k.type]; if (!t || c.dead || Math.abs((c.y0 ?? y) - y) > 1.6) return; const d = Math.hypot(c.x - x, c.z - z); if (d > t.r + (k.type === 'dumpster' ? 0.4 : 0) || d - t.r > bd) return; bd = d - t.r; b = { type: k.type, x: c.x, z: c.z, y: c.y0 ?? y, c }; }; near(x, z, 2.4, see, see);
    if (!b) for (const t of this.g.world.live.values()) { const L = t.stops; if (L) for (const s of L) if (Math.hypot(s[0] - x, s[2] - z) < T.busstop.r && Math.abs(s[1] - y) < 1.6) b = { type: 'busstop', x: s[0], z: s[2], y: s[1], yaw: s[3] }; } return b;
  }
  offer(p) {
    const g = this.g; if (p.seatAt || p.swim) return null; if (g.time - this.t > 0.12) { this.t = g.time; this.hit = this.find(p); } const q = this.hit; if (!q || q.c?.dead) return null; const t = T[q.type], id = this.key(q), at = [q.x, q.y + 0.9, q.z], used = (this.done.get(id) || 0) > g.time; if (used && t.T) return null; if (q.type === 'busstop' && g.heat?.level) return { text: 'No bus stops for somebody the police want', T: 0, f: () => {}, at };
    const o = { key: id, text: t.text, T: t.T, at, prog: this.prog, begin: () => { this.crime = null; }, half: () => { if (t.crime) this.crime = g.heat?.crime(t.crime, { at: { x: p.p.x, y: p.p.y, z: p.p.z } }) || null; }, f: () => this[q.type](q, p, id) }; if (q.type === 'vend') o.tap = () => { if (!g.pay(3)) return g.life.poor(); p.hp = Math.min(p.maxHp, p.hp + 15); g.sfx?.('clunk', p.p); g.ui.toast(pick(['Lukewarm. Of course.', 'Cherry. It always gives you cherry.', 'Refreshing, by law.', 'It got stuck. You kicked it. It worked.'])); }; if (q.type === 'cashbox') o.tap = () => g.ui.toast(`Your balance is ${g.rules.sandbox ? 'none of your concern' : fmtMoney(g.prof.cash)}. This machine charges for saying so.`); return o;
  }
  used(id) { this.done.set(id, this.g.time + WAIT); if (this.done.size > 400) this.done.delete(this.done.keys().next().value); delete this.prog[id]; }
  gain(n, text) { const g = this.g; n = Math.round(n); g.earn(n, { xp: 2 + n * 0.02 }); g.ui.toast(`${text} ${fmtMoney(n)}.`); }
  bin(q, p, id, big = 1) {
    const g = this.g; this.used(id); g.sfx?.('drawer', p.p); const r = weigh([[40, 0], [30, 1], [14, 2], [8, 3], [5 * big, 4], [3 * big, 5]])[1]; if (!r) return g.ui.toast(pick(JUNK)); if (r === 1) return this.gain(rr(2, 26) * big, 'Loose change:'); if (r === 2) { if (p.hp >= p.maxHp) return g.ui.toast('Half a burrito. You’re not hungry enough. Yet.'); p.hp = Math.min(p.maxHp, p.hp + 20); g.sfx?.('heal', p.p); return g.ui.toast('Half a burrito, still warm. Don’t think about it.'); } if (r === 3) { for (const k in AMMO) g.life.giveAmmo(k, AMMO[k][1] * 0.06); g.hud?.weapon(true); return g.ui.toast('Ammo in a sock. Somebody was in a hurry.'); } if (r === 4) return this.gain(rr(120, 480), 'A wallet nobody will miss:'); g.life.give(pick(['pineapple', 'house-red', 'road-flare']), 1); g.sfx?.('equip', p.p); g.ui.toast('Something that definitely shouldn’t be in there.');
  }
  dumpster(q, p, id) { this.bin(q, p, id, 2.4); }
  mailbox(q, p, id) { const g = this.g; this.used(id); g.sfx?.('drawer', p.p); const r = weigh([[34, 0], [40, 1], [16, 2], [10, 3]])[1]; if (r === 1) this.gain(rr(15, 130), 'Birthday cards with cash in them:'); else if (r === 2) this.gain(rr(140, 420), 'A cheque, made out to “Cash”:'); else g.ui.toast(r ? 'An invitation to a wedding. You weren’t invited. Now you are.' : pick(['Bills. Nothing but bills.', 'A postcard of a volcano, from here, to here.', 'Junk mail. Even stolen, it’s junk.'])); }
  meter(q, p, id) { const g = this.g; this.used(id); g.sfx?.('tink', p.p); g.fx.sparks(q.x, q.y + 1.2, q.z, 5); this.gain(rr(18, 85), 'Coins, all of them sticky:'); }
  vend(q, p, id) { const g = this.g; this.used(id); g.sfx?.('glass', p.p); g.fx.sparks(q.x, q.y + 1.2, q.z, 8); p.hp = Math.min(p.maxHp, p.hp + 30); this.gain(rr(45, 190), 'Coins and more cherry than anyone needs:'); }
  /** A cash machine rings the police by itself. */
  cashbox(q, p, id) { const g = this.g; this.used(id); g.sfx?.('zap', p.p); g.fx.sparks(q.x, q.y + 1.3, q.z, 22); g.venues.carry(rr(700, 2100)); this.ring.push({ x: q.x, y: q.y + 1.9, z: q.z, t: g.time + 28 }); if (this.crime) g.heat.tell(q.x, q.z, 'alarm', rr(4, 7)); this.crime = null; }
  newsbox() { const g = this.g; if (!g.pay(2)) return g.life.poor(); g.sfx?.('till', g.player.p); g.hud?.note(`<b>${pick(NEWS)}</b><br>The Halcyon Herald`, 'news'); }
  busstop() { this.g.ui.open('bus'); }
  /** Down on the bench until they move. */
  bench(q, p) { const k = q.c.prop, m = k.t.props.get(k.type).m, o = k.n * 16, yaw = Math.atan2(m[o + 8], m[o + 10]); p.seatAt = { x: q.x + Math.sin(yaw) * 0.02, y: groundAt(q.x, q.z, q.y + 0.6, 0.6).h, z: q.z + Math.cos(yaw) * 0.02, yaw, ox: q.x + Math.sin(yaw) * 0.95, oz: q.z + Math.cos(yaw) * 0.95 }; p.p.set(p.seatAt.x, p.seatAt.y, p.seatAt.z); if (p.gun) p.wield(null); }
  /** Where the bus goes: one place in every part of the island. */
  stops() { return (this.line ||= DISTRICTS.filter((d) => d.id !== 'camp').map((d) => { if (d.id === 'air') return { name: d.name, x: d.cx + 20, z: d.cz - 271, yaw: 0 }; let b = null, bd = 1e12; for (const q of pois) { if (q.kind === 'house' || q.kind === 'home' || q.kind === 'race' || !q.fx && !q.fz) continue; const k = (q.x - d.cx) ** 2 + (q.z - d.cz) ** 2; if (k < bd) { bd = k; b = q; } } return b && bd < 1.7e6 ? { name: d.name, x: b.x + b.fx * 1.6, z: b.z + b.fz * 1.6, yaw: Math.atan2(b.fx, b.fz) } : null; }).filter(Boolean)); }
  signs(L) { const g = this.g; this.ring = this.ring.filter((q) => q.t > g.time); for (const q of this.ring) L.push({ x: q.x, y: q.y, z: q.z, h: 0.3, icon: 'bell', col: '#d81e4e', k: 1 }); }
}
