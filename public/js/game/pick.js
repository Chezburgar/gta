// Which vehicles turn up where.
import { RNG } from '../core/util.js';
import { VLIST, VEH, PAINTS, STREET } from '../data/vehicles.js';

const pool = {}; for (const D of VLIST) if (!D.special && !D.service) (pool[D.cls] = pool[D.cls] || []).push(D);
const cheap = (cls, lo, hi) => (pool[cls] || []).filter((D) => D.price >= lo && D.price <= hi);
/** Cheaper cars are far more common than exotic ones. */
const weight = (D) => 1 / Math.pow(Math.max(3000, D.price), 0.42) * 100 + (D.tier < 0.2 ? 0.5 : 0.1);
const MIX = {
  main: [['sedan', 7], ['compact', 6], ['suv', 4], ['coupe', 3], ['van', 1.6], ['sports', 1.8], ['lux', 1.2], ['muscle', 1.2], ['pickup', 0.8], ['super', 0.25], ['moto', 1.2], ['classic', 0.5]],
  beach: [['compact', 4], ['sports', 4], ['suv', 3], ['coupe', 3], ['classic', 2], ['super', 0.9], ['lux', 1.6], ['moto', 1.6], ['sedan', 2], ['muscle', 1.4], ['offroad', 0.8]],
  key: [['super', 3], ['lux', 4], ['sports', 4], ['classic', 2], ['suv', 2]],
  maple: [['sedan', 6], ['suv', 6], ['compact', 5], ['van', 2.4], ['coupe', 2], ['pickup', 1.6], ['muscle', 1], ['moto', 0.7], ['sports', 0.7]],
  orchard: [['sedan', 7], ['compact', 7], ['van', 2], ['muscle', 2.2], ['pickup', 2], ['moto', 1.2], ['vintage', 0.5], ['coupe', 1.4]],
  docks: [['heavy', 3], ['van', 4], ['pickup', 4], ['sedan', 4], ['compact', 3], ['moto', 0.7]], foundry: [['heavy', 4], ['van', 4], ['pickup', 4], ['sedan', 3], ['compact', 2.5]],
  mirage: [['muscle', 3], ['pickup', 3], ['sedan', 4], ['compact', 3], ['suv', 2.4], ['classic', 1], ['sports', 1.4], ['lux', 1], ['moto', 1.4]],
  rural: [['pickup', 6], ['offroad', 3], ['sedan', 4], ['suv', 3], ['compact', 2.6], ['van', 2], ['heavy', 2], ['moto', 1.4], ['muscle', 1], ['vintage', 0.4], ['sports', 0.5]],
};
MIX.ventura = [...MIX.main.filter(([k]) => !['super', 'lux', 'sports'].includes(k)), ['sports', 2.6], ['lux', 2.2], ['super', 0.7]]; MIX.playa = MIX.beach; MIX.vport = MIX.docks; MIX.ashworks = MIX.foundry; MIX.verde = MIX.maple; MIX.palmera = MIX.key;
const SPOT = {
  house: [['sedan', 5], ['compact', 4], ['suv', 4], ['pickup', 1.6], ['coupe', 1.4], ['moto', 1], ['muscle', 0.8], ['van', 1]], show: [['super', 3], ['sports', 4], ['lux', 2], ['classic', 1.6]], rich: [['super', 3], ['lux', 3], ['sports', 3], ['classic', 2]], truck: [['heavy', 6], ['van', 3]], farm: [['pickup', 5], ['offroad', 2], ['heavy', 0.7]], offroad: [['offroad', 6], ['pickup', 2], ['moto', 2]], race: [['race', 4], ['sports', 3], ['super', 2], ['muscle', 1]],
};
const FIX = { police: ['pursuit-sedan', 'pursuit-sedan', 'pursuit-suv', 'pursuit-interceptor'], military: ['halberd-scout', 'halberd-hauler', 'halberd-wardog', 'halberd-scout', 'basilisk-mbt'], milheli: ['osprey-utility', 'mantis'], miljet: ['shrike', 'shrike-delta', 'shrike', 'night-shift'],
  liner: ['halcyon-clipper', 'halcyon-clipper', 'gannet-clipper', 'cinder-clipper', 'mirage-clipper'], jumbo: ['halcyon-leviathan'], cargo: ['packmule', 'packmule', 'fat-pelican'], milcargo: ['packmule-drab', 'fat-pelican'], bizjet: ['tax-haven', 'tax-haven-xl', 'tax-haven', 'silver-goose', 'puddle-jumper'], blimp: ['lava-java-blimp', 'taco-cinder-blimp'], rescue: ['blaze-engine'], medevac: ['osprey-medevac'],
  toy: ['firecracker', 'tumbledry', 'old-glory-hog', 'wasp-waist', 'barnstormer'], flyboat: ['pelagia', 'sandpiper-floatplane'], ramp: ['forkful', 'courier', 'umi', 'plank', 'shuttle-12'], cartel: ['conductor', 'big-sky', 'landgraf'], cartelheli: ['osprey-utility'], boss: ['contessa-caldera'], skyheli: ['osprey-utility'],
  skiff: ['skipjack', 'dinghy-mcdinghy', 'skipjack', 'skipjack-wake'], jetski: ['kelpie'], launch: ['bluefin-40', 'skipjack-wake', 'skipjack', 'barracuda-x'] };
/** What lies in the water. */
export const SEASPOT = new Set(['skiff', 'jetski', 'launch']);
/** Aircraft are seen from much further away than cars. */
export const AIRSPOT = new Set(['plane', 'heli', 'milheli', 'miljet', 'liner', 'jumbo', 'cargo', 'milcargo', 'bizjet', 'blimp', 'medevac', 'toy', 'flyboat', 'cartelheli', 'skyheli']);
export const pickClass = (r, cls) => { const l = pool[cls]; return l?.length ? r.weighted(l.map((D) => [D, weight(D)])) : VEH.palmetto; };
/** Definition for ordinary traffic in a district. */
export function pickTraffic(r, did) { const m = MIX[did] || MIX.rural; return pickClass(r, r.weighted(m)); }
export function pickSpot(r, cls, did) {
  if (FIX[cls]) return VEH[r.pick(FIX[cls])]; if (cls === 'beater') return r.pick([...cheap('sedan', 0, 9000), ...cheap('compact', 0, 7000), ...cheap('pickup', 0, 9000)]); if (cls === 'plane') return r.pick(cheap('plane', 0, 400000)); if (cls === 'heli') return r.pick(cheap('heli', 0, 1100000).filter((D) => !D.guns)); return pickClass(r, r.weighted(SPOT[cls] || MIX[did] || MIX.main));
}
/** A believable paint job: factory colours, or a common street colour. */
export function streetPaint(r, D) { const liv = D.service || D.special || D.cols.length > 1 || D.finish; const c = !liv && r.chance(0.72) ? PAINTS[STREET[Math.floor(r.next() * STREET.length)]] : null; return [c ? c[1] : D.cols[0], D.cols[1] || (c ? c[1] : D.cols[0]), c ? (c[2] && r.chance(0.5) ? c[2] : 'metal') : D.finish || 'metal', D.finish || 'gloss', D.rimCol || null]; }
export { RNG, pool };
