// What there is to do in the new places besides emptying them: machines to play,
// a chair at the barber's, other people's fridges and parcels, and who sells what.
import { fmtMoney } from '../core/util.js';
import { GUN, GLIST, AMMO } from '../data/guns.js';
import { lookOf } from '../data/people.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)];
/** Picks from [weight, …] rows. */
export const weigh = (L) => { let s = 0; for (const q of L) s += q[0]; s *= R(); for (const q of L) if ((s -= q[0]) <= 0) return q; return L[L.length - 1]; };
export const CABS = ['Crab Attack', 'Lava Run', 'Wrong Way'];

/** kind: (venues, room, thing, index) => what the prompt says and what a tap does. any: works during a robbery too. */
export const PLAY = {
  slots: (V) => ({ text: 'Play the slots', f: () => V.g.ui.open('slots') }), wheel: (V) => ({ text: 'Play roulette', f: () => V.g.ui.open('roulette') }), cards: (V) => ({ text: 'Play twenty-one', f: () => V.g.ui.open('cards') }),
  cab: (V, r, q) => ({ text: `Play ${CABS[q.n] || CABS[0]}`, f: () => V.g.ui.open('cab', { n: q.n }) }), chair: (V) => ({ text: 'Sit down: hair, beard and ink', f: () => V.g.ui.open('look', { barber: true }) }),
  juke: (V, r) => ({ any: true, text: 'Put on another song', f: () => { V.g.audio?.juke(r); V.g.sfx?.('till', V.g.player.p); } }),
  fridge: (V, r) => ({ any: true, text: (r.ate || 0) > 2 ? 'Look into the empty fridge' : 'Raid the fridge', f: () => { const g = V.g, p = g.player; r.ate = (r.ate || 0) + 1; g.sfx?.('clunk', p.p); if (r.ate > 3) return g.ui.toast('One lemon and a light that won’t go off.'); p.human.play('grab', 0.5); p.hp = Math.min(p.maxHp, p.hp + 40); g.sfx?.('heal', p.p); g.ui.toast(pick(['Cold lasagne. Somebody will be heartbroken.', 'A sandwich labelled “DO NOT TOUCH – Gary”. Delicious.', 'Half a birthday cake. Happy birthday, whoever.', 'Leftover curry. You’ve left no witnesses.', 'You drink the milk straight from the bottle. Monster.'])); } }),
  closet: (V, r) => ({ any: true, text: r.mine ? 'Change back into your own clothes' : 'Borrow something to wear', f: () => { const g = V.g, P = g.prof, p = g.player; if (r.mine) { P.look = r.mine; r.mine = null; } else { const o = P.look, q = lookOf(pick(['city', 'tourist', 'beach', 'suit', 'runner', 'farmer', 'worker']), Math.floor(R() * 1e6)); r.mine = structuredClone(o); P.look = { ...o, hat: null, glasses: null, pack: false, vest: false, pat: 0, botPat: 0, ...Object.fromEntries(['top', 'pat', 'bot', 'botPat', 'shoe', 'hat', 'glasses'].filter((k) => k in q).map((k) => [k, q[k]])), cols: { ...o.cols, ...Object.fromEntries(['top', 'acc', 'inner', 'bot', 'shoe'].filter((k) => q.cols[k]).map((k) => [k, q.cols[k]])) } }; g.ui.toast(pick(['It smells of somebody else’s holidays.', 'A little tight around the crime.', 'Nobody will recognise you. Not even you.'])); } P.save(); p.setLook(P.look); if (p.gun) { const id = p.gun; p.gun = null; p.equip(id, P.guns[id]?.tint); } g.net?.look?.(); g.sfx?.('equip', p.p); } }),
};

// ---------------------------------------------------------------- parcels
/** Opens a parcel. take(n): where money and things worth money go. */
export function unbox(g, take) {
  const L = g.life, P = g.prof, p = g.player, money = (a, b, t) => () => { const n = Math.round(rr(a, b)); take(n); return `${t}. Worth ${fmtMoney(n)}.`; }, thrown = (id, n) => () => { L.give(id, n); return `${GUN[id].name} ×${n}. Who posts these?`; };
  const gun = () => { const G = GLIST.filter((q) => q.price && q.price < 9000 && !P.guns[q.id] && q.cls !== 'thrown'); if (!G.length) return money(300, 900, 'A collector’s magazine')(); const q = pick(G); L.give(q.id); g.sfx?.('equip', p.p); return `A ${q.name}, gift-wrapped.`; };
  const t = weigh([[14, money(20, 260, 'A birthday card with cash in it. Happy birthday, you')], [12, money(320, 950, 'A laptop, still warm')], [9, money(420, 1300, 'A watch that isn’t even fake')], [8, money(150, 600, 'Phones. So many phones')], [7, money(60, 140, 'Forty rubber ducks')], [6, money(90, 420, 'A garden gnome with a guilty face')], [3, money(3800, 7200, 'A gold bar in a sock')],
    [7, () => 'A single left shoe.'], [6, () => 'A slightly smaller parcel. Inside it: disappointment.'], [5, () => { g.xp?.(20); return 'Love letters. You read them all. Worth it.'; }], [4, () => { g.sfx?.('bonk', p.p); p.hurt(3, null, 'melee'); return 'A live crab. It was not happy in there.'; }], [4, () => { p.hp = p.maxHp; return 'Grandma’s cookies. You feel completely fine again.'; }],
    [5, thrown('pineapple', 2)], [5, thrown('coconut', 4)], [4, thrown('house-red', 2)], [5, () => { p.armor = 100; return 'A vest with plates in it. It even fits.'; }], [6, () => { for (const k in AMMO) L.giveAmmo(k, AMMO[k][1] * 0.12); g.hud?.weapon(true); return 'Ammo, labelled “kitchen supplies”.'; }], [6, gun]])[1](); g.hud?.note(t, 'parcel');
}

// ---------------------------------------------------------------- over the counter
const COUNTER = { casino: ['Lucky wheel and chips for the road', 'cage'], museum: ['Audio guides, donations, postcards', 'museum'], pawn: ['Buy, sell and don’t ask', 'pawn'], pharmacy: ['First aid and little helpers', 'pharmacy'], diner: ['Order something', 'meal'], food: ['Order something', 'meal'], arcade: ['Swap tickets for prizes', 'prizes'], barber: ['Hair, beard and ink', 'look'], depot: ['Collect or buy a parcel', 'depot'], lodge: ['Skis, warm clothes and cocoa', 'ski'] };
/** [prompt, action] for whoever serves in these places. */
export const service = (g, q) => { const c = COUNTER[q.kind]; return c ? [`[use] ${c[0]}`, () => g.ui.open(c[1], { poi: q, r: q.room, barber: q.kind === 'barber' })] : null; };
/** Something in your blood for a while. pep: quicker feet, numb: hits hurt less. */
export function dose(g, k, s, text) { const p = g.player; p[k] = Math.max(p[k] || 0, g.time) + s; if (text) g.hud?.note(text, 'heart'); }
